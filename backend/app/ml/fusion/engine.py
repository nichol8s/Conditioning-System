"""
Multimodal Health Fusion Engine.

Combines available modalities into a transparent 0-100 health index while:
- Preventing double-counting between vibration classifier and vibration-based anomaly detector
- Renormalizing weights only over valid, non-stale modalities
- Enforcing critical single-modality overrides so severe faults are never masked by averaging
- Returning explicit 'unknown' / insufficient-data states when evidence is missing
"""

from __future__ import annotations

from typing import Any, Optional

DEFAULT_WEIGHTS = {
    "vibration": 0.40,
    "vision": 0.25,
    "thermal": 0.20,
    "anomaly": 0.15,
}


def _score_to_category(score: Optional[float]) -> str:
    if score is None:
        return "unknown"
    if score >= 80.0:
        return "Healthy"
    if score >= 60.0:
        return "Moderate wear"
    if score >= 40.0:
        return "High risk"
    return "Critical"


def _vibration_to_health(vib: dict[str, Any]) -> tuple[Optional[float], float, list[str]]:
    if not vib or not vib.get("available") or vib.get("abstained"):
        return None, 0.0, []
    cls = vib.get("predicted_class", "unknown")
    probs = vib.get("probabilities", {})
    conf = float(vib.get("confidence") or 0.5)
    warnings: list[str] = []

    if probs and all(k in probs for k in ("Healthy", "Moderate", "Severe")):
        score = 95.0 * float(probs["Healthy"]) + 65.0 * float(probs["Moderate"]) + 20.0 * float(probs["Severe"])
    elif cls == "Healthy":
        score = 92.0
    elif cls in ("Moderate", "Moderate wear"):
        score = 68.0
    elif cls in ("Severe", "Severe wear", "Worn"):
        score = 22.0
    else:
        return None, 0.0, []

    if cls in ("Severe", "Severe wear", "Worn") and conf >= 0.70:
        warnings.append(f"Critical vibration condition predicted ({cls}, confidence={conf:.0%}).")
    return round(score, 2), conf, warnings


def _vision_to_health(vis: dict[str, Any]) -> tuple[Optional[float], float, list[str]]:
    if not vis or vis.get("predicted_class") in (None, "unknown"):
        return None, 0.0, []
    cls = vis["predicted_class"]
    conf = float(vis.get("confidence") or 0.5)
    warnings: list[str] = []
    if cls == "no_obvious_corrosion":
        score = 92.0
    elif cls == "corrosion_suspected_moderate":
        score = 65.0
    elif cls == "corrosion_suspected_severe":
        score = 30.0
        warnings.append("Severe surface corrosion indicator detected in inspection image.")
    else:
        return None, 0.0, []
    # Discount experimental heuristic confidence slightly
    eff_conf = conf * (0.75 if vis.get("model_status") == "experimental" else 1.0)
    return round(score, 2), eff_conf, warnings


def _thermal_to_health(therm: dict[str, Any]) -> tuple[Optional[float], float, list[str]]:
    if not therm or therm.get("sensor_quality") != "ok":
        return None, 0.0, ["Thermal sensor reading implausible or unavailable."] if therm else []
    status = therm.get("rule_status")
    temp = float(therm.get("current_temp_c", 25.0))
    warn_lim = float(therm.get("warn_limit_c", 65.0))
    max_lim = float(therm.get("max_limit_c", 80.0))
    warnings: list[str] = []

    if status == "overheating":
        overshoot = max(0.0, temp - max_lim)
        score = max(10.0, 35.0 - overshoot * 1.5)
        warnings.append(f"Critical overheating: {temp:.1f}°C >= limit {max_lim:.1f}°C.")
    elif status == "elevated":
        frac = (temp - warn_lim) / max(max_lim - warn_lim, 1.0)
        score = 75.0 - 25.0 * min(1.0, max(0.0, frac))
        warnings.append(f"Elevated temperature warning: {temp:.1f}°C >= {warn_lim:.1f}°C.")
    else:
        score = 94.0

    if therm.get("rate_of_change_c_per_min", 0.0) > 3.0:
        score = max(15.0, score - 12.0)
        warnings.append(f"Rapid thermal rise ({therm['rate_of_change_c_per_min']:.2f} °C/min).")

    return round(score, 2), 0.90, warnings


def _anomaly_to_health(anom: dict[str, Any]) -> tuple[Optional[float], float, list[str]]:
    if not anom or not anom.get("available") or anom.get("anomaly_score") is None:
        return None, 0.0, []
    idx = float(anom["anomaly_score"])
    score = max(15.0, 100.0 * (1.0 - 0.8 * idx))
    warnings: list[str] = []
    if anom.get("is_anomalous") and idx > 0.82:
        warnings.append(f"Strong statistical anomaly detected (index={idx:.2f}).")
    return round(score, 2), 0.75, warnings


def fuse_modalities(
    vibration_result: Optional[dict[str, Any]] = None,
    vision_result: Optional[dict[str, Any]] = None,
    thermal_result: Optional[dict[str, Any]] = None,
    anomaly_result: Optional[dict[str, Any]] = None,
    weights: Optional[dict[str, float]] = None,
    sensor_available: bool = True,
    stale_data: bool = False,
) -> dict[str, Any]:
    """Combine available modality indicators into a transparent health assessment."""
    base_weights = dict(DEFAULT_WEIGHTS)
    if weights:
        for k, v in weights.items():
            if k in base_weights and v >= 0:
                base_weights[k] = float(v)

    if not sensor_available or stale_data:
        return {
            "overall_score": None,
            "condition_category": "unknown",
            "available_modalities": [],
            "missing_modalities": ["vibration", "vision", "thermal", "anomaly"],
            "data_coverage": 0.0,
            "confidence": None,
            "contributing_factors": {},
            "critical_warnings": [
                "Sensor unavailable or measurements are stale; health score withheld."
            ],
            "override_triggered": False,
            "model_versions": {},
            "note": "Health score is not a calibrated probability of failure.",
        }

    scorers = {
        "vibration": (_vibration_to_health(vibration_result or {}), vibration_result),
        "vision": (_vision_to_health(vision_result or {}), vision_result),
        "thermal": (_thermal_to_health(thermal_result or {}), thermal_result),
        "anomaly": (_anomaly_to_health(anomaly_result or {}), anomaly_result),
    }

    available_scores: dict[str, float] = {}
    available_confs: dict[str, float] = {}
    critical_warnings: list[str] = []
    missing: list[str] = []
    model_versions: dict[str, str] = {}

    for mod, ((sc, cf, warns), raw) in scorers.items():
        critical_warnings.extend(warns)
        if sc is None:
            missing.append(mod)
        else:
            available_scores[mod] = sc
            available_confs[mod] = cf
            if raw and raw.get("model_version"):
                model_versions[mod] = str(raw["model_version"])

    if not available_scores:
        return {
            "overall_score": None,
            "condition_category": "unknown",
            "available_modalities": [],
            "missing_modalities": missing,
            "data_coverage": 0.0,
            "confidence": None,
            "contributing_factors": {},
            "critical_warnings": critical_warnings or ["Insufficient valid modality evidence."],
            "override_triggered": False,
            "model_versions": model_versions,
            "note": "Health score is not a calibrated probability of failure.",
        }

    # Prevent double-counting vibration evidence when both vibration classifier & vibration-based anomaly exist
    eff_weights: dict[str, float] = {}
    for mod in available_scores:
        w = base_weights[mod]
        if mod == "anomaly" and "vibration" in available_scores:
            w *= 0.5  # Reduce correlated vibration double-counting
        eff_weights[mod] = w

    total_w = sum(eff_weights.values())
    if total_w <= 0:
        eff_weights = {m: 1.0 / len(available_scores) for m in available_scores}
    else:
        eff_weights = {m: w / total_w for m, w in eff_weights.items()}

    weighted_score = sum(available_scores[m] * eff_weights[m] for m in available_scores)
    avg_conf = sum(available_confs[m] * eff_weights[m] for m in available_scores)

    # Independent critical safety override: a critical single modality cannot be masked by other healthy scores
    override_triggered = False
    category = _score_to_category(weighted_score)
    if thermal_result and thermal_result.get("rule_status") == "overheating":
        override_triggered = True
        weighted_score = min(weighted_score, 35.0)
        category = "Critical"
    elif vibration_result and vibration_result.get("predicted_class") in ("Severe", "Severe wear", "Worn") and (vibration_result.get("confidence") or 0) >= 0.70:
        override_triggered = True
        weighted_score = min(weighted_score, 38.0)
        category = "Critical"

    total_possible_w = sum(base_weights.values())
    coverage = sum(base_weights[m] for m in available_scores) / max(total_possible_w, 1e-6)

    contributing_factors = {
        m: {
            "modality_score": available_scores[m],
            "effective_weight": round(eff_weights[m], 4),
            "confidence": round(available_confs[m], 4),
        }
        for m in available_scores
    }

    return {
        "overall_score": round(weighted_score, 2),
        "condition_category": category,
        "available_modalities": list(available_scores.keys()),
        "missing_modalities": missing,
        "data_coverage": round(coverage, 3),
        "confidence": round(avg_conf, 4),
        "contributing_factors": contributing_factors,
        "critical_warnings": critical_warnings,
        "override_triggered": override_triggered,
        "model_versions": model_versions,
        "experimental_weights": base_weights,
        "note": "Experimental weighted health index; not a certified probability of machine failure.",
    }
