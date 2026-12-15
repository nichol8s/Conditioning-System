# VERTEX 2.0 — Migration Plan

**Baseline Commit:** `314b7a4` (`main`)  
**Development Branch:** `feature/vertex-2.0`

---

## 1. Guiding Principles

1. **Preserve all legacy files** before archiving (`legacy/` directory after verifying dependencies and keeping original `main` commit untouched).
2. **Build backend foundation first**, verify with automated tests, then build ML/DSP engines, then build React/TypeScript frontend, then run full-stack + browser + E2E validation.
3. **Never fabricate predictions, telemetry, or accuracy**. Where a real dataset/model is absent (e.g., asset-specific RUL or supervised industrial vision defect dataset), return an explicit `unavailable` / `experimental` state.

---

## 2. Phased Migration Plan

### Phase 1: Repository Restructuring & Legacy Preservation
- Create `backend/`, `frontend/`, `datasets/{raw,processed,synthetic,manifests}/`, `models/{registry,artifacts}/`, `training/`, `hardware/`, `scripts/`, `docs/`, `legacy/`, `tests/`.
- Move legacy Streamlit apps (`app.py`, `Minor1.py`, `run_vertex.py`, `vertex_app.py`, `vertex_interactive_app.py`, `vertex_enhanced_final.py`, `VibraSense_Pro_40K_App.py`, `vertex_requirements.txt`, legacy docs/plots/old joblib files) into `legacy/` ONLY after creating the replacement architecture, or keep legacy untouched until Phase 3/4 and archive cleanly at milestone completion.
- Quarantine `tool_wear_dataset.csv` and `VibraSense_Pro_MEGA_Dataset_40K.csv` in `datasets/synthetic/` with full JSON/Markdown manifests documenting their synthetic provenance and known flaws.

### Phase 2: Backend Core & Database (`backend/`)
- Create Python 3.12 virtual environment `backend/.venv` with pinned compatible dependencies (FastAPI, Uvicorn, SQLAlchemy, Alembic, Pydantic v2, NumPy, SciPy, Scikit-learn, Joblib, OpenCV-headless, Pillow, PySerial, Paho-MQTT, Pytest, HTTPX, ReportLab/FPDF2).
- Implement relational SQLite schema (PostgreSQL-compatible via SQLAlchemy 2.0 + Alembic): Assets, Sensors, AcquisitionSessions, SensorReadings (with retention/downsampling), SignalWindows, ExtractedFeatures, Predictions, HealthAssessments, Alerts, MaintenanceRecords, InspectionRecords, DatasetManifests, ModelVersions, TrainingJobs, SimulationSessions, SystemConfigs, AuditLogs.
- Implement `/api/v1/` REST routes, structured JSON logging with `X-Request-ID`, health/readiness probes, graceful shutdown, and WebSocket hub with heartbeats, bounded queues, sequence numbers, and backpressure.

### Phase 3: Acquisition, Signal Processing & Simulation
- **Signal Processing (`backend/app/signal_processing/`)**: Windowing (Hann/Hamming/Rect), DC offset removal, linear detrending, Butterworth bandpass/highpass filtering, amplitude-normalized FFT (respecting Nyquist `fs/2`), Welch PSD, time-domain features (Mean, RMS, Std, Var, Max, Min, Peak, Peak-to-Peak, Skewness, Kurtosis, Crest Factor, Impulse Factor, Shape Factor), frequency-domain features (Dominant Freq, Spectral Centroid, Spectral Entropy, Band Energies, Harmonics `1X..5X` when RPM known), and Drift-corrected Velocity RMS integration (`mm/s`).
- **Simulation Engine (`backend/app/simulation/`)**: Deterministic seeded (`np.random.default_rng(seed)`) physical signal synthesizer supporting `healthy`, `tool_wear`, `imbalance`, `misalignment`, `bearing_fault`, `looseness`, `overheating`, `corrosion`, `vibration_spike`, `sensor_disconnect`, `sensor_saturation`, `sensor_noise`, `missing_data`, `combined_faults`. Never passes scenario label into ML inference.
- **Sensor Adapters (`backend/app/sensors/`)**: Common abstract base (`connect`, `disconnect`, `read`, `stream`, `get_status`, `validate_config`, `reconnect`, `release`) with concrete `SimulationAdapter`, `CsvReplayAdapter`, `SerialAdapter` (including optional ADXL345 frame parser), `MqttAdapter`, and `CameraAdapter`. Strict mode isolation and explicit `disconnected`/`unavailable` states.

### Phase 4: Audited ML Engines & Model Registry
- **Datasets & Training (`training/`)**:
  - Generate physically grounded synthetic vibration time-series waveforms across diverse operating conditions (`RPM`, `load`, `noise`) grouped by simulated `machine_id`/`tool_id` (zero data leakage; train/val/test split by asset/session BEFORE feature scaling).
  - Also investigate/support real open-benchmark tabular/vibration datasets if lightweight & verifiable (e.g. `AI4I 2020` via UCI/open checksummed download if network allowed, or document availability cleanly without fabricating). Let's check network/dataset availability during Phase 4.
- **Vibration Classifier**: Compare Logistic Regression, Random Forest, Gradient Boosting (and XGBoost if installed) on validation split; enforce feature schema order, probability calibration / confidence abstention (`unknown` when OOD or low confidence).
- **Anomaly Detection**: Isolation Forest trained strictly on normal operating regimes with RPM/load context features; outputs anomaly score & threshold, not fake failure probability.
- **Thermal Engine**: Rule-based machine-specific thresholds + rate-of-change (`°C/min`) + baseline deviation + statistical z-score/Isolation Forest anomaly detection; C/F conversion.
- **Computer Vision Engine**: Image validation (format, size, blur via Laplacian variance, brightness/exposure, reflection checks) + OpenCV/PyTorch MobileNetV3 or documented experimental color-texture baseline. Explicitly mark supervised defect classification as `experimental` or `unavailable` if no labeled industrial rust/defect dataset is trained and validated on held-out real images—never fake bounding boxes or claim validated defect AI without training/validation evidence.
- **RUL Engine**: Trend regression infrastructure with MAE/RMSE evaluation; returns explicit `"Remaining useful life estimation is unavailable for this asset."` unless sufficient monotonic degradation history or a validated run-to-failure model exists.
- **Multimodal Fusion**: Configurable weighted scoring (`0.40` vib, `0.25` vision, `0.20` thermal, `0.15` anomaly) with double-counting prevention, missing-modality renormalization, minimum evidence checks, and critical single-modality safety overrides.
- **Model Registry**: Atomic writes, SHA-256 artifact checksums, version metadata, validation gates before activation, and rollback.

### Phase 5: Alert Engine, Reporting & AI Assistant
- Alert deduplication, cooldowns, hysteresis, persistence window (`N` consecutive violations), ack/resolve, audit trail, simulated alert isolation, env-based SMTP + mock test provider.
- CSV & PDF report generation (`ReportLab`).
- **VERTEX Intelligence**: Read-only tool-calling + RAG assistant backed by local Ollama (`qwen3:4b`) with deterministic non-LLM structured summary fallback when Ollama is offline or disabled.

### Phase 6: React + TypeScript Frontend (`frontend/`)
- Vite + React 18 + TypeScript + Tailwind CSS + React Router + TanStack Query + Zustand + Plotly/Recharts + Lucide icons.
- Industrial dark command center (plus light theme toggle) implementing all 14 pages with real API/WebSocket data, empty/loading/error states, and zero placeholder controls.

### Phase 7: Testing, Browser Inspection, E2E Demo & Documentation
- Pytest (unit, integration, ML), Vitest + RTL (frontend), Playwright/Antigravity browser inspection across desktop/tablet/mobile with screenshots in `docs/screenshots/`, full Scenario A–H verification, performance & security review, and complete documentation suite.
