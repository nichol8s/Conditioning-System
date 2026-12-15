"""
Thermal Analysis Engine.

Distinguishes explicitly between:
1. Configurable asset-specific rule thresholds (Normal / Elevated / Overheating)
2. Statistical baseline deviation & rate-of-change analysis
3. Optional trained ML thermal anomaly prediction (when registered)
"""

from __future__ import annotations

import math
from typing import Any, Optional

import numpy as np
import pandas as pd
from sqlalchemy.orm import Session

from app.database.models import Asset
from app.ml.registry import get_active_model, load_verified_bundle


def c_to_f(temp_c: float) -> float:
    return (temp_c * 9.0 / 5.0) + 32.0


def f_to_c(temp_f: float) -> float:
    return (temp_f - 32.0) * 5.0 / 9.0


def analyze_thermal(
    db: Session,
    asset: Asset,
    current_temp_c: float,
    history_temps_c: Optional[list[float]] = None,
    history_timestamps_s: Optional[list[float]] = None,
    ambient_temp_c: Optional[float] = 25.0,
    rpm: Optional[float] = None,
    load_pct: Optional[float] = None,
) -> dict[str, Any]:
    """Perform thermal condition, rate-of-change, and statistical anomaly evaluation."""
    if not math.isfinite(current_temp_c):
        raise ValueError("current_temp_c must be finite")

    # Sensor plausibility check (standard industrial RTD/thermocouple range)
    sensor_quality = "ok"
    if current_temp_c < -40.0 or current_temp_c > 350.0:
        sensor_quality = "implausible_reading"

    baseline = float(asset.baseline_temp_c)
    warn_limit = float(asset.warn_temp_c)
    max_limit = float(asset.max_temp_c)

    deviation_c = float(current_temp_c - baseline)
    ambient_delta_c = float(current_temp_c - ambient_temp_c) if ambient_temp_c is not None else None

    # Rule-based classification using asset-specific thresholds (never universal constants)
    if sensor_quality != "ok":
        rule_status = "sensor_fault"
    elif current_temp_c >= max_limit:
        rule_status = "overheating"
    elif current_temp_c >= warn_limit:
        rule_status = "elevated"
    else:
        rule_status = "normal"

    # Rate of temperature change (degC/min)
    rate_c_per_min = 0.0
    if history_temps_c and len(history_temps_c) >= 2:
        temps = np.asarray([t for t in history_temps_c if t is not None and math.isfinite(t)], dtype=np.float64)
        if temps.size >= 2:
            if history_timestamps_s and len(history_timestamps_s) == len(history_temps_c):
                ts = np.asarray(history_timestamps_s, dtype=np.float64)
                dt_min = max((ts[-1] - ts[0]) / 60.0, 1e-4)
            else:
                dt_min = max((temps.size - 1) / 60.0, 1e-4)
            slope_per_s = float(np.polyfit(np.linspace(0, dt_min, temps.size), temps, 1)[0])
            rate_c_per_min = slope_per_s

    # Statistical anomaly check against history
    stat_z = 0.0
    stat_anomaly = False
    if history_temps_c and len(history_temps_c) >= 5:
        hist = np.asarray([t for t in history_temps_c if t is not None and math.isfinite(t)], dtype=np.float64)
        if hist.size >= 5:
            mu = float(np.mean(hist))
            sd = max(float(np.std(hist)), 0.8)
            stat_z = float((current_temp_c - mu) / sd)
            stat_anomaly = abs(stat_z) > 3.0

    # Optional ML thermal model if registered
    ml_prediction: Optional[dict[str, Any]] = None
    thermal_model = get_active_model(db, "thermal")
    if thermal_model is not None:
        try:
            bundle = load_verified_bundle(thermal_model)
            feat_map = {
                "temp_c": float(current_temp_c),
                "temp_delta_ambient": float(ambient_delta_c if ambient_delta_c is not None else current_temp_c - 25.0),
                "rate_c_per_min": float(rate_c_per_min),
                "rpm_norm": float((rpm or asset.nominal_rpm) / 1800.0),
                "load_norm": float((load_pct if load_pct is not None else 50.0) / 100.0),
            }
            expected = bundle["feature_names"]
            if all(k in feat_map for k in expected):
                X_df = pd.DataFrame([[feat_map[k] for k in expected]], columns=expected)
                raw = float(bundle["pipeline"].decision_function(X_df)[0])
                ml_prediction = {
                    "model_version": thermal_model.version,
                    "is_anomalous": raw < 0.0,
                    "raw_score": round(raw, 4),
                }
        except Exception:
            ml_prediction = None

    return {
        "asset_id": asset.id,
        "sensor_quality": sensor_quality,
        "current_temp_c": round(float(current_temp_c), 2),
        "current_temp_f": round(c_to_f(float(current_temp_c)), 2),
        "baseline_temp_c": round(baseline, 2),
        "warn_limit_c": round(warn_limit, 2),
        "max_limit_c": round(max_limit, 2),
        "deviation_from_baseline_c": round(deviation_c, 2),
        "ambient_delta_c": round(ambient_delta_c, 2) if ambient_delta_c is not None else None,
        "rate_of_change_c_per_min": round(rate_c_per_min, 3),
        "rule_status": rule_status,
        "statistical_anomaly": {
            "is_anomalous": bool(stat_anomaly),
            "z_score": round(stat_z, 2),
            "method": "rolling_history_z_score",
        },
        "ml_prediction": ml_prediction,
        "limitations": "Thresholds are asset-configured operating limits, not universal safety certifications.",
    }
