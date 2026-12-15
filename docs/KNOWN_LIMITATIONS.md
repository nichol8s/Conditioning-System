# VERTEX 2.0 — Known Limitations & Feature Classification

## 1. Feature Classification Matrix

| Feature / Component | Classification | Notes |
|---|---|---|
| FastAPI backend, SQLite/Alembic DB, REST & WebSockets | **Verified** | Verified via Pytest integration suite and live browser tests |
| Signal Processing Engine (13 time features, FFT, PSD, Velocity RMS) | **Verified** | Verified against analytical sine-wave RMS, FFT peak, and Nyquist tests |
| Deterministic Physical Simulation Engine (14 scenarios) | **Verified** | Seed-reproducible; isolated via `data_source="simulation"` |
| Vibration Classifier & Anomaly Detector | **Verified (Simulated Data)** | Trained & evaluated on `vertex_physical_vibration_v1` with group splits; requires real field recordings before production industrial deployment |
| CSV Upload & Historical Replay | **Verified** | Validated schema mapping and streaming |
| Alerts, Deduplication, Maintenance, CSV/PDF Reports | **Verified** | Verified via unit, integration, and browser tests (mock SMTP used in tests) |
| VERTEX Intelligence (Deterministic Fallback) | **Verified** | Grounded in persisted DB records |
| VERTEX Intelligence (Local Ollama `qwen3:4b`) | **Implemented / Runtime-Dependent** | Requires local Ollama daemon running |
| Vision Corrosion Heuristic (`cv-hsv-texture-baseline-v1`) | **Experimental** | OpenCV quality checks + HSV/edge heuristic; not a supervised CNN |
| Vision Supervised Defect CNN (Cracks / Tool Wear) | **Unavailable** | Blocked by absence of labeled industrial defect image dataset |
| Remaining Useful Life (RUL) | **Experimental / Unavailable** | Linear trend infrastructure exists; returns unavailable unless $\ge 8$ degrading assessments exist |
| Physical Hardware (Serial/ADXL345, MQTT, USB Camera) | **Implemented but Unverified** | Disconnection/error handling verified; physical hardware read loop unverified without attached hardware |
| Live Email SMTP Delivery | **Implemented (Mock-Verified)** | Verified with mock provider; real Gmail SMTP requires user credentials in `.env` |
| Docker & Docker Compose | **Implemented but Unverified** | Dockerfiles created; container runtime build not executed in this session |

## 2. Safety Disclaimers
- VERTEX 2.0 does not perform autonomous physical machine control.
- Do not rely solely on AI predictions or experimental health scores to continue operating potentially unsafe equipment; always perform qualified human inspection.
