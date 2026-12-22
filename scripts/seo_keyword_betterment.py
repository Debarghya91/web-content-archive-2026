#!/usr/bin/env python3
"""SEO keyword betterment: exact-intent sections, FAQ schema sync, footer
internal links, hreflang sets, sitemap lastmod. Idempotent."""
import json, re, os, glob
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
BASE = 'https://www.paymentstraininghub.com'
TODAY = '2026-12-23'

CLUSTER = ('<p>Related: <a href="/business-analyst-payments-training">Payments BA learn</a> &middot; '
 '<a href="/payments-domain-training">Learning payments domain</a> &middot; '
 '<a href="/banking-business-analyst-training">Banking and payments</a> &middot; '
 '<a href="/payments-training">Payments training</a> &middot; '
 '<a href="/payments-ba-complete-guide">Payments BA complete guide</a> &middot; '
 '<a href="/free-lessons">Free payments lessons</a></p>')

PAGES = {
 'business-analyst-payments-training.html': dict(
   h2='Payments BA learn: where to start',
   body='<p>To learn the payments BA role, start with how a payment moves end to end: initiation, validation, screening, clearing, settlement, posting and reconciliation. Then learn the messages (SWIFT MT and ISO 20022), the exceptions (rejects, returns, recalls and investigations), and the BA deliverables: requirements, process flows, field mappings, user stories and test scenarios. This page is the starting route; the free video lessons show the domain first, before any payment.</p>',
   faq=('How do I learn to become a payments BA?',
        'Start with the payment lifecycle end to end, then SWIFT and ISO 20022 messages, exceptions and investigations, and finally BA deliverables such as requirements, mappings and test scenarios. The free video lessons cover the foundations first.')),
 'payments-domain-training.html': dict(
   title='Learning Payments Domain: Payments Domain Tutorial | Payments Training Hub',
   h2='Learning payments domain: the complete tutorial route',
   body='<p>Learning the payments domain means following one payment through every stage and every party: payer, payer bank, clearing system, payee bank and payee. This payments domain tutorial route covers UPI, NACH, RTGS, SEPA, SWIFT and ISO 20022, cards, clearing versus settlement, and what happens when a payment is rejected, returned or recalled. Lessons are sequenced from foundations to investigations, with cases and tests, so the domain is learned as a working system, not as definitions.</p>',
   faq=('What is the best payments domain tutorial?',
        'A good payments domain tutorial follows a payment end to end through initiation, clearing, settlement and exceptions, covers the main rails and ISO 20022 messages, and tests understanding with real cases. This route does that in sequence, starting with free lessons.')),
 'banking-business-analyst-training.html': dict(
   h2='Banking and payments: the BA specialisation',
   body='<p>Banking and payments is where business analysts specialise fastest, because every banking change touches money movement: channels, core banking, payment hubs, screening, clearing and settlement. A banking BA who understands payments can write requirements for onboarding, transfers, cards and investigations with the exceptions already thought through. This training teaches banking analysis through payments, the domain that exposes weak requirements first.</p>',
   faq=('Why specialise in banking and payments as a BA?',
        'Payments sit inside almost every banking change, so a BA who understands payment flows, messages and exceptions writes stronger requirements across channels, core banking and operations.')),
 'payments-training.html': dict(
   h2='Payments training for every role',
   body='<p>Payments training here covers the full payments landscape: account-to-account rails, cards, cross-border payments, SWIFT and ISO 20022 messaging, clearing and settlement, fraud and screening, and payment operations. Business analysts, product owners, operations teams and engineers follow the same end-to-end picture, then go deep in their own area through courses, cases, simulators and tests.</p>',
   faq=('Who is this payments training for?',
        'Business analysts, product owners, operations teams and engineers who need to understand how payments move, clear, settle and fail, from first principles to payment hub architecture.')),
 'payments-ba-complete-guide.html': dict(
   h2='Payments BA roadmap: learn the role in order',
   body='<p>The payments BA roadmap is: payment lifecycle first, then messages and data, then exceptions and investigations, then the deliverables. Learn clearing versus settlement before message fields, and returns, rejects and recalls before interview answers. For the structured learning route with lessons, cases and tests, use the <a href="/business-analyst-payments-training">payments BA learn</a> starting page; this guide explains the role itself.</p>',
   faq=('What should a payments BA learn first?',
        'The payment lifecycle end to end: initiation, validation, screening, clearing, settlement, posting and reconciliation. Messages, exceptions and BA deliverables build on that foundation.')),
}

def add_faq_schema(s, q, a):
    # find FAQPage JSON-LD block and append question if absent
    for m in re.finditer(r'<script type="application/ld\+json">(.*?)</script>', s, re.S):
        try: data = json.loads(m.group(1))
        except Exception: continue
        items = data if isinstance(data, list) else [data]
        for it in items:
            if isinstance(it, dict) and it.get('@type') == 'FAQPage':
                qs = it.setdefault('mainEntity', [])
                if any(x.get('name') == q for x in qs if isinstance(x, dict)):
                    return s
                qs.append({'@type': 'Question', 'name': q,
                           'acceptedAnswer': {'@type': 'Answer', 'text': a}})
                return s[:m.start(1)] + json.dumps(data, ensure_ascii=False) + s[m.end(1):]
    block = {'@context': 'https://schema.org', '@type': 'FAQPage',
             'mainEntity': [{'@type': 'Question', 'name': q,
                             'acceptedAnswer': {'@type': 'Answer', 'text': a}}]}
    return s.replace('</head>', '<script type="application/ld+json">' +
                     json.dumps(block, ensure_ascii=False) + '</script></head>', 1)

changed = []
for page, cfg in PAGES.items():
    s = open(page).read(); orig = s
    if 'title' in cfg:
        s = re.sub(r'<title>.*?</title>', '<title>' + cfg['title'] + '</title>', s, count=1, flags=re.S)
        s = re.sub(r'(<meta property="og:title" content=")[^"]*(")',
                   r'\g<1>' + cfg['title'] + r'\g<2>', s, count=1)
    if 'data-seo-kw' not in s:
        q, a = cfg['faq']
        section = ('<section data-seo-kw="20261223"><h2>' + cfg['h2'] + '</h2>' + cfg['body'] +
                   '<h3>' + q + '</h3><p>' + a + '</p>' + CLUSTER + '</section>')
        # insert before footer
        idx = s.find('<footer')
        s = s[:idx] + section + s[idx:] if idx > 0 else s.replace('</body>', section + '</body>')
        s = add_faq_schema(s, q, a)
    if s != orig:
        open(page, 'w').write(s); changed.append(page)

# Footer internal links sitewide (crawlable, absolute paths)
FOOT_LINKS = ('<li><a href="/business-analyst-payments-training">Payments BA Learn</a></li>'
 '<li><a href="/payments-domain-training">Learning Payments Domain</a></li>'
 '<li><a href="/banking-business-analyst-training">Banking and Payments</a></li>'
 '<li><a href="/payments-training">Payments Training</a></li>')
foot_changed = 0
for path in glob.glob('**/*.html', recursive=True):
    if path.startswith(('mba-test-series/', 'node_modules/')): continue
    s = open(path, errors='ignore').read()
    if 'pf-footer-col' not in s or 'Payments BA Learn</a>' in s: continue
    # insert after Explore column's Learning Paths item (first footer col)
    m = re.search(r'(<div class="pf-footer-col"><h3>Explore</h3><ul>.*?</ul>)', s, re.S)
    if not m: continue
    col = m.group(1).replace('</ul>', FOOT_LINKS + '</ul>')
    open(path, 'w').write(s[:m.start(1)] + col + s[m.end(1):])
    foot_changed += 1

# Hreflang sets: fix x-default to global page, add UK/US systems pair
SETS = [
 ('payments-business-analyst-uk.html', 'payments-business-analyst-usa.html', 'payments-business-analyst-training'),
 ('payments-training-uk.html', 'payments-training-usa.html', 'payments-training'),
 ('uk-payment-systems.html', 'us-payment-systems.html', 'payments-training'),
]
for uk, us, glob_ in SETS:
    tags = ''.join(f'<link rel="alternate" hreflang="{h}" href="{BASE}/{u}">'
                   for h, u in [('en-GB', uk[:-5]), ('en-US', us[:-5]), ('x-default', glob_)])
    for page in (uk, us):
        s = open(page).read(); orig = s
        s = re.sub(r'<link rel="alternate" hreflang="[^"]*" href="[^"]*">', '', s)
        s = s.replace('</head>', tags + '</head>', 1)
        if s != orig: open(page, 'w').write(s); changed.append(page + ' hreflang')

# Sitemap lastmod for touched focus pages + missing lastmods
sm = open('sitemap.xml').read()
for slug in ['business-analyst-payments-training', 'payments-domain-training',
             'banking-business-analyst-training', 'payments-training',
             'payments-ba-complete-guide', 'payments-business-analyst-uk',
             'payments-business-analyst-usa', 'payments-training-uk',
             'payments-training-usa', 'uk-payment-systems', 'us-payment-systems',
             'certificate', 'free-lessons', 'master-tests']:
    pat = re.compile(r'(<loc>' + re.escape(BASE + '/' + slug) + r'</loc>)(<lastmod>[^<]*</lastmod>)?')
    sm = pat.sub(r'\g<1><lastmod>' + TODAY + '</lastmod>', sm)
open('sitemap.xml', 'w').write(sm)
import xml.etree.ElementTree as ET; ET.fromstring(sm)
print('pages changed:', changed)
print('footer files changed:', foot_changed)
print('sitemap urls:', sm.count('<url>'), 'valid XML')
