from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.security import get_current_actor
from app.database.models import Asset, AuditLog, MaintenanceRecord, Sensor
from app.database.session import get_db
from app.schemas.assets import AssetCreate, AssetOut, AssetUpdate, SensorCreate, SensorOut, SensorUpdate
from app.sensors.adapters import CameraSensorAdapter, MqttSensorAdapter, SerialSensorAdapter
from app.workers.acquisition_manager import acquisition_manager

router = APIRouter(tags=["Assets & Sensors"])


@router.get("/assets", response_model=list[AssetOut])
def list_assets(include_archived: bool = False, db: Session = Depends(get_db)) -> list[Asset]:
    q = db.query(Asset)
    if not include_archived:
        q = q.filter(Asset.is_archived.is_(False))
    return q.order_by(Asset.id.asc()).all()


@router.post("/assets", response_model=AssetOut, status_code=201)
def create_asset(
    payload: AssetCreate,
    actor: dict = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> Asset:
    if payload.warn_temp_c >= payload.max_temp_c:
        raise HTTPException(status_code=422, detail="warn_temp_c must be less than max_temp_c")
    if payload.warn_vib_rms_g >= payload.max_vib_rms_g:
        raise HTTPException(status_code=422, detail="warn_vib_rms_g must be less than max_vib_rms_g")
    if db.query(Asset).filter(Asset.asset_code == payload.asset_code).first():
        raise HTTPException(status_code=409, detail=f"Asset code '{payload.asset_code}' already exists")

    asset = Asset(**payload.model_dump())
    db.add(asset)
    db.flush()
    db.add(
        AuditLog(
            actor=actor["sub"],
            action="asset.created",
            resource_type="asset",
            resource_id=str(asset.id),
            details_json={"asset_code": asset.asset_code},
        )
    )
    db.commit()
    db.refresh(asset)
    return asset


@router.post("/assets/demo", response_model=AssetOut, status_code=201)
def create_demo_asset(
    actor: dict = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> Asset:
    """Optional user-triggered simulated demonstration asset creation (never auto-creates fake history)."""
    existing = db.query(Asset).filter(Asset.asset_code == "DEMO-SPINDLE-01").first()
    if existing:
        existing.is_archived = False
        existing.status = "idle"
        db.commit()
        db.refresh(existing)
        return existing

    asset = Asset(
        asset_code="DEMO-SPINDLE-01",
        name="[SIMULATED DEMO] CNC Spindle Unit 01",
        asset_type="CNC Vertical Mill",
        manufacturer="Simulated Reference",
        model_number="VX-SIM-200",
        location="Simulation Lab",
        nominal_rpm=1800.0,
        warn_temp_c=60.0,
        max_temp_c=78.0,
        warn_vib_rms_g=1.1,
        max_vib_rms_g=2.2,
        baseline_temp_c=32.0,
        notes="Optional simulated demonstration asset created by operator onboarding.",
    )
    db.add(asset)
    db.flush()
    db.add(
        Sensor(
            asset_id=asset.id,
            sensor_code="DEMO-SIM-ACCEL-01",
            name="[SIMULATED] Triaxial Accelerometer + Thermal",
            sensor_type="multimodal",
            protocol="simulation",
            sampling_rate_hz=1000.0,
            unit="g",
            connection_status="disconnected",
            data_quality="unavailable",
        )
    )
    db.add(
        AuditLog(
            actor=actor["sub"],
            action="asset.demo_created",
            resource_type="asset",
            resource_id=str(asset.id),
            details_json={"asset_code": asset.asset_code},
        )
    )
    db.commit()
    db.refresh(asset)
    return asset


@router.get("/assets/{asset_id}")
def get_asset_detail(asset_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")
    sensors = db.query(Sensor).filter(Sensor.asset_id == asset_id).all()
    maintenance = (
        db.query(MaintenanceRecord)
        .filter(MaintenanceRecord.asset_id == asset_id)
        .order_by(MaintenanceRecord.created_at.desc())
        .limit(20)
        .all()
    )
    return {
        "asset": AssetOut.model_validate(asset),
        "sensors": [SensorOut.model_validate(s) for s in sensors],
        "maintenance_history": [
            {
                "id": m.id,
                "work_order_code": m.work_order_code,
                "title": m.title,
                "maintenance_type": m.maintenance_type,
                "priority": m.priority,
                "status": m.status,
                "scheduled_for": m.scheduled_for.isoformat() if m.scheduled_for else None,
                "completed_at": m.completed_at.isoformat() if m.completed_at else None,
            }
            for m in maintenance
        ],
    }


@router.patch("/assets/{asset_id}", response_model=AssetOut)
def update_asset(
    asset_id: int,
    payload: AssetUpdate,
    actor: dict = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> Asset:
    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")
    updates = payload.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(asset, k, v)
    if asset.warn_temp_c >= asset.max_temp_c:
        raise HTTPException(status_code=422, detail="warn_temp_c must be less than max_temp_c")
    if asset.warn_vib_rms_g >= asset.max_vib_rms_g:
        raise HTTPException(status_code=422, detail="warn_vib_rms_g must be less than max_vib_rms_g")
    db.add(AuditLog(actor=actor["sub"], action="asset.updated", resource_type="asset", resource_id=str(asset_id), details_json=updates))
    db.commit()
    db.refresh(asset)
    return asset


@router.post("/assets/{asset_id}/archive", response_model=AssetOut)
async def archive_asset(
    asset_id: int,
    actor: dict = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> Asset:
    await acquisition_manager.stop_asset_session(asset_id)
    asset = db.query(Asset).filter(Asset.id == asset_id).first()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")
    asset.is_archived = True
    asset.status = "archived"
    db.add(AuditLog(actor=actor["sub"], action="asset.archived", resource_type="asset", resource_id=str(asset_id)))
    db.commit()
    db.refresh(asset)
    return asset


@router.get("/sensors", response_model=list[SensorOut])
def list_sensors(asset_id: int | None = None, db: Session = Depends(get_db)) -> list[Sensor]:
    q = db.query(Sensor)
    if asset_id is not None:
        q = q.filter(Sensor.asset_id == asset_id)
    return q.order_by(Sensor.id.asc()).all()


@router.post("/sensors", response_model=SensorOut, status_code=201)
def create_sensor(
    payload: SensorCreate,
    actor: dict = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> Sensor:
    if not db.query(Asset).filter(Asset.id == payload.asset_id).first():
        raise HTTPException(status_code=404, detail="Asset not found")
    if db.query(Sensor).filter(Sensor.sensor_code == payload.sensor_code).first():
        raise HTTPException(status_code=409, detail=f"Sensor code '{payload.sensor_code}' already exists")

    sensor = Sensor(**payload.model_dump())
    db.add(sensor)
    db.flush()
    db.add(AuditLog(actor=actor["sub"], action="sensor.created", resource_type="sensor", resource_id=str(sensor.id)))
    db.commit()
    db.refresh(sensor)
    return sensor


@router.patch("/sensors/{sensor_id}", response_model=SensorOut)
def update_sensor(sensor_id: int, payload: SensorUpdate, db: Session = Depends(get_db)) -> Sensor:
    sensor = db.query(Sensor).filter(Sensor.id == sensor_id).first()
    if not sensor:
        raise HTTPException(status_code=404, detail="Sensor not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(sensor, k, v)
    db.commit()
    db.refresh(sensor)
    return sensor


@router.post("/sensors/{sensor_id}/probe")
def probe_sensor_connection(sensor_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Verify real hardware availability without fabricating data."""
    sensor = db.query(Sensor).filter(Sensor.id == sensor_id).first()
    if not sensor:
        raise HTTPException(status_code=404, detail="Sensor not found")

    if sensor.protocol == "simulation":
        return {"sensor_id": sensor_id, "protocol": "simulation", "connected": False, "status": "simulated_idle", "note": "Use Simulation Lab to start simulated streaming."}

    adapter_cls = {"serial": SerialSensorAdapter, "mqtt": MqttSensorAdapter, "camera": CameraSensorAdapter}.get(sensor.protocol)
    if adapter_cls is None:
        return {"sensor_id": sensor_id, "protocol": sensor.protocol, "connected": False, "status": "unsupported_probe"}

    adapter = adapter_cls(
        asset_id=sensor.asset_id,
        sensor_id=sensor.id,
        config=sensor.config_json,
        sampling_rate_hz=sensor.sampling_rate_hz,
        unit=sensor.unit,
    )
    ok = adapter.connect()
    st = adapter.get_status()
    adapter.release()

    sensor.connection_status = "connected" if ok else "disconnected"
    sensor.data_quality = "ok" if ok else "unavailable"
    sensor.last_error = st.last_error
    db.commit()

    return {
        "sensor_id": sensor_id,
        "protocol": sensor.protocol,
        "connected": ok,
        "connection_status": sensor.connection_status,
        "data_quality": sensor.data_quality,
        "error": st.last_error,
    }
