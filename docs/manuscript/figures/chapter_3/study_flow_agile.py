"""Flow of the Study (Input-Process-Output) and the Agile Methodology cycle, drawn sharp.

usage: ml/venv/Scripts/python docs/manuscript/figures/chapter_3/study_flow_agile.py [--scale 4]

The panel found both pictures blurred: the flow of the study was a low-resolution image, and the agile figure a
stock web picture (with a watermark). Both are redrawn here as HTML/SVG and rendered at print resolution. The
agile cycle shows the six phases the study followed (Chapter III, Agile Software Development Methodology).
"""

from __future__ import annotations

import argparse
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent
FONT = "'Times New Roman', Times, serif"

INPUT = [
    "Analyze existing document editing systems and formatting challenges.",
    "Integrate behavioral tracking, machine learning, and automation.",
    "Identify the most effective features for the proposed system.",
    "Evaluate the system's acceptability and effectiveness among users.",
]
PROCESS = ["Transmittal Letter", "Survey Questionnaire", "Agile Methodology", "Test Plan"]
OUTPUT_TITLE = "IntelliDocs: An Intelligent Document Editing System with Behavioral Learning and Automated Formatting"

PHASES = ["MEET", "PLAN", "DESIGN", "DEVELOP", "TEST", "EVALUATE"]
PHASE_COLOURS = ["#2ab7a9", "#f5b942", "#e8553f", "#a3245e", "#1f4e79", "#3a8fb7"]


def flow_html() -> str:
    box = ("display:flex;flex-direction:column;width:340px;min-height:330px;border:2px solid #1e7b34;"
           "border-radius:14px;overflow:hidden;background:#e3f2e1")
    head = "background:#1e7b34;color:#fff;font:700 30px Arial,Helvetica,sans-serif;text-align:center;padding:14px 0"
    body = f"padding:18px 20px;font:24px/1.4 {FONT};color:#111"
    arrow = "font:700 44px Arial,Helvetica,sans-serif;color:#111;align-self:center;padding:0 14px"
    li = "".join(f"<li style='margin:0 0 12px'>{t}</li>" for t in INPUT)
    pr = "".join(f"<li style='margin:0 0 16px'>{t}</li>" for t in PROCESS)
    return (
        f"<div id='fig' style='display:inline-flex;align-items:stretch;padding:10px;background:#fff'>"
        f"<div style='{box}'><div style='{head}'>INPUT</div><ul style='{body};margin:0;padding-left:38px'>{li}</ul></div>"
        f"<div style='{arrow}'>&#10140;</div>"
        f"<div style='{box}'><div style='{head}'>PROCESS</div><ul style='{body};margin:auto 0;padding-left:38px'>{pr}</ul></div>"
        f"<div style='{arrow}'>&#10140;</div>"
        f"<div style='{box}'><div style='{head}'>OUTPUT</div><div style='{body}'>"
        f"<div style='font:700 40px Arial,Helvetica,sans-serif;color:#13294b;text-align:center;margin:10px 0 18px'>IntelliDocs</div>"
        f"<div style='font-weight:700;font-size:25px'>{OUTPUT_TITLE}</div></div></div></div>"
    )


def agile_svg() -> str:
    cx, cy, r_out, r_in = 330, 330, 300, 170
    parts = []
    n = len(PHASES)
    gap = 1.2  # degrees between segments
    for i, (name, colour) in enumerate(zip(PHASES, PHASE_COLOURS)):
        a0 = math.radians(-90 + i * 360 / n + gap / 2)
        a1 = math.radians(-90 + (i + 1) * 360 / n - gap / 2)
        p = lambda r, a: (cx + r * math.cos(a), cy + r * math.sin(a))  # noqa: E731
        (x0, y0), (x1, y1) = p(r_out, a0), p(r_out, a1)
        (x2, y2), (x3, y3) = p(r_in, a1), p(r_in, a0)
        parts.append(
            f'<path d="M{x0:.1f},{y0:.1f} A{r_out},{r_out} 0 0 1 {x1:.1f},{y1:.1f} L{x2:.1f},{y2:.1f} '
            f'A{r_in},{r_in} 0 0 0 {x3:.1f},{y3:.1f} Z" fill="{colour}"/>'
        )
        mid = (a0 + a1) / 2
        tx, ty = p((r_out + r_in) / 2, mid)
        deg = math.degrees(mid) + 90
        if 90 < deg % 360 < 270:
            deg += 180
        parts.append(
            f'<text x="{tx:.1f}" y="{ty:.1f}" transform="rotate({deg:.1f} {tx:.1f} {ty:.1f})" text-anchor="middle" '
            f'dominant-baseline="middle" font-family="Arial,Helvetica,sans-serif" font-size="30" font-weight="700" '
            f'fill="#fff" letter-spacing="1">{name}</text>'
        )
    centre = (
        f'<circle cx="{cx}" cy="{cy}" r="{r_in - 12}" fill="#fff" stroke="#d0d7de" stroke-width="3"/>'
        f'<text x="{cx}" y="{cy - 34}" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="34" font-weight="700" fill="#13294b">Agile</text>'
        f'<text x="{cx}" y="{cy + 8}" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="27" fill="#13294b">Software</text>'
        f'<text x="{cx}" y="{cy + 42}" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="27" fill="#13294b">Development</text>'
        f'<text x="{cx}" y="{cy + 76}" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-size="27" fill="#13294b">Cycle</text>'
    )
    return f'<svg id="fig" xmlns="http://www.w3.org/2000/svg" width="660" height="660" viewBox="0 0 660 660" style="background:#fff">{"".join(parts)}{centre}</svg>'


def render(pw, html: str, out: Path, scale: float) -> None:
    browser = pw.chromium.launch(headless=True, channel="chrome")
    page = browser.new_context(device_scale_factor=scale).new_page()
    page.set_content(f"<html><body style='margin:0;padding:8px;background:#fff'>{html}</body></html>")
    page.evaluate("document.fonts.ready.then(() => true)")
    page.locator("#fig").screenshot(path=str(out))
    browser.close()
    print(f"wrote {out.name}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--scale", type=float, default=4.0)
    args = parser.parse_args()
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        render(pw, flow_html(), HERE / "flow_of_study.png", args.scale)
        render(pw, agile_svg(), HERE / "agile_methodology.png", args.scale)


if __name__ == "__main__":
    main()
