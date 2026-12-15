"""
Reporting Engine for CSV and PDF engineering reports grounded in persisted records.
"""

from __future__ import annotations

import csv
import io
from datetime import datetime, timezone
from typing import Any

from reportlab.lib.pagesizes import letter
from reportlab.lib.units import inch
from reportlab.pdfgen import canvas
from sqlalchemy.orm import Session

from app.database.models import (
    Alert,
    Asset,
    ExtractedFeature,
    HealthAssessment,
    InspectionRecord,
    MaintenanceRecord,
    ModelVersion,
    Prediction,
)


def gather_report_data(db: Session, report_type: str, asset_id: int | None = None, data_source: str | None = None) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    asset = db.query(Asset).filter(Asset.id == asset_id).first() if asset_id else None

    health_q = db.query(HealthAssessment)
    pred_q = db.query(Prediction)
    alert_q = db.query(Alert)
    feat_q = db.query(ExtractedFeature)
    insp_q = db.query(InspectionRecord)
    maint_q = db.query(MaintenanceRecord)

    if asset_id is not None:
        health_q = health_q.filter(HealthAssessment.asset_id == asset_id)
        pred_q = pred_q.filter(Prediction.asset_id == asset_id)
        alert_q = alert_q.filter(Alert.asset_id == asset_id)
        feat_q = feat_q.filter(ExtractedFeature.asset_id == asset_id)
        insp_q = insp_q.filter(InspectionRecord.asset_id == asset_id)
        maint_q = maint_q.filter(MaintenanceRecord.asset_id == asset_id)

    if data_source:
        health_q = health_q.filter(HealthAssessment.data_source == data_source)
        pred_q = pred_q.filter(Prediction.data_source == data_source)
        alert_q = alert_q.filter(Alert.data_source == data_source)
        feat_q = feat_q.filter(ExtractedFeature.data_source == data_source)

    health = health_q.order_by(HealthAssessment.timestamp.desc()).limit(25).all()
    preds = pred_q.order_by(Prediction.timestamp.desc()).limit(25).all()
    alerts = alert_q.order_by(Alert.last_seen_at.desc()).limit(25).all()
    feats = feat_q.order_by(ExtractedFeature.timestamp.desc()).limit(25).all()
    inspections = insp_q.order_by(InspectionRecord.timestamp.desc()).limit(25).all()
    maintenance = maint_q.order_by(MaintenanceRecord.created_at.desc()).limit(25).all()
    models = db.query(ModelVersion).order_by(ModelVersion.id.desc()).limit(20).all()

    return {
        "report_type": report_type,
        "generated_at": now.isoformat(),
        "asset": {
            "id": asset.id,
            "asset_code": asset.asset_code,
            "name": asset.name,
            "type": asset.asset_type,
            "nominal_rpm": asset.nominal_rpm,
        }
        if asset
        else None,
        "data_source_filter": data_source or "all",
        "counts": {
            "health_assessments": len(health),
            "predictions": len(preds),
            "alerts": len(alerts),
            "vibration_windows": len(feats),
            "vision_inspections": len(inspections),
            "maintenance_records": len(maintenance),
            "registered_models": len(models),
        },
        "health_assessments": [
            {
                "timestamp": h.timestamp.isoformat(),
                "data_source": h.data_source,
                "overall_score": h.overall_score,
                "condition_category": h.condition_category,
                "data_coverage": h.data_coverage,
                "warnings": "; ".join(h.critical_warnings_json),
            }
            for h in health
        ],
        "predictions": [
            {
                "timestamp": p.timestamp.isoformat(),
                "data_source": p.data_source,
                "modality": p.modality,
                "predicted_class": p.predicted_class,
                "confidence": p.confidence,
                "abstained": p.abstained,
            }
            for p in preds
        ],
        "alerts": [
            {
                "first_seen": a.first_seen_at.isoformat(),
                "data_source": a.data_source,
                "severity": a.severity,
                "category": a.category,
                "status": a.status,
                "title": a.title,
                "occurrences": a.occurrence_count,
            }
            for a in alerts
        ],
        "vibration_features": [
            {
                "timestamp": f.timestamp.isoformat(),
                "data_source": f.data_source,
                "rms_g": f.rms_g,
                "peak_g": f.peak_g,
                "velocity_rms_mms": f.velocity_rms_mms,
                "kurtosis": f.kurtosis,
                "crest_factor": f.crest_factor,
                "dominant_freq_hz": f.dominant_freq_hz,
            }
            for f in feats
        ],
        "inspections": [
            {
                "timestamp": i.timestamp.isoformat(),
                "filename": i.image_filename,
                "predicted_class": i.predicted_class,
                "confidence": i.confidence,
                "model_status": i.model_status,
                "quality_passed": i.quality_passed,
            }
            for i in inspections
        ],
        "maintenance": [
            {
                "work_order": m.work_order_code,
                "title": m.title,
                "type": m.maintenance_type,
                "priority": m.priority,
                "status": m.status,
            }
            for m in maintenance
        ],
        "models": [
            {
                "model_id": m.model_id,
                "version": m.version,
                "modality": m.modality,
                "algorithm": m.algorithm,
                "status": m.status,
                "is_active": m.is_active,
                "metrics": m.metrics_json,
            }
            for m in models
        ],
    }


def export_report_csv(report: dict[str, Any]) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["VERTEX 2.0 Engineering Report", report["report_type"], "Generated UTC", report["generated_at"]])
    if report["asset"]:
        writer.writerow(["Asset", report["asset"]["asset_code"], report["asset"]["name"], report["asset"]["type"]])
    writer.writerow([])

    section_map = {
        "machine_health": ("Health Assessments", report["health_assessments"]),
        "vibration_analysis": ("Vibration Features", report["vibration_features"]),
        "asset_inspection": ("Vision Inspections", report["inspections"]),
        "maintenance": ("Maintenance Records", report["maintenance"]),
        "model_evaluation": ("Model Registry", report["models"]),
        "thermal": ("Predictions & Alerts", report["alerts"]),
    }
    title, rows = section_map.get(report["report_type"], ("Health Assessments", report["health_assessments"]))
    writer.writerow([title])
    if rows:
        headers = list(rows[0].keys())
        writer.writerow(headers)
        for r in rows:
            writer.writerow([r.get(h) for h in headers])
    else:
        writer.writerow(["No records found for selected filters."])

    return buf.getvalue().encode("utf-8")


def export_report_pdf(report: dict[str, Any]) -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    width, height = letter
    y = height - 0.75 * inch

    def _line(text: str, font: str = "Helvetica", size: int = 10, step: float = 15.0) -> None:
        nonlocal y
        if y < 0.8 * inch:
            c.showPage()
            y = height - 0.75 * inch
        c.setFont(font, size)
        c.drawString(0.75 * inch, y, text[:105])
        y -= step

    _line(f"VERTEX 2.0 - {report['report_type'].replace('_', ' ').title()} Report", "Helvetica-Bold", 15, 22)
    _line(f"Generated (UTC): {report['generated_at']}   |   Data Source Filter: {report['data_source_filter']}", "Helvetica", 9, 16)
    if report["asset"]:
        a = report["asset"]
        _line(f"Asset: {a['asset_code']} - {a['name']} ({a['type']}, {a['nominal_rpm']} RPM)", "Helvetica-Bold", 10, 18)

    _line("Record Summary:", "Helvetica-Bold", 11, 16)
    for k, v in report["counts"].items():
        _line(f"  - {k}: {v}", "Helvetica", 9, 13)

    y -= 8
    _line("Recent Health Assessments:", "Helvetica-Bold", 11, 16)
    if not report["health_assessments"]:
        _line("  No health assessments recorded.", "Helvetica", 9, 14)
    for h in report["health_assessments"][:8]:
        _line(
            f"  [{h['data_source']}] {h['timestamp'][:19]} | Score: {h['overall_score']} | {h['condition_category']}",
            "Helvetica",
            9,
            13,
        )

    y -= 8
    _line("Recent Alerts:", "Helvetica-Bold", 11, 16)
    if not report["alerts"]:
        _line("  No alerts recorded.", "Helvetica", 9, 14)
    for al in report["alerts"][:8]:
        _line(
            f"  [{al['severity'].upper()}][{al['status']}] {al['title']} (x{al['occurrences']}, src={al['data_source']})",
            "Helvetica",
            9,
            13,
        )

    y -= 8
    _line("Note: AI predictions & experimental health indices require qualified human verification.", "Helvetica-Oblique", 8, 12)
    c.save()
    return buf.getvalue()
