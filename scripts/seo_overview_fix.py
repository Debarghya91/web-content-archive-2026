#!/usr/bin/env python3
"""SEO overview/meta fixes + Christmas/New Year dated guides (20 Dec 2026).
Idempotent. No pricing/design change, no fake ratings/reviews/author/urgency.
"""
import re, os, html
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def read(p): return open(os.path.join(ROOT,p),encoding='utf-8').read()
def write(p,s): open(os.path.join(ROOT,p),'w',encoding='utf-8').write(s)

# 1) Wrong/short/duplicate meta descriptions -> page-specific, from page content.
DESC = {
 'certificate.html': "How Payments Training Hub certificates work: pass the timed certification assessment, verify your result and share a verifiable certificate of completion.",
 'master-tests.html': "Certification assessments at Payments Training Hub: timed, scenario-based tests that check real payments judgement and lead to a verifiable certificate.",
 'payments-training.html': "Payments training for business analysts, product owners, operations teams and engineers, from first payment to payment hub. Start with the free video lessons.",
 'guides/rtgs-vs-neft-vs-imps-vs-upi.html': "Compare India's payment systems: RTGS for high-value real-time settlement, NEFT batch transfers, IMPS instant bank transfers and UPI for everyday payments.",
 'lessons/ch39s3.html': "Bank-to-bank ISO 20022 messages in depth: pacs.002 status reports, pacs.003, pacs.004 returns, pacs.008 credit transfers and pacs.009 financial institution transfers.",
 'lessons/ch39s4.html': "Cash management ISO 20022 messages in depth: camt.029, camt.052, camt.053 statements, camt.054 notifications and camt.056 payment cancellation requests.",
 'lessons/ch51s6.html': "MT400 advice of payment explained: how it announces documentary collection proceeds, its key fields, and how it fits the trade finance collection workflow.",
 'claims.html': "Payments Training Hub payment claims review for the site owner: check UPI payment claims and reconcile them against course access.",
}
for path, desc in DESC.items():
    s = read(path)
    s2 = re.sub(r'(<meta name="description" content=")[^"]*(")', r'\g<1>'+desc+r'\2', s, count=1)
    # align og/twitter description only if they carried the old wrong text
    for attr in ('property="og:description"', 'name="twitter:description"'):
        s2 = re.sub(r'(<meta '+attr+r' content=")(?:105 timed tests|Compare India|pacs\.008 is|[^"]{0,60})(")',
                    lambda m: m.group(1)+desc+m.group(2) if len(m.group(0)) < 400 else m.group(0), s2, count=1)
    if s2 != s: write(path, s2); print('desc fixed', path)

# 2) watch.html (noindex fallback): add description, keep noindex, do not touch player.
s = read('watch.html')
if 'name="description"' not in s:
    s = s.replace('<meta name="robots" content="noindex,nofollow">',
      '<meta name="robots" content="noindex,nofollow">\n<meta name="description" content="Payments Training Hub lesson player. Sign in to watch your lessons with captions, transcript and course content.">',1)
    write('watch.html', s); print('watch desc added')

# 3) 404: noindex + twitter card parity.
s = read('404.html')
if 'name="robots"' not in s:
    s = s.replace('<meta name="description"', '<meta name="robots" content="noindex,follow">\n<meta name="description"',1)
if 'twitter:card' not in s:
    s = s.replace('</head>', '<meta name="twitter:card" content="summary">\n<meta name="twitter:title" content="Page not found | Payments Training Hub">\n<meta name="twitter:description" content="The page you asked for does not exist on Payments Training Hub.">\n</head>',1)
write('404.html', s); print('404 meta ok')

# 4) Seasonal dated guides, cloned shell from payments-skills-2027 (branding/drawer preserved).
template = read('guides/payments-skills-2027.html')
head_end = template.index('</head>') + len('</head>')
shell_head, rest = template[:head_end], template[head_end:]
body_start = rest.index('<main>')
shell_pre = rest[:body_start]                      # drawer + topbar + tabbar
shell_post = rest[rest.index('</main>'):]          # footer + scripts

def guide(slug, title, h1, desc, ogdesc, summary, takeaways, sections):
    url = f'https://www.paymentstraininghub.com/guides/{slug}'
    head = shell_head
    head = re.sub(r'<title>.*?</title>', f'<title>{title} | Payments Training Hub</title>', head, flags=re.S)
    head = re.sub(r'(<meta name="description" content=")[^"]*(")', r'\g<1>'+desc+r'\2', head)
    head = head.replace('https://www.paymentstraininghub.com/guides/payments-skills-2027', url)
    head = re.sub(r'(<meta property="og:title" content=")[^"]*(")', r'\g<1>'+h1+' | Payments Training Hub'+r'\2', head)
    head = re.sub(r'(<meta property="og:description" content=")[^"]*(")', r'\g<1>'+ogdesc+r'\2', head)
    head = re.sub(r'(<meta name="twitter:title" content=")[^"]*(")', r'\g<1>'+h1+' | Payments Training Hub'+r'\2', head)
    head = re.sub(r'(<meta name="twitter:description" content=")[^"]*(")', r'\g<1>'+ogdesc+r'\2', head)
    head = re.sub(r'"headline":"[^"]*"', f'"headline":"{h1}"', head)
    head = re.sub(r'"description":"[^"]*"', f'"description":"{desc}"', head, count=1)
    head = head.replace('"datePublished":"2026-12-18","dateModified":"2026-12-18"',
                        '"datePublished":"2026-12-20","dateModified":"2026-12-20"')
    head = re.sub(r'("name":"Payments Skills to Build in 2027")', f'"name":"{h1}"', head)
    head = re.sub(r'(data-pf-summary-schema>\{"@context": "https://schema.org", "@type": "WebPage", "abstract": ")[^"]*("\})',
                  r'\g<1>'+summary+r'\2', head)
    lis = ''.join(f'<li style="margin:4px 0">{t}</li>' for t in takeaways)
    main = (f'\n<main>\n<p class="meta">Guide · Published 20 December 2026 · Updated 20 December 2026</p>\n'
            f'<h1>{h1}</h1>'
            f'<section data-pf-summary-box aria-label="Summary" style="background:#F4F7FF;color:#14213D;border:1px solid #C7D2FE;border-left:4px solid #4F46E5;border-radius:12px;padding:16px 20px;margin:20px auto;max-width:900px;text-align:left;font-family:Inter,system-ui,sans-serif">'
            f'<p style="margin:0 0 10px;font-size:17px;line-height:1.55;color:#14213D"><strong>Summary:</strong> {summary}</p>'
            f'<p style="margin:0 0 6px;font-weight:700;color:#14213D">Key Takeaways</p>'
            f'<ul style="margin:0;padding-left:20px;line-height:1.55;color:#14213D">{lis}</ul></section>\n'
            + sections +
            '\n<a class="cta" href="../free-lessons">Start with free lessons</a>\n'
            '<a class="cta" href="../courses">See courses</a>\n')
    write(f'guides/{slug}.html', head + shell_pre + main + shell_post)
    print('guide written', slug)

guide('christmas-payments-cut-offs-and-value-dating',
 'Christmas Payments: Cut-Offs, Value Dating and Holiday Delays Explained',
 'Christmas Payments: Cut-Offs, Value Dating and Holiday Delays',
 'Why payments slow down over Christmas and New Year: bank holidays, cut-off times, value dating, screening queues and what to check before you send.',
 'Bank holidays, cut-offs, value dating and screening queues: why Christmas payments take longer and how to plan around them.',
 'Over Christmas and New Year, payments slow down because settlement systems, correspondent banks and screening teams work to holiday calendars, not because the payment has failed.',
 ['A payment sent after the cut-off is processed on the next business day',
  'Value date, not send date, decides when the beneficiary can use the money',
  'Instant schemes keep running, but limits and fraud checks still apply'],
 '''<p>Every December the same question lands in payment operations teams: the payment was sent, so where is it? In most cases nothing is broken. Christmas and New Year compress several bank holidays into a few days, and each currency, clearing system and correspondent bank keeps its own holiday calendar. This guide explains what actually happens to a payment over the holidays, and how to plan sending dates so money arrives when it is needed.</p>
<h2>1. Bank holidays stop settlement, not initiation</h2>
<p>You can usually initiate a payment on a bank holiday, but it cannot settle in a currency whose central bank or clearing system is closed. A euro payment needs TARGET services open, a US dollar payment needs Fedwire or CHIPS open, and a sterling payment needs the UK payment systems open. If any leg of the journey is closed, the payment waits for the next business day in that currency. Our <a href="clearing-vs-settlement">clearing versus settlement guide</a> explains why acceptance and settlement are different events.</p>
<h2>2. Cut-off times decide the processing day</h2>
<p>Each bank sets a cut-off time for same-day processing, and cut-offs are often earlier on Christmas Eve and New Year's Eve. A payment instructed after the cut-off is treated as received on the next business day, even if the app shows it as sent. For business analysts, the requirement to write is simple: show the customer the processing date and expected value date before they confirm, not after.</p>
<h2>3. Value dating is what the beneficiary feels</h2>
<p>The value date is the date funds are available to the beneficiary. Over the holidays, a payment sent on 24 December can carry a value date of 29 December or later once weekends and holidays in two countries are counted. Salary runs, supplier payments and rent standing orders all need holiday-aware value dating, which is why payroll teams bring December pay dates forward.</p>
<h2>4. Screening and investigations run with smaller teams</h2>
<p>Sanctions and fraud screening do not stop for Christmas, but the people who release held payments work reduced rotas. A payment that would normally clear a screening queue in an hour can wait until the next business day. If a payment is urgent, send it early, use complete beneficiary details, and keep the payment reference and UETR ready for the investigation team. See our <a href="uetr-explained">UETR guide</a> for how tracing works.</p>
<h2>5. Instant payments help, within limits</h2>
<p>Instant schemes such as UPI, Faster Payments and SEPA Instant run through the holidays, which makes them the practical choice for urgent domestic payments. They still carry scheme and bank limits, confirmation-of-payee checks and fraud monitoring, so a large first payment to a new beneficiary can still be held for review.</p>
<h2>A simple holiday sending checklist</h2>
<div class="card">
<p><strong>Check both calendars:</strong> holidays in the sender country and the beneficiary currency.</p>
<p><strong>Send before the cut-off:</strong> treat Christmas Eve and New Year's Eve as short days.</p>
<p><strong>Confirm the value date:</strong> ask when funds will be usable, not just when they leave.</p>
<p><strong>Keep references ready:</strong> payment reference and UETR make January investigations faster.</p>
</div>
<p>For the skills behind this, start with the free lessons on payment lifecycles and investigations, then read our <a href="payments-skills-2027">payments skills to build in 2027</a> guide for the year ahead.</p>''')

guide('new-year-payments-learning-plan-2027',
 'New Year Payments Learning Plan for 2027: A Practical Start',
 'New Year Payments Learning Plan for 2027',
 'A practical New Year learning plan for payments professionals in 2027: payment lifecycles, ISO 20022, SWIFT, investigations and interview readiness.',
 'Start 2027 with a structured payments learning plan: lifecycles, ISO 20022, SWIFT, investigations and career skills.',
 'A good New Year payments learning plan for 2027 works in order: payment lifecycles first, then ISO 20022 and SWIFT messages, then investigations, instant payments and interview practice.',
 ['Learn the payment lifecycle before memorising message fields',
  'ISO 20022 and SWIFT skills build directly on lifecycle knowledge',
  'Investigations and payment cases turn knowledge into job-ready judgement'],
 '''<p>January is when many banking and payments professionals decide to finally understand payments end to end, rather than one screen or one queue at a time. The mistake is starting with message formats. Formats make sense quickly once you know the journey a payment takes, who touches it, and where it can stop. This plan sequences the learning the way the work actually flows.</p>
<h2>Step 1: The payment lifecycle and the players</h2>
<p>Start with initiation, validation, screening, clearing, settlement, accounting and investigations, and the roles of debtor, creditor, their agents, clearing systems and central banks. Our <a href="payment-lifecycle-explained">payment lifecycle guide</a> and <a href="clearing-vs-settlement">clearing versus settlement guide</a> cover the foundations, and the free video lessons teach the same journey with worked examples.</p>
<h2>Step 2: ISO 20022 and SWIFT messages</h2>
<p>Next, learn to read the messages: pacs.008 for customer credit transfers, pacs.002 for status, pacs.004 for returns, camt.053 for statements and camt.056 for recalls, alongside MT103 and MT202 cover payments. The <a href="iso-20022-explained">ISO 20022 guide</a> and <a href="mt103-vs-pacs-008">MT103 versus pacs.008 comparison</a> are the right entry points.</p>
<h2>Step 3: Investigations, returns and recalls</h2>
<p>Real payments work is exception work. Tracing with the UETR, reading status reports, handling returns and recalls, and writing clear customer updates are the skills that show up in operations roles and business analyst interviews alike. Practise on real payment cases once the message basics are in place.</p>
<h2>Step 4: Instant payments, fraud checks and APIs</h2>
<p>Finish the plan with the growth areas for 2027: instant payment schemes, confirmation of payee and authorised push payment fraud controls, and payment APIs with idempotency. Our <a href="payments-skills-2027">payments skills to build in 2027</a> guide explains why each of these matters this year.</p>
<h2>How to pace the plan</h2>
<div class="card">
<p><strong>First month:</strong> lifecycles, schemes, clearing and settlement.</p>
<p><strong>Second month:</strong> ISO 20022 and SWIFT messages in depth.</p>
<p><strong>Third month:</strong> investigations, payment cases and timed practice tests.</p>
<p><strong>Ongoing:</strong> instant payments, fraud, APIs and interview preparation.</p>
</div>
<p>You can begin with the free lessons today, then follow a structured learning path when you are ready to go deeper. For holiday sending dates before the year turns, see our <a href="christmas-payments-cut-offs-and-value-dating">Christmas payments guide</a>.</p>''')

# 5) Internal links from guides index + 2027 guide.
s = read('guides.html')
anchor = '<a class="link-card" href="guides/payments-skills-2027"><b>Payments Skills to Build in 2027</b><span>Payments Careers</span></a>'
add = ('\n<a class="link-card" href="guides/christmas-payments-cut-offs-and-value-dating"><b>Christmas Payments: Cut-Offs, Value Dating and Holiday Delays</b><span>Payments Careers</span></a>'
       '\n<a class="link-card" href="guides/new-year-payments-learning-plan-2027"><b>New Year Payments Learning Plan for 2027</b><span>Payments Careers</span></a>')
if 'christmas-payments-cut-offs' not in s and anchor in s:
    write('guides.html', s.replace(anchor, anchor+add,1)); print('guides.html links added')
s = read('guides/payments-skills-2027.html')
if 'christmas-payments-cut-offs' not in s:
    s = s.replace('<a class="cta" href="../free-lessons">Start with free lessons</a>',
      '<p>Seasonal reading: <a href="christmas-payments-cut-offs-and-value-dating">Christmas payments, cut-offs and value dating</a> and our <a href="new-year-payments-learning-plan-2027">New Year payments learning plan for 2027</a>.</p>\n<a class="cta" href="../free-lessons">Start with free lessons</a>',1)
    write('guides/payments-skills-2027.html', s); print('2027 guide seasonal links added')

# 6) Sitemap: insert seasonal URLs, keep sorted one-per-line format, validate XML.
import xml.etree.ElementTree as ET
sm = read('sitemap.xml')
for slug in ('christmas-payments-cut-offs-and-value-dating','new-year-payments-learning-plan-2027'):
    loc = f'https://www.paymentstraininghub.com/guides/{slug}'
    if loc not in sm:
        lines = sm.splitlines()
        entry = f'  <url><loc>{loc}</loc><lastmod>2026-12-20</lastmod></url>'
        idx = next(i for i,l in enumerate(lines) if '<loc>' in l and l.split('<loc>')[1].split('</loc>')[0] > loc)
        lines.insert(idx, entry); sm = '\n'.join(lines)+'\n'; print('sitemap added', slug)
write('sitemap.xml', sm)
ET.fromstring(sm); print('sitemap XML valid, urls', sm.count('<url>'))
