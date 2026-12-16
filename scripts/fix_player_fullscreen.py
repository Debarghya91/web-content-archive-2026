#!/usr/bin/env python3
"""Universal player fullscreen fix v4 (16 Dec 2026, owner: "Full screen
doesn't do full screen").

Root causes:
1. iPhone Safari has NO element fullscreen for a <div> (only <video>
   webkitEnterFullscreen), so player.requestFullscreen was undefined
   and the button did nothing.
2. The 16:9 lock caps the player at max-height:56.25vw !important
   with no :fullscreen override, so even where native fullscreen
   worked the player stayed a small strip instead of filling screen.

Fix, universal via shared assets (every lesson):
- CSS lock v4 in both layers: :fullscreen / :-webkit-full-screen and
  the .pf-pseudo-fullscreen fallback fill the whole screen
  (100dvw x 100dvh, no aspect/max-height cap, no radius/contain).
- studio.js studioFullscreen: native fullscreen with vendor prefixes,
  promise-rejection and no-entry fallback to pseudo-fullscreen
  (fixed inset-0, scroll locked, Escape/button exits), landscape
  orientation lock attempted where the platform allows it.
- _headers: studio.js must-revalidate like the CSS layers.
- Cache-bust pf-theme.css / studio.css / studio.js sitewide.
Idempotent."""
import glob, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VER = "20261216playerv4"
CSS = """
/* PLAYER FULLSCREEN LOCK v4 (16 Dec 2026): fullscreen truly fills the screen on mobile and desktop; the 16:9 cap never applies in fullscreen. */
body .lesson-main .studio .player:fullscreen,body .lesson-main .studio .player:-webkit-full-screen{box-sizing:border-box!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;aspect-ratio:auto!important;border-radius:0!important;contain:none!important;background:#0B1F3D!important}
body .lesson-main .studio .player.pf-pseudo-fullscreen{box-sizing:border-box!important;position:fixed!important;inset:0!important;width:100dvw!important;height:100dvh!important;max-width:none!important;max-height:none!important;aspect-ratio:auto!important;border-radius:0!important;contain:none!important;z-index:2147483000!important;background:#0B1F3D!important}
html.pf-player-fullscreen,html.pf-player-fullscreen body{overflow:hidden!important}
"""
OLD_JS = """/* Fullscreen the whole player (canvas plus control bar). */
function studioFullscreen(sampleId){
  var root = document.getElementById('studio-' + sampleId);
  var player = root ? root.querySelector('.player') : null;
  if(!player) return;
  if(document.fullscreenElement){
    document.exitFullscreen();
  } else if(player.requestFullscreen){
    player.requestFullscreen();
  }
}"""
NEW_JS = """/* PLAYER FULLSCREEN LOCK v4 (16 Dec 2026): fullscreen the whole
   player (canvas plus control bar) and truly fill the screen.
   iPhone Safari has no <div> fullscreen, so fall back to a fixed
   pseudo-fullscreen stage; native fullscreen elsewhere, with the
   CSS lock removing the 16:9 cap while fullscreen. */
function pfPlayerPseudoFullscreen(player, on){
  if(!player) return;
  player.classList.toggle('pf-pseudo-fullscreen', !!on);
  document.documentElement.classList.toggle('pf-player-fullscreen', !!on);
}
function pfPlayerLockLandscape(){
  try{
    if(screen.orientation && screen.orientation.lock){
      var p = screen.orientation.lock('landscape');
      if(p && p.catch) p.catch(function(){});
    }
  }catch(e){}
}
function studioFullscreen(sampleId){
  var root = document.getElementById('studio-' + sampleId);
  var player = root ? root.querySelector('.player') : null;
  if(!player) return;
  if(player.classList.contains('pf-pseudo-fullscreen')){
    pfPlayerPseudoFullscreen(player, false); return;
  }
  if(document.fullscreenElement || document.webkitFullscreenElement){
    var exit = document.exitFullscreen || document.webkitExitFullscreen;
    if(exit) exit.call(document);
    return;
  }
  var req = player.requestFullscreen || player.webkitRequestFullscreen ||
            player.msRequestFullscreen;
  if(!req){ pfPlayerPseudoFullscreen(player, true); return; }
  try{
    var p = req.call(player);
    if(p && p.then){
      p.then(pfPlayerLockLandscape).catch(function(){
        pfPlayerPseudoFullscreen(player, true);
      });
    } else {
      pfPlayerLockLandscape();
      /* Some browsers expose the API but never enter (iOS): if no
         fullscreen element shortly after, use the fallback stage. */
      setTimeout(function(){
        if(!document.fullscreenElement &&
           !document.webkitFullscreenElement &&
           !player.classList.contains('pf-pseudo-fullscreen')){
          pfPlayerPseudoFullscreen(player, true);
        }
      }, 600);
    }
  }catch(e){ pfPlayerPseudoFullscreen(player, true); }
}
document.addEventListener('keydown', function(ev){
  if(ev.key !== 'Escape') return;
  var p = document.querySelector('.player.pf-pseudo-fullscreen');
  if(p) pfPlayerPseudoFullscreen(p, false);
});
['fullscreenchange', 'webkitfullscreenchange'].forEach(function(name){
  document.addEventListener(name, function(){
    var on = !!(document.fullscreenElement ||
                document.webkitFullscreenElement);
    document.documentElement.classList.toggle('pf-player-fullscreen', on);
    if(on) pfPlayerLockLandscape();
  });
});"""

def main():
    for rel in ("assets/pf-theme.css", "assets/studio.css"):
        p = os.path.join(ROOT, rel); css = open(p).read()
        if "PLAYER FULLSCREEN LOCK v4" not in css:
            open(p, "w").write(css.rstrip() + "\n" + CSS)
            print(rel, "fullscreen lock appended")
    p = os.path.join(ROOT, "assets/studio.js"); js = open(p).read()
    if "PLAYER FULLSCREEN LOCK v4" not in js:
        assert OLD_JS in js, "studioFullscreen original not found"
        js = js.replace(OLD_JS, NEW_JS, 1)
        open(p, "w").write(js)
        print("studio.js fullscreen patched")
    p = os.path.join(ROOT, "_headers"); h = open(p).read()
    if "/assets/studio.js" not in h:
        h = h.rstrip() + "\n\n/assets/studio.js\n  Cache-Control: public, max-age=0, must-revalidate\n"
        open(p, "w").write(h)
        print("_headers studio.js must-revalidate")
    n = 0
    for f in glob.glob(os.path.join(ROOT, "**/*.html"), recursive=True):
        t = open(f, errors="ignore").read(); o = t
        for asset in ("pf-theme.css", "studio.css", "studio.js"):
            t = re.sub(r"(%s\?v=)[A-Za-z0-9_-]+" % re.escape(asset),
                       r"\g<1>" + VER, t)
        if t != o: open(f, "w").write(t); n += 1
    print("cache-busted html:", n)

if __name__ == "__main__":
    main()
