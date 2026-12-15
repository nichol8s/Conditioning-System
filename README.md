# VERTEX 2.0 — Intelligent Industrial Condition Monitoring and Predictive Maintenance Platform

**VERTEX 2.0** is a modular, scientifically defensible, full-stack industrial condition monitoring and predictive maintenance platform built with **FastAPI + Python 3.12** and **React + TypeScript + Vite + Tailwind CSS**.

---

## Key Capabilities

- **Explicit Mode & Provenance Separation:** Cleanly isolates `live` hardware, `simulation`, and CSV `replay` sessions (`data_source` tracked across all readings, features, predictions, health assessments, and alerts).
- **Hardware & Protocol Adapters:** Common `SensorAdapter` interface supporting `Serial` (ESP32/Arduino/Raspberry Pi/ADXL345), `MQTT`, `USB Camera`, `CSV Replay`, and `Simulation`. Disconnected sensors explicitly display `disconnected` / `unavailable` and never fabricate readings.
- **Vibration Signal Processing (NumPy + SciPy):** DC removal, linear detrending, optional Butterworth filtering, Hann/Hamming/Rect windowing, coherent-gain-normalized FFT, Welch PSD, 13 time-domain features, Nyquist-bounded $1\times\text{–}5\times$ harmonics, and high-pass filtered velocity RMS integration ($\text{mm/s}$).
- **Deterministic Physical Simulation Engine:** Seed-reproducible triaxial vibration and thermal simulation across 14 operating/fault scenarios (`healthy`, `tool_wear`, `imbalance`, `misalignment`, `bearing_fault`, `looseness`, `overheating`, `corrosion`, `vibration_spike`, `sensor_disconnect`, `sensor_saturation`, `sensor_noise`, `missing_data`, `combined_faults`).
- **Audited ML & Modality Engines:**
  - **Vibration Classifier** (`RandomForestClassifier` selected on group-split validation; OOD & low-confidence abstention).
  - **Operating-Context Anomaly Detector** (`IsolationForest` fit strictly on normal operating regimes).
  - **Thermal Analysis Engine** (asset-specific thresholds, rate-of-change, baseline deviation, statistical z-score).
  - **Vision Inspection Engine** (image format/blur/brightness/glare validation + experimental HSV/texture corrosion baseline; supervised defect CNN explicitly marked unavailable without a labeled dataset).
  - **Multimodal Fusion Engine** (configurable weights, double-counting prevention, missing-modality renormalization, critical single-modality safety overrides).
  - **Conservative RUL Engine** (linear degradation trend only when sufficient monotonic history exists; otherwise reports unavailable).
- **Versioned Model Registry:** Atomic artifact writes, SHA-256 checksum verification, validation gates, activation, rollback, and non-blocking background training jobs.
- **Operations & Intelligence:** Alert deduplication/cooldown/ack/resolve (simulated alerts isolated from external email), maintenance work orders, CSV/PDF reports, and **VERTEX Intelligence** (read-only assistant with local Ollama + deterministic non-LLM fallback).

---

## Architecture

```text
Conditioning-System/
├── backend/              # FastAPI REST + WebSockets, SQLAlchemy 2.0, Alembic, DSP, ML, Workers
├── frontend/             # React 18 + TypeScript + Vite + Tailwind CSS (14 operational pages)
├── training/             # Audited group-split training pipeline
├── datasets/             # Quarantined legacy CSVs, processed datasets & JSON manifests
├── models/               # Versioned artifacts & registry
├── scripts/              # Windows PowerShell setup, start, stop, test & demo scripts
├── tests/                # Playwright E2E browser inspection
├── legacy/               # Preserved original Streamlit apps, legacy pickles, plots & docs
└── docs/                 # Audit, architecture, ML methodology, reports & screenshots
```

---

## Quick Start (Native Windows 11)

**Prerequisites:** Python 3.12+, Node.js 20+, optional Ollama (`qwen3:4b` supported).

```powershell
# 1. Setup virtual environment, dependencies, DB migrations, bootstrap models & frontend build
.\scripts\setup.ps1

# 2. Launch FastAPI backend (http://127.0.0.1:8000) & React UI (http://127.0.0.1:5173)
.\scripts\start.ps1

# 3. Run automated backend + frontend tests
.\scripts\test.ps1

# 4. Run API end-to-end demonstration
.\scripts\demo.ps1

# 5. Stop background servers
.\scripts\stop.ps1
```

Docker deployment is also available via `docker compose up --build`.

---

## Documentation Index

- [Repository Audit](file:///docs/REPOSITORY_AUDIT.md) | [Bug Register](file:///docs/BUG_REGISTER.md) | [Baseline Results](file:///docs/BASELINE_TEST_RESULTS.md)
- [Architecture](file:///docs/ARCHITECTURE.md) | [API Reference](file:///docs/API_REFERENCE.md) | [Hardware Integration](file:///docs/HARDWARE_INTEGRATION.md)
- [Signal Processing](file:///docs/SIGNAL_PROCESSING.md) | [ML Methodology](file:///docs/ML_METHODOLOGY.md) | [Model Cards](file:///docs/MODEL_CARDS.md)
- [Dataset Provenance](file:///docs/DATASET_PROVENANCE.md) | [Security Review](file:///docs/SECURITY_REVIEW.md)
- [User & Demo Guide](file:///docs/USER_GUIDE.md) | [Known Limitations](file:///docs/KNOWN_LIMITATIONS.md)
