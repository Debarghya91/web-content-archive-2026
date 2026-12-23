#!/usr/bin/env python3
import glob,html,json,os,re,unicodedata
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def read(p): return open(os.path.join(ROOT,p),encoding='utf-8',errors='ignore').read()
def write(p,s): open(os.path.join(ROOT,p),'w',encoding='utf-8').write(s)
# Homepage title: exact head term first
s=read('index.html'); s=re.sub(r'<title>.*?</title>','<title>Payments Training for BAs, POs &amp; Banking Pros | Payments Training Hub</title>',s,count=1,flags=re.S); write('index.html',s)
# WebApplication schema for interactive tools
tools={'explorer.html':('ISO 20022 and SWIFT Message Explorer','Explore ISO 20022 and SWIFT payment messages.'),'diagnostic.html':('Payments Placement Test','Check payments knowledge and find a starting point.'),'simulators.html':('Payments Simulators','Practise payment lifecycles and exceptions.'),'labs-simulators.html':('Payments Labs and Simulators','Practise payments scenarios in interactive labs.'),'tools/iso20022-mt-visualizer.html':('ISO 20022 MT Visualizer','Compare SWIFT MT and ISO 20022 message fields.'),'tools/payments-ba-readiness-quiz.html':('Payments BA Readiness Quiz','Check readiness for payments business analyst work.')}
for p,(name,desc) in tools.items():
 if not os.path.exists(os.path.join(ROOT,p)): continue
 s=read(p)
 if 'seo-audit-webapp-20261223' in s: continue
 url='https://www.paymentstraininghub.com/'+p[:-5]
 schema={'@context':'https://schema.org','@type':'WebApplication','name':name,'description':desc,'url':url,'applicationCategory':'EducationalApplication','operatingSystem':'Web','offers':{'@type':'Offer','price':'0','priceCurrency':'INR'},'provider':{'@type':'Organization','name':'Payments Training Hub','url':'https://www.paymentstraininghub.com/'}}
 block='<script type="application/ld+json" data-seo-audit-webapp-20261223>'+json.dumps(schema,separators=(',',':'))+'</script>'
 s=s.replace('</head>',block+'</head>',1); write(p,s)
# Lesson titles + descriptive aliases (alias 301 -> canonical lesson; player/access unchanged)
aliases=[]; used=set()
for p in sorted(glob.glob(os.path.join(ROOT,'lessons/*.html'))):
 rel=os.path.relpath(p,ROOT); s=open(p,encoding='utf-8',errors='ignore').read()
 m=re.search(r'<title>(.*?)</title>',s,re.S)
 if not m: continue
 raw=html.unescape(m.group(1)); topic=raw.split('|')[0].strip()
 short=topic
 if len(short+' | Payments Training Hub')>60:
  short=short[:37].rsplit(' ',1)[0].rstrip(' ,:;-')
 new=html.escape(short+' | Payments Training Hub')
 if m.group(1)!=new:
  s=s[:m.start(1)]+new+s[m.end(1):]; open(p,'w',encoding='utf-8').write(s)
 slug=unicodedata.normalize('NFKD',topic).encode('ascii','ignore').decode().lower(); slug=re.sub(r'[^a-z0-9]+','-',slug).strip('-')[:80].strip('-')
 base=slug; n=2
 while slug in used: slug=f'{base}-{n}'; n+=1
 used.add(slug); code=os.path.basename(p)[:-5]
 aliases.append(f'/lessons/{slug} /lessons/{code} 301')
 aliases.append(f'/lessons/{slug}.html /lessons/{code} 301')
r=read('_redirects'); marker='# Descriptive lesson aliases 20261223 (alias -> canonical lesson)'
if marker not in r:
 write('_redirects',r.rstrip()+'\n'+marker+'\n'+'\n'.join(aliases)+'\n')
print('aliases',len(aliases)//2)
