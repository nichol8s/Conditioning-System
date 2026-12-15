# Studio service checks

Stale PID records were present when the workspace opened. No persistent FastAPI import or CORS failure was reproduced. The Windows launcher now requires both /health and /ready with database readiness. stop.ps1 verifies executable, command line and creation time before stopping a recorded process tree.

Simulation endpoints reject overlapping starts and wrong-source or mismatched session operations. The active endpoint returns simulation configuration. Playback pacing uses sample count and sample rate. Disconnects clear analysis buffers and completed acquisition loops emit a session-ended event. The test fixture isolates training outputs from the operator model directory. The two pre-existing modified joblib files were retained.

---

## Earlier release notes

# VERTEX 2.0 — Backend Repair Report

## 1. Executive Summary
When opening `http://127.0.0.1:5173`, the frontend previously displayed **API Offline**, **Failed to fetch**, **No Assets**, and an empty main panel, while `http://127.0.0.1:8000/docs` returned `ERR_CONNECTION_REFUSED`. Inspection of `logs/backend.err.log` and service configuration identified a working-directory SQLite path resolution crash on startup, compounded by missing startup readiness checks, model re-training reactivation edge cases, and a direct cross-origin API configuration without Vite WebSocket proxying.

---

## 2. Root-Cause Diagnosis

### 2.1 Primary Crash: Relative SQLite Path Resolved Against `backend/` Working Directory
- **Evidence (`logs/backend.err.log`, L1–L158):** Running `uvicorn app.main:app` with `-WorkingDirectory "$Root\backend"` while `.env` contained `VERTEX_DATABASE_URL=sqlite:///./backend/vertex.db` caused SQLAlchemy to attempt opening `backend/backend/vertex.db` (a non-existent directory), raising:
  ```text
  sqlalchemy.exc.OperationalError: (sqlite3.OperationalError) unable to open database file
  ```
- **Fix ([config.py](file:///c:/collegeproject/Conditioning-System-main/backend/app/core/config.py)):** Added `@field_validator("database_url")` `resolve_relative_sqlite_url` on `Settings`, which anchors any relative `sqlite:///./...` path against `ROOT_DIR` and creates parent directories automatically.

### 2.2 Secondary Bug: Model Registry Left Active Flag Cleared on Re-Training Runs
- **Evidence ([train_models.py](file:///c:/collegeproject/Conditioning-System-main/training/train_models.py)):** Re-running `training/train_models.py` set `is_active = False` across existing modality rows before inserting `v2.0.0`, skipping activation when `v2.0.0` already existed and leaving `models_loaded = 0`.
- **Fix ([train_models.py](file:///c:/collegeproject/Conditioning-System-main/training/train_models.py)):** Updated `run_bootstrap_training()` to update metrics, checksums, and reactivate existing `v2.0.0` rows cleanly.

### 2.3 Startup Script Silent Failure & Process Tree Tracking
- **Evidence ([start.ps1](file:///c:/collegeproject/Conditioning-System-main/scripts/start.ps1), [stop.ps1](file:///c:/collegeproject/Conditioning-System-main/scripts/stop.ps1)):** The original `start.ps1` printed `"VERTEX 2.0 started"` immediately without polling `/api/v1/health` or checking `$backendProc.HasExited`, and launched `npm.cmd` (whose wrapper PID did not match the child `node.exe` Vite listener PID `8096`).
- **Fix:** Rewrote `scripts/start.ps1`, `scripts/stop.ps1`, `scripts/status.ps1`, `scripts/setup.ps1`, `scripts/test.ps1`, and added `START_VERTEX.bat`.

### 2.4 Frontend-Backend Communication & Vite Proxy
- **Evidence ([client.ts](file:///c:/collegeproject/Conditioning-System-main/frontend/src/api/client.ts), [vite.config.ts](file:///c:/collegeproject/Conditioning-System-main/frontend/vite.config.ts)):** Requests previously pointed directly to cross-origin `http://127.0.0.1:8000` without `/ws` Vite proxying or bounded retries/timeouts.
- **Fix:** Configured `vite.config.ts` to proxy both `/api` and `/ws` to `http://127.0.0.1:8000`; updated `client.ts` to use same-origin `/api/v1` and `/ws/assets/{assetId}` during development, plus `AbortController` timeouts, bounded GET retries, structured `ApiError` classification, and automatic query invalidation in `useBackendStatus.ts` on backend recovery.

### 2.5 Component Readiness Granularity, Root WebSocket Alias, and Demo Onboarding
- **Modified Files:**
  - [system.py](file:///c:/collegeproject/Conditioning-System-main/backend/app/api/v1/system.py): Expanded `/api/v1/ready` `details` with explicit component availability (`backend_available`, `database_available`, `simulation_available`, `assistant_available`, `assistant_fallback_available`, `connected_sensors`, `total_sensors`, and per-modality statuses including `vision_supervised_cnn: unavailable` and `rul: conditional_min_8_degrading_points`).
  - [main.py](file:///c:/collegeproject/Conditioning-System-main/backend/app/main.py): Exposed `ws.router` at both `/ws/...` and `/api/v1/ws/...`.
  - [assets.py](file:///c:/collegeproject/Conditioning-System-main/backend/app/api/v1/assets.py): Added `POST /api/v1/assets/demo` to create an explicitly labeled `[SIMULATED DEMO] CNC Spindle Unit 01` (`DEMO-SPINDLE-01`) + simulated sensor (`DEMO-SIM-ACCEL-01`) without generating fake telemetry history.

---

## 3. Live Verification Results
- `Get-NetTCPConnection -LocalPort 8000,5173`: Port `8000` (`LISTEN`) and port `5173` (`LISTEN`).
- `Invoke-WebRequest http://127.0.0.1:8000/docs`: HTTP `200`.
- `Invoke-RestMethod http://127.0.0.1:8000/api/v1/health`: `{"status": "ok", "app_name": "VERTEX 2.0", "version": "2.0.0"}`.
- `Invoke-RestMethod http://127.0.0.1:5173/api/v1/ready` (via Vite proxy): `ready: true`, `database: true`, `models_loaded: 2`, `ollama_available: true`.
- `.\scripts\test.ps1`: **18/18** Pytest tests passed; `tsc -b && vite build` passed; **5/5** Vitest tests passed.
