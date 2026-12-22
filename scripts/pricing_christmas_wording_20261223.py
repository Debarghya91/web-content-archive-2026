#!/usr/bin/env python3
"""Pricing page Christmas wording + header/USD lock (23 Dec 2026).

Idempotent. Pricing page only; backend prices untouched.
- No FIRSTLAUNCH25 / launch-offer wording: Christmas offer only.
- No top search bar on Pricing; full "Payments Training Hub" brand.
- No duplicate Career Vault price box inside its card.
- Career Vault USD display is $24.99 only (matches ₹1,999 display);
  no $15.99 anywhere on the Pricing page.
"""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
p = ROOT / "pricing.html"
s = p.read_text()
old = s

# Christmas wording: replace the FIRSTLAUNCH25 paragraph wholesale,
# then any remaining launch wording.
s = re.sub(
    r"<p>The FIRSTLAUNCH25.*?</p>",
    "<p>The Christmas offer is already applied in the prices shown: "
    "Integrated Course ₹2,899, All-in-One ₹3,699 and Career Vault "
    "₹1,999. No code is needed at checkout. The 10 smaller courses "
    "bought individually cost ₹7,890, so the Integrated Course saves "
    "₹4,991 (63 percent). Adding Career Vault takes the individual "
    "total to ₹9,889, so All-in-One saves ₹6,190 (63 percent).</p>",
    s, flags=re.S)
s = s.replace("launch offer", "Christmas offer")
s = s.replace("Launch offer", "Christmas offer")
s = s.replace("launch code", "Christmas offer")

# Top search removed on Pricing (same as homepage); full brand name.
s = re.sub(r'<script defer src="assets/site-search\.js(?:\?[^"]*)?"></script>', "", s)
lock = ('<style data-pth-pricing-header-lock>'
        '.pf-topbar-app .pf-topbar-word{font-size:16px!important;'
        'overflow:visible!important;text-overflow:clip!important;'
        'white-space:nowrap!important}</style>')
if "data-pth-pricing-header-lock" not in s:
    s = s.replace("</head>", lock + "</head>", 1)

# Delete duplicate Career Vault price box inside its card.
s = re.sub(r'<div class="pth-vs-individual"[^>]*>Career Vault price:.*?</div>', "", s, flags=re.S)

# USD consistent with ₹1,999 display: $24.99 only, no $15.99, no strike.
s = s.replace('<div class="pth-usd"><s>$24.99</s> $15.99</div>',
              '<div class="pth-usd">$24.99</div>')
s = s.replace("$15.99", "$24.99")

# Cache-bust pricing assets.
s = re.sub(r"(assets/pricing-reel\.(?:css|js)\?v=)[^\"']+",
           r"\g<1>20261223christmasoffer2", s)

for bad in ("FIRSTLAUNCH25", "launch offer", "launch code",
            "assets/site-search.js", "$15.99", "Career Vault price:"):
    assert bad not in s, bad
assert "Christmas offer" in s and "$24.99" in s
assert "data-pth-pricing-header-lock" in s
assert '>Payments Training Hub</a>' in s

if s != old:
    p.write_text(s)
    print("changed pricing.html")
else:
    print("0 changes pricing.html")

# Guard lock so none of this returns.
g = ROOT / "scripts/check_player_table_guard.py"
t = g.read_text()
block = '''    # Pricing Christmas wording/header/USD lock (owner rule
    # 23 Dec 2026): no FIRSTLAUNCH25 or launch-offer wording, no
    # top search on Pricing, full brand name, no duplicate Career
    # Vault price box, Career Vault USD $24.99 only (no $15.99).
    for _bad in ("FIRSTLAUNCH25", "launch offer", "launch code",
                 "assets/site-search.js", "$15.99",
                 "Career Vault price:"):
        if _bad in pricing:
            fails.append(f"pricing.html: Christmas wording lock broken: {_bad}")
    for _needle in ("Christmas offer", "$24.99",
                    "data-pth-pricing-header-lock",
                    ">Payments Training Hub</a>"):
        if _needle not in pricing:
            fails.append(f"pricing.html: Christmas wording lock missing: {_needle}")
'''
if "Christmas wording lock" not in t:
    anchor = "    # Nav placement lock"
    assert anchor in t
    t = t.replace(anchor, block + anchor, 1)
    g.write_text(t)
    print("changed guard")
else:
    print("0 changes guard")
