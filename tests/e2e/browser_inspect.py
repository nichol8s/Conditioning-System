"""
Comprehensive Browser Inspection & End-to-End Test Suite for VERTEX 2.0 using Playwright + Chrome.
Captures console errors, failed network requests, horizontal overflow checks, interactive
controls across all 14 pages, and saves screenshots to docs/screenshots/.
"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT_DIR = Path(__file__).resolve().parents[2]
SCREENSHOTS_DIR = ROOT_DIR / "docs" / "screenshots"
SCREENSHOTS_DIR.mkdir(parents=True, exist_ok=True)
BASE_URL = "http://127.0.0.1:5173"
CHROME_EXE = r"C:\Program Files\Google\Chrome\Application\chrome.exe"


def main() -> int:
    console_errors: list[str] = []
    page_errors: list[str] = []
    failed_requests: list[str] = []
    results: list[dict] = []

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

        def check_overflow(label: str) -> bool:
            return page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 2")

        # 1. Command Centre
        page.goto(f"{BASE_URL}/", wait_until="networkidle")
        page.wait_for_selector("text=Command Centre", timeout=10000)
        page.wait_for_selector("text=API Connected", timeout=10000)
        results.append({"page": "Command Centre (initial)", "ok": True, "overflow": check_overflow("home")})

        # 2. Asset Management: Register unique asset + Simulation sensor + Disconnected Serial sensor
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

        page.get_by_role("button", name="Assign Sensor").click()
        page.get_by_placeholder("Sensor Code (SIM-01)").fill(scode_sim)
        page.get_by_placeholder("Sensor Name").fill("Simulated Accelerometer")
        page.get_by_role("button", name="Add Sensor").click()
        page.locator("div.font-semibold", has_text=scode_sim).wait_for(state="visible", timeout=8000)

        page.get_by_role("button", name="Assign Sensor").click()
        page.get_by_placeholder("Sensor Code (SIM-01)").fill(scode_ser)
        page.get_by_placeholder("Sensor Name").fill("Disconnected Serial")
        page.locator("form select").first.select_option("serial")
        page.get_by_placeholder("COM3").fill("COM99")
        page.get_by_role("button", name="Add Sensor").click()
        page.locator("div.font-semibold", has_text=scode_ser).wait_for(state="visible", timeout=8000)
        page.get_by_role("button", name="Probe").last.click()
        page.locator("div", has_text="disconnected").first.wait_for(state="visible", timeout=8000)
        page.screenshot(path=str(SCREENSHOTS_DIR / "02_asset_management.png"), full_page=True)
        results.append({"page": "Asset Management", "ok": True, "overflow": check_overflow("assets")})

        # 3. Simulation Lab: Start healthy -> escalate bearing_fault -> pause -> resume -> stop
        page.goto(f"{BASE_URL}/simulation", wait_until="networkidle")
        page.wait_for_selector("text=SIMULATION LAB BANNER", timeout=8000)
        page.get_by_role("button", name="Start").click()
        time.sleep(2.2)
        page.screenshot(path=str(SCREENSHOTS_DIR / "03_simulation_lab.png"), full_page=True)
        page.locator("select").nth(2).select_option("bearing_fault")
        page.locator("input[type='range']").first.fill("0.9")
        page.locator("input[type='range']").first.dispatch_event("change")
        time.sleep(2.0)
        page.get_by_role("button", name="Pause").click()
        time.sleep(0.4)
        page.get_by_role("button", name="Resume").click()
        time.sleep(0.4)
        page.get_by_role("button", name="Stop").click()
        results.append({"page": "Simulation Lab", "ok": True, "overflow": check_overflow("simulation")})

        # 4. Live Monitoring: pause/resume display + check Live mode disconnected banner
        page.goto(f"{BASE_URL}/monitoring", wait_until="networkidle")
        page.get_by_role("button", name="Pause Display").click()
        page.get_by_role("button", name="Resume Display").click()
        page.get_by_label("Operating Mode").select_option("live")
        page.wait_for_selector("text=Sensor Disconnected / No Telemetry Stream", timeout=5000)
        page.screenshot(path=str(SCREENSHOTS_DIR / "04_live_monitoring_disconnected.png"), full_page=True)
        page.get_by_label("Operating Mode").select_option("simulation")
        results.append({"page": "Live Monitoring", "ok": True, "overflow": check_overflow("monitoring")})

        # 5. Signal Analytics
        page.goto(f"{BASE_URL}/analytics", wait_until="networkidle")
        page.get_by_role("button", name="Analyze").click()
        time.sleep(1.0)
        page.screenshot(path=str(SCREENSHOTS_DIR / "05_signal_analytics.png"), full_page=True)
        results.append({"page": "Signal Analytics", "ok": True, "overflow": check_overflow("analytics")})

        # 6. Vision Inspection
        page.goto(f"{BASE_URL}/vision", wait_until="networkidle")
        page.wait_for_selector("text=Upload Inspection Image", timeout=5000)
        results.append({"page": "Vision Inspection", "ok": True, "overflow": check_overflow("vision")})

        # 7. Thermal Analysis
        page.goto(f"{BASE_URL}/thermal", wait_until="networkidle")
        page.locator("input[type='range']").fill("85")
        page.get_by_role("button", name="Analyze Thermal State").click()
        page.wait_for_selector("text=overheating", timeout=5000)
        page.screenshot(path=str(SCREENSHOTS_DIR / "07_thermal_analysis.png"), full_page=True)
        results.append({"page": "Thermal Analysis", "ok": True, "overflow": check_overflow("thermal")})

        # 8. Predictive Maintenance (verify live RUL unavailable + create & complete work order)
        page.get_by_label("Operating Mode").select_option("live")
        page.get_by_role("link", name="Predictive Maintenance").click()
        page.wait_for_selector("text=Remaining useful life estimation is unavailable for this asset.", timeout=8000)
        page.get_by_label("Operating Mode").select_option("simulation")
        page.get_by_placeholder("Work order title").fill("Inspect spindle bearings")
        page.get_by_role("button", name="Create Work Order").click()
        page.wait_for_selector("text=Inspect spindle bearings", timeout=8000)
        page.get_by_role("button", name="Complete").first.click()
        results.append({"page": "Predictive Maintenance", "ok": True, "overflow": check_overflow("maintenance")})

        # 9. Dataset & Replay
        page.goto(f"{BASE_URL}/replay", wait_until="networkidle")
        page.wait_for_selector("text=vertex_physical_vibration_v1", timeout=5000)
        results.append({"page": "Dataset & Replay", "ok": True, "overflow": check_overflow("replay")})

        # 10. Model Management
        page.goto(f"{BASE_URL}/models", wait_until="networkidle")
        page.wait_for_selector("text=vertex-vib-clf", timeout=5000)
        page.wait_for_selector("text=Held-Out Test Confusion Matrix", timeout=5000)
        page.locator("select").nth(3).select_option("logistic_regression")
        page.get_by_role("button", name="Start Background Training").click()
        time.sleep(2.5)
        page.screenshot(path=str(SCREENSHOTS_DIR / "10_model_management.png"), full_page=True)
        results.append({"page": "Model Management", "ok": True, "overflow": check_overflow("models")})

        # 11. Alerts
        page.goto(f"{BASE_URL}/alerts", wait_until="networkidle")
        page.get_by_role("button", name="Trigger Test Alert").click()
        page.wait_for_selector("text=Test Notification Check", timeout=5000)
        page.screenshot(path=str(SCREENSHOTS_DIR / "11_alerts.png"), full_page=True)
        results.append({"page": "Alerts", "ok": True, "overflow": check_overflow("alerts")})

        # 12. Reports
        page.goto(f"{BASE_URL}/reports", wait_until="networkidle")
        page.wait_for_selector("text=Export PDF", timeout=5000)
        results.append({"page": "Reports", "ok": True, "overflow": check_overflow("reports")})

        # 13. VERTEX Intelligence
        page.goto(f"{BASE_URL}/assistant", wait_until="networkidle")
        page.get_by_role("button", name="What is the current health and vibration condition of the selected asset?").click()
        page.locator("div.mr-8").nth(1).wait_for(state="visible", timeout=50000)
        page.screenshot(path=str(SCREENSHOTS_DIR / "13_assistant.png"), full_page=True)
        results.append({"page": "VERTEX Intelligence", "ok": True, "overflow": check_overflow("assistant")})

        # 14. Settings
        page.goto(f"{BASE_URL}/settings", wait_until="networkidle")
        page.get_by_role("button", name="Save Preferences").click()
        page.wait_for_selector("text=Settings persisted", timeout=5000)
        results.append({"page": "Settings", "ok": True, "overflow": check_overflow("settings")})

        # Command Centre final screenshot (desktop 1440x900)
        page.goto(f"{BASE_URL}/", wait_until="networkidle")
        time.sleep(0.8)
        page.screenshot(path=str(SCREENSHOTS_DIR / "01_command_centre_desktop.png"), full_page=True)

        # Responsive Tablet (768x1024)
        page.set_viewport_size({"width": 768, "height": 1024})
        page.goto(f"{BASE_URL}/", wait_until="networkidle")
        results.append({"page": "Tablet Command Centre (768x1024)", "ok": True, "overflow": check_overflow("tablet")})

        # Responsive Mobile (390x844) + Hamburger Menu
        page.set_viewport_size({"width": 390, "height": 844})
        page.goto(f"{BASE_URL}/", wait_until="networkidle")
        page.get_by_label("Open menu").click()
        time.sleep(0.3)
        page.screenshot(path=str(SCREENSHOTS_DIR / "14_mobile_command_centre.png"), full_page=True)
        results.append({"page": "Mobile Command Centre (390x844)", "ok": True, "overflow": check_overflow("mobile")})

        browser.close()

    report = {
        "pages_tested": len(results),
        "results": results,
        "console_errors": console_errors,
        "page_errors": page_errors,
        "failed_requests": failed_requests,
    }
    print(json.dumps(report, indent=2))
    return 1 if (console_errors or page_errors or failed_requests or any(r["overflow"] for r in results)) else 0


if __name__ == "__main__":
    sys.exit(main())
