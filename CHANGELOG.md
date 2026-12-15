# Changelog

All notable changes to **VERTEX 2.0** are documented in this file.

## [2.0.0] - 2026-12-15

### Added
- **Backend (`backend/`):** FastAPI `/api/v1/` REST & WebSocket server, SQLAlchemy 2.0 + Alembic schema (18 tables), structured JSON logging with `X-Request-ID`, environment-based config (`pydantic-settings`), optional JWT + `bcrypt` auth.
- **Acquisition & DSP (`backend/app/sensors/`, `signal_processing/`, `simulation/`):** Standardized `SensorAdapter` interface (`Simulation`, `CsvReplay`, `Serial/ADXL345`, `MQTT`, `Camera`), deterministic 14-scenario physical simulator, NumPy/SciPy DSP engine (13 time features, coherent-gain-normalized FFT, Welch PSD, Nyquist-bounded harmonics, velocity RMS integration).
- **ML & Model Registry (`training/`, `backend/app/ml/`):** Group-split training pipeline (`vertex_physical_vibration_v1`), `RandomForestClassifier` vibration classifier, `IsolationForest` anomaly detector, asset-threshold thermal engine, OpenCV image quality & experimental corrosion heuristic, conservative RUL engine, multimodal fusion with critical safety overrides, SHA-256 verified model registry, and background training worker.
- **Operations (`backend/app/alerts/`, `reports/`, `assistant/`):** Deduplicated alert engine with simulation isolation, ReportLab PDF & CSV exports, and VERTEX Intelligence (local Ollama `qwen3:4b` + deterministic non-LLM fallback).
- **Frontend (`frontend/`):** React 18 + TypeScript + Vite + Tailwind CSS industrial command centre across 14 pages with WebSocket streaming, dark/light themes, and responsive desktop/tablet/mobile layouts.
- **Testing & Deployment:** Pytest suite (18 tests), Vitest suite (5 tests), Playwright 14-page browser inspection (`tests/e2e/browser_inspect.py`), Windows PowerShell scripts (`scripts/*.ps1`), Dockerfiles, and `docker-compose.yml`.

### Changed / Preserved
- Preserved original Streamlit scripts, legacy `.joblib` pickles, plots, and markdown under `legacy/`.
- Quarantined `tool_wear_dataset.csv` and `VibraSense_Pro_MEGA_Dataset_40K.csv` under `datasets/synthetic/` with provenance manifests.
