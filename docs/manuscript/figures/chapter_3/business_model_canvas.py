"""Business Model Canvas of IntelliDocs, redrawn sharp with the same content and layout (no professor segment).

usage: ml/venv/Scripts/python docs/manuscript/figures/chapter_3/business_model_canvas.py
"""

from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent

CELLS = {
    "Key Partners": ["Open-Source Data &amp; Research Communities", "Google Cloud &amp; Drive API",
                     "Academic &amp; University Institutions", "Cloud Infrastructure Providers"],
    "Key Activities": ["Continuous compilation and predictive training",
                       "Refinement of low-latency behavioral logs and event buffers.",
                       "Syntactic POS tagging and grammar analysis"],
    "Key Resources": ["Proprietary standalone Custom Document Engine",
                      "Pre-trained global weights extracted from structured datasets",
                      "Multi-tiered architectural databases"],
    "Value Proposition": ["Cognitive Friction Reduction", "Proactive Intelligence", "Flow-State Preservation",
                          "Absolute Document Isolation"],
    "Customer Relationships": ["Automated Self-Service", "Personalized Feedback Loop", "Contextual AI Co-Pilot"],
    "Channels": ["Web Application Platform", "Institutional Technology Partnerships"],
    "Customer Segments": ["Undergraduate &amp; Graduate Students", "Researchers", "Technical &amp; Academic Writers"],
    "Cost Structure": ["Operational Infrastructure", "AI Inference APIs", "Engineering &amp; Maintenance", "Data Pipelines"],
    "Revenue Streams": ["Tiered Personal Subscriptions", "Institutional Group Licensing",
                        "Commercial API &amp; Microservice Access"],
}


def block(name: str) -> str:
    items = "".join(f"<li>{t}</li>" for t in CELLS[name])
    return f'<div class="head">{name}</div><ul>{items}</ul>'


HTML = f"""<html><head><style>
body {{ display: inline-block; margin: 0; background: #fff; font-family: 'Times New Roman', serif; font-size: 14px; color: #000; }}
table {{ border-collapse: collapse; width: 900px; table-layout: fixed; }}
td {{ border: 1.5px solid #000; vertical-align: top; padding: 0; }}
.head {{ background: #1f4e79; color: #fff; text-align: center; font-weight: bold; padding: 8px 4px; border-bottom: 1.5px solid #000; height: 52px; box-sizing: border-box; display: flex; align-items: center; justify-content: center; }}
ul {{ margin: 10px 8px 12px 0; padding-left: 26px; }}
li {{ margin-bottom: 14px; line-height: 1.2; }}
.split {{ border-top: 1.5px solid #000; }}
</style></head><body><table id="bmc">
<tr style="height:560px">
<td>{block("Key Partners")}</td>
<td><div style="height:300px">{block("Key Activities")}</div><div class="split">{block("Key Resources")}</div></td>
<td>{block("Value Proposition")}</td>
<td><div style="height:300px">{block("Customer Relationships")}</div><div class="split">{block("Channels")}</div></td>
<td style="width:24%">{block("Customer Segments")}</td>
</tr></table>
<table style="border-top:none"><tr style="height:190px">
<td style="border-top:none">{block("Cost Structure")}</td><td style="border-top:none">{block("Revenue Streams")}</td>
</tr></table></body></html>"""


def main() -> None:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, channel="chrome")
        page = browser.new_context(device_scale_factor=4).new_page()
        page.set_content(HTML)
        page.evaluate("document.fonts.ready.then(() => true)")
        page.locator("body").screenshot(path=str(HERE / "business_model_canvas.png"))
        browser.close()
    print("wrote business_model_canvas.png")


if __name__ == "__main__":
    main()
