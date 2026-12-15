# VERTEX 2.0 — UI/UX Redesign Report

## 1. Design Transformation Summary
Replaced the permanent navy-blue administrative sidebar dashboard with a modern **pure-black (`#000000`) industrial technology website & diagnostic platform** built cleanly for offline reliability, hardware precision, and zero-fluff clarity.

### Design Tokens (`frontend/tailwind.config.js` & `frontend/src/index.css`)
- **Surfaces:** `#000000` (Canvas), `#080808` (Elevated Backdrop), `#111111` (Cards / Panels), `#161616` (Interactive / Selected), `#242424` (Hairline Borders)
- **Typography (Offline-bundled via `@fontsource`):** `Space Grotesk` (Display headings), `Inter` (UI & body), `JetBrains Mono` (Sensor readouts, RPM, Hz, timestamps)
- **Semantic Palette:** `#00E5B0` (Primary Accent), `#22C55E` (Normal / Healthy), `#FFB547` (Warning / Simulation Provenance), `#FF4545` (Critical / Offline)
- **Motion & Accessibility:** Purposeful `framer-motion` route transitions enclosed in `<MotionConfig reducedMotion="user">`, Canvas `HeroSignalField` honoring `(prefers-reduced-motion: reduce)`, visible focus outlines, and keyboard-accessible controls (`Ctrl+K`, `Escape`).

---

## 2. Navigation, Brand Identity & New Website Architecture
- **Brand Mark (`VertexLogo.tsx`):** Custom geometric dual-V SVG mark + inline SVG favicon (fixed prior `/favicon.ico` `404`).
- **Grouped Horizontal Top Bar (`TopNav.tsx`):** Replaced 14-item sidebar with **Overview** plus four dropdown groups (**Monitor**, **Inspect**, **Intelligence**, **Resources**), asset selector, strict `Live` / `Simulation` / `Replay` mode selector, backend status badge, `Ctrl+K` Command Palette button, live notifications popover, Settings icon, and responsive mobile drawer (`390px` verified `0` overflow).
- **Command Palette (`CommandPalette.tsx`):** Global `Ctrl+K` fuzzy search across registered assets, operational pages, and quick actions (`Open Simulation Lab`, `Switch to Live Hardware Mode`) with arrow-key and `Escape` support.
- **Redesigned Product Homepage (`HomePage.tsx`):**
  - Hero section with concise positioning (*"See beyond the surface. Understand your machines before they fail."*), direct actions (`Start Monitoring`, `Explore Simulation`), and procedural canvas schematic explicitly tagged `DECORATIVE — NOT LIVE TELEMETRY`.
  - Real-time System Status Strip bound to `/api/v1/ready` (`Backend API`, `Acquisition Mode`, `Connected Sensors`, `Active ML Models`, `Database`).
  - 6 Interactive Capability Bento Cards with vector micro-visuals.
  - Empty-Database Onboarding workflow when zero assets exist (Register machine / Explore simulation / Import CSV / Connect hardware / Optional `[SIMULATED DEMO]` creation).
  - Live Asset Intelligence grid & Recent Alerts/Sessions feed.

---

## 3. Technical Workspaces & Provenance Bug Fix
- **Route Code Splitting (`App.tsx`):** Lazy-loaded workspaces (`React.lazy` + `Suspense`) reducing initial bundle weight while keeping charts smooth on laptops (`Core i5 / 16 GB RAM / RTX 3050 4 GB`).
- **Mode Provenance Isolation Fix (`LiveMonitoringPage.tsx`):** During E2E browser testing, switching from `Simulation` to `Live` mode while a background simulation thread remained active previously continued displaying simulation frames until the socket frame changed. Fixed by enforcing `telemetry.dataSource === operatingMode` before rendering waveforms, readouts, or timestamps—so `Live` mode immediately displays `Sensor Disconnected / No Telemetry Stream` when no hardware adapter is streaming.
- **Resilient Offline Recovery (`AppLayout.tsx`, `OfflineRecoveryPanel`):** When the backend stops, navigation remains usable, the page does not go blank, no fake readings appear, the `OfflineRecoveryPanel` exposes `http://127.0.0.1:8000` troubleshooting steps + `Retry Connection`, and all React Query caches invalidate automatically once `/ready` recovers.

---

## 4. Before / After Evidence (`docs/screenshots/`)
- Desktop Homepage: [01_homepage.png](file:///c:/collegeproject/Conditioning-System-main/docs/screenshots/01_homepage.png)
- Monitoring Workspace: [02_monitoring_workspace.png](file:///c:/collegeproject/Conditioning-System-main/docs/screenshots/02_monitoring_workspace.png)
- Simulation Lab: [03_simulation_lab.png](file:///c:/collegeproject/Conditioning-System-main/docs/screenshots/03_simulation_lab.png)
- Vision Inspection: [04_vision_inspection.png](file:///c:/collegeproject/Conditioning-System-main/docs/screenshots/04_vision_inspection.png)
- VERTEX Intelligence: [05_vertex_intelligence.png](file:///c:/collegeproject/Conditioning-System-main/docs/screenshots/05_vertex_intelligence.png)
- Asset Details: [06_asset_details.png](file:///c:/collegeproject/Conditioning-System-main/docs/screenshots/06_asset_details.png)
- Mobile Homepage (`390px`): [07_mobile_homepage.png](file:///c:/collegeproject/Conditioning-System-main/docs/screenshots/07_mobile_homepage.png)
- Offline Recovery State: [08_offline_recovery.png](file:///c:/collegeproject/Conditioning-System-main/docs/screenshots/08_offline_recovery.png)
- Signal Analytics: [09_signal_analytics.png](file:///c:/collegeproject/Conditioning-System-main/docs/screenshots/09_signal_analytics.png)
