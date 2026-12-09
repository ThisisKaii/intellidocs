"""Render a test case's code and its real terminal result as one figure, for Appendices D and E.

Used when the IDE window can't be captured: the left of the figure is the test function as it is in
the file, and the bottom is the pytest output saved from the actual run.

usage: python tools/render_test_figure.py TEST_FILE FUNCTION PYTEST_OUTPUT OUT_PNG
"""
import ast
import html
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright
from pygments import highlight
from pygments.formatters import HtmlFormatter
from pygments.lexers import PythonLexer

test_file, function, output_file, out_png = Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3]), Path(sys.argv[4])
source = test_file.read_text(encoding="utf-8")
node = next(n for n in ast.walk(ast.parse(source)) if isinstance(n, ast.FunctionDef) and n.name == function)
lines = source.splitlines()
start, end = node.lineno, node.end_lineno or node.lineno
code = "\n".join(lines[start - 1:end])

formatter = HtmlFormatter(style="monokai", linenos="inline", linenostart=start, nowrap=False)
code_html = highlight(code, PythonLexer(), formatter)

terminal = [ln for ln in output_file.read_text(encoding="utf-8", errors="replace").splitlines()
            if "coverage by module" not in ln]
command = f"PS C:\\Users\\asus\\Desktop\\Prog proj\\intellidocs> pytest {test_file.as_posix().split('intellidocs/')[-1]}::{function} -v"


def colour(line: str) -> str:
    text = html.escape(line)
    for word, cls in (("PASSED", "ok"), ("passed", "ok"), ("FAILED", "bad"), ("failed", "bad")):
        text = text.replace(word, f'<span class="{cls}">{word}</span>')
    return text


page = f"""<html><head><style>
body {{ margin:0; background:#1e1f22; font-family: 'JetBrains Mono', Consolas, monospace; color:#d4d4d4; width:1500px; }}
.tab {{ background:#2b2d30; padding:8px 16px; font-size:13px; color:#cfd1d4; border-bottom:1px solid #3c3f41; }}
.code {{ background:#272822; padding:12px 8px; font-size:14px; line-height:1.45; }}
.code pre {{ margin:0; white-space:pre-wrap; }}
.code .linenos {{ color:#75715e; padding-right:14px; }}
.term-title {{ background:#2b2d30; padding:6px 16px; font-size:13px; color:#cfd1d4; border-top:1px solid #3c3f41; }}
.term {{ background:#1e1f22; padding:10px 16px 16px; font-size:13.5px; line-height:1.45; white-space:pre-wrap; }}
.ok {{ color:#6bd968; font-weight:bold; }} .bad {{ color:#ff6b68; font-weight:bold; }}
{formatter.get_style_defs('.code')}
</style></head><body>
<div class="tab">{html.escape(test_file.name)}</div>
<div class="code">{code_html}</div>
<div class="term-title">Terminal</div>
<div class="term">{html.escape(command)}
{chr(10).join(colour(ln) for ln in terminal)}</div>
</body></html>"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, channel="chrome")
    tab = browser.new_page(viewport={"width": 1500, "height": 400}, device_scale_factor=2)
    tab.set_content(page)
    tab.screenshot(path=str(out_png), full_page=True)
    browser.close()
print("wrote", out_png)
