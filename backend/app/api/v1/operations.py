from datetime import datetime, timezone
import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app.alerts.engine import get_mock_outbox, trigger_or_update_alert
from app.assistant.engine import query_vertex_intelligence
from app.core.security import get_current_actor
from app.database.models import Alert, Asset, AuditLog, MaintenanceRecord
from app.database.session import get_db
from app.reports.engine import export_report_csv, export_report_pdf, gather_report_data
from app.schemas.operations import (
    AlertAckRequest,
    AlertOut,
    AlertResolveRequest,
    AssistantQueryRequest,
    MaintenanceCreate,
    MaintenanceOut,
    MaintenanceUpdate,
)

router = APIRouter(tags=["Alerts, Maintenance, Reports & Assistant"])


@router.get("/alerts", response_model=list[AlertOut])
def list_alerts(
    asset_id: int | None = None,
    severity: str | None = None,
    status: str | None = None,
    data_source: str | None = None,
    limit: int = 100,
    db: Session = Depends(get_db),
) -> list[Alert]:
    q = db.query(Alert)
    if asset_id is not None:
        q = q.filter(Alert.asset_id == asset_id)
    if severity:
        q = q.filter(Alert.severity == severity)
    if status:
        q = q.filter(Alert.status == status)
    if data_source:
        q = q.filter(Alert.data_source == data_source)
    return q.order_by(Alert.last_seen_at.desc()).limit(min(limit, 500)).all()


@router.post("/alerts/{alert_id}/acknowledge", response_model=AlertOut)
def acknowledge_alert(alert_id: int, payload: AlertAckRequest, db: Session = Depends(get_db)) -> Alert:
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.status = "acknowledged"
    alert.acknowledged_by = payload.actor
    alert.acknowledged_at = datetime.now(timezone.utc)
    db.add(AuditLog(actor=payload.actor, action="alert.acknowledged", resource_type="alert", resource_id=str(alert_id)))
    db.commit()
    db.refresh(alert)
    return alert


@router.post("/alerts/{alert_id}/resolve", response_model=AlertOut)
def resolve_alert(alert_id: int, payload: AlertResolveRequest, db: Session = Depends(get_db)) -> Alert:
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.status = "resolved"
    alert.resolved_by = payload.actor
    alert.resolved_at = datetime.now(timezone.utc)
    alert.resolution_note = payload.note
    db.add(AuditLog(actor=payload.actor, action="alert.resolved", resource_type="alert", resource_id=str(alert_id), details_json={"note": payload.note}))
    db.commit()
    db.refresh(alert)
    return alert


@router.post("/alerts/test-notification")
def test_notification(asset_id: int, db: Session = Depends(get_db)) -> dict[str, Any]:
    if not db.query(Asset).filter(Asset.id == asset_id).first():
        raise HTTPException(status_code=404, detail="Asset not found")
    alert = trigger_or_update_alert(
        db,
        asset_id=asset_id,
        category="system_diagnostic",
        severity="info",
        title="Test Notification Check",
        message="Operator-initiated test alert verification.",
        data_source="simulation",
    )
    return {"alert_id": alert.id if alert else None, "mock_outbox_count": len(get_mock_outbox())}


@router.get("/maintenance", response_model=list[MaintenanceOut])
def list_maintenance(asset_id: int | None = None, status: str | None = None, db: Session = Depends(get_db)) -> list[MaintenanceRecord]:
    q = db.query(MaintenanceRecord)
    if asset_id is not None:
        q = q.filter(MaintenanceRecord.asset_id == asset_id)
    if status:
        q = q.filter(MaintenanceRecord.status == status)
    return q.order_by(MaintenanceRecord.created_at.desc()).limit(200).all()


@router.post("/maintenance", response_model=MaintenanceOut, status_code=201)
def create_maintenance(
    payload: MaintenanceCreate,
    actor: dict = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> MaintenanceRecord:
    if not db.query(Asset).filter(Asset.id == payload.asset_id).first():
        raise HTTPException(status_code=404, detail="Asset not found")
    rec = MaintenanceRecord(
        work_order_code=f"WO-{uuid.uuid4().hex[:8].upper()}",
        **payload.model_dump(),
    )
    db.add(rec)
    db.flush()
    db.add(AuditLog(actor=actor["sub"], action="maintenance.created", resource_type="maintenance", resource_id=str(rec.id)))
    db.commit()
    db.refresh(rec)
    return rec


@router.patch("/maintenance/{record_id}", response_model=MaintenanceOut)
def update_maintenance(record_id: int, payload: MaintenanceUpdate, db: Session = Depends(get_db)) -> MaintenanceRecord:
    rec = db.query(MaintenanceRecord).filter(MaintenanceRecord.id == record_id).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Maintenance record not found")
    updates = payload.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(rec, k, v)
    if updates.get("status") == "completed" and rec.completed_at is None:
        rec.completed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(rec)
    return rec


@router.get("/reports/generate")
def generate_report(
    report_type: str = "machine_health",
    format: str = "json",
    asset_id: int | None = None,
    data_source: str | None = None,
    db: Session = Depends(get_db),
):
    data = gather_report_data(db, report_type=report_type, asset_id=asset_id, data_source=data_source)
    if format == "csv":
        content = export_report_csv(data)
        return Response(
            content=content,
            media_type="text/csv",
            headers={"Content-Disposition": f"attachment; filename=vertex_{report_type}.csv"},
        )
    if format == "pdf":
        content = export_report_pdf(data)
        return Response(
            content=content,
            media_type="application/pdf",
            headers={"Content-Disposition": f"attachment; filename=vertex_{report_type}.pdf"},
        )
    return data


@router.post("/assistant/query")
async def assistant_query(payload: AssistantQueryRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    return await query_vertex_intelligence(
        db,
        question=payload.question,
        asset_id=payload.asset_id,
        data_source=payload.data_source,
        use_llm=payload.use_llm,
    )
