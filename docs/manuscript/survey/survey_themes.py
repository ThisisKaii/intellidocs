"""Theme coding of the substantive open-ended recommendations of the valid respondents.
The hand coding (answer text -> theme; 0 = not substantive) is in theme_codes.json.
usage: survey_themes.py VALID_CSV STATS_JSON (adds 'themes' to the JSON)"""
import csv
import json
import re
import sys
from pathlib import Path

CODING = json.load(open(Path(__file__).with_name('theme_codes.json'), encoding='utf-8'))
THEMES = {int(k): v for k, v in CODING['themes'].items()}
CODES = CODING['codes']

rows = list(csv.DictReader(open(sys.argv[1], encoding='utf-8-sig')))
TRIVIAL = re.compile(r'^(none|no answer|n\s*[/,.]?\s*a|na|wala|wa|wla|nothing|none so far|so far .*|good.*|nice.*|okay.*|ok|-|\.)\W*$', re.I)
candidates = [r['Recommendations'].strip() for r in rows
              if r['Recommendations'].strip() and not TRIVIAL.match(r['Recommendations'].strip())]
CODE = {i: CODES[t] for i, t in enumerate(candidates) if CODES[t]}

stats = json.load(open(sys.argv[2], encoding='utf-8'))
substantive = len(CODE)
answered = sum(1 for r in rows if r['Recommendations'].strip() and r['Recommendations'].strip().lower() != 'no answer.')
counts = {k: sum(1 for v in CODE.values() if v == k) for k in THEMES}
stats['themes'] = {
    'answered': answered, 'substantive': substantive, 'non_substantive': len(rows) - substantive,
    'rows': [{'theme': THEMES[k], 'n': n, 'pct': round(100 * n / substantive, 2)}
             for k, n in sorted(counts.items(), key=lambda kv: -kv[1])],
}
json.dump(stats, open(sys.argv[2], 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
print(json.dumps(stats['themes'], indent=1, ensure_ascii=False))
