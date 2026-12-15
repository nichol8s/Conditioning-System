"""
Anomaly Detection Engine (Isolation Forest baseline with operating-context features).

Explicitly distinguishes anomaly scores from calibrated failure probabilities.
"""

from __future__ import annotations

import math
import time
from typing import Any

import numpy as np
import pandas as pd
from sqlalchemy.orm import Session

from app.ml.registry import get_active_model, load_verified_bundle


def detect_anomaly(
    db: Session,
    features: dict[str, float],
    sensitivity: float = 0.5,
) -> dict[str, Any]:
    """
    Evaluate operating-regime-aware anomaly score.
    sensitivity in [0.0, 1.0]: higher sensitivity lowers the anomaly decision threshold.
    """
    t0 = time.perf_counter()
    model_row = get_active_model(db, "anomaly")
    if model_row is None:
        return {
            "available": False,
            "model_status": "unavailable",
            "is_anomalous": False,
            "anomaly_score": None,
            "raw_decision_score": None,
            "threshold": None,
            "reason": "No active anomaly detection model is registered.",
            "model_version": None,
        }

    bundle = load_verified_bundle(model_row)
    expected_features: list[str] = bundle["feature_names"]
    missing = [f for f in expected_features if f not in features or features[f] is None]
    if missing:
        raise ValueError(f"Missing required anomaly features: {missing}")

    row_vals = [float(features[f]) for f in expected_features]
    if not all(math.isfinite(v) for v in row_vals):
        raise ValueError("Non-finite feature value passed to anomaly detector")

    X_df = pd.DataFrame([row_vals], columns=expected_features)
    pipeline = bundle["pipeline"]

    # IsolationForest.decision_function: positive = normal, negative = outlier
    raw_score = float(pipeline.decision_function(X_df)[0])
    # Map decision threshold using sensitivity: default threshold = 0.0; sensitive shifts upward
    threshold = float((sensitivity - 0.5) * 0.15)
    is_anomalous = raw_score < threshold

    # Bounded heuristic anomaly index [0, 1] for visualization (explicitly NOT a failure probability)
    anomaly_index = float(1.0 / (1.0 + math.exp(6.0 * (raw_score - threshold))))

    # Feature-level deviation from normal baseline
    normal_mean = np.asarray(bundle.get("normal_mean", np.zeros(len(expected_features))), dtype=np.float64)
    normal_std = np.asarray(bundle.get("normal_std", np.ones(len(expected_features))), dtype=np.float64)
    normal_std = np.where(normal_std < 1e-6, 1.0, normal_std)
    z_devs = (np.asarray(row_vals) - normal_mean) / normal_std
    top_contributors = [
        {
            "feature": expected_features[i],
            "value": round(float(row_vals[i]), 4),
            "z_deviation_from_normal": round(float(z_devs[i]), 2),
        }
        for i in np.argsort(np.abs(z_devs))[::-1][:4]
    ]

    return {
        "available": True,
        "model_status": model_row.status,
        "model_id": model_row.model_id,
        "model_version": model_row.version,
        "model_version_id": model_row.id,
        "algorithm": model_row.algorithm,
        "is_anomalous": bool(is_anomalous),
        "anomaly_score": round(anomaly_index, 4),
        "raw_decision_score": round(raw_score, 4),
        "threshold": round(threshold, 4),
        "score_interpretation": "Statistical Isolation Forest anomaly index (0=normal, 1=strong outlier); not a calibrated failure probability.",
        "top_contributors": top_contributors,
        "inference_latency_ms": round((time.perf_counter() - t0) * 1000.0, 2),
    }
