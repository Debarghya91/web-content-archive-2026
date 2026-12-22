#!/usr/bin/env python3
"""Idempotent: rich About-the-author block + safe Person/Organization schema on SEO pages.
Name shown per owner order 23 Dec 2026. Facts: 12 years in IT, nine years in payments, PGPM (MBA)."""
import json, re, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGES = ["business-analyst-payments-training.html","payments-domain-training.html",
"banking-business-analyst-training.html","payments-training.html","payments-ba-complete-guide.html",
"about.html","founder.html","payments-business-analyst-training.html","payments-business-analyst-course.html",
"free-kit-iso-20022-swift-messaging.html","free-kit-payment-investigations.html",
"free-kit-payments-ba-interview.html","free-kit-payments-ba-starter.html",
"iso-20022-training-course.html","payment-processing-training.html","payment-systems-training.html",
"rtgs-vs-ach.html","swift-payments-training.html",
"guides/four-party-card-scheme-flow.html","guides/card-authorisation-capture-clearing-settlement.html",
"guides/ach-vs-wire-vs-fednow-vs-faster-payments.html","guides/payments-ba-user-stories.html",
"guides/payments-glossary-cheat-sheet.html"]

# Explicit soft-white colour on every text element: global p/li rules otherwise
# override the section colour and render dark text on the navy card.
W = "color:#f8faff !important;font-family:Inter,system-ui,sans-serif;font-weight:400"
BLOCK = f"""<!-- pf-author-profile --><section class="pf-author-profile" aria-label="About the author" style="margin:28px auto;max-width:900px;background:#0f1e3d;color:#f8faff !important;border:1px solid #c9a227;border-radius:14px;padding:22px 24px;text-align:left;font-family:Inter,system-ui,sans-serif">
<div style="display:flex;gap:20px;align-items:flex-start;flex-wrap:wrap">
<img src="/assets/author-linkedin-dp.jpg?v=20261223author2" alt="Debarghya Mondal, Founder and Lead Payments Trainer" width="112" height="112" loading="lazy" style="width:112px;height:112px;border-radius:50%;object-fit:cover;border:3px solid #c9a227;flex:0 0 auto;background:#fff">
<div style="flex:1 1 320px;min-width:260px">
<h2 style="margin:0 0 6px;color:#ffffff !important;font-family:Inter,system-ui,sans-serif;font-weight:600">About the author: Debarghya Mondal</h2>
<p style="margin:0 0 10px;line-height:1.65;color:#ffd166 !important;font-family:Inter,system-ui,sans-serif;font-weight:600">Founder &amp; Lead Payments Trainer, Payments Training Hub</p>
<p style="margin:0 0 10px;line-height:1.65;{W}">Payments Training Hub is written by <strong style="color:#ffffff !important;font-weight:600">Debarghya Mondal</strong>, a working <strong style="color:#ffffff !important;font-weight:600">Senior Business Analyst in payments transformation</strong> with <strong style="color:#ffffff !important;font-weight:600">12 years of experience in IT</strong>, including <strong style="color:#ffffff !important;font-weight:600">nine years specialising in payments</strong>, and a <strong style="color:#ffffff !important;font-weight:600">PGPM (MBA)</strong>. The lessons are drawn from live banking delivery: ISO 20022 migrations, SWIFT cross-border transformation, clearing and settlement integration, payment investigations, exceptions and reconciliation.</p>
<ul style="margin:0 0 10px;padding-left:20px;line-height:1.65;{W}">
<li style="{W}"><strong style="color:#ffffff !important;font-weight:600">12 years in IT</strong> across banking technology and business analysis.</li>
<li style="{W}"><strong style="color:#ffffff !important;font-weight:600">Nine years in payments</strong>: initiation, clearing, settlement, exceptions, investigations and reconciliation.</li>
<li style="{W}"><strong style="color:#ffffff !important;font-weight:600">PGPM (MBA)</strong>, combining business analysis, product thinking and payments domain depth.</li>
<li style="{W}">Expertise in SWIFT and ISO 20022 messaging, domestic and cross-border rails, cards, APIs and payment architecture.</li>
<li style="{W}">Every lesson is checked against scheme documentation; real messages, real failures and real investigations, not textbook theory.</li>
</ul>
<p style="margin:0;line-height:1.65;{W}">Read more on the <a href="/founder" style="color:#ffd166 !important">Who writes Payments Training Hub</a> page, see our <a href="/editorial-standards" style="color:#ffd166 !important">editorial standards</a>, or start with the <a href="/free-lessons" style="color:#ffd166 !important">free video lessons</a>.</p>
</div></div>
</section><!-- /pf-author-profile -->"""

SCHEMA = {"@context":"https://schema.org","@graph":[
 {"@type":"Organization","@id":"https://www.paymentstraininghub.com/#organization","name":"Payments Training Hub","url":"https://www.paymentstraininghub.com","sameAs":["https://www.linkedin.com/company/payments-training-hub"]},
 {"@type":"Person","@id":"https://www.paymentstraininghub.com/founder#author","url":"https://www.paymentstraininghub.com/founder",
  "name":"Debarghya Mondal","jobTitle":"Founder & Lead Payments Trainer; Senior Business Analyst, Payments Transformation",
  "image":"https://www.paymentstraininghub.com/assets/author-linkedin-dp.jpg",
  "description":"Debarghya Mondal, Founder and Lead Payments Trainer at Payments Training Hub. Working payments practitioner with 12 years of experience in IT, including nine years specialising in payments, and a PGPM (MBA). Writes Payments Training Hub lessons from live banking delivery: ISO 20022 migrations, SWIFT cross-border transformation, clearing and settlement, investigations, exceptions and reconciliation.",
  "worksFor":{"@id":"https://www.paymentstraininghub.com/#organization"},
  "hasCredential":{"@type":"EducationalOccupationalCredential","credentialCategory":"degree","name":"PGPM (MBA)"},
  "knowsAbout":["Payments business analysis","SWIFT","ISO 20022","Clearing and settlement","Cross-border payments","Payment investigations","Cards","Payment architecture","Reconciliation"]}]}
SCRIPT = '<script type="application/ld+json" data-pf-author-schema>' + json.dumps(SCHEMA) + '</script>'

changed=[]
for name in PAGES:
    p = ROOT/name
    if not p.exists(): print("missing",name); continue
    s = p.read_text(); orig=s
    # remove prior block/schema and old thin author card
    s = re.sub(r'<!-- pf-author-profile -->.*?<!-- /pf-author-profile -->', '', s, flags=re.S)
    s = re.sub(r'<script type="application/ld\+json" data-pf-author-schema>.*?</script>', '', s, flags=re.S)
    s = re.sub(r'<h2 class="pf-section-header">About the author</h2>\s*<div class="pf-card"><p>This [^<]*?is written by.*?</div>', '', s, flags=re.S)
    s = re.sub(r'<div class="lesson-box"><h2>About the author</h2>.*?</div>', '', s, flags=re.S)
    # insert block before </main> (fallback footer)
    if '</main>' in s: s = s.replace('</main>', BLOCK+'</main>',1)
    elif '<footer' in s: s = s.replace('<footer', BLOCK+'<footer',1)
    # schema before </head>
    if '</head>' in s: s = s.replace('</head>', SCRIPT+'</head>',1)
    if s!=orig:
        p.write_text(s); changed.append(name)
print("changed:",changed)
