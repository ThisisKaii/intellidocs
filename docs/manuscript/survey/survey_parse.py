"""Parse the Google Forms responses PDF (one tiny-font page) into a CSV by column position.
usage: survey_parse.py PDF OUT_CSV"""
import csv
import re
import sys

import pymupdf

TS = re.compile(r'^\d{1,2}/\d{1,2}/\d{4} \d{1,2}:\d{2}:\d{2}$')

page = pymupdf.open(sys.argv[1])[0]
blocks = page.get_text('dict')['blocks']


def spans(block):
    return [s for line in block['lines'] for s in line['spans'] if s['text'].strip()]


# Columns: the x positions of a complete row (one span per column, 69 in all).
data_blocks = [b for b in blocks if spans(b) and TS.match(spans(b)[0]['text'].strip())]
full = next(b for b in data_blocks if len(spans(b)) == 69)
col_x = [round(s['bbox'][0], 1) for s in spans(full)]
print('columns', len(col_x))

LIK = (['Timestamp', 'Sex', 'Age group', 'Year level', 'Program / College', 'Editing frequency',
        'Primary editing platform', 'Used AI writing tools']
       + [f'CFP{i}' for i in range(1, 9)] + [f'PEEP{i}' for i in range(1, 9)]
       + [f'MTPS{i}' for i in range(1, 24)] + [f'TKFPS{i}' for i in range(1, 22)] + ['Recommendations'])
assert len(LIK) == len(col_x), (len(LIK), len(col_x))

rows = []
for b in blocks:
    ss = spans(b)
    if not ss or not TS.match(ss[0]['text'].strip()):
        continue
    row = [''] * len(col_x)
    for s in ss:
        x = s['bbox'][0]
        k = min(range(len(col_x)), key=lambda i: abs(col_x[i] - x))
        row[k] = (row[k] + ' ' + s['text'].strip()).strip() if row[k] else s['text'].strip()
    rows.append([v.replace('�', '-') for v in row])

with open(sys.argv[2], 'w', newline='', encoding='utf-8-sig') as f:
    w = csv.writer(f)
    w.writerow(LIK)
    w.writerows(rows)
codes = {'SA', 'A', 'N', 'D', 'SD'}
lik_idx = range(8, 68)
blank = sum(1 for r in rows for i in lik_idx if r[i] == '')
odd = [(r[0], LIK[i], r[i]) for r in rows for i in lik_idx if r[i] and r[i] not in codes]
print('rows', len(rows), 'blank likert cells', blank, 'non-code likert cells', odd[:5])
