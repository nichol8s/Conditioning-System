# VERTEX 2.0 — Automated Test Report

## 1. Test Execution Summary (Post-Final-Edit)

| Suite | Command | Scope | Result |
|---|---|---|---|
| Backend Unit, ML & Integration | `backend/.venv/Scripts/python.exe -m pytest backend/tests -v` | DSP math, simulation, adapters, ML OOD/parity, fusion, alerts, REST + WebSockets, CSV/PDF reports, assistant fallback | **18 passed, 0 failed, 0 skipped** |
| Frontend TypeScript + Build | `npm run build` (`tsc -b && vite build`) | Strict TypeScript type checking & Vite production bundle | **Passed (0 errors)** |
| Frontend Component Tests | `npm test` (`vitest run`) | Command Centre, mode switching, disconnected state, RUL unavailable state, Simulation Lab | **5 passed, 0 failed, 0 skipped** |
| Browser E2E Inspection | `backend/.venv/Scripts/python.exe tests/e2e/browser_inspect.py` | 14 pages + Tablet (`768x1024`) + Mobile (`390x844`) against live backend & frontend | **16/16 passed, 0 console errors, 0 page errors, 0 failed HTTP requests, 0 overflow** |

## 2. Hardware-Dependent & Unverified Scopes
- Physical Serial/ADXL345, MQTT broker, and USB camera reads are verified for safe error/disconnection handling (`test_serial_unavailable_never_fabricates_readings`, frame parser unit test `test_adxl345_and_json_serial_frame_parsing`); live physical device I/O requires attached hardware.
- Email SMTP delivery uses the mock notification provider (`VERTEX_SMTP_USE_MOCK=true`) during automated tests.
