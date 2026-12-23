#!/usr/bin/env python3
"""Blueprint top-5 landing pages: exact title/meta/H1, schema offers+breadcrumb,
syllabus/outcomes/who/price/free-start section. Lesson slug migration assessed
separately: NOT done (ch IDs key gating, progress, player, watch fallback)."""
import json, re, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
TOP5 = {
 "payments-training.html": dict(
   title="Payments Training Online: Courses for BAs & Banking Pros | Payments Training Hub",
   h1="Payments Training Online for Business Analysts and Banking Professionals",
   desc="Payments training online for BAs, product owners and banking professionals: SWIFT, ISO 20022, UPI, clearing, settlement, cards and investigations. First 4 free lessons open, prices before sign-up.",
   syllabus="Payment lifecycle, India rails (UPI, IMPS, NEFT, RTGS, NACH), SWIFT and ISO 20022 messages, clearing and settlement, cards, APIs, investigations and reconciliation.",
   outcomes="Trace one payment end to end, read MT and MX messages, write testable requirements and explain exceptions to operations and engineering."),
 "payments-domain-training.html": dict(
   title="Best Payments Domain Training: Complete Course Guide | Payments Training Hub",
   h1="Best Payments Domain Training for Business Analysts",
   desc="Best payments domain training for BAs and product owners: UPI, NACH, RTGS, SWIFT, ISO 20022, clearing, settlement, cards and investigations. Free lessons first, prices shown before sign-up.",
   syllabus="End-to-end lifecycle, domestic and cross-border rails, message standards, payment hubs, core banking integration, screening, exceptions and cases.",
   outcomes="Compare rails by timing and finality, map fields across systems and handle returns, recalls and reconciliation breaks."),
 "payments-business-analyst-training.html": dict(
   title="Business Analyst Training: Payments BA Training Course | Payments Training Hub",
   h1="Business Analyst Training for Payments: A Practical BA Training Course",
   desc="Business analyst training for payments: a practical BA training course covering payment lifecycle, ISO 20022, SWIFT, APIs, clearing, settlement and investigations. Free lessons first.",
   syllabus="BA deliverables, payment requirements and rules, ISO 20022 mapping, API analysis, clearing and settlement, exceptions, testing and UAT.",
   outcomes="Produce BRDs, field mappings and test scenarios for real payment change, and answer payments BA interview questions with structure."),
 "iso-20022-training-course.html": dict(
   title="ISO 20022 Training Course Online: pacs, pain & camt | Payments Training Hub",
   h1="ISO 20022 Training Course Online for Banking Professionals and Business Analysts",
   desc="ISO 20022 training course online: pacs.008, pacs.009, pain.001 and camt messages, MT to MX mapping, structured data and testing. First 4 free lessons open, prices before sign-up.",
   syllabus="Message families, MX structure, MT103/MT202 to pacs mapping, charges and agents, camt reporting, validation errors and CBPR+ migration.",
   outcomes="Read and map ISO 20022 messages field by field, spot data loss in migration and write acceptance criteria for MX change."),
 "swift-payments-training.html": dict(
   title="SWIFT Payments Training Course Online: MT, gpi & CBPR+ | Payments Training Hub",
   h1="SWIFT Payments Training Course Online",
   desc="SWIFT payments training course online: MT103, MT202 and cover payments, correspondent banking, charges, gpi tracking and ISO 20022 migration. Free lessons first, prices before sign-up.",
   syllabus="SWIFT network and settlement, MT103/MT202 fields, serial vs cover, nostro/vostro, charges, gpi, investigations and CBPR+ MX migration.",
   outcomes="Analyse MT messages, choose serial or cover correctly, track gpi status and investigate missing or delayed cross-border payments."),
}
for f, cfg in TOP5.items():
    p = ROOT/f; s = p.read_text()
    s = re.sub(r'<title>[^<]*</title>', f"<title>{cfg['title']}</title>", s, count=1)
    s = re.sub(r'(<meta name="description" content=")[^"]*(")', r'\g<1>'+cfg['desc']+r'\g<2>', s, count=1)
    s = re.sub(r'(<meta property="og:title" content=")[^"]*(")', r'\g<1>'+cfg['title']+r'\g<2>', s, count=1)
    s = re.sub(r'(<meta property="og:description" content=")[^"]*(")', r'\g<1>'+cfg['desc']+r'\g<2>', s, count=1)
    s = re.sub(r'<h1[^>]*>.*?</h1>', f"<h1>{cfg['h1']}</h1>", s, count=1, flags=re.S)
    # schema: Course offers + BreadcrumbList if missing
    blocks = list(re.finditer(r'<script type="application/ld\+json">(.*?)</script>', s, re.S))
    has_crumb = False
    for m in reversed(blocks):
        try: data = json.loads(m.group(1))
        except Exception: continue
        if data.get('@type') == 'BreadcrumbList': has_crumb = True
        if data.get('@type') == 'Course' and 'offers' not in data:
            data['offers'] = {"@type":"Offer","price":"2899","priceCurrency":"INR",
              "category":"Paid","url":"https://www.paymentstraininghub.com/pricing"}
            s = s[:m.start(1)] + json.dumps(data) + s[m.end(1):]
    if not has_crumb:
        name = cfg['h1']
        crumb = {"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[
          {"@type":"ListItem","position":1,"name":"Home","item":"https://www.paymentstraininghub.com/"},
          {"@type":"ListItem","position":2,"name":name,
           "item":"https://www.paymentstraininghub.com/"+f[:-5]}]}
        s = s.replace('</main>', f'<script type="application/ld+json">{json.dumps(crumb)}</script></main>',1)
    if 'data-seo-blueprint="20261223"' not in s:
        sec = (f'<section data-seo-blueprint="20261223" style="max-width:1100px;margin:28px auto;'
          f'padding:18px 20px;border:1px solid #d7dee8;border-radius:14px;background:#f7f9fc;color:#12233d">'
          f'<h2>Syllabus, outcomes and price</h2>'
          f'<h3>What the syllabus covers</h3><p>{cfg["syllabus"]}</p>'
          f'<h3>What you will be able to do</h3><p>{cfg["outcomes"]}</p>'
          f'<h3>Who it is for</h3><p>Business analysts, product owners, payment operations and banking professionals. '
          f'No placement is promised; this is training, interview preparation and career guidance.</p>'
          f'<h3>Price and free start</h3><p>First 4 free lessons open without sign-in, next 4 after free sign-in. '
          f'Integrated Course Rs 2,899 and All-in-One Rs 3,699 at Christmas pricing; see '
          f'<a href="/pricing">pricing</a> and <a href="/free-lessons">free lessons</a>.</p></section>')
        s = s.replace('</main>', sec+'</main>',1)
    p.write_text(s); print('blueprint', f)
print('done')
