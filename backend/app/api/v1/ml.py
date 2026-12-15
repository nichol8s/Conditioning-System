from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import get_current_actor, sanitize_filename
from app.database.models import (
    Asset,
    AuditLog,
    HealthAssessment,
    InspectionRecord,
    ModelVersion,
    Prediction,
    TrainingJob,
)
from app.database.session import get_db
from app.ml.anomaly.engine import detect_anomaly
from app.ml.fusion.engine import fuse_modalities
from app.ml.registry import activate_model, rollback_modality_model
from app.ml.rul.engine import estimate_asset_rul
from app.ml.thermal.engine import analyze_thermal
from app.ml.vibration.engine import predict_vibration_condition
from app.ml.vision.engine import inspect_image
from app.schemas.ml import (
    FusionEvaluateRequest,
    ModelVersionOut,
    ThermalAnalyzeRequest,
    TrainingJobOut,
    TrainingStartRequest,
    VibrationPredictRequest,
)
from app.workers.training_worker import request_job_cancellation, start_training_job

router = APIRouter(tags=["ML, Vision, Thermal, Fusion & Registry"])


@router.post("/predictions/vibration")
def run_vibration_prediction(payload: VibrationPredictRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    if not db.query(Asset).filter(Asset.id == payload.asset_id).first():
        raise HTTPException(status_code=404, detail="Asset not found")
    try:
        res = predict_vibration_condition(db, payload.features)
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    if res.get("available"):
        db.add(
            Prediction(
                asset_id=payload.asset_id,
                session_id=payload.session_id,
                model_version_id=res.get("model_version_id"),
                data_source=payload.data_source,
                modality="vibration",
                predicted_class=res["predicted_class"],
                confidence=res.get("confidence"),
                probabilities_json=res.get("probabilities", {}),
                ood_detected=res.get("ood_detected", False),
                abstained=res.get("abstained", False),
                input_summary_json=payload.features,
                explanation_json={"top_deviating_features": res.get("top_deviating_features", [])},
            )
        )
        db.commit()
    return res


@router.post("/predictions/anomaly")
def run_anomaly_detection(
    payload: VibrationPredictRequest,
    sensitivity: float = 0.5,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        return detect_anomaly(db, payload.features, sensitivity=sensitivity)
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/predictions/history")
def list_predictions(
    asset_id: int | None = None,
    data_source: str | None = None,
    limit: int = 50,
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    q = db.query(Prediction)
    if asset_id is not None:
        q = q.filter(Prediction.asset_id == asset_id)
    if data_source:
        q = q.filter(Prediction.data_source == data_source)
    rows = q.order_by(Prediction.timestamp.desc()).limit(min(limit, 500)).all()
    return [
        {
            "id": p.id,
            "asset_id": p.asset_id,
            "data_source": p.data_source,
            "modality": p.modality,
            "predicted_class": p.predicted_class,
            "confidence": p.confidence,
            "probabilities": p.probabilities_json,
            "ood_detected": p.ood_detected,
            "abstained": p.abstained,
            "timestamp": p.timestamp.isoformat(),
        }
        for p in rows
    ]


@router.post("/vision/inspect")
async def run_vision_inspection(
    asset_id: int = Form(...),
    data_source: str = Form("upload"),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if not db.query(Asset).filter(Asset.id == asset_id).first():
        raise HTTPException(status_code=404, detail="Asset not found")
    settings = get_settings()
    safe_name = sanitize_filename(file.filename or "inspection.jpg")
    raw_bytes = await file.read()
    try:
        result = inspect_image(db, raw_bytes, safe_name, max_upload_bytes=settings.max_upload_mb * 1024 * 1024)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    rec = InspectionRecord(
        asset_id=asset_id,
        data_source=data_source,
        inspection_type="vision",
        image_filename=safe_name,
        image_sha256=result["image_sha256"],
        quality_passed=result["quality_passed"],
        quality_metrics_json=result["quality_metrics"],
        predicted_class=result["predicted_class"],
        confidence=result["confidence"],
        model_status=result["model_status"],
        model_version=result["model_version"],
        findings_json=result,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    result["inspection_id"] = rec.id
    return result


@router.get("/vision/inspections")
def list_vision_inspections(asset_id: int | None = None, limit: int = 30, db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    q = db.query(InspectionRecord)
    if asset_id is not None:
        q = q.filter(InspectionRecord.asset_id == asset_id)
    rows = q.order_by(InspectionRecord.timestamp.desc()).limit(min(limit, 200)).all()
    return [
        {
            "id": r.id,
            "asset_id": r.asset_id,
            "data_source": r.data_source,
            "image_filename": r.image_filename,
            "quality_passed": r.quality_passed,
            "quality_metrics": r.quality_metrics_json,
            "predicted_class": r.predicted_class,
            "confidence": r.confidence,
            "model_status": r.model_status,
            "model_version": r.model_version,
            "findings": r.findings_json,
            "timestamp": r.timestamp.isoformat(),
        }
        for r in rows
    ]


@router.post("/thermal/analyze")
def run_thermal_analysis(payload: ThermalAnalyzeRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    asset = db.query(Asset).filter(Asset.id == payload.asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")
    return analyze_thermal(
        db,
        asset=asset,
        current_temp_c=payload.current_temp_c,
        history_temps_c=payload.history_temps_c,
        history_timestamps_s=payload.history_timestamps_s,
        ambient_temp_c=payload.ambient_temp_c,
        rpm=payload.rpm,
        load_pct=payload.load_pct,
    )


@router.post("/fusion/evaluate")
def evaluate_multimodal_health(payload: FusionEvaluateRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    if not db.query(Asset).filter(Asset.id == payload.asset_id).first():
        raise HTTPException(status_code=404, detail="Asset not found")
    res = fuse_modalities(
        vibration_result=payload.vibration_result,
        vision_result=payload.vision_result,
        thermal_result=payload.thermal_result,
        anomaly_result=payload.anomaly_result,
        weights=payload.weights,
        sensor_available=payload.sensor_available,
        stale_data=payload.stale_data,
    )
    ha = HealthAssessment(
        asset_id=payload.asset_id,
        session_id=payload.session_id,
        data_source=payload.data_source,
        overall_score=res["overall_score"],
        condition_category=res["condition_category"],
        available_modalities_json=res["available_modalities"],
        missing_modalities_json=res["missing_modalities"],
        data_coverage=res["data_coverage"],
        confidence=res["confidence"],
        contributing_factors_json=res["contributing_factors"],
        critical_warnings_json=res["critical_warnings"],
        override_triggered=res["override_triggered"],
        model_versions_json=res["model_versions"],
    )
    db.add(ha)
    db.commit()
    db.refresh(ha)
    res["assessment_id"] = ha.id
    return res


@router.get("/health/history")
def list_health_history(
    asset_id: int,
    data_source: str | None = None,
    limit: int = 100,
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    q = db.query(HealthAssessment).filter(HealthAssessment.asset_id == asset_id)
    if data_source:
        q = q.filter(HealthAssessment.data_source == data_source)
    rows = q.order_by(HealthAssessment.timestamp.asc()).limit(min(limit, 500)).all()
    return [
        {
            "id": h.id,
            "data_source": h.data_source,
            "overall_score": h.overall_score,
            "condition_category": h.condition_category,
            "available_modalities": h.available_modalities_json,
            "missing_modalities": h.missing_modalities_json,
            "data_coverage": h.data_coverage,
            "confidence": h.confidence,
            "critical_warnings": h.critical_warnings_json,
            "override_triggered": h.override_triggered,
            "timestamp": h.timestamp.isoformat(),
        }
        for h in rows
    ]


@router.get("/rul/{asset_id}")
def get_asset_rul(asset_id: int, data_source: str = "live", db: Session = Depends(get_db)) -> dict[str, Any]:
    if not db.query(Asset).filter(Asset.id == asset_id).first():
        raise HTTPException(status_code=404, detail="Asset not found")
    return estimate_asset_rul(db, asset_id=asset_id, data_source=data_source)


@router.get("/models", response_model=list[ModelVersionOut])
def list_models(modality: str | None = None, db: Session = Depends(get_db)) -> list[ModelVersion]:
    q = db.query(ModelVersion)
    if modality:
        q = q.filter(ModelVersion.modality == modality)
    return q.order_by(ModelVersion.id.desc()).all()


@router.post("/models/{model_db_id}/activate", response_model=ModelVersionOut)
def activate_model_endpoint(
    model_db_id: int,
    actor: dict = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ModelVersion:
    try:
        mv = activate_model(db, model_db_id)
        db.add(AuditLog(actor=actor["sub"], action="model.activated", resource_type="model_version", resource_id=str(model_db_id)))
        db.commit()
        return mv
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/models/rollback/{modality}", response_model=ModelVersionOut)
def rollback_model_endpoint(
    modality: str,
    actor: dict = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ModelVersion:
    try:
        mv = rollback_modality_model(db, modality)
        db.add(AuditLog(actor=actor["sub"], action="model.rollback", resource_type="model_version", resource_id=str(mv.id)))
        db.commit()
        return mv
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/training/start", response_model=TrainingJobOut, status_code=202)
def start_training(payload: TrainingStartRequest) -> TrainingJob:
    return start_training_job(
        modality=payload.modality,
        dataset_name=payload.dataset_name,
        algorithm=payload.algorithm,
        test_size=payload.test_size,
        val_size=payload.val_size,
        random_state=payload.random_state,
        hyperparams=payload.hyperparams,
    )


@router.get("/training/jobs", response_model=list[TrainingJobOut])
def list_training_jobs(db: Session = Depends(get_db)) -> list[TrainingJob]:
    return db.query(TrainingJob).order_by(TrainingJob.id.desc()).limit(30).all()


@router.post("/training/jobs/{job_code}/cancel")
def cancel_training_job(job_code: str) -> dict[str, Any]:
    ok = request_job_cancellation(job_code)
    if not ok:
        raise HTTPException(status_code=404, detail="Running/queued training job not found")
    return {"job_code": job_code, "cancel_requested": True}
