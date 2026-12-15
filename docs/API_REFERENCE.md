# VERTEX 2.0 — REST & WebSocket API Reference

Base URL: `http://127.0.0.1:8000/api/v1`  
Interactive OpenAPI Docs: `http://127.0.0.1:8000/docs`

| Group | Endpoint | Method | Purpose |
|---|---|---|---|
| System | `/health`, `/ready` | GET | Liveness & DB/model/Ollama readiness checks |
| System | `/dashboard/summary` | GET | Live counts, health assessments, alerts (source-filtered) |
| System | `/config`, `/diagnostics` | GET, PUT | Non-secret settings & runtime diagnostics |
| Auth | `/auth/token` | POST | JWT issuance when `VERTEX_AUTH_ENABLED=true` |
| Assets | `/assets`, `/assets/{id}`, `/assets/{id}/archive` | GET, POST, PATCH | Asset lifecycle & thresholds |
| Sensors | `/sensors`, `/sensors/{id}/probe` | GET, POST, PATCH | Sensor registry & hardware connectivity probe |
| Live | `/live/start`, `/live/stop/{asset_id}` | POST | Start/stop Serial or MQTT acquisition |
| Simulation | `/simulation/start`, `/simulation/{asset_id}`, `/simulation/{asset_id}/pause\|resume\|stop` | POST, PATCH | Deterministic waveform simulation lifecycle |
| Replay | `/datasets/upload`, `/datasets`, `/replay/start`, `/replay/{asset_id}/stop` | GET, POST | CSV upload, validation, column-mapped replay |
| DSP | `/signal/analyze`, `/features/trends`, `/readings` | POST, GET | FFT, PSD, 13 time features, CSV export |
| ML & Fusion | `/predictions/vibration`, `/predictions/anomaly`, `/fusion/evaluate`, `/rul/{asset_id}` | POST, GET | Condition inference, anomaly, fusion, RUL |
| Vision & Thermal | `/vision/inspect`, `/vision/inspections`, `/thermal/analyze` | POST, GET | Image quality + corrosion screening, thermal rules |
| Registry | `/models`, `/models/{id}/activate`, `/models/rollback/{modality}`, `/training/start`, `/training/jobs` | GET, POST | Versioned model registry & background training |
| Operations | `/alerts`, `/alerts/{id}/acknowledge\|resolve`, `/maintenance`, `/reports/generate`, `/assistant/query` | GET, POST, PATCH | Alerts, work orders, CSV/PDF reports, AI assistant |
| Streaming | `/ws/assets/{asset_id}` | WS | Real-time telemetry frames + 15s heartbeats |
