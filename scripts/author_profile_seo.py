#!/usr/bin/env python3
"""Idempotent: rich About-the-author block + safe Person/Organization schema on SEO pages.
Name shown per owner order 23 Dec 2026. Facts: 12 years in IT, nine years in payments, PGPM (MBA)."""
import json, re, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGES = ["index.html","business-analyst-payments-training.html","payments-domain-training.html",
"banking-business-analyst-training.html","payments-training.html","payments-ba-complete-guide.html",
"about.html","founder.html","payments-business-analyst-training.html","payments-business-analyst-course.html",
"free-kit-iso-20022-swift-messaging.html","free-kit-payment-investigations.html",
"free-kit-payments-ba-interview.html","free-kit-payments-ba-starter.html",
"iso-20022-training-course.html","payment-processing-training.html","payment-systems-training.html",
"rtgs-vs-ach.html","swift-payments-training.html",
"guides/four-party-card-scheme-flow.html","guides/card-authorisation-capture-clearing-settlement.html",
"guides/ach-vs-wire-vs-fednow-vs-faster-payments.html","guides/payments-ba-user-stories.html",
"guides/payments-glossary-cheat-sheet.html"]
PAGES += sorted(str(x.relative_to(ROOT)) for x in (ROOT/"guides").glob("*.html"))
PAGES = list(dict.fromkeys(PAGES))

# Explicit soft-white colour on every text element: global p/li rules otherwise
# override the section colour and render dark text on the navy card.
W = "color:#f8faff !important;font-family:Inter,system-ui,sans-serif;font-weight:400"
BLOCK = f"""<!-- pf-author-profile --><section class="pf-author-profile" aria-label="About the author" style="margin:28px auto;max-width:900px;background:#0f1e3d;color:#f8faff !important;border:1px solid #c9a227;border-radius:14px;padding:22px 24px;text-align:left;font-family:Inter,system-ui,sans-serif">
<div style="display:flex;gap:20px;align-items:flex-start;flex-wrap:wrap">
<img src="/assets/author-linkedin-dp.jpg?v=20261223author3" alt="Debarghya Mondal, Founder and Lead Payments Trainer" width="112" height="112" loading="lazy" style="width:112px;height:112px;border-radius:50%;object-fit:cover;border:3px solid #c9a227;flex:0 0 auto;background:#fff">
<div style="flex:1 1 320px;min-width:260px">
<h2 style="margin:0 0 6px;color:#ffffff !important;font-family:Inter,system-ui,sans-serif;font-weight:600">About the author: Debarghya Mondal</h2>
<p style="margin:0 0 10px;line-height:1.65;color:#ffd166 !important;font-family:Inter,system-ui,sans-serif;font-weight:600">Founder &amp; Lead Payments Trainer, Payments Training Hub</p>
<p style="margin:0 0 10px;line-height:1.65;{W}"><strong style="color:#ffffff !important;font-weight:600">Debarghya Mondal</strong> is a working <strong style="color:#ffffff !important;font-weight:600">Senior Business Analyst in payments transformation</strong> with <strong style="color:#ffffff !important;font-weight:600">12 years in IT</strong>, including <strong style="color:#ffffff !important;font-weight:600">nine years in payments</strong>, and a <strong style="color:#ffffff !important;font-weight:600">PGPM (MBA)</strong>. His work sits where customer journeys, payment messages, bank systems and operations meet, so the lessons explain not only what a message contains, but how a payment moves, where it can fail and what teams do next.</p>
<ul style="margin:0 0 10px;padding-left:20px;line-height:1.65;{W}">
<li style="{W}"><strong style="color:#ffffff !important;font-weight:600">Payments transformation:</strong> end-to-end customer journeys from initiation and validation through clearing, settlement, posting, exceptions and reconciliation.</li>
<li style="{W}"><strong style="color:#ffffff !important;font-weight:600">ISO 20022 transformation:</strong> MT to MX migration, message mapping, structured data, customer implementation guides and standards documentation such as MyStandards, translated into practical BA and operations language.</li>
<li style="{W}"><strong style="color:#ffffff !important;font-weight:600">Cross-border payments:</strong> SWIFT messaging, correspondent banking, charges, tracking, investigations, returns, recalls and repair journeys.</li>
<li style="{W}"><strong style="color:#ffffff !important;font-weight:600">API integrations:</strong> payment initiation and status APIs, field mapping, validation rules, error handling and the business rules behind the interface.</li>
<li style="{W}"><strong style="color:#ffffff !important;font-weight:600">Checked against source material:</strong> scheme and standards documentation, real message samples and operational failure cases, with the reasoning shown rather than textbook definitions alone.</li>
</ul>
<p style="margin:0;line-height:1.65;{W}">Read more on the <a href="/founder" style="color:#ffd166 !important">Who writes Payments Training Hub</a> page, see our <a href="/editorial-standards" style="color:#ffd166 !important">editorial standards</a>, or start with the <a href="/free-lessons" style="color:#ffd166 !important">free video lessons</a>.</p>
</div></div>
</section><!-- /pf-author-profile -->"""

SCHEMA = {"@context":"https://schema.org","@graph":[
 {"@type":"Organization","@id":"https://www.paymentstraininghub.com/#organization","name":"Payments Training Hub","url":"https://www.paymentstraininghub.com","sameAs":["https://www.linkedin.com/company/payments-training-hub"]},
 {"@type":"Person","@id":"https://www.paymentstraininghub.com/founder#author","url":"https://www.paymentstraininghub.com/founder",
  "name":"Debarghya Mondal","jobTitle":"Founder & Lead Payments Trainer; Senior Business Analyst, Payments Transformation",
  "image":"https://www.paymentstraininghub.com/assets/author-linkedin-dp.jpg",
  "description":"Debarghya Mondal, Founder and Lead Payments Trainer at Payments Training Hub. Senior Business Analyst in payments transformation with 12 years in IT, including nine years in payments, and a PGPM (MBA). Experience across end-to-end customer payment journeys, ISO 20022 transformation, MT to MX migration, customer implementation guides and standards documentation such as MyStandards, SWIFT cross-border payments, API integrations, clearing, settlement, investigations, exceptions and reconciliation.",
  "worksFor":{"@id":"https://www.paymentstraininghub.com/#organization"},
  "hasCredential":{"@type":"EducationalOccupationalCredential","credentialCategory":"degree","name":"PGPM (MBA)"},
  "knowsAbout":["Payments transformation","End-to-end customer payment journeys","ISO 20022 transformation","MT to MX migration","Customer implementation guides","MyStandards","SWIFT","Cross-border payments","API integrations","Clearing and settlement","Payment investigations","Exceptions","Reconciliation","Cards","Payment architecture"]}]}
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
    # insert block before </main> (fallback footer); founder page carries the
    # full profile itself, so no duplicate card there (23 Dec 2026)
    if name == 'founder.html':
        pass
    elif '</main>' in s: s = s.replace('</main>', BLOCK+'</main>',1)
    elif '<footer' in s: s = s.replace('<footer', BLOCK+'<footer',1)
    # schema before </head>
    if '</head>' in s: s = s.replace('</head>', SCRIPT+'</head>',1)
    if s!=orig:
        p.write_text(s); changed.append(name)
print("changed:",changed)
