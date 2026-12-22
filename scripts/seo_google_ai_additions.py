#!/usr/bin/env python3
"""Google AI additions: direct-answer blocks, tools/templates page + downloads,
changelog refresh, GA4 measurement events. Idempotent."""
import re
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
BASE = "https://www.paymentstraininghub.com"
DATE = "23 December 2026"
changed = []

def save(p, t):
    if not p.exists() or p.read_text() != t:
        p.write_text(t); changed.append(str(p.relative_to(ROOT)))

# 1) Direct-answer blocks on intent pages (visible, concise, citable)
ANSWERS = {
 "business-analyst-payments-training.html": ("How do you learn payments as a Business Analyst?",
  "Learn payments as a BA in this order: payment lifecycle and parties, clearing versus settlement, SWIFT and ISO 20022 messages, domestic rails such as SEPA, Faster Payments and UPI, then exceptions, investigations and reconciliation. Practise writing requirements, user stories and acceptance criteria against real payment flows at each step."),
 "payments-domain-training.html": ("What is the best way to learn the payments domain?",
  "The fastest route into the payments domain is structured, not random reading: start with how a payment moves from initiation to settlement, then message standards (SWIFT MT and ISO 20022), then scheme rules for the rails you will work on, and finally exceptions and investigations, where most real BA work happens."),
 "payments-training.html": ("What does payments training cover?",
  "Payments training covers how money moves between banks: initiation, clearing and settlement, SWIFT and ISO 20022 messaging, card, account-to-account and instant payment rails, plus the exception, investigation and reconciliation work that keeps payments accurate after they are sent."),
 "banking-business-analyst-training.html": ("What does a banking business analyst do in payments?",
  "A banking business analyst in payments translates scheme rules and business needs into requirements developers can build: payment flows, message mappings, validation rules, cut-offs, exception handling and reconciliation, tested end to end across customer journeys."),
 "payments-ba-complete-guide.html": ("What is a Payments BA?",
  "A Payments BA is a business analyst who specialises in how payments work inside banks: payment initiation, clearing, settlement, SWIFT and ISO 20022 messages, and the investigations and exceptions that follow, turning that knowledge into requirements, user stories and acceptance criteria."),
 "guides/clearing-vs-settlement.html": ("What is the difference between clearing and settlement?",
  "Clearing is exchanging and validating payment instructions between banks and working out who owes what. Settlement is the actual movement of money to discharge those obligations, usually through accounts at a central bank. Clearing decides the amounts; settlement pays them."),
 "guides/iso-20022-explained.html": ("What is ISO 20022?",
  "ISO 20022 is the global standard for financial messaging, using structured XML messages such as pain.001 for initiation and pacs.008 for interbank credit transfers. It replaces legacy SWIFT MT formats with richer, structured data for parties, remittance and charges."),
 "guides/mt202-cov-explained.html": ("What is an MT202 COV?",
  "MT202 COV is the SWIFT cover payment message: a bank-to-bank funds transfer that covers an underlying customer payment sent separately, typically an MT103. It carries the underlying customer details so the cover leg can be screened for sanctions and AML."),
 "guides/mt202-explained.html": ("What is an MT202?",
  "MT202 is the SWIFT general financial institution transfer message, used for bank-to-bank transfers of funds, for example moving money between nostro accounts. When it covers a customer payment, the MT202 COV variant must be used instead."),
 "guides/sepa-explained.html": ("What is SEPA?",
  "SEPA, the Single Euro Payments Area, lets euro payments move between participating European countries under common scheme rules: SEPA Credit Transfer, SEPA Instant Credit Transfer and SEPA Direct Debit, all using ISO 20022 messages and IBAN account identifiers."),
 "guides/payment-exception-handling.html": ("What is payment exception handling?",
  "Payment exception handling is resolving payments that cannot complete straight through: rejects, returns, recalls, repairs and investigations. Operations teams trace the payment, identify the failing rule or missing data, and repair, return or refund it within scheme timelines."),
 "faq.html": ("How do I start learning payments?",
  "Start with the free lessons to learn the payment lifecycle, then follow a structured path: clearing and settlement, SWIFT and ISO 20022, payment rails, and exceptions and investigations. Payments Training Hub organises this into courses for aspiring and working business analysts."),
}
for rel, (q, a) in ANSWERS.items():
    p = ROOT / rel
    if not p.exists() or "pf-direct-answer" in p.read_text():
        continue
    t = p.read_text()
    block = (f'<!-- pf-direct-answer --><section class="lesson-box" aria-label="Direct answer" '
             f'style="background:#0f1e3d;color:#f8faff;border-left:4px solid #c9a227;padding:1rem 1.25rem;margin:1rem 0">'
             f'<h2 style="margin-top:0">{q}</h2><p style="color:#f8faff">{a}</p></section>\n')
    # insert after first </h1> ... following paragraph end if present
    m = re.search(r"</h1>", t)
    if not m: continue
    end = t.find("</p>", m.end())
    pos = end + 4 if end != -1 else m.end()
    save(p, t[:pos] + "\n" + block + t[pos:])

# 2) Templates (downloadable, real files) + tools/templates guide page
tpl_dir = ROOT / "assets/templates"; tpl_dir.mkdir(parents=True, exist_ok=True)
TEMPLATES = {
 "payments-brd-template.md": "# Payments Business Requirements Document (BRD) Template\n\n## 1. Background and objective\n## 2. Scope: rails, currencies, customer segments in/out\n## 3. End-to-end customer journey (initiation to settlement)\n## 4. Functional requirements (numbered, testable)\n## 5. Message requirements: standards, fields, validation rules\n## 6. Cut-offs, value dating and processing windows\n## 7. Exceptions: rejects, returns, recalls, investigations\n## 8. Reconciliation and reporting\n## 9. Non-functional: volumes, availability, audit, screening\n## 10. Acceptance criteria and UAT scenarios\n",
 "payments-user-story-template.md": "# Payments User Story Template\n\nAs a [payer / operations analyst / relationship manager],\nI want [capability],\nSo that [business outcome].\n\n## Acceptance criteria (Given/When/Then)\n- Given a valid payment instruction, when it passes validation, then it is sent for clearing before the scheme cut-off.\n- Given a sanctions-screening hit, when the payment is held, then operations can release or reject it with a full audit trail.\n- Given a return from the beneficiary bank, when the return is received, then the payer is refunded and notified with the return reason.\n",
 "payment-investigation-checklist.md": "# Payment Investigation Checklist\n\n1. Confirm identifiers: UETR, end-to-end ID, transaction reference, value date, amount, currency.\n2. Establish status: initiated, cleared, settled, returned, recalled, under investigation.\n3. Check screening holds, cut-off misses and account restrictions.\n4. Trace each leg: payer bank, intermediaries, beneficiary bank, cover leg if any.\n5. Compare instructed versus executed amount, charges (OUR/SHA/BEN) and FX.\n6. Raise the correct enquiry message type for the scheme.\n7. Record timeline, evidence and customer communication.\n8. Close with root cause and preventive action.\n",
 "iso20022-field-mapping-template.csv": "Source field,Source format,Target element,Target path,Mandatory/Optional,Transformation rule,Example,Notes\nOrdering customer name,MT103 field 50K,Debtor name,Dbtr/Nm,M,Copy as-is,ACME LTD,Max 140 chars in pacs.008\nBeneficiary account,MT103 field 59,Credit account,CdtrAcct/Id/IBAN,O,Validate IBAN mod-97,DE89370400440532013000,IBAN preferred over other ID\nCharges,MT103 field 71A,Charge bearer,ChrgBr,M,OUR->DEBT SHA->SHAR BEN->CRED,SHAR,Map per CBPR+ usage guidelines\n",
 "uat-test-case-template.csv": "Test ID,Scenario,Preconditions,Steps,Expected result,Priority,Status\nUAT-001,Happy path credit transfer,Funded payer account,Submit payment before cut-off,Payment clears and settles same value date,High,\nUAT-002,Return handling,Beneficiary account closed,Submit payment,Return received payer refunded with reason,High,\nUAT-003,Screening hold,Beneficiary name matches watchlist,Submit payment,Payment held operations alerted audit trail created,High,\n",
}
for name, content in TEMPLATES.items():
    p = tpl_dir / name
    if not p.exists() or p.read_text() != content:
        p.write_text(content); changed.append(str(p.relative_to(ROOT)))

slug = "payments-ba-tools-and-templates"
page_path = ROOT / f"guides/{slug}.html"
if not page_path.exists():
    template = (ROOT / "guides/clearing-vs-settlement.html").read_text()
    head, rest = template.split("<main>", 1); _, tail = rest.split("</main>", 1)
    cheat = (ROOT / "guides/payments-glossary-cheat-sheet.html").read_text()
    author = cheat[cheat.find("<!-- pf-author-profile -->"):cheat.find("</section>", cheat.find("<!-- pf-author-profile -->")) + 10]
    head = re.sub(r"<title>.*?</title>", "<title>Payments BA Tools and Free Templates | Payments Training Hub</title>", head, flags=re.S)
    head = head.replace(f"{BASE}/guides/clearing-vs-settlement", f"{BASE}/guides/{slug}")
    rows = "".join(f'<li><a href="../assets/templates/{n}" download data-pf-event="template_download">{n}</a></li>' for n in TEMPLATES)
    body = f"""<section class="section guide-page">
<nav class="crumbs"><a href="../">Home</a> / <a href="../guides">Guides</a> / Payments BA Tools and Templates</nav>
<h1>Payments BA Tools and Free Templates</h1>
<p class="guide-meta">By Debarghya Mondal &middot; Last reviewed {DATE}</p>
<div class="lesson-box"><h2>What templates does a payments BA need?</h2>
<p>A payments business analyst repeatedly produces five artefacts: a business requirements document, user stories with acceptance criteria, ISO 20022 field mappings, UAT test cases and payment investigation records. Download free, ready-to-use templates for each below, plus links to the interactive tools on this site.</p></div>
<h2>Free downloadable templates</h2><ul>{rows}</ul>
<h2>Interactive tools</h2><ul>
<li><a href="../tools/xml-sandbox" data-pf-event="tool_click">ISO 20022 XML Sandbox</a></li>
<li><a href="../tools/investigation-lab" data-pf-event="tool_click">Payment Investigation Lab</a></li>
<li><a href="../tools/reconciliation-lab" data-pf-event="tool_click">Reconciliation Lab</a></li>
<li><a href="../tools/routing-decisions" data-pf-event="tool_click">Payment Routing Decisions</a></li>
<li><a href="payments-glossary-cheat-sheet">Payments Glossary and Message Flow Cheat Sheet (free PDF)</a></li></ul>
<h2>How to use them</h2>
<p>Start from the BRD template for scope and journeys, break requirements into user stories, map every field before development begins, and write UAT cases for the happy path, returns and screening holds at minimum. Keep investigation records structured so operations, compliance and the customer all read the same timeline.</p>
</section>
{author}
"""
    save(page_path, head + "<main>\n" + body + "</main>" + tail)

# guides index link
gi = ROOT / "guides.html"; t = gi.read_text()
if slug not in t:
    t = t.replace("</main>", f'<p><a href="guides/{slug}">Payments BA Tools and Free Templates</a></p>\n</main>', 1)
    save(gi, t)

# sitemap add
sm = ROOT / "sitemap.xml"; t = sm.read_text()
if f"/guides/{slug}<" not in t:
    entry = f"  <url><loc>{BASE}/guides/{slug}</loc><lastmod>2026-12-23</lastmod></url>\n"
    save(sm, t.replace("</urlset>", entry + "</urlset>"))

# 3) Changelog refresh: current version, dated entries, honest counts
cl = ROOT / "changelog.html"; t = cl.read_text()
if "2026.12" not in t:
    t = t.replace("Current version: 2026.11", "Current version: 2026.12")
    t = t.replace("Last reviewed: 11 November 2026", f"Last reviewed: {DATE}")
    entries = """<!-- pf-changelog-202612 --><h2>December 2026 updates</h2><ul>
<li>23 December 2026: author profile and editorial standards published with named author, experience and review policy; direct-answer blocks added to key guides; free Payments BA tools and templates page published; Google Analytics measurement installed.</li>
<li>23 December 2026: new guides on cheque clearing and the Image Clearing System, SFMS, SDMC, four-party card scheme flow, card authorisation to settlement, ACH versus wire versus FedNow versus Faster Payments, and payments BA user stories.</li>
<li>December 2026: Christmas offer pricing published with exact savings versus buying individual courses; Pricing added to the side panel after Home.</li>
</ul>
"""
    m = re.search(r"<h2>How rulebook updates are tracked</h2>", t)
    if m: t = t[:m.start()] + entries + t[m.start():]
    save(cl, t)

# 4) Measurement: GA4 events for key conversions, sitewide deferred script
js = ROOT / "assets/pf-measurement.js"
js_content = """/* Payments Training Hub measurement: GA4 conversion events. */
(function(){function fire(name,params){if(typeof gtag==='function'){gtag('event',name,params||{});}}
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a');if(!a)return;
var href=a.getAttribute('href')||'';var ev=a.getAttribute('data-pf-event');
if(ev){fire(ev,{link_url:href});return;}
if(/\\/pricing/.test(href))fire('pricing_click',{link_url:href});
else if(/free-lessons/.test(href))fire('free_lessons_click',{link_url:href});
else if(/\\/assets\\/templates\\//.test(href))fire('template_download',{link_url:href});
else if(/cheat-sheet\\.pdf/.test(href))fire('cheatsheet_download',{link_url:href});
else if(/^https?:\\/\\//.test(href)&&href.indexOf('paymentstraininghub.com')===-1)fire('outbound_click',{link_url:href});},true);})();
"""
if not js.exists() or js.read_text() != js_content:
    js.write_text(js_content); changed.append("assets/pf-measurement.js")
tag = '<script defer src="/assets/pf-measurement.js?v=20261223measure"></script>'
for p in ROOT.rglob("*.html"):
    if p.name.startswith("google"): continue
    t = p.read_text(errors="ignore")
    if "pf-measurement.js" in t or "</body>" not in t: continue
    save(p, t.replace("</body>", tag + "\n</body>", 1))

print(f"changed {len(changed)} files")
for c in changed[:20]: print(c)
