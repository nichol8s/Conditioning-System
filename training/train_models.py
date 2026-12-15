"""
Audited VERTEX 2.0 Training Pipeline.

Generates physically consistent DSP-extracted datasets from simulated waveforms,
performs group-aware train/val/test splits (by machine_id) to prevent leakage,
compares baseline vs ensemble models on validation metrics, evaluates on held-out
test set, and writes atomic artifacts + dataset/model manifests.
"""

from __future__ import annotations

import json
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Optional

import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingClassifier, IsolationForest, RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    balanced_accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import GroupShuffleSplit
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import get_settings
from app.core.security import sha256_file
from app.database.models import DatasetManifest, ModelVersion
from app.database.session import Base, db_session, engine
from app.ml.registry import atomic_save_bundle
from app.ml.vibration.engine import CANONICAL_VIBRATION_FEATURES, features_from_signal_analysis
from app.signal_processing.engine import analyze_signal_window
from app.simulation.engine import SimulationConfig, generate_signal_chunk


def build_physical_vibration_dataset(
    output_csv: Path,
    n_machines: int = 24,
    windows_per_machine: int = 36,
    seed: int = 2026,
) -> pd.DataFrame:
    """Generate physically consistent triaxial waveforms and extract canonical DSP features."""
    rng = np.random.default_rng(seed)
    rows: list[dict[str, Any]] = []

    scenarios_by_class = {
        "Healthy": [("healthy", (0.0, 0.12))],
        "Moderate": [
            ("tool_wear", (0.28, 0.50)),
            ("imbalance", (0.28, 0.50)),
            ("misalignment", (0.30, 0.52)),
        ],
        "Severe": [
            ("tool_wear", (0.65, 1.0)),
            ("bearing_fault", (0.62, 1.0)),
            ("looseness", (0.65, 1.0)),
            ("combined_faults", (0.60, 0.95)),
        ],
    }

    sample_idx = 0
    for m_idx in range(1, n_machines + 1):
        machine_id = f"SIM_M{m_idx:03d}"
        for w_idx in range(windows_per_machine):
            cls_choice = rng.choice(["Healthy", "Moderate", "Severe"], p=[0.40, 0.35, 0.25])
            sc_list = scenarios_by_class[cls_choice]
            scenario, (sev_lo, sev_hi) = sc_list[int(rng.integers(0, len(sc_list)))]

            rpm = float(rng.uniform(900.0, 3000.0))
            load_pct = float(rng.uniform(25.0, 95.0))
            sev = float(rng.uniform(sev_lo, sev_hi))
            noise = float(rng.uniform(0.03, 0.10))
            fs = 1000.0

            cfg = SimulationConfig(
                scenario=scenario,
                rpm=rpm,
                sampling_rate_hz=fs,
                duration_s=10.0,
                load_pct=load_pct,
                fault_severity=sev,
                noise_level=noise,
                ambient_temp_c=25.0,
                seed=seed + sample_idx,
            )
            chunk = generate_signal_chunk(cfg, start_time_s=0.5, chunk_duration_s=1.0, start_sequence=0)
            analysis = analyze_signal_window(
                x=chunk["x"],
                y=chunk["y"],
                z=chunk["z"],
                sampling_rate_hz=fs,
                rpm=rpm,
                window_function="hann",
                highpass_hz=2.0,
                compute_velocity=True,
            )
            feats = features_from_signal_analysis(analysis, rpm=rpm)
            feats["machine_id"] = machine_id
            feats["window_idx"] = w_idx
            feats["rpm"] = round(rpm, 2)
            feats["load_pct"] = round(load_pct, 2)
            feats["wear_class"] = cls_choice
            rows.append(feats)
            sample_idx += 1

    df = pd.DataFrame(rows)
    output_csv.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(output_csv, index=False)
    return df


def _multiclass_brier(y_true_idx: np.ndarray, probs: np.ndarray, n_classes: int) -> float:
    one_hot = np.eye(n_classes)[y_true_idx]
    return float(np.mean(np.sum((probs - one_hot) ** 2, axis=1)))


def train_and_evaluate_vibration(
    df: pd.DataFrame,
    algorithm_override: Optional[str] = None,
    test_size: float = 0.2,
    val_size: float = 0.2,
    random_state: int = 42,
    progress_cb: Optional[Callable[[float, str], None]] = None,
) -> dict[str, Any]:
    """
    Group-split by machine_id into train / val / test, compare algorithms on val,
    fit selected model on train, and evaluate strictly once on held-out test.
    """
    if progress_cb:
        progress_cb(15.0, "splitting_groups")

    groups = df["machine_id"].values
    X = df[CANONICAL_VIBRATION_FEATURES].copy()
    y = df["wear_class"].values

    # Hold out test machines first
    gss_test = GroupShuffleSplit(n_splits=1, test_size=test_size, random_state=random_state)
    train_val_idx, test_idx = next(gss_test.split(X, y, groups=groups))

    # Split remaining machines into train and validation
    rel_val = val_size / max(1.0 - test_size, 0.1)
    gss_val = GroupShuffleSplit(n_splits=1, test_size=rel_val, random_state=random_state + 1)
    tr_rel_idx, val_rel_idx = next(gss_val.split(X.iloc[train_val_idx], y[train_val_idx], groups=groups[train_val_idx]))
    train_idx = train_val_idx[tr_rel_idx]
    val_idx = train_val_idx[val_rel_idx]

    X_train, y_train = X.iloc[train_idx], y[train_idx]
    X_val, y_val = X.iloc[val_idx], y[val_idx]
    X_test, y_test = X.iloc[test_idx], y[test_idx]

    candidates = {
        "logistic_regression": LogisticRegression(max_iter=1500, class_weight="balanced", random_state=random_state),
        "random_forest": RandomForestClassifier(
            n_estimators=180, max_depth=12, min_samples_leaf=2, class_weight="balanced", random_state=random_state, n_jobs=-1
        ),
        "gradient_boosting": GradientBoostingClassifier(
            n_estimators=150, learning_rate=0.08, max_depth=4, random_state=random_state
        ),
    }

    if algorithm_override and algorithm_override in candidates:
        candidates = {algorithm_override: candidates[algorithm_override]}

    comparison: dict[str, Any] = {}
    best_name = ""
    best_val_score = -1.0
    best_pipe: Optional[Pipeline] = None

    step = 0
    for name, clf in candidates.items():
        step += 1
        if progress_cb:
            progress_cb(25.0 + step * 15.0, f"validating_{name}")
        pipe = Pipeline([("scaler", StandardScaler()), ("clf", clf)])
        pipe.fit(X_train, y_train)
        val_pred = pipe.predict(X_val)
        bal_acc = float(balanced_accuracy_score(y_val, val_pred))
        macro_f1 = float(f1_score(y_val, val_pred, average="macro"))
        comparison[name] = {
            "val_balanced_accuracy": round(bal_acc, 4),
            "val_macro_f1": round(macro_f1, 4),
        }
        if macro_f1 > best_val_score:
            best_val_score = macro_f1
            best_name = name
            best_pipe = pipe

    assert best_pipe is not None
    if progress_cb:
        progress_cb(80.0, "evaluating_test_set")

    t0 = time.perf_counter()
    test_pred = best_pipe.predict(X_test)
    test_probs = best_pipe.predict_proba(X_test)
    latency_ms = ((time.perf_counter() - t0) * 1000.0) / max(len(X_test), 1)

    classes = list(best_pipe.classes_)
    cls_to_i = {c: i for i, c in enumerate(classes)}
    y_test_idx = np.asarray([cls_to_i[c] for c in y_test])

    cm = confusion_matrix(y_test, test_pred, labels=classes)
    rep = classification_report(y_test, test_pred, labels=classes, output_dict=True, zero_division=0)

    metrics = {
        "selected_algorithm": best_name,
        "validation_comparison": comparison,
        "test_accuracy": round(float(accuracy_score(y_test, test_pred)), 4),
        "test_balanced_accuracy": round(float(balanced_accuracy_score(y_test, test_pred)), 4),
        "test_precision_macro": round(float(precision_score(y_test, test_pred, average="macro", zero_division=0)), 4),
        "test_recall_macro": round(float(recall_score(y_test, test_pred, average="macro", zero_division=0)), 4),
        "test_f1_macro": round(float(f1_score(y_test, test_pred, average="macro", zero_division=0)), 4),
        "test_f1_weighted": round(float(f1_score(y_test, test_pred, average="weighted", zero_division=0)), 4),
        "test_brier_score": round(_multiclass_brier(y_test_idx, test_probs, len(classes)), 4),
        "inference_latency_ms_per_sample": round(float(latency_ms), 4),
        "classes": classes,
        "confusion_matrix": cm.tolist(),
        "per_class": {c: {k: round(float(v), 4) for k, v in rep[c].items()} for c in classes},
        "split_sizes": {"train": len(X_train), "val": len(X_val), "test": len(X_test)},
        "train_machines": sorted(set(groups[train_idx])),
        "val_machines": sorted(set(groups[val_idx])),
        "test_machines": sorted(set(groups[test_idx])),
    }

    bundle = {
        "pipeline": best_pipe,
        "feature_names": list(CANONICAL_VIBRATION_FEATURES),
        "classes": classes,
        "train_mean": X_train.mean().to_numpy(dtype=np.float64),
        "train_std": X_train.std(ddof=0).to_numpy(dtype=np.float64),
        "metrics": metrics,
        "algorithm": best_name,
    }
    return bundle


def train_anomaly_detector(df: pd.DataFrame, random_state: int = 42) -> dict[str, Any]:
    """Train IsolationForest strictly on normal (Healthy) windows across operating regimes."""
    groups = df["machine_id"].values
    gss = GroupShuffleSplit(n_splits=1, test_size=0.25, random_state=random_state)
    tr_idx, te_idx = next(gss.split(df, groups=groups))

    df_train_all = df.iloc[tr_idx]
    df_test_all = df.iloc[te_idx]

    X_train_normal = df_train_all[df_train_all["wear_class"] == "Healthy"][CANONICAL_VIBRATION_FEATURES]
    pipe = Pipeline([
        ("scaler", StandardScaler()),
        ("iforest", IsolationForest(n_estimators=150, contamination=0.05, random_state=random_state, n_jobs=-1)),
    ])
    pipe.fit(X_train_normal)

    # Evaluate separation on held-out test machines (Healthy vs Severe)
    test_healthy = df_test_all[df_test_all["wear_class"] == "Healthy"][CANONICAL_VIBRATION_FEATURES]
    test_severe = df_test_all[df_test_all["wear_class"] == "Severe"][CANONICAL_VIBRATION_FEATURES]
    healthy_flags = pipe.predict(test_healthy) == -1
    severe_flags = pipe.predict(test_severe) == -1

    metrics = {
        "normal_train_samples": int(len(X_train_normal)),
        "test_healthy_false_alarm_rate": round(float(np.mean(healthy_flags)), 4) if len(test_healthy) else None,
        "test_severe_detection_rate": round(float(np.mean(severe_flags)), 4) if len(test_severe) else None,
    }

    return {
        "pipeline": pipe,
        "feature_names": list(CANONICAL_VIBRATION_FEATURES),
        "normal_mean": X_train_normal.mean().to_numpy(dtype=np.float64),
        "normal_std": X_train_normal.std(ddof=0).to_numpy(dtype=np.float64),
        "metrics": metrics,
        "algorithm": "isolation_forest",
    }


def run_bootstrap_training() -> dict[str, Any]:
    """Build dataset, train & evaluate vibration + anomaly models, and register in DB."""
    settings = get_settings()
    Base.metadata.create_all(bind=engine)

    csv_path = settings.datasets_dir / "processed" / "vertex_physical_vibration_v1.csv"
    df = build_physical_vibration_dataset(csv_path, n_machines=24, windows_per_machine=36, seed=2026)
    csv_hash = sha256_file(csv_path)

    manifest_payload = {
        "name": "vertex_physical_vibration_v1",
        "version": "1.0.0",
        "classification": "synthetic",
        "source": "VERTEX 2.0 Physical Waveform Simulator + NumPy/SciPy DSP Pipeline",
        "license": "MIT (Project Generated)",
        "file_path": str(csv_path.relative_to(ROOT_DIR)).replace("\\", "/"),
        "checksum": csv_hash,
        "record_count": len(df),
        "schema": {c: str(df[c].dtype) for c in df.columns},
        "units": {
            "rms_g": "g",
            "peak_g": "g",
            "velocity_rms_mms": "mm/s",
            "dominant_freq_hz": "Hz",
            "spectral_centroid_hz": "Hz",
            "rpm": "RPM",
        },
        "labels": df["wear_class"].value_counts().to_dict(),
        "limitations": [
            "Generated from mathematical vibration simulation; not real industrial field recordings.",
            "Trained models evaluate simulated/consistent DSP signatures and require field validation on real hardware.",
        ],
    }
    manifest_path = settings.datasets_dir / "manifests" / "vertex_physical_vibration_v1.json"
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps(manifest_payload, indent=2), encoding="utf-8")

    vib_bundle = train_and_evaluate_vibration(df)
    anom_bundle = train_anomaly_detector(df)

    vib_rel = "artifacts/vibration_v2_0_0.joblib"
    anom_rel = "artifacts/anomaly_iforest_v2_0_0.joblib"
    vib_sha = atomic_save_bundle(vib_bundle, settings.models_dir / vib_rel)
    anom_sha = atomic_save_bundle(anom_bundle, settings.models_dir / anom_rel)

    with db_session() as db:
        if not db.query(DatasetManifest).filter(DatasetManifest.name == "vertex_physical_vibration_v1").first():
            db.add(
                DatasetManifest(
                    name=manifest_payload["name"],
                    version=manifest_payload["version"],
                    classification=manifest_payload["classification"],
                    source=manifest_payload["source"],
                    license=manifest_payload["license"],
                    file_path=manifest_payload["file_path"],
                    checksum=csv_hash,
                    record_count=len(df),
                    schema_json=manifest_payload["schema"],
                    units_json=manifest_payload["units"],
                    labels_json=manifest_payload["labels"],
                    limitations_json=manifest_payload["limitations"],
                    status="registered",
                )
            )

        # Deactivate prior models for clean bootstrap
        db.query(ModelVersion).filter(ModelVersion.modality.in_(["vibration", "anomaly"])).update({"is_active": False})

        vib_existing = db.query(ModelVersion).filter(ModelVersion.model_id == "vertex-vib-clf", ModelVersion.version == "2.0.0").first()
        if vib_existing:
            vib_existing.algorithm = vib_bundle["algorithm"]
            vib_existing.metrics_json = vib_bundle["metrics"]
            vib_existing.artifact_path = vib_rel
            vib_existing.artifact_checksum = vib_sha
            vib_existing.status = "active"
            vib_existing.is_active = True
        else:
            db.add(
                ModelVersion(
                    model_id="vertex-vib-clf",
                    name="VERTEX Vibration Condition Classifier",
                    modality="vibration",
                    version="2.0.0",
                    algorithm=vib_bundle["algorithm"],
                    training_date=datetime.now(timezone.utc),
                    dataset_version="vertex_physical_vibration_v1:1.0.0",
                    feature_schema_json=vib_bundle["feature_names"],
                    preprocessing_json={"scaler": "StandardScaler", "pipeline_fit_scope": "train_only", "group_split": "machine_id"},
                    metrics_json=vib_bundle["metrics"],
                    artifact_path=vib_rel,
                    artifact_checksum=vib_sha,
                    runtime_requirements_json={"python": "3.12", "scikit-learn": "1.5.2"},
                    status="active",
                    is_active=True,
                    known_limitations="Trained on physically simulated triaxial waveforms; validate on target machine before field reliance.",
                )
            )

        anom_existing = db.query(ModelVersion).filter(ModelVersion.model_id == "vertex-anom-iforest", ModelVersion.version == "2.0.0").first()
        if anom_existing:
            anom_existing.metrics_json = anom_bundle["metrics"]
            anom_existing.artifact_path = anom_rel
            anom_existing.artifact_checksum = anom_sha
            anom_existing.status = "active"
            anom_existing.is_active = True
        else:
            db.add(
                ModelVersion(
                    model_id="vertex-anom-iforest",
                    name="VERTEX Operating-Context Anomaly Detector",
                    modality="anomaly",
                    version="2.0.0",
                    algorithm="isolation_forest",
                    training_date=datetime.now(timezone.utc),
                    dataset_version="vertex_physical_vibration_v1:1.0.0",
                    feature_schema_json=anom_bundle["feature_names"],
                    preprocessing_json={"scaler": "StandardScaler", "trained_on": "Healthy_only"},
                    metrics_json=anom_bundle["metrics"],
                    artifact_path=anom_rel,
                    artifact_checksum=anom_sha,
                    runtime_requirements_json={"python": "3.12", "scikit-learn": "1.5.2"},
                    status="active",
                    is_active=True,
                    known_limitations="Outputs statistical anomaly index relative to normal simulated operating envelope; not a failure probability.",
                )
            )

    return {
        "dataset_rows": len(df),
        "vibration_metrics": vib_bundle["metrics"],
        "anomaly_metrics": anom_bundle["metrics"],
    }


if __name__ == "__main__":
    result = run_bootstrap_training()
    print(json.dumps(result, indent=2))
