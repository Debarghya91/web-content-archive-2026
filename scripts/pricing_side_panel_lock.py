#!/usr/bin/env python3
"""Pricing side-panel lock (23 Dec 2026).

Root cause: assets/pf-theme.css "no clutter" rule hid the Pricing drawer
row with display:none!important, so Pricing never showed in the side
panel even though markup order was Home -> Pricing -> Courses.
Fix: remove pricing from the hide list, add an explicit visible lock,
force display in pf-drawer.js ensurePricingRow, add pf-drawer.js to the
two drawer pages missing it, and cache-bust pf-theme.css + pf-drawer.js
sitewide. Idempotent.
"""
import os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSS_V = "20261223pricingpanel1"
JS_V = "20261223pricingpanel1"
changed = []

def patch(path, fn):
    full = os.path.join(ROOT, path)
    s = open(full, encoding="utf-8").read()
    n = fn(s)
    if n != s:
        open(full, "w", encoding="utf-8").write(n)
        changed.append(path)

def fix_css(s):
    s = s.replace('#pfDrawer .pf-drawer-row[data-drawer="pricing"],', '')
    lock = ('/* PRICING SIDE PANEL LOCK (23 Dec 2026): Pricing always visible '
            'immediately after Home, signed in or out. */\n'
            '#pfDrawer .pf-drawer-row[data-drawer="pricing"]'
            '{display:flex!important;visibility:visible!important;opacity:1!important}\n')
    if 'PRICING SIDE PANEL LOCK' not in s:
        s = s.replace('/* Side panel: only approved labels, no clutter */',
                      '/* Side panel: only approved labels, no clutter */\n' + lock)
    return s

def fix_js(s):
    old = "  row.style.display = '';"
    new = "  row.style.setProperty('display','flex','important');"
    return s.replace(old, new)

patch('assets/pf-theme.css', fix_css)
patch('assets/pf-drawer.js', fix_js)

for root, dirs, files in os.walk(ROOT):
    dirs[:] = [d for d in dirs if d != '.git']
    for f in files:
        if not f.endswith('.html'):
            continue
        p = os.path.relpath(os.path.join(root, f), ROOT)
        def bump(s, p=p):
            s = re.sub(r'pf-theme\.css\?v=[A-Za-z0-9_-]+',
                       'pf-theme.css?v=' + CSS_V, s)
            s = re.sub(r'pf-drawer\.js\?v=[A-Za-z0-9_-]+',
                       'pf-drawer.js?v=' + JS_V, s)
            if 'id="pfDrawer"' in s and 'pf-drawer.js' not in s:
                depth = p.count(os.sep)
                prefix = '../' * depth + 'assets/'
                tag = '<script defer src="%spf-drawer.js?v=%s"></script>' % (prefix, JS_V)
                if '</body>' in s:
                    s = s.replace('</body>', tag + '</body>', 1)
                else:
                    s = s.rstrip() + '\n' + tag + '\n'
            return s
        patch(p, bump)

print('changed', len(changed), 'files')
for c in changed[:10]:
    print(' ', c)
