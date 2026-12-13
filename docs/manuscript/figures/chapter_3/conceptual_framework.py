"""Conceptual Framework of IntelliDocs (Figure 1), input-process-output, in the manuscript's black and white style.

usage: ml/venv/Scripts/python docs/manuscript/figures/chapter_3/conceptual_framework.py [--scale 4]

Redrawn after the oral defense: the "User Outcomes & Productivity Benefits" box is gone (the panel found it
biased), and behavioral tracking logs formatting actions, not keystrokes. Each process box keeps the
Chapter II studies that support it. Two lanes, as the system works: suggestions learned from the user's
formatting actions, and typed commands, both ending in the application of the formatting; accepting or rejecting
a suggestion is the feedback that retrains the user's model.
"""

from __future__ import annotations

import argparse
from html import escape
from pathlib import Path

HERE = Path(__file__).resolve().parent
FONT = "'Times New Roman', Times, serif"

# Every process box is a Chapter II study's idea, with the studies that support it.
COMMAND = ("Natural Language Command Interface", "(Raheja et al., 2023; Mathur et al., 2023; Suri et al., 2024)")
TRACKING = ("Behavioral Tracking & Feature Extraction", "(Salemi et al., 2024; Huang et al., 2022)")
ENGINE = ("Machine Learning Prediction Engine", "(Singh et al., 2023; Wang et al., 2024)")
SUGGEST = ("User Transparency & Suggestion Presentation", "(Rechkemmer & Yin, 2022)")
APPLY = ("Automated Formatting Application", "(accepted suggestions and confirmed commands are applied to the document)")
LOOP = ("Continuous Improvement", "& System Learning", "(Salemi et al., 2024;", "Wang et al., 2024)")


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


def box(out, x, y, w, h, title, cite, dashed=False):
    out.append(rect(x, y, w, h, 1.8, dashed=dashed))
    out.append(text(x + w / 2, y + h / 2 - 10, title, 16, "bold"))
    out.append(text(x + w / 2, y + h / 2 + 16, cite, 13, italic=True))


def build() -> tuple[str, int, int]:
    """Input at the top; in the middle the two ways formatting reaches a document (the suggestions learned from
    the user's behavior, and typed commands), both ending in its application; the formatted document at the
    bottom. Accepting or rejecting a suggestion is the feedback that retrains the user's prediction model.
    Top to bottom, so it fills the width of a portrait page with readable text (side by side it was a strip)."""
    out: list[str] = []
    W = 1000
    a_x, a_w = 60, 390             # the suggestion lane
    b_x, b_w = 550, 390            # the command lane
    bh, gap = 92, 46

    # Input
    in_w, in_h = 460, 112
    in_x, in_y = (W - in_w) / 2, 54
    out.append(text(W / 2, in_y - 26, "INPUT", 18, "bold"))
    out.append(rect(in_x, in_y, in_w, in_h, 2))
    out.append(text(W / 2, in_y + 36, "Document Content & User Interactions", 16, "bold"))
    out.append(text(W / 2, in_y + 66, "(formatting actions and typed commands)", 13, italic=True))

    # Core processing frame
    pr_x, pr_w = 30, W - 60
    top = in_y + in_h + 60
    rows = [top + 92 + i * (bh + gap) for i in range(4)]
    center = lambda i: rows[i] + bh / 2
    out.append(text(W / 2, top + 30, "INTELLIDOCS CORE PROCESSING", 18, "bold"))
    out.append(text(a_x + a_w / 2 - 10, top + 66, "Formatting suggestions", 14, italic=True, anchor="end"))
    out.append(text(b_x + 130 + 10, top + 66, "Formatting commands", 14, italic=True, anchor="start"))

    # Input -> both lanes
    split_y = in_y + in_h + 30
    lane_a, lane_b = a_x + a_w / 2, b_x + 130
    out.append(arrow([(W / 2, in_y + in_h), (W / 2, split_y)]))
    out.append(f'<line x1="{lane_a}" y1="{split_y}" x2="{lane_b}" y2="{split_y}" stroke="#000" stroke-width="1.8"/>')
    out.append(arrow([(lane_a, split_y), (lane_a, rows[0])]))
    out.append(arrow([(lane_b, split_y), (lane_b, rows[0])]))

    # Suggestion lane: tracking -> prediction -> suggestion shown with its confidence
    box(out, a_x, rows[0], a_w, bh, *TRACKING)
    box(out, a_x, rows[1], a_w, bh, *ENGINE)
    box(out, a_x, rows[2], a_w, bh, *SUGGEST)
    out.append(arrow([(lane_a, rows[0] + bh), (lane_a, rows[1])]))
    out.append(arrow([(lane_a, rows[1] + bh), (lane_a, rows[2])]))

    # Command lane: the typed command goes to its application once confirmed
    box(out, b_x, rows[0], b_w, bh, *COMMAND)
    cmd_x = b_x + b_w - 36
    out.append(arrow([(cmd_x, rows[0] + bh), (cmd_x, rows[3])]))
    out.append(text(cmd_x - 8, rows[3] - gap / 2 + 4, "confirmed", 13, italic=True, anchor="end"))

    # Both end in the application of the formatting
    box(out, a_x, rows[3], b_x + b_w - a_x, bh, *APPLY)
    out.append(arrow([(lane_a, rows[2] + bh), (lane_a, rows[3])]))
    out.append(text(lane_a + 8, rows[2] + bh + gap / 2 + 4, "accepted", 13, italic=True, anchor="start"))

    # The feedback loop, between the lanes: accept or reject in, a retrained per-user model out
    lp_x, lp_w = b_x, b_w - 84
    lp_y, lp_h = rows[1], rows[2] + bh - rows[1]
    out.append(rect(lp_x, lp_y, lp_w, lp_h, 1.8, dashed=True))
    for k, (line, size, weight, italic) in enumerate([(LOOP[0], 16, "bold", False), (LOOP[1], 16, "bold", False),
                                                      (LOOP[2], 13, "normal", True), (LOOP[3], 13, "normal", True)]):
        out.append(text(lp_x + lp_w / 2, lp_y + lp_h / 2 - 34 + k * 22 + (8 if k > 1 else 0), line, size, weight, italic=italic))
    mid_x = (a_x + a_w + lp_x) / 2
    out.append(arrow([(a_x + a_w, center(2)), (lp_x, center(2))], dashed=True))
    out.append(text(mid_x, center(2) - 22, "accept /", 12.5, italic=True))
    out.append(text(mid_x, center(2) - 8, "reject", 12.5, italic=True))
    out.append(arrow([(lp_x, center(1)), (a_x + a_w, center(1))], dashed=True))
    out.append(text(mid_x, center(1) - 10, "retrain", 12.5, italic=True))

    frame_bottom = rows[3] + bh + 30
    out.insert(0, rect(pr_x, top, pr_w, frame_bottom - top, 2, dashed=True))

    # Output: the formatted document
    doc_w, doc_h = 150, 160
    dx, dy = (W - doc_w) / 2, frame_bottom + 74
    out.append(arrow([(W / 2, rows[3] + bh), (W / 2, dy)]))
    out.append(text(W / 2 + 14, frame_bottom + 34, "OUTPUT", 18, "bold", anchor="start"))
    out.append(rect(dx, dy, doc_w, doc_h, 2))
    for k in range(5):
        y = dy + 32 + k * 24
        out.append(f'<line x1="{dx + 24}" y1="{y}" x2="{dx + doc_w - 24}" y2="{y}" stroke="#000" stroke-width="1.2"/>')
    out.append(text(W / 2, dy + doc_h + 26, "FORMATTED DOCUMENT", 16, "bold"))
    return "".join(out), W, int(dy + doc_h + 50)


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
