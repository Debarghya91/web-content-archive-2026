#!/usr/bin/env python3
"""Concise professional About-the-author card, idempotent. No personal LinkedIn."""
import pathlib, re
ROOT = pathlib.Path(__file__).resolve().parent.parent
INK = "color:#24314d !important;font-family:Inter,system-ui,-apple-system,sans-serif;font-weight:400"
BLOCK = f"""<!-- pf-author-profile --><section class="pf-author-profile" aria-label="About the author" style="margin:36px auto;max-width:860px;background:#fbfaf7;color:#24314d !important;border:1px solid #e3ddcf;border-radius:20px;padding:30px 34px;text-align:left;font-family:Inter,system-ui,-apple-system,sans-serif;box-shadow:0 12px 34px rgba(13,28,56,.08)">
<p style="margin:0 0 20px;font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#8a6d1f !important;font-family:Inter,system-ui,sans-serif;font-weight:600">About the author</p>
<div style="display:flex;gap:24px;align-items:flex-start;flex-wrap:wrap">
<img src="/assets/author-linkedin-dp.jpg?v=20261223author3" alt="Debarghya Mondal, Founder and Lead Payments Trainer" width="104" height="104" loading="lazy" style="width:104px;height:104px;border-radius:50%;object-fit:cover;border:2px solid #d8c690;outline:6px solid #f3ecd9;flex:0 0 auto;background:#fff">
<div style="flex:1 1 340px;min-width:260px">
<h2 style="margin:0 0 4px;color:#0d1c38 !important;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.2;font-weight:600">Debarghya Mondal</h2>
<p style="margin:0 0 14px;font-size:15px;color:#5b6b87 !important;font-family:Inter,system-ui,sans-serif;font-weight:500">Founder &amp; Lead Payments Trainer, Payments Training Hub</p>
<p style="margin:0 0 12px;font-size:15.5px;line-height:1.75;{INK}">Debarghya is a Senior Business Analyst specialising in payments transformation, with nine years in payments and 12 years in IT. He writes every lesson here himself.</p>
<p style="margin:0 0 16px;font-size:15.5px;line-height:1.75;{INK}">His work follows the end-to-end payment lifecycle, from initiation and screening through clearing, settlement and reconciliation, and how channels, payment hubs, core banking and scheme gateways integrate and interact. Every lesson is checked against scheme and standards documentation and real message samples.</p>
<p style="margin:0 0 16px;font-size:13.5px;line-height:1.7;color:#5b6b87 !important;font-family:Inter,system-ui,sans-serif;font-weight:500">PGPM (MBA) &nbsp;&middot;&nbsp; ISO 20022 &amp; SWIFT &nbsp;&middot;&nbsp; Cross-border payments &nbsp;&middot;&nbsp; APIs &amp; systems integration</p>
<p style="margin:0;font-size:14px;line-height:1.7;{INK}"><a href="/founder" style="color:#8a6d1f !important;font-weight:600;text-decoration:underline;text-underline-offset:3px">Full founder profile</a> &nbsp;&middot;&nbsp; <a href="/editorial-standards" style="color:#8a6d1f !important;font-weight:600;text-decoration:underline;text-underline-offset:3px">Editorial standards</a></p>
</div></div>
</section><!-- /pf-author-profile -->"""

changed = []
for p in sorted(ROOT.rglob("*.html")):
    s = p.read_text(errors="ignore"); orig = s
    # founder hero variant has different margin; normalise by replacing whole block
    s = re.sub(r"<!-- pf-author-profile -->.*?<!-- /pf-author-profile -->", lambda m: BLOCK, s, flags=re.S)
    if s != orig:
        p.write_text(s); changed.append(str(p.relative_to(ROOT)))
print(len(changed), "files changed")
assert "linkedin.com/in" not in BLOCK
words = len(re.sub(r"<[^>]+>", " ", BLOCK).split())
print("visible words:", words)
