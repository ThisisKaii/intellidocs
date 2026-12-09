"""Business Model Canvas of IntelliDocs, as a figure in the look of the adviser's sample (ARCHEIA):
a black-and-white grid, bold block names, bulleted items, Times New Roman.

usage: ml/venv/Scripts/python docs/manuscript/figures/chapter_3/business_model_canvas.py
"""

from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent

CELLS = {
    "Key Partners": ["University of Cebu Lapu-Lapu and Mandaue", "College of Computer Studies",
                     "Google (sign-in and Google Drive)", "Cloud and AI service providers"],
    "Key Activities": ["Platform development and maintenance", "Training and updating the formatting models"],
    "Key Resources": ["Website (IntelliDocs web application)", "Database and file storage",
                      "Formatting prediction models"],
    "Value Propositions": ["Formatting suggestions that learn each user’s habits",
                           "Ready presets for school papers (UCLM manuscript, APA, IEEE)",
                           "Formatting by plain-language commands",
                           "Version history, sharing and originality check"],
    "Customer Relationships": ["Self-service", "In-app AI assistant"],
    "Channels": ["Website"],
    "Customer Segments": ["Students", "Researchers", "Technical and academic writers"],
    "Cost Structures": ["Platform development", "Maintenance", "Cloud hosting and storage", "AI service usage"],
    "Revenue Streams": ["Subscription fees: Basic plan (₱99 per 30 days) and Pro plan (₱249 per 30 days)"],
}


def block(name: str) -> str:
    items = "".join(f"<li>{t}</li>" for t in CELLS[name])
    return f'<div class="head">{name}</div><ul>{items}</ul>'


HTML = f"""<html><head><style>
body {{ display: inline-block; margin: 0; padding: 6px; background: #fff; font-family: 'Times New Roman', serif; font-size: 15px; color: #000; }}
.grid {{ display: grid; width: 900px; border: 2px solid #000;
  grid-template-columns: repeat(10, 1fr); grid-template-rows: 250px 250px 175px; }}
.cell {{ border: 1px solid #000; padding: 8px 10px; overflow: hidden; }}
.head {{ font-weight: bold; margin-bottom: 8px; }}
ul {{ margin: 0; padding-left: 18px; }}
li {{ margin-bottom: 8px; line-height: 1.25; }}
</style></head><body><div class="grid">
<div class="cell" style="grid-column: 1 / 3; grid-row: 1 / 3">{block("Key Partners")}</div>
<div class="cell" style="grid-column: 3 / 5; grid-row: 1">{block("Key Activities")}</div>
<div class="cell" style="grid-column: 3 / 5; grid-row: 2">{block("Key Resources")}</div>
<div class="cell" style="grid-column: 5 / 7; grid-row: 1 / 3">{block("Value Propositions")}</div>
<div class="cell" style="grid-column: 7 / 9; grid-row: 1">{block("Customer Relationships")}</div>
<div class="cell" style="grid-column: 7 / 9; grid-row: 2">{block("Channels")}</div>
<div class="cell" style="grid-column: 9 / 11; grid-row: 1 / 3">{block("Customer Segments")}</div>
<div class="cell" style="grid-column: 1 / 6; grid-row: 3">{block("Cost Structures")}</div>
<div class="cell" style="grid-column: 6 / 11; grid-row: 3">{block("Revenue Streams")}</div>
</div></body></html>"""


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
