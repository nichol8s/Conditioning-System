"""
Background Training Job Manager (thread-safe, cancellable, non-blocking for FastAPI).
"""

from __future__ import annotations

import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pandas as pd

from app.core.config import ROOT_DIR, get_settings
from app.core.logging import get_logger
from app.database.models import AuditLog, ModelVersion, TrainingJob
from app.database.session import db_session
from app.ml.registry import atomic_save_bundle

import sys

if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from training.train_models import (  # noqa: E402
    build_physical_vibration_dataset,
    train_and_evaluate_vibration,
    train_anomaly_detector,
)

logger = get_logger(__name__)
_ACTIVE_THREADS: dict[str, threading.Thread] = {}
_LOCK = threading.Lock()


def start_training_job(
    modality: str,
    dataset_name: str,
    algorithm: str,
    test_size: float = 0.2,
    val_size: float = 0.2,
    random_state: int = 42,
    hyperparams: dict[str, Any] | None = None,
) -> TrainingJob:
    job_code = f"TRN-{uuid.uuid4().hex[:8].upper()}"
    with db_session() as db:
        job = TrainingJob(
            job_code=job_code,
            modality=modality,
            dataset_name=dataset_name,
            algorithm=algorithm,
            hyperparams_json=hyperparams or {},
            status="queued",
            progress_pct=0.0,
            current_stage="queued",
        )
        db.add(job)
        db.commit()
        db.refresh(job)

    t = threading.Thread(
        target=_run_job,
        args=(job.id, job_code, modality, dataset_name, algorithm, test_size, val_size, random_state),
        daemon=True,
    )
    with _LOCK:
        _ACTIVE_THREADS[job_code] = t
    t.start()
    return job


def request_job_cancellation(job_code: str) -> bool:
    with db_session() as db:
        job = db.query(TrainingJob).filter(TrainingJob.job_code == job_code).first()
        if not job or job.status in ("completed", "failed", "cancelled"):
            return False
        job.cancel_requested = True
        db.commit()
        return True


def _update_progress(job_id: int, pct: float, stage: str) -> bool:
    with db_session() as db:
        job = db.query(TrainingJob).filter(TrainingJob.id == job_id).first()
        if not job:
            return False
        if job.cancel_requested:
            return False
        job.progress_pct = pct
        job.current_stage = stage
        db.commit()
        return True


def _run_job(
    job_id: int,
    job_code: str,
    modality: str,
    dataset_name: str,
    algorithm: str,
    test_size: float,
    val_size: float,
    random_state: int,
) -> None:
    settings = get_settings()
    try:
        with db_session() as db:
            job = db.query(TrainingJob).filter(TrainingJob.id == job_id).first()
            if not job:
                return
            job.status = "running"
            job.started_at = datetime.now(timezone.utc)
            job.progress_pct = 5.0
            job.current_stage = "loading_dataset"
            db.commit()

        csv_path = settings.datasets_dir / "processed" / f"{dataset_name}.csv"
        if not csv_path.exists():
            df = build_physical_vibration_dataset(csv_path, n_machines=24, windows_per_machine=30, seed=random_state)
        else:
            df = pd.read_csv(csv_path)

        if not _update_progress(job_id, 15.0, "preparing_splits"):
            _mark_cancelled(job_id)
            return

        if modality == "anomaly" or algorithm == "isolation_forest":
            bundle = train_anomaly_detector(df, random_state=random_state)
            version_tag = f"2.0.{job_id}"
            rel_path = f"artifacts/anomaly_{job_code}.joblib"
            model_id = "vertex-anom-iforest"
            model_name = "VERTEX Operating-Context Anomaly Detector"
        else:
            def _cb(pct: float, stage: str) -> None:
                if not _update_progress(job_id, pct, stage):
                    raise InterruptedError("Training cancelled by user")

            bundle = train_and_evaluate_vibration(
                df,
                algorithm_override=algorithm,
                test_size=test_size,
                val_size=val_size,
                random_state=random_state,
                progress_cb=_cb,
            )
            version_tag = f"2.0.{job_id}"
            rel_path = f"artifacts/vibration_{job_code}.joblib"
            model_id = "vertex-vib-clf"
            model_name = "VERTEX Vibration Condition Classifier"

        if not _update_progress(job_id, 92.0, "saving_validated_candidate"):
            _mark_cancelled(job_id)
            return

        checksum = atomic_save_bundle(bundle, settings.models_dir / rel_path)

        with db_session() as db:
            # Candidate is registered as 'validated' (NOT auto-activated without review)
            mv = ModelVersion(
                model_id=model_id,
                name=model_name,
                modality=modality,
                version=version_tag,
                algorithm=bundle["algorithm"],
                training_date=datetime.now(timezone.utc),
                dataset_version=dataset_name,
                feature_schema_json=bundle["feature_names"],
                preprocessing_json={"scaler": "StandardScaler", "group_split": "machine_id"},
                metrics_json=bundle["metrics"],
                artifact_path=rel_path,
                artifact_checksum=checksum,
                runtime_requirements_json={"python": "3.12", "scikit-learn": "1.5.2"},
                status="validated",
                is_active=False,
                known_limitations="Candidate model trained via background job; review metrics before activating.",
            )
            db.add(mv)
            db.flush()

            job = db.query(TrainingJob).filter(TrainingJob.id == job_id).first()
            if job:
                job.status = "completed"
                job.progress_pct = 100.0
                job.current_stage = "completed"
                job.metrics_json = bundle["metrics"]
                job.resulting_model_id = mv.id
                job.finished_at = datetime.now(timezone.utc)
            db.add(
                AuditLog(
                    actor="training-worker",
                    action="training.completed",
                    resource_type="training_job",
                    resource_id=job_code,
                    details_json={"model_version_id": mv.id, "metrics": bundle["metrics"]},
                )
            )
            db.commit()

    except InterruptedError:
        _mark_cancelled(job_id)
    except Exception as exc:
        logger.exception("Training job %s failed", job_code)
        with db_session() as db:
            job = db.query(TrainingJob).filter(TrainingJob.id == job_id).first()
            if job:
                job.status = "failed"
                job.error_message = str(exc)
                job.current_stage = "failed"
                job.finished_at = datetime.now(timezone.utc)
                db.commit()
    finally:
        with _LOCK:
            _ACTIVE_THREADS.pop(job_code, None)


def _mark_cancelled(job_id: int) -> None:
    with db_session() as db:
        job = db.query(TrainingJob).filter(TrainingJob.id == job_id).first()
        if job:
            job.status = "cancelled"
            job.current_stage = "cancelled"
            job.finished_at = datetime.now(timezone.utc)
            db.commit()
