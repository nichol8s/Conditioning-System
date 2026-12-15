# VERTEX 2.0 — Startup & Operations Guide (Windows 11)

## 1. Prerequisites
- **Windows 11** (tested on Intel Core i5 / 16 GB RAM / RTX 3050 4 GB VRAM)
- **Python 3.12+** (`python --version`)
- **Node.js 18+ / npm** (`node -v`, `npm -v`)
- **Optional:** Local Ollama (`http://127.0.0.1:11434`) with `qwen3:4b` (core monitoring works completely without Ollama via deterministic fallback)

---

## 2. Exact Startup Commands

Run all commands from the project root (`c:\collegeproject\Conditioning-System-main`). Paths with spaces are supported.

### One-Time Setup (Idempotent)
```powershell
.\scripts\setup.ps1
```
Verifies Python & Node.js, creates `.env` from `.env.example`, installs Python dependencies into `backend\.venv`, runs Alembic migrations (`alembic upgrade head`), bootstraps baseline vibration/anomaly models (`training\train_models.py`), installs frontend packages, and verifies `npm run build`.

### Launch VERTEX 2.0 (One-Command Startup)
```powershell
.\scripts\start.ps1
```
*(Or double-click [START_VERTEX.bat](file:///c:/collegeproject/Conditioning-System-main/START_VERTEX.bat) in File Explorer; use `.\scripts\start.ps1 -NoBrowser` to skip opening the browser automatically.)*

**What `start.ps1` guarantees before reporting readiness:**
1. Starts FastAPI via `backend\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000` with `-WorkingDirectory backend`.
2. Polls `http://127.0.0.1:8000/api/v1/health` (failing with `logs\backend.err.log` diagnostics if the process exits or times out).
3. Starts Vite (`node.exe node_modules\vite\bin\vite.js --host 127.0.0.1 --port 5173 --strictPort`).
4. Polls `http://127.0.0.1:5173` for HTTP `200`.
5. Records managed PIDs in `logs\pids.json` and opens `http://127.0.0.1:5173`.

### Check Live Service Health
```powershell
.\scripts\status.ps1
```
Reports managed PID status, TCP listeners on ports `8000` and `5173`, `/api/v1/health`, `/api/v1/ready`, and frontend reachability.

### Stop Only VERTEX Processes
```powershell
.\scripts\stop.ps1
```
Recursively stops only the process trees recorded in `logs\pids.json` without affecting unrelated Python or Node.js processes.

### Run Automated Tests
```powershell
.\scripts\test.ps1
```
Executes `pytest backend\tests -v` followed by frontend `npm run build` and `vitest run`.

---

## 3. Service Endpoints
- **Web Interface:** `http://127.0.0.1:5173`
- **Swagger / OpenAPI Docs:** `http://127.0.0.1:8000/docs`
- **Health Check:** `http://127.0.0.1:8000/api/v1/health`
- **Component Readiness:** `http://127.0.0.1:8000/api/v1/ready`
- **Startup Logs:** `logs\backend.out.log`, `logs\backend.err.log`, `logs\frontend.out.log`, `logs\frontend.err.log`
