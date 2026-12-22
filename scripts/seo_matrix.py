#!/usr/bin/env python3
"""Prioritized SEO matrix: tools, diagrams, research, templates, roadmap,
case studies, answer-first blocks, measurement. Idempotent."""
import re, os, html, json, glob

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
BASE = "https://www.paymentstraininghub.com"
DATE = "23 December 2026"
changed = []

def write(path, content):
    old = open(path).read() if os.path.exists(path) else None
    if old != content:
        os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
        open(path, "w").write(content)
        changed.append(path)

TPL = open("guides/payments-ba-tools-and-templates.html").read()
author = re.search(r"<!-- pf-author-profile -->.*?</section>(?=\s*</main>)", TPL, re.S).group(0)
head_tpl = TPL[:TPL.find("<main>")]
tail_tpl = TPL[TPL.find("</main>"):]

def page(path, slug, title, desc, h1, body, schema_extra="", depth=1, crumb="Guides"):
    head = head_tpl
    head = re.sub(r"<title>.*?</title>", f"<title>{title} | Payments Training Hub</title>", head, flags=re.S)
    head = re.sub(r'(<meta name="description" content=")[^"]*(")', rf"\g<1>{desc}\g<2>", head)
    head = re.sub(r'(<link rel="canonical" href=")[^"]*(")', rf"\g<1>{BASE}/{slug}\g<2>", head)
    head = re.sub(r'(<meta property="og:url" content=")[^"]*(")', rf"\g<1>{BASE}/{slug}\g<2>", head)
    head = re.sub(r'(<meta property="og:title" content=")[^"]*(")', rf"\g<1>{title} | Payments Training Hub\g<2>", head)
    head = re.sub(r'(<meta property="og:description" content=")[^"]*(")', rf"\g<1>{desc}\g<2>", head)
    head = re.sub(r'(<meta name="twitter:title" content=")[^"]*(")', rf"\g<1>{title} | Payments Training Hub\g<2>", head)
    head = re.sub(r'(<meta name="twitter:description" content=")[^"]*(")', rf"\g<1>{desc}\g<2>", head)
    bc = {"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[
        {"@type":"ListItem","position":1,"name":"Home","item":BASE+"/"},
        {"@type":"ListItem","position":2,"name":crumb,"item":BASE+"/"+slug.split("/")[0]},
        {"@type":"ListItem","position":3,"name":title,"item":BASE+"/"+slug}]}
    head = re.sub(r'<script type="application/ld\+json">\{"@context": "https://schema.org", "@type": "BreadcrumbList".*?</script>',
                  '<script type="application/ld+json">'+json.dumps(bc)+"</script>", head, flags=re.S)
    art = {"@context":"https://schema.org","@type":"Article","headline":title,
           "description":desc,"datePublished":"2026-12-23","dateModified":"2026-12-23",
           "author":{"@type":"Person","name":"Debarghya Mondal","jobTitle":"Founder & Lead Payments Trainer"},
           "publisher":{"@type":"Organization","name":"Payments Training Hub","url":BASE},
           "mainEntityOfPage":BASE+"/"+slug}
    head = head.replace("</head>", '<script type="application/ld+json">'+json.dumps(art)+"</script>"+schema_extra+"</head>")
    prefix = "../" if depth else "/"
    main = (f'<main>\n<section class="section guide-page">\n'
            f'<nav class="crumbs"><a href="{prefix}">Home</a> / {crumb}</nav>\n'
            f'<h1>{h1}</h1>\n<p class="guide-meta">By Debarghya Mondal &middot; Last reviewed {DATE}</p>\n'
            + body + "\n" + author + "\n</section>\n")
    doc = head + main + tail_tpl
    if depth == 0:
        doc = doc.replace('href="../', 'href="/').replace('src="../', 'src="/')
        doc = doc.replace('href="/"', 'href="/"')
    write(path, doc)

DA = ('<!-- pf-direct-answer --><section class="lesson-box" aria-label="Direct answer" '
      'style="background:#0f1e3d;color:#f8faff;border-left:4px solid #c9a227;padding:1rem 1.25rem;margin:1rem 0">'
      '<h2 style="margin-top:0;color:#ffffff">{q}</h2><p style="color:#f8faff">{a}</p></section>')

# ---------- SVG diagrams ----------
def svg_flow(fname, title, steps, note):
    w = 160*len(steps)+20; boxes = ""
    for i, (t, s) in enumerate(steps):
        x = 10+i*160
        boxes += (f'<rect x="{x}" y="60" width="140" height="90" rx="12" fill="#0f1e3d" stroke="#c9a227" stroke-width="2"/>'
                  f'<text x="{x+70}" y="95" text-anchor="middle" fill="#ffffff" font-family="Inter,Arial" font-size="15" font-weight="700">{t}</text>'
                  f'<text x="{x+70}" y="120" text-anchor="middle" fill="#f8faff" font-family="Inter,Arial" font-size="11">{s}</text>')
        if i < len(steps)-1:
            boxes += f'<path d="M{x+142} 105 H{x+158}" stroke="#c9a227" stroke-width="3" marker-end="url(#a)"/>'
    doc = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="210" viewBox="0 0 {w} 210" role="img" aria-label="{title}">'
           f'<title>{title}</title><desc>{note}</desc>'
           '<defs><marker id="a" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto"><path d="M0 0 L7 3 L0 6 Z" fill="#c9a227"/></marker></defs>'
           f'<rect width="{w}" height="210" fill="#ffffff"/>'
           f'<text x="{w//2}" y="35" text-anchor="middle" fill="#0f1e3d" font-family="Inter,Arial" font-size="19" font-weight="800">{title}</text>'
           + boxes +
           f'<text x="{w//2}" y="185" text-anchor="middle" fill="#334155" font-family="Inter,Arial" font-size="12">{note}</text></svg>')
    write(f"assets/diagrams/{fname}", doc)

svg_flow("end-to-end-payment-journey.svg", "End-to-End Payment Journey",
         [("Initiation","pain.001 / API"),("Validation","VoP + sanctions"),("Clearing","scheme exchange"),("Settlement","central bank money"),("Posting","ledger + camt.053")],
         "Gateway, idempotency, funds hold, verification of payee, screening, ISO 20022 clearing, settlement, reconciliation.")
svg_flow("clearing-vs-settlement.svg", "Clearing vs Settlement",
         [("Instruction","payer bank"),("Clearing","who owes what"),("Netting","obligations"),("Settlement","money moves"),("Finality","irrevocable")],
         "Clearing decides the amounts. Settlement pays them.")
svg_flow("sepa-instant-flow.svg", "SEPA Instant Credit Transfer Flow",
         [("Payer PSP","initiation"),("CSM","RT1 / TIPS"),("Payee PSP","validation"),("Confirmation","seconds"),("Settlement","TARGET")],
         "SEPA Instant: availability confirmed in seconds, settlement through TARGET services.")
svg_flow("mt-to-mx-migration.svg", "MT to MX Migration",
         [("MT103","legacy FIN"),("Mapping","field by field"),("pacs.008","ISO 20022"),("Truncation risk","structured data"),("CBPR+","cross-border")],
         "MT to MX is not a rename: structured names, addresses and remittance data change the data model.")

# ---------- new templates ----------
write("assets/templates/open-banking-user-stories-gherkin.md",
"""# Open Banking Payment Initiation: User Stories with Gherkin Acceptance Criteria
Payments Training Hub template. Adapt before use; check current scheme and API standards.

## Story 1: Initiate a payment
As a customer, I want to authorise a payment from my bank account so that the merchant is paid without card details.
```gherkin
Scenario: Successful authorisation
  Given the customer has consented to the payment amount and payee
  When the customer completes strong customer authentication
  Then the payment status becomes AcceptedSettlementInProcess
  And the merchant receives a status callback with the payment id
Scenario: Duplicate submission
  Given a payment was created with idempotency key K
  When the same request is retried with key K
  Then the original payment is returned and no second debit occurs
```
## Story 2: Status and refund
Cover status polling vs webhooks, refund linkage to the original payment, and error codes for rejected consent.
""")
write("assets/templates/canonical-data-model-mapping.csv",
"canonical_field,iso20022_element,mt_field,api_field,mandatory,notes\n"
"debtor_name,Dbtr/Nm,:50K: line 1,debtor.name,Yes,Structured name; watch truncation in MT\n"
"debtor_account,DbtrAcct/Id/IBAN,:50K: account,debtor.account.iban,Yes,IBAN validation at initiation\n"
"creditor_name,Cdtr/Nm,:59:/:59A:,creditor.name,Yes,Verification of payee compares this name\n"
"creditor_account,CdtrAcct/Id/IBAN,:59: account,creditor.account.iban,Yes,\n"
"amount,IntrBkSttlmAmt,:32A: amount,amount.value,Yes,Currency and amount travel together\n"
"remittance_info,RmtInf/Ustrd,:70:,remittance.unstructured,No,140 chars in MT; structured in MX\n"
"uetr,UETR,none (gpi tracker),uetr,Yes,End-to-end tracking reference\n")
write("assets/templates/payments-uat-scenarios.csv",
"scenario_id,area,scenario,expected_result\n"
"UAT-01,Initiation,Valid domestic credit transfer,Accepted and settled same day\n"
"UAT-02,Validation,Invalid IBAN checksum,Rejected before clearing with clear reason\n"
"UAT-03,Screening,Sanctions name match,Held for review; no debit finality\n"
"UAT-04,Duplicates,Same idempotency key submitted twice,Single debit; second returns original\n"
"UAT-05,Returns,Creditor account closed,Return received and payer re-credited\n"
"UAT-06,Reconciliation,Statement camt.053 vs ledger,All entries matched; breaks listed\n")

# ---------- interactive tools ----------
viz_body = DA.format(q="How do pacs.008 fields map to MT103?",
  a="A pacs.008 carries the same business facts as an MT103, debtor, creditor, amount, charges and remittance information, but in structured ISO 20022 elements instead of fixed MT field tags. Paste a sample below to see the field-by-field mapping highlighted. Processing happens in your browser; nothing is uploaded.") + """
<section class="lesson-box"><h2>ISO 20022 to MT visualizer</h2>
<p>Paste a pacs.008 or pain.001 XML snippet, or an MT103 block. The tool extracts the key fields and shows the equivalent on the other standard.</p>
<textarea id="vizIn" rows="10" style="width:100%" aria-label="Paste pacs.008 XML or MT103 text">&lt;FIToFICstmrCdtTrf&gt;&lt;CdtTrfTxInf&gt;&lt;IntrBkSttlmAmt Ccy="EUR"&gt;1250.00&lt;/IntrBkSttlmAmt&gt;&lt;Dbtr&gt;&lt;Nm&gt;Acme Ltd&lt;/Nm&gt;&lt;/Dbtr&gt;&lt;Cdtr&gt;&lt;Nm&gt;Beta GmbH&lt;/Nm&gt;&lt;/Cdtr&gt;&lt;RmtInf&gt;&lt;Ustrd&gt;Invoice 1042&lt;/Ustrd&gt;&lt;/RmtInf&gt;&lt;/CdtTrfTxInf&gt;&lt;/FIToFICstmrCdtTrf&gt;</textarea>
<p><button id="vizRun" type="button">Map fields</button></p>
<div id="vizOut" aria-live="polite"></div>
<script>
var MAP=[["Debtor name","Dbtr/Nm",":50K:"],["Creditor name","Cdtr/Nm",":59:"],["Amount","IntrBkSttlmAmt",":32A:"],["Remittance information","RmtInf/Ustrd",":70:"],["Charges","ChrgBr",":71A:"],["UETR","UETR","gpi tracker (no MT field)"]];
document.getElementById('vizRun').addEventListener('click',function(){
 var t=document.getElementById('vizIn').value, rows='';
 MAP.forEach(function(m){
   var found='Not found in sample';
   var rx=new RegExp('<'+m[1].split('/').pop()+'>[^<]*</'+m[1].split('/').pop()+'>');
   var hit=t.match(rx); if(hit)found=hit[0];
   else if(t.indexOf(m[2])>-1){var i=t.indexOf(m[2]);found=t.substr(i,40).split('\\n')[0];}
   rows+='<tr><td>'+m[0]+'</td><td>'+m[1]+'</td><td>'+m[2]+'</td><td><code>'+found.replace(/</g,'&lt;')+'</code></td></tr>';});
 document.getElementById('vizOut').innerHTML='<table><thead><tr><th>Business fact</th><th>ISO 20022</th><th>MT equivalent</th><th>Found in your sample</th></tr></thead><tbody>'+rows+'</tbody></table>';
 if(window.gtag)gtag('event','tool_use',{tool_name:'iso20022_mt_visualizer'});});
</script></section>
<section class="lesson-box"><h2>Why truncation matters</h2><p>MT fields cap names and addresses at fixed line lengths. Structured ISO 20022 data squeezed back into MT loses characters, which breaks screening, verification of payee and reconciliation. Read the <a href="/guides/mt-mx-field-mapping">MT to MX field mapping guide</a> and the <a href="/guides/mt-to-mx-migration">migration guide</a>, then try the <a href="/tools/xml-sandbox">XML sandbox</a>.</p>
<figure><img src="/assets/diagrams/mt-to-mx-migration.svg" alt="MT to MX migration diagram: MT103, field mapping, pacs.008, truncation risk, CBPR+" loading="lazy"><figcaption>MT to MX migration at a glance. <a href="/assets/diagrams/mt-to-mx-migration.svg" download data-pf-event="diagram_download">Download SVG</a></figcaption></figure></section>
"""
page("tools/iso20022-mt-visualizer.html", "tools/iso20022-mt-visualizer",
     "ISO 20022 to MT Visualizer: pacs.008 and MT103 Field Mapping",
     "Paste a pacs.008 or pain.001 sample and see debtor, creditor, amount and remittance fields mapped to MT103 equivalents, free in your browser.",
     "ISO 20022 to MT Visualizer", viz_body, crumb="Tools")

rail_body = DA.format(q="Which payment rail is fastest: SEPA Instant, Faster Payments, CHAPS, FedNow or SWIFT?",
  a="For domestic instant payments, SEPA Instant, UK Faster Payments and FedNow confirm in seconds, around the clock. CHAPS is same-day high-value RTGS in UK business hours. SWIFT CBPR+ is the cross-border messaging layer, where speed depends on correspondent chains and cut-offs, not the message itself.") + """
<section class="lesson-box"><h2>Compare payment rails</h2>
<p>Select a corridor to highlight the relevant rails. Speeds and cut-offs are indicative teaching values; always confirm current scheme rules and your bank cut-offs before relying on them.</p>
<label>Corridor <select id="railSel"><option value="all">All rails</option><option value="eu">Euro area</option><option value="uk">United Kingdom</option><option value="us">United States</option><option value="xb">Cross-border</option></select></label>
<table id="railTbl"><thead><tr><th>Rail</th><th>Region</th><th>Typical speed</th><th>Availability</th><th>Message format</th><th>Best for</th></tr></thead><tbody>
<tr data-r="eu"><td>SEPA Instant (SCT Inst)</td><td>Euro area</td><td>Seconds</td><td>24x7</td><td>pacs.008</td><td>Retail euro payments</td></tr>
<tr data-r="uk"><td>Faster Payments</td><td>UK</td><td>Seconds</td><td>24x7</td><td>ISO 8583 / ISO 20022 migration</td><td>Retail sterling payments</td></tr>
<tr data-r="uk"><td>CHAPS</td><td>UK</td><td>Same day, minutes</td><td>Business hours</td><td>ISO 20022</td><td>High-value sterling</td></tr>
<tr data-r="us"><td>FedNow</td><td>US</td><td>Seconds</td><td>24x7</td><td>pacs.008</td><td>Instant dollar payments</td></tr>
<tr data-r="us"><td>Fedwire</td><td>US</td><td>Minutes</td><td>Business hours</td><td>ISO 20022</td><td>High-value dollars</td></tr>
<tr data-r="xb"><td>SWIFT CBPR+</td><td>Global</td><td>Minutes to days by chain</td><td>Cut-off dependent</td><td>pacs.008 / pacs.009</td><td>Cross-border correspondent</td></tr>
</tbody></table>
<script>document.getElementById('railSel').addEventListener('change',function(){var v=this.value;
document.querySelectorAll('#railTbl tbody tr').forEach(function(r){r.style.display=(v==='all'||r.dataset.r===v)?'':'none';});
if(window.gtag)gtag('event','tool_use',{tool_name:'rail_comparator',corridor:v});});</script></section>
<section class="lesson-box"><h2>Read next</h2><p><a href="/guides/sepa-instant-explained">SEPA Instant explained</a>, <a href="/guides/faster-payments-explained">Faster Payments</a>, <a href="/guides/chaps-explained">CHAPS</a>, <a href="/guides/fednow-explained">FedNow</a> and <a href="/guides/clearing-vs-settlement">clearing vs settlement</a>.</p>
<figure><img src="/assets/diagrams/sepa-instant-flow.svg" alt="SEPA Instant flow diagram from payer PSP through clearing mechanism to payee PSP and TARGET settlement" loading="lazy"><figcaption>SEPA Instant flow. <a href="/assets/diagrams/sepa-instant-flow.svg" download data-pf-event="diagram_download">Download SVG</a></figcaption></figure></section>
"""
page("tools/payment-rail-comparator.html", "tools/payment-rail-comparator",
     "Payment Rail Comparator: SEPA Instant vs Faster Payments vs CHAPS vs FedNow vs SWIFT",
     "Compare SEPA Instant, Faster Payments, CHAPS, FedNow, Fedwire and SWIFT CBPR+ by speed, availability, message format and best use.",
     "Payment Rail Comparator", rail_body, crumb="Tools")

quiz_body = DA.format(q="Am I ready for a Payments Business Analyst role?",
  a="Answer five diagnostic questions on payment lifecycles, ISO 20022, clearing and settlement, exceptions and BA artifacts. The quiz routes you to a study path: Core Banking BA, Cross-Border Specialist, or ISO 20022 Product Owner, based on where your answers are strongest.") + """
<section class="lesson-box"><h2>Payments BA readiness quiz</h2><form id="quizForm">
<p>1. Clearing and settlement differ because:<br>
<label><input type="radio" name="q1" value="core"> Clearing works out who owes what; settlement moves the money</label><br>
<label><input type="radio" name="q1" value="x"> They are two names for the same step</label></p>
<p>2. A pacs.008 is:<br>
<label><input type="radio" name="q2" value="iso"> The ISO 20022 FI-to-FI customer credit transfer</label><br>
<label><input type="radio" name="q2" value="x"> A card authorisation message</label></p>
<p>3. A payment is returned after settlement. You first check:<br>
<label><input type="radio" name="q3" value="core"> Return reason code, original references and re-credit posting</label><br>
<label><input type="radio" name="q3" value="x"> The marketing campaign source</label></p>
<p>4. MT103 to pacs.008 migration risk you would raise:<br>
<label><input type="radio" name="q4" value="iso"> Structured data truncation and screening breaks</label><br>
<label><input type="radio" name="q4" value="x"> The colour of the operations dashboard</label></p>
<p>5. Correspondent banking charges OUR, SHA and BEN describe:<br>
<label><input type="radio" name="q5" value="xb"> Who bears the transfer charges</label><br>
<label><input type="radio" name="q5" value="x"> Three card scheme tiers</label></p>
<p><button type="submit">Get my study path</button></p></form>
<div id="quizOut" aria-live="polite"></div>
<script>document.getElementById('quizForm').addEventListener('submit',function(e){e.preventDefault();
var score={core:0,iso:0,xb:0},answered=0;
['q1','q2','q3','q4','q5'].forEach(function(q){var el=document.querySelector('input[name='+q+']:checked');
if(el){answered++;if(score[el.value]!==undefined)score[el.value]++;}});
var path=score.iso>=2?'ISO 20022 Product Owner path':(score.xb>=1&&score.core>=1?'Cross-Border Specialist path':'Core Banking BA path');
var correct=score.core+score.iso+score.xb;
document.getElementById('quizOut').innerHTML='<h3>Your path: '+path+'</h3><p>You answered '+correct+' of 5 correctly ('+answered+' answered). Start with the <a href="/learning-roadmap">payments learning roadmap</a>, then the <a href="/free-lessons">free lessons</a>. Shareable summary: I scored '+correct+'/5 on the Payments BA readiness quiz and my path is '+path+'.</p>';
if(window.gtag)gtag('event','quiz_complete',{score:correct,path:path});});</script></section>
"""
page("tools/payments-ba-readiness-quiz.html", "tools/payments-ba-readiness-quiz",
     "Payments BA Readiness Quiz: Find Your Study Path",
     "Five-question diagnostic on clearing, ISO 20022, returns and correspondent banking that routes you to a Payments BA study path.",
     "Payments BA Readiness Quiz", quiz_body, crumb="Tools")

tools_body = DA.format(q="What free payments tools does Payments Training Hub offer?",
  a="Free browser tools for payments practitioners: an ISO 20022 to MT field visualizer, a payment rail comparator, a Payments BA readiness quiz, an XML sandbox, investigation and reconciliation labs, and routing decision practice. No sign-up is needed to try them.") + """
<section class="lesson-box"><h2>Interactive tools</h2><ul>
<li><a href="/tools/iso20022-mt-visualizer" data-pf-event="tool_click">ISO 20022 to MT Visualizer</a>: paste pacs.008 or MT103, see field mapping.</li>
<li><a href="/tools/payment-rail-comparator" data-pf-event="tool_click">Payment Rail Comparator</a>: SEPA Instant, Faster Payments, CHAPS, FedNow, SWIFT.</li>
<li><a href="/tools/payments-ba-readiness-quiz" data-pf-event="tool_click">Payments BA Readiness Quiz</a>: five questions, personal study path.</li>
<li><a href="/tools/xml-sandbox" data-pf-event="tool_click">XML and MT Sandbox</a></li>
<li><a href="/tools/investigation-lab" data-pf-event="tool_click">Investigation Lab</a></li>
<li><a href="/tools/reconciliation-lab" data-pf-event="tool_click">Reconciliation Lab</a></li>
<li><a href="/tools/routing-decisions" data-pf-event="tool_click">Routing Decisions</a></li></ul></section>
<section class="lesson-box"><h2>Downloadable diagrams</h2>
<figure><img src="/assets/diagrams/end-to-end-payment-journey.svg" alt="End-to-end payment journey diagram: initiation, validation, clearing, settlement, posting" loading="lazy"><figcaption>End-to-end payment journey. <a href="/assets/diagrams/end-to-end-payment-journey.svg" download data-pf-event="diagram_download">Download SVG</a></figcaption></figure>
<figure><img src="/assets/diagrams/clearing-vs-settlement.svg" alt="Clearing vs settlement diagram: instruction, clearing, netting, settlement, finality" loading="lazy"><figcaption>Clearing vs settlement. <a href="/assets/diagrams/clearing-vs-settlement.svg" download data-pf-event="diagram_download">Download SVG</a></figcaption></figure>
<p>Templates live on the <a href="/templates">templates page</a>; the study sequence is on the <a href="/learning-roadmap">learning roadmap</a>.</p></section>
"""
page("tools.html", "tools", "Free Payments Tools: ISO 20022 Visualizer, Rail Comparator, BA Quiz",
     "Free interactive payments tools: ISO 20022 to MT visualizer, payment rail comparator, Payments BA readiness quiz, XML sandbox and labs.",
     "Free Payments Tools", tools_body, depth=0, crumb="Tools")

templates_body = DA.format(q="Where can I download free Payments BA templates?",
  a="Download free, ungated Payments BA artifacts: a BRD template, user stories with Gherkin acceptance criteria, a payment investigation checklist, ISO 20022 field-mapping and canonical data model sheets, and UAT test scenarios. Adapt them to your bank standards before use.") + """
<section class="lesson-box"><h2>Download templates</h2><ul>
<li><a href="/assets/templates/payments-brd-template.md" download>Payments BRD template</a></li>
<li><a href="/assets/templates/payments-user-story-template.md" download>User story template</a></li>
<li><a href="/assets/templates/open-banking-user-stories-gherkin.md" download>Open Banking user stories with Gherkin criteria</a></li>
<li><a href="/assets/templates/payment-investigation-checklist.md" download>Payment investigation checklist</a></li>
<li><a href="/assets/templates/iso20022-field-mapping-template.csv" download>ISO 20022 field-mapping sheet (CSV)</a></li>
<li><a href="/assets/templates/canonical-data-model-mapping.csv" download>Canonical data model mapping (CSV)</a></li>
<li><a href="/assets/templates/uat-test-case-template.csv" download>UAT test-case template (CSV)</a></li>
<li><a href="/assets/templates/payments-uat-scenarios.csv" download>Payments UAT scenarios (CSV)</a></li>
<li><a href="/assets/payments-glossary-cheat-sheet.pdf" download>Payments glossary cheat sheet (PDF)</a></li></ul>
<p>Pair these with the <a href="/guides/payments-ba-user-stories">user stories guide</a>, <a href="/guides/brd-for-payments">BRD guide</a> and <a href="/tools">interactive tools</a>.</p></section>
"""
page("templates.html", "templates", "Free Payments BA Templates: BRD, User Stories, UAT, ISO 20022 Mapping",
     "Free downloadable Payments BA templates: BRD, Gherkin user stories, investigation checklist, ISO 20022 mapping sheets and UAT scenarios.",
     "Free Payments BA Templates", templates_body, depth=0, crumb="Templates")

roadmap_body = DA.format(q="How do I learn the payments domain in 2026?",
  a="Learn payments in sequence: money and account basics, the payment lifecycle, domestic rails, cards, cross-border and correspondent banking, ISO 20022 and MT to MX migration, then exceptions, investigations and reconciliation. Practise with cases and artifacts at each stage instead of reading theory alone.") + """
<section class="lesson-box"><h2>The 2026 payments learning roadmap</h2><ol>
<li><strong>Foundations:</strong> accounts, ledgers, initiation, clearing vs settlement. <a href="/guides/clearing-vs-settlement">Clearing vs settlement</a>.</li>
<li><strong>Domestic rails:</strong> SEPA, Faster Payments, CHAPS, FedNow, UPI. <a href="/tools/payment-rail-comparator">Compare rails</a>.</li>
<li><strong>Cards:</strong> authorisation, capture, clearing, chargebacks. <a href="/guides/four-party-card-scheme-flow">Four-party flow</a>.</li>
<li><strong>Cross-border:</strong> correspondent banking, OUR/SHA/BEN, cover payments. <a href="/guides/correspondent-banking-explained">Correspondent banking</a>.</li>
<li><strong>ISO 20022:</strong> pacs, pain, camt, MT to MX migration. <a href="/tools/iso20022-mt-visualizer">Visualizer</a>.</li>
<li><strong>Operations:</strong> exceptions, investigations, reconciliation. <a href="/guides/payment-exception-handling">Exception handling</a>.</li>
<li><strong>BA craft:</strong> BRDs, user stories, UAT. <a href="/templates">Templates</a>.</li></ol>
<p>Not sure where you stand? Take the <a href="/tools/payments-ba-readiness-quiz">readiness quiz</a>.</p></section>
<section class="lesson-box"><h2>Ways to learn, compared honestly</h2>
<table><thead><tr><th>Route</th><th>Strength</th><th>Weakness</th><th>Best for</th></tr></thead><tbody>
<tr><td>Self-study from scheme docs</td><td>Authoritative, free</td><td>No sequence or practice</td><td>Experienced practitioners</td></tr>
<tr><td>Bank-sponsored internal training</td><td>Real systems context</td><td>Narrow, employer-bound</td><td>Current bank staff</td></tr>
<tr><td>Structured curriculum (this site)</td><td>Sequenced lessons, cases, artifacts</td><td>Not a substitute for live project experience</td><td>Aspiring and new Payments BAs</td></tr>
</tbody></table>
<p>Start free with the <a href="/free-lessons">free lessons</a>, then compare <a href="/pricing">pricing</a> when ready.</p></section>
"""
page("learning-roadmap.html", "learning-roadmap", "How to Learn the Payments Domain: Complete 2026 Roadmap",
     "A sequenced 2026 roadmap to learn payments: lifecycle, rails, cards, cross-border, ISO 20022, exceptions and BA artifacts, with free tools.",
     "How to Learn the Payments Domain: 2026 Roadmap", roadmap_body, depth=0, crumb="Roadmap")
page("start-here.html", "start-here", "Start Here: Learn Payments and Become a Payments BA",
     "New to payments? Start with the readiness quiz, free lessons, learning roadmap, tools and templates in the right order.",
     "Start Here", roadmap_body.replace("The 2026 payments learning roadmap", "Your first steps"),
     depth=0, crumb="Start Here")

research_body = DA.format(q="Which skills do Payments BA roles demand most?",
  a="Across payments BA and product roles, the recurring skill themes are ISO 20022 and MT to MX migration, payment APIs and open banking, real-time rails, exceptions and investigations, and the BA artifacts that connect them: BRDs, user stories and UAT. This page maps those themes to a study sequence.") + """
<section class="lesson-box"><h2>State of Payments BA skills, 2026: method</h2>
<p>This is a practitioner skill map, not a survey. It is built from the skill themes that recur in payments BA and product job descriptions and project work, cross-checked against this site's curriculum coverage. We do not publish invented percentages; where we later run a counted job-description study, the sample, date and method will be stated here.</p>
<table><thead><tr><th>Skill theme</th><th>Why employers ask</th><th>Learn it</th></tr></thead><tbody>
<tr><td>ISO 20022 / MT to MX</td><td>CBPR+ and domestic migrations still running</td><td><a href="/guides/mt-to-mx-migration">Migration guide</a></td></tr>
<tr><td>Payment APIs / open banking</td><td>Initiation moves to APIs and embedded finance</td><td><a href="/guides/payment-apis-explained">APIs explained</a></td></tr>
<tr><td>Real-time rails</td><td>SEPA Instant, FedNow, Faster Payments growth</td><td><a href="/tools/payment-rail-comparator">Rail comparator</a></td></tr>
<tr><td>Exceptions and investigations</td><td>Operations cost sits in the unhappy path</td><td><a href="/guides/payment-exception-handling">Exception handling</a></td></tr>
<tr><td>BA artifacts</td><td>BRDs, stories and UAT are the deliverable</td><td><a href="/templates">Templates</a></td></tr>
</tbody></table>
<p>Cite this page as: Payments Training Hub, State of Payments BA Skills 2026, reviewed 23 December 2026. Corrections via the <a href="/contact">contact page</a> with a source.</p></section>
"""
page("research.html", "research", "State of Payments BA Skills 2026: Research and Skill Map",
     "Payments BA skill themes for 2026: ISO 20022, APIs, real-time rails, exceptions and BA artifacts, with transparent method and study links.",
     "State of Payments BA Skills 2026", research_body, depth=0, crumb="Research")

cases = [
 ("case-studies/iso20022-truncation-nostro-break.html","case-studies/iso20022-truncation-nostro-break",
  "Case Study: ISO 20022 Truncation and the Nostro Reconciliation Break",
  "How structured ISO 20022 data truncated into MT fields breaks screening and nostro reconciliation, and the controls that prevent it.",
  "Why does ISO 20022 truncation break reconciliation?",
  "When structured ISO 20022 names, addresses and remittance data are squeezed into fixed-length MT fields, characters are lost. Downstream screening, verification of payee and nostro reconciliation then match on different data, so breaks appear even though the money moved correctly.",
  "A composite, illustrative scenario based on common migration failure patterns, not a named bank incident. A pacs.008 carried a long structured creditor name and remittance reference. A downstream MT leg truncated both. The statement entry no longer matched the expected reference, auto-reconciliation failed, and operations investigated a payment that had actually settled. Controls: field-length impact analysis before migration, truncation monitoring with alerts, structured-data retention end to end, and reconciliation keys based on UETR and end-to-end identification rather than free text."),
 ("case-studies/sepa-r-transactions.html","case-studies/sepa-r-transactions",
  "Case Study: Handling R-Transactions in SEPA Direct Debit",
  "Rejects, returns, refunds and reversals in SEPA Direct Debit: timelines, reason codes and the BA requirements that keep R-transactions controlled.",
  "What is an R-transaction in SEPA Direct Debit?",
  "R-transactions are the exception family of SEPA Direct Debit: rejects before settlement, returns after settlement, refunds claimed by the debtor, and reversals by the creditor. Each has its own timeline and reason codes, and confusing them creates wrong customer outcomes.",
  "A composite, illustrative scenario. A creditor's collections spiked with returns for closed accounts while refunds were processed as returns, missing debtor refund rights. The fix was an R-transaction operating model: reason-code mapping, timeline rules per R type, mandate evidence retrieval, and customer messaging separated by exception type. Requirements covered in the <a href=\"/guides/sepa-explained\">SEPA guide</a> and <a href=\"/guides/payment-exception-handling\">exception handling guide</a>."),
 ("case-studies/duplicate-payment-idempotency.html","case-studies/duplicate-payment-idempotency",
  "Case Study: Duplicate Payments and Idempotency Keys",
  "How retries without idempotency create duplicate payments, and the API and ledger controls that make payment initiation safe to retry.",
  "How do idempotency keys prevent duplicate payments?",
  "An idempotency key lets a client safely retry a payment request: the server stores the key with the original result and returns that result on retry instead of debiting twice. Without it, a timeout followed by a retry is a classic duplicate-payment path.",
  "A composite, illustrative scenario. A merchant retried initiation after a network timeout; both requests settled and customers were debited twice. Controls: mandatory idempotency keys with stored responses, duplicate detection on amount, account and reference, status inquiry before retry, and refund playbooks linked to the original payment. See the <a href=\"/guides/idempotency-payment-apis\">idempotency guide</a> and <a href=\"/guides/duplicate-payments-explained\">duplicate payments guide</a>."),
]
for path, slug, title, desc, q, a, body_text in cases:
    body = DA.format(q=q, a=a) + f'<section class="lesson-box"><h2>What happened and what to require</h2><p>{body_text}</p><p>More scenarios: <a href="/case-studies">all case studies</a>. Practise in <a href="/situations">Payment Cases</a>.</p></section>'
    page(path, slug, title, desc, title, body, depth=1, crumb="Case Studies")

hub_body = DA.format(q="What do payments case studies teach that theory does not?",
  a="Case studies show the unhappy path: truncation breaks, R-transactions and duplicate payments. Each one here is a labelled composite scenario with the controls and BA requirements that prevent recurrence, so you can reuse the thinking in real projects.") + """
<section class="lesson-box"><h2>Case studies</h2><ul>
<li><a href="/case-studies/iso20022-truncation-nostro-break">ISO 20022 truncation and the nostro reconciliation break</a></li>
<li><a href="/case-studies/sepa-r-transactions">Handling R-transactions in SEPA Direct Debit</a></li>
<li><a href="/case-studies/duplicate-payment-idempotency">Duplicate payments and idempotency keys</a></li></ul>
<figure><img src="/assets/diagrams/end-to-end-payment-journey.svg" alt="End-to-end payment journey diagram: initiation, validation, clearing, settlement, posting" loading="lazy"><figcaption>Where failures hide in the journey. <a href="/assets/diagrams/end-to-end-payment-journey.svg" download data-pf-event="diagram_download">Download SVG</a></figcaption></figure></section>
"""
page("case-studies.html", "case-studies", "Payments Case Studies: Truncation, R-Transactions, Duplicates",
     "Illustrative payments case studies with controls: ISO 20022 truncation breaks, SEPA R-transactions and duplicate payments.",
     "Payments Case Studies", hub_body, depth=0, crumb="Case Studies")

# ---------- answer-first on all guides ----------
for f in sorted(glob.glob("guides/*.html")):
    s = open(f).read()
    if "pf-direct-answer" in s:
        continue
    m = re.search(r'<meta name="description" content="([^"]*)"', s)
    h = re.search(r"<h1>(.*?)</h1>", s, re.S)
    if not m or not h:
        continue
    desc = html.unescape(m.group(1)).strip()
    words = desc.split()
    if len(words) > 60:
        desc = " ".join(words[:60]).rstrip(",;:") + "."
    title = re.sub(r"<[^>]+>", "", h.group(1)).strip()
    block = DA.format(q=html.escape(title) + ": direct answer", a=html.escape(desc))
    s2 = re.sub(r'(<p class="guide-meta">.*?</p>)', r"\1\n" + block, s, count=1, flags=re.S)
    if s2 == s:
        s2 = s.replace("</h1>", "</h1>\n" + block, 1)
    write(f, s2)

# ---------- fix tools guide meta bug ----------
f = "guides/payments-ba-tools-and-templates.html"; s = open(f).read()
good = "Free Payments BA tools and templates: BRD, user stories, investigation checklist, ISO 20022 mapping and UAT sheets, plus interactive labs."
s2 = re.sub(r'(<meta name="description" content=")[^"]*(")', rf"\g<1>{good}\g<2>", s)
s2 = re.sub(r'(<meta property="og:description" content=")[^"]*(")', rf"\g<1>{good}\g<2>", s2)
s2 = re.sub(r'(<meta name="twitter:description" content=")[^"]*(")', rf"\g<1>{good}\g<2>", s2)
s2 = s2.replace("Clearing vs Settlement Guide | Payments Training Hub", "Payments BA Tools and Free Templates | Payments Training Hub")
write(f, s2)

# ---------- measurement: AI referrals + tool/diagram events ----------
meas = open("assets/pf-measurement.js").read()
add = """
/* AI referral + matrix events (23 Dec 2026) */
(function(){try{var r=document.referrer||'';
var src=/chatgpt\\.com/.test(r)?'chatgpt':/perplexity\\.ai/.test(r)?'perplexity':/google\\./.test(r)?'google':/microsoft\\.com|bing\\.com/.test(r)?'microsoft':'';
if(src&&typeof gtag==='function')gtag('event','ai_referral',{source:src,page:location.pathname});}catch(e){}})();
"""
if "ai_referral" not in meas:
    write("assets/pf-measurement.js", meas + add)

# ---------- internal links: guides index + footer resources ----------
gi = open("guides.html").read()
if "/learning-roadmap" not in gi:
    link = ('<p><a href="/tools">Free payments tools</a> &middot; <a href="/templates">BA templates</a> &middot; '
            '<a href="/learning-roadmap">Learning roadmap</a> &middot; <a href="/case-studies">Case studies</a> &middot; '
            '<a href="/research">Payments BA skills research</a></p>')
    gi2 = gi.replace("</main>", link + "</main>", 1) if "</main>" in gi else gi + link
    write("guides.html", gi2)

for f in glob.glob("*.html") + glob.glob("guides/*.html") + glob.glob("tools/*.html") + glob.glob("case-studies/*.html"):
    s = open(f).read()
    if "pf-footer" in s and "/learning-roadmap" not in s:
        s2 = s.replace('<li><a href="../tools/xml-sandbox">XML and MT Sandbox</a></li>',
                       '<li><a href="../tools/xml-sandbox">XML and MT Sandbox</a></li><li><a href="/tools">Free Tools</a></li><li><a href="/templates">BA Templates</a></li><li><a href="/learning-roadmap">Learning Roadmap</a></li>')
        s2 = s2.replace('<li><a href="/tools/xml-sandbox">XML and MT Sandbox</a></li>',
                        '<li><a href="/tools/xml-sandbox">XML and MT Sandbox</a></li><li><a href="/tools">Free Tools</a></li><li><a href="/templates">BA Templates</a></li><li><a href="/learning-roadmap">Learning Roadmap</a></li>')
        if s2 != s:
            write(f, s2)

# ---------- sitemap ----------
sm = open("sitemap.xml").read()
urls = re.findall(r"<loc>([^<]+)</loc>", sm)
new = ["tools","tools/iso20022-mt-visualizer","tools/payment-rail-comparator","tools/payments-ba-readiness-quiz",
       "templates","learning-roadmap","start-here","research","case-studies",
       "case-studies/iso20022-truncation-nostro-break","case-studies/sepa-r-transactions",
       "case-studies/duplicate-payment-idempotency"]
entries = {}
for m in re.finditer(r"<url><loc>([^<]+)</loc><lastmod>([^<]+)</lastmod></url>", sm):
    entries[m.group(1)] = m.group(2)
for u in new:
    entries[f"{BASE}/{u}"] = "2026-12-23"
out = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
for loc in sorted(entries):
    out.append(f"  <url><loc>{loc}</loc><lastmod>{entries[loc]}</lastmod></url>")
out.append("</urlset>")
write("sitemap.xml", "\n".join(out) + "\n")
print("sitemap urls", len(entries))
print("changed", len(changed))
for c in changed[:40]:
    print(c)
