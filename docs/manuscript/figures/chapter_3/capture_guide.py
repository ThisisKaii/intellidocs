"""Capture the annotated user-guide screenshots (red boxes and labels) of the running app.

usage: ml/venv/Scripts/python docs/manuscript/figures/chapter_3/capture_guide.py SERVER_LOG

Same setup as capture_screens.py: local stack with LOGIN_CODE_DEV_ECHO=true, the e2e student test account.
Saves to screens/v3/guide_*.png.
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
RED = "#e00000"


def latest_code(after: int) -> str:
    for _ in range(60):
        text = LOG.read_text(encoding="utf-8", errors="ignore")[after:]
        found = re.findall(rf"\[login-code\] {re.escape(EMAIL)}: (\d{{6}})", text)
        if found:
            return found[-1]
        time.sleep(1)
    raise RuntimeError("no sign-in code in the server log")


def union(boxes):
    x0 = min(b["x"] for b in boxes)
    y0 = min(b["y"] for b in boxes)
    x1 = max(b["x"] + b["width"] for b in boxes)
    y1 = max(b["y"] + b["height"] for b in boxes)
    return {"x": x0, "y": y0, "width": x1 - x0, "height": y1 - y0}


def annotate(page, marks) -> None:
    """marks: (locator or list of locators, label, side, distance). Draws a red box, a line and the label."""
    js_marks = []
    for target, label, side, dist in marks:
        locs = target if isinstance(target, list) else [target]
        boxes = [l.first.bounding_box() for l in locs]
        boxes = [b for b in boxes if b]
        if not boxes:
            print("  missing mark", label)
            continue
        js_marks.append({"box": union(boxes), "label": label, "side": side, "dist": dist})
    page.evaluate(
        """([marks, red]) => {
        const layer = document.createElement('div');
        layer.id = 'guide-marks';
        layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647';
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('width', innerWidth); svg.setAttribute('height', innerHeight);
        svg.style.cssText = 'position:absolute;inset:0';
        layer.appendChild(svg);
        for (const m of marks) {
          const b = m.box, p = 3;
          const r = document.createElementNS(svg.namespaceURI, 'rect');
          r.setAttribute('x', b.x - p); r.setAttribute('y', b.y - p);
          r.setAttribute('width', b.width + 2 * p); r.setAttribute('height', b.height + 2 * p);
          r.setAttribute('fill', 'none'); r.setAttribute('stroke', red); r.setAttribute('stroke-width', 3);
          svg.appendChild(r);
          const cy = b.y + b.height / 2, cx = b.x + b.width / 2;
          let x1, y1, x2, y2;
          if (m.side === 'right') { x1 = b.x + b.width + p; y1 = cy; x2 = x1 + m.dist; y2 = cy; }
          else if (m.side === 'left') { x1 = b.x - p; y1 = cy; x2 = x1 - m.dist; y2 = cy; }
          else if (m.side === 'below') { x1 = cx; y1 = b.y + b.height + p; x2 = cx; y2 = y1 + m.dist; }
          else { x1 = cx; y1 = b.y - p; x2 = cx; y2 = y1 - m.dist; }
          const l = document.createElementNS(svg.namespaceURI, 'line');
          l.setAttribute('x1', x1); l.setAttribute('y1', y1); l.setAttribute('x2', x2); l.setAttribute('y2', y2);
          l.setAttribute('stroke', red); l.setAttribute('stroke-width', 3);
          svg.appendChild(l);
          const t = document.createElement('div');
          t.textContent = m.label;
          const big = m.label.length <= 2;
          t.style.cssText = `position:absolute;color:${red};font:${big ? '600 26px' : '500 19px'} Arial,sans-serif;white-space:nowrap`;
          layer.appendChild(t);
          const w = t.getBoundingClientRect().width, h = t.getBoundingClientRect().height;
          if (m.side === 'right') { t.style.left = (x2 + 6) + 'px'; t.style.top = (y2 - h / 2) + 'px'; }
          else if (m.side === 'left') { t.style.left = (x2 - 6 - w) + 'px'; t.style.top = (y2 - h / 2) + 'px'; }
          else if (m.side === 'below') { t.style.left = (x2 - w / 2) + 'px'; t.style.top = (y2 + 2) + 'px'; }
          else { t.style.left = (x2 - w / 2) + 'px'; t.style.top = (y2 - h - 2) + 'px'; }
        }
        document.body.appendChild(layer);
    }""",
        [js_marks, RED],
    )


def clear(page) -> None:
    page.evaluate("document.getElementById('guide-marks')?.remove()")


def shot(page, name: str) -> None:
    page.screenshot(path=str(OUT / f"guide_{name}.png"))
    clear(page)
    print("saved", name)


def row(page, text: str):
    """The block holding a label and its control."""
    return page.get_by_text(text, exact=True).first.locator("xpath=ancestor::div[.//button][1]")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, channel="chrome")
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=2)
        page = ctx.new_page()
        page.goto(f"{BASE}/login")
        page.fill('input[type="email"]', EMAIL)
        page.fill('input[type="password"]', PASSWORD)
        mark = len(LOG.read_text(encoding="utf-8", errors="ignore"))
        page.keyboard.press("Enter")
        page.wait_for_selector('[data-testid="login-code-input"]', timeout=60000)
        page.fill('[data-testid="login-code-input"]', latest_code(mark))
        page.keyboard.press("Enter")
        page.wait_for_url("**/dashboard", timeout=60000)
        time.sleep(4)

        # Settings: the side navigation and the profile section
        page.goto(f"{BASE}/settings?section=profile")
        time.sleep(3)
        nav = ["Profile", "Security", "Editor & AI", "Academic verification", "Plan & billing", "Data & account"]
        marks = [(page.get_by_role("button", name=n, exact=True), chr(65 + k), "left", 30) for k, n in enumerate(nav)]
        nxt = len(marks)
        for target, side in [(page.get_by_role("button", name=re.compile("photo", re.I)), "above"),
                             (page.get_by_role("button", name="Remove", exact=True), "above"),
                             ([page.locator("input:not([type=file])").nth(0), page.locator("input:not([type=file])").nth(1)], "below"),
                             (page.get_by_role("button", name=re.compile("^Save name")), "below")]:
            first = target[0] if isinstance(target, list) else target
            if first.count():
                marks.append((target, chr(65 + nxt), side, 36))
                nxt += 1
        annotate(page, marks)
        shot(page, "settings")

        # Editor & AI
        page.set_viewport_size({"width": 1440, "height": 1250})
        page.goto(f"{BASE}/settings?section=editor")
        time.sleep(3)
        annotate(page, [
            (page.get_by_text("Suggestion underline style", exact=True).locator("xpath=.."), "A", "left", 40),
            (page.get_by_text("Suggestion sensitivity", exact=True).locator("xpath=.."), "B", "left", 40),
            (page.get_by_text("Highlight color", exact=True).locator("xpath=.."), "C", "left", 40),
            (page.get_by_text("Let the assistant apply changes without asking", exact=True).locator("xpath=ancestor::label[1]"), "D", "left", 40),
            ([page.get_by_role("button", name="Export profile"), page.get_by_role("button", name="Import profile")], "E", "left", 40),
            (page.get_by_text("Back to documents").first, "F", "right", 40),
        ])
        shot(page, "editor_ai")
        page.set_viewport_size({"width": 1440, "height": 900})

        # Data & account
        page.goto(f"{BASE}/settings?section=data")
        time.sleep(3)
        annotate(page, [
            (row(page, "Download my data"), "A", "right", 40),
            (row(page, "Sign out of all devices"), "B", "right", 40),
            (row(page, "Delete my account"), "C", "right", 40),
        ])
        shot(page, "data_account")

        # The "New" button and its menu, on the dashboard
        page.goto(f"{BASE}/dashboard")
        time.sleep(4)
        new_btn = page.get_by_role("button", name=re.compile(r"^New content")).first
        annotate(page, [(new_btn, "Click this to open the menu", "right", 380)])
        shot(page, "new_menu")
        new_btn.click()
        time.sleep(1)
        items = page.get_by_role("menuitem")
        marks = [(items.nth(k), chr(65 + k), "right", 40) for k in range(items.count())]
        print("  menu items:", [items.nth(k).inner_text().strip() for k in range(items.count())])
        annotate(page, marks)
        shot(page, "new_options")
        page.keyboard.press("Escape")
        time.sleep(1)

        # The New document dialog: a starting template, the title, Cancel and Create document
        page.get_by_role("button", name=re.compile(r"^New content")).first.click()
        time.sleep(1)
        page.locator('[role="menuitem"]:visible', has_text="New content").first.click()
        page.wait_for_selector("text=Choose a starting template", timeout=20000)
        time.sleep(1)
        dialog = page.get_by_role("dialog").first
        annotate(page, [
            ([dialog.get_by_role("button", name=re.compile("Blank Document")).first,
              dialog.get_by_role("button", name=re.compile("Capstone|Thesis")).first], "A", "right", 40),
            (dialog.locator("input").first, "B", "right", 40),
            (dialog.get_by_role("button", name="Cancel").first, "C", "below", 40),
            (dialog.get_by_role("button", name="Create document").first, "D", "below", 40),
        ])
        shot(page, "presets")
        page.keyboard.press("Escape")
        time.sleep(1)

        # Share access in a document: View or Edit
        page.goto(f"{BASE}/dashboard")
        time.sleep(3)
        page.get_by_text("Untitled document", exact=True).first.dblclick()
        page.wait_for_url("**/document/**", timeout=60000)
        time.sleep(5)
        page.get_by_role("button", name=re.compile("^Share")).first.click()
        page.wait_for_selector("text=Share via link", timeout=20000)
        time.sleep(1)
        annotate(page, [
            (page.locator("select:visible").first, "Choose View or Edit", "left", 260),
        ])
        shot(page, "share_access")
        page.keyboard.press("Escape")
        page.goto(f"{BASE}/dashboard")
        time.sleep(3)

        # An empty folder: the empty view with its New document / New folder buttons
        page.get_by_role("button", name="My documents", exact=False).first.click()
        time.sleep(2)
        for k in range(page.locator("aside >> text=e2e-student-1").count()):
            page.locator("aside >> text=e2e-student-1").nth(k).click()
            time.sleep(2.5)
            if page.get_by_text("No items here").count():
                break
        if page.get_by_text("No items here").count():
            empty = page.get_by_text("No items here").first.locator("xpath=ancestor::div[.//button][1]")
            annotate(page, [
                (empty.get_by_role("button", name=re.compile("New document|New content")).first, "Click this to create a new document", "below", 50),
                (empty.get_by_role("button", name=re.compile("New folder")).first, "Click this to create a new folder", "right", 50),
            ])
            shot(page, "empty_folder")
        else:
            print("  no empty folder found")

        # A document's menu in Trash: move one test document there, shoot its menu, then restore it
        page.get_by_role("button", name=re.compile("^Trash")).first.click()
        time.sleep(3)
        already = page.get_by_role("button", name="Document actions").count() > 0
        page.get_by_role("button", name=re.compile("^My documents")).first.click()
        time.sleep(3)
        card = page.get_by_text("Untitled document", exact=True).first.locator("xpath=ancestor::div[.//button[@aria-label='Document actions']][1]")
        if not already:
            card.get_by_role("button", name="Document actions").first.click()
            time.sleep(1)
            page.get_by_role("menuitem", name=re.compile("trash|delete", re.I)).first.click()
            time.sleep(2)
            confirm = page.get_by_role("button", name="Move to trash", exact=True)
            if confirm.count():
                confirm.last.click()
                time.sleep(2)
        page.get_by_role("button", name=re.compile("^Trash")).first.click()
        time.sleep(3)
        more = page.locator('button[aria-label="Document actions"]:visible')
        if more.count():
            more.first.click()
            time.sleep(1)
            items = page.locator('[role="menuitem"]:visible')
            print("  trash menu count", items.count())
            annotate(page, [(more.first, "Click the document's actions", "right", 60)]
                     + [(items.nth(k), chr(65 + k), "right", 40) for k in range(items.count())])
            print("  trash menu:", [items.nth(k).inner_text().strip() for k in range(items.count())])
            shot(page, "trash_menu")
            page.locator('[role="menuitem"]:visible', has_text="Restore").first.click()
            time.sleep(2)
            page.get_by_role("button", name="Restore", exact=True).last.click()  # the confirm dialog
            time.sleep(2)
            page.reload()
            time.sleep(3)
            print("  restored; documents left in trash:", page.locator('button[aria-label="Document actions"]:visible').count())
        else:
            print("  no document in trash")
        browser.close()


if __name__ == "__main__":
    main()
