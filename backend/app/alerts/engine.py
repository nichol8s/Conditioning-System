"""
Alert Engine with deduplication, cooldowns, hysteresis, persistence tracking,
simulated-alert isolation, and environment-configured SMTP / mock notifications.
"""

from __future__ import annotations

import smtplib
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from email.mime.text import MIMEText
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.logging import get_logger
from app.database.models import Alert, AuditLog

logger = get_logger(__name__)

# In-memory persistence counters per dedup_key for consecutive violation gating
_PERSISTENCE_COUNTS: dict[str, int] = defaultdict(int)
# In-memory mock email outbox for deterministic testing
_MOCK_OUTBOX: list[dict[str, Any]] = []


def get_mock_outbox() -> list[dict[str, Any]]:
    return list(_MOCK_OUTBOX)


def clear_alert_runtime_state() -> None:
    _PERSISTENCE_COUNTS.clear()
    _MOCK_OUTBOX.clear()


def _send_notification_email(alert: Alert) -> dict[str, Any]:
    """Never send simulated alerts as real industrial emergencies."""
    settings = get_settings()
    if alert.data_source == "simulation":
        return {"sent": False, "provider": "blocked_simulation_isolation"}
    if not settings.smtp_enabled:
        return {"sent": False, "provider": "disabled"}

    subject = f"[VERTEX 2.0][{alert.severity.upper()}] Asset #{alert.asset_id}: {alert.title}"
    body = (
        f"VERTEX 2.0 Industrial Alert\n"
        f"Severity: {alert.severity}\n"
        f"Category: {alert.category}\n"
        f"Data Source: {alert.data_source}\n"
        f"Asset ID: {alert.asset_id}\n"
        f"Message: {alert.message}\n"
        f"First Seen (UTC): {alert.first_seen_at.isoformat()}\n"
    )

    if settings.smtp_use_mock or settings.env == "test":
        record = {
            "to": settings.smtp_to or "mock-operator@local",
            "subject": subject,
            "body": body,
            "alert_id": alert.id,
        }
        _MOCK_OUTBOX.append(record)
        return {"sent": True, "provider": "mock"}

    if not settings.smtp_username or not settings.smtp_password or not settings.smtp_to:
        return {"sent": False, "provider": "smtp_unconfigured"}

    msg = MIMEText(body, "plain", "utf-8")
    msg["From"] = settings.smtp_from or settings.smtp_username
    msg["To"] = settings.smtp_to
    msg["Subject"] = subject

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
        server.starttls()
        server.login(settings.smtp_username, settings.smtp_password)
        server.send_message(msg)
    return {"sent": True, "provider": "smtp"}


def trigger_or_update_alert(
    db: Session,
    asset_id: int,
    category: str,
    severity: str,
    title: str,
    message: str,
    data_source: str,
    sensor_id: Optional[int] = None,
    session_id: Optional[int] = None,
    persistence_required: int = 1,
    cooldown_seconds: int = 60,
    metadata: Optional[dict[str, Any]] = None,
) -> Optional[Alert]:
    """
    Create or deduplicate an alert respecting persistence_required and cooldown_seconds.
    """
    dedup_key = f"{asset_id}:{data_source}:{category}:{severity}"
    _PERSISTENCE_COUNTS[dedup_key] += 1
    if _PERSISTENCE_COUNTS[dedup_key] < persistence_required:
        return None

    now = datetime.now(timezone.utc)
    existing = (
        db.query(Alert)
        .filter(
            Alert.dedup_key == dedup_key,
            Alert.status.in_(["open", "acknowledged"]),
        )
        .order_by(Alert.id.desc())
        .first()
    )

    if existing is not None:
        last_seen = existing.last_seen_at
        if last_seen.tzinfo is None:
            last_seen = last_seen.replace(tzinfo=timezone.utc)
        elapsed = (now - last_seen).total_seconds()
        existing.occurrence_count += 1
        existing.last_seen_at = now
        existing.message = message
        if metadata:
            existing.metadata_json = {**existing.metadata_json, **metadata}
        if existing.occurrence_count >= 5 and existing.severity == "critical":
            existing.escalated = True
        db.commit()
        db.refresh(existing)
        if elapsed >= cooldown_seconds and existing.status == "open":
            _send_notification_email(existing)
        return existing

    # Check recently resolved cooldown (hysteresis)
    recent_resolved = (
        db.query(Alert)
        .filter(
            Alert.dedup_key == dedup_key,
            Alert.status == "resolved",
            Alert.resolved_at >= now - timedelta(seconds=min(cooldown_seconds, 30)),
        )
        .first()
    )
    if recent_resolved is not None and severity != "critical":
        return None

    alert = Alert(
        asset_id=asset_id,
        sensor_id=sensor_id,
        session_id=session_id,
        data_source=data_source,
        category=category,
        severity=severity,
        title=title,
        message=message,
        dedup_key=dedup_key,
        occurrence_count=1,
        status="open",
        metadata_json=metadata or {},
        first_seen_at=now,
        last_seen_at=now,
    )
    db.add(alert)
    db.commit()
    db.refresh(alert)

    notif = _send_notification_email(alert)
    db.add(
        AuditLog(
            actor="alert-engine",
            action="alert.created",
            resource_type="alert",
            resource_id=str(alert.id),
            details_json={"severity": severity, "category": category, "data_source": data_source, "notification": notif},
        )
    )
    db.commit()
    return alert


def reset_alert_persistence(asset_id: int, data_source: str, category: str) -> None:
    """Reset persistence counters on healthy recovery (hysteresis support)."""
    prefix = f"{asset_id}:{data_source}:{category}:"
    for k in [key for key in _PERSISTENCE_COUNTS if key.startswith(prefix)]:
        _PERSISTENCE_COUNTS[k] = 0
