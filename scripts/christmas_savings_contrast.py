#!/usr/bin/env python3
from pathlib import Path
import re
root=Path(__file__).resolve().parents[1]
css=root/'assets/pf-theme.css'
pricing=root/'pricing.html'
marker='/* CHRISTMAS SAVINGS CONTRAST LOCK 20261223 */'
block=marker+'''
html body .pth-vs-individual,html.pf-dark body .pth-vs-individual,html body #pth-home2 .pth-grid>.pth-card .pth-vs-individual,html.pf-dark body #pth-home2 .pth-grid>.pth-card .pth-vs-individual{background:#fff1f2!important;color:#7f1d1d!important;border-color:#c8102e!important;opacity:1!important;visibility:visible!important}
html body .pth-vs-individual :is(span,b,strong,small,div,p,li,a),html.pf-dark body .pth-vs-individual :is(span,b,strong,small,div,p,li,a),html body #pth-home2 .pth-grid>.pth-card .pth-vs-individual :is(span,b,strong,small,div,p,li,a),html.pf-dark body #pth-home2 .pth-grid>.pth-card .pth-vs-individual :is(span,b,strong,small,div,p,li,a){color:#7f1d1d!important;opacity:1!important;visibility:visible!important}
html body .pth-vs-individual span,html.pf-dark body .pth-vs-individual span,html body #pth-home2 .pth-grid>.pth-card .pth-vs-individual span,html.pf-dark body #pth-home2 .pth-grid>.pth-card .pth-vs-individual span{color:#a30d24!important}
'''
changed=[]
text=css.read_text(); orig=text
anchor='/* PLAYER/TABLE LOCK 20261219'
if marker in text and text.index(marker)>text.index(anchor):
    text=re.sub(re.escape(marker)+r'\n(?:html[^\n]*\n){3}', '', text)
if marker not in text:
    text=text.replace(anchor, block+'\n'+anchor, 1)
if text!=orig:
    css.write_text(text); changed.append('assets/pf-theme.css')
text=pricing.read_text(); orig=text
if marker not in text:
    text=text.replace('</head>', '<style>'+block+'</style></head>', 1)
if text!=orig:
    pricing.write_text(text); changed.append('pricing.html')
count=0
for p in root.rglob('*.html'):
    t=p.read_text(errors='ignore')
    n=re.sub(r'pf-theme\.css\?v=[A-Za-z0-9_-]+','pf-theme.css?v=20261223christmascontrast1',t)
    if n!=t:
        p.write_text(n); count+=1
print('changed',changed,'cache_files',count)
