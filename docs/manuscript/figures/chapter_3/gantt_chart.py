"""Gantt chart of project activities, from the team's workbook IntelliDocs_Gantt_Chart-v7.xlsx
(May 4 - December 4, 2026).

usage: ml/venv/Scripts/python docs/manuscript/figures/chapter_3/gantt_chart.py [--scale 4]

Drawn sharp (the panel found the old picture blurred), with the workbook's tasks, leads and dates, in the
layout of the panel's reference chart: each task's first week is the target (yellow), the weeks between are in
progress (green) and its last week is done (blue), with a legend below. Each bar is computed from its dates
(week 1 = days 1-7, week 2 = 8-14, week 3 = 15-21, week 4 = 22 onward).
"""

from __future__ import annotations

import argparse
from datetime import date
from html import escape
from pathlib import Path

HERE = Path(__file__).resolve().parent
MONTHS = ["MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]
M = {"May": 5, "Jun": 6, "Jul": 7, "Aug": 8, "Sep": 9, "Oct": 10, "Nov": 11, "Dec": 12}

ROWS = [
    ("1", "MEETING PHASE"),
    ("1.1", "Group Charter", "Project Manager", "04-May-26", "07-May-26"),
    ("1.2", "Initial Group Meeting and Brainstorming", "All Members", "04-May-26", "15-May-26"),
    ("2", "PLANNING CONCEPT INITIATION PHASE"),
    ("2.1", "Designing Business Model Canvas", "Hipster", "29-May-26", "31-May-26"),
    ("2.2", "Designing Program Workflow", "Hipster", "01-Jun-26", "01-Jul-26"),
    ("2.3", "Creating Validation Board", "Hipster", "18-Jun-26", "19-Jun-26"),
    ("2.4", "Designing Business Road Map", "Hustler", "16-Jun-26", "16-Jun-26"),
    ("2.5", "Creating Comparative Matrix", "All Members", "15-Jun-26", "19-Jun-26"),
    ("2.6", "Designing Functional Decomposition Diagram", "Hustler", "15-Jun-26", "19-Jun-26"),
    ("2.7", "Designing Gantt Chart", "All Members", "15-Jun-26", "17-Jun-26"),
    ("3", "ANALYSIS DESIGN PHASE"),
    ("3.1", "Formulate Survey Questionnaires", "Hustler", "29-Jun-26", "01-Jul-26"),
    ("3.2", "Conducting Data Gathering", "All Members", "01-Jul-26", "07-Aug-26"),
    ("3.3", "Creating Use Case Diagram", "Hacker", "29-Jun-26", "03-Jul-26"),
    ("3.4", "Designing Storyboard", "Hipster", "28-Jun-26", "03-Jul-26"),
    ("3.5", "AI & Database Design"),
    ("3.5.1", "Creating Entity-Relationship Diagram", "Project Manager", "01-Jul-26", "02-Jul-26"),
    ("3.5.2", "Designing Formatting Style Models", "Hacker", "02-Jul-26", "02-Jul-26"),
    ("3.6", "Interface Design"),
    ("3.6.1", "Wireframing Document Editor", "Project Manager", "01-Jul-26", "03-Jul-26"),
    ("3.6.2", "High-Fidelity Prototype in Figma", "Project Manager", "04-Jul-26", "05-Jul-26"),
    ("4", "DEVELOPMENT/CONSTRUCTION/BUILD PHASE"),
    ("4.1", "Designing Technology Stack Diagram", "Hacker", "06-Jul-26", "03-Aug-26"),
    ("4.2", "Creating Software Specification", "Hacker", "08-Jul-26", "04-Aug-26"),
    ("4.3", "Creating Hardware Specification", "Hacker", "06-Jul-26", "05-Aug-26"),
    ("4.4", "Program Specification"),
    ("4.4.1", "Training Formatting Style Models", "Hacker", "06-Jul-26", "06-Nov-26"),
    ("4.5", "System Development", "Hacker", "14-Jun-26", "18-Sep-26"),
    ("5", "TESTING/QUALITY ASSURANCE PHASE"),
    ("5.1", "Unit Testing", "All Members", "28-Sep-26", "07-Oct-26"),
    ("5.2", "Integration Testing", "All Members", "05-Oct-26", "16-Oct-26"),
    ("5.3", "Alpha Testing", "All Members", "12-Oct-26", "23-Oct-26"),
    ("5.4", "Acceptance Testing", "All Members", "19-Oct-26", "30-Oct-26"),
    ("6", "EVALUATION PHASE"),
    ("6.1", "System Functionality Assessment", "Project Manager", "02-Nov-26", "13-Nov-26"),
    ("6.2", "Perform Necessary Revisions", "Hacker", "02-Nov-26", "20-Nov-26"),
    ("6.3", "Creating User Guide", "All Members", "09-Nov-26", "27-Nov-26"),
    ("6.4", "Designing Installation Guide", "All Members", "16-Nov-26", "04-Dec-26"),
]


def parse(s: str) -> date:
    d, m, y = s.split("-")
    return date(2000 + int(y), M[m], int(d))


def week_index(d: date) -> int:
    """0-based column: 4 week columns per month starting in May."""
    w = min(3, (d.day - 1) // 7)
    return (d.month - 5) * 4 + w


# Colours of the panel's reference chart: cyan header, light-blue phase rows, and the three task states.
HEAD, PHASE = "#00b0f0", "#b4c6e7"
TARGET, PROGRESS, DONE = "#ffff00", "#92d050", "#0070c0"
LEGEND = [("Target", TARGET), ("In Progress", PROGRESS), ("Done", DONE)]


def week_colour(i: int, a: int, b: int) -> str:
    """A task's weeks: its first week is the target, the weeks between are in progress, its last week is done.
    A one-week task is done in that week. Every task of the project is finished (December 2026)."""
    if i < a or i > b:
        return "#fff"
    if a == b or i == b:
        return DONE
    return TARGET if i == a else PROGRESS


def render_html() -> str:
    cell = 'border:1px solid #000;padding:2px 5px;white-space:nowrap;'
    wk = 'border:1px solid #000;width:15px;padding:0;'
    th = f'{cell}background:{HEAD};color:#fff;font-weight:700;'
    head1 = (f'<tr><th rowspan="2" style="{th}">Task ID</th><th rowspan="2" style="{th}">Tasks</th>'
             f'<th rowspan="2" style="{th}">Lead</th><th rowspan="2" style="{th}">Start Date</th>'
             f'<th rowspan="2" style="{th}">End Date</th>'
             + "".join(f'<th colspan="4" style="{th}text-align:center">{m}</th>' for m in MONTHS) + '</tr>')
    head2 = '<tr>' + "".join(f'<th style="{wk}background:#fff;font-weight:700;text-align:center">{i}</th>' for _ in MONTHS for i in range(1, 5)) + '</tr>'
    body = []
    for row in ROWS:
        if len(row) == 2:
            tid, name = row
            body.append(f'<tr><td style="{cell}background:{PHASE};text-align:right;font-weight:700">{tid}</td>'
                        f'<td style="{cell}background:{PHASE};font-weight:700">{escape(name)}</td>'
                        f'<td style="{cell}background:{PHASE}"></td><td style="{cell}background:{PHASE}"></td><td style="{cell}background:{PHASE}"></td>'
                        + "".join(f'<td style="{wk}background:{PHASE}"></td>' for _ in range(32)) + '</tr>')
            continue
        tid, name, lead, start, end = row
        a, b = week_index(parse(start)), week_index(parse(end))
        weeks = "".join(f'<td style="{wk}background:{week_colour(i, a, b)}"></td>' for i in range(32))
        body.append(f'<tr><td style="{cell}text-align:right">{tid}</td><td style="{cell}">{escape(name)}</td>'
                    f'<td style="{cell}">{escape(lead)}</td><td style="{cell}text-align:center">{start}</td>'
                    f'<td style="{cell}text-align:center">{end}</td>{weeks}</tr>')
    legend = (f'<table style="border-collapse:collapse;margin:14px 0 0 40px;font-size:13px">'
              f'<tr><td style="{cell}background:{PHASE};font-weight:700;width:180px">LEGENDS:</td><td style="{cell}background:{PHASE};width:150px"></td></tr>'
              + "".join(f'<tr><td style="{cell}">{label}</td><td style="{cell}background:{colour}"></td></tr>' for label, colour in LEGEND)
              + '</table>')
    return (f'<div id="g" style="display:inline-block;background:#fff;font-family:\'Times New Roman\',Times,serif;font-size:13px">'
            f'<table style="border-collapse:collapse">{head1}{head2}{"".join(body)}</table>{legend}</div>')


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--scale", type=float, default=4.0)
    args = parser.parse_args()
    html = render_html()
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, channel="chrome")
        page = browser.new_context(device_scale_factor=args.scale).new_page()
        page.set_content(f'<html><body style="margin:0;padding:6px;background:#fff">{html}</body></html>')
        page.evaluate("document.fonts.ready.then(() => true)")
        page.locator("#g").screenshot(path=str(HERE / "gantt_chart.png"))
        browser.close()
    print("wrote gantt_chart.png")


if __name__ == "__main__":
    main()
