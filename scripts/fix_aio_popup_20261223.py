#!/usr/bin/env python3
from pathlib import Path
import re
ROOT=Path(__file__).resolve().parents[1]
auth=ROOT/'assets/auth.js'; s=auth.read_text(); orig=s
logo='<img src="/assets/pth-logo-christmas.svg?v=20261223wreath2" alt="Payments Training Hub Christmas logo" width="84" height="84" style="display:block;width:84px;height:84px;margin:0 auto 10px">'
# signed-in popup
s=s.replace("border:1px solid #d9dee3;border-radius:16px;padding:30px 28px 24px;box-shadow:0 24px 70px rgba(0,0,0,.35);text-align:center\">'\n            +'<button type=\"button\" data-pth-close aria-label=\"Close\"",
"border:2px solid #c8102e;border-radius:16px;padding:24px 28px 24px;box-shadow:0 24px 70px rgba(0,0,0,.35);text-align:center\">'\n            +'<button type=\"button\" data-pth-close aria-label=\"Close\"",1)
s=s.replace("+ '<div style=\"display:inline-block;color:#0056d2;background:#e8f1fc;","+ '<div style=\"display:inline-block;color:#0056d2;background:#e8f1fc;") # no-op guard
s=s.replace("+'<div style=\"display:inline-block;color:#0056d2;background:#e8f1fc;font-size:11px;font-weight:900;letter-spacing:.14em;padding:6px 14px;border-radius:999px\">'+offer.badge+'</div>'",
"+'"+logo+"<div style=\"display:inline-block;color:#ffffff;background:#c8102e;font-size:11px;font-weight:900;letter-spacing:.14em;padding:6px 14px;border-radius:999px\">🎄 CHRISTMAS OFFER · '+offer.badge+'</div>'",1)
s=s.replace("+'<a data-pth-cta href=\"'+offer.href+'\" style=\"display:block;background:#0056d2;",
"+'<a data-pth-cta href=\"'+offer.href+'\" style=\"display:block;background:linear-gradient(90deg,#c8102e,#e63950);",1)
s=s.replace("var cta=wrap.querySelector('[data-pth-cta]');\n          if(cta) cta.addEventListener('click',stamp);",
"var cta=wrap.querySelector('[data-pth-cta]');\n          if(cta) cta.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();stamp();wrap.remove();window.location.assign(offer.href);});",1)
# guest popup
s=s.replace("border:1px solid #d9dee3;border-radius:16px;padding:30px 28px 24px;box-shadow:0 24px 70px rgba(0,0,0,.35);text-align:center\">'\n        +'<button type=\"button\" data-pth-close aria-label=\"Close\"",
"border:2px solid #c8102e;border-radius:16px;padding:24px 28px 24px;box-shadow:0 24px 70px rgba(0,0,0,.35);text-align:center\">'\n        +'<button type=\"button\" data-pth-close aria-label=\"Close\"",1)
s=s.replace("+ '<div style=\"display:inline-block;color:#0056d2;background:#e8f1fc;font-size:11px;font-weight:900;letter-spacing:.14em;padding:6px 14px;border-radius:999px\">CERTIFICATE INCLUDED</div>'",
"+ '"+logo+"<div style=\"display:inline-block;color:#ffffff;background:#c8102e;font-size:11px;font-weight:900;letter-spacing:.14em;padding:6px 14px;border-radius:999px\">🎄 CHRISTMAS OFFER · CERTIFICATE INCLUDED</div>'")
# actual guest string has no space after +
s=s.replace("+'<div style=\"display:inline-block;color:#0056d2;background:#e8f1fc;font-size:11px;font-weight:900;letter-spacing:.14em;padding:6px 14px;border-radius:999px\">CERTIFICATE INCLUDED</div>'",
"+'"+logo+"<div style=\"display:inline-block;color:#ffffff;background:#c8102e;font-size:11px;font-weight:900;letter-spacing:.14em;padding:6px 14px;border-radius:999px\">🎄 CHRISTMAS OFFER · CERTIFICATE INCLUDED</div>'",1)
s=s.replace("+'<a data-pth-cta href=\"/payment?bundle=all-in-one\" style=\"display:block;background:#0056d2;",
"+'<a data-pth-cta href=\"/signin?next=%2Fpayment%3Fbundle%3Dall-in-one\" style=\"display:block;background:linear-gradient(90deg,#c8102e,#e63950);",1)
s=s.replace("var cta=w.querySelector('[data-pth-cta]');if(cta)cta.addEventListener('click',stamp);",
"var cta=w.querySelector('[data-pth-cta]');if(cta)cta.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();stamp();w.remove();window.location.assign('/signin?next='+encodeURIComponent('/payment?bundle=all-in-one'));});",1)
if s!=orig: auth.write_text(s)
# buy prompt above any popup as defence in depth
b=ROOT/'assets/bundles.js'; t=b.read_text(); t2=t.replace('.pa-buy-prompt-overlay{position:fixed;inset:0;z-index:9999;','.pa-buy-prompt-overlay{position:fixed;inset:0;z-index:100002;',1)
if t2!=t:b.write_text(t2)
changed=0
for p in ROOT.rglob('*.html'):
    x=p.read_text(errors='ignore'); y=re.sub(r'assets/auth\.js\?v=[^"\']+','assets/auth.js?v=20261223popupfix1',x); y=re.sub(r'assets/bundles\.js\?v=[^"\']+','assets/bundles.js?v=20261223popupfix1',y)
    if y!=x:p.write_text(y);changed+=1
print('html changed',changed,'auth changed',s!=orig,'bundles changed',t2!=t)
