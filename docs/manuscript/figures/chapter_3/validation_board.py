"""Validation Board of IntelliDocs, drawn sharp (the panel found the old picture blurred).

usage: ml/venv/Scripts/python docs/manuscript/figures/chapter_3/validation_board.py [--scale 4]

Same board, same text: the customer, problem and solution hypotheses through four pivots, the design experiment,
riskiest assumption, method, minimum success criterion, and the invalidated and validated results.
"""

from __future__ import annotations

import argparse
from html import escape
from pathlib import Path

HERE = Path(__file__).resolve().parent

COLUMNS = ["Start", "1st Pivot", "2nd Pivot", "3rd Pivot", "4th Pivot"]
ROWS = {
    "Customer Hypothesis": [
        "UCLM Students need an intelligent tool to reduce repetitive document-formatting work.",
        "Users prefer automated formatting suggestions over manually applying repeated styles.",
        "Users value formatting recommendations personalized to their editing behavior.",
        "Academic users will adopt IntelliDocs when suggestions are transparent, controllable, and easy to reject.",
        "UCLM students will adopt IntelliDocs when formatting, grammar checks, and AI chat fit academic workflows.",
    ],
    "Problem Hypothesis": [
        "Manual formatting is time-consuming, repetitive, and prone to inconsistent results.",
        "Users experience difficulty maintaining consistent headings, spacing, lists, and document styles.",
        "Existing word processors do not sufficiently adapt to individual formatting habits.",
        "Users may be concerned about inaccurate predictions, behavioral tracking, privacy, and the cold-start period.",
        "Separate tools for formatting, grammar checking, and compliance cause rework under strict UCLM academic standards.",
    ],
    "Solution Hypothesis": [
        "IntelliDocs can provide behavioral learning, automated formatting, confidence-scored suggestions, and natural-language commands.",
        "Behavioral tracking and contextual feature extraction can support personalized formatting predictions.",
        "Users will accept suggestions when they can review, accept, reject, or manually override them.",
        "Natural-language bulk formatting can reduce cognitive load and improve document consistency.",
        "Preview-confirmed AI chat, inline grammar checks, feedback retraining, and auto-save with DOCX/Drive export ensure compliance.",
    ],
}
EXPERIMENT = [
    "Create and distribute a structured Google Form-based and Physical survey to UCLM students and instructors.",
    "Demonstrate the web-based document editor and explain its main functions.",
    "Test common formatting tasks, including headings, font styles, alignment, spacing, indentation, and lists.",
]
RISKIEST = "Students will constantly engage with chatbot"
METHOD = "Google Forms to gather and analyze the feedback on features."
CRITERION = "75% would find IntelliDocs helpful"
INVALIDATED = [
    "Generic automated formatting is enough without adapting to each user’s style.",
    "Users will apply AI formatting without reviewing, rejecting, or overriding it.",
    "Personalization works right away with no cold-start, accuracy, or privacy concern.",
    "Bulk NL commands alone replace grammar checks and academic compliance tools.",
]
VALIDATED = [
    "UCLM students need tools to cut repetitive manual formatting time.",
    "Students value formatting predictions tailored to their editing behavior.",
    "Confidence scores, previews, and manual overrides build user trust.",
    "Natural-language commands plus grammar and compliance tools ease academic work.",
]

YELLOW, DARK, GREY, LIGHT = "#fff23a", "#141414", "#6f6f6f", "#e6e6e6"
SANS = "Arial, Helvetica, sans-serif"
SERIF = "'Times New Roman', Times, serif"

# A running figure (exit-sign style), drawn here.
RUNNER = """<svg width="110" height="110" viewBox="0 0 100 100"><g fill="#fff" stroke="#fff" stroke-linecap="round" stroke-linejoin="round">
<circle cx="62" cy="14" r="9" stroke="none"/>
<path d="M56 28 L44 56" stroke-width="13" fill="none"/>
<path d="M54 32 L36 36 L28 48" stroke-width="7" fill="none"/>
<path d="M55 32 L68 44 L82 42" stroke-width="7" fill="none"/>
<path d="M44 56 L58 70 L54 92" stroke-width="8" fill="none"/>
<path d="M44 56 L34 74 L14 76" stroke-width="8" fill="none"/></g></svg>"""


def note(text: str, size: int = 15, pad: str = "14px 16px") -> str:
    return (f'<div style="background:{YELLOW};box-shadow:2px 3px 3px rgba(0,0,0,.35);padding:{pad};height:100%;'
            f'box-sizing:border-box;display:flex;align-items:center;font:{size}px/1.3 {SERIF};color:#111">{escape(text)}</div>')


def results(title: str, hint: str, notes: list[str]) -> str:
    cells = []
    for i in range(6):
        body = note(notes[i], 14, "10px 12px") if i < len(notes) else ""
        cells.append(f'<div style="position:relative;border:1px solid #bbb;background:#fff;padding:30px 8px 8px">'
                     f'<span style="position:absolute;top:6px;right:8px;background:#ccc;color:#555;font:700 14px {SANS};'
                     f'padding:2px 7px">{i + 1}</span>{body}</div>')
    return (f'<div style="background:#fff;border:2px solid #ccc;display:flex;flex-direction:column">'
            f'<div style="display:flex;align-items:center;gap:30px;padding:10px 14px;border-bottom:1px solid #bbb">'
            f'<span style="font:700 22px {SANS}">{title}</span><span style="font:10px/1.2 {SANS};color:#444;width:160px">{hint}</span></div>'
            f'<div style="flex:1;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:repeat(3,170px)">{"".join(cells)}</div></div>')


def render_html() -> str:
    th = f'background:{GREY};color:#fff;font:700 16px {SANS};padding:10px 16px'
    head = (f'<div style="{th};background:#555">Track Pivots</div>'
            + "".join(f'<div style="background:#fff;font:700 16px {SANS};color:#444;padding:10px 12px">{c}</div>' for c in COLUMNS))
    body = ""
    for label, notes in ROWS.items():
        body += f'<div style="{th};display:flex;align-items:center">{label}</div>'
        body += "".join(f'<div style="background:#fff;padding:6px 8px 8px">{note(n)}</div>' for n in notes)
    pivots = (f'<div style="display:grid;grid-template-columns:190px repeat(5,1fr);grid-template-rows:36px repeat(3,148px);'
              f'gap:3px;background:#bbb;border:2px solid #bbb">{head}{body}</div>')

    bullets = "".join(f'<li style="margin:0 0 30px">{escape(t)}</li>' for t in EXPERIMENT)
    experiment = (f'<div style="display:flex;flex-direction:column;background:#fff">'
                  f'<div style="{th};background:#555">Design Experiment</div>'
                  f'<div style="flex:1;padding:8px"><div style="background:{YELLOW};height:100%;box-shadow:2px 3px 3px rgba(0,0,0,.35);'
                  f'padding:28px 30px 10px 30px;box-sizing:border-box"><ul style="margin:0;padding-left:30px;font:23px/1.3 {SERIF};'
                  f'color:#111">{bullets}</ul></div></div></div>')

    def side(title: str, text: str, title_bg: str, h: int, centre: bool = False) -> str:
        style = "text-align:center;justify-content:center;" if centre else ""
        return (f'<div style="background:#fff;display:flex;flex-direction:column;height:{h}px">'
                f'<div style="background:{title_bg};font:700 16px/1.2 {SANS};color:#222;padding:10px 12px">{title}</div>'
                f'<div style="flex:1;padding:8px"><div style="background:{YELLOW};height:100%;box-shadow:2px 3px 3px rgba(0,0,0,.35);'
                f'display:flex;align-items:center;{style}padding:12px;box-sizing:border-box;font:15px/1.3 {SERIF}">{escape(text)}</div></div></div>')

    middle = (f'<div style="display:flex;flex-direction:column;gap:12px">'
              f'{side("Riskiest<br>Assumption", RISKIEST, "#f5ea2a", 215)}'
              f'{side("Method", METHOD, LIGHT, 160)}'
              f'{side("Minimum<br>Success<br>Criterion", CRITERION, LIGHT, 152, True)}</div>')
    arrow = (f'<div style="display:flex;flex-direction:column;align-items:center">'
             f'<div style="display:flex;align-items:center;width:100%"><div style="background:#8a8a8a;color:#fff;font:700 16px {SANS};'
             f'padding:16px 14px;flex:1">Results</div><div style="width:0;height:0;border-top:32px solid transparent;'
             f'border-bottom:32px solid transparent;border-left:44px solid #8a8a8a"></div></div>'
             f'<div style="margin-top:80px;text-align:center;color:#ffd21f;font:700 32px/1.35 {SANS}">GET<br>OUT<br>'
             f'<span style="font-size:20px">OF THE</span><br>BLDG</div><div style="margin-top:40px">{RUNNER}</div></div>')
    bottom = (f'<div style="display:grid;grid-template-columns:650px 232px 178px 1fr 1fr;gap:12px;margin-top:22px">'
              f'{experiment}{middle}{arrow}'
              f'{results("Invalidated", "If invalidated, pivot at least one Core Hypothesis", INVALIDATED)}'
              f'{results("Validated", "If validated, brainstorm and test the next Riskiest Assumption", VALIDATED)}</div>')

    title = (f'<div style="background:#fff;width:880px;margin:0 auto 18px;padding:20px 0;text-align:center;'
             f'font:700 30px {SERIF};color:#111">Validation Board of IntelliDocs</div>')
    footer = f'<div style="color:#fff;font:700 13px {SANS};margin-top:10px">www.ValidationBoard.com</div>'
    return (f'<div id="fig" style="background:{DARK};padding:14px 22px 10px;width:1960px;box-sizing:border-box">'
            f'{title}{pivots}{bottom}{footer}</div>')


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--scale", type=float, default=4.0)
    args = parser.parse_args()
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, channel="chrome")
        page = browser.new_context(device_scale_factor=args.scale, viewport={"width": 2000, "height": 1300}).new_page()
        page.set_content(f"<html><body style='margin:0'>{render_html()}</body></html>")
        page.evaluate("document.fonts.ready.then(() => true)")
        page.locator("#fig").screenshot(path=str(HERE / "validation_board.png"))
        browser.close()
    print("wrote validation_board.png")


if __name__ == "__main__":
    main()
