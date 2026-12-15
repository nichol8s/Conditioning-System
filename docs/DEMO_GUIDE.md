# VERTEX 2.0 — Demonstration Guide

Run the automated PowerShell API demonstration (with backend running via `.\scripts\start.ps1`):
```powershell
.\scripts\demo.ps1
```

Verified Scenarios Executed End-to-End (against live backend `127.0.0.1:8000`):
- **Scenario A (Healthy Operation):** Asset `DEMO-E2E-01` + `simulation` sensor (`healthy`, 1800 RPM) -> `Healthy`, Health Score `88.33`.
- **Scenario B (Fault Development):** Escalated to `bearing_fault` (`severity=0.95`) -> `Severe`, Health Score `38.0`, 2 alerts generated.
- **Scenario C (Sensor Failure):** Switched to `sensor_disconnect` -> `connection_status="disconnected"`, `condition_category="unknown"`; Live mode on `COM_NONE_99` -> `connected=False`, `data_quality="unavailable"`.
- **Scenario D (Dataset Replay):** Uploaded `demo_replay.csv`, validated schema, replayed 2 rows cleanly.
- **Scenario E (Vision Inspection):** Uploaded `part.png`, assessed image quality, returned `no_obvious_corrosion` (`model_status="experimental"`).
- **Scenario F (Persistence):** Verified assets, alerts, work orders, inspections, and models persist across backend restarts (`backend/vertex.db`).
- **Scenario G (AI Assistant):** Tested `use_llm=False` (`deterministic_fallback`, cited `DEMO-E2E-01`) and `use_llm=True` (`ollama`, `qwen3:4b`).
- **Scenario H (Model Failure):** Tampering checksum in `test_end_to_end_api_workflows` returned HTTP `422` without fabricating predictions.
