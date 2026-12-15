# Browser evidence for the Studio release

Playwright drove local Chrome against the running FastAPI and Vite services. Antigravity was unavailable. The test database was isolated and its model registry entries were copied only after checking artifact hashes. Run node browser.mjs from frontend with a disposable server database containing only the demonstration asset or no assets. The script writes simulated records. Use --preview to skip acquisition.

Chrome loaded Space Grotesk, Inter and JetBrains Mono. Public document widths matched 1920, 1440, 1280, 1024, 768 and 390 pixels. All 15 Studio paths checked at 390 pixels fit after the assistant selector fix. The browser tested navigation, launch, return, fullscreen, orbit, zoom, pan, reset, camera presets, a housing click, bearing selection, focus, explosion and reassembly. It switched through wireframe, transparent, cutaway and thermal modes and low quality. Reduced motion and component selection without WebGL were exercised.

A healthy session was paused, resumed, changed to 2100 RPM and bearing fault, reloaded, inspected with a Hamming window on Y, disconnected, reconnected and stopped. A run received 43 telemetry frames by the fault checkpoint. The deterministic assistant response for simulation record 112 matched the stored dominant frequency of 234.375 Hz rounded to 234.4 Hz, kurtosis of 1.72 and Severe prediction with confidence 0.9889. Local generative output was not verified.

Screenshots are under screenshots/ with unnumbered filenames. Existing numbered images belong to prior versions. Changes after the browser run included clearing disconnected buffers, session-end notifications and resetting the stopped shaft angle. Automated checks were repeated. Browser coverage does not establish pixel correctness of every mode, sustained stability or physical device support.

---

## Earlier release notes

# VERTEX 2.0 — Browser Inspection & E2E Test Report

## 1. Inspection Environment & Method
- **Application URLs:** `http://127.0.0.1:5173` (Vite React Dev Server proxying `/api/v1` and `/ws` to `http://127.0.0.1:8000`), Swagger docs verified at `http://127.0.0.1:8000/docs`.
- **Execution Tool:** Headless Google Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe`) driven via Playwright (`tests/e2e/browser_inspect.py`), executing three distinct phases (`--phase online --expect-empty-db`, `--phase offline`, and `--phase persist`). Note: Antigravity's built-in `chrome_devtools` subagent remained unavailable (`Could not find DevToolsActivePort`), so automated real-browser interaction ran directly against the live servers via Chrome/Playwright.
- **Viewports Verified:** `1920x1080`, `1440x900`, `1280x800`, `1024x768`, `768x1024`, `390x844`.

---

## 2. Issues Discovered & Resolved During Browser QA

| # | Observed Failure | Root Cause | Resolution | Verification |
|---|---|---|---|---|
| 1 | `OfflineRecoveryPanel` flashed disabled `Checking...` state on initial render (`Vitest`) | `AppLayout.tsx` checked `!backend.isOnline` while initial `/ready` probe was still in flight | Exposed `hasError: query.isError` in `useBackendStatus.ts` and rendered recovery UI only on actual error | **Fixed (`5/5` Vitest passed)** |
| 2 | jsdom threw `HTMLCanvasElement.prototype.getContext` error on `HeroSignalField` mount | Unhandled jsdom not-implemented throw in `HeroSignalField.tsx:14` | Wrapped `canvas.getContext("2d")` in `try/catch` and stubbed `getContext`/`matchMedia` in `tests/setup.ts` | **Fixed (0 stderr warnings)** |
| 3 | Switching to `Live` mode on `/monitoring` continued showing active `Simulation` waveforms | `LiveMonitoringPage.tsx` read `telemetry.snapshot` without checking `telemetry.dataSource === operatingMode` | Added strict mode/provenance matching (`sourceMatchesMode`) clearing waveform, timestamp, and metrics in mismatched mode | **Fixed (`Sensor Disconnected` shown)** |
| 4 | Empty database flow needed optional one-click demonstration setup | Fresh empty DB showed `No Assets` without guided demo workflow | Implemented `POST /api/v1/assets/demo` and empty-DB onboarding section creating `[SIMULATED DEMO] CNC Spindle Unit 01` | **Verified live on `/` empty DB** |

---

## 3. Executed E2E Verification Results

### Phase 1: Online Interactive & Responsive Inspection (`--phase online --expect-empty-db`)
- **Checks Passed:** **22 / 22** (`Console Errors: 0`, `Page Errors: 0`, `HTTP >= 400 Failures: 0`, `Horizontal Overflow: false` across every page and width).
- **Verified Interactive Workflows:**
  - Swagger `/docs` loaded HTTP `200`.
  - Pure-black Homepage rendered (`body` background `rgb(0, 0, 0)`), `API Online`, empty-DB onboarding -> created `DEMO-SPINDLE-01`.
  - `Ctrl+K` Command Palette opened, filtered `"Simulation"`, closed on `Escape`.
  - Asset Management: created `CNC-UI-9024`, updated name via edit form, added Simulation (`SIM-UI-9024`) and Serial (`SER-UI-9024`) sensors, probed non-existent `COM99` -> returned explicit `disconnected` diagnostic, cycled detail tabs (`overview`, `monitoring`, `configuration`).
  - Simulation Lab: `Start`, preset `Bearing Fault` (201.2 Hz spectrum response, health `38.0 / 100` Critical), `Pause`, `Resume`, `Stop`, restarted for monitoring.
  - Live Monitoring: `Pause Display`, `Resume Display`, fullscreen chart toggle, mode switch `simulation` -> `live` immediately rendered `Sensor Disconnected / No Telemetry Stream`.
  - Signal Analytics: `120 Hz` DSP probe -> `119.1 Hz` peak, `PSD`/`FFT` toggle, `2X` harmonic `0.2972 g`, `5X > Nyquist` boundary.
  - Vision Inspection: uploaded `96x96` steel/oxide PNG -> Laplacian sharpness (`129.13`), brightness (`145.67/255`), experimental baseline (`Model: experimental`, `61.5%`), supervised defect CNN explicitly marked unavailable.
  - Thermal Analysis (`85°C` slider -> `overheating`), Predictive Maintenance (live `Remaining useful life estimation is unavailable for this asset.` + work order creation/completion), Dataset & Replay (`vertex_physical_vibration_v1`), Model Management (`vertex-vib-clf` + Held-Out Confusion Matrix), Alerts (triggered & listed), Reports (`Export PDF`), Documentation (`/docs`), VERTEX Intelligence (`Ollama: qwen3:4b Ready` grounded answer + Copy button), Settings (`Save Preferences` persisted).

### Phase 2: Backend Offline Recovery (`--phase offline`)
- Killed backend process while leaving Vite frontend open: verified `API Offline`, `Unable to reach the VERTEX 2.0 API server` recovery banner, navigation to `/docs` remained functional without crash, zero fabricated telemetry, `page_errors: []`, `overflow: false`.

### Phase 3: Restart Persistence (`--phase persist`)
- Restarted backend daemon and verified persisted `DEMO-SPINDLE-01`, `Browser Test Mill Updated`, and `Test Notification Check` remained intact across restarts (`console_errors: []`, `page_errors: []`).

---

## 4. Captured Screenshots (`docs/screenshots/`)
1. [01_homepage.png](file:///c:/collegeproject/Conditioning-System-main/docs/screenshots/01_homepage.png) — Redesigned Pure-Black Homepage (`1440x900`)
2. [02_monitoring_workspace.png](file:///c:/collegeproject/Conditioning-System-main/docs/screenshots/02_monitoring_workspace.png) — Live Monitoring Workspace with Triaxial & Thermal Charts
3. [03_simulation_lab.png](file:///c:/collegeproject/Conditioning-System-main/docs/screenshots/03_simulation_lab.png) — Simulation Lab (`Bearing Fault`, Live FFT & Real ML Inference)
4. [04_vision_inspection.png](file:///c:/collegeproject/Conditioning-System-main/docs/screenshots/04_vision_inspection.png) — Vision Inspection (Image Quality Gates & Experimental HSV Heuristic)
5. [05_vertex_intelligence.png](file:///c:/collegeproject/Conditioning-System-main/docs/screenshots/05_vertex_intelligence.png) — VERTEX Intelligence Conversational Workspace
6. [06_asset_details.png](file:///c:/collegeproject/Conditioning-System-main/docs/screenshots/06_asset_details.png) — Asset Management, Contextual Tabs & Serial Probe Diagnostic
7. [07_mobile_homepage.png](file:///c:/collegeproject/Conditioning-System-main/docs/screenshots/07_mobile_homepage.png) — Responsive Mobile Homepage (`390x844`) with Navigation Drawer
8. [08_offline_recovery.png](file:///c:/collegeproject/Conditioning-System-main/docs/screenshots/08_offline_recovery.png) — Graceful Backend Offline Recovery Banner
9. [09_signal_analytics.png](file:///c:/collegeproject/Conditioning-System-main/docs/screenshots/09_signal_analytics.png) — Signal Analytics (`120 Hz` DSP Probe & Nyquist Harmonic Bounds)
