#!/usr/bin/env python3
"""Christmas pricing, 23 Dec 2026.

Career Vault Rs 1,799, Integrated Rs 2,899, All-in-One Rs 3,699.
Derived maths:
- Integrated: Rs 7,890 individually - Rs 2,899 = Rs 4,991 saved (63%).
- All-in-One: Rs 7,890 + Career Vault Rs 1,799 = Rs 9,689 individually;
  Rs 9,689 - Rs 3,699 = Rs 5,990 saved (62%).
- Career Vault: Rs 1,999 regular - Rs 1,799 = Rs 200 saved (10%).
- Integrated + Career Vault separately Rs 4,698; All-in-One saves Rs 999.
- Integrated -> All-in-One upgrade stays Rs 800.
- Career Vault -> All-in-One upgrade becomes Rs 1,900.
Idempotent. Lesson examples and MBA prices are deliberately excluded.
"""
import glob
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read(path):
    with open(path, encoding="utf-8", errors="ignore") as f:
        return f.read()


def write_if_changed(path, old, new, changed):
    if old != new:
        with open(path, "w", encoding="utf-8") as f:
            f.write(new)
        changed.append(os.path.relpath(path, ROOT))


def main():
    changed = []

    # Public marketing/course pages. Excluding lessons/ and mba-test-series/
    # protects unrelated worked examples and the separate MBA price list.
    pages = sorted(glob.glob(os.path.join(ROOT, "*.html")))
    pages += sorted(glob.glob(os.path.join(ROOT, "courses", "*.html")))
    for path in pages:
        old = read(path)
        s = old
        # Derived Christmas maths first, before the base prices move.
        s = s.replace("₹4,891", "₹4,991")
        s = s.replace("₹5,390", "₹5,990")
        s = s.replace("₹9,189", "₹9,689")
        s = s.replace("Save ₹2,000", "Save ₹2,100")
        s = s.replace("Save ₹3,199", "Save ₹3,299")
        s = s.replace("Save ₹700", "Save ₹200")
        s = s.replace("₹700 (35%)", "₹200 (10%)")
        s = s.replace("₹4,991 (62%)", "₹4,991 (63%)")
        s = s.replace("₹5,990 (59%)", "₹5,990 (62%)")
        s = s.replace("saves ₹4,991 (62 percent)", "saves ₹4,991 (63 percent)")
        s = s.replace("saves ₹5,990 (59 percent)", "saves ₹5,990 (62 percent)")
        s = s.replace("save ₹499", "save ₹999")
        s = s.replace('pf-bundle-bar pay" style="width:41%"',
                      'pf-bundle-bar pay" style="width:38%"')
        # Homepage/pricing Christmas banner Career Vault saving.
        s = s.replace("Career Vault saves <b style=\"color:#ffe066;font-size:19px\">₹700</b>",
                      "Career Vault saves <b style=\"color:#ffe066;font-size:19px\">₹200</b>")
        s = s.replace("Career Vault saves <b style=\"color:#ffe066;font-size:18px\">₹700</b>",
                      "Career Vault saves <b style=\"color:#ffe066;font-size:18px\">₹200</b>")
        # Base prices, visible and unicode-escaped schema/copy.
        s = s.replace("₹2,999", "₹2,899")
        s = s.replace("₹3,799", "₹3,699")
        s = s.replace("₹1,299", "₹1,799")
        s = s.replace("\\u20b92,999", "\\u20b92,899")
        s = s.replace("\\u20b93,799", "\\u20b93,699")
        s = s.replace("\\u20b91,299", "\\u20b91,799")
        s = s.replace('"price": "2999"', '"price": "2899"')
        s = s.replace('"price": "3799"', '"price": "3699"')
        s = s.replace('"price": "1299"', '"price": "1799"')
        # Christmas banners state the new price beside each saving.
        s = s.replace("Integrated Course saves <b", "Integrated Course ₹2,899 saves <b")
        s = s.replace("All-in-One saves <b", "All-in-One ₹3,699 saves <b")
        s = s.replace("Career Vault saves <b", "Career Vault ₹1,799 saves <b")
        write_if_changed(path, old, s, changed)

    # Checkout bundle data in payment.html: structured per-bundle update.
    path = os.path.join(ROOT, "payment.html")
    old = read(path)
    s = old
    updates = {
        "integrated": {"price_inr": 2899, "renewal_price_inr": 1450},
        "career-vault": {"price_inr": 1799, "renewal_price_inr": 900},
        "all-in-one": {"price_inr": 3699, "list_price_inr": 6998,
                       "renewal_price_inr": 1850},
        "all-in-one-upgrade": {"price_inr": 800, "list_price_inr": 1799},
        "all-in-one-from-vault": {"price_inr": 1900, "list_price_inr": 3699,
                                  "renewal_price_inr": 1900},
    }

    def bundle_repl(match):
        data = json.loads(match.group(2))
        for item in data:
            if item.get("id") in updates:
                item.update(updates[item["id"]])
        return match.group(1) + json.dumps(data, ensure_ascii=False) + match.group(3)

    s = re.sub(r'(<script id="pa-bundle-data"[^>]*>)(.*?)(</script>)',
               bundle_repl, s, flags=re.S)
    write_if_changed(path, old, s, changed)

    # bundles.js gate catalogue: Integrated sale price.
    path = os.path.join(ROOT, "assets", "bundles.js")
    old = read(path)
    s = old.replace('"integrated":{"name":"The Integrated Course","sale":2999',
                    '"integrated":{"name":"The Integrated Course","sale":2899')
    write_if_changed(path, old, s, changed)

    # auth.js offers and eligibility. Old full-price buyers keep eligibility:
    # accept both Rs 2,899 and the previous full price Rs 2,999. Likewise the
    # All-in-One popup recognises Rs 3,699 and previous Rs 3,799 purchases.
    path = os.path.join(ROOT, "assets", "auth.js")
    old = read(path)
    s = old
    s = s.replace("Career Vault owners get the Rs 2,500 / $30 upgrade",
                  "Career Vault owners get the Rs 1,900 / $30 upgrade")
    s = s.replace("Full-price Integrated buyers (₹2,999 / $35.99 recorded) get the\n   ₹800 / $10 upgrade; other Integrated buyers get Career Vault\n   ₹1,299 / $15.99; registered non-buyers get All-in-One\n   ₹3,799 / $45.99",
                  "Full-price Integrated buyers (₹2,899, or previous full price\n   ₹2,999, / $35.99 recorded) get the ₹800 / $10 upgrade; other\n   Integrated buyers get Career Vault ₹1,799 / $15.99; registered\n   non-buyers get All-in-One ₹3,699 / $45.99")
    s = s.replace("\\u20b93,799", "\\u20b93,699")
    s = s.replace("money('800','10'),was:money('1,299','15.99')",
                  "money('800','10'),was:money('1,799','15.99')")
    s = s.replace("price:money('1,299','15.99'),was:money('1,999','24.99')",
                  "price:money('1,799','15.99'),was:money('1,999','24.99')")
    s = s.replace("price:money('2,500','30.00'),was:money('3,799','45.99')",
                  "price:money('1,900','30.00'),was:money('3,699','45.99')")
    s = s.replace("price:money('3,799','45.99'),was:money('6,798','82.99')",
                  "price:money('3,699','45.99'),was:money('6,998','82.98')")
    s = s.replace("var price=cur==='USD'?'$45.99':'\\u20B93,799',was=cur==='USD'?'$82.99':'\\u20B96,798'",
                  "var price=cur==='USD'?'$45.99':'\\u20B93,699',was=cur==='USD'?'$82.98':'\\u20B96,998'")
    s = s.replace("(minor===299900&&(!cur||cur==='INR'))",
                  "((minor===289900||minor===299900)&&(!cur||cur==='INR'))")
    s = s.replace("(amt===2999&&(!cur||cur==='INR'))",
                  "((amt===2899||amt===2999)&&(!cur||cur==='INR'))")
    s = s.replace("((minor===379900||minor===359900)&&(!cur||cur==='INR'))",
                  "((minor===369900||minor===379900||minor===359900)&&(!cur||cur==='INR'))")
    s = s.replace("((amt===3799||amt===3599)&&(!cur||cur==='INR'))",
                  "((amt===3699||amt===3799||amt===3599)&&(!cur||cur==='INR'))")
    write_if_changed(path, old, s, changed)

    # Changelog entry, once.
    path = os.path.join(ROOT, "changelog.html")
    old = read(path)
    entry = ("<li>23 December 2026: Christmas pricing updated: Career Vault "
             "₹1,799, Integrated Course ₹2,899 and All-in-One ₹3,699, with "
             "savings recalculated against buying the smaller courses and "
             "Career Vault individually.</li>")
    s = old
    if entry not in s:
        marker = "<h2>December 2026 updates</h2><ul>"
        if marker in s:
            s = s.replace(marker, marker + entry, 1)
    write_if_changed(path, old, s, changed)

    print(f"changed {len(changed)} files")
    for item in changed:
        print(item)


if __name__ == "__main__":
    main()
