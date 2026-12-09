"""Project roadmap of IntelliDocs in the style of the adviser's sample (ARCHEIA, "Project Road Map"):
a winding road with a pin per stop and a short box of what happens there.

usage: ml/venv/Scripts/python docs/manuscript/figures/chapter_3/roadmap.py   -> roadmap.png
Content: the phases of the earlier roadmap figure (2026 P1-P5, 2027), condensed to five stops.
"""

from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
W, H = 1400, 980
COLORS = ["#f07b2b", "#7b4fd6", "#1aa6e0", "#f2c21b", "#3fae5a"]
STOPS = [  # (pin label, box title, items, pin x, pin y, box side)
    ("2026", "P1–P2: Planning and Design", ["Problem and requirements", "Literature review and survey",
                                                   "Business Model Canvas", "System and database design"], 175, 735, "up"),
    ("2026", "P3: System Development", ["Web editor (React, TipTap)", "API server (Node.js, Express)",
                                         "Behavioral tracking", "AI assistant"], 455, 640, "down"),
    ("2026", "P4: AI Development and Testing", ["Formatting model training", "Natural language commands",
                                                 "ISO/IEC 25010 evaluation", "Unit and integration testing"], 735, 560, "up"),
    ("2026", "P5: Deployment and Documentation", ["Final documentation", "Capstone defense",
                                                   "Deployment to production"], 1000, 655, "down"),
    ("2027", "Enhancement and Expansion", ["Better learning accuracy", "More document templates",
                                           "Deployment to other UC campuses", "Word, Google Docs and LMS links"], 1235, 520, "up"),
]


def esc(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;")


def road() -> str:
    """A thick winding road through the five pins, one colour per stretch, with a dashed centre line."""
    pts = [(40, 840)] + [(x, y + 18) for _, _, _, x, y, _ in STOPS] + [(1365, 470)]
    out = []
    for k in range(len(pts) - 1):
        (x1, y1), (x2, y2) = pts[k], pts[k + 1]
        mx = (x1 + x2) / 2
        d = f"M{x1},{y1} C{mx},{y1} {mx},{y2} {x2},{y2}"
        color = COLORS[min(k, len(COLORS) - 1)]
        out.append(f'<path d="{d}" fill="none" stroke="#1f2a44" stroke-width="64" stroke-linecap="round" opacity="0.18" transform="translate(0,10)"/>')
        out.append(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="58" stroke-linecap="round"/>')
        out.append(f'<path d="{d}" fill="none" stroke="#ffffff" stroke-width="3" stroke-dasharray="14 12" opacity="0.85"/>')
    return "".join(out)


def pin(x: float, y: float, year: str) -> str:
    """A dark map pin standing on the road, with the year on a badge beside it."""
    body = (f'<path d="M{x},{y + 8} C{x - 34},{y - 30} {x - 30},{y - 78} {x},{y - 80} '
            f'C{x + 30},{y - 78} {x + 34},{y - 30} {x},{y + 8} Z" fill="#0f2747"/>'
            f'<circle cx="{x}" cy="{y - 48}" r="13" fill="#ffffff"/>'
            f'<ellipse cx="{x}" cy="{y + 12}" rx="22" ry="7" fill="#ffffff" opacity="0.9"/>')
    badge = (f'<rect x="{x - 118}" y="{y - 66}" width="86" height="40" rx="20" fill="#0f2747"/>'
             f'<text x="{x - 75}" y="{y - 38}" text-anchor="middle" font-size="22" font-weight="700" fill="#ffffff">{year}</text>')
    return badge + body


def box(x: float, y: float, title: str, items: list[str], side: str) -> str:
    """A rounded box of the stop's work, joined to its pin by a dotted line."""
    bw, line = 320, 24
    bh = 54 + line * len(items)
    bx = min(max(x - bw / 2, 20), W - bw - 20)
    by = y - 120 - bh if side == "up" else y + 70
    joint_y = by + bh if side == "up" else by
    pin_top = y - 82 if side == "up" else y + 22
    rows = "".join(
        f'<text x="{bx + 22}" y="{by + 62 + k * line}" font-size="17" fill="#1f2a44">• {esc(t)}</text>'
        for k, t in enumerate(items))
    return (f'<path d="M{x},{pin_top} L{x},{joint_y}" stroke="#0f2747" stroke-width="2" stroke-dasharray="3 6" fill="none"/>'
            f'<rect x="{bx}" y="{by}" width="{bw}" height="{bh}" rx="18" fill="#ffffff" stroke="#0f2747" stroke-width="3"/>'
            f'<text x="{bx + bw / 2}" y="{by + 32}" text-anchor="middle" font-size="18" font-weight="700" fill="#0f2747">{esc(title)}</text>'
            f'{rows}')


def svg() -> str:
    parts = [f'<rect width="{W}" height="{H}" fill="#cfe0f2"/>',
             f'<circle cx="{W - 120}" cy="110" r="190" fill="#bcd3ec"/>',
             f'<circle cx="90" cy="{H - 40}" r="160" fill="#bcd3ec"/>',
             '<text x="60" y="110" font-size="74" font-weight="700" fill="#0f2747" letter-spacing="2">PROJECT ROADMAP</text>',
             '<text x="64" y="150" font-size="26" font-style="italic" fill="#0f2747">IntelliDocs, 2026–2027</text>',
             road()]
    for year, title, items, x, y, side in STOPS:
        parts.append(box(x, y, title, items, side))
    for year, title, items, x, y, side in STOPS:
        parts.append(pin(x, y, year))
    body = "".join(parts)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" '
            f'font-family="Times New Roman, serif">{body}</svg>')


def main() -> None:
    content = svg()
    (HERE / "roadmap.svg").write_text(content, encoding="utf-8")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, channel="chrome")
        page = browser.new_context(device_scale_factor=3).new_page()
        page.set_content(f'<html><body style="margin:0">{content}</body></html>')
        page.evaluate("document.fonts.ready.then(() => true)")
        page.locator("svg").screenshot(path=str(HERE / "roadmap.png"))
        browser.close()
    print("wrote roadmap.svg and roadmap.png")


if __name__ == "__main__":
    main()
