import io
import json
from typing import Any

import pandas as pd
from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import safe_resolve_child, sanitize_filename, sha256_bytes
from app.database.models import Asset, DatasetManifest, ExtractedFeature, SensorReading
from app.database.session import get_db
from app.schemas.telemetry import (
    LiveSessionRequest,
    ReplayStartRequest,
    SensorReadingOut,
    SignalAnalyzeRequest,
    SimulationStartRequest,
    SimulationUpdateRequest,
)
from app.signal_processing.engine import analyze_signal_window
from app.workers.acquisition_manager import acquisition_manager

router = APIRouter(tags=["Monitoring, Simulation, Replay & DSP"])


@router.post("/live/start")
async def start_live_acquisition(payload: LiveSessionRequest) -> dict[str, Any]:
    try:
        return await acquisition_manager.start_live(payload.asset_id, payload.sensor_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/live/stop/{asset_id}")
async def stop_live_acquisition(asset_id: int) -> dict[str, Any]:
    stopped = await acquisition_manager.stop_asset_session(asset_id)
    return {"asset_id": asset_id, "stopped": stopped}


def require_simulation(asset_id: int, session_id: int | None) -> None:
    rt = acquisition_manager.get_runtime(asset_id)
    if not rt or rt.data_source != "simulation" or (session_id is not None and rt.session_db_id != session_id):
        raise HTTPException(status_code=409, detail="Simulation session changed. Refresh session status.")


@router.post("/simulation/start")
async def start_simulation(payload: SimulationStartRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    if not db.query(Asset).filter(Asset.id == payload.asset_id, Asset.is_archived.is_(False)).first():
        raise HTTPException(status_code=404, detail="Asset not found or archived")
    if acquisition_manager.get_runtime(payload.asset_id):
        raise HTTPException(status_code=409, detail="Stop the active session first")
    try:
        return await acquisition_manager.start_simulation(payload.asset_id, payload.sensor_id, payload.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/simulation/{asset_id}/pause")
def pause_simulation(asset_id: int, session_id: int | None = None) -> dict[str, Any]:
    require_simulation(asset_id, session_id)
    if not acquisition_manager.pause(asset_id):
        raise HTTPException(status_code=404, detail="No active session for asset")
    return {"asset_id": asset_id, "status": "paused"}


@router.post("/simulation/{asset_id}/resume")
def resume_simulation(asset_id: int, session_id: int | None = None) -> dict[str, Any]:
    require_simulation(asset_id, session_id)
    if not acquisition_manager.resume(asset_id):
        raise HTTPException(status_code=404, detail="No active session for asset")
    return {"asset_id": asset_id, "status": "running"}


@router.post("/simulation/{asset_id}/stop")
async def stop_simulation(asset_id: int, session_id: int | None = None) -> dict[str, Any]:
    require_simulation(asset_id, session_id)
    stopped = await acquisition_manager.stop_asset_session(asset_id)
    return {"asset_id": asset_id, "stopped": stopped}


@router.patch("/simulation/{asset_id}")
def update_simulation(asset_id: int, payload: SimulationUpdateRequest, session_id: int | None = None) -> dict[str, Any]:
    require_simulation(asset_id, session_id)
    ok = acquisition_manager.update_simulation_params(asset_id, payload.model_dump(exclude_unset=True))
    if not ok:
        raise HTTPException(status_code=404, detail="No active simulation session for asset")
    return {"asset_id": asset_id, "updated": True}


@router.get("/simulation/active")
def get_active_sessions() -> list[dict[str, Any]]:
    return acquisition_manager.list_active()


@router.get("/monitoring/{asset_id}/snapshot")
def get_latest_snapshot(asset_id: int) -> dict[str, Any]:
    rt = acquisition_manager.get_runtime(asset_id)
    if rt is None:
        return {"active": False, "asset_id": asset_id, "connection_status": "disconnected", "data_quality": "unavailable"}
    return {
        "active": True,
        "asset_id": asset_id,
        "session_id": rt.session_db_id,
        "data_source": rt.data_source,
        "paused": rt.paused,
        "elapsed_s": round(rt.elapsed_s, 2),
        "snapshot": rt.latest_snapshot,
    }


@router.get("/readings", response_model=list[SensorReadingOut])
def list_readings(
    asset_id: int,
    data_source: str | None = None,
    limit: int = 200,
    db: Session = Depends(get_db),
) -> list[SensorReading]:
    q = db.query(SensorReading).filter(SensorReading.asset_id == asset_id)
    if data_source:
        q = q.filter(SensorReading.data_source == data_source)
    return q.order_by(SensorReading.id.desc()).limit(min(limit, 1000)).all()


@router.post("/signal/analyze")
def analyze_signal(payload: SignalAnalyzeRequest) -> dict[str, Any]:
    try:
        return analyze_signal_window(
            x=payload.x,
            y=payload.y,
            z=payload.z,
            sampling_rate_hz=payload.sampling_rate_hz,
            rpm=payload.rpm,
            window_function=payload.window_function,
            highpass_hz=payload.highpass_hz,
            compute_velocity=payload.compute_velocity,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/features/trends")
def get_feature_trends(
    asset_id: int,
    data_source: str | None = None,
    limit: int = 200,
    export_csv: bool = False,
    db: Session = Depends(get_db),
):
    q = db.query(ExtractedFeature).filter(ExtractedFeature.asset_id == asset_id)
    if data_source:
        q = q.filter(ExtractedFeature.data_source == data_source)
    rows = q.order_by(ExtractedFeature.timestamp.asc()).limit(min(limit, 1000)).all()
    items = [
        {
            "id": r.id,
            "timestamp": r.timestamp.isoformat(),
            "data_source": r.data_source,
            "rms_g": r.rms_g,
            "peak_g": r.peak_g,
            "velocity_rms_mms": r.velocity_rms_mms,
            "kurtosis": r.kurtosis,
            "crest_factor": r.crest_factor,
            "dominant_freq_hz": r.dominant_freq_hz,
        }
        for r in rows
    ]
    if export_csv:
        df = pd.DataFrame(items)
        return Response(
            content=df.to_csv(index=False),
            media_type="text/csv",
            headers={"Content-Disposition": f"attachment; filename=asset_{asset_id}_signal_trends.csv"},
        )
    return {"asset_id": asset_id, "count": len(items), "items": items}


@router.get("/datasets")
def list_datasets(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    rows = db.query(DatasetManifest).order_by(DatasetManifest.id.desc()).all()
    return [
        {
            "id": r.id,
            "name": r.name,
            "version": r.version,
            "classification": r.classification,
            "source": r.source,
            "file_path": r.file_path,
            "record_count": r.record_count,
            "schema": r.schema_json,
            "labels": r.labels_json,
            "limitations": r.limitations_json,
            "status": r.status,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/datasets/upload")
async def upload_dataset_csv(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    settings = get_settings()
    safe_name = sanitize_filename(file.filename or "dataset.csv")
    if not safe_name.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only CSV datasets are accepted.")

    raw_bytes = await file.read()
    max_bytes = settings.max_upload_mb * 1024 * 1024
    if not raw_bytes or len(raw_bytes) > max_bytes:
        raise HTTPException(status_code=400, detail=f"File must be non-empty and <= {settings.max_upload_mb} MB.")

    try:
        df = pd.read_csv(io.BytesIO(raw_bytes))
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Malformed CSV file: {exc}") from exc

    if df.empty or len(df.columns) == 0:
        raise HTTPException(status_code=422, detail="CSV dataset contains no rows or columns.")

    target_path = safe_resolve_child(settings.uploads_dir, safe_name)
    target_path.write_bytes(raw_bytes)
    checksum = sha256_bytes(raw_bytes)

    numeric_cols = list(df.select_dtypes(include="number").columns)
    validation = {
        "valid": len(numeric_cols) >= 1,
        "row_count": len(df),
        "column_count": len(df.columns),
        "numeric_columns": numeric_cols,
        "missing_values_total": int(df.isnull().sum().sum()),
        "warnings": ["No numeric columns detected; signal replay requires at least 1 numeric channel."] if not numeric_cols else [],
    }

    dataset_name = safe_name.rsplit(".", 1)[0]
    manifest = db.query(DatasetManifest).filter(DatasetManifest.name == dataset_name).first()
    if manifest is None:
        manifest = DatasetManifest(
            name=dataset_name,
            version="upload-1.0",
            classification="replay",
            source=f"User upload ({safe_name})",
            license="User Provided",
            file_path=str(target_path),
            checksum=checksum,
            record_count=len(df),
            schema_json={c: str(df[c].dtype) for c in df.columns},
            units_json={},
            labels_json={},
            limitations_json=validation["warnings"],
            status="validated" if validation["valid"] else "invalid",
        )
        db.add(manifest)
    else:
        manifest.file_path = str(target_path)
        manifest.checksum = checksum
        manifest.record_count = len(df)
        manifest.schema_json = {c: str(df[c].dtype) for c in df.columns}
    db.commit()

    preview = json.loads(df.head(15).to_json(orient="records", date_format="iso"))
    return {
        "dataset_name": dataset_name,
        "filename": safe_name,
        "checksum": checksum,
        "columns": list(df.columns),
        "validation": validation,
        "preview": preview,
    }


@router.get("/datasets/{dataset_name}/preview")
def preview_dataset(dataset_name: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    manifest = db.query(DatasetManifest).filter(DatasetManifest.name == dataset_name).first()
    if not manifest:
        raise HTTPException(status_code=404, detail="Dataset not found")
    path = safe_resolve_child(get_settings().datasets_dir.parent, manifest.file_path) if not manifest.file_path.startswith(("C:", "/", "\\")) else None
    from pathlib import Path

    csv_path = Path(manifest.file_path)
    if not csv_path.is_absolute():
        csv_path = (get_settings().datasets_dir.parent / manifest.file_path).resolve()
    if not csv_path.exists():
        raise HTTPException(status_code=404, detail="Dataset file missing on disk")
    df = pd.read_csv(csv_path, nrows=25)
    return {
        "dataset_name": dataset_name,
        "columns": list(df.columns),
        "record_count": manifest.record_count,
        "preview": json.loads(df.to_json(orient="records", date_format="iso")),
    }


@router.post("/replay/start")
async def start_replay(payload: ReplayStartRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    manifest = db.query(DatasetManifest).filter(DatasetManifest.name == payload.dataset_name).first()
    if not manifest:
        raise HTTPException(status_code=404, detail="Dataset manifest not found")
    from pathlib import Path

    csv_path = Path(manifest.file_path)
    if not csv_path.is_absolute():
        csv_path = (get_settings().datasets_dir.parent / manifest.file_path).resolve()
    if not csv_path.exists():
        raise HTTPException(status_code=404, detail="Dataset file missing on disk")

    df = pd.read_csv(csv_path)
    try:
        return await acquisition_manager.start_replay(
            asset_id=payload.asset_id,
            dataframe=df,
            column_mapping=payload.column_mapping,
            sampling_rate_hz=payload.sampling_rate_hz,
            playback_speed=payload.playback_speed,
            unit=payload.unit,
            dataset_name=payload.dataset_name,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/replay/{asset_id}/stop")
async def stop_replay(asset_id: int) -> dict[str, Any]:
    return {"asset_id": asset_id, "stopped": await acquisition_manager.stop_asset_session(asset_id)}
