# VERTEX and VERTEX Studio

Run `.\START_VERTEX.bat` from the project root on Windows. Open [VERTEX](http://127.0.0.1:5173/) and choose **Launch Studio**. Direct links to [Studio](http://127.0.0.1:5173/studio) and the [Simulation Lab](http://127.0.0.1:5173/studio/simulation) also work. Use `.\scripts\stop.ps1` to shut down managed services.

For a simulation, select a machine or create the simulated demo asset from the empty overview. Choose **Explore Simulation**, start a healthy run and switch to **Bearing Fault**. Drag to orbit, right-drag to pan and scroll to zoom. Press **Stop** when finished. Navigating away leaves the server session running until it stops or reaches its duration.

See the [implementation report](docs/FINAL_IMPLEMENTATION_REPORT.md), [validation notes](docs/BROWSER_TEST_REPORT.md) and [simulation limits](docs/SIMULATION_LIMITATIONS.md).

![Public product website](docs/screenshots/homepage.png)

## Key Capabilities

- **Modern Pure-Black Interface & Discovery:** Pure-black `#000000` industrial product website with horizontal grouped navigation (**Monitor**, **Inspect**, **Intelligence**, **Simulate**), `Ctrl+K` Command Palette, offline-bundled `Space Grotesk` / `Inter` / `JetBrains Mono` typography, and resilient offline recovery UI.
- **Explicit Mode & Provenance Separation:** Cleanly isolates `live` hardware, `simulation`, and CSV `replay` sessions across both backend persistence (`data_source`) and frontend WebSocket UI rendering.
- **Hardware & Protocol Adapters:** Standardized `SensorAdapter` interface supporting `Serial` (ESP32/Arduino/Raspberry Pi/ADXL345), `MQTT`, `USB Camera`, `CSV Replay`, and `Simulation`. Disconnected sensors explicitly display `disconnected` / `unavailable` and never fabricate readings.
- **Vibration Signal Processing (NumPy + SciPy):** DC removal, linear detrending, optional Butterworth filtering, Hann/Hamming/Rect windowing, coherent-gain-normalized FFT, Welch PSD, 13 time-domain features, Nyquist-bounded harmonics, and high-pass filtered velocity RMS integration ($\text{mm/s}$).
- **Deterministic Physical Simulation Lab:** Seed-reproducible triaxial vibration and thermal simulation across 15 operating/fault scenarios with live FFT/waveform streaming and isolated ML inference without scenario-label leakage.
- **Audited ML & Modality Engines:**
  - **Vibration Classifier** (`RandomForestClassifier` selected on group-split validation; OOD & low-confidence abstention).
  - **Operating-Context Anomaly Detector** (`IsolationForest` fit strictly on normal operating regimes).
  - **Thermal Analysis Engine** (asset-specific thresholds, rate-of-change, baseline deviation, statistical z-score).
  - **Vision Inspection Engine** (image format/blur/brightness/glare validation + experimental HSV/texture corrosion baseline; supervised defect CNN explicitly marked unavailable without a labeled dataset).
  - **Multimodal Fusion & Conservative RUL** (configurable weights, missing-modality renormalization, critical safety overrides, and conservative linear RUL reporting only when sufficient degradation history exists).
- **VERTEX Intelligence & Operations:** Alert deduplication/cooldown/ack/resolve (simulated alerts isolated from external email), maintenance work orders, CSV/PDF reports, and read-only **VERTEX Intelligence** (local Ollama `qwen3:4b` + deterministic non-LLM fallback).

---

## Architecture

```text
Conditioning-System/
├── backend/              # FastAPI REST + WebSockets, SQLAlchemy 2.0, Alembic, DSP, ML, Workers
├── frontend/             # React 18 + TypeScript + Vite + Tailwind CSS (Pure-Black Website + 14+ Workspaces)
├── training/             # Audited group-split training pipeline
├── datasets/             # Quarantined legacy CSVs, processed datasets & JSON manifests
├── models/               # Versioned artifacts & registry (SHA-256 verified)
├── scripts/              # Windows PowerShell setup, start, status, stop, test & demo scripts
├── tests/                # Playwright E2E browser inspection (online, offline recovery, persistence)
├── legacy/               # Preserved original Streamlit apps, legacy pickles, plots & docs
├── docs/                 # Audits, architecture, ML methodology, repair/UI/browser reports & screenshots
└── START_VERTEX.bat      # Double-click Windows launcher
```

---

## Quick Start (Native Windows 11)

**Prerequisites:** Python 3.12+, Node.js 18+, optional Ollama (`qwen3:4b`). See [Startup Guide](file:///c:/collegeproject/Conditioning-System-main/docs/STARTUP_GUIDE.md) for full details.

```powershell
# 1. One-time setup (venv, dependencies, DB migrations, bootstrap ML models, frontend build)
.\scripts\setup.ps1

# 2. Launch FastAPI backend (127.0.0.1:8000) & React UI (127.0.0.1:5173) after health verification
.\scripts\start.ps1

# 3. Inspect live service health & readiness
.\scripts\status.ps1

# 4. Run all automated backend (Pytest) + frontend (tsc/vite build + Vitest) tests
.\scripts\test.ps1

# 5. Stop only managed VERTEX processes
.\scripts\stop.ps1
```

Docker deployment is also available via `docker compose up --build`.

---

## Documentation Index

- [Backend Repair Report](file:///c:/collegeproject/Conditioning-System-main/docs/BACKEND_REPAIR_REPORT.md) | [UI Redesign Report](file:///c:/collegeproject/Conditioning-System-main/docs/UI_REDESIGN_REPORT.md) | [Browser Test Report](file:///c:/collegeproject/Conditioning-System-main/docs/BROWSER_TEST_REPORT.md) | [Startup Guide](file:///c:/collegeproject/Conditioning-System-main/docs/STARTUP_GUIDE.md)
- [Repository Audit](file:///c:/collegeproject/Conditioning-System-main/docs/REPOSITORY_AUDIT.md) | [Bug Register](file:///c:/collegeproject/Conditioning-System-main/docs/BUG_REGISTER.md) | [Architecture](file:///c:/collegeproject/Conditioning-System-main/docs/ARCHITECTURE.md) | [API Reference](file:///c:/collegeproject/Conditioning-System-main/docs/API_REFERENCE.md)
- [Signal Processing](file:///c:/collegeproject/Conditioning-System-main/docs/SIGNAL_PROCESSING.md) | [ML Methodology](file:///c:/collegeproject/Conditioning-System-main/docs/ML_METHODOLOGY.md) | [Model Cards](file:///c:/collegeproject/Conditioning-System-main/docs/MODEL_CARDS.md) | [Dataset Provenance](file:///c:/collegeproject/Conditioning-System-main/docs/DATASET_PROVENANCE.md)
- [Security Review](file:///c:/collegeproject/Conditioning-System-main/docs/SECURITY_REVIEW.md) | [Performance Report](file:///c:/collegeproject/Conditioning-System-main/docs/PERFORMANCE_REPORT.md) | [Known Limitations](file:///c:/collegeproject/Conditioning-System-main/docs/KNOWN_LIMITATIONS.md)
