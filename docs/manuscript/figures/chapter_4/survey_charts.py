"""Chapter IV survey charts (Figures on the respondents' profile and the grand means), drawn as SVG
and rendered to PNG with Playwright, in the style of the original charts.
usage: python survey_charts.py STATS_JSON OUT_DIR"""
import json
import math
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

STATS = json.load(open(sys.argv[1], encoding='utf-8'))
OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
N = STATS['summary']['valid']

GREEN, SALMON, YELLOW, TEAL, GREY = '#A3C9A8', '#F4A38C', '#F6D28A', '#B6DFD2', '#E8E4DE'
EDGE = {GREEN: '#7FAE86', SALMON: '#E08468', YELLOW: '#E2B85E', TEAL: '#8CC3B1', GREY: '#CFC9C0'}
FONT = "'Segoe UI', Arial, sans-serif"


def esc(s):
    return s.replace('&', '&amp;').replace('<', '&lt;')


def donut(title, parts, colors):
    w, h = 840, 600
    cx, cy, r, ri = 275, 330, 205, 82
    out = [f'<text x="40" y="38" font-size="22" fill="#333">{esc(title)}</text>']
    total = sum(p['n'] for p in parts)
    a0 = math.pi * 0.70  # start lower-left, clockwise, as in the originals
    for p, col in zip(parts, colors):
        frac = p['n'] / total
        a1 = a0 + 2 * math.pi * frac
        large = 1 if frac > 0.5 else 0
        x0, y0 = cx + r * math.cos(a0), cy + r * math.sin(a0)
        x1, y1 = cx + r * math.cos(a1), cy + r * math.sin(a1)
        xi1, yi1 = cx + ri * math.cos(a1), cy + ri * math.sin(a1)
        xi0, yi0 = cx + ri * math.cos(a0), cy + ri * math.sin(a0)
        out.append(f'<path d="M{x0:.1f},{y0:.1f} A{r},{r} 0 {large} 1 {x1:.1f},{y1:.1f} L{xi1:.1f},{yi1:.1f} '
                   f'A{ri},{ri} 0 {large} 0 {xi0:.1f},{yi0:.1f} Z" fill="{col}" stroke="#fff" stroke-width="3"/>')
        a0 = a1
    out.append(f'<text x="{cx}" y="{cy + 7}" font-size="20" text-anchor="middle" fill="#333">N = {N}</text>')
    ly = cy - 14 * len(parts) + 10
    for i, (p, col) in enumerate(zip(parts, colors)):
        y = ly + i * 28
        out.append(f'<rect x="530" y="{y - 12}" width="26" height="12" fill="{col}"/>')
        out.append(f'<text x="570" y="{y}" font-size="17" fill="#333">{esc(p["label"])}: {p["n"]} ({p["pct"]:.2f}%)</text>')
    return w, h, out


def hbars(title, parts, color, xmax, step, xlabel='Number of Respondents', value=None, label_w=250):
    rowh = 62
    top, left = 70, label_w + 20
    w = 870
    plot_w = w - left - 40
    h = top + rowh * len(parts) + 70
    sx = plot_w / xmax
    out = [f'<text x="{w / 2}" y="34" font-size="21" text-anchor="middle" fill="#333">{esc(title)}</text>']
    base = top + rowh * len(parts)
    t = 0
    while t <= xmax + 1e-9:
        x = left + t * sx
        out.append(f'<line x1="{x:.1f}" y1="{top - 10}" x2="{x:.1f}" y2="{base}" stroke="#ddd" stroke-dasharray="5,5"/>')
        out.append(f'<line x1="{x:.1f}" y1="{base}" x2="{x:.1f}" y2="{base + 6}" stroke="#555"/>')
        lab = f'{t:g}'
        out.append(f'<text x="{x:.1f}" y="{base + 26}" font-size="16" text-anchor="middle" fill="#333">{lab}</text>')
        t += step
    out.append(f'<line x1="{left}" y1="{top - 10}" x2="{left}" y2="{base}" stroke="#999"/>')
    out.append(f'<line x1="{left}" y1="{base}" x2="{left + plot_w}" y2="{base}" stroke="#999"/>')
    for i, p in enumerate(parts):
        y = top + i * rowh + 10
        col = p.get('color', color)
        bw = p['n'] * sx
        out.append(f'<rect x="{left}" y="{y}" width="{bw:.1f}" height="{rowh - 22}" fill="{col}" stroke="{EDGE[col]}" stroke-width="1.5"/>')
        lines = p['label'].split('\n')
        for k, ln in enumerate(lines):
            yy = y + (rowh - 22) / 2 + 6 + (k - (len(lines) - 1) / 2) * 19
            out.append(f'<text x="{left - 14}" y="{yy:.1f}" font-size="16" text-anchor="end" fill="#333">{esc(ln)}</text>')
        out.append(f'<line x1="{left - 6}" y1="{y + (rowh - 22) / 2}" x2="{left}" y2="{y + (rowh - 22) / 2}" stroke="#555"/>')
        txt = value(p) if value else f'{p["n"]} ({p["pct"]:.2f}%)'
        out.append(f'<text x="{left + bw + 12:.1f}" y="{y + (rowh - 22) / 2 + 6}" font-size="15" fill="#333" '
                   f'paint-order="stroke" stroke="#fff" stroke-width="6">{esc(txt)}</text>')
    out.append(f'<text x="{left + plot_w / 2}" y="{base + 54}" font-size="16" text-anchor="middle" fill="#333">{esc(xlabel)}</text>')
    return w, h, out


def order(parts, labels):
    by = {p['label']: p for p in parts}
    return [by[l] for l in labels if l in by]


def nice_max(n, step):
    return step * (math.ceil(n * 1.25 / step))


P = STATS['profile']
charts = {}
charts['sex'] = donut(f'Sex Distribution of Respondents (N = {N})',
                      order(P['sex'], ['Male', 'Female', 'Prefer not to say']), [GREEN, SALMON, YELLOW])
age = order(P['age'], ['18–21', '22–25', '26–30', '31 and above'])
charts['age'] = hbars(f'Age Distribution of Respondents (N = {N})', age, SALMON, nice_max(max(p['n'] for p in age), 10), 10, label_w=110)
year = order(P['year'], ['First Year', 'Second Year', 'Third Year', 'Fourth Year'])
charts['year'] = hbars(f'Year Level of Respondents (N = {N})', year, GREEN,
                       nice_max(max(p['n'] for p in year), 10), 10, label_w=110)
charts['college'] = hbars(f'Distribution of Respondents by Academic College / Department (N = {N})', P['college'],
                          YELLOW, nice_max(P['college'][0]['n'], 5), 5, label_w=250)
freq = order(P['frequency'], ['Very Frequently', 'Frequently', 'Occasionally', 'Rarely'])
charts['frequency'] = hbars(f'Frequency of Writing or Editing Academic Documents (N = {N})', freq, TEAL,
                            nice_max(max(p['n'] for p in freq), 10), 10, label_w=130)
charts['platform'] = donut(f'Primary Document Editing Platform Used by Respondents (N = {N})',
                           order(P['platform'], ['Google Docs', 'Microsoft Word', 'WPS Office']), [GREEN, YELLOW, SALMON])
charts['ai'] = donut(f'Prior Use of AI-Powered Writing or Formatting Tools (N = {N})',
                     order(P['ai'], ['Yes', 'No']), [GREEN, GREY])

S = STATS['sections']
summary = [
    {'label': 'Current Formatting\nPractices (CFP)', 'n': S['CFP']['adj_mean'], 'color': GREEN, 'interp': S['CFP']['interp']},
    {'label': 'Problems Encountered\nin Existing Process (PEEP)*', 'n': S['PEEP']['adj_mean'], 'color': SALMON, 'interp': S['PEEP']['interp']},
    {'label': 'Proposed System\nMechanisms & Techniques (MTPS)*', 'n': S['MTPS']['adj_mean'], 'color': YELLOW, 'interp': S['MTPS']['interp']},
    {'label': 'Top/Key Features of\nIntelliDocs (TKFPS)*', 'n': S['TKFPS']['adj_mean'], 'color': TEAL, 'interp': S['TKFPS']['interp']},
]
w, h, out = hbars(f'Summary of Composite Grand Means Across Survey Constructs (N = {N})', summary, GREEN, 5.5, 1,
                  xlabel='Reverse-Adjusted Composite Grand Mean (1.00 – 5.00 Scale)',
                  value=lambda p: f'M = {p["n"]:.2f} ({p["interp"]})', label_w=270)
left, plot_w = 290, w - 290 - 40
for val, dash, col, name in [(3.41, '8,5', '#E07B39', 'Agree Threshold (3.41)'), (4.21, '2,4', '#3C8A4A', 'Strongly Agree Threshold (4.21)')]:
    x = left + val * plot_w / 5.5
    out.append(f'<line x1="{x:.1f}" y1="60" x2="{x:.1f}" y2="{70 + 62 * 4}" stroke="{col}" stroke-width="2" stroke-dasharray="{dash}"/>')
out.append('<rect x="410" y="46" width="445" height="24" fill="#fff" stroke="#ccc"/>')
out.append('<line x1="420" y1="56" x2="450" y2="56" stroke="#E07B39" stroke-width="2" stroke-dasharray="8,5"/>')
out.append('<text x="458" y="61" font-size="14" fill="#333">Agree Threshold (3.41)</text>')
out.append('<line x1="612" y1="56" x2="642" y2="56" stroke="#3C8A4A" stroke-width="2" stroke-dasharray="2,4"/>')
out.append('<text x="650" y="61" font-size="14" fill="#333">Strongly Agree Threshold (4.21)</text>')
# The value labels go on top of the threshold lines.
for e in [e for e in out if 'paint-order' in e]:
    x = float(e.split('x="')[1].split('"')[0]); y = float(e.split('y="')[1].split('"')[0])
    label = e.split('>')[1].split('<')[0]
    out += [f'<rect x="{x - 4:.1f}" y="{y - 15:.1f}" width="{len(label) * 8.4 + 8:.1f}" height="21" fill="#fff"/>', e]
charts['grand_means'] = (w, h, out)

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, channel='chrome')
    for name, (w, h, body) in charts.items():
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" '
               f'font-family="{FONT}"><rect width="100%" height="100%" fill="#fff"/>{"".join(body)}</svg>')
        (OUT / f'survey_{name}.svg').write_text(svg, encoding='utf-8')
        page = browser.new_page(viewport={'width': w, 'height': h}, device_scale_factor=3)
        page.set_content(f'<html><body style="margin:0">{svg}</body></html>')
        page.screenshot(path=str(OUT / f'survey_{name}.png'), clip={'x': 0, 'y': 0, 'width': w, 'height': h})
        page.close()
        print('wrote', OUT / f'survey_{name}.png')
    browser.close()
