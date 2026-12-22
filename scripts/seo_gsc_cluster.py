#!/usr/bin/env python3
"""GSC-demand cluster guides (cheque/ICS, SFMS, SDMC) + strengthen exception/mapping/SEPA.
Idempotent. Author card copied verbatim from cheat-sheet guide."""
import json, re
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
BASE = "https://www.paymentstraininghub.com"
DATE = "23 December 2026"
template = (ROOT / "guides/clearing-vs-settlement.html").read_text()
head, rest = template.split("<main>", 1)
_, tail = rest.split("</main>", 1)
cheat = (ROOT / "guides/payments-glossary-cheat-sheet.html").read_text()
AUTHOR = cheat[cheat.find("<!-- pf-author-profile -->"):cheat.find("</section>", cheat.find("<!-- pf-author-profile -->")) + 10]
assert "Debarghya Mondal" in AUTHOR and "author-linkedin-dp" in AUTHOR

def page(slug, title, desc, crumb, body, faqs):
    h = head
    h = re.sub(r"<title>.*?</title>", f"<title>{title} | Payments Training Hub</title>", h, flags=re.S)
    for attr in ("description", "og:description", "twitter:description"):
        h = re.sub(rf'(<meta (?:name|property)="{attr}" content=")[^"]*(")',
                   lambda m: m.group(1) + desc + m.group(2), h)
    for attr in ("og:title", "twitter:title"):
        h = re.sub(rf'(<meta (?:name|property)="{attr}" content=")[^"]*(")',
                   lambda m: m.group(1) + title + " | Payments Training Hub" + m.group(2), h)
    h = h.replace(f"{BASE}/guides/clearing-vs-settlement", f"{BASE}/guides/{slug}")
    h = h.replace('"name": "Clearing vs Settlement"', f'"name": "{crumb}"')
    schema = {"@context": "https://schema.org", "@graph": [
        {"@type": "Article", "headline": title, "description": desc,
         "author": {"@type": "Person", "name": "Debarghya Mondal",
                    "jobTitle": "Founder & Lead Payments Trainer, Payments Training Hub",
                    "description": "12 years of IT experience, 9 years specialising in payments, PGPM (MBA).",
                    "image": f"{BASE}/assets/author-linkedin-dp.jpg"},
         "publisher": {"@type": "Organization", "name": "Payments Training Hub", "url": BASE},
         "mainEntityOfPage": f"{BASE}/guides/{slug}", "inLanguage": "en"},
        {"@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q,
             "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faqs]}]}
    h = h.replace("</head>", f'<script type="application/ld+json">{json.dumps(schema)}</script>\n</head>')
    faq_html = "<h2>Frequently asked questions</h2>" + "".join(
        f"<h3>{q}</h3><p>{a}</p>" for q, a in faqs)
    main = (f'<section class="section guide-page">\n<nav class="crumbs"><a href="../">Home</a> / '
            f'<a href="../guides">Guides</a> / {crumb}</nav>\n<h1>{title}</h1>\n'
            f'<p class="guide-meta">By Debarghya Mondal &middot; Last reviewed {DATE}</p>\n'
            + body + faq_html + "</section>\n" + AUTHOR + "\n")
    (ROOT / f"guides/{slug}.html").write_text(h + "<main>\n" + main + "</main>" + tail)
    return f"{BASE}/guides/{slug}"

LINKS = """<div class="lesson-box"><h2>Keep learning</h2><ul>
<li><a href="../payments-domain-training">Learning Payments Domain: the complete tutorial</a></li>
<li><a href="../business-analyst-payments-training">Payments BA learn: the step-by-step learning path</a></li>
<li><a href="payments-glossary-cheat-sheet">Free Payments Glossary and Message Flow Cheat Sheet</a></li>
<li><a href="../free-lessons">Watch the free payments video lessons</a></li></ul></div>"""

PAGES = []
PAGES.append(page(
 "cheque-clearing-image-clearing-system-explained",
 "Cheque Clearing and Image Clearing System Explained",
 "How cheque clearing works through the Image Clearing System (ICS): truncation, cheque truncation system CTS, clearing cycle, returns and settlement for payments BAs.",
 "Cheque Clearing and ICS",
 """<div class="lesson-box"><h2>Key takeaways</h2><ul>
 <li>Modern cheque clearing moves images and data, not paper: the physical cheque is truncated at the presenting bank.</li>
 <li>The Image Clearing System (ICS) and Cheque Truncation System (CTS) let banks exchange cheque images electronically for clearing and settlement.</li>
 <li>Funds are credited provisionally and become final only after the return window closes without a return.</li></ul></div>
 <h2>What is cheque clearing?</h2>
 <p>A cheque is a paper instruction from the drawer (the payer) to their bank, the drawee bank, to pay the payee. Clearing is the process by which the payee's bank, the collecting or presenting bank, presents the cheque to the drawee bank, the drawee verifies it, and the two banks settle the amount between themselves. Until clearing completes, the payee's credit is provisional: if the cheque is returned unpaid, for example for insufficient funds or a signature mismatch, the credit is reversed.</p>
 <h2>From paper movement to truncation</h2>
 <p>Historically, physical cheques travelled to a clearing house, which was slow and expensive. <b>Truncation</b> stops that movement: the presenting bank captures a scanned image of the cheque plus the MICR data (the magnetic ink line encoding the cheque number, bank and branch codes), and only the image and data travel onwards. The paper stays with the presenting bank or its archive. In India this is the Cheque Truncation System (CTS) operated through the National Payments Corporation of India (NPCI); similar image-based systems exist in the UK (the Image Clearing System run by Pay.UK), the United States (Check 21 substitute cheques and image exchange) and many other markets.</p>
 <h2>The clearing cycle step by step</h2>
 <table><thead><tr><th>Step</th><th>What happens</th></tr></thead><tbody>
 <tr><td>Deposit</td><td>Payee deposits the cheque at their bank, branch, ATM or mobile app.</td></tr>
 <tr><td>Capture</td><td>Presenting bank scans front and back, reads MICR data, applies image quality checks.</td></tr>
 <tr><td>Presentation</td><td>Image and data are sent through the clearing system to the drawee bank in a clearing session.</td></tr>
 <tr><td>Verification</td><td>Drawee bank checks funds, signature, date validity, alterations and stop-payment instructions.</td></tr>
 <tr><td>Return or honour</td><td>Unpaid cheques are returned with a reason code before the return cut-off; honoured cheques proceed.</td></tr>
 <tr><td>Settlement</td><td>Net positions between banks settle through settlement accounts, typically with the central bank.</td></tr>
 <tr><td>Final credit</td><td>Payee can safely withdraw once the return window has passed.</td></tr></tbody></table>
 <h2>Why cheques still matter to a payments BA</h2>
 <p>Cheque volumes fall every year, but cheque processing still drives requirements: image quality standards (grey-scale and black-and-white images, minimum resolution), duplicate detection, fraud controls on altered images, return reason codes, clearing session cut-offs, value dating, and reconciliation between the image archive, the clearing files and the core banking ledger. Mobile cheque deposit adds capture-quality and duplicate-presentment risks that must be specified explicitly. Related reading: <a href="clearing-vs-settlement">clearing vs settlement</a> and <a href="payment-exception-handling">payment exception handling</a>.</p>
 """ + LINKS,
 [("What is the Image Clearing System?",
   "The Image Clearing System is the electronic system through which banks exchange scanned cheque images and MICR data for clearing, instead of physically moving paper cheques to a clearing house."),
  ("What is cheque truncation?",
   "Cheque truncation means the physical cheque stops moving at the presenting bank, which captures its image and data; only the image travels to the drawee bank for verification and payment."),
  ("Why is a cheque credit provisional?",
   "The collecting bank credits the payee before the drawee bank has finally honoured the cheque. If the cheque is returned unpaid within the return window, the credit is reversed.")]))

PAGES.append(page(
 "sfms-structured-financial-messaging-system-explained",
 "SFMS Explained: Structured Financial Messaging System",
 "What SFMS (Structured Financial Messaging System) is, how Indian banks use it for RTGS, NEFT and trade messages, and how it compares with SWIFT, for payments BAs.",
 "SFMS Explained",
 """<div class="lesson-box"><h2>Key takeaways</h2><ul>
 <li>SFMS is India's domestic secure financial messaging system, developed by the Institute for Development and Research in Banking Technology (IDRBT).</li>
 <li>Banks use SFMS messaging inside India for RTGS, NEFT-related and trade finance communication, similar in role to SWIFT internationally.</li>
 <li>SFMS messages use structured formats with defined message types, and the system provides encryption, authentication and non-repudiation.</li></ul></div>
 <h2>What is SFMS?</h2>
 <p>The <b>Structured Financial Messaging System (SFMS)</b> is a secure messaging platform used by banks and financial institutions in India to exchange structured financial messages. It was developed by IDRBT, the research arm of the Reserve Bank of India, and is operated for the Indian banking community. Think of it as India's domestic counterpart to SWIFT: where SWIFT connects banks across borders, SFMS connects banks and the central bank within India.</p>
 <h2>Where SFMS is used</h2>
 <p>SFMS carries the messaging behind India's large-value and retail payment systems. RTGS (Real Time Gross Settlement) transactions are initiated and confirmed through SFMS message flows between participant banks and the Reserve Bank. Banks also use SFMS for trade finance messages such as letters of credit and guarantees in domestic trade, and for other structured interbank communication that needs auditability and legal certainty. Each participant connects through a secure interface, and messages are digitally signed so the sender cannot later deny sending them.</p>
 <h2>How an SFMS message flow works</h2>
 <table><thead><tr><th>Stage</th><th>What happens</th></tr></thead><tbody>
 <tr><td>Creation</td><td>The sending bank's application creates a structured message of a defined type, for example an RTGS payment instruction.</td></tr>
 <tr><td>Signing and encryption</td><td>The message is digitally signed and encrypted before leaving the bank.</td></tr>
 <tr><td>Routing</td><td>The SFMS hub validates and routes the message to the receiving participant or the central system.</td></tr>
 <tr><td>Processing</td><td>The receiver processes the instruction, for RTGS settling funds in central bank money in real time.</td></tr>
 <tr><td>Acknowledgement</td><td>Delivery and processing acknowledgements return to the sender, closing the audit trail.</td></tr></tbody></table>
 <h2>SFMS vs SWIFT</h2>
 <p>Both are messaging systems, not settlement systems: money settles in accounts, messages carry the instructions. SWIFT is a global cooperative used cross-border with MT and ISO 20022 MX message standards. SFMS is domestic to India, governed under the Reserve Bank's framework, with its own message formats aligned to Indian payment system needs. A payments BA working on Indian RTGS or trade projects will meet SFMS message types, interface specifications and acknowledgement handling; on cross-border projects the same skills transfer to SWIFT MT and ISO 20022. Related reading: <a href="swift-payments-explained">SWIFT payments explained</a> and <a href="rtgs-vs-neft-vs-imps-vs-upi">RTGS vs NEFT vs IMPS vs UPI</a>.</p>
 """ + LINKS,
 [("What is the full form of SFMS in banking?",
   "SFMS stands for Structured Financial Messaging System, India's secure domestic financial messaging platform developed by IDRBT."),
  ("Is SFMS the same as SWIFT?",
   "No. SWIFT is the global cross-border messaging network; SFMS is India's domestic messaging system used for RTGS, NEFT-related and trade finance messages within India."),
  ("Does SFMS move money?",
   "No, SFMS carries instructions and acknowledgements. The money itself settles in bank accounts, for RTGS in real time in central bank money.")]))

PAGES.append(page(
 "sdmc-full-form-in-banking",
 "SDMC Full Form in Banking Explained",
 "SDMC full form in banking: what SDMC means in Indian banking operations, where the term appears, and how it differs from similar abbreviations, for payments BAs.",
 "SDMC Full Form in Banking",
 """<div class="lesson-box"><h2>Key takeaways</h2><ul>
 <li>In Indian banking operations, SDMC commonly stands for Service Delivery Management Centre, a centralised operations unit handling service requests and back-office processing.</li>
 <li>Always confirm the expansion from context: the same abbreviation can mean different things in different banks and documents.</li>
 <li>Centralised service centres exist to standardise processing, controls and turnaround times across branches.</li></ul></div>
 <h2>SDMC full form</h2>
 <p>In Indian banking, <b>SDMC</b> most commonly expands to <b>Service Delivery Management Centre</b>. It is a centralised operations hub where a bank consolidates back-office and service-delivery work that branches previously handled locally: account opening verification, cheque processing support, customer service requests, document management and exception handling. Centralising this work lets the bank apply consistent controls, measure turnaround times and free branch staff for customer-facing work.</p>
 <h2>Why banks centralise service delivery</h2>
 <p>Payment and account operations generate large volumes of standardised work with strict cut-offs. A service delivery centre pools that work across regions, so peak loads in one area can be absorbed by capacity elsewhere, quality checks are uniform, and audit trails sit in one workflow system. For a payments business analyst, SDMC processes appear in requirements as workflow queues, maker-checker controls, service-level agreements (SLAs), exception routing and management information reporting.</p>
 <h2>Check the context before using the abbreviation</h2>
 <p>Banking abbreviations are reused aggressively. SDMC appears with other expansions outside banking operations, and even within a bank a project document may define it locally. In requirements, test cases and operating procedures, expand the term at first use and confirm it against the bank's own glossary. The same discipline applies to payment abbreviations such as CTS, ICS, SFMS and NEFT: the expansion is only safe when the document's context confirms it. Related reading: <a href="payments-glossary-cheat-sheet">payments glossary cheat sheet</a> and <a href="cheque-clearing-image-clearing-system-explained">cheque clearing and the Image Clearing System</a>.</p>
 """ + LINKS,
 [("What is the full form of SDMC in banking?",
   "In Indian banking operations SDMC commonly stands for Service Delivery Management Centre, a centralised back-office and service-delivery operations unit."),
  ("What does a Service Delivery Management Centre do?",
   "It centralises standardised operations such as account verification, service requests, document processing and exception handling, with uniform controls and turnaround-time measurement."),
  ("Can SDMC mean something else?",
   "Yes. Abbreviations are reused across industries and banks, so confirm the expansion from the document context and the bank's own glossary before using it.")]))

# Strengthen existing GSC-demand pages: add FAQ/H2 block + author card if absent
STRENGTHEN = {
 "payment-exception-handling": ("Payment exception management: the operating model",
   """<h2>Payment exception management: the operating model</h2>
 <p>Payment exception management is the discipline of detecting, queuing, investigating and resolving payments that cannot proceed straight through: rejects, returns, recalls, repairs, sanctions holds and reconciliation breaks. A mature operating model has five parts: automated detection rules that flag the exception at the earliest point; a single work queue with prioritisation by value, cut-off and customer impact; investigation tooling that shows the full message history and audit trail; clear ownership between operations, payments hub support and the business; and root-cause reporting that feeds defect fixes so the same exception stops recurring. Measure exception rate per thousand payments, average resolution time and repeat-exception rate; a falling exception rate is the real proof the model works.</p>"""),
 "mt-mx-field-mapping": ("MT to MX mapping table: how to read it",
   """<h2>MT to MX mapping table: how to read it</h2>
 <p>An MT to MX mapping table lists each MT field beside its ISO 20022 equivalent, for example MT103 field 20 (sender's reference) mapping towards the instruction identification, and field 70 (remittance information) mapping to structured or unstructured remittance data. Read every row with three questions: is the mapping one-to-one, one-to-many or many-to-one; what data is truncated or lost when MX data is squeezed back into MT limits; and which fields become mandatory or structured in MX, such as postal addresses and party identification. Those three answers decide translation rules, data-quality remediation and test cases for any MT to MX migration.</p>"""),
 "sepa-explained": ("SEPA payments: schemes at a glance",
   """<h2>SEPA payments: schemes at a glance</h2>
 <p>SEPA payments run on schemes managed by the European Payments Council: SEPA Credit Transfer (SCT) for standard euro credit transfers, SCT Inst for instant payments settled in seconds, and SEPA Direct Debit (SDD) in Core and B2B variants for collections. All use IBAN account identification and ISO 20022 XML messages, with clearing through systems such as STEP2 and RT1 and settlement in central bank money. For a payments BA, the scheme rulebooks define cut-offs, return and refund rights, mandate handling for direct debits and exception timelines, so requirements should cite the scheme and version explicitly.</p>"""),
}
for slug, (heading, block) in STRENGTHEN.items():
    p = ROOT / f"guides/{slug}.html"
    s = p.read_text()
    changed = False
    if heading not in s and "</main>" in s:
        s = s.replace("</main>", f'<section class="section guide-page">{block}{LINKS}</section>\n</main>', 1)
        changed = True
    if "pf-author-profile" not in s:
        s = s.replace("</main>", AUTHOR + "\n</main>", 1)
        changed = True
    if changed:
        p.write_text(s)
    PAGES.append(f"{BASE}/guides/{slug}")

# Sitemap: add new, refresh lastmod for strengthened
import xml.etree.ElementTree as ET
sm = ROOT / "sitemap.xml"
text = sm.read_text()
entries = re.findall(r"<url>.*?</url>", text, flags=re.S)
by_loc = {}
for e in entries:
    m = re.search(r"<loc>([^<]+)</loc>", e)
    if m: by_loc[m.group(1)] = e
for url in PAGES:
    entry = f"<url><loc>{url}</loc><lastmod>2026-12-23</lastmod></url>"
    by_loc[url] = entry
ordered = [by_loc[k] for k in sorted(by_loc)]
sm.write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
              + "\n".join(ordered) + "\n</urlset>\n")
ET.parse(sm)

# Guides index internal links
p = ROOT / "guides.html"
s = p.read_text()
if "cheque-clearing-image-clearing-system-explained" not in s:
    block = ('<section class="section"><h2>Cheque, SFMS and banking operations guides</h2><ul>'
             '<li><a href="guides/cheque-clearing-image-clearing-system-explained">Cheque clearing and Image Clearing System explained</a></li>'
             '<li><a href="guides/sfms-structured-financial-messaging-system-explained">SFMS: Structured Financial Messaging System explained</a></li>'
             '<li><a href="guides/sdmc-full-form-in-banking">SDMC full form in banking</a></li>'
             '<li><a href="guides/payment-exception-handling">Payment exception management guide</a></li>'
             '</ul></section>')
    p.write_text(s.replace("</main>", block + "</main>", 1))
print("pages:", PAGES, "sitemap urls:", len(ordered))
