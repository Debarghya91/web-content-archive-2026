#!/usr/bin/env python3
"""PLAYER UDEMY LOCK v10 (16 Dec 2026, owner order).
Replace layered player presentation with one Udemy/Coursera-style player:
16:9 stage, slide always visible (never blank, never tall/scrollable),
top title bar with three-dot menu at right opening a semi-transparent
course-content overlay, bottom controls, same on mobile and desktop.
Appends identical CSS to both layers + JS to studio.js. Idempotent.
"""
import os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSS = r"""
/* PLAYER UDEMY LOCK v10 (16 Dec 2026): Udemy/Coursera player, three-dot semi-transparent overlay menu, same mobile+desktop, slide never blank, no inner scroll. */
body .lesson-main .studio .player{position:relative!important;width:100%!important;max-width:100%!important;height:auto!important;aspect-ratio:16/9!important;max-height:none!important;min-height:0!important;overflow:hidden!important;border-radius:12px!important;background:#0B1F3D!important;container-type:inline-size!important;contain:layout paint!important}
body .lesson-main .studio .player:fullscreen,body .lesson-main .studio .player.pf-pseudo-fullscreen{width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;aspect-ratio:auto!important;border-radius:0!important;contain:none!important}
body .lesson-main .studio .player.pf-pseudo-fullscreen{position:fixed!important;inset:0!important;width:100dvw!important;height:100dvh!important;z-index:2147483000!important}
body .lesson-main .studio-canvas{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;overflow:hidden!important;background:radial-gradient(120% 140% at 20% 0%,#14335F 0%,#0B1F3D 55%,#061426 100%)!important;touch-action:pan-y!important}
body .lesson-main .studio .player .studio-canvas .studio-scene-vis{display:none!important}
body .lesson-main .studio-canvas .pf-sync-card{position:absolute!important;inset:0!important;z-index:10!important;display:flex!important;flex-direction:column!important;justify-content:center!important;gap:1.6cqw!important;background:transparent!important;border:0!important;border-radius:0!important;padding:12cqw 5cqw max(78px,15cqw)!important;pointer-events:none!important;box-sizing:border-box!important;overflow:hidden!important}
body .lesson-main .studio-canvas .pf-sync-title{color:#F5C542!important;font-size:clamp(10px,2.6cqw,17px)!important;font-weight:700!important;letter-spacing:.08em!important;text-transform:uppercase!important;margin:0!important;line-height:1.2!important;display:-webkit-box!important;-webkit-line-clamp:1!important;-webkit-box-orient:vertical!important;overflow:hidden!important}
body .lesson-main .studio-canvas .pf-sync-text{color:#FFFFFF!important;font-size:clamp(13px,3.8cqw,26px)!important;font-weight:600!important;line-height:1.3!important;margin:0!important;display:-webkit-box!important;-webkit-line-clamp:3!important;-webkit-box-orient:vertical!important;overflow:hidden!important}
body .lesson-main .studio-canvas .pf-sync-points{display:flex!important;flex-wrap:wrap!important;gap:1.2cqw!important;margin:0!important;padding:0!important;list-style:none!important;overflow:hidden!important;max-height:15cqw!important}
body .lesson-main .studio-canvas .pf-sync-points li{color:#DCE8F7!important;background:rgba(255,255,255,.10)!important;border:1px solid rgba(255,255,255,.28)!important;border-radius:999px!important;padding:.7cqw 1.8cqw!important;font-size:clamp(9px,2.3cqw,15px)!important;line-height:1.25!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important;max-width:46%!important;box-sizing:border-box!important}
body .lesson-main .studio-canvas .pf-sync-points li.pf-point-current{color:#0B1F3D!important;background:#F5C542!important;border-color:#F5C542!important;font-weight:700!important}
body .lesson-main .studio-canvas .pf-udemy-top{position:absolute!important;top:0!important;left:0!important;right:0!important;z-index:65!important;display:flex!important;align-items:center!important;gap:10px!important;padding:8px 10px 18px!important;background:linear-gradient(to bottom,rgba(3,10,20,.92),rgba(3,10,20,0))!important;box-sizing:border-box!important;pointer-events:none!important}
body .lesson-main .studio-canvas .pf-udemy-title{flex:1 1 auto!important;min-width:0!important;color:#FFFFFF!important;font-size:clamp(12px,2.8cqw,18px)!important;font-weight:700!important;line-height:1.25!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:ellipsis!important}
body .lesson-main .studio-canvas .pf-udemy-dots{pointer-events:auto!important;flex:0 0 auto!important;width:44px!important;height:44px!important;min-width:44px!important;min-height:44px!important;border:1px solid rgba(255,255,255,.45)!important;border-radius:10px!important;background:rgba(6,18,36,.72)!important;color:#FFFFFF!important;cursor:pointer!important;display:flex!important;align-items:center!important;justify-content:center!important;padding:0!important;touch-action:manipulation!important}
body .lesson-main .studio-canvas .pf-udemy-menu{position:absolute!important;top:0!important;right:0!important;bottom:0!important;z-index:80!important;width:min(340px,88%)!important;background:rgba(6,18,36,.93)!important;-webkit-backdrop-filter:blur(10px)!important;backdrop-filter:blur(10px)!important;border-left:1px solid rgba(255,255,255,.22)!important;box-sizing:border-box!important;overflow-y:auto!important;overflow-x:hidden!important;padding:12px!important;color:#FFFFFF!important;transform:translateX(105%)!important;transition:transform .22s ease!important;pointer-events:none!important}
body .lesson-main .studio-canvas .pf-udemy-menu.pf-open{transform:translateX(0)!important;pointer-events:auto!important}
body .lesson-main .studio-canvas .pf-udemy-menu-head{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:10px!important;margin:0 0 10px!important}
body .lesson-main .studio-canvas .pf-udemy-menu-head b{font-size:16px!important;color:#FFFFFF!important}
body .lesson-main .studio-canvas .pf-udemy-close{width:40px!important;height:40px!important;min-width:40px!important;border:1px solid rgba(255,255,255,.45)!important;border-radius:10px!important;background:transparent!important;color:#FFFFFF!important;font-size:20px!important;cursor:pointer!important;padding:0!important}
body .lesson-main .studio-canvas .pf-udemy-beat{display:flex!important;width:100%!important;align-items:flex-start!important;gap:10px!important;text-align:left!important;background:transparent!important;border:0!important;border-bottom:1px solid rgba(255,255,255,.14)!important;color:#E5EDF7!important;padding:11px 8px!important;font-size:14px!important;line-height:1.35!important;cursor:pointer!important;box-sizing:border-box!important}
body .lesson-main .studio-canvas .pf-udemy-beat:hover,body .lesson-main .studio-canvas .pf-udemy-beat:focus-visible{background:rgba(255,255,255,.10)!important;outline:2px solid #F5C542!important;outline-offset:-2px!important}
body .lesson-main .studio-canvas .pf-udemy-beat.pf-active{background:rgba(245,197,66,.18)!important;color:#FFFFFF!important;font-weight:700!important}
body .lesson-main .studio-canvas .pf-udemy-beat-time{flex:0 0 auto!important;color:#F5C542!important;font-size:12px!important;font-weight:700!important;padding-top:2px!important}
body .lesson-main .studio-canvas .pf-udemy-actions{display:grid!important;grid-template-columns:1fr 1fr!important;gap:8px!important;margin:14px 0 4px!important}
body .lesson-main .studio-canvas .pf-udemy-action{min-height:44px!important;border:1px solid rgba(255,255,255,.4)!important;border-radius:10px!important;background:rgba(255,255,255,.08)!important;color:#FFFFFF!important;font-size:14px!important;font-weight:600!important;cursor:pointer!important;padding:8px!important}
body .lesson-main .studio-canvas .playerbar{position:absolute!important;left:0!important;right:0!important;bottom:0!important;top:auto!important;z-index:60!important;opacity:1!important;pointer-events:auto!important;padding:2px 10px 6px!important;background:linear-gradient(to top,rgba(3,10,20,.96),rgba(3,10,20,.82))!important;box-sizing:border-box!important}
body .lesson-main .studio-canvas .studio-progress{position:relative!important;height:28px!important;z-index:61!important;pointer-events:auto!important;touch-action:none!important}
body .lesson-main .studio-canvas .studio-progress input[type=range]{width:100%!important;height:28px!important;margin:0!important;pointer-events:auto!important;touch-action:none!important;cursor:pointer!important}
body .lesson-main .studio-canvas .ctrl-row{display:flex!important;align-items:center!important;flex-wrap:nowrap!important;gap:2px!important;overflow:hidden!important}
body .lesson-main .studio-canvas .playerbar .ctrl-btn{width:40px!important;height:40px!important;min-width:40px!important;min-height:40px!important;flex:0 0 auto!important;pointer-events:auto!important;touch-action:manipulation!important;cursor:pointer!important;color:#FFFFFF!important}
body .lesson-main .studio-canvas .ctrl-step,body .lesson-main .studio-canvas .player-stage{display:none!important}
body .lesson-main .studio-canvas .ctrl-time{color:#FFFFFF!important;font-size:clamp(11px,2.6cqw,14px)!important;white-space:nowrap!important}
body .lesson-main .studio-canvas .studio-play-overlay{z-index:55!important;pointer-events:auto!important;touch-action:manipulation!important;cursor:pointer!important}
@media(max-width:760px){body .lesson-main .studio-canvas .ctrl-speed,body .lesson-main .studio-canvas .ctrl-settings-wrap{display:none!important}body .lesson-main .studio-canvas .playerbar .ctrl-btn{width:38px!important;min-width:38px!important}body .lesson-main .studio-canvas .pf-sync-card{padding:50px 14px 74px!important;gap:3px!important;justify-content:center!important}body .lesson-main .studio-canvas .pf-sync-title{font-size:9px!important}body .lesson-main .studio-canvas .pf-sync-text{font-size:13px!important;line-height:1.25!important;-webkit-line-clamp:2!important}body .lesson-main .studio-canvas .pf-sync-points{display:none!important}}
"""
JS = r"""
/* PLAYER UDEMY LOCK v10 (16 Dec 2026): Udemy/Coursera player shell.
   Top title + three-dot menu (right) opening a semi-transparent
   course-content overlay; slide rendered immediately so the stage is
   never blank; every button wired to the existing studio controls.
   Same behaviour mobile and desktop. */
(function(){
  function fmt(s){s=Math.max(0,Math.round(s||0));var m=Math.floor(s/60),r=s%60;return m+':'+(r<10?'0':'')+r;}
  function beatsFor(root,id){
    var out=[],st=window.PA_STUDIOS&&PA_STUDIOS[id];
    if(st&&st.data&&st.data.scenes&&st.data.scenes.length===1){
      (st.data.scenes[0].beats||[]).forEach(function(b){out.push({t:(b.t0!=null?b.t0:b.start)||0,title:b.title||b.note||'Lesson point'});});
      if(out.length)return out;
    }
    (document.getElementById('pf-beats-'+id)||document).querySelectorAll('.pf-beat[data-pf-seek]').forEach(function(li){
      var t=li.querySelector('.pf-beat-title');
      out.push({t:parseFloat(li.getAttribute('data-pf-seek'))||0,title:t?t.textContent.trim():'Lesson point'});
    });
    return out;
  }
  function seek(id,t){
    var st=window.PA_STUDIOS&&PA_STUDIOS[id];
    if(st&&st.total&&typeof studioSeekVirtual==='function'){
      studioSeekVirtual(id,Math.max(0,Math.min(999,t/st.total*1000)));return;
    }
    if(window.PA_GATE_EARLY_LOCKED&&PA_GATE_EARLY_LOCKED[id])return;
    var a=document.getElementById('studio-audio-'+id);
    if(a){try{a.currentTime=t;}catch(e){}}
  }
  function playToggle(id){
    if(window.PA_STUDIOS&&PA_STUDIOS[id]&&typeof studioTogglePlay==='function'){studioTogglePlay(id);return;}
    if(window.PA_GATE_EARLY_LOCKED&&PA_GATE_EARLY_LOCKED[id])return; /* never bypass paid gate */
    var a=document.getElementById('studio-audio-'+id);if(!a)return;
    if(a.paused){var p=a.play();if(p&&p.catch)p.catch(function(){});}else a.pause();
  }
  function ensureSlide(root,canvas,id){
    var card=canvas.querySelector('.pf-sync-card');
    if(!card){
      card=document.createElement('div');card.className='pf-sync-card';
      card.innerHTML='<p class="pf-sync-title"></p><p class="pf-sync-text"></p><ul class="pf-sync-points"></ul>';
      canvas.appendChild(card);
    }
    var a=document.getElementById('studio-audio-'+id);
    if(window.PA_STUDIOS&&PA_STUDIOS[id]&&typeof pfSyncCard==='function'){
      try{pfSyncCard(id,a?a.currentTime||0:0);}catch(e){}
    }
    var title=card.querySelector('.pf-sync-title'),text=card.querySelector('.pf-sync-text');
    if(title&&!title.textContent.trim()){
      var h=document.querySelector('.lesson-main h1');
      title.textContent=h?h.textContent.trim():'Lesson';
    }
    if(text&&!text.textContent.trim()){
      var cap=document.getElementById('studio-caption-'+id);
      var bs=beatsFor(root,id);
      text.textContent=cap?cap.textContent.trim():(bs.length?bs[0].title:'Tap play to start the lesson.');
    }
    return card;
  }
  function build(root){
    var id=(root.id||'').replace(/^studio-/,'');if(!id)return;
    var player=root.querySelector('.player'),canvas=root.querySelector('.studio-canvas');
    if(!player||!canvas)return;
    ensureSlide(root,canvas,id);
    if(canvas.querySelector('.pf-udemy-top'))return;
    var h=document.querySelector('.lesson-main h1');
    var top=document.createElement('div');top.className='pf-udemy-top';
    var ttl=document.createElement('span');ttl.className='pf-udemy-title';
    ttl.textContent=h?h.textContent.trim():'Lesson';top.appendChild(ttl);
    var dots=document.createElement('button');dots.type='button';dots.className='pf-udemy-dots';
    dots.setAttribute('aria-label','Lesson menu');dots.setAttribute('aria-expanded','false');
    dots.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="5" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="19" r="2" fill="currentColor"/></svg>';
    top.appendChild(dots);canvas.appendChild(top);
    var menu=document.createElement('aside');menu.className='pf-udemy-menu';
    menu.setAttribute('aria-label','Course content');
    var head=document.createElement('div');head.className='pf-udemy-menu-head';
    head.innerHTML='<b>Course content</b>';
    var close=document.createElement('button');close.type='button';close.className='pf-udemy-close';
    close.setAttribute('aria-label','Close menu');close.textContent='\u00d7';head.appendChild(close);
    menu.appendChild(head);
    var list=document.createElement('div');
    beatsFor(root,id).forEach(function(b,i){
      var btn=document.createElement('button');btn.type='button';btn.className='pf-udemy-beat';
      btn.dataset.t=b.t;
      var tm=document.createElement('span');tm.className='pf-udemy-beat-time';tm.textContent=fmt(b.t);
      var tx=document.createElement('span');tx.textContent=(i+1)+'. '+b.title;
      btn.appendChild(tm);btn.appendChild(tx);
      btn.addEventListener('click',function(){seekAndPlay(id,b.t);setOpen(false);});
      list.appendChild(btn);
    });
    menu.appendChild(list);
    var actions=document.createElement('div');actions.className='pf-udemy-actions';
    function act(label,fn){var b=document.createElement('button');b.type='button';b.className='pf-udemy-action';b.textContent=label;b.addEventListener('click',function(){fn(b);});actions.appendChild(b);return b;}
    var playBtn=act('Play / Pause',function(){playToggle(id);});
    act('Restart',function(){seekAndPlay(id,0);setOpen(false);});
    act('Transcript',function(){setOpen(false);if(typeof studioOpenTranscript==='function')studioOpenTranscript(id);});
    act('Captions',function(){if(typeof studioToggleCaptions==='function')studioToggleCaptions(id);});
    act('Speed',function(b){if(typeof studioCycleSpeed==='function')studioCycleSpeed(id);
      var st=window.PA_STUDIOS&&PA_STUDIOS[id];b.textContent='Speed '+(st?st.audio.playbackRate:1)+'x';});
    act('Fullscreen',function(){setOpen(false);if(typeof studioFullscreen==='function')studioFullscreen(id);});
    menu.appendChild(actions);canvas.appendChild(menu);
    function playToggleIfPaused(x){var a=document.getElementById('studio-audio-'+x);if(a&&a.paused)playToggle(x);}
    function seekAndPlay(x,t){
      seek(x,t);
      var tries=0,reseeked=false;
      var iv=setInterval(function(){
        tries++;
        var a=document.getElementById('studio-audio-'+x);
        if(!a||tries>24){clearInterval(iv);return;}
        if(Math.abs(a.currentTime-t)<=2||a.currentTime>t+2){
          clearInterval(iv);playToggleIfPaused(x);return;
        }
        var onBlob=String(a.currentSrc||'').indexOf('blob:')===0;
        if(onBlob&&a.readyState>=1&&!reseeked){
          reseeked=true;
          if(typeof studioSeekAudio==='function')studioSeekAudio(x,t);
          else{try{a.currentTime=t;}catch(e){}}
        }
      },500);
    }
    function setOpen(on){menu.classList.toggle('pf-open',!!on);dots.setAttribute('aria-expanded',on?'true':'false');}
    dots.addEventListener('click',function(ev){ev.stopPropagation();setOpen(!menu.classList.contains('pf-open'));});
    close.addEventListener('click',function(ev){ev.stopPropagation();setOpen(false);});
    menu.addEventListener('click',function(ev){ev.stopPropagation();});
    document.addEventListener('keydown',function(ev){if(ev.key==='Escape')setOpen(false);});
    var audio=document.getElementById('studio-audio-'+id);
    if(audio){
      var sync=function(){
        ensureSlide(root,canvas,id);
        var bs=menu.querySelectorAll('.pf-udemy-beat'),cur=-1;
        bs.forEach(function(b,i){if(audio.currentTime>=parseFloat(b.dataset.t||0))cur=i;});
        bs.forEach(function(b,i){b.classList.toggle('pf-active',i===cur);});
        playBtn.textContent=audio.paused?'Play':'Pause';
      };
      audio.addEventListener('timeupdate',sync);
      audio.addEventListener('play',sync);audio.addEventListener('pause',sync);
      sync();
    }
  }
  function initAll(){document.querySelectorAll('.lesson-main .studio[id^="studio-"]').forEach(build);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initAll);else initAll();
  [400,1200,3000].forEach(function(ms){setTimeout(initAll,ms);});
  setInterval(initAll,4000);
})();
"""
def append_once(path, block, marker):
    s = open(path, encoding='utf-8').read()
    if marker in s:
        print('already', path); return
    open(path, 'a', encoding='utf-8').write('\n' + block.strip() + '\n')
    print('appended', path)
for f in ('assets/pf-theme.css', 'assets/studio.css'):
    append_once(os.path.join(ROOT, f), CSS, 'PLAYER UDEMY LOCK v10')
append_once(os.path.join(ROOT, 'assets/studio.js'), JS, 'PLAYER UDEMY LOCK v10')
# cache-bust lesson/chapter pages to v10
n = 0
for base, _dirs, files in os.walk(ROOT):
    if '/.git' in base: continue
    for fn in files:
        if not fn.endswith('.html'): continue
        p = os.path.join(base, fn)
        s = open(p, encoding='utf-8', errors='ignore').read()
        s2 = re.sub(r'20261216playerv\d+', '20261216playerv10', s)
        if s2 != s:
            open(p, 'w', encoding='utf-8').write(s2); n += 1
print('cache-busted html files:', n)
