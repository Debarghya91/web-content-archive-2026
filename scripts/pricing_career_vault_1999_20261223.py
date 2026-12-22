#!/usr/bin/env python3
"""Pricing page only: display Career Vault at INR 1,999 and recalculate page maths.
Backend/checkout prices are intentionally untouched.
Maths: 7,890 + 1,999 = 9,889; 9,889 - 3,699 = 6,190 (63% rounded).
"""
from pathlib import Path
p = Path(__file__).resolve().parents[1] / "pricing.html"
s = p.read_text()
orig = s
repls = [
    ("Career Vault ₹1,799 saves <b style=\"color:#ffe066;font-size:18px\">₹200</b> vs its ₹1,999 regular price.",
     "Career Vault is ₹1,999."),
    ('<div class="pth-cross">₹1,999</div><div class="pth-price">₹1,799</div><span class="pth-save">Save ₹200</span>',
     '<div class="pth-price">₹1,999</div>'),
    ('Regular price: <b>₹1,999</b><br><span style="color:#c8102e;font-weight:900">🎅 Christmas offer: you save</span> <b>₹200 (10%)</b>',
     'Career Vault price: <b>₹1,999</b>'),
    ('<p class="price"><s>₹1,999</s> <b>₹1,799</b> ($15.99)</p>',
     '<p class="price"><b>₹1,999</b> ($15.99)</p>'),
    ("₹9,689", "₹9,889"),
    ("₹5,990", "₹6,190"),
    ("₹6,190 (62%)", "₹6,190 (63%)"),
    ("saves ₹6,190 (62 percent)", "saves ₹6,190 (63 percent)"),
    ("Buying everything separately costs ₹8,389.", "Buying everything separately costs ₹9,889."),
    ("1,799", "1,999"),
    ("pricing-reel.css?v=20261223nochaching1", "pricing-reel.css?v=20261223vault1999-1"),
    ("pricing-reel.js?v=20261223nochaching1", "pricing-reel.js?v=20261223vault1999-1"),
]
for a,b in repls:
    s = s.replace(a,b)
if s != orig:
    p.write_text(s)
    print("pricing.html updated")
else:
    print("no changes")
# hard checks
assert "1,799" not in s and "9,689" not in s and "5,990" not in s
assert "₹9,889" in s and "₹6,190" in s and "63%" in s
assert "pricing-reel.css?v=20261223vault1999-1" in s and "pricing-reel.js?v=20261223vault1999-1" in s
assert "Save ₹200" not in s and "you save</span> <b>₹200" not in s
print("checks pass")
