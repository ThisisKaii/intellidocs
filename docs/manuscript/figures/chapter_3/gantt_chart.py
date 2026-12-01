"""Gantt chart of project activities (Figure 16), redrawn sharp from the manuscript's original table.

usage: ml/venv/Scripts/python docs/manuscript/figures/chapter_3/gantt_chart.py [--scale 4]

The panel found the old figure blurred (a 912 x 807 picture). Same tasks, leads, dates and colours; each
bar is computed from its dates (week 1 = days 1-7, week 2 = 8-14, week 3 = 15-21, week 4 = 22 onward).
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
    ("1.1", "Identifying Team Roles", "All Members", "01-May-25", "02-May-25"),
    ("1.2", "Group Brainstorming", "All Members", "03-May-25", "05-May-25"),
    ("1.3", "Proposal/Title Hearing", "All Members", "07-May-25", "07-May-25"),
    ("2", "PLANNING PHASE"),
    ("2.1", "Plotting of Project Timelines and Milestone", "Project Manager", "15-May-25", "17-May-25"),
    ("2.2", "Formulating Survey and Questionnaire", "All Members", "18-May-25", "22-May-25"),
    ("2.3", "Process for Transmittal Letter for Approval", "Project Manager", "23-May-25", "25-May-25"),
    ("2.4", "Explaining the Study's Purpose", "Hustler", "26-May-25", "28-May-25"),
    ("2.5", "Identifying the Project Functionalities", "Hacker", "29-May-25", "31-May-25"),
    ("2.6", "Defining Study Objectives", "Project Manager", "01-Jun-25", "03-Jun-25"),
    ("2.7", "Outlining Scope and Limitations", "Project Manager", "04-Jun-25", "06-Jun-25"),
    ("2.8", "Highlighting the Study's Significance", "Hipster", "07-Jun-25", "09-Jun-25"),
    ("2.9", "Designing Program Workflow", "Project Manager", "10-Jun-25", "12-Jun-25"),
    ("2.10", "Creating Validation Board", "Hustler", "13-Jun-25", "14-Jun-25"),
    ("2.11", "Creating Business Roadmap", "Hustler", "15-Jun-25", "17-Jun-25"),
    ("2.12", "Clarifying Key Terms", "Hipster", "18-Jun-25", "18-Jun-25"),
    ("2.13", "Updating the Documentation", "Project Manager", "15-May-25", "18-Jun-25"),
    ("3", "DESIGNING PHASE"),
    ("3.1", "Reviewing Related Literature", "Hustler", "21-Jun-25", "26-Jun-25"),
    ("3.2", "Examining Related Studies", "Hustler", "27-Jun-25", "30-Jun-25"),
    ("3.3", "Developing Conceptual Framework", "Hipster", "01-Jul-25", "04-Jul-25"),
    ("3.4", "Creating a Comparative Matrix", "Hustler", "05-Jul-25", "07-Jul-25"),
    ("3.5", "Constructing the Gantt Chart", "Project Manager", "08-Jul-25", "10-Jul-25"),
    ("3.6", "Designing the Database", "Hacker", "11-Jul-25", "16-Jul-25"),
    ("3.7", "Creating Entity-Relationship Diagram", "Hacker", "17-Jul-25", "21-Jul-25"),
    ("3.8", "Compiling the Data Dictionary", "Hacker", "22-Jul-25", "24-Jul-25"),
    ("3.9", "Conducting the Survey", "Project Manager", "25-Jul-25", "01-Aug-25"),
    ("3.10", "Updating the Documentation", "Project Manager", "21-Jun-25", "01-Aug-25"),
    ("4", "DEVELOPMENT PHASE"),
    ("4.1", "Developing the Technology Stack", "Hacker", "16-Aug-25", "20-Aug-25"),
    ("4.2", "Defining Software Specifications", "Hacker", "21-Aug-25", "24-Aug-25"),
    ("4.3", "Defining Hardware Specifications", "Project Manager", "25-Aug-25", "27-Aug-25"),
    ("4.4", "Specifying Program Requirements", "Project Manager", "28-Aug-25", "30-Aug-25"),
    ("4.5", "Creating Wireframes", "Hipster", "31-Aug-25", "05-Sep-25"),
    ("4.6", "Updating the Documentation", "Project Manager", "16-Aug-25", "05-Sep-25"),
    ("5", "TESTING PHASE"),
    ("5.1", "Unit Testing", "All Members", "16-Sep-25", "20-Sep-25"),
    ("5.2", "Integration Testing", "All Members", "21-Sep-25", "25-Sep-25"),
    ("5.3", "Alpha Testing", "All Members", "26-Sep-25", "29-Sep-25"),
    ("5.4", "Acceptance Testing", "All Members", "30-Sep-25", "03-Oct-25"),
    ("5.5", "Network Testing", "All Members", "04-Oct-25", "06-Oct-25"),
    ("5.6", "Bug Testing", "All Members", "07-Oct-25", "08-Oct-25"),
    ("5.7", "Program Debugging", "Hacker", "09-Oct-25", "10-Oct-25"),
    ("5.8", "Updating the Documentation", "Project Manager", "16-Sep-25", "10-Oct-25"),
    ("6", "EVALUATION PHASE"),
    ("6.1", "Finalizing System", "Project Manager", "11-Oct-25", "20-Oct-25"),
    ("6.2", "Implementing of Revisions", "Project Manager", "21-Oct-25", "05-Nov-25"),
    ("6.3", "Checking System Requirements", "Project Manager", "06-Nov-25", "10-Dec-25"),
]


def parse(s: str) -> date:
    d, m, y = s.split("-")
    return date(2000 + int(y), M[m], int(d))


def week_index(d: date) -> int:
    """0-based column: 4 week columns per month starting in May."""
    w = min(3, (d.day - 1) // 7)
    return (d.month - 5) * 4 + w


def render_html() -> str:
    GREEN, BLUE, BAR, GREY = "#70ad47", "#b4c7e7", "#ffff00", "#f2f2f2"
    cell = 'border:1px solid #000;padding:2px 5px;white-space:nowrap;'
    wk = 'border:1px solid #000;width:15px;padding:0;'
    head1 = (f'<tr><th rowspan="2" style="{cell}background:{GREEN};">Task ID</th><th rowspan="2" style="{cell}background:{GREEN};text-align:left">Tasks</th>'
             f'<th rowspan="2" style="{cell}background:{GREEN};text-align:left">Lead</th><th rowspan="2" style="{cell}background:{GREEN}">Start Date</th>'
             f'<th rowspan="2" style="{cell}background:{GREEN}">End Date</th>'
             + "".join(f'<th colspan="4" style="{cell}background:{GREEN};text-align:center">{m}</th>' for m in MONTHS) + '</tr>')
    head2 = '<tr>' + "".join(f'<th style="{wk}background:{GREEN};font-weight:normal;text-align:center">{i}</th>' for _ in MONTHS for i in range(1, 5)) + '</tr>'
    body = []
    for row in ROWS:
        if len(row) == 2:
            tid, name = row
            body.append(f'<tr><td style="{cell}background:{BLUE};text-align:right">{tid}</td><td style="{cell}background:{BLUE}">{escape(name)}</td>'
                        f'<td style="{cell}background:{BLUE}"></td><td style="{cell}background:{BLUE}"></td><td style="{cell}background:{BLUE}"></td>'
                        + "".join(f'<td style="{wk}background:{BLUE}"></td>' for _ in range(32)) + '</tr>')
            continue
        tid, name, lead, start, end = row
        a, b = week_index(parse(start)), week_index(parse(end))
        weeks = "".join(f'<td style="{wk}background:{BAR if a <= i <= b else "#fff"}"></td>' for i in range(32))
        body.append(f'<tr><td style="{cell}background:{BLUE};text-align:right">{tid}</td><td style="{cell}background:{GREY}">{escape(name)}</td>'
                    f'<td style="{cell}">{escape(lead)}</td><td style="{cell}text-align:right">{start}</td><td style="{cell}text-align:right">{end}</td>{weeks}</tr>')
    return (f'<table id="g" style="border-collapse:collapse;font-family:\'Times New Roman\',Times,serif;font-size:13px;background:#fff">'
            f'{head1}{head2}{"".join(body)}</table>')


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
