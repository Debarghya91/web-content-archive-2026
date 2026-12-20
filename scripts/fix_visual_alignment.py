#!/usr/bin/env python3
"""Sitewide visual-audio alignment fix (15 Dec 2026, owner rule).

The lesson visual must show only what the narration discusses.
Generic templates carried fields never mentioned in a lesson
(e.g. MT940 fields) and beat highlight_fields were assigned
cyclically: audit found 2,382/2,687 field rows never mentioned in
their transcript and 2,575/2,929 beat highlights outside their
spoken segment.

This script rewrites every beat's highlight_fields to only the
fields actually mentioned in that beat's spoken transcript segment
(note sentence up to the next beat's note), across all lessons.
Runtime hiding of never-mentioned rows and sentence-level
highlighting lives in assets/studio.js (studioAlignApply).
Idempotent. Run: python3 scripts/fix_visual_alignment.py [--check]
"""
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

MT_MEANING = {
    ':20:': 'transaction reference', ':21:': 'related reference',
    ':23b:': 'bank operation code', ':25:': 'account identification',
    ':28c:': 'statement number sequence', ':30:': 'value date',
    ':32a:': 'value date currency amount',
    ':33b:': 'currency instructed amount',
    ':50a:': 'ordering customer', ':52a:': 'ordering institution',
    ':53a:': 'sender correspondent', ':54a:': 'receiver correspondent',
    ':56a:': 'intermediary institution',
    ':57a:': 'account with institution beneficiary bank',
    ':59a:': 'beneficiary customer', ':60f:': 'opening balance',
    ':60m:': 'opening balance', ':61:': 'statement line entry',
    ':62f:': 'closing balance', ':62m:': 'closing balance',
    ':70:': 'remittance information', ':71a:': 'details charges',
    ':71b:': 'charges', ':72:': 'sender receiver information',
    ':86:': 'information account owner',
}
EXPAND = {
    'grp': 'group', 'hdr': 'header', 'pmt': 'payment',
    'intr': 'interbank', 'bk': 'bank', 'sttlm': 'settlement',
    'amt': 'amount', 'dt': 'date', 'inf': 'information',
    'dbtr': 'debtor', 'cdtr': 'creditor', 'agt': 'agent',
    'acct': 'account', 'chrgs': 'charges', 'rmt': 'remittance',
    'rltd': 'related', 'reqd': 'requested', 'exctn': 'execution',
    'instd': 'instructed', 'orgnl': 'original', 'tx': 'transaction',
    'sts': 'status', 'purp': 'purpose', 'nm': 'name',
    'pstl': 'postal', 'adr': 'address', 'bal': 'balance',
    'ntry': 'entry', 'bookg': 'booking', 'val': 'value',
    'cdt': 'credit', 'dbt': 'debit', 'ind': 'indicator',
    'dtls': 'details', 'addtl': 'additional', 'msg': 'message',
    'cre': 'creation', 'tm': 'time', 'nb': 'number',
    'txs': 'transactions', 'ctrl': 'control', 'instr': 'instruction',
    'mtd': 'method', 'fin': 'financial', 'instn': 'institution',
    'clr': 'clearing', 'sys': 'system', 'mbr': 'member',
    'id': 'identification', 'ref': 'reference', 'ccy': 'currency',
    'xchg': 'exchange', 'ultmt': 'ultimate', 'initg': 'initiating',
    'pty': 'party', 'svc': 'service', 'lvl': 'level',
    'ctgy': 'category', 'lcl': 'local', 'schme': 'scheme',
    'prtry': 'proprietary', 'issr': 'issuer',
    'endtoend': 'end to end',
}
GENERIC = {'bank', 'payment', 'account', 'customer', 'field',
           'message', 'the', 'and', 'for', 'with', 'from'}


def tokens(raw):
    spaced = re.sub(r'([a-z0-9])([A-Z])', r'\1 \2', raw)
    spaced = re.sub(r'([A-Z]+)([A-Z][a-z])', r'\1 \2', spaced).lower()
    out = set()
    for w in re.split(r'[^a-z0-9]+', spaced):
        if not w:
            continue
        for x in EXPAND.get(w, w).split():
            if len(x) > 3 and x.endswith('s'):
                x = x[:-1]
            if x and x not in GENERIC:
                out.add(x)
    return out


def mentioned(fid, text_low):
    low = fid.lower()
    if re.match(r'beat-\d+$', low):
        return False
    m = re.match(r':(\d+)([a-z])?:$', low)
    if m:
        if low in text_low:
            return True
        if re.search(r'field\s*' + m.group(1) + (m.group(2) or '[a-z]?') + r'\b', text_low):
            return True
        if m.group(2) and re.search(r'\b' + m.group(1) + m.group(2) + r'\b', text_low):
            return True
        meaning = MT_MEANING.get(low, '')
        toks = [w for w in meaning.split() if len(w) > 3]
        return bool(toks) and all(w in text_low for w in toks)
    if low in text_low:
        return True
    spaced = re.sub(r'[-_]+', ' ', low)
    if spaced != low and spaced in text_low:
        return True
    toks = tokens(fid)
    return bool(toks) and all(re.search(r'\b' + re.escape(t), text_low) for t in toks)


def beat_segments(scene):
    tr = scene.get('transcript', '')
    starts, pos = [], 0
    for b in scene.get('beats', []):
        key = (b.get('note') or '')[:60]
        at = tr.find(key, pos) if key else -1
        starts.append(at)
        if at != -1:
            pos = at + 1
    segs = []
    for i, b in enumerate(scene.get('beats', [])):
        if starts[i] == -1:
            segs.append((b.get('title') or '') + ' ' + (b.get('note') or ''))
            continue
        end = len(tr)
        for j in range(i + 1, len(starts)):
            if starts[j] != -1:
                end = starts[j]
                break
        segs.append(tr[starts[i]:end])
    return segs


PUSH = re.compile(r'(__PA_STUDIO_QUEUE\.push\(\[[^,]+, )(\{.*?\})(\]\);)', re.S)


def main():
    check = '--check' in sys.argv
    lessons = changed_files = hl_before = hl_after = 0
    rows = rows_never = lessons_never = 0
    for path in sorted(glob.glob(os.path.join(ROOT, 'lessons', '*.html'))):
        h = open(path, errors='ignore').read()
        # Player69 (owner 20 Dec 2026): lessons with a replacement
        # MP4 have their old scene/table deleted; the MP4 is the
        # only visual, so beat field highlights no longer apply.
        if 'pth-current-video' in h:
            continue
        m = PUSH.search(h)
        if not m:
            continue
        d = json.loads(m.group(2))
        lessons += 1
        dirty = False
        for scene in d.get('scenes', []):
            tr_low = (scene.get('transcript', '') + ' ' +
                      scene.get('title', '')).lower()
            field_ids = list(dict.fromkeys(
                re.findall(r'data-field="([^"]+)"', h)))
            field_ids = [f for f in field_ids
                         if not re.match(r'beat-\d+$', f)]
            rows += len(field_ids)
            never = [f for f in field_ids if not mentioned(f, tr_low)]
            rows_never += len(never)
            if never:
                lessons_never += 1
            segs = beat_segments(scene)
            for beat, seg in zip(scene.get('beats', []), segs):
                seg_low = (seg + ' ' + (beat.get('title') or '')).lower()
                old = beat.get('highlight_fields', [])
                hl_before += len(old)
                # Only fields this lesson's visual actually has and
                # the spoken segment actually mentions, in visual
                # order, capped at 3 like the runtime auto-map.
                new = [f for f in field_ids if mentioned(f, seg_low)][:3]
                hl_after += len(new)
                if new != old:
                    beat['highlight_fields'] = new
                    dirty = True
        if dirty:
            changed_files += 1
            if not check:
                h = PUSH.sub(lambda mm: mm.group(1) +
                             json.dumps(d, ensure_ascii=False) +
                             mm.group(3), h, count=1)
                open(path, 'w').write(h)
    print(f'lessons={lessons} files_changed={changed_files} '
          f'highlights {hl_before}->{hl_after} '
          f'field_rows={rows} never_mentioned={rows_never} '
          f'lessons_with_never={lessons_never} check={check}')
    if check and changed_files:
        print('FAIL alignment: beat highlights not transcript-derived')
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
