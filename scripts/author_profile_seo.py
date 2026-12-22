#!/usr/bin/env python3
"""Idempotent: rich About-the-author block + safe Person/Organization schema on SEO pages.
No personal name user-facing. Facts: 12 years in IT, nine years in payments, PGPM (MBA)."""
import json, re, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGES = ["business-analyst-payments-training.html","payments-domain-training.html",
"banking-business-analyst-training.html","payments-training.html","payments-ba-complete-guide.html",
"about.html","founder.html","payments-business-analyst-training.html","payments-business-analyst-course.html"]

BLOCK = """<!-- pf-author-profile --><section class="pf-author-profile" aria-label="About the author" style="margin:28px auto;max-width:900px;background:#0f1e3d;color:#f5f7ff;border:1px solid #c9a227;border-radius:14px;padding:22px 24px;text-align:left">
<h2 style="margin:0 0 6px;color:#fff">About the author</h2>
<p style="margin:0 0 10px;line-height:1.65">Payments Training Hub is written by a working <strong>Senior Business Analyst in payments transformation</strong> with <strong>12 years of experience in IT</strong>, including <strong>nine years specialising in payments</strong>, and a <strong>PGPM (MBA)</strong>. The lessons are drawn from live banking delivery: ISO 20022 migrations, SWIFT cross-border transformation, clearing and settlement integration, payment investigations, exceptions and reconciliation.</p>
<ul style="margin:0 0 10px;padding-left:20px;line-height:1.65">
<li><strong>12 years in IT</strong> across banking technology and business analysis.</li>
<li><strong>Nine years in payments</strong>: initiation, clearing, settlement, exceptions, investigations and reconciliation.</li>
<li><strong>PGPM (MBA)</strong>, combining business analysis, product thinking and payments domain depth.</li>
<li>Expertise in SWIFT and ISO 20022 messaging, domestic and cross-border rails, cards, APIs and payment architecture.</li>
<li>Every lesson is checked against scheme documentation; real messages, real failures and real investigations, not textbook theory.</li>
</ul>
<p style="margin:0;line-height:1.65">Read more on the <a href="founder" style="color:#ffd166">Who writes Payments Training Hub</a> page, or start with the <a href="free-lessons" style="color:#ffd166">free video lessons</a>.</p>
</section><!-- /pf-author-profile -->"""

SCHEMA = {"@context":"https://schema.org","@graph":[
 {"@type":"Organization","@id":"https://www.paymentstraininghub.com/#organization","name":"Payments Training Hub","url":"https://www.paymentstraininghub.com","sameAs":["https://www.linkedin.com/company/payments-training-hub"]},
 {"@type":"Person","@id":"https://www.paymentstraininghub.com/founder#author","url":"https://www.paymentstraininghub.com/founder",
  "jobTitle":"Senior Business Analyst, Payments Transformation",
  "description":"Working payments practitioner with 12 years of experience in IT, including nine years specialising in payments, and a PGPM (MBA). Writes Payments Training Hub lessons from live banking delivery: ISO 20022 migrations, SWIFT cross-border transformation, clearing and settlement, investigations, exceptions and reconciliation.",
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
    s = re.sub(r'<h2 class="pf-section-header">About the author</h2>\s*<div class="pf-card"><p>This (?:route|track|course) is written by.*?</div>', '', s, flags=re.S)
    # insert block before </main> (fallback footer)
    if '</main>' in s: s = s.replace('</main>', BLOCK+'</main>',1)
    elif '<footer' in s: s = s.replace('<footer', BLOCK+'<footer',1)
    # schema before </head>
    if '</head>' in s: s = s.replace('</head>', SCRIPT+'</head>',1)
    if s!=orig:
        p.write_text(s); changed.append(name)
print("changed:",changed)
