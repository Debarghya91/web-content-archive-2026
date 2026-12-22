#!/usr/bin/env python3
"""SEO trust/indexing fix, 23 Dec 2026. Idempotent.
- One Organization/WebSite/Person entity graph sitewide (stable @ids).
- Gated lessons: isAccessibleForFree=false + paywall hasPart for public summary.
- Named linked byline on lessons/guides; footer Founder/Editorial/Sources.
- Founder/About opening identity; MBA catalog canonical; thin practice enrichment.
"""
import glob, json, re, os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
BASE='https://www.paymentstraininghub.com'
ORG={'@type':'Organization','@id':BASE+'/#organization','name':'Payments Training Hub','url':BASE,
 'logo':{'@type':'ImageObject','url':BASE+'/assets/pth-logo.png'},
 'image':BASE+'/assets/pth-logo.png',
 'sameAs':['https://www.linkedin.com/company/payments-training-hub'],
 'founder':{'@id':BASE+'/founder#author'},
 'publishingPrinciples':BASE+'/editorial-standards','correctionsPolicy':BASE+'/corrections',
 'areaServed':['IN','GB','US','Worldwide'],
 'knowsAbout':['Payments','ISO 20022','SWIFT','SEPA','Clearing and settlement','Payment investigations','Business analysis']}
PERSON={'@type':'Person','@id':BASE+'/founder#author','url':BASE+'/founder','name':'Debarghya Mondal',
 'jobTitle':'Founder & Lead Payments Trainer; Senior Business Analyst, Payments Transformation',
 'image':BASE+'/assets/author-linkedin-dp.jpg',
 'description':'Debarghya Mondal, Founder and Lead Payments Trainer at Payments Training Hub. Senior Business Analyst in payments transformation with 12 years in IT, including nine years in payments, and a PGPM (MBA). Experience across end-to-end customer payment journeys, ISO 20022 transformation, MT to MX migration, customer implementation guides and standards documentation such as MyStandards, SWIFT cross-border payments, API integrations, clearing, settlement, investigations, exceptions and reconciliation.',
 'worksFor':{'@id':BASE+'/#organization'},
 'hasCredential':{'@type':'EducationalOccupationalCredential','credentialCategory':'degree','name':'PGPM (MBA)'},
 'knowsAbout':['Payments transformation','End-to-end customer payment journeys','ISO 20022 transformation','MT to MX migration','Customer implementation guides','MyStandards','SWIFT','Cross-border payments','API integrations','Clearing and settlement','Payment investigations','Exceptions','Reconciliation','Cards','Payment architecture']}
ORGREF={'@id':BASE+'/#organization'}; PERREF={'@id':BASE+'/founder#author'}

def is_org(n):
    return isinstance(n,dict) and n.get('@type')=='Organization' and ('Payments Training Hub' in str(n.get('name','')) or 'paymentstraininghub.com' in str(n.get('url','')) or n.get('@id','').endswith('#organization'))
def is_person(n):
    return isinstance(n,dict) and n.get('@type')=='Person' and ('Debarghya Mondal' in str(n.get('name','')) or str(n.get('@id','')).endswith('#author'))

def transform(node,path,top=False):
    if isinstance(node,list): return [transform(x,path) for x in node]
    if not isinstance(node,dict): return node
    if is_org(node):
        # keep full canonical only at graph top level; nested -> reference
        return dict(ORG) if top else dict(ORGREF)
    if is_person(node):
        return dict(PERSON) if top else dict(PERREF)
    out={}
    for k,v in node.items():
        if k=='@graph' and isinstance(v,list):
            g=[transform(x,path,top=True) for x in v]
            # dedupe org/person/website, ensure entities present if org/website present
            seen=set(); ded=[]
            for x in g:
                key=None
                if isinstance(x,dict):
                    if is_org(x): key='org'
                    elif is_person(x): key='person'
                    elif x.get('@type')=='WebSite': key='website'
                if key and key in seen: continue
                if key: seen.add(key)
                ded.append(x)
            if 'org' in seen or 'website' in seen:
                if 'org' not in seen: ded.insert(0,dict(ORG))
                if 'person' not in seen: ded.append(dict(PERSON))
            out[k]=ded
        else:
            out[k]=transform(v,path)
    t=out.get('@type')
    if t=='WebSite':
        out['@id']=BASE+'/#website'; out['publisher']=dict(ORGREF); out['author']=dict(PERREF)
        out.setdefault('inLanguage','en')
    if t in ('Article','BlogPosting','LearningResource','Course','WebPage','FAQPage','HowTo'):
        # author/editor only where editorial content; FAQ/WebPage publisher
        if t in ('Article','BlogPosting','LearningResource','Course'):
            out['author']=dict(PERREF); out['editor']=dict(PERREF)
        out['publisher']=dict(ORGREF)
    if t=='LearningResource' and path.startswith('lessons/'):
        out['isAccessibleForFree']=False
        out['hasPart']={'@type':'WebPageElement','isAccessibleForFree':True,'cssSelector':'.lesson-public-summary'}
        out['provider']=dict(ORGREF)
    if t=='Course':
        out['provider']=dict(ORGREF)
    return out

PRACTICE={
'practice/api-analysis.html':('How to read a payment API like a business analyst','A payment API response is evidence, not a promise that money has moved. Read the request first: the end-to-end identification, amount, currency, debtor and creditor details, requested execution date and the idempotency key that protects against duplicate submission. Then separate the transport result from the payment result. A 201 response can mean the instruction was accepted for processing while screening, balance checks, clearing and settlement are still pending. A 422 response usually means the instruction failed validation before acceptance, so the analyst must identify the exact field, rule and owner of the correction. Strong requirements name the status model, timeout behaviour, retry rules, duplicate detection, error taxonomy, audit trail and reconciliation feed. Practise by tracing one payment from API acceptance to final account posting, and state what evidence proves each transition. Related reading: <a href="/guides/api-requirements-payments-ba">API requirements for payments BAs</a> and <a href="/tools">payments tools</a>.'),
'practice/iso-xml-interpretation.html':('How to interpret an ISO 20022 payment message','Start with the business function of the message, then read the group header, payment information and transaction blocks in order. Identify who is instructing whom, which account is debited, which account is credited, the amount and currency, charges, remittance information and every reference that must survive the journey unchanged. Distinguish identifiers created by the customer from identifiers created by banks, because investigations fail when those references are confused. Check structured names and addresses, purpose codes, regulatory reporting and dates against the scheme or clearing rules that apply. A good analyst also asks what happens on rejection, return, recall and status enquiry, and which message carries that outcome. Practise by narrating the payment journey from the XML alone, then listing the validations a receiving bank would run. Related reading: <a href="/guides/iso-20022-explained">ISO 20022 explained</a> and <a href="/tools/iso20022-mt-visualizer">ISO 20022 to MT visualizer</a>.'),
'practice/lifecycle-troubleshooting.html':('Troubleshooting a payment across its lifecycle','Troubleshooting begins by locating the payment in its lifecycle: initiation, validation, screening, clearing, settlement, posting and notification. Each stage has different evidence and a different owner. A payment accepted by a channel may still fail sanctions screening; a cleared payment may still wait for settlement liquidity; a settled payment may still be unposted because account details need repair. Build a timeline from timestamps, statuses, references and account entries, then find the first point where expected and actual behaviour diverge. Avoid jumping to recall or refund before proving whether funds moved. Document cut-offs, value dates, exception queues, customer communication and the control that should have prevented recurrence. Practise by stating the next evidence you would request at every stage. Related reading: <a href="/guides/payment-exception-handling">payment exception handling</a> and <a href="/payment-cases">payment cases</a>.'),
'practice/mt-interpretation.html':('How to interpret a SWIFT MT payment message','Read an MT message by blocks and fields, not as free text. The header identifies sender, receiver and message type; the text block carries ordering customer, beneficiary, amount, value date, charges and remittance details in tagged fields. Field options matter because the same field can carry an account, a BIC or name and address in different formats. Check whether the message is a customer transfer, a bank-to-bank transfer or a cover payment, because the settlement path and the information available to each bank differ. Then trace references, correspondent charges and statement entries to prove where value moved. During MT to MX migration, analysts must also identify truncation, character-set and structured-data loss. Practise by explaining each field in business language. Related reading: <a href="/guides/mt-mx-field-mapping">MT to MX field mapping</a> and <a href="/explorer">ISO 20022 Explorer</a>.'),
'practice/mt-to-mx-mapping.html':('MT to MX mapping without losing payment meaning','MT to MX mapping is not a field-copying exercise. The analyst must preserve business meaning while moving from tagged MT fields to structured ISO 20022 elements. Names, addresses, remittance information, charges, agents and references need explicit rules for splitting, truncation, defaulting and validation. Identify data that exists in MX but has no MT home, and data that MT carries in free text but MX expects as structured elements. Test happy paths and exceptions: returns, recalls, status messages, statements and investigations must still reconcile after migration. Acceptance criteria should include round-trip evidence, character limits, code-set mapping, cut-off behaviour and customer reporting. Practise by mapping one payment and naming every information loss. Related reading: <a href="/guides/mt-mx-field-mapping">MT to MX field mapping</a> and <a href="/templates">BA templates</a>.'),
'practice/random-practice.html':('Random payments practice for interview readiness','Random practice tests whether you can connect payments concepts without a chapter heading to guide you. Answer each prompt by defining the concept, walking through the payment flow, naming the actors and messages, and finishing with exceptions, controls and evidence. Interviewers listen for structure: initiation, validation, clearing, settlement, posting, reconciliation and customer outcome. If a question mentions a scheme, state its geography, currency, operating hours, limits and finality. If it mentions a message, state who sends it, who receives it and what business event it represents. Keep answers concrete and avoid reciting definitions without an example. Practise aloud, time each answer, then compare it with the linked lesson. Related reading: <a href="/free-lessons">free lessons</a> and <a href="/learning-roadmap">learning roadmap</a>.'),
'practice/scenario-assessment.html':('Scenario assessment: decide like a payments analyst','Scenario questions reward judgement under incomplete information. First restate the payment, parties, amount, scheme and current status. Then separate facts from assumptions and identify the missing evidence. Consider customer impact, regulatory duties, fraud and sanctions controls, settlement finality, accounting entries and operational cut-offs before choosing an action. A strong answer names the immediate containment step, the investigation path, the decision owner, the customer message and the permanent control fix. It also states what must not be done, such as refunding before proving whether the original payment settled. Practise by writing the timeline and decision log for every scenario. Related reading: <a href="/payment-cases">payment cases</a> and <a href="/case-studies">case studies</a>.'),
'practice/timed-mock.html':('Timed mock practice for payments interviews','A timed mock builds concise, structured answers. Use the first moments to choose a framework: definition, flow, actors, messages, controls, exceptions and example. Speak in short paragraphs and signpost each part so the interviewer can follow. For design questions, clarify scope, volumes, currencies, cut-offs, availability, idempotency, reconciliation and reporting before proposing components. For investigation questions, build a timeline and ask for evidence stage by stage. Finish with risks, metrics and how success would be proved in production. Review every answer for unsupported claims and replace them with observable evidence. Practise regularly in short sessions rather than memorising scripts. Related reading: <a href="/tools/payments-ba-readiness-quiz">Payments BA readiness quiz</a> and <a href="/free-lessons">free lessons</a>.'),
}

changed=[]
for path in sorted(glob.glob('**/*.html',recursive=True)):
    s=open(path,encoding='utf-8',errors='ignore').read(); orig=s
    # JSON-LD transform
    def repl(m):
        attrs,body=m.group(1),m.group(2)
        try: data=json.loads(body)
        except Exception: return m.group(0)
        # author-schema script: replace with canonical org+person graph
        if 'data-pf-author-schema' in attrs:
            data={'@context':'https://schema.org','@graph':[dict(ORG),dict(PERSON)]}
        else:
            data=transform(data,path,top=True)
            # top-level single org/person already canonical; ensure graph entities when org present
            if isinstance(data,dict) and is_org(data):
                data={'@context':'https://schema.org','@graph':[dict(ORG),dict(PERSON)]}
        return '<script type="application/ld+json"'+attrs+'>'+json.dumps(data,ensure_ascii=False,separators=(', ',': '))+'</script>'
    s=re.sub(r'<script type="application/ld\+json"([^>]*)>(.*?)</script>',repl,s,flags=re.S)
    # public summary class on lessons
    if path.startswith('lessons/'):
        s=s.replace('class="pf-agenda"','class="pf-agenda lesson-public-summary"')
    # named byline
    s=s.replace('By Payments Training Hub','By <a href="/founder">Debarghya Mondal</a> &middot; <a href="/editorial-standards">Editorial standards</a>')
    # footer trust links in Company column
    if 'pf-footer' in s and '/editorial-standards' not in s.split('pf-footer',1)[1]:
        s=re.sub(r'(<h3>Company</h3><ul>)',r'\1<li><a href="/founder">Founder &amp; Author</a></li><li><a href="/editorial-standards">Editorial Standards</a></li><li><a href="/sources">Sources</a></li>',s,count=1)
    if path=='founder.html':
        s=s.replace('<h2>The author</h2><p>The author is a Senior Business Analyst',
                    '<h2>The author</h2><p><strong>Debarghya Mondal</strong> is the Founder and Lead Payments Trainer at Payments Training Hub and a Senior Business Analyst')
        s=s.replace('with 9 years in payments and 12 years in IT, working on the payments work of a large UK bank.',
                    'with 12 years in IT, including nine years in payments, and a PGPM (MBA), working on the payments work of a large UK bank.')
    if path=='about.html':
        s=s.replace('The author is a Senior Business Analyst in payments transformation with 9 years in payments and 12 years in IT,',
                    '<strong>Debarghya Mondal</strong>, Founder and Lead Payments Trainer, is a Senior Business Analyst in payments transformation with 12 years in IT, including nine years in payments, and a PGPM (MBA),')
    if path=='mba-test-series/catalog.html':
        s=s.replace('<link rel="canonical" href="https://www.paymentstraininghub.com/mba-test-series/">',
                    '<link rel="canonical" href="https://www.paymentstraininghub.com/mba-test-series/catalog">')
    if path in PRACTICE and 'data-seo-practice-guide' not in s:
        title,body=PRACTICE[path]
        block=f'<section class="card" data-seo-practice-guide><h2>{title}</h2><p>{body}</p><p>Written by <a href="/founder">Debarghya Mondal</a> under the <a href="/editorial-standards">editorial standards</a> of Payments Training Hub.</p></section>'
        s=s.replace('</main>',block+'</main>',1)
    if s!=orig:
        open(path,'w',encoding='utf-8').write(s); changed.append(path)
print('changed',len(changed))
for p in changed[:20]: print(p)
