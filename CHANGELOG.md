## VERTEX Studio release

Added the product website and Studio routes, shared interactive motor, simulation session recovery, cooling failure and browser coverage. Protected existing model artifacts during tests. See docs/FINAL_IMPLEMENTATION_REPORT.md.

---

## Earlier release notes

# Changelog

All notable changes to **VERTEX 2.0** are documented in this file.

## [2.0.0] - 2026-12-15

### Fixed
- **Backend Startup Crash (`backend/app/core/config.py`):** Resolved relative `sqlite:///./...` database URLs against the repository root (`ROOT_DIR`) and auto-created parent directories, eliminating `sqlite3.OperationalError: unable to open database file` when launching `uvicorn` from `backend/`.
- **Model Registry Reactivation (`training/train_models.py`):** Fixed re-training runs leaving `v2.0.0` `ModelVersion` rows inactive (`models_loaded = 0`).
- **Telemetry Mode Isolation (`frontend/src/pages/LiveMonitoringPage.tsx`):** Prevented simulation frames on shared asset WebSockets from rendering when `Live` mode is selected (`telemetry.dataSource === operatingMode`).
- **Initial Offline Banner Timing (`frontend/src/hooks/useBackendStatus.ts`, `AppLayout.tsx`):** Delayed `OfflineRecoveryPanel` until initial `/ready` probe actually fails (`hasError`), preventing false offline flashes while loading.
- **Process Management (`scripts/*.ps1`):** Added HTTP `/health` polling before reporting readiness, direct `node.exe` Vite launch, recursive process-tree shutdown, and added `scripts/status.ps1` + `START_VERTEX.bat`.

### Redesigned (Frontend Pure-Black Website Transformation)
- **Visual System (`tailwind.config.js`, `index.css`, `DesignSystem.tsx`):** Pure-black `#000000` / `#080808` / `#111111` / `#242424` surfaces with `#00E5B0` accent and offline `@fontsource` Inter, Space Grotesk, and JetBrains Mono fonts.
- **Website Navigation & Discovery (`TopNav.tsx`, `CommandPalette.tsx`, `VertexLogo.tsx`):** Replaced permanent sidebar with grouped horizontal dropdown navigation, custom geometric SVG mark, `Ctrl+K` Command Palette, mobile navigation drawer, and empty-DB onboarding (`POST /api/v1/assets/demo`).
- **Product Homepage & Workspaces:** Redesigned `HomePage.tsx` (procedural `HeroSignalField` canvas, system status strip, capability bento cards, fleet onboarding) and all 14+ operational pages with Vite `/api` + `/ws` proxy support.

### Verified
- `.\scripts\test.ps1`: **18/18** Pytest tests, `tsc -b && vite build`, **5/5** Vitest tests passed.
- Playwright Chrome E2E (`tests/e2e/browser_inspect.py`): **22/22** online checks (`0` console errors, `0` page errors, `0` overflow across `1920px`, `1440px`, `1280px`, `1024px`, `768px`, `390px`), offline recovery phase, and backend restart persistence phase passed.
