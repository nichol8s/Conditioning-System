from datetime import datetime, timezone
import platform
from typing import Any

import httpx
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import create_access_token, get_current_actor, verify_password
from app.database.models import Alert, Asset, HealthAssessment, InspectionRecord, MaintenanceRecord, ModelVersion, Sensor, SystemConfig, User
from app.database.session import check_database_ready, get_db
from app.schemas.common import HealthResponse, ReadinessResponse
from app.schemas.operations import SystemConfigUpdate
from app.workers.acquisition_manager import acquisition_manager

router = APIRouter(tags=["System & Dashboard"])


@router.get("/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    settings = get_settings()
    return HealthResponse(
        status="ok",
        app_name=settings.app_name,
        version=settings.app_version,
        timestamp=datetime.now(timezone.utc),
    )


@router.get("/ready", response_model=ReadinessResponse)
def readiness_check(db: Session = Depends(get_db)) -> ReadinessResponse:
    settings = get_settings()
    db_ok = check_database_ready()
    active_models = db.query(ModelVersion).filter(ModelVersion.is_active.is_(True)).all() if db_ok else []
    models_loaded = len(active_models)
    modalities = {m.modality: {"model_id": m.model_id, "version": m.version, "status": m.status} for m in active_models}
    sensors = db.query(Sensor).all() if db_ok else []
    connected_sensors = sum(1 for s in sensors if s.connection_status in ("connected", "simulated"))

    ollama_ok = False
    if settings.ollama_enabled:
        try:
            r = httpx.get(f"{settings.ollama_base_url.rstrip('/')}/api/tags", timeout=1.5)
            ollama_ok = r.status_code == 200
        except Exception:
            ollama_ok = False

    return ReadinessResponse(
        ready=db_ok,
        database=db_ok,
        models_loaded=models_loaded,
        ollama_available=ollama_ok,
        details={
            "environment": settings.env,
            "backend_available": True,
            "database_available": db_ok,
            "simulation_available": True,
            "assistant_available": ollama_ok,
            "assistant_fallback_available": True,
            "active_sessions": len(acquisition_manager.list_active()),
            "connected_sensors": connected_sensors,
            "total_sensors": len(sensors),
            "modalities": {
                "vibration": modalities.get("vibration", {"status": "unavailable"}),
                "anomaly": modalities.get("anomaly", {"status": "unavailable"}),
                "vision_corrosion_heuristic": {"status": "experimental"},
                "vision_supervised_cnn": {"status": "unavailable"},
                "thermal": {"status": "available_rule_and_statistical"},
                "rul": {"status": "conditional_min_8_degrading_points"},
            },
        },
    )


@router.post("/auth/token")
def login_for_token(username: str, password: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    settings = get_settings()
    user = db.query(User).filter(User.username == username, User.is_active.is_(True)).first()
    if not user or not verify_password(password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    token = create_access_token(user.username, user.role, settings)
    return {"access_token": token, "token_type": "bearer", "role": user.role}


@router.get("/dashboard/summary")
def get_dashboard_summary(
    data_source: str | None = None,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    assets = db.query(Asset).filter(Asset.is_archived.is_(False)).order_by(Asset.id.asc()).all()
    sensors = db.query(Sensor).all()
    active_sessions = acquisition_manager.list_active()

    connected_sensors = sum(1 for s in sensors if s.connection_status in ("connected", "simulated"))
    disconnected_sensors = len(sensors) - connected_sensors

    alerts_q = db.query(Alert).filter(Alert.status.in_(["open", "acknowledged"]))
    health_q = db.query(HealthAssessment)
    insp_q = db.query(InspectionRecord)
    if data_source:
        alerts_q = alerts_q.filter(Alert.data_source == data_source)
        health_q = health_q.filter(HealthAssessment.data_source == data_source)

    open_alerts = alerts_q.order_by(Alert.last_seen_at.desc()).limit(20).all()
    critical_alerts = [a for a in open_alerts if a.severity == "critical"]
    latest_assessments = health_q.order_by(HealthAssessment.timestamp.desc()).limit(10).all()
    recent_inspections = insp_q.order_by(InspectionRecord.timestamp.desc()).limit(6).all()
    open_maint = db.query(MaintenanceRecord).filter(MaintenanceRecord.status.in_(["scheduled", "in_progress"])).count()

    return {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "data_source_filter": data_source or "all",
        "system_status": "critical_alert" if critical_alerts else ("monitoring_active" if active_sessions else "standby"),
        "counts": {
            "registered_assets": len(assets),
            "total_sensors": len(sensors),
            "active_sensors": connected_sensors,
            "disconnected_sensors": disconnected_sensors,
            "open_alerts": len(open_alerts),
            "critical_alerts": len(critical_alerts),
            "open_maintenance_orders": open_maint,
            "active_acquisition_sessions": len(active_sessions),
        },
        "active_sessions": active_sessions,
        "latest_health_assessments": [
            {
                "id": h.id,
                "asset_id": h.asset_id,
                "data_source": h.data_source,
                "overall_score": h.overall_score,
                "condition_category": h.condition_category,
                "data_coverage": h.data_coverage,
                "critical_warnings": h.critical_warnings_json,
                "timestamp": h.timestamp.isoformat(),
            }
            for h in latest_assessments
        ],
        "recent_inspections": [
            {
                "id": i.id,
                "asset_id": i.asset_id,
                "image_filename": i.image_filename,
                "predicted_class": i.predicted_class,
                "confidence": i.confidence,
                "model_status": i.model_status,
                "timestamp": i.timestamp.isoformat(),
            }
            for i in recent_inspections
        ],
        "critical_alert_items": [
            {
                "id": a.id,
                "asset_id": a.asset_id,
                "title": a.title,
                "message": a.message,
                "data_source": a.data_source,
                "last_seen_at": a.last_seen_at.isoformat(),
            }
            for a in critical_alerts[:5]
        ],
    }


@router.get("/config")
def get_system_config(db: Session = Depends(get_db)) -> dict[str, Any]:
    settings = get_settings()
    stored = {row.key: row.value_json for row in db.query(SystemConfig).all()}
    return {
        "runtime": {
            "app_name": settings.app_name,
            "version": settings.app_version,
            "env": settings.env,
            "auth_enabled": settings.auth_enabled,
            "raw_retention_hours": settings.raw_retention_hours,
            "max_upload_mb": settings.max_upload_mb,
            "smtp_enabled": settings.smtp_enabled,
            "smtp_use_mock": settings.smtp_use_mock,
            "smtp_configured": bool(settings.smtp_username and settings.smtp_password),
            "ollama_enabled": settings.ollama_enabled,
            "ollama_model": settings.ollama_model,
            "external_llm_enabled": settings.external_llm_enabled,
        },
        "preferences": stored,
    }


@router.put("/config")
def update_system_config(
    payload: SystemConfigUpdate,
    actor: dict = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    # Block storing secrets in DB config
    forbidden = {"smtp_password", "secret_key", "external_llm_api_key"}
    for k, v in payload.configs.items():
        if k in forbidden:
            raise HTTPException(status_code=400, detail=f"Secret '{k}' must be configured via environment variables only.")
        row = db.query(SystemConfig).filter(SystemConfig.key == k).first()
        if row:
            row.value_json = v if isinstance(v, dict) else {"value": v}
        else:
            db.add(SystemConfig(key=k, value_json=v if isinstance(v, dict) else {"value": v}))
    db.commit()
    return {"updated": list(payload.configs.keys()), "actor": actor["sub"]}


@router.get("/diagnostics")
def get_diagnostics(db: Session = Depends(get_db)) -> dict[str, Any]:
    settings = get_settings()
    ready = readiness_check(db)
    return {
        "python_version": platform.python_version(),
        "os": platform.platform(),
        "database_ok": ready.database,
        "models_loaded": ready.models_loaded,
        "ollama_available": ready.ollama_available,
        "active_sessions": acquisition_manager.list_active(),
        "cors_origins": settings.cors_origins,
    }
