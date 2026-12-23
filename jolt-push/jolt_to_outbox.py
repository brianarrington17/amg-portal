#!/usr/bin/env python3
"""Turn the daily Jolt workbooks into one JSON per day in the outbox. push.sh sends them to Supabase.

  python3 ~/mnt/amg-portal/jolt-push/jolt_to_outbox.py             # last 7 days
  python3 ~/mnt/amg-portal/jolt-push/jolt_to_outbox.py 2026-12-21  # from this date on

Reads "Office/Claude/Jolt Reports/YYYY-MM-DD - Jolt Checklists and Temperatures.xlsx", made by Brian's Jolt task.
Also runs at the end of hme_to_outbox.py, so the drive-thru task sends these on its own.
A day without a "Speed Check" sheet is reported as a problem and not sent. A file is rewritten only when it changed.
"""
import datetime, glob, json, os, re, sys
import openpyxl

STORES = {'DQ#17490': 'dq17490', 'DQ#17599': 'dq17599', 'DQ#18968': 'dq18968', 'DQ#19324': 'dq19324',
          'BOJ#516': 'boj516', 'BOJ#649': 'boj649', 'BOJ#1031': 'boj1031', 'AEI Food Stores': 'aei'}
HOT = 100  # a food held at 100 F or more is hot food


def rows(ws, first):
    """The table under the title lines, as dicts. `first` is the name of its first column."""
    data = list(ws.iter_rows(values_only=True))
    at = next((i for i, r in enumerate(data) if r[0] == first), None)
    if at is None:
        raise ValueError('%s sheet has no "%s" column' % (ws.title, first))
    head = [str(h).strip() if h else '' for h in data[at]]
    return [dict(zip(head, r)) for r in data[at + 1:] if r[0] in STORES]


def seconds(v):
    if isinstance(v, datetime.time):
        return v.hour * 3600 + v.minute * 60 + v.second
    if isinstance(v, datetime.timedelta):
        return round(v.total_seconds())
    if isinstance(v, str) and re.fullmatch(r'\d+(:\d\d){1,2}', v):
        out = 0
        for p in v.split(':'):
            out = out * 60 + int(p)
        return out
    return None


def limits(text):
    """(low, high) from 'x to y', 'x or above', 'above x', 'x or below' or '(target x)'."""
    num = r'(-?\d+(?:\.\d+)?)'
    m = re.search(num + r' to ' + num, text)
    if m:
        return float(m[1]), float(m[2])
    m = re.search(r'target ' + num, text)
    if m:
        return float(m[1]), float(m[1])
    m = re.search(num, text)
    if not m:
        return None, None
    return (None, float(m[1])) if 'below' in text else (float(m[1]), None)


def read(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    if 'Speed Check' not in wb.sheetnames:
        raise ValueError('no Speed Check sheet')
    late = {(r['Location'], r['List']) for r in rows(wb['Missed and Late Lists'], 'Location') if r['Status'] == 'Late'}
    lists = []
    for r in rows(wb['Speed Check'], 'Store'):
        name = r['List'].strip()
        kind = 'temperature' if re.search(r'temp', name, re.I) else 'inspection' if re.search(r'pride', name, re.I) else None
        if not kind:
            continue
        items = int(r['Items answered'] or 0)
        lists.append({'store_id': STORES[r['Store']], 'list': name, 'kind': kind, 'person': r['Completed by'] or None, 'items': items,
                      'submitted': not str(r['Note'] or '').startswith('Not submitted'), 'late': (r['Store'], r['List']) in late,
                      'seconds': seconds(r['Minutes and seconds between']) if items else None})
    if not lists:
        raise ValueError('the Speed Check sheet has no lists')

    readings = []
    for r in rows(wb['All Temperatures'], 'Location'):
        v = r['Reading (°F)']
        # 0 means not in use. Hot food above its range is fine (Brian, 12/23/2026).
        if r['Out of range'] != 'Yes' or r['Possible not in use'] == 'Yes' or not isinstance(v, (int, float)):
            continue
        low, high = limits(r['Allowed range'] or '')
        if high is not None and high >= HOT and v > high:
            continue
        off = low - v if low is not None and v < low else v - high if high is not None and v > high else None
        if off is None and low is not None:
            continue  # exactly at the limit
        target = re.search(r'target [^)]+', r['Allowed range'] or '')
        readings.append({'store_id': STORES[r['Location']], 'list': r['Log'].strip(), 'item': r['Item'].strip(), 'person': r['Completed by'] or None,
                         'reading': v, 'allowed': target[0] if target else None if r['Allowed range'] == 'None set' else r['Allowed range'],
                         'off_by': None if off is None else round(off, 2)})
    return {'lists': lists, 'readings': readings}


def run(claude, outbox, since=None):
    today = datetime.date.today()
    since = since or (today - datetime.timedelta(days=7)).isoformat()
    os.makedirs(os.path.join(outbox, 'sent'), exist_ok=True)
    wrote, problems = [], []
    for f in sorted(glob.glob(os.path.join(claude, 'Jolt Reports', '*Jolt Checklists and Temperatures.xlsx'))):
        name = os.path.basename(f)
        d = name[:10]
        if not re.fullmatch(r'\d{4}-\d\d-\d\d', d) or not since <= d <= today.isoformat():
            continue
        try:
            body = json.dumps({'business_date': d, **read(f)}, sort_keys=True, separators=(',', ':'))
        except Exception as e:
            problems.append('%s: %s' % (name, e))
            continue
        sent = os.path.join(outbox, 'sent', 'jolt_%s.json' % d)
        if os.path.exists(sent) and open(sent).read() == body:
            continue
        tmp = os.path.join(outbox, '.jolt_%s.tmp' % d)
        with open(tmp, 'w') as fh:
            fh.write(body)
        os.replace(tmp, os.path.join(outbox, 'jolt_%s.json' % d))
        wrote.append(d)
    print('Jolt wrote:', ', '.join(wrote) if wrote else 'nothing new')
    if problems:
        print('Jolt problems:\n  ' + '\n  '.join(problems))


if __name__ == '__main__':
    push = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'hme-push')
    sys.path.insert(0, push)
    from hme_to_outbox import find_claude_dir
    run(find_claude_dir(), os.path.join(push, 'outbox'), sys.argv[1] if len(sys.argv) > 1 else None)
