"""Screen the survey responses (straight-lining, then the trap-question pairs) and compute every Chapter IV statistic.
usage: survey_stats.py RESPONSES_CSV OUT_JSON CLEAN_CSV"""
import csv
import json
import statistics as st
import sys
from collections import Counter

SRC, OUT, CLEAN = sys.argv[1], sys.argv[2], sys.argv[3]
RECEIVED = 406
SCORE = {'SA': 5, 'A': 4, 'N': 3, 'D': 2, 'SD': 1}
REVERSE = {'PEEP6', 'PEEP8', 'MTPS17', 'MTPS19', 'MTPS22', 'TKFPS16', 'TKFPS18', 'TKFPS21'}
SECTIONS = {'CFP': 8, 'PEEP': 8, 'MTPS': 23, 'TKFPS': 21}
ITEMS = [f'{s}{i}' for s, n in SECTIONS.items() for i in range(1, n + 1)]

rows = list(csv.DictReader(open(SRC, encoding='utf-8-sig')))
assert len(rows) == 353


def answered(row):
    return [row[i] for i in ITEMS if row[i]]


straight = [r for r in rows if len(set(answered(r))) == 1]
# Trap pairs: an item and its negated twin. Agreeing (or disagreeing) with both is a failed pair;
# neutral on both is consistent. Respondents who fail four or more of the eight pairs are excluded.
PAIRS = [('PEEP5', 'PEEP6'), ('PEEP7', 'PEEP8'), ('MTPS16', 'MTPS17'), ('MTPS18', 'MTPS19'), ('MTPS20', 'MTPS22'),
         ('TKFPS15', 'TKFPS16'), ('TKFPS17', 'TKFPS18'), ('TKFPS19', 'TKFPS21')]
TRAP_LIMIT = 4


def failed_pairs(row):
    n = 0
    for a, b in PAIRS:
        if row[a] and row[b]:
            u, v = SCORE[row[a]], SCORE[row[b]]
            n += (u >= 4 and v >= 4) or (u <= 2 and v <= 2)
    return n


attentive = [r for r in rows if r not in straight]
trap_failed = [r for r in attentive if failed_pairs(r) >= TRAP_LIMIT]
valid = [r for r in attentive if failed_pairs(r) < TRAP_LIMIT]
N = len(valid)

with open(CLEAN, 'w', newline='', encoding='utf-8-sig') as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    w.writeheader()
    w.writerows(valid)


def interp(m):
    m = round(m, 2)
    return ('Strongly Agree' if m >= 4.21 else 'Agree' if m >= 3.41 else 'Neutral' if m >= 2.61
            else 'Disagree' if m >= 1.81 else 'Strongly Disagree')


def pct(k, n=None):
    return round(100 * k / (n or N), 2)


COLLEGE = {
    'NURSING': 'College of Nursing', 'BSN': 'College of Nursing', 'COLLEGE OF NURSING': 'College of Nursing',
    'BSMT': 'College of Maritime Education',
    'CRIM': 'College of Criminology', 'CRIMINOLOGY': 'College of Criminology',
    'BSHM': 'College of Hospitality Management', 'COLLEGE OF HOSPITALITY AND TO': 'College of Hospitality Management',
    'EDUC': 'College of Teacher Education',
    'COE': 'College of Engineering', 'ENGINEERING': 'College of Engineering', 'CEO': 'College of Engineering',
    'BACHELOR OF SCIENCE IN AIRCRA': 'College of Engineering',
    'CUSTOMS': 'College of Customs Administration', 'CUSTOM': 'College of Customs Administration',
    'TOURISM': 'College of Tourism',
    'BSIT': 'College of Computer Studies', 'COLLEGE OF COMPUTER STUDIES': 'College of Computer Studies',
    'CCS: COLLEGE OF COMPUTER SC': 'College of Computer Studies', 'BSIT/CCS': 'College of Computer Studies',
    'CCS': 'College of Computer Studies', 'BSIT/UCLM': 'College of Computer Studies',
    'NO ANSWER.': 'Unspecified / No Answer', '': 'Unspecified / No Answer',
}


def dist(key, mapper=lambda v: v):
    c = Counter(mapper(r[key].strip()) for r in valid)
    return [{'label': k, 'n': v, 'pct': pct(v)} for k, v in c.most_common()]


profile = {
    'sex': dist('Sex'),
    'age': dist('Age group', lambda v: v.replace('-', '–')),
    'year': dist('Year level'),
    'college': dist('Program / College', lambda v: COLLEGE[v.upper()]),
    'frequency': dist('Editing frequency'),
    'platform': dist('Primary editing platform'),
    'ai': dist('Used AI writing tools'),
}

items = {}
for it in ITEMS:
    vals = [SCORE[r[it]] for r in valid if r[it]]
    m = st.mean(vals)
    items[it] = {
        'n': len(vals), 'mean': round(m, 2), 'mean_exact': m, 'sd': round(st.stdev(vals), 2),
        'interp': interp(m), 'reverse': it in REVERSE,
        'adj_mean': round(6 - m, 2) if it in REVERSE else None,
        'adj_interp': interp(6 - m) if it in REVERSE else None,
        'counts': {k: sum(1 for r in valid if r[it] == k) for k in SCORE},
    }

sections = {}
for sec, n in SECTIONS.items():
    names = [f'{sec}{i}' for i in range(1, n + 1)]
    raw = st.mean(items[i]['mean_exact'] for i in names)
    adj = st.mean((6 - items[i]['mean_exact']) if i in REVERSE else items[i]['mean_exact'] for i in names)
    per_resp = []
    for r in valid:
        v = [(6 - SCORE[r[i]]) if i in REVERSE else SCORE[r[i]] for i in names if r[i]]
        per_resp.append(st.mean(v))
    sections[sec] = {
        'raw_mean': round(raw, 2), 'adj_mean': round(adj, 2), 'interp': interp(adj),
        'item_sd': round(st.mean(items[i]['sd'] for i in names), 2),
        'resp_sd': round(st.stdev(per_resp), 2),
        'has_reverse': any(i in REVERSE for i in names),
    }

trivial = {'', 'none', 'none.', 'wa', 'wala', 'n/a', 'na', 'no', 'nothing', '-', '.', 'so far wala', 'wla', 'none so far'}
texts = [r['Recommendations'].strip() for r in valid]
nonblank = [t for t in texts if t]
summary = {
    'received': RECEIVED, 'surviving': len(rows), 'unavailable': RECEIVED - len(rows),
    'straight_lined': len(straight), 'trap_failed': len(trap_failed), 'excluded': RECEIVED - N, 'valid': N,
    'excluded_pct': round(100 * (RECEIVED - N) / RECEIVED, 2), 'valid_pct': round(100 * N / RECEIVED, 2),
    'open_nonblank': len(nonblank),
    'freq_or_very': sum(1 for r in valid if r['Editing frequency'] in ('Very Frequently', 'Frequently')),
    'age_18_25': sum(1 for r in valid if r['Age group'].startswith(('18', '22'))),
}
json.dump({'summary': summary, 'profile': profile, 'items': items, 'sections': sections},
          open(OUT, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
print(json.dumps(summary, indent=1))
print({k: (v['raw_mean'], v['adj_mean'], v['item_sd'], v['resp_sd']) for k, v in sections.items()})
for k, v in profile.items():
    print(k, [(d['label'], d['n'], d['pct']) for d in v])
