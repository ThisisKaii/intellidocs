"""Capture every user-guide screenshot of the running app with red boxes and arrows.

usage: ml/venv/Scripts/python docs/manuscript/figures/chapter_3/capture_user_guide.py SERVER_LOG [ONLY_NAME ...]

Needs the local stack (frontend on 5173, server on 3000 started with LOGIN_CODE_DEV_ECHO=true so codes are
printed to SERVER_LOG). Signs in with the e2e student test account. Saves screens/guide/NN_name.png.
Each mark is a red box around a control and an arrow pointing at it from a numbered label; the user guide
explains each number in a bullet under the figure. Nothing is bought or deleted: the checkout is only opened,
and the one document moved to Trash for the Trash figure is restored at the end.
"""

from __future__ import annotations

import re
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
OUT = HERE / "screens" / "guide"
BASE = "http://localhost:5173"
EMAIL, PASSWORD = "e2e-student-1@intellidocs.test", "e2e-Student-123"
LOG = Path(sys.argv[1])
ONLY = set(sys.argv[2:])
DOC = "55d8d4da-2284-44d1-9ddd-ad1a1a40a320"  # "Manuscript Test 2", a capstone test document of the e2e account
DOC_SUGGEST = "4b3bd4a8-b0a6-482e-a149-5c7d5bb3e1e5"  # "ieee_sample_paper", has open suggestions
RED = "#e00000"


def latest_code(after: int, kind: str = "login") -> str:
    for _ in range(60):
        text = LOG.read_text(encoding="utf-8", errors="ignore")[after:]
        found = re.findall(rf"\[{kind}-code\] {re.escape(EMAIL)}: (\d{{6}})", text)
        if found:
            return found[-1]
        time.sleep(1)
    raise RuntimeError("no code in the server log")


def log_size() -> int:
    return len(LOG.read_text(encoding="utf-8", errors="ignore"))


def union(boxes):
    x0 = min(b["x"] for b in boxes)
    y0 = min(b["y"] for b in boxes)
    x1 = max(b["x"] + b["width"] for b in boxes)
    y1 = max(b["y"] + b["height"] for b in boxes)
    return {"x": x0, "y": y0, "width": x1 - x0, "height": y1 - y0}


def annotate(page, marks) -> None:
    """marks: (locator or list of locators, label, side, distance). A red box, an arrow from the label to the box."""
    js = []
    for k, (target, label, side, dist) in enumerate(marks, 1):
        locs = target if isinstance(target, list) else [target]
        boxes = []
        for loc in locs:
            try:
                b = loc.first.bounding_box(timeout=4000)
            except Exception:
                b = None
            if b:
                boxes.append(b)
        if not boxes:
            print("  MISSING mark", k, label)
            continue
        js.append({"box": union(boxes), "label": f"{k}. {label}" if label else str(k), "side": side, "dist": dist})
    page.evaluate(
        """([marks, red]) => {
        document.getElementById('guide-marks')?.remove();
        const layer = document.createElement('div');
        layer.id = 'guide-marks';
        layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647';
        const NS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('width', innerWidth); svg.setAttribute('height', innerHeight);
        svg.style.cssText = 'position:absolute;inset:0';
        layer.appendChild(svg);
        document.body.appendChild(layer);  // labels must be in the page before they are measured
        for (const m of marks) {
          const b = m.box, p = 4;
          const r = document.createElementNS(NS, 'rect');
          r.setAttribute('x', b.x - p); r.setAttribute('y', b.y - p);
          r.setAttribute('width', b.width + 2 * p); r.setAttribute('height', b.height + 2 * p);
          r.setAttribute('rx', 4); r.setAttribute('fill', 'none');
          r.setAttribute('stroke', red); r.setAttribute('stroke-width', 3);
          svg.appendChild(r);
          const cy = b.y + b.height / 2, cx = b.x + b.width / 2;
          let x1, y1, x2, y2;  // (x1, y1) touches the box, (x2, y2) is at the label
          if (m.side === 'right') { x1 = b.x + b.width + p; y1 = cy; x2 = x1 + m.dist; y2 = cy; }
          else if (m.side === 'left') { x1 = b.x - p; y1 = cy; x2 = x1 - m.dist; y2 = cy; }
          else if (m.side === 'below') { x1 = cx; y1 = b.y + b.height + p; x2 = cx; y2 = y1 + m.dist; }
          else { x1 = cx; y1 = b.y - p; x2 = cx; y2 = y1 - m.dist; }
          const l = document.createElementNS(NS, 'line');
          l.setAttribute('x1', x2); l.setAttribute('y1', y2); l.setAttribute('x2', x1); l.setAttribute('y2', y1);
          l.setAttribute('stroke', red); l.setAttribute('stroke-width', 3);
          svg.appendChild(l);
          // arrowhead at the box end
          const ang = Math.atan2(y1 - y2, x1 - x2), s = 13;
          const head = document.createElementNS(NS, 'polygon');
          const pts = [[x1, y1], [x1 - s * Math.cos(ang - 0.45), y1 - s * Math.sin(ang - 0.45)],
                       [x1 - s * Math.cos(ang + 0.45), y1 - s * Math.sin(ang + 0.45)]];
          head.setAttribute('points', pts.map(q => q.join(',')).join(' '));
          head.setAttribute('fill', red);
          svg.appendChild(head);
          const t = document.createElement('div');
          t.textContent = m.label;
          t.style.cssText = `position:absolute;color:#fff;background:${red};font:700 16px 'Times New Roman',Times,serif;` +
            'padding:4px 9px;border-radius:5px;white-space:nowrap;box-shadow:0 1px 3px rgba(0,0,0,.25)';
          layer.appendChild(t);
          const w = t.getBoundingClientRect().width, h = t.getBoundingClientRect().height;
          let lx, ly;
          if (m.side === 'right') { lx = x2; ly = y2 - h / 2; }
          else if (m.side === 'left') { lx = x2 - w; ly = y2 - h / 2; }
          else if (m.side === 'below') { lx = x2 - w / 2; ly = y2; }
          else { lx = x2 - w / 2; ly = y2 - h; }
          lx = Math.max(4, Math.min(innerWidth - w - 4, lx));
          ly = Math.max(4, Math.min(innerHeight - h - 4, ly));
          t.style.left = lx + 'px'; t.style.top = ly + 'px';
        }
    }""",
        [js, RED],
    )


def shot(page, name: str, marks) -> None:
    annotate(page, marks)
    time.sleep(0.3)
    page.screenshot(path=str(OUT / f"{name}.png"))
    page.evaluate("document.getElementById('guide-marks')?.remove()")
    print("saved", name)


def want(name: str) -> bool:
    return not ONLY or name in ONLY


def btn(page, name, exact=False):
    return page.get_by_role("button", name=name, exact=exact)


def signed_out(browser) -> None:
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
    page = ctx.new_page()
    if want("01_landing"):
        page.goto(BASE + "/")
        time.sleep(3)
        shot(page, "01_landing", [
            (page.get_by_role("link", name="Get started"), "Create an account", "below", 60),
            (page.get_by_role("link", name="Sign in", exact=True), "Sign in", "below", 120),
            (page.get_by_role("link", name=re.compile("^Start writing")), "Start for free", "below", 60),
        ])
    if want("02_register") or want("03_confirm"):
        page.goto(BASE + "/register")
        time.sleep(3)
        inputs = page.locator("form input")
        shot(page, "02_register", [
            (btn(page, "Sign up with Google"), "Sign up with Google", "left", 70),
            ([inputs.nth(0), inputs.nth(1)], "First and last name", "left", 70),
            (page.get_by_placeholder("name@company.com"), "Email", "left", 70),
            ([page.get_by_placeholder("Create a password"), page.get_by_placeholder("Re-enter your password")], "Password", "left", 70),
            (btn(page, "Create account", True), "Create account", "left", 70),
        ])
        # The confirmation screen, without creating an account: the register call is answered locally.
        page.route("**/auth/register", lambda route: route.fulfill(
            status=201, content_type="application/json",
            body='{"success":true,"data":{"confirmationRequired":true,"email":"student@uclm.edu.ph"},'
                 '"confirmationRequired":true,"email":"student@uclm.edu.ph"}'))
        inputs.nth(0).fill("Juan")
        inputs.nth(1).fill("Dela Cruz")
        page.get_by_placeholder("name@company.com").fill("student@uclm.edu.ph")
        page.get_by_placeholder("Create a password").fill("Example-123")
        page.get_by_placeholder("Re-enter your password").fill("Example-123")
        btn(page, "Create account", True).click()
        page.wait_for_selector("#confirm-code", timeout=20000)
        time.sleep(1)
        page.fill("#confirm-code", "123456")
        shot(page, "03_confirm", [
            (page.locator("#confirm-code"), "Enter the code from your email", "left", 90),
            (btn(page, "Confirm account"), "Confirm account", "left", 90),
            (page.get_by_text(re.compile("new code", re.I)).first, "Send a new code", "left", 90),
        ])
    if want("04_login") or want("05_code"):
        page.goto(BASE + "/login")
        time.sleep(3)
        page.get_by_placeholder("name@company.com").fill(EMAIL)
        page.get_by_placeholder("Enter your password").fill(PASSWORD)
        shot(page, "04_login", [
            (btn(page, "Continue with Google"), "Continue with Google", "left", 70),
            (page.get_by_placeholder("name@company.com"), "Email", "left", 70),
            (page.get_by_placeholder("Enter your password"), "Password", "left", 70),
            (page.get_by_role("link", name="Forgot password?"), "Forgot password", "right", 60),
            (btn(page, "Sign in", True), "Sign in", "left", 70),
            (page.get_by_role("link", name="Create one"), "Create an account", "right", 60),
        ])
    # The emailed sign-in code is off unless the server sets SIGN_IN_CODE_ENABLED=true; its screen only then.
    if want("05_code"):
        mark = log_size()
        btn(page, "Sign in", True).click()
        page.wait_for_selector('[data-testid="login-code-input"]', timeout=60000)
        time.sleep(1)
        page.fill('[data-testid="login-code-input"]', latest_code(mark))
        remember = page.get_by_text(re.compile("Remember this device", re.I)).first
        submit = page.locator('form button[type="submit"]').last
        shot(page, "05_code", [
            (page.locator('[data-testid="login-code-input"]'), "Enter the code from your email", "left", 90),
            (remember, "Skip the code here for 30 days", "left", 90),
            (submit, "Verify", "left", 90),
        ])
    ctx.close()


def sign_in(browser):
    ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
    page = ctx.new_page()
    page.goto(BASE + "/login")
    page.get_by_placeholder("name@company.com").fill(EMAIL)
    page.get_by_placeholder("Enter your password").fill(PASSWORD)
    mark = log_size()
    page.keyboard.press("Enter")
    page.wait_for_function("() => document.querySelector('[data-testid=login-code-input]') || location.pathname.includes('dashboard')",
                           timeout=60000)
    if page.locator('[data-testid="login-code-input"]').count():
        page.fill('[data-testid="login-code-input"]', latest_code(mark))
        page.keyboard.press("Enter")
    page.wait_for_url("**/dashboard", timeout=60000)
    time.sleep(4)
    return ctx, page


def dashboard(page) -> None:
    if want("06_dashboard"):
        page.goto(BASE + "/dashboard")
        time.sleep(4)
        nav = [btn(page, re.compile(f"^{n}")).first for n in ["My documents", "Recent", "Shared with me", "Pinned", "Trash"]]
        shot(page, "06_dashboard", [
            (nav, "Sidebar views", "right", 60),
            (page.locator("aside").get_by_text("Folders", exact=False).first, "Your folders", "right", 140),
            (page.get_by_role("link", name=re.compile("plan")).first.locator("xpath=ancestor::div[2]"), "Storage and plan", "right", 60),
            (page.get_by_placeholder(re.compile("Search documents")), "Search", "below", 40),
            (btn(page, "Account", True), "Account menu", "below", 60),
            ([btn(page, "Grid view"), btn(page, "List view")], "Grid or list view", "left", 60),
            (btn(page, "Document actions").first, "Document actions", "left", 220),
        ])
    if want("07_profile"):
        page.goto(BASE + "/dashboard")
        time.sleep(3)
        btn(page, "Account", True).first.click()
        time.sleep(1)
        items = page.get_by_role("menuitem")
        shot(page, "07_profile", [
            (items.nth(0), "Plans and pricing", "left", 90),
            (items.nth(1), "Settings", "left", 90),
            (items.nth(2), "Log out", "left", 90),
        ])
        page.keyboard.press("Escape")


def settings(page) -> None:
    nav_names = ["Profile", "Security", "Editor & AI", "Academic verification", "Plan & billing", "Data & account"]
    if want("08_settings"):
        page.goto(BASE + "/settings?section=profile")
        time.sleep(3)
        nav = [btn(page, n, True) for n in nav_names]
        inputs = page.locator("input:not([type=file])")
        shot(page, "08_settings", [
            (nav, "Settings sections", "left", 40),
            (btn(page, re.compile("photo", re.I)), "Profile photo", "right", 60),
            ([inputs.nth(0), inputs.nth(1)], "Your name", "right", 60),
            (page.get_by_role("link", name="Back to documents"), "Back to documents", "right", 60),
        ])
    if want("09_security"):
        page.set_viewport_size({"width": 1440, "height": 900})
        page.goto(BASE + "/settings?section=security")
        time.sleep(3)
        pw = page.locator("input[type=password]")
        shot(page, "09_security", [
            ([pw.nth(0), pw.nth(2)], "Change password", "right", 60),
            (btn(page, "Update password"), "Update password", "right", 60),
            (btn(page, "Enable Authenticator App"), "Two-factor authentication", "right", 60),
        ])
        page.set_viewport_size({"width": 1440, "height": 900})
    if want("10_editor_ai"):
        page.set_viewport_size({"width": 1440, "height": 1250})
        page.goto(BASE + "/settings?section=editor")
        time.sleep(3)
        shot(page, "10_editor_ai", [
            (page.get_by_text("Suggestion underline style", exact=True).locator("xpath=.."), "Underline style", "left", 40),
            (page.get_by_text("Suggestion sensitivity", exact=True).locator("xpath=.."), "Sensitivity", "left", 40),
            (page.get_by_text("Highlight color", exact=True).locator("xpath=.."), "Highlight color", "left", 40),
            (page.get_by_text("Let the assistant apply changes without asking", exact=True).locator("xpath=ancestor::label[1]"),
             "Assistant permission", "left", 40),
            ([btn(page, "Export profile"), btn(page, "Import profile")], "Export or import", "left", 40),
        ])
        page.set_viewport_size({"width": 1440, "height": 900})
    if want("11_academic"):
        page.goto(BASE + "/settings?section=applications")
        time.sleep(3)
        upload = page.locator("input[type=file]")
        target = [page.get_by_role("radio").first]
        marks = [(target, "Student verification", "right", 60)]
        drop = page.get_by_text(re.compile("study load", re.I)).first
        if drop.count():
            marks.append((drop, "Upload your study load", "right", 60))
        shot(page, "11_academic", marks)
    if want("12_billing"):
        page.goto(BASE + "/settings?section=billing")
        time.sleep(3)
        shot(page, "12_billing", [
            (page.get_by_text(re.compile("^Current plan")).first, "Current plan", "left", 40),
            (page.get_by_role("link", name="Compare plans"), "Compare plans", "right", 40),
            (page.locator('[data-testid="usage-bars"]'), "This week's usage", "right", 40),
            (btn(page, "Upgrade", True), "Upgrade", "right", 60),
        ])
    if want("13_plans") or want("14_checkout"):
        page.goto(BASE + "/plans")
        time.sleep(3)
        shot(page, "13_plans", [
            (page.locator('[data-testid="plan-card-free"]'), "Free", "above", 40),
            (page.locator('[data-testid="plan-card-basic"]'), "Basic", "above", 40),
            (page.locator('[data-testid="plan-card-pro"]'), "Pro", "above", 40),
            ([btn(page, "Get Basic"), btn(page, "Get Pro")], "Choose a plan", "below", 50),
        ])
        btn(page, "Get Pro").click()
        time.sleep(2)
        confirm = btn(page, re.compile("^Confirm and"))
        dialog = confirm.locator("xpath=ancestor::*[@role='dialog' or contains(@class,'fixed')][1]")
        shot(page, "14_checkout", [
            (confirm, "Confirm and subscribe", "below", 50),
            (btn(page, re.compile("^(Cancel|Back)")).last, "Go back", "left", 60),
        ])
        page.keyboard.press("Escape")
        del dialog
    if want("15_data"):
        page.goto(BASE + "/settings?section=data")
        time.sleep(3)

        def row(text):
            return page.get_by_text(text, exact=True).first.locator("xpath=ancestor::div[.//button][1]")

        shot(page, "15_data", [
            (row("Download my data"), "Download my data", "right", 40),
            (row("Sign out of all devices"), "Sign out everywhere", "right", 40),
            (row("Delete my account"), "Delete account", "right", 40),
        ])


def create_menu(page) -> None:
    if want("16_new_menu"):
        page.goto(BASE + "/dashboard")
        time.sleep(3)
        btn(page, re.compile("^New content")).first.click()
        time.sleep(1)
        items = page.locator('[role="menuitem"]:visible')
        names = [items.nth(k).inner_text().strip().split("\n")[0] for k in range(items.count())]
        print("  new menu:", names)
        shot(page, "16_new_menu", [(items.nth(k), names[k], "right", 60) for k in range(items.count())])
        page.keyboard.press("Escape")
        time.sleep(1)
    if want("17_new_document"):
        page.goto(BASE + "/dashboard")
        time.sleep(3)
        btn(page, re.compile("^New content")).first.click()
        time.sleep(1)
        page.locator('[role="menuitem"]:visible', has_text="New content").first.click()
        page.wait_for_selector("text=Choose a starting template", timeout=20000)
        time.sleep(1)
        dialog = page.get_by_role("dialog").first
        shot(page, "17_new_document", [
            ([dialog.get_by_role("button", name=re.compile("Blank Document")).first,
              dialog.get_by_role("button", name=re.compile("University Capstone")).first], "Starting template", "left", 60),
            (dialog.locator("input").first, "Document title", "left", 40),
            (dialog.get_by_role("button", name="Create document").first, "Create document", "below", 40),
        ])
        page.keyboard.press("Escape")


def open_doc(page, doc_id: str) -> None:
    page.goto(f"{BASE}/document/{doc_id}")
    page.wait_for_selector(".ProseMirror", timeout=60000)
    time.sleep(6)
    not_now = btn(page, "Not now", True)
    if not_now.count():
        not_now.first.click()
        time.sleep(1)


def panel_tab(page, name: str) -> None:
    btn(page, re.compile(f"^{name}")).first.click()
    time.sleep(3)


def editor(page) -> None:
    if any(want(n) for n in ["18_editor", "19_home", "20_insert", "21_styles", "22_share", "23_assistant", "25_tools", "26_history"]):
        open_doc(page, DOC)
    if want("18_editor"):
        panel_tab(page, "Assistant")
        shot(page, "18_editor", [
            (page.get_by_label("Document title"), "Document title", "right", 120),
            ([btn(page, "Home"), btn(page, "Insert"), btn(page, "Styles")], "Toolbar tabs", "right", 80),
            ([btn(page, re.compile("isolated")), page.get_by_role("link", name=re.compile("originality"))], "Privacy and originality", "left", 200),
            (btn(page, re.compile("^Share")).first, "Share", "below", 125),
            ([btn(page, "Assistant"), btn(page, re.compile("^Suggestions")), btn(page, "Tools"), btn(page, "History")], "Assistant panel", "left", 60),
            (page.locator("textarea").last, "Ask the assistant", "left", 60),
            (btn(page, "Zoom in").locator("xpath=.."), "Zoom", "above", 60),
            (btn(page, "Show outline").last, "Outline", "right", 40),
        ])
    if want("19_home"):
        btn(page, "Home").first.click()
        time.sleep(1)
        shot(page, "19_home", [
            ([page.get_by_title(re.compile("^Normal — body")).first, page.get_by_title(re.compile("^Title — the centered")).first], "Text styles", "below", 60),
            ([btn(page, "Font Family"), btn(page, "Increase Font Size")], "Font and size", "below", 120),
            ([btn(page, re.compile("^Bold")), btn(page, "Subscript")], "Bold, italic, underline", "below", 60),
            ([btn(page, "Align Left"), btn(page, "Indent")], "Alignment and lists", "below", 120),
            (btn(page, "IEEE layout"), "IEEE layout", "below", 60),
            (btn(page, re.compile("^Document type")), "Document type", "below", 130),
            (btn(page, re.compile("^Page setup")), "Page setup", "below", 200),
            (btn(page, "Export", True), "Export", "below", 60),
        ])
    if want("20_insert"):
        btn(page, "Insert").first.click()
        time.sleep(1.5)
        shot(page, "20_insert", [
            (btn(page, "Insert & Manage Table"), "Table", "below", 60),
            ([btn(page, "Insert Image"), btn(page, re.compile("^Auto caption"))], "Pictures and captions", "below", 120),
            ([btn(page, "Callout"), btn(page, "Page Break")], "Blocks and page break", "below", 190),
            (btn(page, re.compile("^Math Equation")), "Equation", "below", 260),
            (page.get_by_title(re.compile("^Import Document")).first, "Import a file", "right", 60),
        ])
    if want("21_styles"):
        btn(page, "Styles").first.click()
        time.sleep(1.5)
        shot(page, "21_styles", [
            ([page.locator('[title^="Normal — body"]:visible').first, page.locator('[title^="Caption —"]:visible').first], "Text styles", "below", 80),
            ([page.get_by_title(re.compile("^Saved from your document")).first, page.get_by_title(re.compile("^UCLM spec")).first],
             "Formatting presets", "below", 80),
            (page.get_by_title(re.compile("^Add or remove your own")).first, "Manage styles and presets", "below", 160),
            (page.get_by_title(re.compile("blueprint guide")).first, "Guide boxes", "below", 60),
        ])
        btn(page, "Home").first.click()
        time.sleep(1)
    if want("22_share"):
        btn(page, re.compile("^Share")).first.click()
        page.wait_for_selector("text=Share via link", timeout=20000)
        time.sleep(1)
        selects = page.locator("select:visible")
        shot(page, "22_share", [
            (btn(page, "Create link"), "Create link", "right", 60),
            (btn(page, "Generate code"), "Join code", "right", 90),
            (selects.nth(0), "View or Edit", "left", 60),
            (selects.nth(1), "Link expiry", "right", 240),
            (page.get_by_placeholder(re.compile("email", re.I)).first, "Invite by email", "left", 60),
            (btn(page, "Share", True).last, "Share", "right", 60),
        ])
        close = btn(page, "Close", True)
        if close.count():
            close.first.click()
        else:
            page.keyboard.press("Escape")
        time.sleep(1)
    if want("23_assistant"):
        panel_tab(page, "Assistant")
        box = page.locator("textarea").last
        box.fill("Make my headings follow the UCLM capstone format")
        shot(page, "23_assistant", [
            (box, "Type a request", "left", 60),
            (btn(page, "Send message"), "Send", "above", 60),
            (btn(page, "Help").first, "What the assistant can do", "left", 60),
        ])
        box.fill("")
    if want("25_tools"):
        panel_tab(page, "Tools")
        shot(page, "25_tools", [
            (btn(page, re.compile("^Table of contents")), "Table of contents", "left", 50),
            (btn(page, re.compile("^List of figures")), "List of figures", "left", 50),
            (btn(page, re.compile("^List of tables")), "List of tables", "left", 50),
            (page.get_by_text(re.compile("^CITATION STYLE", re.I)).first.locator("xpath=.."), "Citation style", "left", 50),
            (btn(page, re.compile("Add Reference")), "Add a reference", "below", 40),
        ])
    if want("26_history"):
        panel_tab(page, "History")
        shot(page, "26_history", [
            (page.locator('[data-testid="save-snapshot"]'), "Save snapshot", "left", 60),
            # The last session's buttons: the panel is empty below it, so the labels cover nothing.
            (btn(page, "View", True).last, "View", "below", 50),
            (btn(page, "Changes", True).last, "Changes", "below", 110),
            (btn(page, "Restore", True).last, "Restore", "below", 170),
        ])
    if want("24_suggestions"):
        open_doc(page, DOC_SUGGEST)
        panel_tab(page, "Suggestions")
        tabs = page.locator('button[role="tab"]:visible')
        for _ in range(3):
            nn = btn(page, "Not now", True)
            if nn.count():
                nn.first.click()
                time.sleep(1)
        first_item = page.get_by_text(re.compile("^Inconsistent formatting")).first.locator("xpath=ancestor::*[.//text()[contains(., 'Matches')]][1]")
        marks = [
            ([tabs.nth(0), tabs.nth(2)], "All, formatting or grammar", "left", 40),
            (page.get_by_role("switch").first, "Turn suggestions on or off", "left", 40),
        ]
        if first_item.count():
            marks.append((first_item, "Open a suggestion", "left", 40))
        accept_all = btn(page, re.compile("^Accept all"))
        if accept_all.count():
            marks.append((accept_all, "Accept all", "left", 280))
        shot(page, "24_suggestions", marks)


def library(page) -> None:
    if want("27_doc_menu"):
        page.goto(BASE + "/dashboard")
        time.sleep(4)
        btn(page, "Document actions").first.click()
        time.sleep(1)
        items = page.locator('[role="menuitem"]:visible')
        names = [items.nth(k).inner_text().strip() for k in range(items.count())]
        print("  document menu:", names)
        shot(page, "27_doc_menu", [(page.locator('button[aria-label="Document actions"]').first, "Document actions", "above", 60)]
             + [(items.nth(k), names[k], "left", 60) for k in range(items.count())])
        page.keyboard.press("Escape")
    if want("28_trash"):
        page.goto(BASE + "/dashboard")
        time.sleep(3)
        btn(page, re.compile("^Trash")).first.click()
        time.sleep(3)
        already = btn(page, "Document actions").count() > 0
        moved = False
        if not already:
            btn(page, re.compile("^My documents")).first.click()
            time.sleep(3)
            card = page.get_by_text("Untitled document", exact=True).first.locator(
                "xpath=ancestor::div[.//button[@aria-label='Document actions']][1]")
            card.get_by_role("button", name="Document actions").first.click()
            time.sleep(1)
            page.get_by_role("menuitem", name=re.compile("trash|delete", re.I)).first.click()
            time.sleep(2)
            confirm = btn(page, "Move to trash", True)
            if confirm.count():
                confirm.last.click()
                time.sleep(2)
            moved = True
            btn(page, re.compile("^Trash")).first.click()
            time.sleep(3)
        more = page.locator('button[aria-label="Document actions"]:visible')
        more.first.click()
        time.sleep(1)
        items = page.locator('[role="menuitem"]:visible')
        names = [items.nth(k).inner_text().strip() for k in range(items.count())]
        print("  trash menu:", names)
        shot(page, "28_trash", [(more.first, "Document actions", "above", 60)]
             + [(items.nth(k), names[k], "left", 60) for k in range(items.count())])
        if moved:
            page.locator('[role="menuitem"]:visible', has_text="Restore").first.click()
            time.sleep(2)
            btn(page, "Restore", True).last.click()
            time.sleep(2)
            print("  restored the test document")
        else:
            page.keyboard.press("Escape")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, channel="chrome")
        signed_out(browser)
        rest = [n for n in ONLY if n[:2].isdigit() and int(n[:2]) >= 6]
        if not ONLY or rest:
            ctx, page = sign_in(browser)
            dashboard(page)
            settings(page)
            create_menu(page)
            editor(page)
            library(page)
            ctx.close()
        browser.close()


if __name__ == "__main__":
    main()
