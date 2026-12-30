/* ===== Learning activity log (10 Nov 2026): one browser-local record
   of which days had real learning activity, so the dashboard can show
   a streak and a weekly goal. Stored under
   payments-academy-activity-v1 as {days: {YYYY-MM-DD: {lessons: n,
   quizzes: n}}, recorded: {lessonId: YYYY-MM-DD}}. A lesson completion
   is recorded once per lesson id. Nothing leaves the browser. ===== */
function paRecordActivity(kind, lessonId){
  try{
    var key = 'payments-academy-activity-v1';
    var raw = null;
    try { raw = localStorage.getItem(key); } catch(e){ return; }
    var data = raw ? JSON.parse(raw) : {};
    if(!data.days) data.days = {};
    if(!data.recorded) data.recorded = {};
    if(lessonId && data.recorded[lessonId]) return;
    var today = new Date();
    var iso = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
    if(!data.days[iso]) data.days[iso] = {};
    data.days[iso][kind] = (data.days[iso][kind] || 0) + 1;
    if(lessonId) data.recorded[lessonId] = iso;
    try { localStorage.setItem(key, JSON.stringify(data)); } catch(e){}
  }catch(e){}
}

/* Payments Training Hub enhancements: additive, no behaviour replaced */
/* Scroll rule (15 Nov 2026): every scrollable view opens at the top
   on every entry, and Back navigation lands at the top too. The old
   sidebar auto-scroll to the current lesson is removed, and scroll
   restoration is off, so the browser never re-enters a page
   mid-scroll. Explicit #fragment links still work: this only stops
   automatic restoration. */
(function(){
  try{ if('scrollRestoration' in history) history.scrollRestoration = 'manual'; }catch(e){}
  document.addEventListener('keydown',function(e){
    if(/INPUT|TEXTAREA|SELECT/.test((e.target||{}).tagName||''))return;
    if(e.key==='Escape'){pfCloseDetail();return;}
    if(!document.querySelector('.studio'))return;
    var q=function(s){return document.querySelector(s)};
    if(e.key==='ArrowRight'&&e.shiftKey){var n=q('.go-next, .upnext a');if(n){if(n.href)location.href=n.href;else n.click();}}
  });
  /* FAQ: when a question opens, scroll it into view so the answer is
     visible without the user hunting for it. */
  document.addEventListener('toggle',function(e){
    var t=e.target;
    if(t&&t.classList&&t.classList.contains('faq-item')&&t.open){
      setTimeout(function(){if(t.scrollIntoView)t.scrollIntoView({behavior:'smooth',block:'start'});},30);
    }
  },true);
})();

/* ===== Homepage animated counters (7 Nov 2026): numbers with
   data-count count up when scrolled into view. Respects
   prefers-reduced-motion (sets the final value at once). ===== */
(function(){
  var els = document.querySelectorAll('[data-count]');
  if(!els.length) return;
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function run(el){
    var target = parseInt(el.getAttribute('data-count'), 10);
    if(isNaN(target)) return;
    if(reduced){ el.textContent = target; return; }
    var start = null, dur = 1200;
    function step(ts){
      if(!start) start = ts;
      var p = Math.min((ts - start) / dur, 1);
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
      if(p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  if('IntersectionObserver' in window){
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(en){
        if(en.isIntersecting){ run(en.target); io.unobserve(en.target); }
      });
    }, {threshold: 0.4});
    els.forEach(function(el){ io.observe(el); });
  } else {
    els.forEach(run);
  }
})();

/* ===== Shared detail drawer (6 Nov 2026): detail opens BESIDE the clicked
   item (right-side panel on desktop) or as a bottom sheet (mobile), never
   below the fold. Called from explorer, trace, playground, simulators and
   the ISO lab. ===== */
function pfEnsureDrawer(){
  var d=document.getElementById('pf-detail-drawer');
  if(d)return d;
  d=document.createElement('aside');
  d.id='pf-detail-drawer';
  d.className='pf-drawer';
  d.setAttribute('role','dialog');
  d.setAttribute('aria-modal','true');
  d.innerHTML='<div class="pf-drawer-head"><h2 id="pf-drawer-title">Details</h2>'+
    '<button type="button" class="pf-drawer-close" onclick="pfCloseDetail()">Close</button></div>'+
    '<div class="pf-drawer-body" id="pf-drawer-body"></div>';
  document.body.appendChild(d);
  var b=document.createElement('div');
  b.id='pf-detail-backdrop';
  b.className='pf-drawer-backdrop';
  b.addEventListener('click',pfCloseDetail);
  document.body.appendChild(b);
  return d;
}
function pfOpenDetail(title,html){
  var d=pfEnsureDrawer();
  var t=document.getElementById('pf-drawer-title');
  var body=document.getElementById('pf-drawer-body');
  if(t)t.textContent=title||'Details';
  if(body)body.innerHTML=html||'';
  d.classList.add('open');
  var b=document.getElementById('pf-detail-backdrop');
  if(b)b.classList.add('open');
  if(window.innerWidth<=900)document.body.classList.add('pf-drawer-open');
  if(body)body.scrollTop=0;
}
function pfCloseDetail(){
  var d=document.getElementById('pf-detail-drawer');
  if(d)d.classList.remove('open');
  var b=document.getElementById('pf-detail-backdrop');
  if(b)b.classList.remove('open');
  document.body.classList.remove('pf-drawer-open');
}
/* Scroll a detail pane into view on narrow screens, where the two-pane
   layout stacks (list on top, detail below). On desktop the detail is
   already beside the item, so this is a no-op there. */
function pfRevealDetail(el){
  if(!el)return;
  if(window.innerWidth<=900&&el.scrollIntoView){
    el.scrollIntoView({behavior:'smooth',block:'start'});
  }
}

/* Copy protection (11 Nov 2026, extended 20 Nov 2026 on his order:
   NOTHING on the site is selectable or copyable). The guard was
   scoped to content pages only (lessons, situations, guides, FAQ),
   so pathway descriptions, module lists, the homepage and course
   pages stayed selectable. The scope is now the whole body. The CSS
   in pf-theme.css disables text selection site-wide; this layer
   blocks the right-click menu and the Copy/Cut commands (keyboard,
   menu and Edit menu) when the selection sits anywhere on the page.
   Form fields, links, buttons and the header search are never
   blocked. This stops casual copying only: screenshots, OCR and
   view-source still work, so it is friction, not a guarantee. The
   faint watermark overlay was removed 12 Nov 2026 on his order: no
   watermark div is injected any more. */
(function(){
  var PROTECTED = 'body';
  function inProtected(node){
    if(!node) return false;
    if(node.nodeType === 3) node = node.parentNode;
    if(!node || !node.closest) return false;
    return !!node.closest(PROTECTED);
  }
  function isFormField(el){
    return el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || '');
  }
  document.addEventListener('contextmenu', function(e){
    if(inProtected(e.target) && !isFormField(e.target)) e.preventDefault();
  });
  document.addEventListener('copy', function(e){
    if(isFormField(e.target)) return;
    var sel = window.getSelection && window.getSelection();
    if(sel && sel.rangeCount && inProtected(sel.anchorNode)) e.preventDefault();
  });
  document.addEventListener('cut', function(e){
    if(isFormField(e.target)) return;
    var sel = window.getSelection && window.getSelection();
    if(sel && sel.rangeCount && inProtected(sel.anchorNode)) e.preventDefault();
  });
  document.addEventListener('keydown', function(e){
    if(!(e.ctrlKey || e.metaKey)) return;
    var k = (e.key || '').toLowerCase();
    if(k !== 'c' && k !== 'x') return;
    if(isFormField(e.target)) return;
    var sel = window.getSelection && window.getSelection();
    if(sel && sel.rangeCount && !sel.isCollapsed && inProtected(sel.anchorNode)) e.preventDefault();
  });
})();

/* One voice at a time: single owner, muted native MP4 pair exempt. */
(function(){
'use strict';
function all(s){return Array.prototype.slice.call(document.querySelectorAll(s));}
function stopOthers(keep){
 if(keep&&keep.classList&&keep.classList.contains('pth-native-video'))return;
 all('audio, video').forEach(function(m){
  if(m.classList&&m.classList.contains('pth-native-video'))return;
  if(m!==keep&&!m.paused){try{m.pause();}catch(e){}}
 });
}
document.addEventListener('play',function(ev){stopOthers(ev.target||null);},true);
/* Visibility never pauses user-started playback (30 Dec 2026):
   hidden-tab pause-all stopped MP3 lessons after seek. Deleted. */
})();


(function(){var r=document.querySelector('.pth-audience');if(!r)return;function pick(b){r.querySelectorAll('[data-pth-tab]').forEach(function(x){var on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-selected',on?'true':'false')});r.querySelectorAll('[data-pth-pane]').forEach(function(p){p.hidden=p.dataset.pthPane!==b.dataset.pthTab})}r.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-pth-tab]');if(b&&r.contains(b))pick(b)});})();

/* Nothing downloadable (14 Dec 2026 owner rule): strip download
   affordances sitewide, media streams inline only. */
(function(){
  function guard(root){
    (root||document).querySelectorAll('video,audio').forEach(function(m){
      try{m.controlsList.add('nodownload');m.controlsList.add('noremoteplayback');}catch(e){}
      if(m.getAttribute('controlsList')!=='nodownload noremoteplayback')m.setAttribute('controlsList','nodownload noremoteplayback');
      if(m.tagName==='VIDEO'){m.setAttribute('playsinline','');m.disablePictureInPicture=true;if(!m.getAttribute('preload'))m.setAttribute('preload','none');}
      if(!m.dataset.pfNoDl){m.dataset.pfNoDl='1';m.addEventListener('contextmenu',function(e){e.preventDefault();});}
    });
    (root||document).querySelectorAll('a[download],a[href$=".pdf"],a[href$=".zip"],a[href$=".csv"],a[href$=".xlsx"]').forEach(function(a){a.removeAttribute('download');a.removeAttribute('href');});
  }
  function run(){guard(document);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run);else run();
  if('MutationObserver' in window){var t;new MutationObserver(function(){clearTimeout(t);t=setTimeout(run,300);}).observe(document.documentElement,{subtree:true,childList:true});}
})();

/* Signed-in users never see sign-in CTAs (15 Dec 2026). */
(function(){
  function signedIn(){try{if(document.documentElement.classList.contains('pth-signed-in'))return true;
    for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);
      if(/^sb-.*-auth-token$/.test(k)&&/access_token/.test(localStorage.getItem(k)||''))return true;}
    return false;}catch(e){return false;}}
  function hide(){if(!signedIn())return false;
    document.documentElement.classList.add('pth-signed-in');
    document.querySelectorAll('a[href*="signin"]').forEach(function(a){
      if(/sign\s*in/i.test(a.textContent||'')&&!/sign\s*out/i.test(a.textContent||''))a.style.display='none';});
    return true;}
  if(!hide()){var n=0,t=setInterval(function(){if(hide()||++n>40)clearInterval(t);},500);}
})();


/* PTH free-lessons player: single generic owner */
(function(){
'use strict';
function fmt(s){s=Math.max(0,Math.round(s||0));return Math.floor(s/60)+':'+('0'+(s%60)).slice(-2);}
function wrap(v){
 if(!/free-lessons/.test(location.pathname))return;
 v.removeAttribute('controls');v.controls=false;
 if(v.dataset.pthFree)return;v.dataset.pthFree='1';v.classList.add('pth-not-ready');
 ['loadeddata','canplay','playing'].forEach(function(ev){v.addEventListener(ev,function(){v.removeAttribute('controls');v.controls=false;v.classList.remove('pth-not-ready');});});
 v.addEventListener('error',function(){v.classList.add('pth-not-ready');},true);
 var w=document.createElement('div');w.className='pth-free';
 v.parentNode.insertBefore(w,v);w.appendChild(v);v.removeAttribute('controls');
 var bar=document.createElement('div');bar.className='pth-free-bar';
 bar.innerHTML='<input class="pth-free-seek" type="range" min="0" max="1000" value="0" aria-label="Seek">'
  +'<div class="pth-free-row">'
  +'<button type="button" data-a="play" aria-label="Play or pause">&#9654;</button>'
  +'<button type="button" data-a="back" aria-label="Back 10 seconds">&#8634;</button>'
  +'<button type="button" data-a="speed" aria-label="Playback speed">1x</button>'
  +'<button type="button" data-a="fwd" aria-label="Forward 10 seconds">&#8635;</button>'
  +'<span class="pth-free-time">0:00 / 0:00</span><span class="sp"></span>'
  +'<button type="button" data-a="mute" aria-label="Mute">&#128266;</button>'
  +'<button type="button" data-a="full" aria-label="Fullscreen">&#9974;</button></div>';
 w.appendChild(bar);
 var seek=bar.querySelector('.pth-free-seek'),time=bar.querySelector('.pth-free-time'),
     play=bar.querySelector('[data-a="play"]');
 function playable(){return !!(v.getAttribute('src')||v.currentSrc);}
 function sync(){var d=v.duration||0;
  time.textContent=fmt(v.currentTime)+' / '+fmt(d);
  var f=d?v.currentTime/d:0;
  if(document.activeElement!==seek)seek.value=Math.round(f*1000);
  seek.style.setProperty('--pth-seek',(f*100)+'%');
  play.innerHTML=v.paused?'&#9654;':'&#10074;&#10074;';}
 ['timeupdate','loadedmetadata','play','pause','durationchange'].forEach(function(e){v.addEventListener(e,sync);});
 function toggle(){if(!playable())return;if(v.paused){var p=v.play();if(p&&p.catch)p.catch(function(){});}else v.pause();}
 play.addEventListener('click',toggle);v.addEventListener('click',toggle);
 var drag=false;
 function seekFrac(f){if(!playable()||!v.duration)return;
  v.currentTime=Math.max(0,Math.min(v.duration-0.25,f*v.duration));sync();}
 seek.addEventListener('pointerdown',function(ev){drag=true;ev.stopPropagation();
  var r=seek.getBoundingClientRect();seekFrac((ev.clientX-r.left)/r.width);});
 seek.addEventListener('pointermove',function(ev){if(!drag||!(ev.buttons&1))return;
  var r=seek.getBoundingClientRect();seekFrac(Math.max(0,Math.min(1,(ev.clientX-r.left)/r.width)));});
 ['pointerup','pointercancel'].forEach(function(t){seek.addEventListener(t,function(){drag=false;});});
 bar.querySelector('[data-a="back"]').addEventListener('click',function(){if(playable())v.currentTime=Math.max(0,v.currentTime-10);});
 bar.querySelector('[data-a="fwd"]').addEventListener('click',function(){if(playable()&&v.duration)v.currentTime=Math.min(v.duration-0.25,v.currentTime+10);});
 var speeds=[1,1.25,1.5,2,0.75],si=0;
 bar.querySelector('[data-a="speed"]').addEventListener('click',function(){si=(si+1)%speeds.length;v.playbackRate=speeds[si];this.textContent=speeds[si]+'x';});
 bar.querySelector('[data-a="mute"]').addEventListener('click',function(){v.muted=!v.muted;this.innerHTML=v.muted?'&#128263;':'&#128266;';});
 function exitFs(){if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen();
  w.classList.remove('pth-free-pseudo');document.body.style.overflow='';}
 function pseudo(){w.classList.add('pth-free-pseudo');document.body.style.overflow='hidden';}
 bar.querySelector('[data-a="full"]').addEventListener('click',function(){
  if(document.fullscreenElement||w.classList.contains('pth-free-pseudo')){exitFs();return;}
  var req=w.requestFullscreen||w.webkitRequestFullscreen;
  if(req){try{var p=req.call(w);if(p&&p.catch)p.catch(pseudo);
   setTimeout(function(){if(!document.fullscreenElement&&!w.classList.contains('pth-free-pseudo'))pseudo();},600);
  }catch(e){pseudo();}}
  else if(v.webkitEnterFullscreen&&playable()){try{v.webkitEnterFullscreen();}catch(e){pseudo();}}
  else pseudo();});
 document.addEventListener('keydown',function(ev){
  if(ev.key==='Escape'&&w.classList.contains('pth-free-pseudo'))exitFs();});
 sync();
}
function init(){if(!/free-lessons/.test(location.pathname))return;document.querySelectorAll('video').forEach(function(v){v.removeAttribute('controls');v.controls=false;wrap(v);});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
document.addEventListener('pth:main-loaded',init);
new MutationObserver(init).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['controls']});
})();

