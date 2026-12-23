#!/usr/bin/env python3
import json,re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
MARK='data-google-ai-seo="20261223"'
STYLE='style="max-width:1100px;margin:28px auto;padding:24px;border:1px solid #cbd5e1;border-radius:16px;background:#f8fafc;color:#12233d;font-family:Inter,system-ui,sans-serif;line-height:1.6"'
def load(f): return (ROOT/f).read_text()
def save(f,s): (ROOT/f).write_text(s)
def title(s,t): return re.sub(r'<title>.*?</title>',f'<title>{t}</title>',s,count=1,flags=re.S)
def meta(s,d):
 s=re.sub(r'<meta name="description" content="[^"]*">',f'<meta name="description" content="{d}">',s,count=1)
 s=re.sub(r'<meta property="og:title" content="[^"]*">',lambda m:m.group(0),s)
 return s
def insert_main(s,html):
 return s if '<section '+MARK in s else s.replace('</main>',html+'</main>',1)
def schema(s,obj):
 tag=f'<script type="application/ld+json" {MARK}>{json.dumps(obj,separators=(",",":"))}</script>'
 return s if MARK in s and 'application/ld+json' in s[s.find(MARK)-80:s.find(MARK)+80] else s.replace('</head>',tag+'</head>',1)

# Homepage: exact intent title, H1 retained, outcomes + pathways
s=load('index.html'); s=title(s,'Payments Training Courses | ISO 20022 &amp; SWIFT | Payments Training Hub')
s=meta(s,'Payments training courses for banking business analysts and product owners covering SWIFT, ISO 20022, clearing, settlement, investigations and payment operations. Start with free lessons.')
s=schema(s,{"@context":"https://schema.org","@type":"ItemList","name":"Payments training pathways","itemListElement":[{"@type":"ListItem","position":i+1,"name":n,"url":"https://www.paymentstraininghub.com"+u} for i,(n,u) in enumerate([("Payments Training","/payments-training"),("ISO 20022 Training","/iso-20022-training-course"),("SWIFT Payments Training","/swift-payments-training"),("Corporate Payments Training","/teams"),("Free Payments Lessons","/free-lessons")])]})
s=insert_main(s,f'''<section {MARK} {STYLE}><h2>Payments training outcomes</h2><p>Learn to trace a payment end to end, read SWIFT and ISO 20022 messages, explain clearing and settlement, investigate exceptions, and write clearer requirements for payment change.</p><p><a href="/payments-training">Explore payments training</a> · <a href="/pricing">See course pricing</a> · <a href="/teams">Corporate and team training</a> · <a href="/free-lessons">Start free lessons</a></p></section>''')
save('index.html',s)

# Hub: pricing, outcomes, corporate, course offers schema
s=load('payments-training.html'); s=title(s,'Payments Training Courses | SWIFT, ISO 20022 &amp; Settlement | Payments Training Hub')
s=meta(s,'Structured payments training courses covering SWIFT, ISO 20022, SEPA, clearing, settlement, investigations and reconciliation, with free lessons, cases, simulators and transparent pricing.')
s=schema(s,{"@context":"https://schema.org","@type":"Course","name":"Payments Training","description":"Structured payments training covering SWIFT, ISO 20022, clearing, settlement, investigations and reconciliation.","provider":{"@id":"https://www.paymentstraininghub.com/#organization"},"url":"https://www.paymentstraininghub.com/payments-training","hasCourseInstance":{"@type":"CourseInstance","courseMode":"online","courseWorkload":"PT40H"},"offers":[{"@type":"Offer","name":"Integrated Course","price":"2899","priceCurrency":"INR","url":"https://www.paymentstraininghub.com/pricing"},{"@type":"Offer","name":"All-in-One","price":"3699","priceCurrency":"INR","url":"https://www.paymentstraininghub.com/pricing"}]})
s=insert_main(s,f'''<section {MARK} {STYLE}><h2>What you will be able to do</h2><ul><li>Explain payment initiation, clearing, settlement and reconciliation.</li><li>Read and map SWIFT MT and ISO 20022 MX messages.</li><li>Investigate rejects, returns, recalls and payment exceptions.</li><li>Write testable requirements and acceptance criteria for payment journeys.</li></ul><h2>Payments training pricing</h2><p>Integrated Course: ₹2,899. All-in-One: ₹3,699. Career Vault is ₹1,999 on the pricing page. <a href="/pricing">Compare current pricing and access</a>.</p><h2>Corporate payments training</h2><p>Teams can follow shared learning paths for business analysts, product owners and operations specialists. <a href="/teams">Explore corporate and team training</a>.</p><p>Related pathways: <a href="/iso-20022-training-course">ISO 20022 training</a> · <a href="/swift-payments-training">SWIFT training</a> · <a href="/business-analyst-payments-training">Payments BA training</a> · <a href="/free-lessons">Free lessons</a></p></section>''')
save('payments-training.html',s)

# Corporate page: intent title/H1, outcomes, schema, links
s=load('teams.html'); s=title(s,'Corporate Payments Training for Teams | Payments Training Hub')
s=meta(s,'Corporate payments training for bank, fintech and consulting teams covering SWIFT, ISO 20022, clearing, settlement, investigations and payment operations.')
s=re.sub(r'<h1>For Teams</h1>','<h1>Corporate Payments Training for Teams</h1>',s,count=1)
s=schema(s,{"@context":"https://schema.org","@type":"Service","name":"Corporate Payments Training","serviceType":"Payments training for teams","provider":{"@id":"https://www.paymentstraininghub.com/#organization"},"areaServed":"Worldwide","url":"https://www.paymentstraininghub.com/teams","audience":{"@type":"BusinessAudience","audienceType":"Banks, fintech companies and consulting teams"}})
s=insert_main(s,f'''<section {MARK} {STYLE}><h2>Team outcomes</h2><p>Build a shared payments vocabulary, shorten onboarding into payment programmes, and help analysts and product owners discuss messages, rails, exceptions and settlement with confidence.</p><p><a href="/payments-training">View the payments training curriculum</a> · <a href="/course-map">Learning paths</a> · <a href="/pricing">Individual pricing</a> · <a href="/contact">Contact Payments Training Hub</a></p></section>''')
save('teams.html',s)
print('updated index, payments-training, teams')
