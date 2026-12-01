"""Capture the post-defense screenshots of the running app for the manuscript (storyboard and user guide).

usage: ml/venv/Scripts/python docs/manuscript/figures/chapter_3/capture_screens.py SERVER_LOG

Needs the local stack (frontend on 5173, server on 3000 started with LOGIN_CODE_DEV_ECHO=true so the
sign-in code is printed to SERVER_LOG). Signs in with the e2e student test account from the project's
test files, then saves PNGs to screens/v3/. The demo checkout is used once and the account is put back
on Free at the end.
"""

from __future__ import annotations

import re
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
OUT = HERE / "screens" / "v3"
BASE = "http://localhost:5173"
EMAIL, PASSWORD = "e2e-student-1@intellidocs.test", "e2e-Student-123"
LOG = Path(sys.argv[1])
ONLY_HISTORY = len(sys.argv) > 2 and sys.argv[2] == "history"
DOC_ID = "4b3bd4a8-b0a6-482e-a149-5c7d5bb3e1e5"  # a test document of the e2e student account


def latest_code(after: int) -> str:
    for _ in range(60):
        text = LOG.read_text(encoding="utf-8", errors="ignore")[after:]
        found = re.findall(rf"\[login-code\] {re.escape(EMAIL)}: (\d{{6}})", text)
        if found:
            return found[-1]
        time.sleep(1)
    raise RuntimeError("no sign-in code in the server log")


def shot(page, name: str, settle: float = 1.5) -> None:
    time.sleep(settle)
    page.screenshot(path=str(OUT / f"{name}.png"))
    print("saved", name)


def history(page) -> None:
    # History and the snapshot viewer on the first document
    page.goto(f"{BASE}/document/{DOC_ID}")
    time.sleep(6)
    page.get_by_role("button", name=re.compile("^History")).first.click()
    time.sleep(3)
    if page.locator('[data-testid="view-version"]').count() == 0:
        page.locator('[data-testid="save-snapshot"]').click()
        page.fill('[data-testid="snapshot-name"]', "Before adviser review")
        page.keyboard.press("Enter")
        time.sleep(3)
    shot(page, "history", 1)
    page.locator('[data-testid="view-version"]').first.click()
    page.wait_for_selector('[data-testid="snapshot-viewer"]', timeout=30000)
    shot(page, "snapshot_viewer", 3)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, channel="chrome")
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
        page = ctx.new_page()

        if not ONLY_HISTORY:
            page.goto(f"{BASE}/login")
            shot(page, "login")
            page.goto(f"{BASE}/register")
            shot(page, "register")

        page.goto(f"{BASE}/login")
        page.fill('input[type="email"]', EMAIL)
        page.fill('input[type="password"]', PASSWORD)
        mark = len(LOG.read_text(encoding="utf-8", errors="ignore"))
        page.keyboard.press("Enter")
        page.wait_for_selector('[data-testid="login-code-input"]', timeout=60000)
        if not ONLY_HISTORY:
            shot(page, "sign_in_code")
        page.fill('[data-testid="login-code-input"]', latest_code(mark))
        page.keyboard.press("Enter")
        page.wait_for_url("**/dashboard", timeout=60000)
        if ONLY_HISTORY:
            history(page)
            browser.close()
            return
        shot(page, "dashboard", 4)

        # Sidebar views
        for label, name in [("Recent", "recent"), ("Shared with me", "shared_with_me"), ("Pinned", "pinned"), ("Trash", "trash"),
                            ("My documents", "my_documents")]:
            page.get_by_role("button", name=re.compile(f"^{label}")).first.click()
            shot(page, name, 2.5)

        # Profile menu
        page.get_by_role("button", name="Account").first.click()
        shot(page, "profile_menu", 1)
        page.keyboard.press("Escape")

        # Settings
        for section, name in [("security", "settings_security"), ("applications", "settings_academic"), ("billing", "settings_billing")]:
            page.goto(f"{BASE}/settings?section={section}")
            shot(page, name, 3)

        # Plans and the demo checkout (Pro), then back to Free
        page.goto(f"{BASE}/plans")
        shot(page, "plans", 2.5)
        page.get_by_role("button", name="Get Pro").click()
        shot(page, "checkout", 1.5)
        page.get_by_role("button", name=re.compile("Confirm and")).click()
        page.wait_for_selector("text=You're on", timeout=30000)
        shot(page, "plan_activated", 2)
        page.goto(f"{BASE}/settings?section=billing")
        time.sleep(3)
        page.get_by_role("button", name="Switch to Free").first.click()
        shot(page, "switch_to_free", 1.5)
        page.get_by_role("dialog").get_by_role("button", name="Switch to Free").click()
        time.sleep(2)

        history(page)
        browser.close()


if __name__ == "__main__":
    main()
