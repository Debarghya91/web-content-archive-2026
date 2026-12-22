#!/usr/bin/env python3
"""Remove discount-code UI from checkout entirely (23 Dec 2026).

Idempotent. Referral code/credit UI stays; only the discount
(promo) input, Apply button, status line and URL autofill go.
"""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]

p = ROOT / "payment.html"
s = p.read_text(); old = s
s = s.replace("<summary>Discount or referral code</summary>",
              "<summary>Referral code</summary>")
s = re.sub(r'<p><label for="pa-promo-code">.*?</p>'
           r'<p class="pa-pay-note" id="pa-promo-status" role="status"></p>',
           "", s, flags=re.S)
s = s.replace("#pa-promo-code{width:min(220px,62%);padding:11px;border-radius:10px}\n", "")
s = re.sub(r"(assets/bundles\.js\?v=)[^\"']+", r"\g<1>20261223nodiscount1", s)
for bad in ("pa-promo-code", "pa-promo-apply", "pa-promo-status",
            "Enter discount code", "Discount or referral code"):
    assert bad not in s, bad
assert "pa-referral-code" in s
if s != old:
    p.write_text(s); print("changed payment.html")
else:
    print("0 changes payment.html")

b = ROOT / "assets/bundles.js"
t = b.read_text(); oldt = t
t = "\n".join(l for l in t.split("\n") if "[?&]promo=" not in l)
assert "[?&]promo=" not in t
if t != oldt:
    b.write_text(t); print("changed bundles.js")
else:
    print("0 changes bundles.js")

g = ROOT / "scripts/check_player_table_guard.py"
u = g.read_text()
block = '''    # No discount-code UI at checkout (owner rule 23 Dec 2026):
    # referral UI stays, discount input/Apply/status must not return.
    _payment = open(os.path.join(ROOT, "payment.html"), errors="ignore").read()
    for _bad in ("pa-promo-code", "pa-promo-apply", "pa-promo-status",
                 "Enter discount code", "Discount or referral code"):
        if _bad in _payment:
            fails.append(f"payment.html: discount-code UI returned: {_bad}")
    if "pa-referral-code" not in _payment:
        fails.append("payment.html: referral code UI missing")
'''
if "discount-code UI returned" not in u:
    anchor = "    # Nav placement lock"
    assert anchor in u
    u = u.replace(anchor, block + anchor, 1)
    g.write_text(u); print("changed guard")
else:
    print("0 changes guard")
