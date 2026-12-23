import re, json, pathlib
R=pathlib.Path(__file__).resolve().parent.parent
# 1 fix undefined
b=R/'assets/bundles.js'; s=b.read_text()
s=s.replace("part.chapters + ' modules'","(part.modules||part.chapters) + ' modules'").replace("integ.chapters + ' modules'","(integ.modules||integ.chapters) + ' modules'")
b.write_text(s)
# cache bust
n=0
for f in R.rglob('*.html'):
    t=f.read_text(errors='ignore')
    if 'bundles.js?v=20261223popupfix1' in t:
        f.write_text(t.replace('bundles.js?v=20261223popupfix1','bundles.js?v=20261223undefinedfix1')); n+=1
print('cachebust',n)
tpl=(R/'payments-domain-training.html').read_text()
def page(slug,title,desc,h1,summary,body,faqs):
    t=tpl
    t=re.sub(r'<title>[^<]*</title>',f'<title>{title}</title>',t,1)
    t=re.sub(r'<meta name="description" content="[^"]*">',f'<meta name="description" content="{desc}">',t,1)
    t=t.replace('https://www.paymentstraininghub.com/payments-domain-training',f'https://www.paymentstraininghub.com/{slug}')
    t=re.sub(r'<meta property="og:title" content="[^"]*">',f'<meta property="og:title" content="{title}">',t,1)
    t=re.sub(r'<meta property="og:description" content="[^"]*">',f'<meta property="og:description" content="{desc}">',t,1)
    # remove old Course/FAQ schema (keep author schema)
    t=re.sub(r'<script type="application/ld\+json">\{.*?\}</script>\n?','',t,flags=re.S)
    schema={"@context":"https://schema.org","@graph":[
      {"@type":"Course","name":h1,"description":desc,"url":f"https://www.paymentstraininghub.com/{slug}",
       "provider":{"@id":"https://www.paymentstraininghub.com/#organization"},
       "hasCourseInstance":{"@type":"CourseInstance","courseMode":"online","courseWorkload":"PT40H"},
       "offers":[{"@type":"Offer","price":"2899","priceCurrency":"INR","category":"Integrated Course, one year"},
                 {"@type":"Offer","price":"3699","priceCurrency":"INR","category":"All-in-One, one year"}]},
      {"@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Home","item":"https://www.paymentstraininghub.com/"},
        {"@type":"ListItem","position":2,"name":h1,"item":f"https://www.paymentstraininghub.com/{slug}"}]},
      {"@type":"FAQPage","mainEntity":[{"@type":"Question","name":q,"acceptedAnswer":{"@type":"Answer","text":a}} for q,a in faqs]}]}
    t=t.replace('</head>',f'<script type="application/ld+json">{json.dumps(schema)}</script></head>',1)
    t=re.sub(r'<h1[^>]*>[^<]*</h1>',f'<h1>{h1}</h1>',t,1)
    t=re.sub(r'<p class="summary">.*?</p>',f'<p class="summary">{summary}</p>',t,1,flags=re.S)
    # replace toc + main
    t=re.sub(r'<aside class="toc">.*?</aside>','',t,1,flags=re.S)
    t=re.sub(r'<main class="content">.*?</main>',f'<main class="content">{body}</main>',t,1,flags=re.S)
    (R/f'{slug}.html').write_text(t); print(slug,len(t))

links='<p>Related: <a href="/payments-business-analyst-training">Payments Business Analyst training</a> &middot; <a href="/payments-domain-training">Payments domain training</a> &middot; <a href="/product-owner-payments">Payments Product Owner</a> &middot; <a href="/payments-training-bangalore">Payments training Bangalore</a> &middot; <a href="/guides/how-to-become-a-payments-business-analyst">How to become a payments business analyst</a> &middot; <a href="/free-lessons">Free lessons</a> &middot; <a href="/pricing">Pricing</a></p>'
common=f'''<section><h2>Curriculum and price, shown before sign-up</h2><p>15 domains, 103 modules and 918 lessons, plus simulators, labs, payment situations and interview practice. Integrated is ₹2,899 for one year; All-in-One is ₹3,699 including Career Vault. Start with <a href="/free-lessons">8 free video lessons</a> after free sign-in and <a href="/situations">10 free payment cases</a>. See <a href="/curriculum-index">full curriculum index</a> and <a href="/pricing">pricing</a>.</p>{links}</section>'''
page('payments-training-bangalore','Payments Training in Bangalore for BAs and Product Owners | Payments Training Hub',
 'Payments training for Bangalore banking, fintech and GCC professionals: UPI, ISO 20022, SWIFT, clearing, settlement and BA/PO practice. Online, self-paced, prices upfront.',
 'Payments Training in Bangalore',
 'Online, self-paced payments training built for Bangalore banking, fintech and global capability centre roles: UPI and India rails, ISO 20022, SWIFT, clearing, settlement, exceptions and the BA/PO work behind them.',
 f'''<section><h2>Why Bangalore payments roles ask for this</h2><p>Bangalore teams build and run payment products for Indian banks, fintechs and global banking captives. The work needs people who can trace a payment end to end: initiation and validation, fraud and sanctions checks, clearing, settlement, posting, reconciliation, and what happens on rejects, returns, recalls and investigations. This training teaches that lifecycle and how the systems interact: channels, payment hubs, core banking, scheme and clearing interfaces, and status APIs.</p>
 <h2>What you will learn</h2><ul><li>UPI, IMPS, NEFT, RTGS and NACH: flows, limits, cut-offs and failure handling.</li><li>ISO 20022 and SWIFT MT to MX: pacs.008, pacs.002, camt messages and field mapping.</li><li>Clearing versus settlement, liquidity, nostro/vostro and reconciliation breaks.</li><li>Cards, APIs and payment hub architecture, with requirements and acceptance criteria.</li><li>Interview-ready cases drawn from real payment situations.</li></ul>
 <h2>How it works</h2><p>Fully online and self-paced, so it fits around a Bangalore job and commute. No live cohort is promised and no accreditation we do not hold is claimed. Lessons have narrated audio, animated diagrams, transcripts, tests and cases.</p></section>{common}
 <section><h2>Frequently asked questions</h2><h3>Is this classroom training in Bangalore?</h3><p>No. It is online and self-paced, designed for professionals working in Bangalore banking, fintech and GCC teams.</p><h3>Does it cover UPI?</h3><p>Yes, alongside IMPS, NEFT, RTGS, NACH, cards, SWIFT and ISO 20022.</p></section>''',
 [('Is this classroom training in Bangalore?','No. It is online and self-paced, designed for professionals working in Bangalore banking, fintech and GCC teams.'),
  ('Does it cover UPI?','Yes, alongside IMPS, NEFT, RTGS, NACH, cards, SWIFT and ISO 20022.')])

pathlib.Path(R/'guides').mkdir(exist_ok=True)
# guide page at root slug file then move
page('guides/how-to-become-a-payments-business-analyst','How to Become a Payments Business Analyst | Payments Training Hub',
 'How to become a payments business analyst: payment lifecycle, ISO 20022, requirements, testing, cases and interview preparation, step by step.',
 'How to Become a Payments Business Analyst',
 'A practical route into payments business analysis: learn the payment lifecycle first, then messages, requirements, testing and interview evidence.',
 f'''<section><h2>The route, step by step</h2><ol><li><strong>Learn one payment end to end.</strong> Initiation, validation, clearing, settlement, posting and reconciliation, and where each step can fail.</li>
 <li><strong>Learn the rails.</strong> UPI, RTGS, SEPA, Fedwire, CHAPS and cards, and how their rules differ.</li>
 <li><strong>Read the messages.</strong> ISO 20022 pacs.008 and pacs.002, camt statements, and SWIFT MT to MX mapping field by field.</li>
 <li><strong>Do the BA work.</strong> Elicitation, BRD and FSD writing, process maps, acceptance criteria, test scenarios and defect triage on payment journeys.</li>
 <li><strong>Build evidence.</strong> Worked cases, investigations, returns and recalls you can explain in an interview without inventing experience.</li></ol>
 <h2>What hiring managers test</h2><p>Whether you can explain clearing versus settlement, trace a rejected payment, map a message field to a business rule, and write requirements a delivery team can build and test. Generic business analysis training rarely covers these; payments domain depth is the differentiator.</p></section>{common}
 <section><h2>Frequently asked questions</h2><h3>Do I need coding to become a payments BA?</h3><p>No. You need message, API and data literacy: reading fields, statuses and error codes, not writing production code.</p><h3>Where should a beginner start?</h3><p>With the free lessons and free payment cases, then the foundations modules in sequence.</p></section>''',
 [('Do I need coding to become a payments BA?','No. You need message, API and data literacy: reading fields, statuses and error codes, not writing production code.'),
  ('Where should a beginner start?','With the free lessons and free payment cases, then the foundations modules in sequence.')])

# internal links + schema boost on existing targets: add related nav if absent
for f in ['payments-business-analyst-training.html','payments-domain-training.html','product-owner-payments.html','pathways/product-owner.html']:
    p=R/f; t=p.read_text()
    if 'payments-training-bangalore' not in t:
        nav=f'<nav aria-label="Related payments training" data-seo-landing="20261223" style="max-width:1100px;margin:28px auto;padding:18px 20px;border:1px solid #d7dee8;border-radius:14px;background:#f7f9fc;color:#12233d"><strong>Related payments training</strong>{links}</nav>'
        t=t.replace('<footer',nav+'<footer',1); p.write_text(t); print('linked',f)
# product owner H1/title strengthen
p=R/'pathways/product-owner.html'; t=p.read_text()
t=t.replace('<title>Product Owner | Payments Training Hub</title>','<title>Payments Product Owner Course | Payments Training Hub</title>')
t=re.sub(r'<h1[^>]*>Product Owner</h1>','<h1>Payments Product Owner and Product Manager Course</h1>',t,1)
p.write_text(t)
# redirects aliases
rd=R/'_redirects'; t=rd.read_text()
for a,b in [('/courses/payments-business-analyst-training','/payments-business-analyst-training'),
            ('/courses/payments-domain-training','/payments-domain-training'),
            ('/payments-product-owner','/product-owner-payments')]:
    if a+' ' not in t: t+=f'\n{a} {b} 301\n'
rd.write_text(t)
# sitemap
sm=R/'sitemap.xml'; t=sm.read_text()
for slug in ['payments-training-bangalore','guides/how-to-become-a-payments-business-analyst']:
    if slug not in t:
        t=t.replace('</urlset>',f'  <url><loc>https://www.paymentstraininghub.com/{slug}</loc><lastmod>2026-12-23</lastmod></url>\n</urlset>')
sm.write_text(t); print('done')
