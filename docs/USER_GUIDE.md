# VERTEX 2.0 — User & Demonstration Guide

## 1. Quick Start (Native Windows)
```powershell
# 1. One-time setup (venv, deps, DB migrations, model bootstrap, frontend build)
.\scripts\setup.ps1

# 2. Start FastAPI backend (port 8000) & React frontend (port 5173)
.\scripts\start.ps1

# 3. Open in browser: http://127.0.0.1:5173
```

## 2. End-to-End Demonstration Walkthrough (Scenarios A–H)
- **Scenario A (Normal Operation):** In **Asset Management**, register `CNC-001` and assign a `simulation` sensor. In **Simulation Lab**, select `healthy` (`fault_severity = 0.0`) and click **Start**. Observe triaxial waveform, FFT dominant peak at `RPM/60` (`30 Hz` for `1800 RPM`), `Healthy` ML prediction, and health index.
- **Scenario B (Fault Escalation):** While running, switch scenario to `bearing_fault` and raise `fault_severity` to `0.95`. Observe elevated RMS/kurtosis, high-frequency spectral shifts, transition to `Severe` prediction, critical health override, and deduplicated alerts in **Alerts**.
- **Scenario C (Sensor Failure):** Switch scenario to `sensor_disconnect` (or attempt Live Mode on an unplugged Serial port). The system marks the sensor `disconnected` / `unavailable`, triggers a disconnection alert, and displays `unknown` instead of fabricating healthy values.
- **Scenario D (Dataset Replay):** On **Dataset & Replay**, upload a CSV file, preview schema/rows, map columns (`timestamp`, `x`, `y`, `z`, `temperature_c`), and start replay.
- **Scenario E (Vision Inspection):** On **Vision Inspection**, upload a machine surface PNG/JPG to view quality metrics (Laplacian sharpness, brightness, glare) and experimental HSV/texture corrosion screening.
- **Scenario F (Persistence):** Restart servers (`.\scripts\stop.ps1` then `.\scripts\start.ps1`) — assets, sensors, alerts, inspections, maintenance orders, and registered models persist in `backend/vertex.db`.
- **Scenario G (VERTEX Intelligence):** On **VERTEX Intelligence**, ask about an asset's condition. Queries local Ollama (`qwen3:4b`) when running, or returns a grounded deterministic record summary when offline.
- **Scenario H (Model Failure):** Corrupting a model artifact or checksum raises an explicit validation error and never fabricates predictions.
