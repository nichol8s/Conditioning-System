# VERTEX 2.0 — Architecture Decision Records (ADRs)

## ADR-001: Separate FastAPI Backend + React/TypeScript Frontend
- **Status:** Accepted (Confirmed User Decision)
- **Context:** Legacy codebase consists of 4 monolithic Streamlit scripts mixing UI HTML/CSS, CSV loading, model retraining, and SMTP logic in single files.
- **Decision:** Build a layered FastAPI backend (`/api/v1/` REST + WebSockets) and a Vite + React 18 + TypeScript + Tailwind CSS frontend.
- **Consequences:** Clean separation of concerns, non-blocking background jobs, typed contracts, responsive industrial UI, testable API and UI layers.

## ADR-002: SQLite (Local) with SQLAlchemy 2.0 + Alembic (PostgreSQL-Compatible)
- **Status:** Accepted
- **Context:** Offline local operation on Windows 11 laptop without requiring Docker or external DB server, while supporting PostgreSQL in production.
- **Decision:** Use SQLAlchemy 2.0 ORM with standard SQL types (no SQLite-only dialect lock-in in models) and Alembic migrations; default `DATABASE_URL=sqlite:///./vertex.db` with WAL mode enabled for concurrent reader/writer access.

## ADR-003: Strict Provenance Separation (`live`, `simulation`, `replay`)
- **Status:** Accepted (Non-Negotiable Engineering Rule)
- **Context:** Legacy apps mixed simulated/random data into main dashboards and never tracked sensor connection state.
- **Decision:** Every `AcquisitionSession`, `SensorReading`, `Prediction`, `HealthAssessment`, and `Alert` carries a mandatory `data_source` (`live` | `simulation` | `replay`) and `session_id`. Operational dashboards filter or explicitly label simulated/replay records, and switching modes cleanly terminates active sessions.

## ADR-004: Quarantine Legacy Datasets & Rebuild Physically Grounded Vibration Pipeline
- **Status:** Accepted
- **Context:** Audit proved `tool_wear_dataset.csv` has uniform random noise in vibration features and `VibraSense_Pro_MEGA_Dataset_40K.csv` has physically impossible negative/inverted RMS (`Healthy=+2.5`, `Worn=-1.77`).
- **Decision:** Preserve original CSVs under `datasets/synthetic/` with explicit manifests documenting flaws; archive legacy `.joblib` files (which also fail to load `GradientBoostingClassifier` on `sklearn>=1.4`); train new vibration and anomaly models on physically consistent time-series signal extractions with grouped train/val/test splits (`Pipeline` fit strictly on train).

## ADR-005: Honest Availability States for Vision Defect Classification & RUL
- **Status:** Accepted (Non-Negotiable Engineering Rule)
- **Context:** Target hardware has 4 GB VRAM and no labeled industrial defect image dataset or run-to-failure dataset exists in the repository.
- **Decision:**
  - Vision Engine provides deterministic image validation, quality metrics (blur, brightness, exposure, reflection), an explicitly labeled `experimental` color/texture corrosion heuristic baseline, and infrastructure for a PyTorch/ONNX classifier marked `unavailable` until a validated labeled defect model is registered.
  - RUL Engine provides linear/ridge degradation trend analysis with uncertainty bounds ONLY when sufficient historical monotonic data exists for an asset; otherwise returns `"Remaining useful life estimation is unavailable for this asset."`.

## ADR-006: Local Python 3.12 Virtual Environment (`backend/.venv`)
- **Status:** Accepted
- **Context:** System has Python 3.10, 3.12, and 3.13 with mismatched package sets (`fastapi` on 3.12, `scikit-learn 1.9.0` on 3.13, `streamlit` absent).
- **Decision:** Create an isolated `backend/.venv` using Python 3.12.10 with pinned dependencies in `backend/requirements.txt` so backend, ML, DSP, and tests execute deterministically.
