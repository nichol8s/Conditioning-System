# VERTEX Studio delivery

Start with `.\START_VERTEX.bat` on Windows. Visit http://127.0.0.1:5173/ and launch Studio. Run `.\scripts\test.ps1` for the automated checks.

The public experience, Studio shell, motor inspection and simulation session controls share a new visual system. Existing monitoring, maintenance, vision, datasets, models, reports and assistant pages remain accessible. Enhancements include paused chart brushing, analysis of streamed axes with selectable windows, image drop and zoom, template assignment, a cooling scenario and stricter session handling.

The final automated run passed 19 backend and six frontend tests. The TypeScript and Vite build succeeded. Vite warned about the lazy 3D chunk. Vitest reported multiple Three.js instances in its test environment. Python reported dependency deprecations. See BROWSER_TEST_REPORT.md and PERFORMANCE_REPORT.md for observed browser results.

Scope remains partial. Some established workspaces retain their original internal layouts. No cross-recording comparison editor, persistent server-side template assignment, calibrated spatial thermal map or supervised visual defect model was added. The full set of interactions, real hardware, local generative responses and prolonged GPU use have not all been validated.

## Changed files

- `CHANGELOG.md`
- `README.md`
- `backend/app/api/v1/monitoring.py`
- `backend/app/schemas/telemetry.py`
- `backend/app/simulation/engine.py`
- `backend/app/workers/acquisition_manager.py`
- `backend/tests/conftest.py`
- `backend/tests/test_api_integration.py`
- `backend/tests/test_cooling.py`
- `docs/3D_ASSET_LICENSES.md`
- `docs/3D_SIMULATION_ARCHITECTURE.md`
- `docs/BACKEND_REPAIR_REPORT.md`
- `docs/BROWSER_TEST_REPORT.md`
- `docs/DESIGN_SYSTEM.md`
- `docs/FINAL_IMPLEMENTATION_REPORT.md`
- `docs/IMPLEMENTATION_PROGRESS.md`
- `docs/PERFORMANCE_REPORT.md`
- `docs/SIMULATION_LIMITATIONS.md`
- `docs/WEBSITE_ARCHITECTURE.md`
- `docs/screenshots/alerts.png`
- `docs/screenshots/assistant.png`
- `docs/screenshots/cutaway.png`
- `docs/screenshots/exploded.png`
- `docs/screenshots/fallback.png`
- `docs/screenshots/homepage.png`
- `docs/screenshots/inspection.png`
- `docs/screenshots/mobile-lab.png`
- `docs/screenshots/mobile.png`
- `docs/screenshots/monitoring.png`
- `docs/screenshots/signals.png`
- `docs/screenshots/simulation.png`
- `docs/screenshots/studio.png`
- `docs/screenshots/technology.png`
- `docs/screenshots/thermal.png`
- `docs/screenshots/vision.png`
- `frontend/browser.mjs`
- `frontend/index.html`
- `frontend/package-lock.json`
- `frontend/package.json`
- `frontend/public/vertex.svg`
- `frontend/src/App.tsx`
- `frontend/src/Motor.tsx`
- `frontend/src/components/CommandPalette.tsx`
- `frontend/src/components/DesignSystem.tsx`
- `frontend/src/components/TopNav.tsx`
- `frontend/src/components/VertexLogo.tsx`
- `frontend/src/hooks/useAssetTelemetry.ts`
- `frontend/src/layouts/AppLayout.tsx`
- `frontend/src/layouts/WebsiteLayout.tsx`
- `frontend/src/machine.ts`
- `frontend/src/pages/AssetsPage.tsx`
- `frontend/src/pages/AssistantPage.tsx`
- `frontend/src/pages/HomePage.tsx`
- `frontend/src/pages/LiveMonitoringPage.tsx`
- `frontend/src/pages/SignalAnalyticsPage.tsx`
- `frontend/src/pages/SimulationLabPage.tsx`
- `frontend/src/pages/Twin.tsx`
- `frontend/src/pages/VisionInspectionPage.tsx`
- `frontend/src/vertex.css`
- `frontend/tests/app.test.tsx`
- `scripts/start.ps1`
- `scripts/stop.ps1`

---

## Earlier release notes

# VERTEX 2.0 — Final Implementation Report

**Project:** VERTEX — Intelligent Industrial Condition Monitoring and Predictive Maintenance Platform  
**Git Branch:** `feature/vertex-2.0` (branched from baseline commit `314b7a4` on `main`)  
**Date:** 2026-12-15

---

## 1. Executive Summary
VERTEX 2.0 replaces a collection of broken, overlapping Streamlit prototypes (`app.py`, `Minor1.py`, `vertex_app.py`, `vertex_interactive_app.py`, `vertex_enhanced_final.py`, `VibraSense_Pro_40K_App.py`) with a modular, testable, scientifically transparent **FastAPI + React/TypeScript** industrial monitoring platform. Every legacy file, dataset, plot, and model artifact was preserved under `legacy/` and `datasets/synthetic/` with full provenance manifests.

## 2. Root-Cause Bug Fixes Verified
- **BUG-001 (Hardcoded prediction overrides):** Eliminated all hardcoded input substitution; inference consumes real DSP-extracted features (`backend/app/ml/vibration/engine.py`).
- **BUG-002 (Inverted 40K dataset RMS/Peak):** Quarantined `VibraSense_Pro_MEGA_Dataset_40K.csv`; trained new vibration and anomaly pipelines on physically consistent triaxial waveforms (`vertex_physical_vibration_v1`) with non-negative RMS and proper harmonic/impact physics (`test_vibration_model_separates_healthy_and_severe_not_stuck_on_moderate`).
- **BUG-003 (Random vision/thermal outputs):** Replaced `np.random` vision/thermal outputs with deterministic OpenCV image quality + HSV/edge corrosion screening (`experimental`) and asset-configured thermal threshold/rate-of-change/z-score analysis.
- **BUG-004/005/06 (Unpickling failure, schema mismatch, data leakage):** Replaced legacy `sklearn 1.3.0` pickles with SHA-256-verified `Pipeline` artifacts fit strictly on group-split (`machine_id`) training data and validated via Pydantic schemas.

## 3. Verified vs. Unverified / Blocked Scope
- **Verified:** FastAPI backend, SQLite + Alembic persistence, DSP/FFT/PSD/Velocity RMS, 14-scenario deterministic simulator, CSV upload & replay, group-split vibration classifier (`1.0` test macro F1 on simulated machines) & IsolationForest anomaly detector (`100%` severe detection, `9.68%` healthy false alarm rate), multimodal fusion + critical overrides, alert deduplication & simulation isolation, CSV/PDF reports, VERTEX Intelligence (Ollama `qwen3:4b` + deterministic fallback), all 14 React pages, 18/18 Pytest, 5/5 Vitest, and 16/16 Playwright browser checks.
- **Experimental:** Vision HSV/texture corrosion heuristic (`cv-hsv-texture-baseline-v1`), linear Ridge RUL trend estimation (only enabled when $\ge 8$ degrading assessments exist).
- **Unavailable / Blocked:** Supervised industrial defect CNN for cracks/tool wear (no labeled image dataset in repo).
- **Implemented but Unverified (Hardware / Container / Live Email):** Physical Serial/ADXL345/MQTT/USB camera hardware I/O (no hardware attached; disconnection handling verified), real Gmail SMTP (verified via mock provider), Docker Compose container build (files created, native Windows runtime verified).

## 4. Acceptance Checklist
- [x] Backend starts and passes `/health` and `/ready`
- [x] Frontend builds cleanly (`tsc -b && vite build`) and renders all 14 pages
- [x] Database initializes via SQLAlchemy/Alembic and persists across restarts
- [x] Live mode reports `disconnected` / `unavailable` without fabricating readings
- [x] Simulation mode is explicitly labeled and isolated from real alerts/records
- [x] Signal processing passes analytical sine-wave RMS, FFT peak, Nyquist, and velocity RMS tests
- [x] Model checksum tamper gracefully rejects inference without fabricating predictions
- [x] Automated tests (18 Pytest + 5 Vitest) and Playwright browser inspection (16/16 checks, 0 console/page/HTTP errors, 0 overflow) pass after final edits
