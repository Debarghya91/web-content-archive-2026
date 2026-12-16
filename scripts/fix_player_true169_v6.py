#!/usr/bin/env python3
"""PLAYER TRUE 16:9 LOCK v6: tall 9:16 lesson content never renders
inside the player. The in-player view is a true 16:9 slide (title,
spoken sentence, cumulative pointers) scaled by container units to
player+device, free-lessons style, no inner scroll, controls touchable."""
import glob, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BLOCK = """
/* PLAYER TRUE 16:9 LOCK v6 (16 Dec 2026): tall 9:16 lesson content is never rendered inside the player; the in-player view is a true 16:9 slide scaled to player+device, no inner scroll, free-lessons style. */
body .lesson-main .studio:not([data-pa-gate-hidden]) .player .studio-canvas .studio-scene-vis,body .lesson-main .studio:not([data-pa-gate-hidden]) .player .studio-canvas .studio-scene-vis.active{display:none!important}
body .lesson-main .studio-canvas{background:radial-gradient(120% 140% at 20% 0%,#14335F 0%,#0B1F3D 55%,#061426 100%)!important;overflow:hidden!important;touch-action:pan-y!important}
body .lesson-main .studio-canvas .pf-sync-card{position:absolute!important;inset:0!important;left:0!important;right:0!important;top:0!important;bottom:0!important;z-index:10!important;display:flex!important;flex-direction:column!important;justify-content:flex-start!important;gap:1.6cqw!important;background:transparent!important;border:0!important;border-radius:0!important;padding:3.2cqw 4cqw max(76px,14cqw)!important;pointer-events:none!important;box-sizing:border-box!important;overflow:hidden!important}
body .lesson-main .studio-canvas .pf-sync-title{color:#F5C542!important;font-size:clamp(10px,2.6cqw,17px)!important;font-weight:700!important;letter-spacing:.08em!important;text-transform:uppercase!important;margin:0!important;line-height:1.2!important;display:-webkit-box!important;-webkit-line-clamp:1!important;-webkit-box-orient:vertical!important;overflow:hidden!important}
body .lesson-main .studio-canvas .pf-sync-text{color:#FFFFFF!important;font-size:clamp(12px,3.6cqw,24px)!important;font-weight:600!important;line-height:1.3!important;margin:0!important;display:-webkit-box!important;-webkit-line-clamp:3!important;-webkit-box-orient:vertical!important;overflow:hidden!important}
body .lesson-main .studio-canvas .pf-sync-points{display:flex!important;flex-wrap:wrap!important;gap:1.2cqw!important;margin:0!important;padding:0!important;list-style:none!important;overflow:hidden!important;max-height:16cqw!important}
body .lesson-main .studio-canvas .pf-sync-points li{color:#DCE8F7!important;background:rgba(255,255,255,.10)!important;border:1px solid rgba(255,255,255,.28)!important;border-radius:999px!important;padding:.7cqw 1.8cqw!important;font-size:clamp(9px,2.3cqw,15px)!important;line-height:1.25!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;max-width:46%!important;box-sizing:border-box!important}
body .lesson-main .studio-canvas .pf-sync-points li.pf-point-current{color:#0B1F3D!important;background:#F5C542!important;border-color:#F5C542!important;font-weight:700!important}
body .lesson-main .studio-canvas .playerbar{position:absolute!important;left:0!important;right:0!important;bottom:0!important;top:auto!important;z-index:40!important;pointer-events:auto!important;touch-action:auto!important}
body .lesson-main .studio-canvas .playerbar :is(button,input){pointer-events:auto!important;touch-action:auto!important}
body .lesson-main .studio .player:fullscreen .studio-canvas .pf-sync-card,body .lesson-main .studio .player.pf-pseudo-fullscreen .studio-canvas .pf-sync-card{justify-content:center!important;padding:4cqw 6cqw max(84px,10cqw)!important}
body .lesson-main .studio .player:fullscreen .studio-canvas .pf-sync-text,body .lesson-main .studio .player.pf-pseudo-fullscreen .studio-canvas .pf-sync-text{font-size:clamp(16px,3.6cqw,34px)!important;-webkit-line-clamp:4!important}
"""
for css in ("assets/pf-theme.css", "assets/studio.css"):
    p = os.path.join(ROOT, css); t = open(p).read()
    if "PLAYER TRUE 16:9 LOCK v6" not in t:
        open(p, "w").write(t.rstrip() + "\n" + BLOCK)
        print(css, "v6 appended")
    else:
        print(css, "v6 already present")
# studio.js: cumulative pointers in the 16:9 slide
p = os.path.join(ROOT, "assets/studio.js"); js = open(p).read()
if "pf-sync-points" not in js:
    js = js.replace(
        "card.innerHTML = '<p class=\"pf-sync-title\"></p><p class=\"pf-sync-text\"></p>';",
        "card.innerHTML = '<p class=\"pf-sync-title\"></p><p class=\"pf-sync-text\"></p><ul class=\"pf-sync-points\"></ul>';")
    js = js.replace(
        "  if(text.textContent !== newText) text.textContent = newText;\n}",
        """  if(text.textContent !== newText) text.textContent = newText;
  /* v6 true 16:9 slide: cumulative pointers, past+current stay added */
  var pts = card.querySelector('.pf-sync-points');
  if(pts){
    var beats = scene.beats || [], cur = st.beat < 0 ? 0 : st.beat;
    var key = st.scene + '|' + cur;
    if(pts.dataset.key !== key){
      pts.dataset.key = key; pts.innerHTML = '';
      beats.slice(0, cur + 1).slice(-6).forEach(function(b, i, arr){
        var li = document.createElement('li');
        li.textContent = b.title || '';
        if(i === arr.length - 1) li.className = 'pf-point-current';
        pts.appendChild(li);
      });
    }
  }
}""", 1)
    open(p, "w").write(js); print("studio.js pointers added")
else:
    print("studio.js already has pointers")
# cache bump sitewide
n = 0
for f in glob.glob(os.path.join(ROOT, "**/*.html"), recursive=True):
    t = open(f, errors="ignore").read()
    t2 = re.sub(r"(pf-theme\.css|studio\.css|studio\.js)\?v=[A-Za-z0-9_-]+",
                r"\1?v=20261216playerv6", t)
    if t2 != t:
        open(f, "w").write(t2); n += 1
print("html cache-bumped", n)
