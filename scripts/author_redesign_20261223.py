#!/usr/bin/env python3
"""Professional About-the-author redesign, idempotent. No personal LinkedIn."""
import pathlib, re
ROOT = pathlib.Path(__file__).resolve().parent.parent
INK = "color:#24314d !important;font-family:Inter,system-ui,-apple-system,sans-serif;font-weight:400"
BLOCK = f"""<!-- pf-author-profile --><section class="pf-author-profile" aria-label="About the author" style="margin:36px auto;max-width:920px;background:#fbfaf7;color:#24314d !important;border:1px solid #e3ddcf;border-radius:20px;padding:34px 36px;text-align:left;font-family:Inter,system-ui,-apple-system,sans-serif;box-shadow:0 12px 34px rgba(13,28,56,.08)">
<p style="margin:0 0 22px;font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#8a6d1f !important;font-family:Inter,system-ui,sans-serif;font-weight:600">About the author</p>
<div style="display:flex;gap:26px;align-items:flex-start;flex-wrap:wrap">
<img src="/assets/author-linkedin-dp.jpg?v=20261223author3" alt="Debarghya Mondal, Founder and Lead Payments Trainer" width="120" height="120" loading="lazy" style="width:120px;height:120px;border-radius:50%;object-fit:cover;border:2px solid #d8c690;outline:6px solid #f3ecd9;flex:0 0 auto;background:#fff">
<div style="flex:1 1 340px;min-width:260px">
<h2 style="margin:0 0 4px;color:#0d1c38 !important;font-family:Georgia,'Times New Roman',serif;font-size:30px;line-height:1.2;font-weight:600">Debarghya Mondal</h2>
<p style="margin:0 0 14px;font-size:15px;color:#5b6b87 !important;font-family:Inter,system-ui,sans-serif;font-weight:500">Founder &amp; Lead Payments Trainer, Payments Training Hub</p>
<p style="margin:0 0 16px;font-size:15.5px;line-height:1.75;{INK}">A working <strong style="color:#0d1c38 !important;font-weight:600">Senior Business Analyst in payments transformation</strong>, Debarghya writes every lesson himself from the work banks actually do: turning scheme rules into requirements, tracing the end-to-end payment lifecycle from initiation to settlement, and working through what happens when it fails. His work covers how channels, payment hubs, core banking, screening, scheme gateways, accounting and notification systems integrate and interact, so every lesson shows the full journey, not isolated screens or messages. The teaching follows the payment, not the textbook.</p>
<div style="display:flex;flex-wrap:wrap;gap:8px;margin:0 0 4px">
<span style="background:#eef1f7;color:#0d1c38 !important;border:1px solid #d5dce9;border-radius:999px;padding:6px 13px;font-size:13px;font-weight:600;font-family:Inter,system-ui,sans-serif">12 years in IT</span>
<span style="background:#eef1f7;color:#0d1c38 !important;border:1px solid #d5dce9;border-radius:999px;padding:6px 13px;font-size:13px;font-weight:600;font-family:Inter,system-ui,sans-serif">Nine years in payments</span>
<span style="background:#eef1f7;color:#0d1c38 !important;border:1px solid #d5dce9;border-radius:999px;padding:6px 13px;font-size:13px;font-weight:600;font-family:Inter,system-ui,sans-serif">PGPM (MBA)</span>
<span style="background:#eef1f7;color:#0d1c38 !important;border:1px solid #d5dce9;border-radius:999px;padding:6px 13px;font-size:13px;font-weight:600;font-family:Inter,system-ui,sans-serif">Single-author academy</span>
</div>
</div></div>
<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:18px 26px;margin:26px 0 0;padding-top:24px;border-top:1px solid #e3ddcf">
<div><h3 style="margin:0 0 5px;font-size:14px;color:#0d1c38 !important;font-family:Inter,system-ui,sans-serif;font-weight:600">End-to-end payment lifecycle</h3><p style="margin:0;font-size:13.5px;line-height:1.65;{INK}">Initiation, validation, screening, limits and FX through clearing, settlement, posting, reconciliation, returns, recalls and exceptions.</p></div>
<div><h3 style="margin:0 0 5px;font-size:14px;color:#0d1c38 !important;font-family:Inter,system-ui,sans-serif;font-weight:600">ISO 20022 &amp; MT to MX</h3><p style="margin:0;font-size:13.5px;line-height:1.65;{INK}">Message mapping, structured data and implementation guides, translated into practical BA and operations language.</p></div>
<div><h3 style="margin:0 0 5px;font-size:14px;color:#0d1c38 !important;font-family:Inter,system-ui,sans-serif;font-weight:600">Cross-border &amp; SWIFT</h3><p style="margin:0;font-size:13.5px;line-height:1.65;{INK}">Correspondent banking, charges, tracking, investigations, returns, recalls and repair journeys.</p></div>
<div><h3 style="margin:0 0 5px;font-size:14px;color:#0d1c38 !important;font-family:Inter,system-ui,sans-serif;font-weight:600">APIs &amp; integrations</h3><p style="margin:0;font-size:13.5px;line-height:1.65;{INK}">Payment initiation and status APIs, field mapping, validation rules and the business rules behind the interface.</p></div>
<div><h3 style="margin:0 0 5px;font-size:14px;color:#0d1c38 !important;font-family:Inter,system-ui,sans-serif;font-weight:600">Systems integration</h3><p style="margin:0;font-size:13.5px;line-height:1.65;{INK}">How channels, payment hubs, core banking, sanctions screening, scheme gateways, accounting and alerts connect through APIs, queues and files.</p></div>
<div><h3 style="margin:0 0 5px;font-size:14px;color:#0d1c38 !important;font-family:Inter,system-ui,sans-serif;font-weight:600">How systems interact</h3><p style="margin:0;font-size:13.5px;line-height:1.65;{INK}">Statuses, acknowledgements, idempotency, retries, cut-offs, repair queues and reconciliation breaks across every handoff in the chain.</p></div>
</div>
<p style="margin:24px 0 0;font-size:14px;line-height:1.7;{INK}">Every lesson is checked against scheme and standards documentation, real message samples and operational failure cases. <a href="/founder" style="color:#8a6d1f !important;font-weight:600;text-decoration:underline;text-underline-offset:3px">Read the full founder profile</a> or see our <a href="/editorial-standards" style="color:#8a6d1f !important;font-weight:600;text-decoration:underline;text-underline-offset:3px">editorial standards</a>.</p>
</section><!-- /pf-author-profile -->"""

changed = []
for p in sorted(ROOT.rglob("*.html")):
    s = p.read_text(errors="ignore"); orig = s
    s = re.sub(r"<!-- pf-author-profile -->.*?<!-- /pf-author-profile -->", lambda m: BLOCK, s, flags=re.S)
    if s != orig:
        p.write_text(s); changed.append(str(p.relative_to(ROOT)))

# Founder hero: same professional treatment + fix literal style= + INK + artefacts
fp = ROOT / "founder.html"; s = fp.read_text(); orig = s
s = s.replace("style= + INK +", f'style="{INK}"')
hero = BLOCK.replace('margin:36px auto;max-width:920px', 'margin:26px 0;max-width:none')
if "pf-author-profile" not in s:
    s = re.sub(r'<div style="display:flex;gap:20px;align-items:center;flex-wrap:wrap;background:#ffffff;.*?</div></div>',
               lambda m: hero, s, count=1, flags=re.S)
if s != orig:
    fp.write_text(s); changed.append("founder.html")
print(len(changed), "files changed")
assert "linkedin.com/in" not in BLOCK
