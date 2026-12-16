#!/usr/bin/env python3
"""Udemy-style player pilot for exactly 10 lesson screens.

Plan / rollout gate:
1. Scope: only PILOT_IDS get body.pf-player-pilot10; every other lesson
   keeps the restored yesterday-night player untouched.
2. Player: bounded 16:9 stage, title bar, three-dot semi-transparent
   course-content overlay at right, minimal bottom controls
   (play/pause, mute, -10s, time, +10s, speed desktop, fullscreen),
   seek bar, no tall-table inner scroll, slide never blank,
   fonts scale with player container, same mobile and desktop.
3. Buttons: every control wired to existing studio functions; paid
   gating never bypassed (no raw-audio play for gated lessons).
4. Verify: render all 10 at 390x844 and 1280x800, light and dark;
   assert 16:9, slide text, three-dot menu opens, beat click seeks,
   pause/play, fullscreen fills and exits, innerScroll=0.
5. Rollout: only after owner confirms the 10 on phone and laptop,
   widen the ID list in batches; rollback = remove the pilot class /
   cache-bust back to restored assets.

This script is idempotent. It appends scoped CSS to both CSS layers,
scoped JS to studio.js, adds the pilot class + cache version to the
10 lesson pages only.
"""
import os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PILOT_IDS = ["ch6s3","ch30s1","ch99s1","ch86s4","ch81s6",
             "ch88s1","ch5s2","ch38s7","ch39s7","ch85s6"]
VERSION = "20261216pilot10"
# Reuse the proven v10 blocks, scoped to the pilot body class.
import importlib.util
spec = importlib.util.spec_from_file_location(
    "v10", os.path.join(ROOT, "scripts", "fix_player_udemy_v10.py"))
# Do not execute v10 (it would apply universally); read its blocks as text.
src = open(os.path.join(ROOT, "scripts", "fix_player_udemy_v10.py"),
           encoding="utf-8").read()
css = src.split('CSS = r"""', 1)[1].split('"""', 1)[0]
js = src.split('JS = r"""', 1)[1].split('"""', 1)[0]
css = css.replace("PLAYER UDEMY LOCK v10", "PLAYER UDEMY PILOT10")
css = re.sub(r"(?m)^body \.lesson-main", "body.pf-player-pilot10 .lesson-main", css)
css = re.sub(r"(?m)^@media\(max-width:760px\)\{body \.lesson-main",
             "@media(max-width:760px){body.pf-player-pilot10 .lesson-main", css)
css = css.replace("body .lesson-main", "body.pf-player-pilot10 .lesson-main")
# Double class: restored canvas-height rule (.lesson-main .studio
# .player .studio-canvas, 0-4-0) must not outrank pilot (0-3-1).
css = css.replace("body.pf-player-pilot10 .lesson-main",
                  "body.pf-player-pilot10.pf-player-pilot10 .lesson-main")
# Restored DOM: .playerbar is a sibling of .studio-canvas inside
# .player (v10 relied on earlier locks for this), so retarget bar
# selectors to .player or controls render below the stage.
for a, b in [(".studio-canvas .playerbar", ".player .playerbar"),
             (".studio-canvas .studio-progress", ".player .studio-progress"),
             (".studio-canvas .ctrl-row", ".player .ctrl-row"),
             (".studio-canvas .ctrl-step", ".player .ctrl-step"),
             (".studio-canvas .player-stage", ".player .player-stage"),
             (".studio-canvas .ctrl-time", ".player .ctrl-time"),
             (".studio-canvas .ctrl-speed", ".player .ctrl-speed"),
             (".studio-canvas .ctrl-settings-wrap", ".player .ctrl-settings-wrap")]:
    css = css.replace(a, b)
# Canvas containing block is taller than the 16:9 player on restored
# markup, so pin the canvas itself to 16:9 (fullscreen excepted).
css += """
body.pf-player-pilot10.pf-player-pilot10 .lesson-main .studio-canvas{height:auto!important;aspect-ratio:16/9!important;max-height:100%!important;min-height:0!important;padding:0!important}
body.pf-player-pilot10.pf-player-pilot10 .lesson-main .player:fullscreen .studio-canvas,body.pf-player-pilot10.pf-player-pilot10 .lesson-main .player.pf-pseudo-fullscreen .studio-canvas{height:100%!important;aspect-ratio:auto!important;max-height:none!important}
"""
js = js.replace("PLAYER UDEMY LOCK v10", "PLAYER UDEMY PILOT10")
js = js.replace(
    "function initAll(){document.querySelectorAll('.lesson-main .studio[id^=\"studio-\"]').forEach(build);}",
    "var PILOT=" + str(PILOT_IDS).replace("'", '"') + ";\n"
    "  function initAll(){PILOT.forEach(function(id){"
    "var r=document.getElementById('studio-studio-'+id);if(r)build(r);});}")
assert "pf-player-pilot10" in css and "PILOT=" in js
assert "body .lesson-main" not in css, "unscoped selector leaked"

def append_once(path, block, marker):
    s = open(path, encoding="utf-8").read()
    if marker in s:
        print("already", path); return
    open(path, "a", encoding="utf-8").write("\n" + block.strip() + "\n")
    print("appended", path)

for f in ("assets/pf-theme.css", "assets/studio.css"):
    append_once(os.path.join(ROOT, f), css, "PLAYER UDEMY PILOT10")
append_once(os.path.join(ROOT, "assets/studio.js"), js, "PLAYER UDEMY PILOT10")

for lid in PILOT_IDS:
    p = os.path.join(ROOT, "lessons", lid + ".html")
    s = open(p, encoding="utf-8").read()
    s2 = re.sub(r"(assets/(?:pf-theme\.css|studio\.css|studio\.js)\?v=)[^\"']+",
                r"\g<1>" + VERSION, s)
    if "pf-player-pilot10" not in s2:
        s2 = re.sub(r"<body([^>]*)>",
                    lambda m: "<body" + (m.group(1) if "class=" in m.group(1)
                        else m.group(1) + ' class="pf-player-pilot10"') + ">",
                    s2, count=1)
        if 'class="' in s2 and "pf-player-pilot10" not in s2:
            s2 = s2.replace('<body class="', '<body class="pf-player-pilot10 ', 1)
    if s2 != s:
        open(p, "w", encoding="utf-8").write(s2)
    print("pilot page", lid, "class", "pf-player-pilot10" in s2,
          "version", s2.count(VERSION))
print("PILOT10 DONE", len(PILOT_IDS), "screens")
