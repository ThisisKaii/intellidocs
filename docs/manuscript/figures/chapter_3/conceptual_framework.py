"""Conceptual Framework of IntelliDocs (Figure 1), input-process-output, in the manuscript's black and white style.

usage: ml/venv/Scripts/python docs/manuscript/figures/chapter_3/conceptual_framework.py [--scale 4]

Redrawn after the oral defense: the "User Outcomes & Productivity Benefits" box is gone (the panel found it
biased), and behavioral tracking logs formatting actions, not keystrokes. Each process box keeps the
Chapter II studies that support it.
"""

from __future__ import annotations

import argparse
from html import escape
from pathlib import Path

HERE = Path(__file__).resolve().parent
FONT = "'Times New Roman', Times, serif"

PROCESS = [
    ("Natural Language Command Interface", "(Raheja et al., 2023; Mathur et al., 2023; Suri et al., 2024)"),
    ("Behavioral Tracking & Feature Extraction", "(Salemi et al., 2024; Huang et al., 2022)"),
    ("Machine Learning Prediction Engine", "(Singh et al., 2023; Wang et al., 2023)"),
    ("User Transparency & Suggestion Presentation", "(Rechkemmer & Yin, 2022)"),
    ("Automated Formatting Application", "(approved suggestions are applied to the document)"),
]
LOOP = ("Continuous Improvement & System Learning", "(Salemi et al., 2024; Wang et al., 2023)")


def text(x, y, s, size=15, weight="normal", italic=False, anchor="middle"):
    style = ' font-style="italic"' if italic else ""
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-family="{FONT}" font-size="{size}" font-weight="{weight}"{style} '
            f'text-anchor="{anchor}" dominant-baseline="central">{escape(s)}</text>')


def rect(x, y, w, h, width=1.6, dashed=False, rx=0):
    dash = ' stroke-dasharray="8 6"' if dashed else ""
    return f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" fill="#fff" stroke="#000" stroke-width="{width}"{dash}/>'


def arrow(points, dashed=False):
    pts = " ".join(f"{x:.1f},{y:.1f}" for x, y in points)
    dash = ' stroke-dasharray="8 6"' if dashed else ""
    return f'<polyline points="{pts}" fill="none" stroke="#000" stroke-width="1.8"{dash} marker-end="url(#head)"/>'


def build() -> tuple[str, int, int]:
    out: list[str] = []
    W, H = 1500, 900
    # Column frames
    in_x, in_w = 30, 300
    pr_x, pr_w = 380, 700
    out_x, out_w = 1130, 340
    top, bottom = 30, 860

    # Input
    in_y, in_h = 330, 150
    out.append(rect(in_x, in_y, in_w, in_h, 2))
    out.append(text(in_x + in_w / 2, in_y + 38, "Document Content &", 16, "bold"))
    out.append(text(in_x + in_w / 2, in_y + 60, "User Interactions", 16, "bold"))
    out.append(text(in_x + in_w / 2, in_y + 92, "(Raheja et al., 2023; Mathur et al.,", 13, italic=True))
    out.append(text(in_x + in_w / 2, in_y + 112, "2023; Suri et al., 2024)", 13, italic=True))
    out.append(text(in_x + in_w / 2, in_y - 24, "INPUT", 18, "bold"))

    # Process boxes
    bx, bw, bh, gap = pr_x + 150, pr_w - 200, 78, 28
    y = top + 70
    centers = []
    for title, cite in PROCESS:
        out.append(rect(bx, y, bw, bh, 1.8))
        out.append(text(bx + bw / 2, y + 28, title, 16, "bold"))
        out.append(text(bx + bw / 2, y + 54, cite, 13, italic=True))
        centers.append(y + bh / 2)
        y += bh + gap
    for i in range(len(PROCESS) - 1):
        a = top + 70 + i * (bh + gap) + bh
        out.append(arrow([(bx + bw / 2, a), (bx + bw / 2, a + gap)]))
    # Feedback loop
    loop_y = y + 20
    out.append(rect(bx, loop_y, bw, bh, 1.8, dashed=True))
    out.append(text(bx + bw / 2, loop_y + 28, LOOP[0], 16, "bold"))
    out.append(text(bx + bw / 2, loop_y + 54, LOOP[1], 13, italic=True))
    # loop feeds the prediction engine (third box) on the left side
    engine_y = centers[2]
    out.append(arrow([(bx, loop_y + bh / 2), (bx - 40, loop_y + bh / 2), (bx - 40, engine_y), (bx, engine_y)], dashed=True))
    mid = (loop_y + bh / 2 + centers[3]) / 2
    out.append(text(pr_x + 14, mid, "retrain the", 12.5, italic=True, anchor="start"))
    out.append(text(pr_x + 14, mid + 16, "per-user model", 12.5, italic=True, anchor="start"))
    # The process frame, sized to what it holds
    frame_bottom = loop_y + bh + 34
    out.insert(0, text(pr_x + pr_w / 2, top + 28, "INTELLIDOCS CORE PROCESSING", 18, "bold"))
    out.insert(0, rect(pr_x, top, pr_w, frame_bottom - top, 2, dashed=True))

    # Input -> process
    out.append(arrow([(in_x + in_w, in_y + in_h / 2), (bx, in_y + in_h / 2)]))

    # Output
    out.append(text(out_x + out_w / 2, 250 - 24, "OUTPUT", 18, "bold"))
    sys_y, sys_h = 250, 120
    out.append(rect(out_x, sys_y, out_w, sys_h, 2))
    out.append(text(out_x + out_w / 2, sys_y + 46, "THE INTELLIDOCS", 17, "bold"))
    out.append(text(out_x + out_w / 2, sys_y + 70, "SYSTEM", 17, "bold"))
    doc_y, doc_h = 450, 150
    out.append(rect(out_x + 70, doc_y, out_w - 140, doc_h, 2))
    for k in range(5):
        lx = out_x + 100
        out.append(f'<line x1="{lx}" y1="{doc_y + 30 + k * 20}" x2="{out_x + out_w - 100}" y2="{doc_y + 30 + k * 20}" stroke="#000" stroke-width="1.2"/>')
    out.append(text(out_x + out_w / 2, doc_y + doc_h + 26, "FINAL DOCUMENT", 16, "bold"))
    out.append(arrow([(out_x + out_w / 2, sys_y + sys_h), (out_x + out_w / 2, doc_y)]))
    # Automated formatting -> system
    af_y = centers[4]
    out.append(arrow([(bx + bw, af_y), (out_x - 20, af_y), (out_x - 20, sys_y + sys_h / 2), (out_x, sys_y + sys_h / 2)]))
    # User feedback from the output back to the learning loop
    fb_y = loop_y + bh / 2
    out.append(arrow([(out_x + out_w / 2, doc_y + doc_h + 46), (out_x + out_w / 2, fb_y), (bx + bw, fb_y)], dashed=True))
    out.append(text(out_x + out_w / 2 + 10, fb_y - 30, "User feedback", 13.5, "bold", anchor="start"))
    out.append(text(out_x + out_w / 2 + 10, fb_y - 12, "(accept / reject)", 13, italic=True, anchor="start"))
    return "".join(out), W, int(frame_bottom + 30)


def render_svg() -> str:
    body, w, h = build()
    defs = ('<defs><marker id="head" viewBox="0 0 10 10" refX="9.5" refY="5" markerWidth="8" markerHeight="8" orient="auto">'
            '<path d="M0,0 L10,5 L0,10 z" fill="#000"/></marker></defs>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">'
            f'<rect width="100%" height="100%" fill="#fff"/>{defs}{body}</svg>')


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--scale", type=float, default=4.0)
    args = parser.parse_args()
    svg = render_svg()
    (HERE / "conceptual_framework.svg").write_text(svg, encoding="utf-8")
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, channel="chrome")
        page = browser.new_context(device_scale_factor=args.scale).new_page()
        page.set_content(f'<html><body style="margin:0;background:#fff">{svg}</body></html>')
        page.evaluate("document.fonts.ready.then(() => true)")
        page.locator("svg").screenshot(path=str(HERE / "conceptual_framework.png"))
        browser.close()
    print("wrote conceptual_framework.svg and .png")


if __name__ == "__main__":
    main()
