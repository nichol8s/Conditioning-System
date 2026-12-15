"""
Vibration Condition Classification Engine.

Uses physically consistent DSP-extracted features, strict schema validation,
pipeline-encapsulated preprocessing, OOD checking, and low-confidence abstention.
"""

from __future__ import annotations

import math
import time
from typing import Any

import numpy as np
import pandas as pd
from sqlalchemy.orm import Session

from app.database.models import ModelVersion
from app.ml.registry import get_active_model, load_verified_bundle

CANONICAL_VIBRATION_FEATURES = [
    "rms_g",
    "peak_g",
    "crest_factor",
    "kurtosis",
    "skewness",
    "dominant_freq_hz",
    "spectral_centroid_hz",
    "spectral_entropy",
    "low_band_energy",
    "high_band_energy",
    "velocity_rms_mms",
    "rpm_norm",
]


def features_from_signal_analysis(analysis: dict[str, Any], rpm: float = 1800.0) -> dict[str, float]:
    """Map DSP signal analysis output into the canonical vibration ML feature dictionary."""
    tf = analysis["time_features"]
    ff = analysis["frequency_features"]
    return {
        "rms_g": float(tf["rms"]),
        "peak_g": float(tf["peak_amplitude"]),
        "crest_factor": float(tf["crest_factor"]),
        "kurtosis": float(tf["kurtosis"]),
        "skewness": float(tf["skewness"]),
        "dominant_freq_hz": float(ff["dominant_freq_hz"]),
        "spectral_centroid_hz": float(ff["spectral_centroid_hz"]),
        "spectral_entropy": float(ff["spectral_entropy"]),
        "low_band_energy": float(ff["low_band_energy"]),
        "high_band_energy": float(ff["high_band_energy"]),
        "velocity_rms_mms": float(tf["velocity_rms_mms"] or 0.0),
        "rpm_norm": float(rpm / 1800.0),
    }


def predict_vibration_condition(
    db: Session,
    features: dict[str, float],
    min_confidence: float = 0.55,
    ood_z_threshold: float = 6.0,
) -> dict[str, Any]:
    """Run vibration condition inference using the active verified model."""
    t0 = time.perf_counter()
    model_row: ModelVersion | None = get_active_model(db, "vibration")
    if model_row is None:
        return {
            "available": False,
            "model_status": "unavailable",
            "predicted_class": "unknown",
            "confidence": None,
            "probabilities": {},
            "ood_detected": False,
            "abstained": True,
            "reason": "No active vibration classification model is registered.",
            "model_version": None,
        }

    bundle = load_verified_bundle(model_row)
    expected_features: list[str] = bundle["feature_names"]

    missing = [f for f in expected_features if f not in features or features[f] is None]
    if missing:
        raise ValueError(f"Missing required vibration features: {missing}")

    row_vals = []
    for f in expected_features:
        val = float(features[f])
        if not math.isfinite(val):
            raise ValueError(f"Non-finite value for feature '{f}': {val}")
        row_vals.append(val)

    X_df = pd.DataFrame([row_vals], columns=expected_features)
    pipeline = bundle["pipeline"]
    classes: list[str] = list(bundle["classes"])

    # Out-of-distribution check against training feature statistics
    train_mean = np.asarray(bundle.get("train_mean", np.zeros(len(expected_features))), dtype=np.float64)
    train_std = np.asarray(bundle.get("train_std", np.ones(len(expected_features))), dtype=np.float64)
    train_std = np.where(train_std < 1e-6, 1.0, train_std)
    z_scores = np.abs((np.asarray(row_vals) - train_mean) / train_std)
    max_z = float(np.max(z_scores))
    mean_z = float(np.mean(z_scores))
    ood_detected = bool(max_z > ood_z_threshold or mean_z > 3.5)

    probs = pipeline.predict_proba(X_df)[0]
    prob_map = {cls: round(float(p), 4) for cls, p in zip(classes, probs)}
    best_idx = int(np.argmax(probs))
    best_class = classes[best_idx]
    confidence = float(probs[best_idx])

    abstained = False
    reason = None
    if confidence < min_confidence:
        abstained = True
        best_class = "unknown"
        reason = f"Low prediction confidence ({confidence:.2f} < {min_confidence:.2f}); insufficient evidence."
    elif ood_detected and confidence < 0.85:
        abstained = True
        best_class = "unknown"
        reason = f"Input lies outside training distribution (max |z|={max_z:.2f})."

    latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    top_z_features = [
        {"feature": expected_features[i], "z_score": round(float(z_scores[i]), 2)}
        for i in np.argsort(z_scores)[::-1][:3]
    ]

    return {
        "available": True,
        "model_status": model_row.status,
        "model_id": model_row.model_id,
        "model_version": model_row.version,
        "model_version_id": model_row.id,
        "algorithm": model_row.algorithm,
        "predicted_class": best_class,
        "confidence": round(confidence, 4),
        "probabilities": prob_map,
        "ood_detected": ood_detected,
        "abstained": abstained,
        "reason": reason,
        "max_ood_z": round(max_z, 2),
        "top_deviating_features": top_z_features,
        "inference_latency_ms": latency_ms,
    }
