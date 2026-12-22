#!/usr/bin/env python3
"""Visible first-session progress on homepage, free lessons, dashboard."""
import pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
CSS = """<style id="pth-first-progress-css">
.pth-fsp{max-width:1080px;margin:18px auto;padding:20px 22px;border-radius:18px;background:#0B1B30;color:#F8FAFF;border:1px solid #2A4A73;font-family:Inter,system-ui,sans-serif;text-align:left}
.pth-fsp h2{color:#fff!important;margin:2px 0 6px;font-size:24px;line-height:1.25}
.pth-fsp p{color:#E6EBF2!important;line-height:1.55;margin:6px 0}
.pth-fsp-kicker{color:#F5C542!important;font-weight:800;letter-spacing:.08em;text-transform:uppercase;font-size:12px;margin:0!important}
.pth-fsp-head{display:flex;justify-content:space-between;gap:18px;align-items:flex-start;flex-wrap:wrap}
.pth-fsp-count{text-align:center;background:#122A47;border:1px solid #35557E;border-radius:14px;padding:10px 18px;min-width:104px}
.pth-fsp-count strong{display:block;color:#F5C542;font-size:30px;line-height:1}
.pth-fsp-count span{color:#E6EBF2;font-size:12px;font-weight:700}
.pth-fsp-track{height:14px;background:#243A57;border-radius:999px;overflow:hidden;margin:14px 0 10px}
.pth-fsp-track span{display:block;height:100%;background:linear-gradient(90deg,#22C55E,#F5C542);border-radius:999px;transition:width .5s ease}
.pth-fsp-steps{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}
.pth-fsp-steps span{width:34px;height:34px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:#243A57;color:#E6EBF2;font-weight:800;border:2px solid #35557E}
.pth-fsp-steps span.started{background:#F5C542;color:#0B1B30;border-color:#F5C542}
.pth-fsp-steps span.done{background:#22C55E;color:#fff;border-color:#22C55E}
.pth-fsp-actions{display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-top:12px!important}
.pth-fsp-btn{background:#F5C542;color:#0B1B30!important;font-weight:900;padding:11px 20px;border-radius:999px;text-decoration:none}
.pth-fsp-link{color:#F5C542!important;font-weight:800}
.pth-fsp-badge{font-weight:800;color:#B45309!important;margin:10px 0 0}
.pth-fsp-badge.done{color:#15803D!important}
@media(max-width:640px){.pth-fsp{margin:14px 12px;padding:16px}.pth-fsp h2{font-size:21px}}
</style>"""
SCRIPT = '<script src="assets/first-session-progress.js?v=20261223firstprogress1" defer></script>'

def panel(kind="full"):
    return (CSS + f'<section class="pth-fsp" data-pth-first-progress="{kind}" '
            'aria-label="Your first session progress">'
            '<p class="pth-fsp-kicker">Your first session</p>'
            '<h2>Your progress starts with lesson 1.</h2>'
            '<p>0 of 8 free lessons complete. Start the first free lesson and watch this bar move.</p>'
            '</section>')

def patch(name, anchor, kind="full", after=True):
    p = ROOT / name
    s = p.read_text()
    if "data-pth-first-progress" not in s:
        assert anchor in s, (name, anchor[:60])
        s = s.replace(anchor, anchor + panel(kind) if after else panel(kind) + anchor, 1)
    if "first-session-progress.js" not in s:
        s = s.replace("</body>", SCRIPT + "</body>", 1)
    p.write_text(s)
    print(name, "ok")

# Homepage: directly under the Christmas banner, before popular guides.
patch("index.html", '<nav aria-label="Popular guides"', "compact", after=False)
# Free lessons: above the 8-lesson grid heading.
patch("free-lessons.html", '<h2 id="flLessons">', "full", after=False)
# Dashboard: first thing under the intro paragraph block.
patch("dashboard.html", '<div id="profile">', "full", after=False)
print("first-session progress installed")
