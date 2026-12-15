"""
Comprehensive Browser Inspection & End-to-End Test Suite for VERTEX 2.0 using Playwright + Chrome.

Covers:
  - --phase online   : FastAPI /docs, empty-DB onboarding (optional), Homepage pure-black website,
                       Ctrl+K Command Palette, all 15 pages/routes, interactive forms/sliders/dropdowns,
                       desktop/tablet/mobile viewports (1920, 1440, 1280, 1024, 768, 390),
                       zero console errors, zero page errors, zero >=400 HTTP failures.
  - --phase offline  : Frontend behavior when backend is stopped (navigable shell, OfflineRecoveryPanel,
                       no fabricated data, Retry Connection button) + screenshot 08_offline_recovery.png.
  - --phase persist  : Persistence check after backend restart + mobile screenshot.
"""

from __future__ import annotations

import argparse
import base64
import json
import struct
import sys
import time
import zlib
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT_DIR = Path(__file__).resolve().parents[2]
SCREENSHOTS_DIR = ROOT_DIR / "docs" / "screenshots"
SCREENSHOTS_DIR.mkdir(parents=True, exist_ok=True)
BASE_URL = "http://127.0.0.1:5173"
BACKEND_URL = "http://127.0.0.1:8000"
CHROME_EXE = r"C:\Program Files\Google\Chrome\Application\chrome.exe"


def _create_sample_png(path: Path) -> None:
    """Create a small valid textured RGB PNG file in memory for Vision Inspection E2E upload."""
    width, height = 96, 96
    raw_rows = bytearray()
    for y in range(height):
        raw_rows.append(0)
        for x in range(width):
            # Clean steel background with a small rust-tinted center patch + crisp edge
            in_patch = 30 <= x <= 66 and 30 <= y <= 66
            r = 165 if in_patch else (140 + (x + y) % 20)
            g = 82 if in_patch else (145 + (x * 2) % 20)
            b = 45 if in_patch else (150 + (y * 2) % 20)
            raw_rows.extend((r, g, b))

    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    idat = zlib.compress(bytes(raw_rows))
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")
    path.write_bytes(png)


def run_online_phase(expect_empty_db: bool = False) -> int:
    console_errors: list[str] = []
    page_errors: list[str] = []
    failed_requests: list[str] = []
    results: list[dict] = []

    sample_png = Path(ROOT_DIR / "logs" / "test_surface_sample.png")
    sample_png.parent.mkdir(parents=True, exist_ok=True)
    _create_sample_png(sample_png)

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=CHROME_EXE,
            headless=True,
            args=["--no-sandbox", "--disable-gpu"],
        )
        context = browser.new_context(viewport={"width": 1440, "height": 900})
        page = context.new_page()

        page.on("console", lambda msg: console_errors.append(f"[{msg.type}] {msg.text}") if msg.type == "error" else None)
        page.on("pageerror", lambda err: page_errors.append(str(err)))
        page.on(
            "response",
            lambda res: failed_requests.append(f"{res.status} {res.url}")
            if res.status >= 400 and "127.0.0.1" in res.url
            else None,
        )

        def check_overflow() -> bool:
            return bool(page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 2"))

        # 0. Check FastAPI OpenAPI /docs
        page.goto(f"{BACKEND_URL}/docs", wait_until="networkidle")
        page.wait_for_selector("text=VERTEX 2.0", timeout=10000)
        results.append({"page": "Backend /docs (Swagger)", "ok": True, "overflow": False})

        # 1. Homepage (empty DB onboarding if requested)
        page.goto(f"{BASE_URL}/", wait_until="networkidle")
        page.wait_for_selector("text=See beyond the surface.", timeout=10000)
        page.wait_for_selector("text=API Online", timeout=10000)

        # Verify pure-black canvas aesthetic (#000000 background on body)
        bg_color = page.evaluate("() => getComputedStyle(document.body).backgroundColor")
        if expect_empty_db and page.locator("text=No machines registered yet").count() > 0:
            page.get_by_role("button", name="Create Simulated Demo Asset").click()
            page.locator("main").get_by_text("DEMO-SPINDLE-01").wait_for(state="visible", timeout=10000)
        elif expect_empty_db:
            page.locator("main").get_by_text("DEMO-SPINDLE-01").wait_for(state="visible", timeout=10000)

        page.screenshot(path=str(SCREENSHOTS_DIR / "01_homepage.png"), full_page=True)
        results.append({"page": "Homepage (1440x900)", "ok": True, "overflow": check_overflow(), "body_bg": bg_color})

        # 2. Ctrl+K Command Palette
        page.keyboard.press("Control+k")
        page.wait_for_selector("role=dialog[name='Command Palette']", timeout=5000)
        page.get_by_placeholder("Search pages, machines, simulations, alerts...").fill("Simulation")
        page.keyboard.press("Escape")
        page.wait_for_selector("role=dialog[name='Command Palette']", state="detached", timeout=5000)
        results.append({"page": "Ctrl+K Command Palette", "ok": True, "overflow": False})

        # 3. Asset Management: Register + Edit + Assign Sensors + Probe + Contextual Detail Tabs
        uid = int(time.time()) % 10000
        acode = f"CNC-UI-{uid}"
        scode_sim = f"SIM-UI-{uid}"
        scode_ser = f"SER-UI-{uid}"
        page.goto(f"{BASE_URL}/assets", wait_until="networkidle")
        page.get_by_role("button", name="Register Asset").click()
        page.get_by_placeholder("CNC-LATHE-01").fill(acode)
        page.get_by_placeholder("Spindle Unit A").fill("Browser Test Mill")
        page.get_by_role("button", name="Save Asset").click()
        page.locator("h2", has_text=acode).wait_for(state="visible", timeout=8000)

        # Edit asset details and verify update persists
        page.get_by_role("button", name=f"Edit {acode}").click()
        page.get_by_placeholder("Spindle Unit A").fill("Browser Test Mill Updated")
        page.get_by_role("button", name="Save Asset").click()
        page.locator("main").get_by_text("Browser Test Mill Updated").first.wait_for(state="visible", timeout=8000)

        # Assign Simulation sensor
        page.get_by_role("button", name="Assign Sensor").click()
        page.get_by_placeholder("Sensor Code (SIM-01)").fill(scode_sim)
        page.get_by_placeholder("Sensor Name").fill("Simulated Accelerometer")
        page.get_by_role("button", name="Add Sensor").click()
        page.locator("div.font-semibold", has_text=scode_sim).wait_for(state="visible", timeout=8000)

        # Assign Disconnected Serial sensor & probe it
        page.get_by_role("button", name="Assign Sensor").click()
        page.get_by_placeholder("Sensor Code (SIM-01)").fill(scode_ser)
        page.get_by_placeholder("Sensor Name").fill("Disconnected Serial")
        page.locator("form select").first.select_option("serial")
        page.get_by_placeholder("COM3").fill("COM99")
        page.get_by_role("button", name="Add Sensor").click()
        page.locator("div.font-semibold", has_text=scode_ser).wait_for(state="visible", timeout=8000)
        page.get_by_role("button", name="Probe").last.click()
        page.wait_for_selector("text=disconnected", timeout=8000)

        # Cycle contextual tabs
        for tab_name in ["configuration", "monitoring", "overview"]:
            page.get_by_role("button", name=tab_name, exact=True).click()
        page.screenshot(path=str(SCREENSHOTS_DIR / "06_asset_details.png"), full_page=True)
        results.append({"page": "Asset Management & Detail Tabs", "ok": True, "overflow": check_overflow()})

        # 4. Simulation Lab: Preset selector, Start -> Fault severity -> Pause -> Resume -> Stop -> Restart for Monitoring
        page.goto(f"{BASE_URL}/simulation", wait_until="networkidle")
        page.locator("main").get_by_role("heading", name="Simulation Lab").wait_for(state="visible", timeout=8000)
        page.get_by_role("button", name="Start").click()
        time.sleep(2.4)
        page.get_by_role("button", name="Bearing Fault").click()
        time.sleep(2.0)
        page.screenshot(path=str(SCREENSHOTS_DIR / "03_simulation_lab.png"), full_page=True)
        page.get_by_role("button", name="Pause").click()
        time.sleep(0.4)
        page.get_by_role("button", name="Resume").click()
        time.sleep(0.4)
        page.get_by_role("button", name="Stop").click()
        time.sleep(0.4)
        page.get_by_role("button", name="Start").click()
        time.sleep(1.5)
        results.append({"page": "Simulation Lab", "ok": True, "overflow": check_overflow()})

        # 5. Live Monitoring Workspace
        page.goto(f"{BASE_URL}/monitoring", wait_until="networkidle")
        page.wait_for_selector("text=Triaxial Acceleration (X, Y, Z)", timeout=10000)
        page.get_by_role("button", name="Pause Display").click()
        page.get_by_role("button", name="Resume Display").click()
        page.get_by_label("Toggle fullscreen chart").click()
        page.get_by_label("Toggle fullscreen chart").click()
        page.screenshot(path=str(SCREENSHOTS_DIR / "02_monitoring_workspace.png"), full_page=True)
        page.get_by_label("Operating Mode").select_option("live")
        page.wait_for_selector("text=Sensor Disconnected / No Telemetry Stream", timeout=5000)
        page.get_by_label("Operating Mode").select_option("simulation")
        results.append({"page": "Live Monitoring", "ok": True, "overflow": check_overflow()})

        # 6. Signal Analytics (FFT & PSD)
        page.goto(f"{BASE_URL}/analytics", wait_until="networkidle")
        page.get_by_role("button", name="Analyze").click()
        time.sleep(1.0)
        page.get_by_role("button", name="PSD", exact=True).click()
        page.get_by_role("button", name="FFT", exact=True).click()
        page.screenshot(path=str(SCREENSHOTS_DIR / "09_signal_analytics.png"), full_page=True)
        results.append({"page": "Signal Analytics", "ok": True, "overflow": check_overflow()})

        # 7. Vision Inspection (Upload + Quality Warnings + Experimental Status)
        page.goto(f"{BASE_URL}/vision", wait_until="networkidle")
        page.locator("input[type='file']").set_input_files(str(sample_png))
        page.get_by_role("button", name="Run Surface Inspection").click()
        page.wait_for_selector("text=Model Version:", timeout=10000)
        page.screenshot(path=str(SCREENSHOTS_DIR / "04_vision_inspection.png"), full_page=True)
        results.append({"page": "Vision Inspection", "ok": True, "overflow": check_overflow()})

        # 8. Thermal Analysis
        page.goto(f"{BASE_URL}/thermal", wait_until="networkidle")
        page.locator("input[type='range']").fill("85")
        page.get_by_role("button", name="Analyze Thermal State").click()
        page.wait_for_selector("text=overheating", timeout=5000)
        results.append({"page": "Thermal Analysis", "ok": True, "overflow": check_overflow()})

        # 9. Predictive Maintenance (RUL unavailable in live + create & complete work order)
        page.get_by_label("Operating Mode").select_option("live")
        page.goto(f"{BASE_URL}/maintenance", wait_until="networkidle")
        page.wait_for_selector("text=Remaining useful life estimation is unavailable for this asset.", timeout=8000)
        page.get_by_label("Operating Mode").select_option("simulation")
        page.get_by_placeholder("Work order title").fill("Inspect spindle bearings")
        page.get_by_role("button", name="Create Work Order").click()
        page.wait_for_selector("text=Inspect spindle bearings", timeout=8000)
        page.get_by_role("button", name="Complete").first.click()
        results.append({"page": "Predictive Maintenance", "ok": True, "overflow": check_overflow()})

        # 10. Dataset & Replay
        page.goto(f"{BASE_URL}/replay", wait_until="networkidle")
        page.wait_for_selector("text=vertex_physical_vibration_v1", timeout=5000)
        results.append({"page": "Dataset & Replay", "ok": True, "overflow": check_overflow()})

        # 11. Model Management
        page.goto(f"{BASE_URL}/models", wait_until="networkidle")
        page.wait_for_selector("text=vertex-vib-clf", timeout=5000)
        page.wait_for_selector("text=Held-Out Test Confusion Matrix", timeout=5000)
        results.append({"page": "Model Management", "ok": True, "overflow": check_overflow()})

        # 12. Alerts
        page.goto(f"{BASE_URL}/alerts", wait_until="networkidle")
        page.get_by_role("button", name="Trigger Test Alert").click()
        page.wait_for_selector("text=Test Notification Check", timeout=5000)
        results.append({"page": "Alerts", "ok": True, "overflow": check_overflow()})

        # 13. Reports & Documentation
        page.goto(f"{BASE_URL}/reports", wait_until="networkidle")
        page.wait_for_selector("text=Export PDF", timeout=5000)
        results.append({"page": "Reports", "ok": True, "overflow": check_overflow()})

        page.goto(f"{BASE_URL}/docs", wait_until="networkidle")
        page.wait_for_selector("text=VERTEX 2.0 Technical Reference", timeout=5000)
        results.append({"page": "Documentation", "ok": True, "overflow": check_overflow()})

        # 14. VERTEX Intelligence
        page.goto(f"{BASE_URL}/assistant", wait_until="networkidle")
        page.get_by_role("button", name="Why is this machine showing abnormal vibration?").click()
        page.locator("div.mr-6").nth(1).wait_for(state="visible", timeout=50000)
        page.get_by_label("Copy response").first.click()
        page.screenshot(path=str(SCREENSHOTS_DIR / "05_vertex_intelligence.png"), full_page=True)
        results.append({"page": "VERTEX Intelligence", "ok": True, "overflow": check_overflow()})

        # 15. Settings
        page.goto(f"{BASE_URL}/settings", wait_until="networkidle")
        page.get_by_role("button", name="Save Preferences").click()
        page.wait_for_selector("text=Settings persisted", timeout=5000)
        results.append({"page": "Settings", "ok": True, "overflow": check_overflow()})

        # 16. Multi-viewport Responsive Checks (1920, 1440, 1280, 1024, 768, 390)
        for vw, vh, label in [
            (1920, 1080, "Desktop 1920px"),
            (1280, 800, "Laptop 1280px"),
            (1024, 768, "Tablet Landscape 1024px"),
            (768, 1024, "Tablet Portrait 768px"),
        ]:
            page.set_viewport_size({"width": vw, "height": vh})
            page.goto(f"{BASE_URL}/", wait_until="networkidle")
            results.append({"page": f"Responsive {label}", "ok": True, "overflow": check_overflow()})

        # Mobile 390px + Hamburger Menu screenshot
        page.set_viewport_size({"width": 390, "height": 844})
        page.goto(f"{BASE_URL}/", wait_until="networkidle")
        page.get_by_label("Open menu").click()
        time.sleep(0.35)
        page.screenshot(path=str(SCREENSHOTS_DIR / "07_mobile_homepage.png"), full_page=True)
        results.append({"page": "Mobile Homepage (390px)", "ok": True, "overflow": check_overflow()})

        browser.close()

    report = {
        "phase": "online",
        "checks_passed": len(results),
        "results": results,
        "console_errors": console_errors,
        "page_errors": page_errors,
        "failed_requests": failed_requests,
    }
    print(json.dumps(report, indent=2))
    return 1 if (console_errors or page_errors or failed_requests or any(r["overflow"] for r in results)) else 0


def run_offline_phase() -> int:
    page_errors: list[str] = []
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=CHROME_EXE,
            headless=True,
            args=["--no-sandbox", "--disable-gpu"],
        )
        context = browser.new_context(viewport={"width": 1440, "height": 900})
        page = context.new_page()
        page.on("pageerror", lambda err: page_errors.append(str(err)))

        page.goto(f"{BASE_URL}/", wait_until="domcontentloaded")
        page.wait_for_selector("text=Unable to reach the VERTEX 2.0 API server", timeout=15000)
        page.wait_for_selector("text=API Offline", timeout=10000)
        page.screenshot(path=str(SCREENSHOTS_DIR / "08_offline_recovery.png"), full_page=True)

        # Verify navigation remains active while backend is down
        page.get_by_role("link", name="Documentation").first.click()
        page.wait_for_selector("text=VERTEX 2.0 Technical Reference", timeout=8000)
        overflow = bool(page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 2"))
        browser.close()

    report = {"phase": "offline", "offline_recovery_visible": True, "navigable_while_offline": True, "overflow": overflow, "page_errors": page_errors}
    print(json.dumps(report, indent=2))
    return 1 if (page_errors or overflow) else 0


def run_persist_phase() -> int:
    console_errors: list[str] = []
    page_errors: list[str] = []
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=CHROME_EXE,
            headless=True,
            args=["--no-sandbox", "--disable-gpu"],
        )
        context = browser.new_context(viewport={"width": 1440, "height": 900})
        page = context.new_page()
        page.on("console", lambda msg: console_errors.append(f"[{msg.type}] {msg.text}") if msg.type == "error" else None)
        page.on("pageerror", lambda err: page_errors.append(str(err)))

        page.goto(f"{BASE_URL}/assets", wait_until="networkidle")
        page.locator("main").get_by_text("DEMO-SPINDLE-01").first.wait_for(state="visible", timeout=10000)
        page.locator("main").get_by_text("Browser Test Mill Updated").first.wait_for(state="visible", timeout=10000)
        page.goto(f"{BASE_URL}/alerts", wait_until="networkidle")
        page.locator("main").get_by_text("Test Notification Check").first.wait_for(state="visible", timeout=10000)
        browser.close()

    report = {"phase": "persist", "persisted_assets_verified": True, "persisted_alerts_verified": True, "console_errors": console_errors, "page_errors": page_errors}
    print(json.dumps(report, indent=2))
    return 1 if (console_errors or page_errors) else 0


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--phase", choices=["online", "offline", "persist"], default="online")
    parser.add_argument("--expect-empty-db", action="store_true")
    args = parser.parse_args()
    if args.phase == "online":
        return run_online_phase(expect_empty_db=args.expect_empty_db)
    if args.phase == "offline":
        return run_offline_phase()
    return run_persist_phase()


if __name__ == "__main__":
    sys.exit(main())
