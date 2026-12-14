"""Plain screenshots of the screens the storyboard (Chapter III) describes beyond its first seven, from the local app.

usage: ml/venv/Scripts/python docs/manuscript/figures/chapter_3/capture_storyboard.py SERVER_LOG [ONLY_NAME ...]

Needs the local stack (frontend 5173, server 3000, ML 8001). Signs in with the e2e student test account, through
capture_user_guide's helpers, and saves screens/storyboard/NN_name.png without any labels: the storyboard's tables
name each part. Registration is answered locally (no account is made); checkout is only opened.
The administrator screens come from screens/3x-40 (taken earlier with an administrator account).
"""
from __future__ import annotations

import re
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

import capture_user_guide as guide
from capture_user_guide import BASE, DOC, DOC_SUGGEST, btn, open_doc, panel_tab, sign_in

OUT = Path(__file__).resolve().parent / "screens" / "storyboard"
ONLY = set(sys.argv[2:])


def want(name: str) -> bool:
    return not ONLY or name in ONLY


def save(page, name: str) -> None:
    time.sleep(0.5)
    page.screenshot(path=str(OUT / f"{name}.png"))
    print("saved", name)


def confirm_email(browser) -> None:
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
    page = ctx.new_page()
    page.goto(BASE + "/register")
    time.sleep(3)
    page.route("**/auth/register", lambda route: route.fulfill(
        status=201, content_type="application/json",
        body='{"success":true,"data":{"confirmationRequired":true,"email":"student@uclm.edu.ph"},'
             '"confirmationRequired":true,"email":"student@uclm.edu.ph"}'))
    inputs = page.locator("form input")
    inputs.nth(0).fill("Juan")
    inputs.nth(1).fill("Dela Cruz")
    page.get_by_placeholder("name@company.com").fill("student@uclm.edu.ph")
    page.get_by_placeholder("Create a password").fill("Example-123")
    page.get_by_placeholder("Re-enter your password").fill("Example-123")
    btn(page, "Create account", True).click()
    page.wait_for_selector("#confirm-code", timeout=20000)
    time.sleep(1)
    save(page, "08_confirm_email")
    ctx.close()


def signed_in(page) -> None:
    if want("09_shared_with_me"):
        page.goto(BASE + "/dashboard")
        time.sleep(4)
        btn(page, re.compile("^Shared with me")).first.click()
        time.sleep(3)
        save(page, "09_shared_with_me")
    if want("10_share") or want("13_history") or want("14_snapshot_viewer"):
        open_doc(page, DOC)
        if want("10_share"):
            btn(page, "Share", True).first.click()
            time.sleep(3)
            save(page, "10_share")
            open_doc(page, DOC)  # the Share window stays over the panel tabs otherwise
        if want("13_history") or want("14_snapshot_viewer"):
            panel_tab(page, "History")
            save(page, "13_history")
            if want("14_snapshot_viewer"):
                btn(page, "View", True).first.click()
                time.sleep(5)
                save(page, "14_snapshot_viewer")
                page.keyboard.press("Escape")
                time.sleep(1)
    if want("11_suggestions") or want("12_assistant"):
        open_doc(page, DOC_SUGGEST)
        # The "This looks like an IEEE Manuscript" offer covers the page: decline it first.
        for _ in range(3):
            not_now = btn(page, "Not now", True)
            if not not_now.count():
                break
            not_now.first.click()
            time.sleep(1)
        if want("11_suggestions"):
            panel_tab(page, "Suggestions")
            save(page, "11_suggestions")
        if want("12_assistant"):
            panel_tab(page, "Assistant")
            save(page, "12_assistant")
    if want("15_originality"):
        page.goto(f"{BASE}/document/{DOC}/originality")
        time.sleep(6)
        save(page, "15_originality")
    for name, section in (("16_profile", "profile"), ("17_security", "security"), ("18_editor_ai", "editor"),
                          ("19_academic", "applications"), ("20_billing", "billing"), ("21_data", "data")):
        if want(name):
            page.goto(f"{BASE}/settings?section={section}")
            time.sleep(4)
            save(page, name)
    if want("22_plans") or want("23_checkout"):
        page.goto(BASE + "/plans")
        time.sleep(4)
        save(page, "22_plans")
        if want("23_checkout"):
            btn(page, "Get Pro").click()
            time.sleep(2)
            save(page, "23_checkout")
            page.keyboard.press("Escape")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, channel="chrome")
        if want("08_confirm_email"):
            confirm_email(browser)
        if not ONLY or any(n[:2].isdigit() and int(n[:2]) >= 9 for n in ONLY):
            ctx, page = sign_in(browser)
            signed_in(page)
            ctx.close()
        browser.close()


if __name__ == "__main__":
    main()
