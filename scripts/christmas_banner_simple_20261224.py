#!/usr/bin/env python3
"""Simplify Christmas banner: one line, no savings maths, one small Santa."""
import pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent

STYLE = ('<style>@media(max-width:640px){.pth-christmas-offer{flex-direction:column!important;'
         'padding:16px!important;gap:10px!important}.pth-christmas-offer img{width:64px!important;'
         'height:64px!important}.pth-christmas-offer .pth-xmas-title{font-size:24px!important}'
         '.pth-christmas-offer .pth-xmas-line{font-size:16px!important}}</style>')

def banner(button):
    btn = ('<p style="margin:12px 0 0"><a href="pricing" style="display:inline-block;background:#ffffff;'
           'color:#a30d24;font-weight:900;font-size:16px;padding:11px 24px;border-radius:999px;'
           'text-decoration:none">See Christmas Pricing &rarr;</a></p>') if button else ''
    return (STYLE +
      '<section class="pth-christmas-offer" aria-label="Christmas Offer" '
      'style="margin:14px auto 18px;max-width:1080px;padding:18px 22px;border-radius:18px;'
      'background:#a30d24;color:#ffffff;text-align:center;display:flex;align-items:center;'
      'justify-content:center;gap:18px;flex-wrap:wrap">'
      '<img src="assets/santa-christmas-v3.gif?v=20261223santa3" alt="Santa Claus waving" '
      'width="88" height="88" style="width:88px;height:88px;object-fit:cover;border-radius:50%;'
      'border:3px solid #ffffff;flex:0 0 auto" loading="lazy" decoding="async">'
      '<div style="flex:1 1 320px;min-width:min(260px,100%)">'
      '<div class="pth-xmas-title" style="font-size:28px;font-weight:900;color:#ffffff">Christmas Offer</div>'
      '<div class="pth-xmas-line" style="margin-top:6px;font-size:17px;line-height:1.5;color:#ffffff">'
      'Huge Christmas offer on Integrated, All-in-One and Career Vault.</div>'
      + btn + '</div></section>')

# Replace old style+section/div banner block in each file.
PAT = re.compile(r'<style>@keyframes pthSantaGlow.*?</(?:section|div)>(?=<img class="pth-santa-flip"[^>]*></section>|</div>|<main|<section|<div class="pf-|\s*<)', re.S)

def replace(path, button):
    s = path.read_text()
    # Old block: style ... </section> (index, incl. flip img) or ...</div></div> (pricing, incl. second img)
    m = re.search(r'<style>@keyframes pthSantaGlow', s)
    assert m, path
    start = m.start()
    if path.name == 'index.html':
        end_marker = '</section>'
        end = s.index(end_marker, start) + len(end_marker)
    else:
        # pricing banner div ends after second santa img + </div>
        seg = s[start:start+4000]
        mm = re.search(r'santa-christmas-v3\.gif[^>]*></div>', seg)
        assert mm, seg[-500:]
        end = start + mm.end()
    old = s[start:end]
    assert 'Christmas Offer' in old and 'saves' in old, old[:300]
    s = s[:start] + banner(button) + s[end:]
    assert 'saves ₹' not in s[s.index('pth-christmas-offer'):s.index('pth-christmas-offer')+2000]
    path.write_text(s)
    print(path.name, 'replaced', len(old), '->', len(banner(button)))

replace(ROOT/'index.html', True)
replace(ROOT/'pricing.html', False)
