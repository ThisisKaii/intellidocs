"""Compose the Supabase Database Design figure (db_supabase.png) from its area panels.

usage: ml/venv/Scripts/python docs/manuscript/figures/chapter_3/compose_supabase.py

Run database_designs.py first. Left column: Accounts and Roles above Learning and Formatting; right
column: Documents and Sharing. Each panel is framed and titled, as in the manuscript's figure.
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
PANELS = [
    ("Accounts and Roles", "db_supabase_accounts.png", 0, 0),
    ("Learning and Formatting", "db_supabase_learning.png", 0, 1),
    ("Documents and Sharing", "db_supabase_documents.png", 1, 0),
]
PAD, TITLE_H, BORDER = 60, 110, 6


def main() -> None:
    images = {name: Image.open(HERE / file).convert("RGB") for name, file, _, _ in PANELS}
    font = ImageFont.truetype(r"C:\Windows\Fonts\timesbd.ttf", 64)
    col_w = [max(images[n].width for n, _, c, _ in PANELS if c == col) + 2 * PAD for col in (0, 1)]
    left_h = sum(images[n].height + TITLE_H + 2 * PAD for n, _, c, _ in PANELS if c == 0)
    right_h = sum(images[n].height + TITLE_H + 2 * PAD for n, _, c, _ in PANELS if c == 1)
    width, height = sum(col_w) + PAD, max(left_h, right_h) + PAD
    sheet = Image.new("RGB", (width, height), "white")
    draw = ImageDraw.Draw(sheet)
    y_by_col = [PAD // 2, PAD // 2]
    for name, _, col, _ in PANELS:
        img = images[name]
        x0 = PAD // 2 + (col_w[0] if col == 1 else 0)
        y0 = y_by_col[col]
        box_w = col_w[col] - PAD // 2
        box_h = img.height + TITLE_H + 2 * PAD
        if col == 1:
            box_h = height - PAD - y0  # the single right panel runs the full height
        draw.rectangle([x0, y0, x0 + box_w, y0 + box_h], outline="black", width=BORDER)
        draw.text((x0 + PAD, y0 + PAD // 2), name, fill="black", font=font)
        sheet.paste(img, (x0 + PAD // 2, y0 + TITLE_H + PAD // 2))
        y_by_col[col] += box_h + PAD // 2
    sheet.save(HERE / "db_supabase.png", dpi=(384, 384))
    print(f"wrote db_supabase.png ({width} x {height})")


if __name__ == "__main__":
    main()
