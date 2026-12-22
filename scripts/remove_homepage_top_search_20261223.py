#!/usr/bin/env python3
from pathlib import Path
import re
p=Path(__file__).resolve().parents[1]/'index.html'
s=p.read_text(); old=s
s=re.sub(r'<script defer src="assets/site-search\.js(?:\?[^"]*)?"></script>','',s)
# Homepage mobile header: full name must not ellipsize once search is gone.
s=s.replace('body.pf-home .pf-topbar-word{gap:8px;font-size:13px}',
            'body.pf-home .pf-topbar-word{gap:8px;font-size:16px;overflow:visible;text-overflow:clip}')
assert 'assets/site-search.js' not in s
assert '<span>Payments Training Hub</span></a><button type="button" class="pf-topbar-avatar"' in s
if s!=old:p.write_text(s);print('changed index.html')
else:print('0 changes')
