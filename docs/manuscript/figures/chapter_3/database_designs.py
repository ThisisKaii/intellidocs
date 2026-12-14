"""Database design figures of IntelliDocs (Figures 36-38), drawn from the code.

usage: ml/venv/Scripts/python docs/manuscript/figures/chapter_3/database_designs.py [--scale 4]

Writes:
- db_supabase: the tables of the Supabase public schema (the tester-only `reviews` table and the hidden professor
  tables are left out) as table boxes with every column, its key and its type, read from the migrations
  (schema_from_migrations.py), on one diagram with every relationship drawn.
- db_redis: the Redis key design, from server/src/models and utils (key pattern, data type, contents, expiry).
- db_duckdb: the two DuckDB tables (ml/aggregator.py, ml/feature_extractor.py) and how they are filled.
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass
from html import escape
from pathlib import Path

from schema_from_migrations import load_schema

HERE = Path(__file__).resolve().parent
FONT = "'Times New Roman', Times, serif"
FILL = "#cfe2f3"
ROW = 19
HEAD = 26
SCHEMA = load_schema()
# The professor workflow is hidden in the app: its columns are left out of the figures.
HIDDEN = {"folders": {"folder_type", "class_code", "academic_term", "join_code", "source_class_name", "rubric"},
          "user_profiles": {"faculty_id"}}
for _table, _cols in HIDDEN.items():
    SCHEMA[_table] = [r for r in SCHEMA[_table] if r[0] not in _cols]
# Supabase's own auth.users, as the app reads it.
SCHEMA["users"] = [("id", "uuid", "PK"), ("email", "varchar", ""), ("phone", "text", ""),
                   ("created_at", "timestamptz", ""), ("last_sign_in_at", "timestamptz", "")]


class Canvas:
    def __init__(self) -> None:
        self.back: list[str] = []
        self.front: list[str] = []

    def text(self, x: float, y: float, s: str, size: float = 12.5, weight: str = "normal", anchor: str = "middle",
             italic: bool = False, front: bool = True) -> None:
        style = ' font-style="italic"' if italic else ""
        (self.front if front else self.back).append(
            f'<text x="{x:.1f}" y="{y:.1f}" font-family="{FONT}" font-size="{size}" font-weight="{weight}"{style} '
            f'text-anchor="{anchor}" dominant-baseline="central">{escape(s)}</text>')

    def rect(self, x: float, y: float, w: float, h: float, fill: str = "#fff", width: float = 1.4) -> None:
        self.front.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" fill="{fill}" stroke="#000" stroke-width="{width}"/>')

    def line(self, points: list[tuple[float, float]], dashed: bool = False, head: bool = False) -> None:
        dash = ' stroke-dasharray="6 4"' if dashed else ""
        marker = ' marker-end="url(#head)"' if head else ""
        pts = " ".join(f"{x:.1f},{y:.1f}" for x, y in points)
        self.back.append(f'<polyline points="{pts}" fill="none" stroke="#000" stroke-width="1.3"{dash}{marker}/>')


@dataclass
class Box:
    table: str
    x: float
    y: float
    w: float
    rows: list[tuple[str, str, str]]

    @property
    def h(self) -> float:
        return HEAD + len(self.rows) * ROW

    def row_y(self, column: str) -> float:
        for i, (name, _, _) in enumerate(self.rows):
            if name == column:
                return self.y + HEAD + i * ROW + ROW / 2
        return self.y + HEAD / 2


def table_box(c: Canvas, table: str, x: float, y: float, w: float = 290, only: list[str] | None = None) -> Box:
    rows = SCHEMA[table] if only is None else [r for r in SCHEMA[table] if r[0] in only]
    box = Box(table, x, y, w, rows)
    c.rect(x, y, w, HEAD, FILL)
    c.text(x + w / 2, y + HEAD / 2, table + (" (stub)" if only is not None else ""), 13.5, "bold")
    c.rect(x, y + HEAD, w, len(rows) * ROW)
    for i, (name, kind, keys) in enumerate(rows):
        ry = y + HEAD + i * ROW + ROW / 2
        if i:
            c.front.append(f'<line x1="{x:.1f}" y1="{ry - ROW / 2:.1f}" x2="{x + w:.1f}" y2="{ry - ROW / 2:.1f}" stroke="#bbb" stroke-width="0.7"/>')
        c.text(x + 8, ry, name, 12, anchor="start")
        c.text(x + w * 0.58, ry, keys, 11.5, "bold")
        c.text(x + w - 8, ry, kind, 11.5, anchor="end")
    return box


def link(c: Canvas, child: Box, column: str, parent: Box, parent_column: str, via: float | None = None) -> None:
    """child.column (many) -> parent.parent_column (one), as an elbow line between facing sides."""
    cy, py = child.row_y(column), parent.row_y(parent_column)
    if child.x > parent.x + parent.w:
        cx, px = child.x, parent.x + parent.w
    elif child.x + child.w < parent.x:
        cx, px = child.x + child.w, parent.x
    else:  # stacked in one column: around the left side, or the right side when `via` is to the right
        right = via is not None and via > child.x + child.w
        cx, px = (child.x + child.w, parent.x + parent.w) if right else (child.x, parent.x)
        mid = via if via is not None else min(child.x, parent.x) - 22
        c.line([(cx, cy), (mid, cy), (mid, py), (px, py)])
        offset = 8 if right else -8
        c.text(cx + offset, cy - 8, "N", 12, "bold")
        c.text(px + offset, py - 8, "1", 12, "bold")
        return
    mid = via if via is not None else (cx + px) / 2
    c.line([(cx, cy), (mid, cy), (mid, py), (px, py)])
    sign = 1 if px > cx else -1
    c.text(cx + sign * 9, cy - 8, "N", 12, "bold")
    c.text(px - sign * 9, py - 8, "1", 12, "bold")


def note(c: Canvas, x: float, y: float, lines: list[str]) -> None:
    for i, row in enumerate(lines):
        c.text(x, y + i * 17, row, 12.5, italic=True, anchor="start")


# ── Supabase, all tables on one diagram ─────────────────────────────────────
# Four columns, shaped to fill a portrait page: account tables | learning tables | users, documents, folders and
# presets | document tables. Every foreign key is drawn. The many links to users and to documents run along shared
# lines (buses) that join users or documents; N marks the referencing table, 1 the referenced one.

COL_W, GAP = 262, 92
STREET = 16          # the line above all tables that carries the links to users


def col_x(k: int) -> float:
    return 40 + k * (COL_W + GAP)


def stack(c: Canvas, k: int, tables: list[str], y: float, space: float = 30) -> dict[str, Box]:
    boxes = {}
    for t in tables:
        boxes[t] = table_box(c, t, col_x(k), y, COL_W)
        y += boxes[t].h + space
    return boxes


def mark(c: Canvas, x: float, y: float, label: str, sign: int) -> None:
    c.text(x + sign * 9, y - 8, label, 12, "bold")


def has(box: Box, column: str) -> bool:
    return any(r[0] == column for r in box.rows)


def supabase_all() -> tuple[Canvas, float, float]:
    c = Canvas()
    top = 150
    users = table_box(c, "users", col_x(2), 40, COL_W)
    docs = table_box(c, "documents", col_x(2), users.y + users.h + 46, COL_W)
    under = {}
    y = docs.y + docs.h + 40
    for t in ("folders", "folder_documents", "formatting_presets", "user_presets"):
        under[t] = table_box(c, t, col_x(2), y, COL_W)
        y += under[t].h + 30
    acct = stack(c, 0, ["roles", "user_profiles", "google_tokens", "notifications", "personalization_settings",
                        "reports", "format_bindings"], top)
    learn = stack(c, 1, ["formatting_actions", "ai_suggestions", "suggestion_feedback", "grammar_issues",
                         "prediction_feedback"], top)
    doct = stack(c, 3, ["document_tabs", "document_versions", "stored_images", "document_shares", "document_pins",
                        "document_opens", "document_link_visits"], top)

    uy, dy = users.row_y("id"), docs.row_y("id")
    left2, right2 = col_x(2), col_x(2) + COL_W
    bus01 = col_x(1) - GAP / 2                  # users bus between accounts and learning
    d_left = col_x(1) + COL_W + 20              # documents bus, left of documents
    u_left = left2 - 20                         # users lane, left of users
    u_right = right2 + 16                       # users lane, right of the middle column (runs its full height)
    d_right = col_x(3) - 22                     # documents bus, right of documents
    bus3 = col_x(3) + COL_W + 34                # users bus right of the document tables

    def line(points, label_start, sign_start, label_end=None, sign_end=0, dashed=False):
        c.line(points, dashed=dashed)
        mark(c, points[0][0], points[0][1], label_start, sign_start)
        if label_end:
            mark(c, points[-1][0], points[-1][1], label_end, sign_end)

    # users
    for b in acct.values():
        for col in ("user_id", "decided_by", "generated_by"):
            if has(b, col):
                yb = b.row_y(col)
                line([(b.x + b.w, yb), (bus01, yb), (bus01, STREET), (u_left, STREET), (u_left, uy), (left2, uy)], "N", 1)
    for b in learn.values():
        if has(b, "user_id"):
            yb = b.row_y("user_id")
            line([(b.x, yb), (bus01, yb), (bus01, STREET), (u_left, STREET), (u_left, uy), (left2, uy)], "N", -1)
    for b in doct.values():
        for col in ("user_id", "owner_id", "shared_with", "edited_by"):
            if has(b, col):
                yb = b.row_y(col)
                line([(b.x + b.w, yb), (bus3, yb), (bus3, STREET), (u_right, STREET), (u_right, uy), (right2, uy)], "N", 1)
    for b in (docs, under["folders"], under["user_presets"]):
        yb = b.row_y("user_id")
        line([(right2, yb), (u_right, yb), (u_right, uy), (right2, uy)], "N", 1)
    mark(c, left2, uy, "1", -1)
    mark(c, right2, uy, "1", 1)

    # documents
    for b in learn.values():
        if has(b, "document_id"):
            yb = b.row_y("document_id")
            line([(b.x + b.w, yb), (d_left, yb), (d_left, dy), (left2, dy)], "N", 1)
    for b in doct.values():
        if has(b, "document_id"):
            yb = b.row_y("document_id")
            line([(b.x, yb), (d_right, yb), (d_right, dy), (right2, dy)], "N", -1)
    mark(c, left2, dy, "1", -1)
    mark(c, right2, dy, "1", 1)

    # links inside a column
    prof, roles = acct["user_profiles"], acct["roles"]
    line([(prof.x, prof.row_y("role_id")), (22, prof.row_y("role_id")), (22, roles.row_y("role_id")), (roles.x, roles.row_y("role_id"))], "N", -1, "1", -1)
    fb, sg = learn["suggestion_feedback"], learn["ai_suggestions"]
    lane = col_x(1) - 14
    line([(fb.x, fb.row_y("suggestion_id")), (lane, fb.row_y("suggestion_id")), (lane, sg.row_y("suggestion_id")), (sg.x, sg.row_y("suggestion_id"))], "N", -1, "1", -1)
    fo, fd = under["folders"], under["folder_documents"]
    line([(left2, fo.row_y("parent_id")), (left2 - 12, fo.row_y("parent_id")), (left2 - 12, fo.row_y("folder_id")), (left2, fo.row_y("folder_id"))], "N", -1, "1", -1)
    line([(left2, fd.row_y("folder_id")), (left2 - 26, fd.row_y("folder_id")), (left2 - 26, fo.row_y("folder_id")), (left2, fo.row_y("folder_id"))], "N", -1)
    line([(left2, fd.row_y("document_id")), (left2 - 40, fd.row_y("document_id")), (left2 - 40, dy), (left2, dy)], "N", -1)
    # Linked by key, not by a foreign key: a document names its preset, a user preset its base.
    pre, upre = under["formatting_presets"], under["user_presets"]
    lane = left2 - 54
    c.line([(left2, docs.row_y("formatting_preset")), (lane, docs.row_y("formatting_preset")), (lane, pre.row_y("key")), (left2, pre.row_y("key"))], dashed=True)
    c.line([(left2, upre.row_y("base_key")), (lane, upre.row_y("base_key")), (lane, pre.row_y("key"))], dashed=True)

    bottom = max(b.y + b.h for b in [*acct.values(), *learn.values(), *doct.values(), *under.values()])
    # Legend: what the two kinds of line mean.
    ly = bottom + 34
    c.line([(40, ly), (100, ly)])
    c.text(112, ly, "foreign key (N = the referencing table, 1 = the referenced one)", 13, anchor="start")
    c.line([(40, ly + 26), (100, ly + 26)], dashed=True)
    c.text(112, ly + 26, "linked by a stored key, not a foreign key: a document's preset, a user preset's base preset", 13, anchor="start")
    return c, bus3 + 30, ly + 26 + 30


# ── Redis ───────────────────────────────────────────────────────────────────

REDIS = [
    ("Behavior learning", [
        ("behavior:{user}:{document}", "List", "editor events (action, time, payload, genre)", "none; drained into DuckDB"),
        ("behavior:formats:{user}:{genre}", "String (JSON)", "learned text-to-format patterns", "60 days"),
    ]),
    ("Caches", [
        ("doc:cache:{document}", "String (JSON)", "a document's settings, for fast reads", "1 hour"),
        ("version:{document}:last", "String", "time of the last version snapshot", "1 hour"),
        ("ai:suggestions:{user}:{genre}:{text}", "String (JSON)", "a formatting suggestion", "30 seconds"),
        ("citations:search:{source}:{rows}:{query}", "String (JSON)", "Crossref / Semantic Scholar results", "24 hours"),
    ]),
    ("AI assistant", [
        ("ai:quota:{scope}:{user}", "Counter", "AI requests in the current window (30 allowed)", "60 seconds"),
        ("ai:route:{user}:{request}", "String (JSON)", "the tool the assistant chose for a request", "7 days"),
        ("ai:route:outcomes:{date}", "List", "whether each chosen tool was applied", "30 days"),
    ]),
    ("Google Drive imports", [
        ("drive:import:job:{job}", "String (JSON)", "an import job's state and progress", "1 hour"),
        ("drive:import:jobs:{user}", "List", "a user's import job ids", "1 hour"),
        ("drive:import:queue", "List", "job ids waiting to be converted", "1 hour"),
    ]),
    ("Sign-up, plans and Drive", [
        ("signup:code:{email}", "String (JSON)", "hashed confirmation code of a new account", "10 minutes"),
        ("signup:user:{email}", "String", "the account a pending sign-up belongs to", "7 days"),
        ("confirm-account:{email}", "Counter", "confirmation code attempts (10 allowed)", "10 minutes"),
        ("usage:{kind}:{user}:{week}", "Counter", "use of a weekly plan limit", "8 days"),
        ("drive:saved:{user}:{document}", "String", "the Drive file a document was saved to", "none"),
    ]),
    ("Abuse limits", [
        ("join-code:{user}", "Counter", "share code attempts (10 allowed)", "15 minutes"),
        ("web-check:{user}", "Counter", "online originality checks (10 allowed)", "1 hour"),
    ]),
]


def redis_design() -> tuple[Canvas, float, float]:
    c = Canvas()
    cols = [(40, 330, "Key pattern"), (370, 130, "Data type"), (500, 330, "Holds"), (830, 190, "Expires")]
    width = 1060
    y = 30
    c.rect(40, y, width - 80, 30, FILL)
    for x, w, title in cols:
        c.text(x + 8, y + 15, title, 13.5, "bold", anchor="start")
    y += 30
    for group, keys in REDIS:
        c.rect(40, y, width - 80, 24, "#eef3f9")
        c.text(48, y + 12, group, 13, "bold", anchor="start", italic=True)
        y += 24
        for key, kind, holds, expires in keys:
            c.rect(40, y, width - 80, 24)
            for (x, w, _), value in zip(cols, (key, kind, holds, expires)):
                c.text(x + 8, y + 12, value, 12.5, anchor="start")
            y += 24
    for x, _, _ in cols[1:]:
        c.front.append(f'<line x1="{x:.1f}" y1="30" x2="{x:.1f}" y2="{y:.1f}" stroke="#000" stroke-width="1"/>')
    return c, width, y + 24


# ── DuckDB ──────────────────────────────────────────────────────────────────

DUCKDB = {
    "behavior_events": [("user_id", "text", ""), ("document_id", "text", ""), ("genre", "text", ""), ("action", "text", ""),
                        ("event_ts", "timestamp", ""), ("event_ts_raw", "text", ""), ("payload", "text (JSON)", ""),
                        ("block_id", "text", ""), ("source_key", "text", ""), ("ingested_at", "timestamp", "")],
    "formatting_features": [("user_id", "text", ""), ("document_id", "text", ""), ("genre", "text", ""),
                            ("total_events", "integer", ""), ("bold_count ... code_block_count", "integer x 10", ""),
                            ("table_insert_count ... code_block_insert_count", "integer x 12", ""),
                            ("avg_image_width, avg_image_height", "double", ""), ("max_table_rows, max_table_cols", "double", ""),
                            ("last_action", "text", ""), ("last_event_ts", "timestamp", ""),
                            ("window_start, window_end", "timestamp", ""), ("ingested_at", "timestamp", "")],
}


def duckdb_design() -> tuple[Canvas, float, float]:
    c = Canvas()
    SCHEMA.update(DUCKDB)
    c.rect(40, 70, 230, 70)
    c.text(155, 95, "Redis", 14, "bold")
    c.text(155, 116, "behavior:{user}:{document} lists", 12)
    events = table_box(c, "behavior_events", 340, 40, 320)
    features = table_box(c, "formatting_features", 740, 40, 400)
    c.line([(270, 105), (340, 105)], head=True)
    c.text(305, 92, "aggregator", 12, italic=True)
    c.line([(660, events.row_y("action")), (740, events.row_y("action"))], head=True)
    c.text(700, events.row_y("action") - 44, "grouped by", 12, italic=True)
    c.text(700, events.row_y("action") - 30, "user, genre,", 12, italic=True)
    c.text(700, events.row_y("action") - 16, "document", 12, italic=True)
    return c, 1180, 300


def render_svg(c: Canvas, width: float, height: float) -> str:
    defs = ('<defs><marker id="head" viewBox="0 0 10 10" refX="9.5" refY="5" markerWidth="8" markerHeight="8" orient="auto">'
            '<path d="M0,0 L10,5 L0,10 z" fill="#000"/></marker></defs>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{width:.0f}" height="{height:.0f}" viewBox="0 0 {width:.0f} {height:.0f}">'
            f'<rect width="100%" height="100%" fill="#fff"/>{defs}{"".join(c.back)}{"".join(c.front)}</svg>')


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--scale", type=float, default=4.0, help="device pixels per CSS pixel in the PNG")
    args = parser.parse_args()
    figures = {
        "db_supabase": supabase_all(),
        "db_redis": redis_design(), "db_duckdb": duckdb_design(),
    }
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, channel="chrome")
        page = browser.new_context(device_scale_factor=args.scale).new_page()
        for name, (canvas, width, height) in figures.items():
            svg = render_svg(canvas, width, height)
            (HERE / f"{name}.svg").write_text(svg, encoding="utf-8")
            page.set_content(f'<html><body style="margin:0;background:#fff">{svg}</body></html>')
            page.evaluate("document.fonts.ready.then(() => true)")
            page.locator("svg").screenshot(path=str(HERE / f"{name}.png"))
            print(f"wrote {name}.svg and .png")
        browser.close()


if __name__ == "__main__":
    main()
