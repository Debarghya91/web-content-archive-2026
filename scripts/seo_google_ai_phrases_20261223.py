#!/usr/bin/env python3
"""Cover Google AI suggested search phrases ethically on existing pages.
Adds: 301 aliases, visible exact-phrase sections, FAQ schema entries,
one internal-link nav. No new duplicate pages, no fake reviews/ratings."""
import json, re, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
DATE = "2026-12-23"
# page -> [(phrase, blurb)]  first 10 overall are the top-10 set
PAGES = {
 "payments-training.html": [
  ("payments training online","Learn the payment lifecycle online, from initiation and screening through clearing, settlement, reconciliation and exceptions, with free lessons first and prices shown before sign-up."),
  ("online payments course","An online payments course should join domestic rails, SWIFT and ISO 20022, cards and APIs into one end-to-end path instead of isolated topics."),
  ("fintech payments training","Fintech payments training for product, operations and analyst roles: rails, gateways, APIs, risk checks, settlement and exception handling."),
  ("digital payments training","Digital payments training covering UPI, cards, wallets, instant rails, merchant acquiring and the controls behind every transaction."),
 ],
 "payment-systems-training.html": [
  ("payment systems course","A payment systems course comparing RTGS, ACH, instant payments, card schemes and cross-border rails by timing, finality, limits and cost."),
  ("instant payments training","Instant payments training on real-time rails such as UPI, Faster Payments, SEPA Instant and FedNow: availability, fraud checks and settlement."),
 ],
 "payment-processing-training.html": [
  ("payment processing course","A payment processing course following authorisation, clearing, settlement, fees, chargebacks and reconciliation across card and account-to-account payments."),
  ("clearing and settlement training","Clearing exchanges instructions and calculates obligations; settlement moves the funds. Training covers netting, liquidity, cut-offs and finality."),
  ("payment reconciliation training","Payment reconciliation training: matching statements to ledgers, breaks, suspense items, camt reporting and exception workflows."),
 ],
 "banking-business-analyst-training.html": [
  ("banking payments training","Banking payments training for analysts and operations teams: channels, payment hubs, core banking, scheme gateways and how they integrate."),
  ("banking domain training","Banking domain training centred on payments, accounts, clearing, settlement, compliance screening and customer servicing journeys."),
  ("financial services business analyst training","Financial services business analyst training with payments requirements, message mapping, APIs, testing and stakeholder workshops."),
 ],
 "payments-domain-training.html": [
  ("cross border payments course","A cross border payments course covering correspondent banking, SWIFT gpi, charges, FX, sanctions screening, cut-offs and ISO 20022 migration."),
  ("merchant payments training","Merchant payments training: checkout, acquiring, interchange, settlement, refunds, chargebacks and reconciliation for commerce teams."),
  ("cards and payments course","A cards and payments course on issuing, acquiring, authorisation, tokenisation, clearing, settlement and dispute handling."),
  ("treasury payments training","Treasury payments training on liquidity, nostro funding, cut-offs, high-value rails and settlement risk."),
  ("payments certification preparation","Preparation for payments certification study: structured syllabus, practice questions and cases. This is exam preparation, not an official certification award."),
 ],
 "swift-payments-training.html": [
  ("SWIFT training course online","SWIFT training course online covering MT103, MT202, cover payments, charges, gpi tracking and the move to ISO 20022 CBPR+ messages."),
  ("correspondent banking training","Correspondent banking training: nostro and vostro accounts, cover payments, liquidity, screening and investigations."),
 ],
 "iso-20022-training-course.html": [
  ("ISO 20022 course online","ISO 20022 course online: pacs, pain and camt messages, field mapping from MT, structured addresses and testing with real samples."),
 ],
 "sepa-faster-payments-training.html": [
  ("real-time payments course","A real-time payments course comparing Faster Payments, SEPA Instant, UPI and FedNow on limits, fraud controls and settlement finality."),
  ("faster payments training","Faster payments training on the UK scheme: Confirmation of Payee, request to pay, fraud checks and exception handling."),
 ],
 "payment-exception-management.html": [
  ("payment investigations training","Payment investigations training: recalls, returns, camt.056 and camt.029, missing funds, charges and customer communication."),
  ("sanctions screening training","Sanctions screening training for payments: list screening, false positives, payment repair, holds and release decisions."),
  ("AML payments training","AML payments training covering transaction monitoring signals, payer and payee information, screening and escalation in payment operations."),
 ],
 "payment-hub-architecture-training.html": [
  ("payment APIs training","Payment APIs training: initiation, status, webhooks, idempotency, error handling and testing payment integrations end to end."),
  ("open banking training","Open banking training on account information and payment initiation APIs, consent, security and scheme rules."),
  ("payment gateway course","A payment gateway course on checkout integration, tokenisation, 3-D Secure, routing, retries and settlement reporting."),
 ],
}
TOP10 = ["payments training online","online payments course","payment systems course",
 "payment processing course","banking payments training","fintech payments training",
 "digital payments training","instant payments training","cross border payments course",
 "SWIFT training course online"]
def slug(p): return re.sub(r'[^a-z0-9]+','-',p.lower()).strip('-')
def canon(f): return '/' + f[:-5]

# 1) aliases
red = ROOT/'_redirects'; txt = red.read_text()
sources = {l.split()[0] for l in txt.splitlines() if l.startswith('/')}
new=[]
for f, items in PAGES.items():
    for phrase,_ in items:
        s='/'+slug(phrase)
        if s not in sources and canon(f)!=s:
            new.append(f"{s} {canon(f)} 301")
if new:
    red.write_text('\n'.join(new)+'\n'+txt)
print('aliases added', len(new))

# 2) sections + FAQ schema
changed=[]
for f, items in PAGES.items():
    p=ROOT/f; s=p.read_text(); orig=s
    if 'data-seo-google-ai="20261223"' not in s:
        blocks=''.join(
          f'<h3>{ph.title() if ph.islower() else ph}</h3><p>{bl} '
          f'Start with <a href="/free-lessons">free lessons</a> and check '
          f'<a href="/pricing">pricing</a> before sign-up.</p>' for ph,bl in items)
        sec=(f'<section data-seo-google-ai="20261223" style="max-width:1100px;margin:28px auto;'
             f'padding:18px 20px;border:1px solid #d7dee8;border-radius:14px;background:#f7f9fc;color:#12233d">'
             f'<h2>Related payments training topics</h2>{blocks}</section>')
        s=s.replace('</main>', sec+'</main>',1) if '</main>' in s else s+sec
    # FAQ schema: append questions to existing FAQPage or add one
    qs=[{"@type":"Question","name":f"What does {ph} cover?",
         "acceptedAnswer":{"@type":"Answer","text":bl}} for ph,bl in items]
    m=None
    for cand in re.finditer(r'<script type="application/ld\+json">(.*?)</script>', s, re.S):
        try:
            if json.loads(cand.group(1)).get('@type')=='FAQPage':
                m=cand; break
        except Exception:
            pass
    if m:
        data=json.loads(m.group(1)); names={q.get('name') for q in data.get('mainEntity',[])}
        add=[q for q in qs if q['name'] not in names]
        if add:
            data['mainEntity'].extend(add)
            s=s[:m.start(1)]+json.dumps(data)+s[m.end(1):]
    elif 'What does '+items[0][0] not in s.split('data-seo-google-ai')[0]:
        faq={"@context":"https://schema.org","@type":"FAQPage","mainEntity":qs}
        s=s.replace('</main>', f'<script type="application/ld+json">{json.dumps(faq)}</script></main>',1)
    if s!=orig:
        p.write_text(s); changed.append(f)
print('pages changed', changed)

# 3) internal-link nav with exact top-10 anchors on homepage + hub
phrase_page={ph:f for f,items in PAGES.items() for ph,_ in items}
links=''.join(f'<li><a href="{canon(phrase_page[ph])}">{ph}</a></li>' for ph in TOP10)
nav=(f'<nav aria-label="Popular payments training searches" data-seo-google-ai-nav="20261223" '
     f'style="max-width:1100px;margin:28px auto;padding:18px 20px;border:1px solid #d7dee8;'
     f'border-radius:14px;background:#f7f9fc;color:#12233d"><strong>Popular payments training searches</strong>'
     f'<ul>{links}</ul></nav>')
for f in ['index.html','payments-training.html']:
    p=ROOT/f; s=p.read_text()
    if 'data-seo-google-ai-nav' not in s:
        s=s.replace('</main>', nav+'</main>',1) if '</main>' in s else s+nav
        p.write_text(s); print('nav added',f)

# 4) sitemap lastmod for changed canonical pages
sm=ROOT/'sitemap.xml'; s=sm.read_text()
for f in changed+['index.html']:
    url='https://www.paymentstraininghub.com'+(canon(f) if f!='index.html' else '/')
    s=re.sub(r'(<loc>'+re.escape(url)+r'</loc><lastmod>)[^<]+', r'\g<1>'+DATE, s)
sm.write_text(s)
print('done')
