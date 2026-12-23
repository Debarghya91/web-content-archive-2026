#!/usr/bin/env python3
import json, re, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
def rd(p): return (R/p).read_text()
def wr(p,s): (R/p).write_text(s)
def sub(s,pat,rep,n=0):
    s2,c=re.subn(pat,rep,s,count=n,flags=re.S)
    assert c, pat[:80]
    return s2

# 1 Landing: Business Analyst Training + BA training course
p='payments-business-analyst-training.html'; s=rd(p)
title='Business Analyst Training: Payments BA Training Course | Payments Training Hub'
desc='Business analyst training for payments: a practical BA training course covering payment lifecycle, ISO 20022, SWIFT, APIs, requirements, testing and interviews.'
s=sub(s,r'<title>.*?</title>',f'<title>{title}</title>')
for pat,rep in [
 (r'(<meta name="description" content=")[^"]*(")',r'\g<1>'+desc+r'\g<2>'),
 (r'(<meta property="og:title" content=")[^"]*(")',r'\g<1>'+title+r'\g<2>'),
 (r'(<meta property="og:description" content=")[^"]*(")',r'\g<1>'+desc+r'\g<2>'),
 (r'(<meta name="twitter:title" content=")[^"]*(")',r'\g<1>'+title+r'\g<2>'),
 (r'(<meta name="twitter:description" content=")[^"]*(")',r'\g<1>'+desc+r'\g<2>')]:
    s=sub(s,pat,rep)
s=s.replace('<h1>Payments Business Analyst Training for Banking and Financial Services</h1>',
 '<h1>Business Analyst Training for Payments: A Practical BA Training Course</h1>')
s=s.replace('Last updated: 9 December 2026.','Last updated: 23 December 2026.')
# fix wrong Course + breadcrumb schema (SWIFT copy)
if 'SWIFT Payments Training", "description": "SWIFT payments training' in s:
 s=sub(s,r'<script type="application/ld\+json">\{"@context": "https://schema\.org", "@type": "Course", "name": "SWIFT Payments Training".*?</script>',
 '<script type="application/ld+json">'+json.dumps({"@context":"https://schema.org","@type":"Course","name":"Business Analyst Training for Payments","alternateName":["Payments Business Analyst Training","BA Training Course","Payments BA Training Course"],"description":desc,"url":"https://www.paymentstraininghub.com/payments-business-analyst-training","inLanguage":"en","provider":{"@id":"https://www.paymentstraininghub.com/#organization"},"author":{"@id":"https://www.paymentstraininghub.com/founder#author"}})+'</script>')
s=s.replace('"name": "SWIFT Payments Training", "item": "https://www.paymentstraininghub.com/swift-payments-training"',
 '"name": "Business Analyst Training", "item": "https://www.paymentstraininghub.com/payments-business-analyst-training"')
if 'data-seo-ba-course' not in s:
    sec='''<h2 class="pf-section-header" data-seo-ba-course="20261223">What this business analyst training covers</h2>
<p>This business analyst training is built for banking and payments work, not generic theory. As a BA training course it follows one payment end to end: initiation and screening, clearing and settlement, exceptions and investigations, and reconciliation, then turns that knowledge into the deliverables employers ask for: a BRD, user stories with acceptance criteria, an MT to ISO 20022 mapping workbook, API requirements and SIT/UAT scenarios.</p>
<p>Start with the <a href="/free-lessons">free lessons</a> (first 4 open without sign-in, next 4 after free sign-in), compare <a href="/pricing">pricing</a> before you buy, and read the <a href="/guides/payments-business-analyst-jobs">Payments Business Analyst Jobs</a> career guide for how these skills map to BA jobs. Product-side readers can continue to <a href="/product-owner-payments">Payments Product Owner</a> training.</p>
'''
    s=s.replace('<h2 class="pf-section-header">Key Takeaways</h2>',sec+'<h2 class="pf-section-header">Key Takeaways</h2>',1)
if 'What is business analyst training for payments?' not in s:
    faq='''<p><b>What is business analyst training for payments?</b> It is training that teaches BA craft through real payment work: lifecycle, messages, clearing, settlement, exceptions, requirements, mapping, APIs and testing, with deliverables you can show in interviews.</p>
<p><b>Is this BA training course suitable for beginners?</b> Yes. It starts from first principles and builds to mapping, testing and interview preparation. We provide training, interview preparation and career guidance; we do not provide direct placement.</p>
'''
    s=s.replace('<p><b>What does a payments business analyst do?</b>',faq+'<p><b>What does a payments business analyst do?</b>',1)
    # FAQ schema: insert two questions at start of mainEntity
    add=json.dumps([{"@type":"Question","name":"What is business analyst training for payments?","acceptedAnswer":{"@type":"Answer","text":"Business analyst training for payments teaches BA craft through real payment work: lifecycle, messages, clearing, settlement, exceptions, requirements, ISO 20022 mapping, APIs and testing."}},{"@type":"Question","name":"Is this BA training course suitable for beginners?","acceptedAnswer":{"@type":"Answer","text":"Yes. This BA training course starts from first principles and builds to mapping, testing and interview preparation. Payments Training Hub provides training, interview preparation and career guidance, not direct placement."}}])[1:-1]+', '
    s=s.replace('"@type": "FAQPage", "mainEntity": [','"@type": "FAQPage", "mainEntity": ['+add,1)
wr(p,s)

# 2 Jobs career guide (clone guide shell, new content, no fake listings / no JobPosting)
g=rd('guides/how-to-become-a-payments-business-analyst.html')
jt='Payments Business Analyst Jobs: BA Jobs Career Guide | Payments Training Hub'
jd='Payments Business Analyst Jobs and BA jobs career guide: role types, skills employers test, resume and interview preparation, and where to apply. No fake listings.'
g=sub(g,r'<title>.*?</title>',f'<title>{jt}</title>')
for pat,rep in [
 (r'(<meta name="description" content=")[^"]*(")',r'\g<1>'+jd+r'\g<2>'),
 (r'(<link rel="canonical" href=")[^"]*(")',r'\g<1>https://www.paymentstraininghub.com/guides/payments-business-analyst-jobs\g<2>'),
 (r'(<meta property="og:url" content=")[^"]*(")',r'\g<1>https://www.paymentstraininghub.com/guides/payments-business-analyst-jobs\g<2>'),
 (r'(<meta property="og:title" content=")[^"]*(")',r'\g<1>'+jt+r'\g<2>'),
 (r'(<meta property="og:description" content=")[^"]*(")',r'\g<1>'+jd+r'\g<2>')]:
    if re.search(pat,g): g=sub(g,pat,rep)
schema='<script type="application/ld+json">'+json.dumps({"@context":"https://schema.org","@graph":[
 {"@type":"Article","headline":"Payments Business Analyst Jobs: BA Jobs Career Guide","description":jd,"url":"https://www.paymentstraininghub.com/guides/payments-business-analyst-jobs","inLanguage":"en","author":{"@id":"https://www.paymentstraininghub.com/founder#author"},"publisher":{"@id":"https://www.paymentstraininghub.com/#organization"},"dateModified":"2026-12-23"},
 {"@type":"FAQPage","mainEntity":[
  {"@type":"Question","name":"Where can I find Payments Business Analyst Jobs?","acceptedAnswer":{"@type":"Answer","text":"Apply through employer career pages and reputable job boards, and verify every listing on the employer's own careers page before applying. This guide explains BA jobs and preparation; it does not publish job listings and does not provide direct placement."}},
  {"@type":"Question","name":"What skills do BA jobs in payments require?","acceptedAnswer":{"@type":"Answer","text":"Payment lifecycle, ISO 20022 and SWIFT messages, clearing and settlement, exceptions and investigations, requirements writing, API analysis, and SIT and UAT testing."}}]}]})+'</script>'
g=g.replace('</head>',schema+'</head>',1)
hero='''<div class="hero"><p class="eyebrow">BA Jobs Career Guide</p><h1>Payments Business Analyst Jobs</h1><p class="summary">A practical guide to BA jobs in payments: the role types employers hire for, the skills they test, and how to prepare your resume and interviews. This page is career guidance only. It does not publish job listings, and Payments Training Hub does not provide direct placement.</p>
<div class="hero-actions"><a class="cta" href="/free-lessons">Start with free payments learning</a> <a class="cta-secondary" href="/payments-business-analyst-training">Business analyst training</a></div></div>'''
body='''<div class="layout"><aside class="toc"><h2>On this page</h2><ol><li><a href="#roles">BA job role types</a></li><li><a href="#skills">Skills employers test</a></li><li><a href="#apply">Where and how to apply</a></li><li><a href="#prepare">Resume and interview preparation</a></li></ol></aside><div class="content">
<section id="roles"><h2>BA jobs in payments: role types</h2><p>Payments Business Analyst Jobs appear under several titles: payments business analyst, banking business analyst, product owner for payment features, and operations, reconciliation and investigations analyst. The common thread is turning banking needs into requirements developers can build, mappings testers can verify, and processes operations teams can run.</p><p>Typical work includes ISO 20022 migration, payment hub changes, API integrations, clearing and settlement changes, screening and investigations workflows, and customer onboarding for payment products.</p></section>
<section id="skills"><h2>Skills employers test for Payments Business Analyst Jobs</h2><ul><li>End-to-end payment lifecycle: initiation, screening, clearing, settlement, reconciliation and exceptions.</li><li>Messages: MT103 and MT202, pacs.008 and pacs.009, pacs.002, camt.029, pacs.004 and pain.001.</li><li>Requirements craft: BRD, user stories, acceptance criteria and business rules catalogues.</li><li>API analysis: contracts, error codes, idempotency, timeouts and duplicate handling.</li><li>Testing: SIT and UAT scenarios traced to requirements and mappings.</li></ul><p>Build these through our <a href="/payments-business-analyst-training">business analyst training</a>, a practical <a href="/payments-business-analyst-training">BA training course</a> for payments, and practise on <a href="/situations">payment cases</a>.</p></section>
<section id="apply"><h2>Where and how to apply for BA jobs</h2><p>Apply through employer career pages and reputable job boards. Verify every opening on the employer's own careers page before you apply, check the role location and experience asked for, and never pay anyone for a job offer or interview. Tailor each application to the payment rails, messages and systems named in the job description, using evidence from your own project work.</p></section>
<section id="prepare"><h2>Resume and interview preparation</h2><p>Lead your resume with payment outcomes: a mapping you built, an investigation you ran, a defect you traced to its root cause. Prepare lifecycle, message and exception scenarios until you can explain them without notes. Use <a href="/interview-prep">interview preparation</a>, the <a href="/guides/how-to-become-a-payments-business-analyst">how to become a payments business analyst</a> guide, and <a href="/free-lessons">free lessons</a> to close gaps before you apply. Product-side applicants should also read <a href="/product-owner-payments">Payments Product Owner</a> training.</p>
<h3>Do you provide placement?</h3><p>No. We provide payments training, interview preparation and career guidance to help you apply confidently. We do not provide direct placement and we do not publish job listings on this page.</p></section>
</div></div>'''
start=g.find('<div class="hero">'); end=g.find('<p data-seo-best-link')
assert start>0 and end>start
g=g[:start]+hero+body+g[end:]
g=g.replace('Payments Domain Training</nav>','BA Jobs Career Guide</nav>')
wr('guides/payments-business-analyst-jobs.html',g)

# 3 Payments Product Owner
p='product-owner-payments.html'; s=rd(p)
title='Payments Product Owner Training: Strategy, Roadmaps, Delivery | Payments Training Hub'
desc='Payments Product Owner training: product strategy, roadmaps, scheme onboarding, build versus buy, pricing, delivery and AI product ownership for payments.'
s=sub(s,r'<title>.*?</title>',f'<title>{title}</title>')
for pat,rep in [
 (r'(<meta name="description" content=")[^"]*(")',r'\g<1>'+desc+r'\g<2>'),
 (r'(<meta property="og:title" content=")[^"]*(")',r'\g<1>'+title+r'\g<2>'),
 (r'(<meta property="og:description" content=")[^"]*(")',r'\g<1>'+desc+r'\g<2>'),
 (r'(<meta name="twitter:title" content=")[^"]*(")',r'\g<1>'+title+r'\g<2>'),
 (r'(<meta name="twitter:description" content=")[^"]*(")',r'\g<1>'+desc+r'\g<2>')]:
    if re.search(pat,s): s=sub(s,pat,rep)
s=s.replace('<h1>Product Owner in Payments</h1>','<h1>Payments Product Owner Training</h1>')
s=s.replace('<p>A payments product owner needs','<p>A Payments Product Owner needs')
if 'data-seo-po' not in s:
    sec='''<h2 class="pf-section-header" data-seo-po="20261223">What a Payments Product Owner does</h2>
<p>A Payments Product Owner owns the roadmap for a payment product: which rails and markets to support, how customers onboard, how pricing and limits work, and how exceptions, investigations and reconciliation are handled when payments fail. The role sits between customers, engineering, risk and operations, and it needs enough payments depth to challenge estimates and enough product judgement to say no.</p>
<p>Pair this with <a href="/payments-business-analyst-training">business analyst training</a> for requirements and mapping depth, the <a href="/guides/payments-business-analyst-jobs">Payments Business Analyst Jobs</a> guide for career context, and <a href="/free-lessons">free lessons</a> to judge the teaching before you buy. See <a href="/pricing">pricing</a> before sign-up.</p>
'''
    s=s.replace('<h2 class="pf-section-header">What you will learn</h2>',sec+'<h2 class="pf-section-header">What you will learn</h2>',1)
# Course schema name if present
s=re.sub(r'("@type": "Course", "name": ")[^"]*(")',r'\g<1>Payments Product Owner Training\g<2>',s,count=1)
wr(p,s)

# 4 Internal links
links='''<p data-seo-ba-phrases="20261223">Career and role pathways: <a href="/payments-business-analyst-training">business analyst training</a> &middot; <a href="/payments-business-analyst-training">BA training course</a> &middot; <a href="/guides/payments-business-analyst-jobs">BA jobs</a> &middot; <a href="/guides/payments-business-analyst-jobs">Payments Business Analyst Jobs</a> &middot; <a href="/product-owner-payments">Payments Product Owner</a></p>\n'''
for f in ['index.html','payments-training.html','free-lessons.html','payments-domain-training.html','guides/how-to-become-a-payments-business-analyst.html','interview-prep.html']:
    s=rd(f)
    if 'data-seo-ba-phrases' not in s:
        assert '</body>' in s, f
        s=s.replace('</body>',links+'</body>',1); wr(f,s)

# 5 Redirect aliases
s=rd('_redirects')
for a in ['/business-analyst-training /payments-business-analyst-training 301',
          '/ba-training-course /payments-business-analyst-training 301',
          '/ba-jobs /guides/payments-business-analyst-jobs 301',
          '/payments-business-analyst-jobs /guides/payments-business-analyst-jobs 301']:
    if a.split()[0]+' ' not in s: s=a+'\n'+s
wr('_redirects',s)

# 6 Sitemap
s=rd('sitemap.xml')
if 'guides/payments-business-analyst-jobs' not in s:
    s=s.replace('</urlset>','  <url><loc>https://www.paymentstraininghub.com/guides/payments-business-analyst-jobs</loc><lastmod>2026-12-23</lastmod></url>\n</urlset>')
for url in ['payments-business-analyst-training','product-owner-payments']:
    s=re.sub(r'(<loc>https://www\.paymentstraininghub\.com/'+url+r'</loc><lastmod>)[^<]*(</lastmod>)',r'\g<1>2026-12-23\g<2>',s)
wr('sitemap.xml',s)
print('ok')

# 7 Additional phrases: exact sections on safe targets + hub + aliases
topics=[
 ("payments BA course","/payments-business-analyst-training","payments-business-analyst-training.html","A payments BA course should teach lifecycle, messages, requirements, mapping, APIs and testing through real payment work."),
 ("payments BA jobs","/guides/payments-business-analyst-jobs","guides/payments-business-analyst-jobs.html","Payments BA jobs reward evidence: mappings, investigations and defects traced to root cause. This guide covers preparation, not listings."),
 ("banking BA training","/banking-business-analyst-training","banking-business-analyst-training.html","Banking BA training covers requirements, workshops and delivery for banking change, with payments as the deepest domain example."),
 ("banking business analyst","/banking-business-analyst-training","banking-business-analyst-training.html","A banking business analyst turns banking needs into buildable requirements, testable mappings and runnable operations processes."),
 ("ISO20022 course","/iso-20022-training-course","iso-20022-training-course.html","An ISO20022 course should cover pacs, pain and camt messages, field mapping from MT, truncation decisions and testing."),
 ("SWIFT course","/swift-payments-training","swift-payments-training.html","A SWIFT course should cover MT103, MT202, correspondent banking, charges, gpi tracking and the move to ISO 20022."),
 ("SEPA training","/sepa-faster-payments-training","sepa-faster-payments-training.html","SEPA training covers credit transfer, direct debit, returns, refunds and European scheme rules end to end."),
 ("payments interview questions","/interview-prep","interview-prep.html","Payments interview questions test lifecycle, messages, clearing, settlement, exceptions and deliverables. Practise with structured answers."),
 ("payments BA interview","/interview-prep","interview-prep.html","A payments BA interview checks whether you can trace a payment, explain a mapping and investigate a failure from evidence."),
]
for phrase,url,f,desc in topics:
    s=rd(f)
    if f'data-seo-topic="{phrase}"' not in s:
        sec=f'<section data-seo-topic="{phrase}" style="max-width:1100px;margin:28px auto;padding:18px 20px;border:1px solid #d7dee8;border-radius:14px;background:#f7f9fc;color:#12233d"><h2>{phrase[0].upper()+phrase[1:]}</h2><p>{desc} Start with <a href="/free-lessons">free lessons</a> and check <a href="/pricing">pricing</a> before sign-up.</p></section>\n'
        s=s.replace('</body>',sec+'</body>',1); wr(f,s)
hub_topics=[
 ("cross border payments training","/domains/d06-cross-border-payments","Correspondent banking, charges, FX, screening, gpi and investigations across borders."),
 ("payment gateway training","/chapters/ch30-payment-gateway-architecture","Gateway architecture, authorisation, capture, settlement, refunds and reconciliation."),
 ("cards payments training","/domains/d08-cards-and-alternative-payments","Card authorisation, clearing, settlement, tokenisation, disputes and compliance."),
 ("UPI training","/chapters/ch9-india-upi-imps-neft-rtgs","UPI, IMPS, NEFT and RTGS in India: flows, limits, failures and refunds."),
 ("Fedwire training","/chapters/ch10-us-fedwire-fednow-ach-chips","Fedwire, FedNow, ACH and CHIPS: US rails, settlement and cut-offs."),
 ("ACH training","/guides/ach-vs-rtgs","ACH batches, net settlement, returns and how ACH differs from RTGS."),
 ("real time payments training","/chapters/ch46-real-time-payments-architecture","Real-time architecture, 24x7 operations, liquidity, fraud controls and exceptions."),
 ("payment operations training","/chapters/ch44-payment-operations","Payment operations: queues, investigations, reconciliation, controls and service levels."),
]
all_links=topics+[(p,u,None,d) for p,u,d in hub_topics]
nav='<nav aria-label="Payments training topics" data-seo-topics="20261223" style="max-width:1100px;margin:28px auto;padding:18px 20px;border:1px solid #d7dee8;border-radius:14px;background:#f7f9fc;color:#12233d"><strong>Payments training topics</strong><ul>'+''.join(f'<li><a href="{u}">{p}</a>: {d}</li>' for p,u,_,d in all_links)+'</ul></nav>\n'
for f in ['index.html','payments-training.html','free-lessons.html','payments-domain-training.html']:
    s=rd(f)
    if 'data-seo-topics' not in s:
        s=s.replace('</body>',nav+'</body>',1); wr(f,s)
# interview H1 exact-ish
s=rd('interview-prep.html'); s=s.replace('<h1>Interview Preparation</h1>','<h1>Payments BA Interview Preparation</h1>'); wr('interview-prep.html',s)
# aliases
s=rd('_redirects')
aliases={'/payments-ba-course':'/payments-business-analyst-training','/payments-ba-jobs':'/guides/payments-business-analyst-jobs','/banking-ba-training':'/banking-business-analyst-training','/banking-business-analyst':'/banking-business-analyst-training','/iso20022-course':'/iso-20022-training-course','/swift-course':'/swift-payments-training','/cross-border-payments-training':'/domains/d06-cross-border-payments','/payment-gateway-training':'/chapters/ch30-payment-gateway-architecture','/cards-payments-training':'/domains/d08-cards-and-alternative-payments','/upi-training':'/chapters/ch9-india-upi-imps-neft-rtgs','/sepa-training':'/sepa-faster-payments-training','/fedwire-training':'/chapters/ch10-us-fedwire-fednow-ach-chips','/ach-training':'/guides/ach-vs-rtgs','/real-time-payments-training':'/chapters/ch46-real-time-payments-architecture','/payment-operations-training':'/chapters/ch44-payment-operations','/payments-interview-questions':'/interview-prep','/payments-ba-interview':'/interview-prep'}
for a,t in aliases.items():
    if a+' ' not in s: s=f'{a} {t} 301\n'+s
wr('_redirects',s)
print('topics ok')
