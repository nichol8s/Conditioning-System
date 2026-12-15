"""
Versioned Model Registry with SHA-256 verification, atomic writes, caching, and rollback.
"""

from __future__ import annotations

import os
import tempfile
from pathlib import Path
from typing import Any, Optional

import joblib
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.logging import get_logger
from app.core.security import sha256_file
from app.database.models import ModelVersion

logger = get_logger(__name__)

# In-memory cache keyed by (model_id, version, checksum)
_MODEL_CACHE: dict[tuple[str, str, str], Any] = {}


def clear_model_cache() -> None:
    _MODEL_CACHE.clear()


def atomic_save_bundle(bundle: dict[str, Any], target_path: Path) -> str:
    """Atomically write a joblib bundle and return its SHA-256 checksum."""
    target_path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=".tmp_", suffix=".joblib", dir=str(target_path.parent))
    os.close(fd)
    tmp_path = Path(tmp_name)
    try:
        joblib.dump(bundle, tmp_path, compress=3)
        os.replace(tmp_path, target_path)
    except Exception:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)
        raise
    return sha256_file(target_path)


def load_verified_bundle(model_row: ModelVersion) -> dict[str, Any]:
    """Load a registered model bundle after verifying path safety and SHA-256 checksum."""
    settings = get_settings()
    artifact_path = Path(model_row.artifact_path)
    if not artifact_path.is_absolute():
        artifact_path = (settings.models_dir / artifact_path).resolve()
    else:
        artifact_path = artifact_path.resolve()

    if not artifact_path.exists():
        raise FileNotFoundError(f"Model artifact missing at {artifact_path}")

    actual_checksum = sha256_file(artifact_path)
    if actual_checksum != model_row.artifact_checksum:
        raise ValueError(
            f"Checksum mismatch for model {model_row.model_id}:{model_row.version} "
            f"(expected {model_row.artifact_checksum[:12]}, got {actual_checksum[:12]})"
        )

    cache_key = (model_row.model_id, model_row.version, actual_checksum)
    if cache_key not in _MODEL_CACHE:
        _MODEL_CACHE[cache_key] = joblib.load(artifact_path)
        logger.info(f"Loaded verified model bundle {model_row.model_id}:{model_row.version}")
    return _MODEL_CACHE[cache_key]


def get_active_model(db: Session, modality: str) -> Optional[ModelVersion]:
    return (
        db.query(ModelVersion)
        .filter(ModelVersion.modality == modality, ModelVersion.is_active.is_(True), ModelVersion.status == "active")
        .order_by(ModelVersion.id.desc())
        .first()
    )


def activate_model(db: Session, model_db_id: int) -> ModelVersion:
    target = db.query(ModelVersion).filter(ModelVersion.id == model_db_id).first()
    if target is None:
        raise ValueError("Model version not found")
    if target.status == "failed":
        raise ValueError("Cannot activate a failed model")
    if not target.feature_schema_json:
        raise ValueError("Cannot activate model without validated feature schema")

    # Verify artifact loads cleanly before activating
    load_verified_bundle(target)

    siblings = db.query(ModelVersion).filter(ModelVersion.modality == target.modality, ModelVersion.is_active.is_(True)).all()
    for sib in siblings:
        sib.is_active = False
        if sib.status == "active":
            sib.status = "validated"

    target.is_active = True
    target.status = "active"
    db.commit()
    db.refresh(target)
    return target


def rollback_modality_model(db: Session, modality: str) -> ModelVersion:
    """Deactivate current active model and restore the most recent validated previous version."""
    current = get_active_model(db, modality)
    candidates = (
        db.query(ModelVersion)
        .filter(
            ModelVersion.modality == modality,
            ModelVersion.status == "validated",
            ModelVersion.id != (current.id if current else -1),
        )
        .order_by(ModelVersion.id.desc())
        .all()
    )
    if not candidates:
        raise ValueError(f"No validated rollback candidate available for modality '{modality}'")
    return activate_model(db, candidates[0].id)
