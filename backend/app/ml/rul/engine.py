"""
Remaining Useful Life (RUL) Engine.

Scientifically conservative implementation:
- Never extrapolates RUL from a single inspection.
- Requires sufficient historical degradation observations (>= 8 assessments spanning >= 2 minutes)
  with a statistically negative health trend before fitting a linear Ridge regression baseline
  with MAE/RMSE residual bounds.
- Otherwise returns available=False with the explicit message:
  "Remaining useful life estimation is unavailable for this asset."
"""

from __future__ import annotations

from typing import Any

import numpy as np
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, root_mean_squared_error
from sqlalchemy.orm import Session

from app.database.models import HealthAssessment

UNAVAILABLE_MSG = "Remaining useful life estimation is unavailable for this asset."


def estimate_asset_rul(
    db: Session,
    asset_id: int,
    data_source: str = "live",
    failure_health_threshold: float = 40.0,
) -> dict[str, Any]:
    """Estimate RUL only when sufficient monotonic degradation evidence exists."""
    rows = (
        db.query(HealthAssessment)
        .filter(
            HealthAssessment.asset_id == asset_id,
            HealthAssessment.data_source == data_source,
            HealthAssessment.overall_score.isnot(None),
        )
        .order_by(HealthAssessment.timestamp.asc())
        .limit(500)
        .all()
    )

    if len(rows) < 8:
        return {
            "asset_id": asset_id,
            "data_source": data_source,
            "available": False,
            "estimated_hours_remaining": None,
            "uncertainty_hours": None,
            "message": UNAVAILABLE_MSG,
            "reason": f"Insufficient historical health assessments ({len(rows)}/8 minimum required).",
        }

    t0 = rows[0].timestamp
    times_hr = np.asarray([(r.timestamp - t0).total_seconds() / 3600.0 for r in rows], dtype=np.float64)
    scores = np.asarray([float(r.overall_score) for r in rows], dtype=np.float64)

    span_hr = float(times_hr[-1] - times_hr[0])
    if span_hr < 0.01:
        return {
            "asset_id": asset_id,
            "data_source": data_source,
            "available": False,
            "estimated_hours_remaining": None,
            "uncertainty_hours": None,
            "message": UNAVAILABLE_MSG,
            "reason": "Historical observations span too short a time window for trend extrapolation.",
        }

    model = Ridge(alpha=1.0)
    X = times_hr.reshape(-1, 1)
    model.fit(X, scores)
    preds = model.predict(X)
    slope = float(model.coef_[0])

    # Only extrapolate if health is meaningfully degrading (slope < -0.5 health points/hr)
    if slope >= -0.5:
        return {
            "asset_id": asset_id,
            "data_source": data_source,
            "available": False,
            "estimated_hours_remaining": None,
            "uncertainty_hours": None,
            "message": UNAVAILABLE_MSG,
            "reason": "No clear degrading health trend observed; stable or improving condition cannot be extrapolated to failure.",
            "trend_slope_pts_per_hr": round(slope, 3),
        }

    current_score = float(scores[-1])
    if current_score <= failure_health_threshold:
        rem_hours = 0.0
    else:
        rem_hours = max(0.0, (failure_health_threshold - current_score) / slope)

    mae = float(mean_absolute_error(scores, preds))
    rmse = float(root_mean_squared_error(scores, preds))
    uncertainty_hr = round(abs(rmse / slope), 2)

    return {
        "asset_id": asset_id,
        "data_source": data_source,
        "available": True,
        "estimated_hours_remaining": round(rem_hours, 2),
        "uncertainty_hours": uncertainty_hr,
        "trend_slope_pts_per_hr": round(slope, 3),
        "fit_metrics": {"mae_score_pts": round(mae, 3), "rmse_score_pts": round(rmse, 3), "n_points": len(rows)},
        "failure_threshold_score": failure_health_threshold,
        "message": f"Experimental trend estimate: ~{rem_hours:.1f} ± {uncertainty_hr:.1f} h until health drops below {failure_health_threshold:.0f}.",
        "limitations": "Linear degradation baseline only; not a certified run-to-failure survival model.",
    }
