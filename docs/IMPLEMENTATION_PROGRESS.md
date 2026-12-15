# Studio release status

The public product story, Studio routing, motor, session controls and browser validation are implemented. See FINAL_IMPLEMENTATION_REPORT.md for coverage. Remaining validation includes the physical sensor chain, extended GPU profiling, complete keyboard and touch testing and a calibrated asset-specific model. Existing reports and dataset workflows remain available in Studio.

---

## Earlier release notes

# VERTEX 2.0 — Implementation Progress

**Current Branch:** `feature/vertex-2.0`  
**Baseline Commit:** `314b7a4`  
**Last Updated:** 2026-12-15

## Milestone Status

| Milestone | Status | Notes |
|---|---|---|
| 1. Audit and baseline | **Completed** | Repo audited, bugs reproduced, Git baseline committed (`314b7a4`), audit docs created |
| 2. Critical repairs & structure | **Completed** | Legacy code/models/plots preserved in `legacy/`, CSVs quarantined in `datasets/synthetic/` with manifests |
| 3. Backend foundation & startup repair | **Completed** | Fixed relative SQLite URL resolution (`config.py`), expanded `/ready` component health, added `/ws` router & `/assets/demo` endpoint |
| 4. Acquisition and signal processing | **Completed** | Sensor adapters (`Simulation`, `CsvReplay`, `Serial/ADXL345`, `MQTT`, `Camera`), 14-scenario simulator, NumPy/SciPy DSP + FFT |
| 5. Machine learning | **Completed** | Fixed `train_models.py` reactivation bug (`models_loaded=2`), group-split RF classifier + IsolationForest anomaly, thermal, experimental CV, conservative RUL, multimodal fusion |
| 6. Frontend complete UI/UX redesign | **Completed** | Pure-black (`#000000`) website experience, horizontal grouped navigation, `Ctrl+K` Command Palette, procedural hero visual, empty-DB onboarding, offline recovery, React.lazy workspaces |
| 7. Intelligence | **Completed** | Alert deduplication/isolation, maintenance work orders, CSV/PDF reports, VERTEX Intelligence (Ollama `qwen3:4b` + deterministic fallback) |
| 8. Validation | **Completed** | **18/18** Pytest, `tsc -b && vite build`, **5/5** Vitest, **22/22** Playwright online checks (`0` console/page/HTTP failures, `0` overflow across 6 widths), offline recovery + restart persistence verified |
| 9. Deployment & documentation | **Completed** | Verified `setup.ps1`, `start.ps1`, `status.ps1`, `stop.ps1`, `test.ps1`, `START_VERTEX.bat`, Dockerfiles, and complete repair/UI/browser/startup reports |
