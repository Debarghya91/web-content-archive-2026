#!/usr/bin/env python3
"""Christmas wreath + red bow around the Payments Training Hub badge (homepage header). Idempotent."""
import math, re
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
VER = "20261223wreath2"
CSS_VER = "20261223logo2"
ASSET = ROOT / "assets" / "pth-logo-christmas.svg"
INDEX = ROOT / "index.html"

def build_svg() -> str:
    leaves, berries, lights = [], [], []
    greens = ["#14532d", "#166534", "#15803d", "#1a7a3c", "#0f5132"]
    for i in range(56):
        a = math.radians(i * 360 / 56)
        r = 438 + (14 if i % 2 else -10)
        x, y = 512 + r * math.cos(a), 512 + r * math.sin(a)
        rot = math.degrees(a) + 90 + (18 if i % 2 else -18)
        leaves.append(f'<ellipse cx="{x:.0f}" cy="{y:.0f}" rx="34" ry="86" fill="{greens[i % len(greens)]}" transform="rotate({rot:.0f} {x:.0f} {y:.0f})"/>')
    for i in range(14):
        a = math.radians(i * 360 / 14 + 12)
        x, y = 512 + 452 * math.cos(a), 512 + 452 * math.sin(a)
        berries.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="27" fill="#c8102e"/><circle cx="{x-9:.0f}" cy="{y-9:.0f}" r="8" fill="#ff8fa3"/>')
    for i in range(10):
        a = math.radians(i * 360 / 10 + 30)
        x, y = 512 + 405 * math.cos(a), 512 + 405 * math.sin(a)
        lights.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="15" fill="#f5d682"/>')
    badge = ('<g transform="translate(512 530) scale(0.70) translate(-512 -512)">'
             '<circle cx="512" cy="512" r="504" fill="#0B1B30"/>'
             '<polygon points="512,360 350,300 190,330 190,700 350,665 512,720" fill="#E8C66A"/>'
             '<polygon points="512,360 674,300 834,330 834,700 674,665 512,720" fill="#F5D682"/>'
             '<path d="M512 360v360" stroke="#0B1B30" stroke-width="18"/>'
             '<path d="M250 420l200-35M250 500l200-35M250 580l200-35M574 385l200 35M574 465l200 35M574 545l200 35" stroke="#0B1B30" stroke-width="16"/>'
             '<polygon points="512,150 585,260 540,260 540,390 484,390 484,260 439,260" fill="#E8C66A"/></g>')
    bow = ('<g><path d="M512 118 L458 302 L512 258 L566 302 Z" fill="#a50d26"/>'
           '<path d="M500 96 C380 0 250 30 268 118 C282 190 420 190 500 128 Z" fill="#c8102e"/>'
           '<path d="M524 96 C644 0 774 30 756 118 C742 190 604 190 524 128 Z" fill="#d90429"/>'
           '<path d="M500 104 C410 42 322 52 322 104 C322 150 424 152 500 122 Z" fill="#e63946"/>'
           '<path d="M524 104 C614 42 702 52 702 104 C702 150 600 152 524 122 Z" fill="#ef233c"/>'
           '<rect x="468" y="78" width="88" height="72" rx="28" fill="#a50d26"/></g>')
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" role="img" '
            'aria-label="Payments Training Hub Christmas logo">' + "".join(leaves) + badge
            + "".join(berries) + "".join(lights) + bow + "</svg>\n")

CSS_BLOCK = f"""
/* Christmas logo enlarged + visible sitewide 23 Dec 2026 */
#pfDrawer .pf-drawer-brand::before{{width:72px!important;height:72px!important;border-radius:0!important;background-image:url("pth-logo-christmas.svg?v={VER}")!important;background-size:contain!important;background-repeat:no-repeat!important;background-position:center!important}}
body:not(.pf-home) .pf-topbar-app .pf-topbar-word{{display:flex!important;align-items:center!important;gap:10px!important}}
body:not(.pf-home) .pf-topbar-app .pf-topbar-word::before{{content:"";flex:0 0 auto;width:52px;height:52px;background:url("pth-logo-christmas.svg?v={VER}") center/contain no-repeat}}
.pth-logo svg{{width:72px;height:72px}}
"""

def main():
    ASSET.write_text(build_svg())
    html = INDEX.read_text()
    img = f'<img src="assets/pth-logo-christmas.svg?v={VER}" alt="" width="64" height="64">'
    pat = re.compile(r'(<span class="pf-home-logo-mark" aria-hidden="true">)(?:<svg.*?</svg>|<img[^>]*>)(</span>)', re.S)
    html2, n = pat.subn(r"\g<1>" + img + r"\g<2>", html)
    html2 = html2.replace("body.pf-home .pf-home-logo-mark svg{display:block;width:100%;height:100%}",
                          "body.pf-home .pf-home-logo-mark svg,body.pf-home .pf-home-logo-mark img{display:block;width:100%;height:100%}")
    # Enlarged homepage marks: base 56, topnav 64, drawer 72, topbar 52.
    for sel, px in [(r"(body\.pf-home \.pf-home-logo-mark\{[^}]*?width:)\d+px(;height:)\d+px", 56),
                    (r"(\.pf-topnav-word \.pf-home-logo-mark\{width:)\d+px(;height:)\d+px", 64),
                    (r"(#pfDrawer \.pf-home-logo-mark\{width:)\d+px(;height:)\d+px", 72),
                    (r"(\.pf-topbar-word \.pf-home-logo-mark\{width:)\d+px(;height:)\d+px", 52)]:
        html2 = re.sub(sel, rf"\g<1>{px}px\g<2>{px}px", html2)
    if html2 != html:
        INDEX.write_text(html2)
    # Sitewide: pf-theme.css logo block + uniform cache bump + Christmas favicon.
    theme = ROOT / "assets" / "pf-theme.css"
    css = theme.read_text()
    css2 = css.replace(CSS_BLOCK.strip() + "\n", "").replace(CSS_BLOCK, "")
    # Insert before the guard-locked tail block (nothing may follow it).
    anchor = "html body .player .studio-canvas,html body .pf-free-player .studio-canvas{aspect-ratio:16/9!important"
    i = css2.rfind(anchor)
    css2 = css2[:i] + CSS_BLOCK.strip() + "\n" + css2[i:] if i >= 0 else css2.rstrip() + "\n" + CSS_BLOCK
    if css2 != css:
        theme.write_text(css2)
    changed = 0
    for f in ROOT.rglob("*.html"):
        t = f.read_text(errors="ignore")
        t2 = re.sub(r"pf-theme\.css\?v=[A-Za-z0-9_-]+", f"pf-theme.css?v={CSS_VER}", t)
        t2 = re.sub(r"((?:\.\./)*assets/)pth-logo\.svg\?v=[A-Za-z0-9_-]+", rf"\g<1>pth-logo-christmas.svg?v={VER}", t2)
        if t2 != t:
            f.write_text(t2); changed += 1
    print(f"asset={ASSET.name} header_marks={n} homepage_changed={html2 != html} css_changed={css2 != css} pages_cache_bumped={changed}")

if __name__ == "__main__":
    main()
