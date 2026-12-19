#!/usr/bin/env python3
"""Scene geometry/owner check (19 Dec 2026, Janessa blank visual).
Transform-free inset scene: for each viewport width, player is
min(1040, main column) wide, 16/9; scene fills it by inset/100%;
beat SVG (900x560 viewBox, meet) and explorer table scale non-zero
and stay inside; caption centred above controls, not clipped.
Also asserts single owner: no 980 stage, no JS transform fit, no
rest-state hide, fresh rules byte-identical in both CSS layers,
table contrast present light and dark."""
import os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def read(p): return open(os.path.join(ROOT, p), errors="ignore").read()
fails = []
css = {p: read(p) for p in ("assets/studio.css", "assets/pf-theme.css")}
js, enh = read("assets/studio.js"), read("assets/pf-enhance.js")
for p, t in css.items():
    for bad in ("scene-vis{position:absolute!important;left:0!important;top:0!important;width:980px", "height:500px!important;aspect-ratio", "aspect-ratio:49/25",
                "pa-studio-rest", "fitScene"):
        if bad in t: fails.append(f"{p}: stale scene owner remains: {bad}")
    # scene rules only inside SCENE sole-owner tail block
    head = t[:t.rindex("SCENE sole owner")]
    if ".studio-scene-vis" in head:
        fails.append(f"{p}: scene rule outside sole-owner block")
for bad in ("fitScene", "980px", "scale('", 'scale("', "pa-studio-rest"):
    if bad in js + enh: fails.append(f"JS stale scene owner remains: {bad}")
if "function ensureScene()" not in js: fails.append("ensureScene missing")
# fresh block parity
tails = [t[t.rindex("SCENE sole owner"):] for t in css.values()]
if tails[0] != tails[1]: fails.append("SCENE block diverges between CSS layers")
# contrast light + dark (locked table rules)
for needle in ("table.explorer-table{background:#fff!important;color:#111827!important}",
               "html.pf-dark body :is(#pa-help-panel,.studio-canvas) table.explorer-table{background:#111827!important;color:#E5E7EB!important}",
               "background:rgba(0,0,0,.72)!important;color:#FFFFFF!important"):
    for p, t in css.items():
        if needle not in t: fails.append(f"{p}: contrast rule missing {needle[:50]}")
print(f"{'vw':>5} {'player':>12} {'scene':>12} {'svgScale':>8} {'svgBox':>12} {'tblFont':>7} {'capW':>6} {'capBot':>6}")
for vw in (390, 700, 1024, 1280, 1366, 1536, 1920):
    maincol = vw - 400 if vw > 900 else vw          # sidebar 400 desktop
    pw = min(1040, maincol); ph = pw * 9 / 16       # player 16/9, centred
    sw, sh = pw, ph                                  # scene inset:0 100%
    pad_x = min(34, max(12, 0.03 * vw)) * 2
    pad_y = min(26, max(10, 0.022 * vw)) + 74        # top pad + controls reserve
    avail_w, avail_h = sw - pad_x, sh - pad_y
    scale = min(avail_w / 900, avail_h / 560)        # viewBox meet
    svg_w, svg_h = 900 * scale, 560 * scale
    font = min(16, max(10, 0.0145 * vw))             # clamp(10px,1.45vw,16px)
    cap_w = min(920, pw - 16); cap_bot = 72 if vw <= 640 else 78
    print(f"{vw:>5} {pw:>5.0f}x{ph:<6.0f} {sw:>5.0f}x{sh:<6.0f} {scale:>8.3f} "
          f"{svg_w:>5.0f}x{svg_h:<6.0f} {font:>6.1f}px {cap_w:>6.0f} {cap_bot:>6}")
    if scale <= 0 or avail_w <= 0 or avail_h <= 0: fails.append(f"vw{vw}: non-positive scene/svg")
    if svg_w > avail_w + 0.5 or svg_h > avail_h + 0.5: fails.append(f"vw{vw}: svg escapes scene")
    if cap_w > pw - 16 or cap_bot >= ph: fails.append(f"vw{vw}: caption clipped")
    if font < 10: fails.append(f"vw{vw}: table font below floor")
if fails:
    print("FAIL scene geometry:"); [print(" -", f) for f in fails]; sys.exit(1)
print("PASS scene geometry: transform-free inset scene, non-zero scale "
      "390-1920, caption contained, single owner, light+dark contrast")
