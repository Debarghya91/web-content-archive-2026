import os,re,json,glob
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));os.chdir(ROOT)
RED={
'/payments-business-analyst-training':'/payments-business-analyst-course',
'/business-analyst-payments-training':'/payments-business-analyst-course',
'/banking-business-analyst-training':'/payments-business-analyst-course',
'/iso-20022-course':'/iso-20022-training-course',
'/iso-20022-complete-guide':'/iso-20022-training-course',
'/payments-domain-training':'/payments-training',
'/payment-systems-training':'/payments-training',
'/payment-processing-training':'/payments-training',
'/swift-complete-guide':'/guides/swift-payments-explained',
'/swift-mt-to-iso-20022-mapping':'/guides/mt-mx-field-mapping',
'/rtgs-vs-ach':'/guides/ach-vs-rtgs',
'/case-studies':'/payment-case-studies',
'/interview':'/interview-prep',
'/labs-simulators':'/labs'}
MERGE={
'payments-business-analyst-course.html':('<h2>Business analyst training, BA training course and banking BA routes</h2><p>This payments business analyst course consolidates the former business analyst training, BA training course, business analyst payments training and banking business analyst training routes. It covers the end-to-end payment lifecycle, payment hub architecture, requirements and business rules, ISO 20022 data mapping, payment APIs, clearing and settlement, exceptions, investigations, testing, defect management and interview preparation. Banking business analysts also learn requirements workshops, delivery handoffs and what good acceptance criteria look like. Read the <a href="/payments-ba-complete-guide">payments business analyst complete guide</a> for the role in depth.</p>'),
'iso-20022-training-course.html':('<h2>ISO 20022 course and complete guide</h2><p>This ISO 20022 training course consolidates the former ISO 20022 course and ISO 20022 complete guide. It explains what ISO 20022 is and is not, the business problem it solves, pain, pacs and camt message families, one payment end to end, MT to MX migration and CBPR+, validation errors, what breaks in production and what a business analyst must specify. Use the <a href="/iso-20022/">ISO 20022 message reference hub</a> for individual message guides.</p>'),
'guides/swift-payments-explained.html':('<h2>SWIFT payments complete guide</h2><p>This SWIFT reference consolidates the former SWIFT payments complete guide: what SWIFT is and is not, the MT messages that matter, how a cross-border payment travels, charges and beneficiary amounts, gpi and UETR tracking, investigations, MT to MX and CBPR+, and what a payments BA needs to know. For structured learning, take the <a href="/swift-payments-training">SWIFT payments training course</a>.</p>'),
'guides/mt-mx-field-mapping.html':('<h2>SWIFT MT to ISO 20022 mapping</h2><p>This reference consolidates SWIFT MT to ISO 20022 mapping, including MT103 to pacs.008 field mapping, structured and unstructured data, charges, agents, remittance information and the checks a BA should run before sign-off.</p>'),
'guides/ach-vs-rtgs.html':('<h2>RTGS vs ACH</h2><p>RTGS settles each high-value payment individually in real time with finality, while ACH batches lower-value payments and settles net at set windows. The right rail depends on value, urgency, cut-offs, liquidity and cost. This guide consolidates the former RTGS vs ACH comparison, including clearing versus settlement and domestic and cross-border examples.</p>'),
'payment-case-studies.html':('<h2>Payments case studies</h2><p>These payment case studies consolidate the former payments case studies collection. Each case shows the payment problem, the parties and messages involved, where the payment failed or was delayed, and the requirement, control or investigation step that resolves it.</p>'),
'interview-prep.html':('<h2>Payments interview centre</h2><p>This page consolidates the former interview centre with payments BA interview preparation: question types, sample questions, a four-week plan, how to answer with lifecycle and exception detail, and where to practise.</p>'),
'labs.html':('<h2>Labs and simulators</h2><p>This page consolidates labs and simulators: run payment lifecycle and exception simulators, use the ISO 20022 message and mapping lab, work practical BA and PO labs, and check readiness with timed tests.</p>')}
for f,sec in MERGE.items():
 t=open(f).read()
 if 'data-seo-consolidated="20261224"' not in t:
  t=t.replace('</main>',f'<section class="section" data-seo-consolidated="20261224">{sec}</section></main>',1);open(f,'w').write(t)
# payments-training rebuild main + schema
f='payments-training.html';t=open(f).read()
faqs=[
('What does payments training cover?','Payments training covers initiation, screening, clearing, settlement, reconciliation, SWIFT and ISO 20022 messaging, domestic and cross-border rails, cards, APIs, exceptions and investigations.'),
('Who is this payments training for?','It is for business analysts, product owners, operations and investigations staff, engineers, testers and career switchers who need to understand how banks process payments end to end.'),
('How much does payments training cost?','The first 4 free lessons are open without sign-in and the next 4 open after free sign-in. Each of the five groups is ₹699, the Integrated Course is ₹2,899 and All-in-One is ₹3,699, each with one year of access.'),
('What is included in the Integrated Course?','The Integrated Course includes 103 modules, 918 lessons and 105 timed tests, with 10 simulators, 572 payment cases, 500 interview questions and 27 ISO 20022 explorer exercises.'),
('Is there a certificate or accreditation?','Payments Training Hub provides its own course completion certificate. It is not an IIBA or SWIFT accreditation and does not claim official endorsement by either body.'),
('How is this different from a short payments domain course?','A short domain course usually introduces terminology and rails. This training follows complete payment journeys, message fields, system integration, exceptions, investigations, requirements and testing, so the concepts can be used in project work.'),
('Where should I start?','Start with the free lessons, then Group 1 Payments Foundations. Business analysts should continue to the payments business analyst course, while message specialists can go deeper in ISO 20022 and SWIFT training.')]
# remove duplicate author/google/faq schema scripts, keep graph/course/breadcrumb
scripts=list(re.finditer(r'<script[^>]*type="application/ld\+json"[^>]*>.*?</script>',t,re.S))
for m in reversed(scripts):
 d=json.loads(re.search(r'>(.*)</script>',m.group(0),re.S).group(1))
 if 'data-pf-author-schema' in m.group(0) or 'data-google-ai-seo' in m.group(0) or d.get('@type')=='FAQPage':t=t[:m.start()]+t[m.end():]
faq_schema={'@context':'https://schema.org','@type':'FAQPage','url':'https://www.paymentstraininghub.com/payments-training','mainEntity':[{'@type':'Question','name':q,'acceptedAnswer':{'@type':'Answer','text':a}} for q,a in faqs]}
t=t.replace('</head>',f'<script type="application/ld+json">{json.dumps(faq_schema,ensure_ascii=False)}</script></head>',1)
main=f'''<main><nav class="crumbs"><a href="/">Home</a> / Payments Training</nav><section class="section">
<h1>Payments Training Online for Business Analysts and Banking Professionals</h1>
<p>Learn payments the way banks actually process them: initiation, screening, clearing, settlement, reconciliation, SWIFT and ISO 20022 messages, domestic and cross-border rails, cards, APIs, exceptions and investigations.</p>
<p><a class="btn" href="/free-lessons">Start 4 free lessons</a> <a class="btn" href="/pricing">See pricing</a></p>
<p><small>First 4 free lessons open without sign-in; next 4 open after free sign-in. Last updated: 24 December 2026.</small></p>
<h2>What you will be able to do</h2><ul>
<li>Explain a payment end to end, from initiation and screening through clearing, settlement and reconciliation.</li>
<li>Read and map SWIFT MT and ISO 20022 MX messages, including pain, pacs and camt families.</li>
<li>Investigate rejects, returns, recalls, sanctions holds and reconciliation breaks with evidence.</li>
<li>Write payment requirements, acceptance criteria and test cases that cover happy paths and exceptions.</li></ul>
<h2>Curriculum: five groups, 103 modules, 918 lessons, 105 tests</h2>
<ul><li><strong>Group 1 Payments Foundations</strong> (23 modules, 206 lessons): instruments, ecosystem, lifecycle and domestic systems.</li>
<li><strong>Group 2 Messages and Cross-Border Payments</strong> (22 modules, 220 lessons): SWIFT MT, ISO 20022, mapping and CBPR+.</li>
<li><strong>Group 3 Clearing, Settlement and Exceptions</strong> (24 modules, 208 lessons): liquidity, reconciliation and investigations.</li>
<li><strong>Group 4 Cards, Architecture and Engineering</strong> (20 modules, 167 lessons): cards, hubs, gateways, APIs and security.</li>
<li><strong>Group 5 The BA at Work and Emerging Payments</strong> (14 modules, 117 lessons): requirements, workshops and product ownership.</li></ul>
<h3>Start here</h3><p>Begin with what a payment is, payment instruments, the payment ecosystem and the payment lifecycle, then follow the group that matches your role. Business analysts should continue to the <a href="/payments-business-analyst-course">payments business analyst course</a> and <a href="/payments-ba-complete-guide">payments BA complete guide</a>.</p>
<h2>Hands-on practice</h2><p>Use 10 payments simulators, work 572 payment cases, take 105 timed tests, practise 500 interview questions and complete 27 ISO 20022 explorer exercises. Explore the <a href="/labs">payments labs and simulators</a>, <a href="/payment-case-studies">payment case studies</a> and <a href="/interview-prep">payments BA interview preparation</a>.</p>
<h2>Payments domain, systems and processing training</h2><p>This page consolidates payments domain training, payment systems training and payment processing training. Domain training connects rails, messages and operations; systems training compares RTGS, ACH and instant payments; processing training follows clearing, settlement, liquidity, reconciliation and exception handling. For the best payments domain training, judge lifecycle depth, message-level detail, exception coverage, hands-on practice and transparent pricing before sign-up.</p>
<h2>Pricing</h2><ul><li><strong>Free:</strong> first 4 lessons open, next 4 after free sign-in.</li><li><strong>Each group:</strong> ₹699 for one year.</li><li><strong>Integrated Course:</strong> ₹2,899 for all five groups.</li><li><strong>All-in-One:</strong> ₹3,699 for Integrated Course plus Career Vault.</li></ul>
<p>Honest comparison: this is practical, self-paced payments training with a Payments Training Hub completion certificate. It is not IIBA or SWIFT accreditation, and it does not promise placement.</p>
<h2>Frequently asked questions</h2>{''.join(f'<h3>{q}</h3><p>{a}</p>' for q,a in faqs)}
<section class="pf-author-profile" aria-label="About the author"><h2>About the author</h2><img src="https://www.paymentstraininghub.com/assets/author-linkedin-dp.jpg?v=20261223author3" alt="Debarghya Mondal, Founder and Lead Payments Trainer" width="104" height="104" loading="lazy"><p><strong>Debarghya Mondal</strong>, Founder and Lead Payments Trainer. Senior Business Analyst specialising in payments transformation, with nine years in payments and 12 years in IT. He writes every lesson himself, following the end-to-end payment lifecycle and how channels, payment hubs, core banking and scheme gateways integrate.</p><p>PGPM (MBA) · ISO 20022 and SWIFT · Cross-border payments · APIs and systems integration</p></section>
</section></main>'''
t=re.sub(r'<main>.*?</main>',main,t,count=1,flags=re.S)
open(f,'w').write(t)
# internal links + .in sweep all html
for f in glob.glob('**/*.html',recursive=True):
 if f.startswith(('lessons/','node_modules/')):continue
 t=open(f,errors='ignore').read();o=t
 t=re.sub(r'(?:www\.)?paymentstraininghub\.in','www.paymentstraininghub.com',t)
 for s,d in RED.items():
  t=t.replace(f'href="{s}"',f'href="{d}"').replace(f'href="{s}.html"',f'href="{d}"').replace(f'href="{s[1:]}"',f'href="{d}"').replace(f'href="{s[1:]}.html"',f'href="{d}"').replace(f'https://www.paymentstraininghub.com{s}"',f'https://www.paymentstraininghub.com{d}"').replace(f'https://www.paymentstraininghub.com{s}.html"',f'https://www.paymentstraininghub.com{d}"')
 if t!=o:open(f,'w').write(t)
# hub-spoke links guides/chapters
nav='<nav aria-label="Payments training pillars" data-pillar-links="20261224"><strong>Go deeper:</strong> <a href="/payments-training">payments training online</a> · <a href="/payments-business-analyst-course">payments business analyst course</a> · <a href="/iso-20022-training-course">ISO 20022 training course</a> · <a href="/swift-payments-training">SWIFT payments training course</a></nav>'
for f in glob.glob('guides/*.html')+glob.glob('chapters/*.html'):
 t=open(f,errors='ignore').read()
 if 'data-pillar-links="20261224"' not in t and '</main>' in t:open(f,'w').write(t.replace('</main>',nav+'</main>',1))
# redirects: update targets, prepend sources
lines=open('_redirects').read().splitlines();out=[]
for l in lines:
 p=l.split()
 if len(p)>=3 and p[1] in RED:p[1]=RED[p[1]];l=' '.join(p)
 if len(p)>=1 and p[0] in RED:continue
 out.append(l)
rules=[]
for s,d in RED.items():rules += [f'{s} {d} 301',f'{s}.html {d} 301']
open('_redirects','w').write('\n'.join(rules+out)+'\n')
# sitemap remove sources, refresh targets
t=open('sitemap.xml').read()
for s in RED:t=re.sub(r'\s*<url><loc>https://www\.paymentstraininghub\.com'+re.escape(s)+r'</loc>.*?</url>','',t)
for d in set(RED.values()):
 t=re.sub(r'(<loc>https://www\.paymentstraininghub\.com'+re.escape(d)+r'</loc><lastmod>)[^<]+',r'\g<1>2026-12-24',t)
open('sitemap.xml','w').write(t)
# delete source pages
for s in RED:
 p=s[1:]+'.html'
 if os.path.exists(p):os.remove(p)
print('redirects',len(RED),'sources deleted')
# Part 3 additions (idempotent)
open('llms.txt','w').write('''# Payments Training Hub
> Practical payments training for business analysts, product owners and banking professionals at https://www.paymentstraininghub.com

## Pillars
- Payments training: https://www.paymentstraininghub.com/payments-training
- Payments business analyst course: https://www.paymentstraininghub.com/payments-business-analyst-course
- Payments BA complete guide: https://www.paymentstraininghub.com/payments-ba-complete-guide
- ISO 20022 training course: https://www.paymentstraininghub.com/iso-20022-training-course
- ISO 20022 message hub: https://www.paymentstraininghub.com/iso-20022/
- SWIFT payments training: https://www.paymentstraininghub.com/swift-payments-training
- SWIFT reference: https://www.paymentstraininghub.com/guides/swift-payments-explained
- Free lessons: https://www.paymentstraininghub.com/free-lessons
- Pricing: https://www.paymentstraininghub.com/pricing

## Curriculum and pricing
103 modules, 918 lessons, 105 timed tests, 10 simulators, 572 payment cases, 500 interview questions and 27 ISO 20022 explorer exercises. First 4 free lessons open without sign-in; next 4 after free sign-in. Five groups are ₹699 each, Integrated Course ₹2,899 and All-in-One ₹3,699 for one year.
''')
import html as _html
for f in glob.glob('guides/*.html'):
 t=open(f,errors='ignore').read()
 if 'data-tldr="20261224"' not in t:
  paras=[]
  for m in re.finditer(r'<p[^>]*>(.*?)</p>',t,re.S|re.I):
   x=_html.unescape(re.sub(r'\s+',' ',re.sub('<.*?>',' ',m.group(1)))).strip()
   if len(x.split())>=25 and 'Payments Training Hub' not in x[:40]:paras.append(x)
  words=' '.join(paras[:2]).split()
  if len(words)<40:words += 'Use the worked example, related lessons and practice links below to apply this in requirements, testing, operations and investigations.'.split()
  tldr=' '.join(words[:55]).rstrip(' ,;:')+'.'
  t=re.sub(r'(</h1>)',r'\1<p data-tldr="20261224"><strong>TL;DR:</strong> '+_html.escape(tldr)+'</p>',t,count=1,flags=re.I)
 if re.search(r'vs|versus|compare|difference',os.path.basename(f),re.I) and '<table' not in t.lower():
  items=[]
  for m in re.finditer(r'<li[^>]*>(.*?)</li>',t,re.S|re.I):
   x=_html.unescape(re.sub(r'\s+',' ',re.sub('<.*?>',' ',m.group(1)))).strip()
   if 5<len(x.split())<45:items.append(x)
   if len(items)>=5:break
  rows=''.join(f'<tr><td>Key point {i}</td><td>{_html.escape(x)}</td></tr>' for i,x in enumerate(items,1))
  if rows:t=t.replace('</main>',f'<section data-comparison-table="20261224"><h2>Comparison summary</h2><table><thead><tr><th>Aspect</th><th>What to check</th></tr></thead><tbody>{rows}</tbody></table></section></main>',1)
 open(f,'w').write(t)
for f in glob.glob('**/*.html',recursive=True):
 if f.startswith('lessons/'):continue
 t=open(f,errors='ignore').read();o=t
 t=t.replace('"sameAs": ["https://www.linkedin.com/company/payments-training-hub"]','"sameAs": ["https://www.linkedin.com/company/payments-training-hub", "https://www.youtube.com/@paymentstraininghub"]')
 def img(m):
  x=m.group(0)
  if 'loading=' not in x:x=x[:-1]+' loading="lazy">'
  if 'decoding=' not in x:x=x[:-1]+' decoding="async">'
  return x
 t=re.sub(r'<img\b[^>]*>',img,t,flags=re.I)
 if t!=o:open(f,'w').write(t)
print('llms/tldr/sameas/images done')
