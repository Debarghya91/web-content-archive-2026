#!/usr/bin/env python3
"""Remaining Google SEO: missing cluster guides + glossary cheat-sheet asset.
Idempotent. Clones the guide shell (drawer/footer/scripts) from an existing guide."""
import json, re, textwrap
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = "https://www.paymentstraininghub.com"
DATE = "23 December 2026"
template = (ROOT / "guides/clearing-vs-settlement.html").read_text()
head, rest = template.split("<main>", 1)
_, tail = rest.split("</main>", 1)

AUTHOR = """<div class="lesson-box"><h2>About the author</h2>
<p>Written by the Lead Payments Trainer at Payments Training Hub: 12 years of IT experience,
including 9 years specialising in the payments domain, PGPM (MBA) qualified.
<a href="../about">More about Payments Training Hub</a>.</p></div>"""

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
         "author": {"@type": "Person", "name": "Lead Payments Trainer",
                    "jobTitle": "Lead Payments Trainer, Payments Training Hub",
                    "description": "12 years of IT experience, 9 years specialising in payments, PGPM (MBA)."},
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
            f'<p class="guide-meta">By Payments Training Hub &middot; Last reviewed {DATE}</p>\n'
            + body + faq_html + AUTHOR + "\n</section>\n")
    (ROOT / f"guides/{slug}.html").write_text(h + "<main>\n" + main + "</main>" + tail)
    return f"{BASE}/guides/{slug}"

LINKS = """<div class="lesson-box"><h2>Keep learning</h2><ul>
<li><a href="../payments-domain-training">Learning Payments Domain: the complete tutorial</a></li>
<li><a href="../business-analyst-payments-training">Payments BA learn: the step-by-step learning path</a></li>
<li><a href="payments-glossary-cheat-sheet">Free Payments Glossary and Message Flow Cheat Sheet</a></li>
<li><a href="../free-lessons">Watch the free payments video lessons</a></li></ul></div>"""

PAGES = []

PAGES.append(page(
 "four-party-card-scheme-flow", "Four-Party Card Scheme Flow Explained",
 "How a card payment moves between cardholder, merchant, acquirer, scheme and issuer in the four-party model, explained for payments business analysts.",
 "Four-Party Card Scheme Flow",
 """<div class="lesson-box"><h2>Key takeaways</h2><ul>
 <li>The four parties are the cardholder, the merchant, the acquirer and the issuer; the card scheme sets the rules and routes messages between them.</li>
 <li>Authorisation, clearing and settlement are three separate movements, often on different days.</li>
 <li>Interchange flows from acquirer to issuer and is the issuer's main card revenue.</li></ul></div>
 <h2>The four parties</h2>
 <p>A card payment looks instant at the till, but five actors cooperate behind it. The <b>cardholder</b> presents the card. The <b>merchant</b> accepts it. The merchant's bank, the <b>acquirer</b>, provides the terminal or payment gateway and pays the merchant. The cardholder's bank, the <b>issuer</b>, issued the card and holds the account or credit line. Between acquirer and issuer sits the <b>card scheme</b> (such as Visa or Mastercard), which owns the rulebook, the brand and the network that routes messages. Because the scheme is the referee rather than a party to the money, the model is called four-party.</p>
 <h2>Step 1: authorisation</h2>
 <p>When the card is tapped, the terminal sends an authorisation request through the acquirer and the scheme to the issuer. The issuer checks the card status, available funds or credit, fraud signals and velocity limits, then approves or declines within a second or two. An approval reserves the amount; no money has moved yet. This is why a pending transaction can reduce your available balance before it appears on your statement.</p>
 <h2>Step 2: clearing</h2>
 <p>Later, usually in a batch at the end of the day, the merchant submits the approved transactions for clearing. The acquirer sends clearing records through the scheme to each issuer. Clearing confirms the final amount, which can differ from the authorised amount, for example when a hotel adds incidentals or a restaurant adds a tip. The scheme calculates each participant's net position across millions of transactions.</p>
 <h2>Step 3: settlement and interchange</h2>
 <p>Settlement is the actual movement of money. The issuer pays the acquirer the transaction amount minus <b>interchange</b>, a fee set by the scheme that compensates the issuer for funding, fraud risk and rewards. The acquirer then pays the merchant, deducting its own margin and scheme fees. The cardholder sees the debit or credit-card bill entry. In most markets the merchant is funded one to three business days after the sale.</p>
 <table><thead><tr><th>Stage</th><th>What moves</th><th>When</th></tr></thead><tbody>
 <tr><td>Authorisation</td><td>Approval message, funds reserved</td><td>At the till, in seconds</td></tr>
 <tr><td>Clearing</td><td>Final transaction records, netting</td><td>Batch, usually same day</td></tr>
 <tr><td>Settlement</td><td>Money: issuer to acquirer to merchant</td><td>1-3 business days</td></tr></tbody></table>
 <h2>What a payments BA must specify</h2>
 <p>Requirements work in cards means separating these stages explicitly: authorisation timeouts and stand-in processing when the issuer is unreachable, partial approvals, clearing amount tolerances, interchange qualification rules, settlement cut-offs and reconciliation between authorisation, clearing and settlement files. Chargebacks reverse the flow under scheme rules, so dispute reason codes and evidence deadlines belong in the requirements too. Related reading: <a href="clearing-vs-settlement">clearing vs settlement</a> and <a href="card-authorisation-capture-clearing-settlement">authorisation, capture, clearing and settlement</a>.</p>
 """ + LINKS,
 [("Who are the four parties in a card payment?",
   "The cardholder, the merchant, the acquirer (the merchant's bank) and the issuer (the cardholder's bank). The card scheme sets the rules and routes messages but is not counted as a party to the money."),
  ("What is interchange?",
   "Interchange is a fee set by the card scheme, paid by the acquirer to the issuer on each transaction. It compensates the issuer for funding the payment, fraud risk and cardholder rewards."),
  ("Why does a card payment show as pending?",
   "Authorisation reserves the amount immediately, but clearing and settlement happen later in batches. The transaction stays pending until the merchant submits it for clearing and the issuer posts the final amount.")]))

PAGES.append(page(
 "card-authorisation-capture-clearing-settlement",
 "Authorisation, Capture, Clearing and Settlement",
 "Authorisation vs capture vs clearing vs settlement in card payments: what each stage does, when money moves, and what a payments BA must specify.",
 "Authorisation, Capture, Clearing and Settlement",
 """<div class="lesson-box"><h2>Key takeaways</h2><ul>
 <li>Authorisation reserves funds; capture confirms the final amount; clearing exchanges records; settlement moves money.</li>
 <li>Capture can be automatic, manual, partial or delayed, and each choice changes cash flow and risk.</li>
 <li>Most card reconciliation breaks come from amount or timing differences between these four stages.</li></ul></div>
 <h2>Authorisation: the reservation</h2>
 <p>Authorisation is the issuer's real-time promise: the card is valid, funds or credit are available, and the amount is held. The hold reduces available balance but is not a debit. Authorisations expire, typically after a few days, so a merchant who captures late may find the hold gone and the capture declined.</p>
 <h2>Capture: claiming the money</h2>
 <p>Capture is the merchant's instruction to collect against an authorisation. In retail it usually happens automatically with the sale. Hotels, car rental and e-commerce often authorise first and capture on checkout or dispatch. A capture can be for less than the authorised amount (partial capture, common when part of an order ships) or, within scheme tolerance, slightly more. Capturing without a matching authorisation, or after expiry, risks declines and higher interchange.</p>
 <h2>Clearing: exchanging the records</h2>
 <p>Captured transactions are submitted in clearing batches. The scheme validates formats, applies interchange rules and nets positions between issuers and acquirers. Clearing records carry the final amount, merchant category and data needed for statements and disputes.</p>
 <h2>Settlement: moving the money</h2>
 <p>Settlement discharges the net obligations: issuers fund acquirers, acquirers fund merchants, and cardholders are debited or billed. Because settlement is net, a participant's settlement amount never equals the sum of its individual sales, which is why finance teams reconcile at three levels: authorisations to captures, captures to clearing, and clearing to the settlement account.</p>
 <table><thead><tr><th>Stage</th><th>Initiated by</th><th>Money moves?</th></tr></thead><tbody>
 <tr><td>Authorisation</td><td>Merchant via acquirer</td><td>No, funds reserved</td></tr>
 <tr><td>Capture</td><td>Merchant</td><td>No, claim confirmed</td></tr>
 <tr><td>Clearing</td><td>Acquirer via scheme</td><td>No, records and netting</td></tr>
 <tr><td>Settlement</td><td>Scheme settlement banks</td><td>Yes</td></tr></tbody></table>
 <h2>BA checklist</h2>
 <p>Specify authorisation expiry handling, incremental authorisations, partial and split captures, capture tolerances, clearing cut-offs, settlement calendars by currency, and exception reports for unmatched stages. See also the <a href="four-party-card-scheme-flow">four-party card scheme flow</a> and <a href="payment-reconciliation-explained">payment reconciliation explained</a>.</p>
 """ + LINKS,
 [("What is the difference between authorisation and capture?",
   "Authorisation reserves funds on the cardholder's account; capture is the merchant's later instruction to collect some or all of that reserved amount. Money moves only at settlement."),
  ("Can a merchant capture more than the authorised amount?",
   "Only within scheme tolerance for certain merchant categories, such as tips in restaurants. Otherwise an incremental authorisation is needed, or the capture may be declined or downgraded."),
  ("What happens if capture happens after authorisation expiry?",
   "The hold is released back to the cardholder, and the capture can be declined because there is no longer a matching authorisation. The merchant may need to re-authorise.")]))

PAGES.append(page(
 "ach-vs-wire-vs-fednow-vs-faster-payments",
 "ACH vs Wire vs FedNow vs Faster Payments",
 "ACH, wire transfer, FedNow and UK Faster Payments compared: speed, cost, limits, reversibility and which rail a payments BA should choose.",
 "ACH vs Wire vs FedNow vs Faster Payments",
 """<div class="lesson-box"><h2>Key takeaways</h2><ul>
 <li>ACH is cheap and batch-based; wires are expensive, same-day and final; FedNow and Faster Payments settle in seconds, around the clock.</li>
 <li>Instant rails are credit-push only and effectively irrevocable, which changes fraud and error handling.</li>
 <li>Rail choice is a requirements decision: speed, cost, limit, data and reversibility trade against each other.</li></ul></div>
 <h2>ACH: the batch workhorse</h2>
 <p>The US Automated Clearing House moves payroll, bill payments and direct debits in batches. Standard ACH settles in one to two business days at a few cents per item, supports both credits and debits, and allows returns for insufficient funds or unauthorised debits within defined windows. Same Day ACH shortens settlement to hours for eligible items under a per-transaction limit.</p>
 <h2>Wire: high value, final</h2>
 <p>Domestic wires over Fedwire and cross-border wires over correspondent banking settle individually and are final when credited. They suit large, urgent payments such as property completions, but cost far more than ACH, run to cut-off times, and are hard to recall once sent. Richer remittance data and beneficiary-bank charges must be specified carefully.</p>
 <h2>FedNow and Faster Payments: instant, 24x7</h2>
 <p>FedNow (United States, launched 2023) and Faster Payments (United Kingdom, since 2008) clear and settle individual credit transfers in seconds, every day of the year. Both are credit-push only: the payer's bank sends, and there is no direct-debit pull. Confirmation-of-payee style checks, transaction limits and real-time fraud screening are essential because a sent instant payment cannot simply be reversed.</p>
 <table><thead><tr><th>Rail</th><th>Speed</th><th>Debit pull?</th><th>Typical use</th></tr></thead><tbody>
 <tr><td>ACH</td><td>1-2 business days (same-day option)</td><td>Yes</td><td>Payroll, bills, subscriptions</td></tr>
 <tr><td>Wire</td><td>Same day to cut-off</td><td>No</td><td>High-value, urgent, property</td></tr>
 <tr><td>FedNow</td><td>Seconds, 24x7</td><td>No</td><td>Instant US credit transfers</td></tr>
 <tr><td>Faster Payments</td><td>Seconds, 24x7</td><td>No</td><td>UK everyday bank transfers</td></tr></tbody></table>
 <h2>Choosing a rail as a BA</h2>
 <p>Document the decision on five axes: required speed, per-item cost at expected volume, value limits, reversibility and return rights, and data carried with the payment. Then specify cut-offs, holiday calendars, duplicate detection, payee-name checking and the customer message when a payment is rejected after the sender believes it was instant. Compare with <a href="ach-vs-rtgs">ACH vs RTGS</a>, <a href="fednow-explained">FedNow explained</a> and <a href="faster-payments-explained">Faster Payments explained</a>.</p>
 """ + LINKS,
 [("Is FedNow the same as Faster Payments?",
   "They solve the same problem in different countries. Faster Payments is the UK instant rail, running since 2008. FedNow is the US Federal Reserve instant rail, launched in 2023. Both settle credit transfers in seconds, 24x7."),
  ("Why is ACH cheaper than a wire?",
   "ACH processes payments in batches with net settlement and generous return windows, so unit cost is a few cents. Wires settle individually with immediate finality and manual exception handling, which costs more."),
  ("Can an instant payment be reversed?",
   "Not unilaterally. FedNow and Faster Payments are final once settled; recovery depends on the receiving bank and beneficiary cooperation, which is why payee-name checks and fraud screening happen before sending.")]))

PAGES.append(page(
 "payments-ba-user-stories",
 "Writing User Stories for Payment Projects",
 "How a payments business analyst writes user stories and acceptance criteria for payment features, with examples for refunds, limits and status tracking.",
 "Payments BA User Stories",
 """<div class="lesson-box"><h2>Key takeaways</h2><ul>
 <li>A payment user story is incomplete without its exception paths: reject, return, recall, duplicate and timeout.</li>
 <li>Acceptance criteria must name amounts, currencies, cut-offs, statuses and evidence, not just the happy path.</li>
 <li>Every story should trace to a scheme rule, a message field or a ledger posting.</li></ul></div>
 <h2>Why payment stories fail</h2>
 <p>Generic stories such as "as a customer, I want to pay so that my bill is settled" hide everything that makes payments hard: value dating, cut-off times, sanctions screening holds, partial settlement, duplicate submission and the difference between a reject (never accepted), a return (accepted then sent back) and a recall (sender asks for money back). A payments BA writes the money movement, not just the screen.</p>
 <h2>Anatomy of a payment user story</h2>
 <p>Keep the standard form, then add payment specifics: actor and channel, amount and currency rules, the rail and its cut-off, the status the customer sees at each stage, the ledger postings, and the exception behaviour. Example: "As a retail customer, I want to see my instant payment marked as sent only after the receiving bank confirms, so that I do not pay twice. Acceptance: status stays Pending until positive confirmation; on timeout after 30 seconds the payment shows Under review and the pay button is disabled; a duplicate submission with the same idempotency key returns the original result."</p>
 <h2>Acceptance criteria that testers can execute</h2>
 <ul>
 <li><b>Amounts:</b> minimum, maximum, decimal places per currency, fee and exchange-rate display before confirmation.</li>
 <li><b>Timing:</b> cut-off, value date, weekend and holiday behaviour, maximum pending duration.</li>
 <li><b>Statuses:</b> every customer-visible status mapped to an internal state and a message outcome.</li>
 <li><b>Exceptions:</b> reject, return, recall, repair queue, screening hold, insufficient funds at settlement.</li>
 <li><b>Evidence:</b> audit trail, notifications, statement narrative and reconciliation keys.</li></ul>
 <h2>Worked examples</h2>
 <p><b>Refund story:</b> "As a merchant, I want to refund a card payment to the original card so that I never handle card details. Acceptance: refund cannot exceed captured amount minus prior refunds; refund references the original authorisation; customer sees the refund within the scheme timeframe; partial refunds allowed."</p>
 <p><b>Limit story:</b> "As a bank, I want daily instant-payment limits per customer segment so that fraud losses are contained. Acceptance: limit checked before authorisation; breach returns a clear decline reason; limit resets at midnight in the account timezone; staff override requires dual approval and is audit-logged."</p>
 <p>Pair stories with the <a href="brd-for-payments">BRD for payments guide</a> and <a href="api-requirements-payments-ba">API requirements for payments BAs</a>, then practise in the free lessons below.</p>
 """ + LINKS,
 [("What makes a payment user story different from a normal user story?",
   "It must specify the money movement: rail, cut-off, value date, statuses, ledger postings and exception paths such as reject, return, recall and duplicate handling, alongside the customer experience."),
  ("How detailed should acceptance criteria be for payments?",
   "Detailed enough for a tester to execute without asking: exact amounts, currencies, timings, status names, error messages and evidence. Vague criteria like 'payment works' are the top cause of payment defects."),
  ("Should one story cover the whole payment lifecycle?",
   "No. Split by outcome: initiation, authorisation, status tracking, exceptions and reconciliation are separate stories, each traceable to scheme rules and message fields.")]))

# Cheat sheet page + PDF
GLOSSARY = [
 ("ACH", "US batch clearing system for credits and debits; 1-2 business days, same-day option."),
 ("Authorisation", "Issuer approval reserving funds on a card; no money moves yet."),
 ("BACS", "UK batch system for Direct Debits and Direct Credits; three-day cycle."),
 ("Capture", "Merchant instruction to collect against a card authorisation."),
 ("CHAPS", "UK same-day high-value sterling RTGS."),
 ("Clearing", "Exchange, validation and netting of payment instructions before settlement."),
 ("FedNow", "US instant payment rail; seconds, 24x7, credit-push only."),
 ("Faster Payments", "UK instant rail; seconds, 24x7, credit-push only."),
 ("IBAN", "International Bank Account Number identifying an account across borders."),
 ("Interchange", "Scheme-set fee from acquirer to issuer on card transactions."),
 ("ISO 20022", "Global financial messaging standard; pacs, pain and camt message families."),
 ("Nostro / Vostro", "Our account with you / your account with us, in correspondent banking."),
 ("pacs.008", "ISO 20022 customer credit transfer message (successor to MT103)."),
 ("pacs.002", "ISO 20022 payment status report: accepted, rejected or pending."),
 ("pacs.004", "ISO 20022 payment return message."),
 ("pain.001", "ISO 20022 customer-to-bank payment initiation message."),
 ("camt.053", "ISO 20022 bank-to-customer statement message."),
 ("Reject", "Payment refused before acceptance; it never entered clearing."),
 ("Return", "Accepted payment sent back by the receiving side."),
 ("Recall", "Sender requests return of a settled payment; not guaranteed."),
 ("RTGS", "Real-time gross settlement: each payment settles individually, finally."),
 ("SEPA", "Single Euro Payments Area schemes for euro credit transfers and direct debits."),
 ("Settlement", "Actual movement of money discharging clearing obligations."),
 ("STP", "Straight-through processing: no manual intervention end to end."),
 ("SWIFT gpi", "SWIFT global payments innovation: tracking and transparency for cross-border payments."),
 ("UETR", "Unique end-to-end transaction reference tracking a payment across banks."),
]
rows = "".join(f"<tr><td><b>{t}</b></td><td>{d}</td></tr>" for t, d in GLOSSARY)
PAGES.append(page(
 "payments-glossary-cheat-sheet", "Payments Glossary and Message Flow Cheat Sheet",
 "Free payments glossary and message flow cheat sheet for business analysts: key terms, ISO 20022 messages, rails and the payment lifecycle on one page.",
 "Payments Glossary Cheat Sheet",
 f"""<div class="lesson-box"><h2>Key takeaways</h2><ul>
 <li>One-page reference for the terms, rails and messages a payments BA uses daily.</li>
 <li>Download the printable PDF and keep it beside your requirements documents.</li></ul>
 <p><a href="../assets/payments-glossary-cheat-sheet.pdf"><b>Download the free PDF cheat sheet</b></a></p></div>
 <h2>The payment lifecycle in one line</h2>
 <p>Initiation, validation, screening, authorisation, clearing, settlement, posting, reconciliation, and exceptions (reject, return, recall) at every stage. If you can place any term below on that line, you understand where it belongs. Full walkthrough: <a href="payment-lifecycle-explained">payment lifecycle explained</a>.</p>
 <h2>Glossary</h2>
 <table><thead><tr><th>Term</th><th>Meaning</th></tr></thead><tbody>{rows}</tbody></table>
 <h2>Message flow at a glance</h2>
 <p>Customer instructs the bank (pain.001). The payer bank sends the credit transfer (pacs.008) through clearing. The payee bank reports status (pacs.002). If the payment cannot be applied, it comes back as a return (pacs.004). Statements close the loop (camt.053). Legacy equivalents: MT103, MT202 and MT940; see <a href="mt103-vs-pacs-008">MT103 vs pacs.008</a>.</p>
 """ + LINKS,
 [("Is the payments cheat sheet free?",
   "Yes. The glossary and message flow cheat sheet is free to download as a PDF, with no sign-up needed."),
  ("Who is this cheat sheet for?",
   "Aspiring and practising payments business analysts, product owners and banking professionals who need the core terms, rails and ISO 20022 messages on one page."),
  ("What is the difference between a reject, a return and a recall?",
   "A reject is refused before acceptance. A return is an accepted payment sent back by the receiving side. A recall is the sender asking for a settled payment back, which the beneficiary may refuse.")]))

# Minimal multi-page PDF (Helvetica), no external deps
def pdf(lines, path):
    pages, cur = [], []
    for ln in lines:
        cur.append(ln)
        if len(cur) >= 46:
            pages.append(cur); cur = []
    if cur: pages.append(cur)
    objs, offsets = [], []
    def esc(s): return s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    content_ids = []
    body = []
    for pg in pages:
        stream = "BT /F1 11 Tf 50 790 Td 14 TL " + " ".join(
            f"({esc(l)}) Tj T*" for l in pg) + " ET"
        body.append(stream)
    n = 3 + 2 * len(pages)
    out = bytearray(b"%PDF-1.4\n")
    def add(num, data):
        offsets.append((num, len(out)))
        out.extend(f"{num} 0 obj\n".encode() + data + b"\nendobj\n")
    kids = " ".join(f"{4 + 2*i} 0 R" for i in range(len(pages)))
    add(1, b"<< /Type /Catalog /Pages 2 0 R >>")
    add(2, f"<< /Type /Pages /Kids [{kids}] /Count {len(pages)} >>".encode())
    add(3, b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    for i, stream in enumerate(body):
        add(4 + 2*i, f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
                     f"/Resources << /Font << /F1 3 0 R >> >> /Contents {5 + 2*i} 0 R >>".encode())
        add(5 + 2*i, f"<< /Length {len(stream)} >>\nstream\n{stream}\nendstream".encode())
    xref = len(out)
    out.extend(f"xref\n0 {n + 1}\n0000000000 65535 f \n".encode())
    off = dict(offsets)
    for i in range(1, n + 1):
        out.extend(f"{off[i]:010d} 00000 n \n".encode())
    out.extend(f"trailer\n<< /Size {n + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())
    path.write_bytes(bytes(out))

lines = ["Payments Glossary and Message Flow Cheat Sheet", "Payments Training Hub - paymentstraininghub.com", ""]
for t, d in GLOSSARY:
    lines += textwrap.wrap(f"{t}: {d}", 92)
lines += ["", "Lifecycle: initiation, validation, screening, authorisation, clearing,",
          "settlement, posting, reconciliation, exceptions (reject, return, recall).",
          "Messages: pain.001 initiation, pacs.008 credit transfer, pacs.002 status,",
          "pacs.004 return, camt.053 statement."]
pdf(lines, ROOT / "assets/payments-glossary-cheat-sheet.pdf")

# Sitemap: add new URLs, keep sorted, validate
sm = ROOT / "sitemap.xml"
xml = sm.read_text()
entries = re.findall(r"<url>.*?</url>", xml, flags=re.S)
have = {re.search(r"<loc>(.*?)</loc>", e).group(1) for e in entries}
for url in PAGES:
    if url not in have:
        entries.append(f"<url><loc>{url}</loc><lastmod>2026-12-23</lastmod></url>")
entries.sort(key=lambda e: re.search(r"<loc>(.*?)</loc>", e).group(1))
sm.write_text('<?xml version="1.0" encoding="UTF-8"?>\n'
              '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
              + "  " + entries[0] + "\n" + "\n".join(entries[1:]) + "\n</urlset>\n")
import xml.etree.ElementTree as ET
ET.parse(sm)

# Internal links from guides index and free kits
for fname, marker in (("guides.html", "guides/payments-glossary-cheat-sheet"),
                      ("free-kits.html", "guides/payments-glossary-cheat-sheet")):
    p = ROOT / fname
    s = p.read_text()
    if marker not in s and "</main>" in s:
        block = ('<section class="section"><h2>Payments BA cluster guides</h2><ul>'
                 '<li><a href="guides/four-party-card-scheme-flow">Four-party card scheme flow</a></li>'
                 '<li><a href="guides/card-authorisation-capture-clearing-settlement">Authorisation, capture, clearing and settlement</a></li>'
                 '<li><a href="guides/ach-vs-wire-vs-fednow-vs-faster-payments">ACH vs wire vs FedNow vs Faster Payments</a></li>'
                 '<li><a href="guides/payments-ba-user-stories">Writing user stories for payment projects</a></li>'
                 '<li><a href="guides/payments-glossary-cheat-sheet">Free Payments Glossary and Message Flow Cheat Sheet</a></li>'
                 '</ul></section>')
        p.write_text(s.replace("</main>", block + "</main>", 1))
print("pages:", len(PAGES), "sitemap urls:", len(entries))
