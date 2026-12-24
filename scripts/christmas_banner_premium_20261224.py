#!/usr/bin/env python3
"""Premium Christmas banner: navy/gold brand, wreath logo, animated Santa,
clear price cards, no savings maths, no empty red. Replaces simple banner
in index.html (with CTA) and pricing.html (no CTA)."""
import pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent

CSS = """<style>
.pth-xmas2{position:relative;overflow:hidden;margin:16px auto 20px;max-width:1080px;border-radius:26px;
border:1px solid rgba(245,197,66,.55);color:#ffffff;font-family:Inter,system-ui,sans-serif;text-align:left;
background:
 radial-gradient(560px 300px at 88% -10%,rgba(163,13,36,.85),rgba(163,13,36,0) 62%),
 radial-gradient(520px 320px at -6% 108%,rgba(10,92,54,.75),rgba(10,92,54,0) 60%),
 radial-gradient(420px 240px at 45% -20%,rgba(245,197,66,.28),rgba(245,197,66,0) 65%),
 linear-gradient(118deg,#050f26 0%,#0a2150 46%,#0b2a5b 72%,#123a2a 100%);
box-shadow:0 22px 48px rgba(5,15,38,.38)}
.pth-xmas2:before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.85;
background-image:
 radial-gradient(circle,rgba(255,255,255,.95) 1.6px,rgba(255,255,255,0) 2.4px),
 radial-gradient(circle,rgba(255,255,255,.65) 1.2px,rgba(255,255,255,0) 2px),
 radial-gradient(circle,rgba(245,197,66,.8) 1.4px,rgba(245,197,66,0) 2.2px);
background-size:130px 110px,190px 150px,260px 210px;background-position:12px 18px,70px 44px,150px 10px}
.pth-xmas2-garland{position:relative;height:14px;
background:
 radial-gradient(circle at 10px 7px,#ffd75e 4px,rgba(255,215,94,0) 7px),
 radial-gradient(circle at 34px 7px,#ff5a5a 4px,rgba(255,90,90,0) 7px),
 radial-gradient(circle at 58px 7px,#4ade80 4px,rgba(74,222,128,0) 7px),
 radial-gradient(circle at 82px 7px,#ffffff 3.4px,rgba(255,255,255,0) 6.4px);
background-size:96px 14px;background-repeat:repeat-x}
.pth-xmas2-in{position:relative;display:grid;grid-template-columns:250px 1fr;gap:10px 30px;
padding:22px 34px 30px;align-items:center}
.pth-xmas2-visual{display:flex;flex-direction:column;align-items:center;gap:12px}
.pth-xmas2-wreath{width:96px;height:96px;object-fit:contain;filter:drop-shadow(0 8px 18px rgba(0,0,0,.45))}
.pth-xmas2-santa{width:196px;height:196px;object-fit:cover;border-radius:50%;
border:4px solid #f5c542;box-shadow:0 0 0 6px rgba(163,13,36,.55),0 18px 36px rgba(0,0,0,.5)}
.pth-xmas2-eyebrow{display:inline-block;background:rgba(163,13,36,.92);color:#ffffff;font-weight:800;
font-size:12.5px;letter-spacing:.14em;text-transform:uppercase;padding:6px 14px;border-radius:999px;
border:1px solid rgba(255,255,255,.35)}
.pth-xmas2-title{margin:12px 0 0;font-size:52px;line-height:1.04;font-weight:900;color:#ffffff;letter-spacing:-.01em}
.pth-xmas2-title span{color:#f5c542}
.pth-xmas2-sub{margin:10px 0 0;font-size:17.5px;line-height:1.55;color:#e8eefb;max-width:620px}
.pth-xmas2-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:20px}
.pth-xmas2-card{position:relative;background:rgba(255,255,255,.09);border:1px solid rgba(255,255,255,.28);
border-radius:16px;padding:14px 16px 12px;backdrop-filter:blur(3px)}
.pth-xmas2-card b{display:block;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#cfe0ff}
.pth-xmas2-card .pth-xmas2-price{display:block;margin-top:4px;font-size:30px;font-weight:900;color:#ffffff;line-height:1.1}
.pth-xmas2-card small{display:block;margin-top:3px;font-size:13px;line-height:1.4;color:#dbe6fb}
.pth-xmas2-card.pth-xmas2-best{background:linear-gradient(150deg,#ffd75e,#f5a623);border-color:#ffe9a8;
box-shadow:0 14px 30px rgba(245,166,35,.35)}
.pth-xmas2-card.pth-xmas2-best b{color:#5b3200}
.pth-xmas2-card.pth-xmas2-best .pth-xmas2-price{color:#231300}
.pth-xmas2-card.pth-xmas2-best small{color:#4a2c00;font-weight:700}
.pth-xmas2-badge{position:absolute;top:-11px;right:12px;display:inline-block;background:#a30d24;color:#ffffff;font-size:11px;font-weight:900;
letter-spacing:.1em;padding:3px 9px;border-radius:999px}
.pth-xmas2-cta{margin:20px 0 0;display:flex;align-items:center;gap:16px;flex-wrap:wrap}
.pth-xmas2-cta a{display:inline-block;background:#ffffff;color:#8f0a1f;font-weight:900;font-size:17px;
padding:13px 30px;border-radius:999px;text-decoration:none;box-shadow:0 12px 26px rgba(0,0,0,.35)}
.pth-xmas2-cta span{font-size:14.5px;color:#e8eefb;font-weight:600}
@media(max-width:760px){
.pth-xmas2{margin:12px 12px 16px;border-radius:20px}
.pth-xmas2-in{grid-template-columns:1fr;padding:16px 18px 22px;gap:14px;text-align:center}
.pth-xmas2-visual{flex-direction:row;justify-content:center;gap:16px}
.pth-xmas2-wreath{width:76px;height:76px}
.pth-xmas2-santa{width:118px;height:118px;border-width:3px}
.pth-xmas2-title{font-size:38px}
.pth-xmas2-sub{font-size:16px;margin-left:auto;margin-right:auto}
.pth-xmas2-cards{gap:8px}
.pth-xmas2-card{padding:11px 8px 10px;border-radius:13px}
.pth-xmas2-card b{font-size:11px}
.pth-xmas2-card .pth-xmas2-price{font-size:21px}
.pth-xmas2-card small{font-size:11.5px}
.pth-xmas2-cta{justify-content:center}
.pth-xmas2-card{padding-top:18px}
.pth-xmas2-badge{font-size:9px;top:-9px;right:6px;padding:2px 7px}
}
</style>"""

def banner(button):
    cta = ('<p class="pth-xmas2-cta"><a href="pricing">See Christmas Pricing &rarr;</a>'
           '<span>First 4 lessons free, no sign-in needed</span></p>') if button else \
          ('<p class="pth-xmas2-cta"><span>Christmas prices are live below. '
           'First 4 lessons free, no sign-in needed.</span></p>')
    return (CSS +
      '<section class="pth-xmas2" aria-label="Christmas Offer">'
      '<div class="pth-xmas2-garland" aria-hidden="true"></div>'
      '<div class="pth-xmas2-in">'
      '<div class="pth-xmas2-visual">'
      '<img class="pth-xmas2-wreath" src="assets/pth-logo-christmas-1024.png" '
      'alt="Payments Training Hub Christmas wreath logo" width="96" height="96" loading="lazy" decoding="async">'
      '<img class="pth-xmas2-santa" src="assets/santa-christmas-v3.gif?v=20261223santa3" '
      'alt="Santa Claus waving" width="196" height="196" loading="lazy" decoding="async">'
      '</div>'
      '<div>'
      '<span class="pth-xmas2-eyebrow">Limited Christmas Pricing</span>'
      '<h2 class="pth-xmas2-title">Christmas <span>Offer</span></h2>'
      '<p class="pth-xmas2-sub">Huge Christmas savings on the bundles learners love most. '
      'Start free, upgrade when you are ready.</p>'
      '<div class="pth-xmas2-cards">'
      '<div class="pth-xmas2-card"><b>Integrated</b>'
      '<span class="pth-xmas2-price">&#8377;2,899</span>'
      '<small>10 courses in one complete path</small></div>'
      '<div class="pth-xmas2-card pth-xmas2-best"><span class="pth-xmas2-badge">BEST VALUE</span>'
      '<b>All-in-One</b><span class="pth-xmas2-price">&#8377;3,699</span>'
      '<small>Everything included, one price</small></div>'
      '<div class="pth-xmas2-card"><b>Career Vault</b>'
      '<span class="pth-xmas2-price">&#8377;1,999</span>'
      '<small>Interview and career preparation</small></div>'
      '</div>' + cta +
      '</div></div></section>')

OLD = re.compile(r'<style>@media\(max-width:640px\)\{\.pth-christmas-offer.*?</section>', re.S)

def replace(path, button):
    s = path.read_text()
    new, n = OLD.subn(lambda m: banner(button), s, count=1)
    assert n == 1, (path, n)
    seg = new[new.index('pth-xmas2'):new.index('pth-xmas2') + 6000]
    for must in ('Christmas', '&#8377;2,899', '&#8377;3,699', '&#8377;1,999',
                 'pth-logo-christmas-1024.png', 'santa-christmas-v3.gif', 'BEST VALUE'):
        assert must in seg, (path, must)
    assert 'saves' not in seg and 'pth-christmas-offer' not in new
    path.write_text(new)
    print(path.name, 'premium banner installed')

if __name__ == '__main__':
    replace(ROOT / 'index.html', True)
    replace(ROOT / 'pricing.html', False)
