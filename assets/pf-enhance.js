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

/* ===== Collapsible side panels and sticky narration bar (17 Nov 2026) ===== */
/* Task A: the "In this module" rail and, on desktop, the left drawer
   collapse fully and the rest of the page reflows into the freed
   width. The collapsed state persists in localStorage across page
   navigation. Task B: a sticky bar at the top of every page with
   narration shows the real playback state and lets the reader stop
   or start the voice from any scroll position. The bar and the
   floating button both read the same audio element, so they can
   never disagree. Locked lessons show no bar: the gating code hides
   the player, and the bar stays hidden with it. All styles are
   injected here, following the paGateStyles precedent, because the
   three-home CSS parity files live outside this tree. */
(function(){
'use strict';
function paUi$(s, r){ try { return (r || document).querySelector(s); } catch(e){ return null; } }
function paUiAll(s, r){ try { return Array.prototype.slice.call((r || document).querySelectorAll(s)); } catch(e){ return []; } }
function paUiLsGet(k){ try { return window.localStorage.getItem(k); } catch(e){ return null; } }
function paUiLsSet(k, v){ try { window.localStorage.setItem(k, v); } catch(e){} }
function paUiStyles(){
  if(document.getElementById('pa-ui-styles')) return;
  var css = [
    'body.pa-ui-rail-hidden .course-rail{display:none;}',
    'body.pa-ui-rail-hidden .lesson-shell{grid-template-columns:minmax(0,1fr) auto;}',
    '.pa-ui-rail-restore{display:none;position:fixed;left:12px;top:148px;z-index:140;width:40px;height:40px;box-sizing:border-box;align-items:center;justify-content:center;background:#FFFFFF;border:1px solid #E8EDF5;border-radius:10px;box-shadow:0 2px 10px rgba(13,28,56,.16);padding:0;color:#0D1C38;cursor:pointer;}',
    'body.pa-ui-rail-hidden .pa-ui-rail-restore{display:inline-flex;}',
    '.pa-ui-rail-collapse{background:none;border:0;color:#0056D2;cursor:pointer;font-size:14px;padding:4px 6px;white-space:nowrap;}',
    '.pa-ui-rail-collapse:hover{text-decoration:underline;}',
    '@media (min-width:1024px){',
    'body.pa-ui-drawer-hidden #pfDrawer.pf-drawer{display:none;}',
    'body.pf-has-drawer.pa-ui-drawer-hidden{padding-left:0;}',
    'body.pa-ui-drawer-hidden .pa-ui-drawer-restore{display:inline-flex;}',
    '.pa-ui-rail-restore{left:372px;}',
    'body.pa-ui-drawer-hidden .pa-ui-rail-restore{left:12px;}',
    'body.pa-ui-drawer-hidden .lesson-shell,body.pa-ui-rail-hidden .lesson-shell{margin-left:56px;}',
    'body.pa-ui-drawer-hidden main,body.pa-ui-rail-hidden main{padding-left:56px;box-sizing:border-box;}',
    '}',
    '.pa-ui-drawer-restore{display:none;position:fixed;left:12px;top:96px;z-index:140;width:40px;height:40px;box-sizing:border-box;align-items:center;justify-content:center;background:#0D1C38;color:#fff;border:1px solid rgba(255,255,255,.18);border-radius:10px;padding:0;cursor:pointer;box-shadow:0 2px 10px rgba(13,28,56,.25);}',
    '.pa-ui-drawer-restore svg,.pa-ui-rail-restore svg{width:20px;height:20px;display:block;}',
    '.pa-ui-drawer-restore:hover,.pa-ui-rail-restore:hover{box-shadow:0 4px 16px rgba(13,28,56,.24);}',
    '.pa-ui-drawer-restore:focus-visible,.pa-ui-rail-restore:focus-visible{outline:2px solid #0056D2;outline-offset:2px;}',
    '.pa-ui-drawer-collapse{margin-left:auto;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.30);color:#fff;border-radius:8px;padding:4px 8px;font-size:12px;cursor:pointer;white-space:nowrap;}',
    '.pa-ui-now-playing{position:sticky;top:0;z-index:140;display:flex;align-items:center;gap:10px;height:44px;box-sizing:border-box;padding:0 12px;background:#0D1C38;color:#FFFFFF;font-size:14px;}',
    '.pa-ui-now-playing[hidden]{display:none;}',
    'body.pa-ui-gated-audio .pf-float-audio{display:none;}',
    '.pa-ui-now-playing .pa-ui-np-toggle{flex:0 0 auto;width:30px;height:30px;border-radius:50%;border:1px solid rgba(255,255,255,.45);background:rgba(255,255,255,.12);color:#fff;font-size:13px;line-height:1;cursor:pointer;padding:0;}',
    '.pa-ui-now-playing .pa-ui-np-state{flex:0 0 auto;font-weight:700;white-space:nowrap;}',
    '.pa-ui-now-playing .pa-ui-np-title{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#D8E2F5;}',
    'body.pa-ui-np-on .pf-topbar-app{top:44px;}',
    'html.pf-dark .pa-ui-now-playing{background:#111827;color:#E5E7EB;border-bottom:1px solid #374151;}',
    'html.pf-dark .pa-ui-now-playing .pa-ui-np-title{color:#9CA3AF;}',
    'html.pf-dark .pa-ui-rail-collapse{color:#93C5FD;}',
    'html.pf-dark .pa-ui-rail-restore{background:#111827;border-color:#374151;color:#E5E7EB;}',
    'html.pf-dark .pa-ui-drawer-restore{background:#1F2937;border-color:#374151;color:#E5E7EB;}',
    /* Player first (8 Dec 2026): hide the huge group hero picture on
       lessons and, on desktop, visually order the existing player
       card (List style) or studio (Canvas style) right after the
       title. CSS only: no DOM moves, studio display is never forced,
       so List still shows the compact card and Canvas the studio. */
    '.lesson-main .pf-group-img{display:none;}',
    '@media (min-width:961px){',
    '.lesson-main{display:flex;flex-direction:column;}',
    '.lesson-main>.pf-style-bar,.lesson-main>.pf-topbar-card{order:-3;}',
    '.lesson-main>h1{order:-2;}',
    '.lesson-main>.pf-player-card,.lesson-main>.studio{order:-1;}',
    '}'
  ].join('\n');
  var st = document.createElement('style');
  st.id = 'pa-ui-styles';
  st.type = 'text/css';
  st.appendChild(document.createTextNode(css));
  document.head.appendChild(st);
}
var RAIL_KEY = 'pa-ui-rail-hidden';
var DRAWER_KEY = 'pa-ui-drawer-hidden';
function paUiApplyPanels(){
  paUiLsSet(RAIL_KEY,'0');document.body.classList.remove('pa-ui-rail-hidden');document.body.classList.remove('pa-ui-rail-playback-hidden');
  paUiLsSet(DRAWER_KEY,'0');document.body.classList.remove('pa-ui-drawer-hidden');
}
function paUiInitPanels(){
  paUiApplyPanels();
  var railHead = paUi$('.course-rail .rail-head');
  if(railHead && !paUi$('.pa-ui-rail-collapse', railHead)){
    var hide = document.createElement('button');
    hide.type = 'button';
    hide.className = 'pa-ui-rail-collapse';
    hide.textContent = 'Hide';
    hide.setAttribute('aria-label', 'Hide the module panel');
    hide.addEventListener('click', function(){
      paUiLsSet(RAIL_KEY, '1');
      document.body.classList.add('pa-ui-rail-hidden');
      document.body.classList.remove('pa-ui-rail-playback-hidden');
    });
    railHead.appendChild(hide);
  }
  /* Restore is a fixed floating icon button, not an in-flow button: the lesson
     title row is hidden on locked lessons and gating hides children
     of .lesson-main, so no in-flow host is reliably visible. The tab
     sits below the drawer restore tab and is reachable from any
     scroll position. */
  if(paUi$('.course-rail') && !paUi$('.pa-ui-rail-restore')){
    var show = document.createElement('button');
    show.type = 'button';
    show.className = 'pa-ui-rail-restore';
    show.innerHTML = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="14" height="12" rx="2"/><path d="M8 4v12" stroke-linecap="round"/></svg>';
    show.setAttribute('aria-label', 'Show the module panel');
    show.title = 'Show module panel';
    show.addEventListener('click', function(){
      paUiLsSet(RAIL_KEY, '0');
      document.body.classList.remove('pa-ui-rail-hidden');
      document.body.classList.remove('pa-ui-rail-playback-hidden');
    });
    document.body.appendChild(show);
  }
  var drawer = document.getElementById('pfDrawer');
  if(drawer){
    var brand = paUi$('.pf-drawer-brand', drawer);
    if(brand && !paUi$('.pa-ui-drawer-collapse', brand)){
      var dh = document.createElement('button');
      dh.type = 'button';
      dh.className = 'pa-ui-drawer-collapse';
      dh.textContent = 'Hide';
      dh.setAttribute('aria-label', 'Hide the menu panel');
      dh.addEventListener('click', function(){
        paUiLsSet(DRAWER_KEY, '1');
        document.body.classList.add('pa-ui-drawer-hidden');
      });
      brand.appendChild(dh);
    }
    if(!paUi$('.pa-ui-drawer-restore')){
      var dr = document.createElement('button');
      dr.type = 'button';
      dr.className = 'pa-ui-drawer-restore';
      dr.innerHTML = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14"/></svg>';
      dr.setAttribute('aria-label', 'Show the menu panel');
      dr.title = 'Menu';
      dr.addEventListener('click', function(){
        paUiLsSet(DRAWER_KEY, '0');
        document.body.classList.remove('pa-ui-drawer-hidden');
      });
      document.body.appendChild(dr);
    }
  }
}
var paUiNpBar = null, paUiNpBtn = null, paUiNpState = null, paUiNpTitle = null;
var paUiNpCurrent = null;
/* Playback-triggered panel hide (17 Nov 2026, owner rule): on lesson
   pages only, starting playback hides the module panel so the content
   expands, using the same body.pa-ui-rail-hidden reflow as the manual
   Hide button. Pausing or ending restores the panel, but only when
   playback hid it: the body marker pa-ui-rail-playback-hidden records
   that, and the manual Hide/Show handlers above clear it, so a manual
   Hide stays hidden and a manual Show during playback stays shown
   until the next fresh play event. The learner can switch the
   behaviour off with the "Hide side panel while playing" option next
   to the lesson style toggle (key pa-ui-hide-panel-while-playing,
   default on); the option lives in assets/bundles.js and shares this
   key and marker. No timer, no pointer watching. */
var PA_UI_PANEL_HIDE_KEY = 'pa-ui-hide-panel-while-playing';
var paUiPlaybackHideWired = false;
function paUiPanelHideEnabled(){ return paUiLsGet(PA_UI_PANEL_HIDE_KEY) !== '0'; }
function paUiAnyMediaPlaying(){
  var m = paUiAll('audio, video');
  for(var i = 0; i < m.length; i++){ if(!m[i].paused && !m[i].ended) return true; }
  return false;
}
function paUiPlaybackHideOnPlay(){
  if(!paUiPanelHideEnabled()) return;
  if(paUiLsGet(RAIL_KEY) === '1') return;
  if(document.body.classList.contains('pa-ui-rail-playback-hidden')) return;
  document.body.classList.add('pa-ui-rail-hidden');
  document.body.classList.add('pa-ui-rail-playback-hidden');
}
function paUiPlaybackHideOnStop(){
  if(!document.body.classList.contains('pa-ui-rail-playback-hidden')) return;
  if(paUiAnyMediaPlaying()) return;
  document.body.classList.remove('pa-ui-rail-playback-hidden');
  document.body.classList.remove('pa-ui-rail-hidden');
}
function paUiInitPlaybackHide(){
  if(paUiPlaybackHideWired) return;
  if(!paUi$('.course-rail')) return;
  paUiPlaybackHideWired = true;
  document.addEventListener('play', paUiPlaybackHideOnPlay, true);
  document.addEventListener('pause', paUiPlaybackHideOnStop, true);
  document.addEventListener('ended', paUiPlaybackHideOnStop, true);
}
/* Sidebar close on learning click (17 Nov 2026, owner rule): the
   side panels close themselves once the user clicks a learning
   link, and not before. There is no close on load, hover, scroll
   or outside click: only a real navigation click closes a panel.
   A link inside the menu drawer closes the drawer; a link inside
   the module panel closes the module panel; a link to a learning
   destination anywhere on the page closes both, so the content
   opens full width. The closed state persists, exactly like the
   manual Hide buttons, and the Menu / Show module panel tabs
   reopen the panels. Modifier-key, middle-button, new-tab,
   download and in-page anchor clicks never close a panel: the
   page stays, so the panels stay. */
function paUiCloseDrawerPanel(){}
function paUiCloseRailPanel(){
  paUiLsSet(RAIL_KEY, '1');
  document.body.classList.add('pa-ui-rail-hidden');
  document.body.classList.remove('pa-ui-rail-playback-hidden');
}
function paUiClickLink(el){
  while(el && el.nodeType === 1){
    if(el.tagName === 'A') return el;
    el = el.parentNode;
  }
  return null;
}
function paUiIsPlainNavClick(ev){
  if(!ev) return false;
  if(typeof ev.button === 'number' && ev.button !== 0) return false;
  if(ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return false;
  return true;
}
function paUiLinkPath(a){
  var href = '';
  try{ href = a.getAttribute('href') || ''; }catch(e){ return ''; }
  if(!href || href.charAt(0) === '#' || href.indexOf('javascript:') === 0
     || href.indexOf('mailto:') === 0 || href.indexOf('tel:') === 0) return '';
  try{
    var u = new URL(href, window.location.href);
    if(u.origin !== window.location.origin) return '';
    return u.pathname || '';
  }catch(e){ return ''; }
}
function paUiIsLearningPath(path){
  if(!path) return false;
  if(path.indexOf('/lessons/') !== -1 || path.indexOf('/chapters/') !== -1
     || path.indexOf('/courses/') !== -1 || path.indexOf('/situations/') !== -1
     || path.indexOf('/practice/') !== -1 || path.indexOf('/tests/') !== -1
     || path.indexOf('/simulators/') !== -1 || path.indexOf('/labs/') !== -1) return true;
  var file = path.split('/').pop() || '';
  return file === 'courses.html' || file === 'curriculum-index.html'
    || file === 'course-map.html' || file === 'situations.html'
    || file === 'situation.html' || file === 'practice.html'
    || file === 'tests.html' || file === 'diagnostic.html'
    || file === 'mission-control.html' || file === 'reconciliation-war-room.html'
    || file === 'labs-simulators.html' || file === 'weekly-case.html'
    || file === 'simulators.html' || file === 'labs.html'
    || file === 'explorer.html' || file === 'iso-lab.html'
    || file === 'mapping-workbench.html' || file === 'investigation-lab.html'
    || file === 'ba-studio.html';
}
var paUiSidebarCloseWired = false;
function paUiInitSidebarClose(){
  if(paUiSidebarCloseWired) return;
  paUiSidebarCloseWired = true;
  document.addEventListener('click', function(ev){
    if(!paUiIsPlainNavClick(ev)) return;
    var t = null;
    try{ t = ev.target || null; }catch(e){ return; }
    var a = paUiClickLink(t);
    if(!a) return;
    try{
      if(a.getAttribute('target') === '_blank' || a.hasAttribute('download')) return;
    }catch(e){}
    var path = paUiLinkPath(a);
    if(!path) return;
    var inDrawer = false, inRail = false;
    var el = a;
    while(el && el.nodeType === 1){
      if(el.id === 'pfDrawer') inDrawer = true;
      if(el.classList && el.classList.contains('course-rail')) inRail = true;
      el = el.parentNode;
    }
    var learning = paUiIsLearningPath(path);
    if(inDrawer || learning) paUiCloseDrawerPanel();
    if(inRail || learning) paUiCloseRailPanel();
  });
}
/* One voice at a time, and voices stop on tab switch (17 Nov 2026,
   owner rule): the flow video voice and the lesson narration must
   never play together. When any audio or video starts, every other
   playing media element on the page is paused first, so at most one
   voice is ever audible. When the user switches tab, the page is
   hidden and every voice stops; nothing resumes on its own when the
   tab returns. Media events do not bubble, so the play listener
   uses the capture phase, like the playback-hide wiring above. */
var paUiSingleVoiceWired = false;
function paUiStopOtherVoices(keep){
  var m = paUiAll('audio, video');
  for(var i = 0; i < m.length; i++){
    if(m[i] !== keep && !m[i].paused){
      try{ m[i].pause(); }catch(e){}
    }
  }
}
function paUiInitSingleVoice(){
  if(paUiSingleVoiceWired) return;
  paUiSingleVoiceWired = true;
  document.addEventListener('play', function(ev){
    paUiStopOtherVoices(ev.target || null);
  }, true);
  document.addEventListener('visibilitychange', function(){
    try{
      if(document.hidden) paUiStopOtherVoices(null);
    }catch(e){}
  });
}
/* Canvas rest state (17 Nov 2026): in the Canvas lesson style the
   studio canvas is a tall dark box that sits empty until the lesson
   first plays. Mark each studio player at rest so CSS hides the box;
   the first play event on its audio clears the mark for good, so
   pausing mid-lesson never collapses the diagram. Players whose audio
   is already playing, or has a saved position, are never marked. */
function paUiCanvasRestMark(){
  paUiAll('.studio').forEach(function(st){
    if(st.getAttribute('data-pa-played') === '1') return;
    var a = null;
    try { a = st.querySelector('audio'); } catch(e){}
    if(!a){
      try { a = document.getElementById('studio-audio-' + String(st.id || '').replace(/^studio-/, '')); } catch(e){}
    }
    if(!a) return;
    try {
      if(!a.paused || (a.currentTime && a.currentTime >= 0.5)){
        st.setAttribute('data-pa-played', '1');
        st.classList.remove('pa-studio-rest');
      } else {
        st.classList.add('pa-studio-rest');
      }
    } catch(e){}
  });
}
function paUiInitCanvasRest(){
  document.addEventListener('play', function(ev){
    var t = ev.target;
    if(!t || !t.closest) return;
    var st = t.closest('.studio');
    if(st){
      st.setAttribute('data-pa-played', '1');
      st.classList.remove('pa-studio-rest');
    }
  }, true);
  paUiCanvasRestMark();
  if(document.readyState === 'loading'){
    document.addEventListener('DOMContentLoaded', paUiCanvasRestMark);
  }
  setTimeout(paUiCanvasRestMark, 2000);
}
function paUiNpAudios(){ return paUiAll('audio'); }
function paUiNpVisible(a){
  /* The audio element itself computes display:none (no controls
     attribute), so judge its ancestors, not itself. Gating hides a
     container, never the bare audio tag, and marks it. */
  if(a.getAttribute && a.getAttribute('data-pa-gate-hidden')) return false;
  var el = a.parentNode;
  while(el && el.nodeType === 1){
    if(el.getAttribute && el.getAttribute('data-pa-gate-hidden')) return false;
    try { if(window.getComputedStyle(el).display === 'none') return false; } catch(e){}
    if(el === document.body) break;
    el = el.parentNode;
  }
  return true;
}
function paUiNpPick(){
  var list = paUiNpAudios();
  var first = null;
  for(var i = 0; i < list.length; i++){
    if(paUiNpVisible(list[i])){ first = list[i]; break; }
  }
  if(paUiNpCurrent && paUiNpVisible(paUiNpCurrent)) return paUiNpCurrent;
  if(first) return first;
  /* List style hides the whole studio block, and the lesson audio
     lives inside it, so no audio ever counts as visible there and
     the bar stayed on its initial "Paused" while narration played
     (8 Dec 2026). Fall back to the first audio the gate has not
     marked hidden: a locked lesson still gets no bar. */
  for(var j = 0; j < list.length; j++){
    var el = list[j], marked = false;
    while(el && el.nodeType === 1){
      if(el.getAttribute && el.getAttribute('data-pa-gate-hidden')){ marked = true; break; }
      if(el === document.body) break;
      el = el.parentNode;
    }
    if(!marked) return list[j];
  }
  return null;
}
function paUiNpTitleText(){
  var h1 = paUi$('h1');
  var t = h1 ? (h1.textContent || '').replace(/\s+/g, ' ').trim() : '';
  if(!t) t = (document.title || '').replace(/\s+/g, ' ').trim();
  if(t.length > 60) t = t.slice(0, 57) + '...';
  return t || 'Narration';
}
function paUiNpSync(){
  if(!paUiNpBar) return;
  paUiNpCurrent = paUiNpPick();
  /* Gating enforcement (17 Nov 2026): on a locked lesson the gating
     code hides the player, but the per-page floating button script
     reads the hidden player card as "out of view" and shows the
     button, which plays the locked audio. A gating marker on any
     audio hides the floating button and stops gated playback. The
     marker, not display state, is the signal, so a transient hide
     during a scene change never pauses a free lesson. */
  var gated = false;
  paUiNpAudios().forEach(function(a){
    var el = a;
    var marked = false;
    while(el && el.nodeType === 1){
      if(el.getAttribute && el.getAttribute('data-pa-gate-hidden')){ marked = true; break; }
      if(el === document.body) break;
      el = el.parentNode;
    }
    if(marked){
      gated = true;
      if(!a.paused){ try { a.pause(); } catch(e){} }
    }
  });
  document.body.classList.toggle('pa-ui-gated-audio', gated);
  var a = paUiNpCurrent;
  if(!a){
    paUiNpBar.hidden = true;
    document.body.classList.remove('pa-ui-np-on');
    return;
  }
  paUiNpBar.hidden = false;
  document.body.classList.add('pa-ui-np-on');
  var playing = !a.paused && !a.ended;
  paUiNpBtn.textContent = playing ? '\u23F8' : '\u25B6';
  paUiNpBtn.setAttribute('aria-label', playing ? 'Pause the narration' : 'Play the narration');
  paUiNpState.textContent = a.ended ? 'Finished' : (playing ? 'Playing' : 'Paused');
  paUiNpTitle.textContent = paUiNpTitleText();
}
function paUiNpSampleId(a){
  var id = a.id || '';
  if(id.indexOf('studio-audio-') === 0) return id.slice('studio-audio-'.length);
  return '';
}
function paUiNpToggle(){
  var a = paUiNpCurrent;
  if(!a){ paUiNpSync(); a = paUiNpCurrent; }
  if(!a) return;
  var sid = paUiNpSampleId(a);
  if(sid && typeof window.studioTogglePlay === 'function' && window.PA_STUDIOS && window.PA_STUDIOS[sid]){
    window.studioTogglePlay(sid);
  } else if(a.paused){
    try { var p = a.play(); if(p && p.catch) p.catch(function(){}); } catch(e){}
  } else {
    try { a.pause(); } catch(e){}
  }
  paUiNpSync();
}
function paUiNpBind(a){
  if(!a || a.__paUiNpBound) return;
  a.__paUiNpBound = true;
  a.addEventListener('play', function(){ paUiNpCurrent = a; paUiNpSync(); });
  a.addEventListener('playing', function(){ paUiNpCurrent = a; paUiNpSync(); });
  a.addEventListener('pause', paUiNpSync);
  a.addEventListener('ended', paUiNpSync);
  a.addEventListener('loadedmetadata', paUiNpSync);
}
function paUiNpInit(){
  return; /* FINAL20261217X no Playing line */
  var bar = document.createElement('div');
  bar.className = 'pa-ui-now-playing';
  bar.id = 'paUiNowPlaying';
  bar.hidden = true;
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Narration playback');
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'pa-ui-np-toggle';
  btn.setAttribute('aria-label', 'Play the narration');
  btn.textContent = '\u25B6';
  btn.addEventListener('click', paUiNpToggle);
  var state = document.createElement('span');
  state.className = 'pa-ui-np-state';
  state.textContent = 'Paused';
  var title = document.createElement('span');
  title.className = 'pa-ui-np-title';
  bar.appendChild(btn);
  bar.appendChild(state);
  bar.appendChild(title);
  document.body.insertBefore(bar, document.body.firstChild);
  paUiNpBar = bar;
  paUiNpBtn = btn;
  paUiNpState = state;
  paUiNpTitle = title;
  paUiNpAudios().forEach(paUiNpBind);
  paUiNpSync();
  /* Gating hides the player asynchronously after the sign-in check,
     and players can arrive late: re-sync on DOM changes and once
     more after gating has had time to settle. */
  var pending = false;
  function schedule(){
    if(pending) return;
    pending = true;
    setTimeout(function(){
      pending = false;
      paUiNpAudios().forEach(paUiNpBind);
      paUiNpSync();
    }, 120);
  }
  if('MutationObserver' in window){
    try {
      var mo = new MutationObserver(schedule);
      mo.observe(document.body, {subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class', 'data-pa-gate-hidden']});
    } catch(e){}
  }
  setTimeout(paUiNpSync, 2000);
}
paUiStyles();
paUiInitPanels();
/* Side panels stay open until the user closes them (8 Dec 2026,
   owner rule, supersedes the 17 Nov playback-hide and
   learning-click auto-close): paUiInitPlaybackHide and
   paUiInitSidebarClose are deliberately NOT wired. Only the manual
   Hide buttons close a panel and only the restore tabs reopen it;
   that manual state persists in localStorage. */
paUiInitSingleVoice();
paUiInitCanvasRest();
paUiNpInit();
if(document.readyState === 'loading'){
  document.addEventListener('DOMContentLoaded', function(){ paUiApplyPanels(); paUiNpSync(); });
}
})();

(function(){var r=document.querySelector('.pth-home2');if(!r)return;r.querySelectorAll('[data-pth-tab]').forEach(function(b){b.onclick=function(){r.querySelectorAll('[data-pth-tab]').forEach(function(x){x.classList.toggle('on',x===b)});r.querySelectorAll('[data-pth-pane]').forEach(function(p){p.hidden=p.dataset.pthPane!==b.dataset.pthTab})}});
})();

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

/* PLAYER FINAL20261217I free videos same Udemy player */
(function(){
 if(location.pathname.indexOf('free-lessons')<0)return;
 function fmt(s){s=Math.max(0,Math.round(s||0));var m=Math.floor(s/60),r=s%60;return m+':'+(r<10?'0':'')+r;}
 function wrap(v){
  if(v.dataset.pfFreePlayer)return;v.dataset.pfFreePlayer='1';
  var wrap=document.createElement('div');wrap.className='pf-free-player';
  v.parentNode.insertBefore(wrap,v);wrap.appendChild(v);
  v.removeAttribute('controls');
  var top=document.createElement('div');top.className='pf-free-top';
  top.innerHTML='<b>Payments Training Hub</b><span></span>';
  top.querySelector('span').textContent=v.getAttribute('aria-label')||'Free lesson';
  wrap.appendChild(top);
  var bar=document.createElement('div');bar.className='pf-free-bar';
  bar.innerHTML='<input class="pf-free-seek" type="range" min="0" max="1000" value="0" aria-label="Seek">'
   +'<div class="pf-free-row"><button type="button" data-a="play" aria-label="Play or pause">&#9654;</button>'
   +'<button type="button" data-a="back" aria-label="Back 10 seconds">-10</button>'
   +'<button type="button" data-a="fwd" aria-label="Forward 10 seconds">+10</button>'
   +'<span class="pf-free-time">0:00 / 0:00</span><span class="sp"></span>'
   +'<button type="button" data-a="speed" aria-label="Playback speed">1x</button>'
   +'<button type="button" data-a="mute" aria-label="Mute">Vol</button>'
   +'<button type="button" data-a="full" aria-label="Fullscreen">&#9974;</button></div>';
  wrap.appendChild(bar);
  var seek=bar.querySelector('.pf-free-seek'),time=bar.querySelector('.pf-free-time'),
      playBtn=bar.querySelector('[data-a="play"]');
  function playable(){return !!v.getAttribute('src');} /* never bypass free sign-in gate */
  function sync(){var d=v.duration||0;time.textContent=fmt(v.currentTime)+' / '+fmt(d);
   if(d&&document.activeElement!==seek)seek.value=Math.round(v.currentTime/d*1000);
   playBtn.innerHTML=v.paused?'&#9654;':'&#10074;&#10074;';}
  v.addEventListener('timeupdate',sync);v.addEventListener('loadedmetadata',sync);
  v.addEventListener('play',sync);v.addEventListener('pause',sync);
  function toggle(){if(!playable())return;if(v.paused){var p=v.play();if(p&&p.catch)p.catch(function(){});}else v.pause();}
  playBtn.addEventListener('click',toggle);v.addEventListener('click',toggle);
  var drag=false;
  function seekFrac(f){if(!playable()||!v.duration)return;v.currentTime=Math.max(0,Math.min(v.duration-0.25,f*v.duration));sync();}
  seek.addEventListener('pointerdown',function(ev){drag=true;ev.stopPropagation();
   var r=seek.getBoundingClientRect();seekFrac((ev.clientX-r.left)/r.width);});
  seek.addEventListener('pointermove',function(ev){if(!drag)return;
   var r=seek.getBoundingClientRect();seekFrac(Math.max(0,Math.min(1,(ev.clientX-r.left)/r.width)));});
  ['pointerup','pointercancel'].forEach(function(t){seek.addEventListener(t,function(){drag=false;});});
  seek.addEventListener('input',function(){seekFrac((parseFloat(seek.value)||0)/1000);});
  bar.querySelector('[data-a="back"]').addEventListener('click',function(){if(playable())v.currentTime=Math.max(0,v.currentTime-10);});
  bar.querySelector('[data-a="fwd"]').addEventListener('click',function(){if(playable()&&v.duration)v.currentTime=Math.min(v.duration-0.25,v.currentTime+10);});
  var speeds=[1,1.25,1.5,2,0.75],si=0;
  bar.querySelector('[data-a="speed"]').addEventListener('click',function(){si=(si+1)%speeds.length;v.playbackRate=speeds[si];this.textContent=speeds[si]+'x';});
  bar.querySelector('[data-a="mute"]').addEventListener('click',function(){v.muted=!v.muted;this.textContent=v.muted?'Muted':'Vol';});
  /* FINAL20261217R free fullscreen with pseudo fallback */
  function freePseudo(){
   wrap.classList.add('pf-free-pseudo');document.body.style.overflow='hidden';
   if(!wrap.querySelector('.pf-free-close')){
    var cb=document.createElement('button');cb.type='button';cb.className='pf-free-close';
    cb.textContent='\u00d7 Close';cb.setAttribute('aria-label','Close fullscreen');
    cb.addEventListener('click',function(ev){ev.stopPropagation();freeExit();});
    wrap.appendChild(cb);}
  }
  function freeExit(){
   if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen();
   wrap.classList.remove('pf-free-pseudo');document.body.style.overflow='';
   var cb=wrap.querySelector('.pf-free-close');if(cb)cb.remove();
  }
  bar.querySelector('[data-a="full"]').addEventListener('click',function(){
   if(document.fullscreenElement||wrap.classList.contains('pf-free-pseudo')){freeExit();return;}
   var req=wrap.requestFullscreen||wrap.webkitRequestFullscreen;
   if(req){
    try{var p=req.call(wrap);
     if(p&&p.catch)p.catch(freePseudo);
     setTimeout(function(){if(!document.fullscreenElement&&!wrap.classList.contains('pf-free-pseudo'))freePseudo();try{if(screen.orientation&&screen.orientation.lock){var lp=screen.orientation.lock(screen.orientation.type||'portrait') /* AV keep orientation */;if(lp&&lp.catch)lp.catch(function(){});}}catch(e){}},600);
    }catch(e){freePseudo();}
   }else if(v.webkitEnterFullscreen&&playable()){
    try{v.webkitEnterFullscreen();}catch(e){freePseudo();}
   }else freePseudo();
  });
  document.addEventListener('keydown',function(ev){
   if(ev.key==='Escape'&&wrap.classList.contains('pf-free-pseudo'))freeExit();});
  sync();
 }
 function init(){document.querySelectorAll('video').forEach(wrap);}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
 setInterval(init,1500);
})();

/* FINAL20261217O no free button in courses, module compact card, transcript auto-scroll highlight */
(function(){try{
 function isFree(){return /free-lessons/.test(location.pathname);}
 function clean(){
  if(!isFree()){document.querySelectorAll('a,button').forEach(function(el){
   if(/^\s*Watch free video lessons\s*$/i.test(el.textContent||''))el.remove();});}
  document.querySelectorAll('p,div,span,section').forEach(function(el){
   if(el.children.length>4)return;var t=(el.textContent||'').trim();
   if(/^Module \d+ of \d+/.test(t)&&/See the full contents/.test(t)&&t.length<400)el.classList.add('pf-module-card');});
 }
 function transcript(){
  var panel=document.querySelector('.pfu-tabpanel');if(!panel)return;
  var audio=document.querySelector('audio');if(!audio)return;
  var blocks=[].slice.call(panel.querySelectorAll('p,li,[data-t],[data-start]')).filter(function(e){return (e.textContent||'').trim().length>20;});
  if(!blocks.length)return;
  var total=audio.duration||0,ct=audio.currentTime||0;if(!total)return;
  var idx=Math.min(blocks.length-1,Math.floor(ct/total*blocks.length));
  blocks.forEach(function(b){b.classList.remove('pf-transcript-current');});
  var cur=blocks[idx];
  if(cur&&panel.offsetParent!==null&&cur.__pfScrolled!==idx){cur.__pfScrolled=idx;
   panel.scrollTo({top:Math.max(0,cur.offsetTop-panel.offsetTop-40),behavior:'smooth'});}
 }
 clean();setInterval(clean,1500);/* FINAL20261217X old transcript scroller off */
 new MutationObserver(clean).observe(document.documentElement,{childList:true,subtree:true});
}catch(e){}})();
/* FINAL20261217W free landscape fullscreen */

/* FINAL20261217Y collected player fixes */
(function(){
 var inFrame=false;try{inFrame=window.self!==window.top;}catch(e){inFrame=true;}
 function topToggle(){if(document.querySelector('.pf-top-toggle')||!document.querySelector('.pfu-topbar'))return;var b=document.createElement('button');b.className='pf-top-toggle';b.type='button';b.textContent='⌃';b.title='Collapse top line';b.onclick=function(){document.body.classList.toggle('pf-top-collapsed');b.textContent=document.body.classList.contains('pf-top-collapsed')?'⌄':'⌃';};document.body.appendChild(b);}
 function freeBtn(){if(/free-lessons/.test(location.pathname))return;document.querySelectorAll('a,button').forEach(function(el){if(/watch free video lessons/i.test(el.textContent||'')){var card=el.closest('section,article,div');el.remove();if(card&&/watch free video lessons/i.test(card.textContent||'')&&card.children.length<4)card.remove();}});}
 function notes(){document.querySelectorAll('[id^="studio-note-editor-"]').forEach(function(ed){if(ed.dataset.pfY)return;ed.dataset.pfY='1';var ta=ed.querySelector('textarea');if(!ta)return;var key=ta.id.replace('studio-note-text-','');var saved='';try{saved=localStorage.getItem('pa-note-'+key)||'';}catch(e){}if(saved&&!ta.value)ta.value=saved;var view=document.createElement('div');view.className='pf-note-saved-text';view.textContent=saved;view.style.display=saved?'block':'none';ed.appendChild(view);var del=document.createElement('button');del.type='button';del.className='pf-note-delete';del.textContent='Delete note';del.onclick=function(){try{localStorage.removeItem('pa-note-'+key);localStorage.removeItem('pa-note-'+key.replace(/^studio-/,''));}catch(e){}ta.value='';view.textContent='';view.style.display='none';};ed.appendChild(del);ta.addEventListener('change',function(){view.textContent=ta.value;view.style.display=ta.value?'block':'none';});});}
 function single(){document.querySelectorAll('.beat-frame.active,.studio-scene-vis').forEach(function(scope){var rows=scope.querySelectorAll('tr.beat-current,tr.field-active');rows.forEach(function(r,i){if(i>0){r.classList.remove('beat-current');r.classList.remove('field-active');}});});}
 document.addEventListener('click',function(e){var btn=e.target.closest&&e.target.closest('[data-action="fullscreen"],.ctrl-fullscreen,[aria-label="Fullscreen"],[title="Fullscreen"]');if(!btn)return;var player=btn.closest('.player')||document.querySelector('.player');if(!player)return;if(inFrame||window.innerWidth<900){e.preventDefault();e.stopImmediatePropagation();player.classList.toggle('pf-pseudo-fullscreen');try{if(screen.orientation&&screen.orientation.lock)screen.orientation.lock(screen.orientation.type||'portrait') /* AV keep orientation */.catch(function(){});}catch(err){}}},true);
 document.addEventListener('keydown',function(e){if(e.key==='Escape')document.querySelectorAll('.pf-pseudo-fullscreen').forEach(function(p){p.classList.remove('pf-pseudo-fullscreen');});});
 function tick(){topToggle();freeBtn();notes();single();}
 tick();setInterval(tick,700);
 new MutationObserver(function(){freeBtn();notes();}).observe(document.documentElement,{childList:true,subtree:true});
})();

/* FINAL20261217Z fullscreen fit + transcript manual scroll + help */
(function(){
 window.__pfTranscriptManualUntil=0;
 function markManual(e){var p=e.target&&e.target.closest&&e.target.closest('.pfu-tabpanel');if(p)window.__pfTranscriptManualUntil=Date.now()+9000;}
 ['touchstart','touchmove','wheel','pointerdown'].forEach(function(n){document.addEventListener(n,markManual,{passive:true,capture:true});});
 function help(){document.querySelectorAll('a,button,div').forEach(function(el){if(el.children.length===0&&/^\s*(\?|Need help\?)\s*$/.test(el.textContent||'')){var pill=el.closest('a,button')||el;pill.classList.add('pf-help-pill-z');}});}
 function fit(){
  var fs=document.querySelector('.player.pf-pseudo-fullscreen,.player:fullscreen');
  document.body.classList.toggle('pf-fs-open',!!fs);
  var det=document.querySelector('.pfu-tabpanel [id^="studio-transcript-details-"]');
  document.body.classList.toggle('pf-transcript-open',!!(det&&det.open));
  if(fs&&window.innerWidth<900&&window.innerHeight>window.innerWidth&&fs.classList.contains('pf-pseudo-fullscreen')&&!fs.classList.contains('pf-fs-centre')){ /* FINAL20261217AX centre no turn */
   var fk=window.innerWidth+'x'+window.innerHeight;
   if(fs.__pfFsKeyAA!==fk){fs.__pfFsKeyAA=fk;
   fs.style.setProperty('position','fixed','important');fs.style.setProperty('left','50%','important');fs.style.setProperty('top','50%','important');
   fs.style.setProperty('right','auto','important');fs.style.setProperty('bottom','auto','important');
   fs.style.setProperty('width','100dvh','important');fs.style.setProperty('height','100dvw','important');
   fs.style.setProperty('transform','translate(-50%,-50%) rotate(90deg)','important');fs.style.setProperty('transform-origin','center center','important');}
  } /* FINAL20261217AA write only on change */
  if(false)document.querySelectorAll('.player.pf-pseudo-fullscreen .studio-scene-vis,.player:fullscreen .studio-scene-vis').forEach(function(vis){ /* FINAL20261217AM AI sole fit writer, no tiny letterbox */
   var player=vis.closest('.player'),canvas=vis.closest('.studio-canvas');if(!player||!canvas)return;
   var pw=player.clientWidth,ph=player.clientHeight;if(!pw||!ph)return;
   var availW=pw,availH=ph;
   var sk=pw+'x'+ph;
   if(vis.__pfScaleKeyAA===sk&&vis.__pfTrZ)return;
   vis.__pfScaleKeyAA=sk;
   var vh=506;
   var scale=Math.min(availW/980,availH/vh); /* FINAL20261217AA stable scale once per resize */
   var x=Math.max(0,(pw-980*scale)/2),y=Math.max(0,(availH-vh*scale)/2);
   var tr='translate('+Math.round(x)+'px,'+Math.round(y)+'px) scale('+scale+')';
   if(vis.__pfTrZ!==tr){vis.__pfTrZ=tr;vis.style.setProperty('transform',tr,'important');vis.style.setProperty('transform-origin','0 0','important');}
  });
 }
 help();fit();/* BQ no interval AA */ /* FINAL20261217AA slower guard */
 window.addEventListener('resize',function(){setTimeout(fit,30);setTimeout(fit,250);});
 document.addEventListener('fullscreenchange',function(){setTimeout(fit,30);setTimeout(fit,300);});
 document.addEventListener('click',function(){setTimeout(fit,30);setTimeout(fit,300);},true);
})();

/* FINAL20261217AA help force-hide in fullscreen, write only on change */
(function(){
 function tick(){
  var fs=!!document.querySelector('.player.pf-pseudo-fullscreen,.player:fullscreen');
  if(document.body.__pfFsAA!==fs){document.body.__pfFsAA=fs;document.body.classList.toggle('pf-fs-open',fs);}
  if(!fs)return;
  document.querySelectorAll('a,button,div').forEach(function(el){
   if(el.children.length===0&&/Need help/.test(el.textContent||'')){
    var pill=el.closest('a,button')||el.parentElement||el;
    if(pill.__pfHiddenAA!==1){pill.__pfHiddenAA=1;pill.classList.add('pf-help-pill-z');pill.style.setProperty('display','none','important');}
   }});
 }
 tick();setInterval(tick,700);
 document.addEventListener('fullscreenchange',tick);
 document.addEventListener('click',function(){setTimeout(tick,60);},true);
})();

/* FINAL20261217AA reparent fullscreen to body, no ancestor transform glitch */
(function(){
 var ph=null,player=null;
 function tick(){
  var fs=document.querySelector('.player.pf-pseudo-fullscreen');
  if(fs&&fs.parentElement!==document.body){
   player=fs;ph=document.createComment('pf-fs-placeholder');
   fs.parentElement.insertBefore(ph,fs);document.body.appendChild(fs);
  }else if(!fs&&player&&ph&&ph.parentElement){
   ph.parentElement.insertBefore(player,ph);ph.remove();ph=null;player=null;
  }
 }
 setInterval(tick,300);
 document.addEventListener('click',function(){setTimeout(tick,40);setTimeout(tick,350);},true);
})();

/* FINAL20261217AB fullscreen exit reliable: Close, Escape, toggle */
(function(){
 var savedScroll=null,wasFs=false;
 function clearInline(p){
  ['position','left','top','right','bottom','width','height','transform','transform-origin','z-index'].forEach(function(k){p.style.removeProperty(k);});
  p.__pfFsKeyAA=null;
  var vis=p.querySelector('.studio-scene-vis');
  if(vis){vis.__pfScaleKeyAA=null;vis.__pfTrZ=null;}
 }
 function exitAll(){
  var players=document.querySelectorAll('.player.pf-pseudo-fullscreen,.player:fullscreen');
  var any=players.length||document.fullscreenElement;
  if(document.fullscreenElement&&document.exitFullscreen){try{var r=document.exitFullscreen();if(r&&r.catch)r.catch(function(){});}catch(e){}}
  document.querySelectorAll('.player').forEach(function(p){
   if(p.classList.contains('pf-pseudo-fullscreen')||p.style.transform&&/rotate\(90deg\)/.test(p.style.transform)){
    p.__pfFsExitAB=Date.now();
    p.classList.remove('pf-pseudo-fullscreen');
    clearInline(p);
   }
  });
  document.body.style.overflow='';
  document.body.classList.remove('pf-fs-open');
  try{if(screen.orientation&&screen.orientation.unlock)screen.orientation.unlock();}catch(e){}
  if(any&&savedScroll!==null){var y=savedScroll;savedScroll=null;setTimeout(function(){window.scrollTo(0,y);},60);}
  setTimeout(function(){window.dispatchEvent(new Event('resize'));},80);
  setTimeout(function(){window.dispatchEvent(new Event('resize'));},350);
 }
 window.__pfExitFullscreenAB=exitAll;
 document.addEventListener('click',function(e){
  var t=e.target;
  var close=t.closest&&t.closest('.pfu-close-fs,.pf-fs-close,[aria-label="Close"],[title="Close"]');
  if(close&&document.querySelector('.player.pf-pseudo-fullscreen,.player:fullscreen')){
   e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();exitAll();return;
  }
  var btn=t.closest&&t.closest('[data-action="fullscreen"],.ctrl-fullscreen,[aria-label="Fullscreen"],[title="Fullscreen"]');
  if(btn&&document.querySelector('.player.pf-pseudo-fullscreen,.player:fullscreen')){
   /* toggle while in fullscreen = exit; beat Y/core handlers that re-enter */
   e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();exitAll();
  }
 },true);
 document.addEventListener('keydown',function(e){
  if(e.key==='Escape'&&document.querySelector('.player.pf-pseudo-fullscreen,.player:fullscreen')){
   e.preventDefault();e.stopPropagation();exitAll();
  }
 },true);
 /* watch enter to save scroll; sweep leftover inline rotate when not fs */
 function tick(){
  var fs=document.querySelector('.player.pf-pseudo-fullscreen,.player:fullscreen');
  if(fs&&!wasFs){wasFs=true;savedScroll=window.scrollY||0;}
  if(!fs&&wasFs){wasFs=false;}
  if(!fs){
   document.querySelectorAll('.player').forEach(function(p){
    if(p.style.transform&&/rotate\(90deg\)/.test(p.style.transform))clearInline(p);
   });
   if(document.body.style.overflow==='hidden'&&!document.querySelector('.pf-pseudo-fullscreen'))document.body.style.overflow='';
  }
 }
 setInterval(tick,500);
 document.addEventListener('fullscreenchange',function(){setTimeout(tick,60);});
})();

/* FINAL20261217AB close button also in native fullscreen */
(function(){
 if(window.__pfCloseAB)return;window.__pfCloseAB=1;
 function ensure(){
  var fs=document.querySelector('.player.pf-pseudo-fullscreen,.player:fullscreen');
  if(!fs)return;
  if(fs.querySelector('.pfu-close-fs,.pf-fs-close'))return;
  var b=document.createElement('button');b.className='pf-fs-close';b.type='button';
  b.textContent='\u00d7 Close';b.setAttribute('aria-label','Close');
  b.style.cssText='position:absolute;right:14px;top:14px;z-index:2147483001;background:rgba(0,0,0,.75);color:#fff;border:1px solid #fff;border-radius:8px;padding:10px 14px;font-size:16px;cursor:pointer';
  fs.appendChild(b);
 }
 setInterval(ensure,500);
 document.addEventListener('fullscreenchange',function(){setTimeout(ensure,60);});
 document.addEventListener('click',function(){setTimeout(ensure,60);setTimeout(ensure,400);},true);
})();

/* FINAL20261217AB D1-D7 menu speed options, captions toggle, sidebar drawer */
(function(){
 if(window.__pfD7AB)return;window.__pfD7AB=1;
 function studioId(){var r=document.querySelector('.studio[id^="studio-"]');return r?r.id.replace(/^studio-/,''):'';}
 function audio(){var id=studioId(),st=window.PA_STUDIOS&&PA_STUDIOS[id];return st?st.audio:document.querySelector('audio');}
 document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('.pfu-menu button');
  if(!btn)return;
  var label=(btn.textContent||'').trim();
  var menu=btn.closest('.pfu-menu');
  if(/^Playback speed/.test(label)){
   e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
   var row=menu.querySelector('.pf-ab-speed-row');
   if(row){row.remove();return;}
   row=document.createElement('div');row.className='pf-ab-speed-row';
   [0.75,1,1.25,1.5,2].forEach(function(v){
    var b=document.createElement('button');b.type='button';b.textContent=v+'x';
    var a=audio();if(a&&Math.abs((a.playbackRate||1)-v)<0.01)b.className='pf-on';
    b.addEventListener('click',function(ev){
     ev.preventDefault();ev.stopPropagation();
     var id=studioId();
     if(typeof studioSetSpeed==='function')studioSetSpeed(id,v);
     var aa=audio();if(aa)aa.playbackRate=v;
     row.querySelectorAll('button').forEach(function(x){x.classList.toggle('pf-on',x===b);});
     menu.classList.add('pfu-open');
    });
    row.appendChild(b);
   });
   btn.insertAdjacentElement('afterend',row);
   menu.classList.add('pfu-open');
  }else if(/^Captions/.test(label)){
   e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
   var id=studioId(),st=window.PA_STUDIOS&&PA_STUDIOS[id];
   var cap=document.getElementById('studio-caption-'+id)||document.querySelector('.studio-caption');
   var on=!(st&&st.captions);
   if(st)st.captions=on;
   if(cap){cap.dataset.pfUserCapB='1';cap.dataset.captions=on?'on':'off';
    cap.style.setProperty('display',on?'block':'none','important');}
   var span=btn.querySelector('span')||btn;
   span.textContent=on?'Captions: On':'Captions: Off';
   menu.classList.add('pfu-open');
  }else if(/^Course content/.test(label)){
   var layout=document.querySelector('.pfu-layout');
   if(layout&&window.innerWidth<=900){
    e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
    layout.classList.toggle('pfu-sidebar-closed');
    menu.classList.remove('pfu-open');
   }
  }
 },true);
 /* mobile sidebar starts closed as drawer, desktop open by default */
 function initSide(){
  var layout=document.querySelector('.pfu-layout');if(!layout||layout.__pfSideAB)return;
  layout.__pfSideAB=1;
  if(window.innerWidth<=900)layout.classList.add('pfu-sidebar-closed');
 }
 initSide();setInterval(initSide,1000);
})();

/* FINAL20261217AB D4 captions toggle all elements */
(function(){
 if(window.__pfCapAB)return;window.__pfCapAB=1;
 document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('.pfu-menu button');
  if(!btn||!/^Captions/.test((btn.textContent||'').trim()))return;
  setTimeout(function(){
   var on=/On/.test(btn.textContent);
   document.querySelectorAll('.studio-caption').forEach(function(cap){
    cap.dataset.pfUserCapB='1';cap.dataset.captions=on?'on':'off';
    cap.style.setProperty('display',on?'block':'none','important');
   });
  },30);
 },true);
})();

/* FINAL20261217AB D4D5 final flags and arrow inline */
(function(){
 if(window.__pfCapAB4)return;window.__pfCapAB4=1;
 function tick(){
  document.querySelectorAll('.pfu-side-arrow').forEach(function(a){
   a.style.setProperty('z-index','140','important');
   a.style.setProperty('opacity','1','important');
   a.style.setProperty('pointer-events','auto','important');
  });
  document.querySelectorAll('.studio-caption').forEach(function(cap){
   if(cap.dataset.captions==='on'){
    cap.dataset.pfUserCap='1';cap.dataset.pfUserCapB='1';
    if(getComputedStyle(cap).display==='none')cap.style.setProperty('display','block','important');
   }
  });
 }
 tick();setInterval(tick,600);
 document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('.pfu-menu button');
  if(btn&&/^Captions/.test((btn.textContent||'').trim()))setTimeout(tick,40);
 },true);
})();

/* FINAL20261217AC safe-area: viewport-fit, notch reserve, measured sticky offsets */
(function(){
 if(window.__pfSafeAC)return;window.__pfSafeAC=1;
 try{
  var m=document.querySelector('meta[name="viewport"]');
  if(m&&!/viewport-fit/.test(m.content))m.content=m.content+', viewport-fit=cover';
  if(/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1))
   document.documentElement.classList.add('pf-notch');
 }catch(e){}
 function measure(){
  var p=document.querySelector('.pfu-maincol .studio .player,.player');
  if(p){var h=Math.round(p.getBoundingClientRect().height);
   if(h>0&&document.documentElement.style.getPropertyValue('--pf-player-h')!==h+'px')
    document.documentElement.style.setProperty('--pf-player-h',h+'px');}
 }
 measure();setInterval(measure,800);
 setInterval(function(){document.querySelectorAll('.studio-caption[data-captions="on"]').forEach(function(c){if(c.style.display!=='-webkit-box')c.style.setProperty('display','block','important') /* FINAL20261217AM */;});},700); /* FINAL20261217AI */ /* FINAL20261217AC caption clamp */
 window.addEventListener('resize',measure);
 window.addEventListener('orientationchange',function(){setTimeout(measure,250);});
})();
/* FINAL20261217AD semi-transparent captions */

/* FINAL20261217AE rAF sync rescale + hands-on strip + line marker */
(function(){
 if(window.__pfAE)return;window.__pfAE=1;
 function stripHands(){
  document.querySelectorAll('.pf-beat,.studio-scene-vis li,.studio-scene-vis tr').forEach(function(e){
   if(/hands[- ]on exercise/i.test(e.textContent||''))e.style.setProperty('display','none','important');});
 }
 stripHands();
 var lastBeat=-1,lastLine=null;
 function tick(){
  requestAnimationFrame(tick);
  var audio=document.querySelector('audio[id^="studio-audio"]');if(!audio)return;
  var beats=[].slice.call(document.querySelectorAll('.pf-beat'));if(!beats.length)return;
  var declared=parseFloat((document.querySelector('.pf-beats')||{}).dataset&&document.querySelector('.pf-beats').dataset.pfDuration)||0;
  var dur=audio.duration&&isFinite(audio.duration)?audio.duration:declared;
  var scale=(declared>0&&dur>0)?dur/declared:1;
  var t=audio.currentTime||0,idx=0;
  beats.forEach(function(b,i){var t0=parseFloat(b.dataset.t0)*scale,t1=parseFloat(b.dataset.t1)*scale;
   if(t>=t0&&t<t1)idx=i;});
  if(idx!==lastBeat){lastBeat=idx;
   beats.forEach(function(b,i){b.classList.toggle('pf-line-now',i===idx);});
   /* FINAL20261217AJ transcript paragraph owned by AH only */
  }
 }
 requestAnimationFrame(tick);
})();

/* FINAL20261217AF */

/* FINAL20261217AG transcript immediate current line, no Close */
(function(){
 if(window.__pfAG)return;window.__pfAG=1;
 var manualUntil=0;
 document.addEventListener('touchmove',function(e){if(e.target.closest&&e.target.closest('.pfu-tabpanel'))manualUntil=Date.now()+9000;},{passive:true});
 document.addEventListener('wheel',function(e){if(e.target.closest&&e.target.closest('.pfu-tabpanel'))manualUntil=Date.now()+9000;},{passive:true});
 function show(panel,force){
  if(!panel)return;
  panel.querySelectorAll('.pfu-panel-close').forEach(function(n){n.remove();});
  var d=panel.querySelector('details.studio-transcript');if(!d)return;
  if(!d.open)d.open=true;
  var sum=d.querySelector('summary');if(sum&&sum.style.display!=='none')sum.style.setProperty('display','none','important'); /* FINAL20261217AI */
  if(!force&&Date.now()<manualUntil)return;
  var line=d.querySelector('.pf-line-now')||d.querySelector('p');
  if(!line)return;
  /* FINAL20261217BH sentence line only, no whole para */
  var target=line.offsetTop-panel.clientHeight/2+line.offsetHeight/2;
  /* offsetTop is relative to offsetParent; use rects for accuracy */
  var pr=panel.getBoundingClientRect(),lr=line.getBoundingClientRect();
  target=panel.scrollTop+(lr.top-pr.top)-panel.clientHeight/2+lr.height/2;
  if(force||(panel.__pfLineAI!==line&&Math.abs(panel.scrollTop-target)>24)){panel.__pfLineAI=line;panel.scrollTop=Math.max(0,target);} /* FINAL20261217AI no refresh blink */
 }
 function tick(force){
  document.querySelectorAll('.pfu-panel-close').forEach(function(n){n.remove();});
  document.querySelectorAll('.pfu-tabpanel').forEach(function(p){show(p,force);});
 }
 document.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('.pfu-tabs button');
  if(b&&b.textContent.trim()==='Transcript'){manualUntil=0;setTimeout(function(){tick(true);},60);setTimeout(function(){tick(true);},300);}
 },true);
 tick(true);setInterval(function(){var a=document.querySelector('audio[id^="studio-audio"]');if(a&&!a.paused&&!a.ended)tick(false);},700); /* FINAL20261217AI stopped = no interval work */
})();

/* FINAL20261217AH single source: caption text = current transcript sentence.
   Beat notes anchor transcript char positions to audio time; interpolation
   between anchors picks ONE sentence used for both caption and line marker. */
(function(){
 if(window.__pfAH)return;window.__pfAH=1;
 function norm(s){return (s||'').replace(/\s+/g,' ').trim();}
 function sentences(text){
  /* FINAL20261217AL protect pacs.008, decimals, abbreviations */
  text=text.replace(/([A-Za-z0-9])\.([A-Za-z0-9])/g,'$1\u0001$2')
           .replace(/\b(e\.g|i\.e|etc|Mr|Mrs|Dr|vs|No)\./g,'$1\u0001');
  var out=[],re=/[^.!?]+[.!?]+["')\]]*\s*/g,m,last=0;
  while((m=re.exec(text))){if(m[0].trim())out.push({text:m[0].trim().split('\u0001').join('.'),start:m.index,end:m.index+m[0].length});last=re.lastIndex;}
  if(last<text.length&&text.slice(last).trim())out.push({text:text.slice(last).trim().split('\u0001').join('.'),start:last,end:text.length});
  return out.length?out:[{text:text,start:0,end:text.length}];
 }
 function build(audio){
  var id=audio.id.replace('studio-audio-','');
  var cap=document.getElementById('studio-caption-'+id);
  var tr=document.getElementById('studio-transcript-'+id);
  if(!cap||!tr)return null;
  var paras=[].slice.call(tr.querySelectorAll(':scope > p'));
  if(!paras.length)paras=[].slice.call(tr.querySelectorAll('p'));
  if(!paras.length)return null;
  var joined='',sents=[];
  paras.forEach(function(p,pi){
   var base=joined.length;var txt=norm(p.textContent);
   sentences(txt).forEach(function(s){ /* FINAL20261217AS pause-weighted timing */
    var w=s.text.length+((s.text.match(/[.!?]/g)||[]).length*10)+((s.text.match(/,/g)||[]).length*3);
    sents.push({text:s.text,para:pi,start:base+s.start,end:base+s.end,w:w});});
   joined+=txt+' ';
  });
  var __w=0;sents.forEach(function(s){s.wstart=__w;__w+=s.w;s.wend=__w;});
  var beatsEl=document.getElementById('pf-beats-'+id)||document.querySelector('.pf-beats');
  var declared=beatsEl?parseFloat(beatsEl.dataset.pfDuration)||0:0;
  var anchors=[{t:0,pos:0}];
  if(beatsEl){
   var searchFrom=0;
   [].slice.call(beatsEl.querySelectorAll('.pf-beat')).forEach(function(b){
    var spans=b.querySelectorAll('span span,span');
    var note='';
    /* note is the span after the title span */
    var title=b.querySelector('.pf-beat-title');
    var all=[].slice.call(b.querySelectorAll('span'));
    for(var i=0;i<all.length;i++){var tx=norm(all[i].textContent);
     if(title&&tx===norm(title.textContent))continue;
     if(/^(Now playing|Selected point)$/.test(tx))continue;
     if(tx.length>note.length&&tx.length<400)note=tx;}
    var t0=parseFloat(b.dataset.t0)||0;
    if(note){
     var at=joined.indexOf(note.slice(0,60),searchFrom);
     if(at<0)at=joined.indexOf(note.slice(0,40));
     if(at>=0){anchors.push({t:t0,pos:at});searchFrom=at+1;}
     else if(declared>0){anchors.push({t:t0,pos:Math.round(joined.length*t0/declared)});} /* BG drift anchor */
    }
   });
  }
  anchors.sort(function(a,b){return a.t-b.t;});
  var mono=[],maxPos=0;
  anchors.forEach(function(a){if(a.pos>=maxPos){mono.push(a);maxPos=a.pos;}});
  return {audio:audio,cap:cap,paras:paras,sents:sents,total:joined.length,
          anchors:mono,declared:declared,last:-1,lastPara:-1};
 }
 var units=[];
 function init(){
  document.querySelectorAll('audio[id^="studio-audio-"]').forEach(function(a){
   if(a.__pfAH)return;var u=build(a);if(u){a.__pfAH=u;units.push(u);}
  });
 }
 function sentenceAt(u,t,dur){
  var scale=(u.declared>0&&dur>0)?dur/u.declared:1;
  function wpos(cp){var r=0;for(var i=0;i<u.sents.length;i++){var s=u.sents[i];
    if(cp<=s.start)return s.wstart;if(cp<s.end)return s.wstart+(cp-s.start)/Math.max(1,s.end-s.start)*s.w;r=s.wend;}return r;}
  var pts=u.anchors.map(function(a){return{t:a.t*scale,pos:wpos(a.pos)};});
  pts.push({t:dur||1,pos:u.sents.length?u.sents[u.sents.length-1].wend:u.total}); /* FINAL20261217AS */
  var pos=u.total;
  for(var i=0;i<pts.length-1;i++){
   if(t>=pts[i].t&&t<=pts[i+1].t){
    var span=pts[i+1].t-pts[i].t;
    var f=span>0?(t-pts[i].t)/span:0;
    pos=pts[i].pos+f*(pts[i+1].pos-pts[i].pos);break;
   }
  }
  if(t<pts[0].t)pos=0;
  for(var j=0;j<u.sents.length;j++)if(pos<u.sents[j].wend)return j; /* FINAL20261217AS weighted */
  return u.sents.length-1;
 }
 function tick(){
  requestAnimationFrame(tick);
  if(!units.length)init();
  units.forEach(function(u){
   var dur=(u.audio.duration&&isFinite(u.audio.duration))?u.audio.duration:u.declared;
   if(!dur)return;
   var idx=sentenceAt(u,u.audio.currentTime||0,dur);
   var s=u.sents[idx];if(!s)return;
   if(u.audio.paused&&idx===u.last&&s.para===u.lastPara&&u.paras[s.para]&&u.paras[s.para].classList.contains('pf-line-now'))return; /* FINAL20261217AI paused no repaint */
   if(idx!==u.last||!u.cap.querySelector('.pf-ah-cap-text')||u.cap.querySelector('.pf-ah-cap-text').textContent!==s.text){ /* FINAL20261217AM caption=highlight sentence */
    u.last=idx;
    var span=u.cap.querySelector('.pf-ah-cap-text');
    if(!span){u.cap.innerHTML='';span=document.createElement('span');
     span.className='pf-ah-cap-text';u.cap.appendChild(span);}
    span.textContent=s.text; /* FINAL20261217AL exact transcript sentence */
    u.cap.style.setProperty('font-size',s.text.length>220?'11px':s.text.length>150?'12.5px':s.text.length>100?'13.5px':'15px','important');
    u.cap.dataset.pfAhSentence=s.text;
    u.cap.dataset.pfuShort=s.text;u.cap.dataset.pfuFull='';
   }
   var st=window.PA_STUDIOS&&PA_STUDIOS[u.audio.id.replace('studio-audio-','')];
   var on=st?!!st.captions:u.cap.dataset.captions==='on';
   if(on&&u.cap.dataset.pfUserCapB!=='1')u.cap.dataset.pfUserCapB='1';
   var capState=on?'on':'off';
   if(u.cap.dataset.captions!==capState)u.cap.dataset.captions=capState;
   var capDisp=on?'block':'none'; /* FINAL20261217AM no clamp box */
   if(u.__pfCapDisp!==capDisp){u.__pfCapDisp=capDisp;
    u.cap.style.setProperty('display',capDisp,'important');} /* FINAL20261217AI write on change */
   if(s.para!==u.lastPara||!(u.paras[s.para]&&u.paras[s.para].classList.contains('pf-line-now'))){
    u.lastPara=s.para;
    u.paras.forEach(function(p){p.classList.remove('pf-line-now');}); /* FINAL20261217BH sentence only */
   }
  });
 }
 init();[600,1800,4000].forEach(function(ms){setTimeout(init,ms);});
 requestAnimationFrame(tick);
})();

/* FINAL20261217AI paused-stable + whole-scene centred fit, write-on-change */
(function(){
 if(window.__pfAI)return;window.__pfAI=1;
 function setPaused(){
  var a=document.querySelector('audio[id^="studio-audio"]');
  var paused=!a||a.paused||a.ended;
  if(document.body.__pfPausedAI!==paused){document.body.__pfPausedAI=paused;
   document.body.classList.toggle('pf-audio-paused',paused);}
 }
 ['play','pause','ended','seeked'].forEach(function(n){
  document.addEventListener(n,setPaused,true);});
 setPaused();
 function fit(){
  setPaused();
  document.querySelectorAll('.player .studio-scene-vis').forEach(function(vis){
   if(vis.offsetParent===null&&getComputedStyle(vis).display==='none')return;
   var player=vis.closest('.player'),canvas=vis.closest('.studio-canvas');
   if(!player||!canvas)return;
   var pw=player.classList.contains('pf-fs-land')?canvas.clientWidth:player.clientWidth,ph=player.classList.contains('pf-fs-land')?canvas.clientHeight:player.clientHeight; /* FINAL20261217BI land fit */
   if(!pw||!ph)return;
   var fs=player.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===player;
   var availW=pw; /* FINAL20261217AK fit screen full width */
   var availH=fs?ph:Math.max(120,ph-52); /* FINAL20261217AV fs centred middle fit max */
   var vh=506; /* FINAL20261217AJ design stage height */
   var scale=Math.min(availW/980,availH/vh);
   var x=Math.max(0,(pw-980*scale)/2);
   var y=Math.max(0,(availH-vh*scale)/2); /* FINAL20261217AS centred above bar */
   var tr='translate('+Math.round(x)+'px,'+Math.round(y)+'px) scale('+scale.toFixed(4)+')';
   if(vis.style.height!=='506px')vis.style.setProperty('height','506px','important'); /* FINAL20261217AJ design height pin */
   if(vis.__pfTrAI!==tr||vis.style.transform!==tr){
    vis.__pfTrAI=tr;
    vis.style.setProperty('transform',tr,'important');
    vis.style.setProperty('transform-origin','0 0','important');
   }
  });
 }
 fit();
 /* BQ no interval fit AI */
 window.addEventListener('resize',function(){setTimeout(fit,30);setTimeout(fit,300);});
 document.addEventListener('fullscreenchange',function(){setTimeout(fit,30);setTimeout(fit,300);setTimeout(fit,700);});
 document.addEventListener('click',function(){setTimeout(fit,60);setTimeout(fit,350);},true);
})();

/* FINAL20261217AM labels, notes delete, fs close/help sync */
(function(){if(window.__pfAM)return;window.__pfAM=1;
 function tick(){
  var fs=document.querySelector('.player.pf-pseudo-fullscreen,.player:fullscreen');
  document.body.classList.toggle('pf-fs-open',!!fs);
  if(fs){var bar=fs.querySelector('.playerbar');if(bar){bar.style.setProperty('display','none','important') /* FINAL20261217AW no fs bar */;bar.style.setProperty('visibility','visible','important');bar.style.setProperty('opacity','1','important');}
   var cl=fs.querySelector('.pf-fs-close,.pfu-close-fs');if(cl){cl.style.setProperty('display','block','important');cl.style.setProperty('z-index','2147483002','important');}}
  document.querySelectorAll('a,button,div').forEach(function(el){
   if(el.children.length===0&&/Need help/.test(el.textContent||'')){
    var pill=el.closest('a,button')||el.parentElement||el;pill.classList.add('pf-help-pill-z');
    pill.style.setProperty('display',fs?'none':'','important');}});
  document.querySelectorAll('.player .studio-caption').forEach(function(c){c.style.setProperty('bottom','78px','important');}); /* FINAL20261217AM caption above controls inline */
  /* captions label unambiguous everywhere */
  if(window.PA_STUDIOS)Object.keys(PA_STUDIOS).forEach(function(id){var st=PA_STUDIOS[id];
   var label=st&&st.captions?'Captions: On':'Captions: Off';
   var b=document.getElementById('studio-captions-'+id);if(b&&b.textContent!==label)b.textContent=label;
   document.querySelectorAll('.pfu-menu button').forEach(function(mb){
    if(/^Captions/.test((mb.textContent||'').trim())&&mb.textContent.trim()!==label)mb.textContent=label;});});
  /* notes delete only when saved note exists */
  document.querySelectorAll('[id^="studio-note-editor-"]').forEach(function(ed){
   var ta=ed.querySelector('textarea');if(!ta)return;
   var key=ta.id.replace('studio-note-text-','');var saved='';
   try{saved=localStorage.getItem('pa-note-'+key)||localStorage.getItem('pa-note-'+key.replace(/^studio-/,''))||'';}catch(e){}
   ed.querySelectorAll('.pf-note-delete').forEach(function(d){d.classList.toggle('pf-note-empty',!saved.trim());});
   var view=ed.querySelector('.pf-note-saved-text');if(view&&!saved.trim())view.style.display='none';});
 }
 tick();setInterval(tick,800);
 document.addEventListener('click',function(){setTimeout(tick,60);setTimeout(tick,400);},true);
 document.addEventListener('fullscreenchange',function(){setTimeout(tick,60);});
})();
/* FINAL20261217AN force-live AM, no-store */

/* FINAL20261217AO icons + free tabs/captions, handlers untouched */
(function(){if(window.__pfAO)return;window.__pfAO=1;
 var P={play:'M8 5v14l11-7z',pause:'M6 5h4v14H6zM14 5h4v14h-4z',
 back:'M12 5V1L6 7l6 6V9c3.3 0 6 2.7 6 6s-2.7 6-6 6-6-2.7-6-6H4c0 4.4 3.6 8 8 8s8-3.6 8-8-3.6-8-8-8z',
 fwd:'M12 5V1l6 6-6 6V9c-3.3 0-6 2.7-6 6s2.7 6 6 6 6-2.7 6-6h2c0 4.4-3.6 8-8 8s-8-3.6-8-8 3.6-8 8-8z',
 vol:'M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z',
 mute:'M3 9v6h4l5 5V4L7 9H3zm13.6 3 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4L13.8 12l-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4L16.6 12z',
 cc:'M19 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm-8 7H9.5v-.5h-2V13h2v-.5H11V14H9a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h2v2H9.5v.5h2V11zm7 0h-1.5v-.5h-2V13h2v-.5H18V14h-2a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h2v2h-1.5v.5h2V11z',
 full:'M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z',
 menu:'M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
 speed:'M12 4a8 8 0 1 0 8 8h-2a6 6 0 1 1-6-6v2.3L16.5 6 15 4.5 12 7.5V4z'};
 function svg(n){return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+P[n]+'"/></svg>';}
 function iconFor(b){
  var l=((b.getAttribute('aria-label')||'')+' '+(b.title||'')).toLowerCase();
  if(/play|pause/.test(l))return 'play';if(/back 10/.test(l))return 'back';
  if(/forward 10/.test(l))return 'fwd';if(/mute|volume/.test(l))return 'vol';
  if(/caption/.test(l))return 'cc';if(/fullscreen/.test(l))return 'full';
  if(/setting|menu/.test(l))return 'menu';if(/speed/.test(l))return 'speed';return null;}
 function icons(){
  document.querySelectorAll('.playerbar .ctrl-btn,.pf-free-bar button').forEach(function(b){
   var n=iconFor(b);if(!n)return;
   var audio=document.querySelector('audio');var vid=b.closest('.pf-free-player')&&b.closest('.pf-free-player').querySelector('video');
   var media=vid||audio;
   if(n==='play'&&media)n=media.paused?'play':'pause';
   if(n==='vol'&&media&&media.muted)n='mute';
   var key=n+(n==='speed'?b.textContent.trim():'');
   if(b.__pfAOIcon===key)return;b.__pfAOIcon=key;
   var txt=n==='speed'?'<span class="pf-ico-txt">'+b.textContent.trim()+'</span>':'';
   if(n==='back'||n==='fwd')txt='<span class="pf-ico-txt">10</span>';
   b.innerHTML=svg(n)+txt;});
 }
 function freeTabs(){
  document.querySelectorAll('.pf-free-player').forEach(function(wrap){
   if(wrap.__pfAOTabs)return;wrap.__pfAOTabs=1;
   var v=wrap.querySelector('video');if(!v)return;
   var title=v.getAttribute('aria-label')||'Free lesson';
   var cap=document.createElement('div');cap.className='pf-free-caption';cap.textContent=title;wrap.appendChild(cap);
   var bar=wrap.querySelector('.pf-free-bar');
   if(bar&&!bar.querySelector('[data-a="cc"]')){
    var cc=document.createElement('button');cc.type='button';cc.dataset.a='cc';
    cc.setAttribute('aria-label','Captions');cc.title='Captions: Off';
    cc.addEventListener('click',function(){cap.classList.toggle('on');
     cc.title=cap.classList.contains('on')?'Captions: On':'Captions: Off';});
    var full=bar.querySelector('[data-a="full"]');bar.querySelector('.pf-free-row').insertBefore(cc,full);}
   var card=wrap.closest('article,section,li,div');
   var desc='';if(card){var ps=card.querySelectorAll('p');for(var i=0;i<ps.length;i++){var t=ps[i].textContent.trim();if(t.length>40){desc=t;break;}}}
   var tabs=document.createElement('div');tabs.className='pf-free-tabs';tabs.setAttribute('role','tablist');
   var panel=document.createElement('div');panel.className='pf-free-panel';
   var names=['Overview','Transcript','Notes','Resources'];
   function show(name){
    tabs.querySelectorAll('button').forEach(function(b){b.setAttribute('aria-selected',b.textContent===name?'true':'false');});
    if(name==='Overview')panel.innerHTML='<h3></h3><p></p>';
    else if(name==='Transcript')panel.innerHTML='<p>Turn on Captions in the player controls. A full transcript for this free video is being prepared.</p>';
    else if(name==='Notes'){panel.innerHTML='<textarea aria-label="Your notes" placeholder="Write your notes"></textarea><p><button type="button">Save note</button> <button type="button">Delete note</button></p><p class="pf-free-saved"></p>';
     var ta=panel.querySelector('textarea'),sv=panel.querySelector('.pf-free-saved');
     var key='pf-free-note-'+title;try{ta.value=localStorage.getItem(key)||'';}catch(e){}
     sv.textContent=ta.value;
     panel.querySelectorAll('button')[0].onclick=function(){try{localStorage.setItem(key,ta.value);}catch(e){}sv.textContent=ta.value;};
     panel.querySelectorAll('button')[1].onclick=function(){try{localStorage.removeItem(key);}catch(e){}ta.value='';sv.textContent='';};}
    else panel.innerHTML='<p><a href="/free-lessons">All free lessons</a> &middot; <a href="/courses">Browse courses</a></p>';
    if(name==='Overview'){panel.querySelector('h3').textContent=title;panel.querySelector('p').textContent=desc||title;}
   }
   names.forEach(function(n){var b=document.createElement('button');b.type='button';b.textContent=n;
    b.setAttribute('role','tab');b.addEventListener('click',function(){show(n);});tabs.appendChild(b);});
   wrap.parentNode.insertBefore(panel,wrap.nextSibling);
   wrap.parentNode.insertBefore(tabs,panel);show('Overview');
  });
 }
 function tick(){icons();freeTabs();}
 tick();
 document.addEventListener('click',function(){setTimeout(tick,80);},true);
})();
/* FINAL20261217AP canvas min-height + header */

/* FINAL20261217AP no-rotate fs, scene scale, single cue */
(function(){if(window.__pfAP)return;window.__pfAP=1;
 function fit(){
  document.querySelectorAll('.player').forEach(function(p){
   if(p.classList.contains('pf-pseudo-fullscreen')){
    ['transform','transform-origin','left','top','right','bottom','width','height','position'].forEach(function(k){p.style.removeProperty(k);});
    p.__pfFsKeyAA=null;
   }
   var vis=p.querySelector('.studio-scene-vis');if(!vis)return;
   var _c=p.querySelector('.studio-canvas');var pw=p.classList.contains('pf-fs-land')&&_c?_c.clientWidth:p.clientWidth,ph=p.classList.contains('pf-fs-land')&&_c?_c.clientHeight+52:p.clientHeight;if(!pw||!ph)return;
   var scale=Math.min(pw/980,Math.max(120,ph-52)/506); /* FINAL20261217BI land fit */ /* FINAL20261217AS scene above bar */
   var x=Math.round((pw-980*scale)/2),y=Math.round(Math.max(0,(Math.max(120,ph-52)-506*scale)/2)); /* FINAL20261217AS */
   var tr='translate('+x+'px,'+y+'px) scale('+scale+')';
   if(vis.__pfTrAP!==tr){vis.__pfTrAP=tr;vis.style.setProperty('transform',tr,'important');vis.style.setProperty('transform-origin','0 0','important');}
  });
  /* single cue: caption text = highlighted transcript sentence (AH dataset) */
  document.querySelectorAll('.player .studio-caption').forEach(function(c){
   var s=c.dataset.pfAhSentence;if(!s)return;
   var span=c.querySelector('.pf-ah-cap-text');
   if(span&&span.textContent!==s)span.textContent=s;
  });
 }
 fit();
 window.addEventListener('resize',fit);document.addEventListener('fullscreenchange',fit);
 document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('[data-action="fullscreen"],.ctrl-fullscreen,[aria-label="Fullscreen"],[title="Fullscreen"],[data-a="full"]');
  if(!btn)return;
  var p=btn.closest('.player,.pf-free-player');if(!p)return;
  setTimeout(function(){
   /* native first on next frames; pseudo (no rotate) already toggled by core */
   if(!document.fullscreenElement&&!p.classList.contains('pf-pseudo-fullscreen')){
    var req=p.requestFullscreen||p.webkitRequestFullscreen;
    if(req){try{var r=req.call(p);if(r&&r.catch)r.catch(function(){p.classList.add('pf-pseudo-fullscreen');});}catch(err){p.classList.add('pf-pseudo-fullscreen');}}
    else p.classList.add('pf-pseudo-fullscreen');
   }
   /* FINAL20261217AV no screen turn rotate, keep orientation */
   fit();
  },120);
 },true);
})();

/* FINAL20261217AQ no-rotate fs, scene scale, single cue */
(function(){if(window.__pfAQ)return;window.__pfAQ=1;
 function fit(){
  document.querySelectorAll('.player').forEach(function(p){
   if(p.classList.contains('pf-pseudo-fullscreen')){
    ['transform','transform-origin','left','top','right','bottom','width','height','position'].forEach(function(k){p.style.removeProperty(k);});
    p.__pfFsKeyAA=null;
   }
   var vis=p.querySelector('.studio-scene-vis');if(!vis)return;
   var _c=p.querySelector('.studio-canvas');var pw=p.classList.contains('pf-fs-land')&&_c?_c.clientWidth:p.clientWidth,ph=p.classList.contains('pf-fs-land')&&_c?_c.clientHeight+52:p.clientHeight;if(!pw||!ph)return;
   var scale=Math.min(pw/980,Math.max(120,ph-52)/506); /* FINAL20261217BI land fit */ /* FINAL20261217AS scene above bar */
   var x=Math.round((pw-980*scale)/2),y=Math.round(Math.max(0,(Math.max(120,ph-52)-506*scale)/2)); /* FINAL20261217AS */
   var tr='translate('+x+'px,'+y+'px) scale('+scale+')';
   if(vis.__pfTrAQ!==tr){vis.__pfTrAQ=tr;vis.style.setProperty('transform',tr,'important');vis.style.setProperty('transform-origin','0 0','important');}
  });
  /* single cue: caption text = highlighted transcript sentence (AH dataset) */
  document.querySelectorAll('.player .studio-caption').forEach(function(c){
   var s=c.dataset.pfAhSentence;if(!s)return;
   var span=c.querySelector('.pf-ah-cap-text');
   if(span&&span.textContent!==s)span.textContent=s;
  });
 }
 fit();
 window.addEventListener('resize',fit);document.addEventListener('fullscreenchange',fit);
 document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('[data-action="fullscreen"],.ctrl-fullscreen,[aria-label="Fullscreen"],[title="Fullscreen"],[data-a="full"]');
  if(!btn)return;
  var p=btn.closest('.player,.pf-free-player');if(!p)return;
  setTimeout(function(){
   /* native first on next frames; pseudo (no rotate) already toggled by core */
   if(!document.fullscreenElement&&!p.classList.contains('pf-pseudo-fullscreen')){
    var req=p.requestFullscreen||p.webkitRequestFullscreen;
    if(req){try{var r=req.call(p);if(r&&r.catch)r.catch(function(){p.classList.add('pf-pseudo-fullscreen');});}catch(err){p.classList.add('pf-pseudo-fullscreen');}}
    else p.classList.add('pf-pseudo-fullscreen');
   }
   /* FINAL20261217AV no screen turn rotate, keep orientation */
   fit();
  },120);
 },true);
})();

/* FINAL20261217AR help message icon + scene above bar */
(function(){if(window.__pfAR)return;window.__pfAR=1;
 var ico='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z"/></svg>';
 function tick(){
  document.querySelectorAll('a,button,div').forEach(function(el){
   if(el.children.length===0&&/^\s*(\?|Need help\?)\s*$/.test(el.textContent||'')){
    var pill=el.closest('a,button')||el;pill.classList.add('pf-help-pill-z');
    if(!pill.__pfAR){pill.__pfAR=1;pill.innerHTML=ico+'<span>Need help?</span>';}
   }});
  document.querySelectorAll('.player').forEach(function(p){
   var vis=p.querySelector('.studio-scene-vis');if(!vis)return;
   var _c=p.querySelector('.studio-canvas');var pw=p.classList.contains('pf-fs-land')&&_c?_c.clientWidth:p.clientWidth,ph=p.classList.contains('pf-fs-land')&&_c?_c.clientHeight+52:p.clientHeight;if(!pw||!ph)return;
   var availH=Math.max(120,ph-52); /* FINAL20261217BI land fit */
   var scale=Math.min(pw/980,availH/506);
   var x=Math.round((pw-980*scale)/2),y=Math.round(Math.max(0,(availH-506*scale)/2));
   var tr='translate('+x+'px,'+y+'px) scale('+scale+')';
   if(vis.__pfTrAR!==tr){vis.__pfTrAR=tr;vis.__pfTrAQ=tr;
    vis.style.setProperty('transform',tr,'important');}
   var cap=p.querySelector('.studio-caption');
   if(cap)cap.style.setProperty('bottom','58px','important');
  });
 }
 tick();/* BQ no interval AR */window.addEventListener('resize',tick);
})();

/* FINAL20261217AS remove CC button/menu, transcript remains */
(function(){if(window.__pfAS)return;window.__pfAS=1;
 function tick(){
  document.querySelectorAll('.studio-caption,.pf-free-caption').forEach(function(c){
   c.style.setProperty('display','none','important');c.dataset.captions='off';});
  document.querySelectorAll('[id^="studio-captions-"],.ctrl-captions,[data-a="cc"],[aria-label="Captions"],[title^="Captions"]').forEach(function(b){b.remove();});
  document.querySelectorAll('.pfu-menu button,.ctrl-popover button,[id^="studio-settings-"] button').forEach(function(b){
   if(/caption/i.test(b.textContent||''))b.remove();});
  if(window.PA_STUDIOS)Object.keys(PA_STUDIOS).forEach(function(id){if(PA_STUDIOS[id])PA_STUDIOS[id].captions=false;});
 }
 tick();setInterval(tick,500);document.addEventListener('click',function(){setTimeout(tick,60);},true);
})();

/* FINAL20261217AT clean bar only, no caption text */
(function(){if(window.__pfAT)return;window.__pfAT=1;
 function tick(){
  document.querySelectorAll('.playerbar button,.pf-free-bar button').forEach(function(b){
   var l=((b.getAttribute('aria-label')||'')+' '+(b.title||'')+' '+(b.dataset.a||'')).toLowerCase();
   if(/caption/.test(l)||b.dataset.a==='cc')b.remove(); /* FINAL20261217AU keep fs controls */});
  document.querySelectorAll('.studio-caption,.pf-free-caption').forEach(function(c){c.style.setProperty('display','none','important');}); /* keep node: transcript timing source */
 }
 tick();
})();

/* FINAL20261217AW iOS overlay controls all work, auto-hide playing */
(function(){if(window.__pfAW)return;window.__pfAW=1;
 var I={close:'M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z',
 vol:'M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z',
 mute:'M3 9v6h4l5 5V4L7 9H3zm13.6 3 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4L13.8 12l-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4L16.6 12z',
 back:'M12 5V1L6 7l6 6V9c3.3 0 6 2.7 6 6s-2.7 6-6 6-6-2.7-6-6H4c0 4.4 3.6 8 8 8s8-3.6 8-8-3.6-8-8-8z',
 fwd:'M12 5V1l6 6-6 6V9c-3.3 0-6 2.7-6 6s2.7 6 6 6 6-2.7 6-6h2c0 4.4-3.6 8-8 8s-8-3.6-8-8 3.6-8 8-8z',
 play:'M8 5v14l11-7z',pause:'M6 5h4v14H6zM14 5h4v14h-4z'};
 function svg(n){return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+I[n]+'"/></svg>';}
 function fmt(t){t=Math.max(0,Math.floor(t||0));return Math.floor(t/60)+':'+('0'+t%60).slice(-2);}
 function media(p){return p.querySelector('audio,video')||document.querySelector('audio[id^="studio-audio"]');}
 function build(p){
  if(p.__pfAW)return;p.__pfAW=1;
  var ov=document.createElement('div');ov.className='pf-ios-ov';
  ov.innerHTML='<div class="pf-ios-top"><button class="pf-ios-btn" data-a="close" aria-label="Close">'+svg('close')+'</button>'+
   '<button class="pf-ios-btn" data-a="vol" aria-label="Volume">'+svg('vol')+'</button></div>'+
   '<div class="pf-ios-centre"><button class="pf-ios-btn" data-a="back" aria-label="Back 10 seconds">'+svg('back')+'</button>'+
   '<button class="pf-ios-btn pf-ios-play" data-a="play" aria-label="Play">'+svg('play')+'</button>'+
   '<button class="pf-ios-btn" data-a="fwd" aria-label="Forward 10 seconds">'+svg('fwd')+'</button></div>'+
   '<div class="pf-ios-menu" role="menu"></div>'+
   '<div class="pf-ios-bottom"><span class="pf-ios-time">0:00</span><input type="range" min="0" max="1000" value="0" aria-label="Seek"><span class="pf-ios-time pf-ios-dur">0:00</span>'+
   '<button class="pf-ios-speed" data-a="speed" aria-label="Playback speed">1x</button></div>';
  p.appendChild(ov);
  var menu=ov.querySelector('.pf-ios-menu');
  [0.75,1,1.25,1.5,2].forEach(function(r){
   var b=document.createElement('button');b.textContent=r+'x';b.dataset.rate=r;
   b.onclick=function(e){e.stopPropagation();var m=media(p);if(m)m.playbackRate=r;
    ov.querySelector('.pf-ios-speed').textContent=r+'x';menu.classList.remove('on');show(p);};
   menu.appendChild(b);});
  ov.addEventListener('click',function(e){
   var b=e.target.closest('[data-a]');var m=media(p);
   if(!b){if(m&&!m.paused)show(p);return;}
   e.stopPropagation();
   var a=b.dataset.a;
   if(a==='close'){if(window.__pfExitFullscreenAB)window.__pfExitFullscreenAB();
    p.classList.remove('pf-pseudo-fullscreen');document.body.style.overflow='';
    if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen().catch(function(){});}
   else if(!m)return;
   else if(a==='play'){if(m.paused){var r=m.play();if(r&&r.catch)r.catch(function(){});}else m.pause();}
   else if(a==='back')m.currentTime=Math.max(0,(m.currentTime||0)-10);
   else if(a==='fwd')m.currentTime=Math.min(m.duration||1e9,(m.currentTime||0)+10);
   else if(a==='vol'){m.muted=!m.muted;b.innerHTML=svg(m.muted?'mute':'vol');}
   else if(a==='speed')menu.classList.toggle('on');
   show(p);sync(p);
  });
  var seek=ov.querySelector('input[type="range"]');
  seek.addEventListener('input',function(e){e.stopPropagation();var m=media(p);
   if(m&&m.duration)m.currentTime=seek.value/1000*m.duration;show(p);});
  seek.addEventListener('click',function(e){e.stopPropagation();});
 }
 function show(p){var ov=p.querySelector('.pf-ios-ov');if(!ov)return;
  ov.classList.add('on');p.__pfAWUntil=Date.now()+2000; /* FINAL20261217BH */}
 function sync(p){
  var ov=p.querySelector('.pf-ios-ov');if(!ov)return;
  var m=media(p);var fs=p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p;
  if(!fs&&!p.classList.contains('pf-bh-tap')){if(p.__pfBHhide)ov.classList.remove('on');} /* FINAL20261217BH centre normal */
  if(!m)return;
  var paused=m.paused||m.ended;
  if((paused&&!p.__pfBHhide)||Date.now()<(p.__pfAWUntil||0))ov.classList.add('on');else ov.classList.remove('on'); /* FINAL20261217BH hide 2s */
  var play=ov.querySelector('[data-a="play"]');
  var want=paused?'play':'pause';
  if(play.__icon!==want){play.__icon=want;play.innerHTML=svg(want);play.setAttribute('aria-label',paused?'Play':'Pause');}
  var vol=ov.querySelector('[data-a="vol"]');
  var vw=m.muted?'mute':'vol';
  if(vol.__icon!==vw){vol.__icon=vw;vol.innerHTML=svg(vw);}
  ov.querySelector('.pf-ios-time').textContent=fmt(m.currentTime);
  ov.querySelector('.pf-ios-dur').textContent=fmt(m.duration);
  var seek=ov.querySelector('input[type="range"]');
  if(!p.__pfDrag&&document.activeElement!==seek&&m.duration)seek.value=Math.round((m.currentTime||0)/m.duration*1000);
  var sp=ov.querySelector('.pf-ios-speed');
  var label=(m.playbackRate||1)+'x';if(sp.textContent!==label)sp.textContent=label;
 }
 function tick(){document.querySelectorAll('.player,.pf-free-player').forEach(function(p){build(p);sync(p);});}
 tick();setInterval(tick,400);
 document.addEventListener('click',function(e){
  var p=e.target.closest&&e.target.closest('.player,.pf-free-player');
  if(p&&(p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p))show(p);
 },true);
 document.addEventListener('fullscreenchange',tick);
})();

/* FINAL20261217AX fullscreen choice landscape centred seek help free courses durations */
(function(){if(window.__pfAX)return;window.__pfAX=1;
 function playerOf(b){return b.closest('.player,.pf-free-player')||document.querySelector('.player');}
 function choice(p){
  var c=p.querySelector('.pf-fs-choice');
  if(!c){c=document.createElement('div');c.className='pf-fs-choice';
   c.innerHTML='<button data-mode="land">Landscape fullscreen<small>Whole screen, turned</small></button><button data-mode="centre">Centred fullscreen<small>Middle of screen, no turn</small></button>';
   c.addEventListener('click',function(e){var b=e.target.closest('[data-mode]');if(!b)return;e.stopPropagation();
    p.classList.remove('pf-fs-land','pf-fs-centre');p.classList.add(b.dataset.mode==='land'?'pf-fs-land':'pf-fs-centre','pf-pseudo-fullscreen');
    document.body.style.overflow='hidden';document.body.classList.add('pf-fs-open');c.classList.remove('on');
    var m=p.querySelector('audio,video');if(m&&m.paused){/* paused overlay shows via AW sync */}});
   p.appendChild(c);}
  return c;
 }
 window.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('[data-action="fullscreen"],.ctrl-fullscreen,[aria-label="Fullscreen"],[title="Fullscreen"],[data-a="full"]');
  if(!b)return;var p=playerOf(b);if(!p)return;
  if(p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p)return; /* exit handled elsewhere */
  e.preventDefault();e.stopImmediatePropagation();choice(p).classList.add('on');
 },true);
 function fmt(t){t=Math.max(0,Math.floor(t||0));return Math.floor(t/60)+':'+('0'+t%60).slice(-2);}
 function tick(){
  document.querySelectorAll('a,button').forEach(function(el){
   if(/Need help/.test(el.textContent||'')){el.classList.add('pf-help-pill-z');el.style.setProperty('font-size','13px','important');el.style.setProperty('bottom','calc(14px + env(safe-area-inset-bottom,0px))','important');
    el.style.setProperty('font-size','11px','important');el.style.setProperty('padding','6px 9px','important');
    el.style.setProperty('max-width','120px','important');el.style.setProperty('width','auto','important');}});
  document.querySelectorAll('.player,.pf-free-player').forEach(function(p){
   if(!p.classList.contains('pf-pseudo-fullscreen'))p.classList.remove('pf-fs-land','pf-fs-centre');
   if(p.classList.contains('pf-fs-centre'))p.style.setProperty('transform','none','important');
   if(p.classList.contains('pf-fs-land'))p.style.setProperty('transform','translate(-50%,-50%) rotate(90deg)','important');
   var m=p.querySelector('audio,video');
   if(m&&m.duration&&isFinite(m.duration)){
    p.querySelectorAll('.pf-ios-dur').forEach(function(el){el.textContent=fmt(m.duration);});}
  });
  if(/\/courses/.test(location.pathname)){
   var heads=[...document.querySelectorAll('h1,h2,h3')];
   var free=heads.find(h=>/Start free/i.test(h.textContent||''));
   if(free&&!document.querySelector('.pf-free-cards')){
    var d=document.createElement('div');d.className='pf-free-cards';
    d.innerHTML='<a href="/free-lessons">Watch 8 free video lessons<small>Same player, free after free sign-in</small></a>';
    free.parentNode.insertBefore(d,free.nextSibling);}
   if(!document.querySelector('.pf-courses-nav')&&heads.length){
    var nav=document.createElement('nav');nav.className='pf-courses-nav';
    nav.innerHTML='<a href="/free-lessons">Free lessons</a><a href="#integrated">Integrated</a><a href="#career-vault">Career Vault</a><a href="#all-in-one">All-in-One</a><a href="#smaller-courses">Smaller courses</a>';
    heads[0].parentNode.insertBefore(nav,heads[0].nextSibling);
    heads.forEach(function(h){var t=(h.textContent||'').toLowerCase();
     if(/integrated/.test(t)&&!h.id)h.id='integrated';
     if(/career vault/.test(t)&&!h.id)h.id='career-vault';
     if(/all-in-one|all in one/.test(t)&&!h.id)h.id='all-in-one';
     if(/smaller|individual course/.test(t)&&!h.id)h.id='smaller-courses';});}
  }
 }
 tick();
})();

/* FINAL20261217AY clarity courses home lesson free pricing nav */
(function(){if(window.__pfAY)return;window.__pfAY=1;
 var T=function(e){return (e.textContent||'').trim().replace(/\s+/g,' ');};
 function owned(){try{var c=JSON.parse(localStorage.getItem('pa-owned-cache-v1')||'null');
  return !!(c&&(c.isAdmin||(c.owned&&Object.keys(c.owned).some(function(k){return c.owned[k];}))));}catch(e){return false;}}
 function home(){
  if(!/^\/(index\.html)?$/.test(location.pathname))return;
  if(document.querySelector('.pf-clarity-cta'))return;
  var h=[].slice.call(document.querySelectorAll('h1,h2')).find(function(e){return T(e).indexOf('Understand Payments.')===0;});
  if(!h)return;var hero=h.closest('section,header,main,div');if(hero)hero.classList.add('pf-clarity-hero');
  var c=document.createElement('div');c.className='pf-clarity-cta';
  c.innerHTML='<a class="pf-clarity-primary" href="/free-lessons">Watch 8 free lessons</a><a class="pf-clarity-secondary" href="/courses">See courses and pricing</a>';
  var trust=document.createElement('p');trust.className='pf-clarity-trust';
  trust.textContent='Free sign-in · No card required · Paid courses: 1 year access';
  h.after(c,trust);
 }
 function courses(){
  if(!/^\/(courses|pricing)(\.html)?\/?$/.test(location.pathname))return;
  if(!document.querySelector('.pf-clarity-wrap')){
   var P=[
    {tag:'Start free',name:'Free video lessons',desc:'8 lessons. Free after free sign-in.',price:'Free',cta:'Watch free lessons',href:'/free-lessons',ghost:1},
    {tag:'Learn payments',name:'Integrated Course',desc:'All lessons, labs, simulator, tests and every smaller course. Career Vault not included.',was:'\u20B94,999',price:'\u20B92,999',sub:'$35.99 · 1 year access',cta:'Buy Integrated',href:'/payment?bundle=integrated'},
    {tag:'Interview prep only',name:'Career Vault',desc:'Company interview guides and answers. No lessons.',was:'\u20B91,999',price:'\u20B91,299',sub:'$15.99 · 1 year access',cta:'Buy Career Vault',href:'/payment?bundle=career-vault'},
    {tag:'Best value',name:'All-in-One',desc:'Integrated Course + Career Vault. Buy this only, not both separately.',was:'\u20B96,798',price:'\u20B93,799',sub:'$45.99 · 1 year access',cta:'Buy All-in-One',href:'/payment?bundle=all-in-one',best:1}];
   var old=document.querySelector('.pf-clarity');
   var host=document.querySelector('#all-courses')||document.querySelector('main')||document.body;
   var w=document.createElement('section');w.className='pf-clarity-wrap'+(owned()?' pf-clarity-owned':'');
   w.setAttribute('aria-label','Which course to buy');
   w.innerHTML='<h3>Which one should you buy?</h3><p class="pf-clarity-sub">One payment, 1 year of access, not a monthly subscription.</p><div class="pf-clarity-grid">'+
    P.map(function(p){return '<div class="pf-clarity-card'+(p.best?' pf-clarity-best':'')+'"><span class="pf-clarity-tag">'+p.tag+'</span><span class="pf-clarity-name">'+p.name+'</span><span class="pf-clarity-desc">'+p.desc+'</span><span class="pf-clarity-price">'+(p.was?'<s>'+p.was+'</s>':'')+p.price+(p.sub?'<small>'+p.sub+'</small>':'')+'</span><a class="pf-clarity-cta2'+(p.ghost?' pf-clarity-ghost':'')+'" href="'+p.href+'">'+(owned()&&p.was?'Open':p.cta)+'</a></div>';}).join('')+
    '</div><details class="pf-clarity-smaller"><summary>Smaller courses: one area each (already included in Integrated and All-in-One)</summary>Do not buy any smaller course separately if you take Integrated or All-in-One. Details in the cards below.</details>';
   if(old){old.style.display='none';old.parentNode.insertBefore(w,old);}
   else host.insertBefore(w,host.children[2]||null);
  }
  if(owned()){
   document.querySelectorAll('.pf-price-inline,.bundle-price').forEach(function(e){e.style.display='none';});
   document.querySelectorAll('a,button').forEach(function(e){
    if(/^\s*Buy( for .+| Now)?\s*$/.test(T(e)))e.textContent='Open';});
   var w2=document.querySelector('.pf-clarity-wrap');if(w2)w2.classList.add('pf-clarity-owned');
  }
 }
 function lessonFree(){
  document.querySelectorAll('a,button').forEach(function(el){
   if(/need help/i.test(T(el)))el.classList.add('pf-clarity-need-help');});
  document.querySelectorAll('[role="tablist"]').forEach(function(el){
   if(!el.closest('.player'))el.classList.add('pf-clarity-tabs');});
  if(/\/free-lessons\/?$/.test(location.pathname)){
   var hs=[].slice.call(document.querySelectorAll('h3'));
   hs.forEach(function(h,i){var card=h.closest('article,li,section,div');if(!card)return;
    if(!card.querySelector('.pf-clarity-eyebrow')){
     var e=document.createElement('div');e.className='pf-clarity-eyebrow';
     e.textContent=(i+1)+' of '+hs.length+' · Free';card.insertBefore(e,card.firstChild);}});
  }
 }
 function run(){try{home();courses();lessonFree();}catch(e){}}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run);else run();
 [800,2000,4000].forEach(function(t){setTimeout(run,t);});
})();

/* FINAL20261217AZ clean single bar play seek time back forward volume speed settings fullscreen no CC */
(function(){if(window.__pfAZ)return;window.__pfAZ=1;
 var GEAR='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.4 13a7.5 7.5 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-1.7-1L14.9 3h-4l-.4 2.6a7.6 7.6 0 0 0-1.7 1l-2.4-1-2 3.4L6.4 11a7.5 7.5 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.6 7.6 0 0 0 1.7-1l2.4 1 2-3.4zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z" fill="currentColor"/></svg>';
 function role(el){
  var l=((el.getAttribute&&el.getAttribute('aria-label'))||'')+' '+((el.title)||'')+' '+(el.id||'')+' '+(el.className||'')+' '+((el.dataset&&el.dataset.a)||'');
  l=l.toLowerCase();
  if(/caption|data-a=.cc| cc /.test(l))return 'cc';
  if(el.classList&&(el.classList.contains('studio-progress')||el.classList.contains('pf-free-seek')))return 'seek';
  if(el.classList&&(el.classList.contains('ctrl-time')||el.classList.contains('pf-free-time')))return 'time';
  if(/studio-play-|data-a=.play|play lesson|play or pause/.test(l))return 'play';
  if(/back 10|data-a=.back/.test(l))return 'back';
  if(/forward 10|data-a=.fwd/.test(l))return 'fwd';
  if(/mute|volume|data-a=.mute/.test(l))return 'vol';
  if(/speed/.test(l))return 'speed';
  if(/settings/.test(l))return 'settings';
  if(/fullscreen|data-a=.full/.test(l))return 'full';
  return 'extra';
 }
 function clean(bar,row,seek){
  if(!bar||!row)return;
  if(seek&&seek.parentNode!==row)row.appendChild(seek);
  var want=['play','seek','time','back','fwd','vol','speed','settings','full'];
  var found={};
  Array.prototype.slice.call(row.children).forEach(function(el){
   var r=role(el);
   if(want.indexOf(r)<0||found[r]){el.classList.add('pf-az-hide');return;}
   found[r]=el;el.classList.remove('pf-az-hide');
  });
  want.forEach(function(r){if(found[r])row.appendChild(found[r]);});
  if(found.settings){
   var b=found.settings.tagName==='BUTTON'?found.settings:found.settings.querySelector('button');
   if(b&&b.__pfAZGear!==1){b.__pfAZGear=1;b.innerHTML=GEAR;b.setAttribute('aria-label','Player settings');b.title='Settings';}
  }
 }
 function tick(){
  document.querySelectorAll('.player .playerbar').forEach(function(bar){
   clean(bar,bar.querySelector('.ctrl-row'),bar.querySelector('.studio-progress'));});
  document.querySelectorAll('.pf-free-player .pf-free-bar').forEach(function(bar){
   var row=bar.querySelector('.pf-free-row');if(!row)return;
   if(!row.querySelector('[data-a="settings"]')){
    var s=document.createElement('button');s.type='button';s.dataset.a='settings';
    s.setAttribute('aria-label','Player settings');s.title='Settings';s.innerHTML=GEAR;
    s.addEventListener('click',function(e){e.stopPropagation();
     var sp=row.querySelector('[data-a="speed"]');if(sp)sp.click();});
    row.appendChild(s);}
   clean(bar,row,bar.querySelector('.pf-free-seek'));});
 }
 function modeBtn(){
  document.querySelectorAll('.player .pf-ios-top').forEach(function(top){
   if(top.querySelector('.pf-az-mode'))return;
   var b=document.createElement('button');b.type='button';b.className='pf-ios-btn pf-az-mode';
   b.setAttribute('aria-label','Switch fullscreen mode');b.title='Switch landscape / centred';
   b.textContent='\u21c4';b.style.fontSize='20px';
   b.addEventListener('click',function(e){e.stopPropagation();
    var p=top.closest('.player');if(!p)return;
    var land=p.classList.contains('pf-fs-land');
    p.classList.remove('pf-fs-land','pf-fs-centre');
    p.classList.add(land?'pf-fs-centre':'pf-fs-land','pf-pseudo-fullscreen');
    p.style.setProperty('transform',land?'none':'translate(-50%,-50%) rotate(90deg)','important');
   });
   top.appendChild(b);});
 }
 tick();modeBtn();
 })();

/* FINAL20261217BA close only fs arrows autohide help icon pth link durations */
(function(){if(window.__pfBA)return;window.__pfBA=1;
 var MSG='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4V6a2 2 0 0 1 2-2z" fill="currentColor"/></svg>';
 function fmt(t){t=Math.max(0,Math.floor(t||0));return Math.floor(t/60)+':'+('0'+t%60).slice(-2);}
 function tick(){
  document.querySelectorAll('.pf-fs-close,.pfu-close-fs').forEach(function(e){e.remove();});
  document.querySelectorAll('.player').forEach(function(p){
   var ovs=p.querySelectorAll('.pf-ios-ov');
   ovs.forEach(function(o,i){if(i>0)o.remove();});
   var closes=p.querySelectorAll('.pf-ios-ov [data-a="close"]');
   closes.forEach(function(c,i){if(i>0)c.remove();});
   if(!p.classList.contains('pf-pseudo-fullscreen')&&document.fullscreenElement!==p){
    if(ovs[0])ovs[0].classList.remove('on');}
   var m=p.querySelector('audio,video'),t=p.querySelector('.ctrl-time');
   if(m&&t&&m.duration&&isFinite(m.duration)){
    var txt=fmt(m.currentTime||0)+' / '+fmt(m.duration);
    if(t.textContent!==txt)t.textContent=txt;}
  });
  document.querySelectorAll('a').forEach(function(a){
   var txt=(a.textContent||'').trim().toLowerCase();
   if(/^(www\.)?paymentstraininghub\.com$/.test(txt)){
    var near=a.closest('.player')||(a.previousElementSibling&&a.previousElementSibling.classList&&a.previousElementSibling.classList.contains('player'));
    if(near||a.classList.contains('pf-watermark'))a.remove();}
   if(/need help/i.test(a.textContent||'')&&!a.__pfBAHelp){
    a.__pfBAHelp=1;a.classList.add('pf-help-pill-z');
    a.innerHTML=MSG+'<span>Need help</span>';}
  });
  document.querySelectorAll('button').forEach(function(b){
   if(/need help/i.test(b.textContent||'')&&!b.__pfBAHelp){
    b.__pfBAHelp=1;b.classList.add('pf-help-pill-z');
    b.innerHTML=MSG+'<span>Need help</span>';}});
 }
 document.addEventListener('pointerdown',function(e){
  var p=e.target.closest&&e.target.closest('.player');if(!p)return;
  p.classList.add('pf-az-show');clearTimeout(p.__pfAZT);
  p.__pfAZT=setTimeout(function(){p.classList.remove('pf-az-show');},2500);
 },true);
 document.addEventListener('mousemove',function(e){
  var p=e.target.closest&&e.target.closest('.player');if(!p)return;
  p.classList.add('pf-az-show');clearTimeout(p.__pfAZT);
  p.__pfAZT=setTimeout(function(){p.classList.remove('pf-az-show');},2500);
 },true);
 tick();
})();

/* FINAL20261217BB foundation label tag */
(function(){if(window.__pfBB)return;window.__pfBB=1;
 function tick(){document.querySelectorAll('.pf-pill,span').forEach(function(e){
  if(e.children.length===0&&/^foundation$/i.test((e.textContent||'').trim()))e.classList.add('pf-foundation-label');});}
 tick();})();

/* FINAL20261217BD just video fit minimal bar tap overlay stable no blink */
(function(){if(window.__pfBD)return;window.__pfBD=1;
 function role(el){
  var l=(((el.getAttribute&&el.getAttribute('aria-label'))||'')+' '+(el.title||'')+' '+(el.className||'')).toLowerCase();
  if(el.classList&&el.classList.contains('studio-progress'))return 'seek';
  if(el.classList&&el.classList.contains('ctrl-time'))return 'time';
  if(/play lesson|pause lesson|play or pause/.test(l))return 'play';
  if(/fullscreen/.test(l))return 'full';
  return 'other';
 }
 function fit(p){
  var c=p.querySelector('.studio-canvas'),v=p.querySelector('.studio-scene-vis');
  if(!c||!v)return;
  var w=c.clientWidth,h=c.clientHeight;
  if(!w||!h)return;
  var s=Math.min(w/980,h/506);
  var x=Math.round((w-980*s)/2),y=Math.round((h-506*s)/2);
  var key=s.toFixed(4)+':'+x+':'+y;
  if(p.__pfBDKey===key)return;
  p.__pfBDKey=key;
  v.style.setProperty('transform','translate('+x+'px,'+y+'px) scale('+s+')','important');
  v.style.setProperty('transform-origin','0 0','important');
 }
 function clean(p){
  var row=p.querySelector('.playerbar .ctrl-row');
  if(row){
   var seen={};
   Array.prototype.slice.call(row.children).forEach(function(el){
    var r=role(el),keep=(r!=='other'&&!seen[r]);
    if(keep)seen[r]=1;
    if(el.classList.contains('pf-bd-keep')!==keep)el.classList.toggle('pf-bd-keep',keep);
   });
   ['play','seek','time','full'].forEach(function(r){
    var el=Array.prototype.slice.call(row.children).filter(function(e){return role(e)===r&&e.classList.contains('pf-bd-keep');})[0];
    if(el&&row.lastChild!==el)row.appendChild(el);
   });
  }
  var ovs=p.querySelectorAll('.pf-ios-ov');
  ovs.forEach(function(o,i){if(i>0)o.remove();});
  var closes=p.querySelectorAll('.pf-ios-ov [data-a="close"]');
  closes.forEach(function(c,i){if(i>0)c.remove();});
  var inp=p.querySelector('.studio-progress input[type="range"]');
  if(inp){
   var pct=inp.max>0?(100*inp.value/inp.max):0;
   var pv=pct.toFixed(1)+'%';
   if(inp.style.getPropertyValue('--pf-seek-pct')!==pv)inp.style.setProperty('--pf-seek-pct',pv);
  }
  fit(p);
 }
 function tick(){document.querySelectorAll('.player').forEach(clean);}
 document.addEventListener('pointerdown',function(e){
  var p=e.target.closest&&e.target.closest('.player');
  if(!p)return;
  if(e.target.closest('.playerbar,button,a,input,.pf-ios-ov,.pf-fs-choice'))return;
  if(p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p)return;
  p.classList.toggle('pf-bd-tap');
  clearTimeout(p.__pfBDT);
  if(p.classList.contains('pf-bd-tap')){
   p.__pfBDT=setTimeout(function(){p.classList.remove('pf-bd-tap');},2500);
  }
 },true);
 tick();
 window.addEventListener('resize',tick);
 document.addEventListener('fullscreenchange',function(){setTimeout(tick,60);});
})();

/* FINAL20261217BE free playable signed in clear sign in */
(function(){if(window.__pfBE)return;window.__pfBE=1;
 if(location.pathname.indexOf('free-lessons')<0)return;
 function tick(){
  document.querySelectorAll('video').forEach(function(v){
   var src=v.getAttribute('src')||v.currentSrc;
   if(!src){
    var ds=v.getAttribute('data-src')||v.getAttribute('data-video-src');
    var so=v.querySelector('source[src],source[data-src]');
    if(ds){v.setAttribute('src',ds);src=ds;}
    else if(so&&(so.getAttribute('data-src'))){v.setAttribute('src',so.getAttribute('data-src'));src=v.getAttribute('src');}
   }
   var wrap=v.closest('.pf-free-player')||v.parentNode;
   if(!wrap)return;
   var ov=wrap.querySelector('.pf-be-signin');
   if(src){
    if(ov)ov.remove();
    if(v.preload==='none')v.preload='metadata';
   }else if(!ov){
    ov=document.createElement('div');ov.className='pf-be-signin';
    ov.innerHTML='<span>Sign in free to watch this lesson</span><a href="/signin">Sign in free</a>';
    wrap.appendChild(ov);
   }
  });
 }
 tick();setInterval(tick,800);
})();

/* FINAL20261217BF tap bar volume menu free one player list click change */
(function(){if(window.__pfBF)return;window.__pfBF=1;
 function role(el){
  var l=(((el.getAttribute&&el.getAttribute('aria-label'))||'')+' '+(el.title||'')+' '+(el.className||'')).toLowerCase();
  if(/mute|volume/.test(l))return 'vol';
  if(el.classList&&el.classList.contains('ctrl-settings-wrap'))return 'menu';
  if(/settings/.test(l))return 'menu';
  return 'other';
 }
 function tick(){
  document.querySelectorAll('.player').forEach(function(p){
   var bar=p.querySelector('.playerbar');
   if(bar&&bar.parentNode!==p)p.appendChild(bar);
   var row=p.querySelector('.playerbar .ctrl-row');if(!row)return;
   var seen={};
   Array.prototype.slice.call(row.children).forEach(function(el){
    var r=role(el),keep=(r!=='other'&&!seen[r]);
    if(keep)seen[r]=1;
    if(el.classList.contains('pf-bf-tapkeep')!==keep)el.classList.toggle('pf-bf-tapkeep',keep);
   });
   /* order: play seek time volume menu fullscreen */
   var full=Array.prototype.slice.call(row.children).filter(function(e){return /fullscreen/i.test(e.getAttribute('aria-label')||'');})[0];
   ['vol','menu'].forEach(function(r){
    var el=Array.prototype.slice.call(row.children).filter(function(e){return role(e)===r&&e.classList.contains('pf-bf-tapkeep');})[0];
    if(el){if(full)row.insertBefore(el,full);else row.appendChild(el);}
   });
   if(full&&row.lastChild!==full)row.appendChild(full);
  });
  /* free: one player + list */
  if(location.pathname.indexOf('free-lessons')>=0){
   document.querySelectorAll('.pf-be-signin').forEach(function(o){
    if(!o.closest('.pf-free-player'))o.remove();});
   var wraps=Array.prototype.slice.call(document.querySelectorAll('.pf-free-player'));
   if(wraps.length>1&&!document.querySelector('.pf-bf-free-list')){
    var main=wraps[0],mv=main.querySelector('video');
    var list=document.createElement('div');list.className='pf-bf-free-list';
    list.setAttribute('aria-label','Free lessons list');
    wraps.forEach(function(w,i){
     var v=w.querySelector('video');
     var title=(v&&(v.getAttribute('aria-label')||v.title))||('Free lesson '+(i+1));
     var b=document.createElement('button');b.type='button';
     if(i===0)b.className='on';
     b.innerHTML='<span class="n">'+(i+1)+'</span><span></span>';
     b.querySelector('span:last-child').textContent=title;
     b.addEventListener('click',function(){
      list.querySelectorAll('button').forEach(function(x){x.classList.remove('on');});
      b.classList.add('on');
      var src=v&&(v.getAttribute('src')||v.getAttribute('data-src'));
      var top=main.querySelector('.pf-free-top span');
      if(top)top.textContent=title;
      if(src&&mv){
       if(mv.getAttribute('src')!==src){mv.setAttribute('src',src);mv.load();}
       var ov=main.querySelector('.pf-be-signin');if(ov)ov.remove();
       var pr=mv.play();if(pr&&pr.catch)pr.catch(function(){});
      }else if(mv){mv.removeAttribute('src');try{mv.load();}catch(e){}
      }
      main.scrollIntoView({behavior:'smooth',block:'start'});
     });
     list.appendChild(b);
     if(i>0)w.classList.add('pf-bf-hidden');
    });
    main.parentNode.insertBefore(list,main.nextSibling);
   }
  }
 }
 tick();
})();

/* FINAL20261217BG single state owner: tap, overlay, slider, transcript, free */
(function(){if(window.__pfBG)return;window.__pfBG=1;
 function media(p){return p&&(p.querySelector('audio,video')||document.querySelector('audio[id^="studio-audio"]'));}
 function show(p,ms){var ov=p.querySelector('.pf-ios-ov');if(ov)ov.classList.add('on');
  p.classList.add('pf-bg-tap','pf-bd-tap');clearTimeout(p.__pfBGT);
  p.__pfBGT=setTimeout(function(){p.classList.remove('pf-bg-tap','pf-bd-tap');
   var m=media(p);if(ov&&m&&!m.paused)ov.classList.remove('on');},ms||1800);}
 /* tap video: reveal controls 1-2s, do not toggle play */
 document.addEventListener('pointerdown',function(e){
  var p=e.target.closest&&e.target.closest('.player');if(!p)return;
  if(e.target.closest('.playerbar,button,a,input,.pf-ios-ov,.pf-fs-choice,select,textarea'))return;
  show(p,1800);
 },true);
 document.addEventListener('click',function(e){
  var p=e.target.closest&&e.target.closest('.player');
  if(p&&!e.target.closest('.playerbar,button,a,input,.pf-ios-ov,.pf-fs-choice')){
   e.stopImmediatePropagation();show(p,1800);return;}
  /* overlay: single owner, stop double handlers (play flip / back10 fail) */
  var b=e.target.closest&&e.target.closest('.pf-ios-ov [data-a]');
  if(b){var pl=b.closest('.player,.pf-free-player');var m=media(pl);if(!pl)return;
   e.preventDefault();e.stopImmediatePropagation();
   var a=b.dataset.a;
   if(a==='close'){pl.classList.remove('pf-pseudo-fullscreen','pf-fs-land','pf-fs-centre');
    pl.style.removeProperty('transform');var _bar=pl.querySelector('.playerbar');if(_bar)_bar.style.removeProperty('display');document.body.style.overflow='';
    document.body.classList.remove('pf-fs-open');
    var ov=pl.querySelector('.pf-ios-ov');if(ov)ov.classList.remove('on');
    if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen().catch(function(){});}
   else if(m&&a==='play'){if(m.paused){var r=m.play();if(r&&r.catch)r.catch(function(){});}else m.pause();}
   else if(m&&a==='back')m.currentTime=Math.max(0,(m.currentTime||0)-10);
   else if(m&&a==='fwd')m.currentTime=Math.min(m.duration||1e9,(m.currentTime||0)+10);
   else if(m&&a==='vol')m.muted=!m.muted;
   else if(a==='speed'){var menu=pl.querySelector('.pf-ios-menu');if(menu)menu.classList.toggle('on');}
   show(pl,2500);return;}
  var rate=e.target.closest&&e.target.closest('.pf-ios-menu button[data-rate]');
  if(rate){var p2=rate.closest('.player,.pf-free-player');var m2=media(p2);
   e.preventDefault();e.stopImmediatePropagation();
   if(m2)m2.playbackRate=parseFloat(rate.dataset.rate);
   var menu2=p2.querySelector('.pf-ios-menu');if(menu2)menu2.classList.remove('on');
   var sp=p2.querySelector('.pf-ios-speed');if(sp)sp.textContent=rate.dataset.rate+'x';
   show(p2,1800);return;}
  /* transcript click seek */
  var para=e.target.closest&&e.target.closest('[id^="studio-transcript-"]>p');
  if(para){var tr=para.closest('[id^="studio-transcript-"]');
   var id=tr.id.replace('studio-transcript-','');
   var au=document.getElementById('studio-audio-'+id)||document.querySelector('audio[id^="studio-audio"]');
   if(au&&au.duration){var paras=[].slice.call(tr.querySelectorAll(':scope > p'));
    var total=0,before=0;
    paras.forEach(function(x){var n=(x.textContent||'').length;if(x===para)before=total;total+=n;});
    au.currentTime=total?before/total*au.duration:0;
    var r2=au.play();if(r2&&r2.catch)r2.catch(function(){});}}
 },true);
 /* slider drag: owner flag, seek on input, no sync overwrite */
 document.addEventListener('pointerdown',function(e){
  var s=e.target.closest&&e.target.closest('.pf-ios-ov input[type="range"],.studio-progress input[type="range"]');
  if(!s)return;var p=s.closest('.player,.pf-free-player');if(p)p.__pfDrag=1;
 },true);
 ['pointerup','pointercancel'].forEach(function(ev){
  document.addEventListener(ev,function(){
   document.querySelectorAll('.player,.pf-free-player').forEach(function(p){
    if(p.__pfDrag){p.__pfDrag=0;show(p,1800);}});},true);});
 document.addEventListener('input',function(e){
  var s=e.target;if(!s.matches||!s.matches('.pf-ios-ov input[type="range"]'))return;
  var p=s.closest('.player,.pf-free-player');var m=media(p);
  if(p)p.__pfDrag=1;
  if(m&&m.duration&&isFinite(m.duration))m.currentTime=s.value/1000*m.duration;
  e.stopImmediatePropagation();
 },true);
 new MutationObserver(function(){document.querySelectorAll('.player').forEach(function(p){
   if(p.classList.contains('pf-fs-land')){p.style.removeProperty('transform');['left','top','width','height'].forEach(function(k){p.style.removeProperty(k);});}
   var _ov=p.querySelector('.pf-ios-ov');if(_ov&&_ov.parentNode!==p)p.appendChild(_ov);
   if(!p.classList.contains('pf-pseudo-fullscreen')){
    if(p.classList.contains('pf-fs-land')||p.classList.contains('pf-fs-centre'))
     p.classList.remove('pf-fs-land','pf-fs-centre');
    var bar=p.querySelector('.playerbar');
    if(bar&&bar.style.display==='none')bar.style.removeProperty('display');}});})
  .observe(document.body,{attributes:true,attributeFilter:['class'],subtree:true});
 /* free: pause hidden players, one playing only */
 function freeTick(){
  if(location.pathname.indexOf('free-lessons')<0)return;
  document.querySelectorAll('.pf-free-player.pf-bf-hidden video').forEach(function(v){
   if(!v.paused)v.pause();});
  var wraps=[].slice.call(document.querySelectorAll('.pf-free-player')).filter(function(w){return !w.parentElement||!w.parentElement.closest('.pf-free-player');});
  if(wraps.length>1){
   wraps.forEach(function(w,i){if(i>0)w.classList.add('pf-bf-hidden');});
   if(!document.querySelector('.pf-bf-free-list')){
    var main=wraps[0],mv=main.querySelector('video');
    var list=document.createElement('div');list.className='pf-bf-free-list';
    wraps.forEach(function(w,i){var v=w.querySelector('video');
     var title=(v&&(v.getAttribute('aria-label')||v.title))||('Free lesson '+(i+1));
     var b=document.createElement('button');b.type='button';if(i===0)b.className='on';
     b.innerHTML='<span class="n">'+(i+1)+'</span><span></span>';
     b.querySelector('span:last-child').textContent=title;
     b.addEventListener('click',function(){
      list.querySelectorAll('button').forEach(function(x){x.classList.remove('on');});
      b.classList.add('on');
      var src=v&&(v.getAttribute('src')||v.getAttribute('data-src'));
      if(src&&mv){if(mv.getAttribute('src')!==src){mv.setAttribute('src',src);mv.load();}
       var pr=mv.play();if(pr&&pr.catch)pr.catch(function(){});}
      main.scrollIntoView({behavior:'smooth',block:'start'});});
     list.appendChild(b);});
    main.parentNode.insertBefore(list,main.nextSibling);}}
 }
 setInterval(freeTick,800);
 /* fit once on resize, write on change */
 function fit(){
  document.querySelectorAll('.player').forEach(function(p){
   var c=p.querySelector('.studio-canvas'),v=p.querySelector('.studio-scene-vis');
   if(!c||!v)return;var w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;
   var s=Math.min(w/980,h/506);
   var x=Math.round((w-980*s)/2),y=Math.round((h-506*s)/2);
   var key=s.toFixed(4)+':'+x+':'+y;
   if(p.__pfBGKey===key)return;p.__pfBGKey=key;
   v.style.setProperty('transform','translate('+x+'px,'+y+'px) scale('+s+')','important');
   v.style.setProperty('transform-origin','0 0','important');});
 }
 fit();window.addEventListener('resize',fit);
 document.addEventListener('fullscreenchange',function(){setTimeout(fit,80);});
})();

/* FINAL20261217BH centre play pause tap, hide 2s, transcript line */
(function(){if(window.__pfBH)return;window.__pfBH=1;
 function media(p){return p&&(p.querySelector('audio,video')||document.querySelector('audio[id^="studio-audio"]'));}
 function show(p){if(!p)return;p.__pfBHhide=0;p.classList.remove('pf-bh-hide');
  p.classList.add('pf-bh-tap','pf-bg-tap','pf-bd-tap');
  var ov=p.querySelector('.pf-ios-ov');if(ov)ov.classList.add('on');
  p.__pfAWUntil=Date.now()+2000;clearTimeout(p.__pfBHT);
  p.__pfBHT=setTimeout(function(){hide(p);},2000);}
 function hide(p){p.__pfBHhide=1;p.__pfAWUntil=0;
  p.classList.remove('pf-bh-tap','pf-bg-tap','pf-bd-tap');p.classList.add('pf-bh-hide');
  var ov=p.querySelector('.pf-ios-ov');if(ov)ov.classList.remove('on');}
 window.__pfBHshow=show;
 document.addEventListener('pointerdown',function(e){
  var p=e.target.closest&&e.target.closest('.player,.pf-free-player');if(!p)return;
  if(e.target.closest('.playerbar,a,input,select,textarea,.pf-fs-choice'))return;
  show(p);
 },true);
 document.addEventListener('click',function(e){
  var p=e.target.closest&&e.target.closest('.player,.pf-free-player');if(!p)return;
  if(e.target.closest('[data-a="close"]')){setTimeout(function(){hide(p);p.classList.remove('pf-pseudo-fullscreen','pf-fs-land','pf-fs-centre');},30);return;}
  show(p);
 },true);
 /* transcript: sentence (line) highlight, advances all paras */
 function norm(s){return (s||'').replace(/\s+/g,' ').trim();}
 function splitSent(text){
  text=text.replace(/([A-Za-z0-9])\.([A-Za-z0-9])/g,'$1\u0001$2')
           .replace(/\b(e\.g|i\.e|etc|Mr|Mrs|Dr|vs|No)\./g,'$1\u0001');
  var out=[],re=/[^.!?]+[.!?]+["')\]]*\s*/g,m,last=0;
  while((m=re.exec(text))){if(m[0].trim())out.push(m[0].trim().split('\u0001').join('.'));last=re.lastIndex;}
  if(last<text.length&&text.slice(last).trim())out.push(text.slice(last).trim().split('\u0001').join('.'));
  return out.length?out:[text];
 }
 var units=[];
 function build(){
  document.querySelectorAll('audio[id^="studio-audio-"]').forEach(function(a){
   if(a.__pfBH)return;
   var id=a.id.replace('studio-audio-','');
   var tr=document.getElementById('studio-transcript-'+id);
   if(!tr)return;
   var paras=[].slice.call(tr.querySelectorAll(':scope > p'));
   if(!paras.length)paras=[].slice.call(tr.querySelectorAll('p'));
   if(!paras.length)return;
   var sents=[],joined='';
   paras.forEach(function(p,pi){
    var txt=norm(p.textContent);if(!txt)return;
    p.textContent='';p.classList.remove('pf-line-now');
    splitSent(txt).forEach(function(st){
     var sp=document.createElement('span');sp.className='pf-sent';sp.textContent=st;
     p.appendChild(sp);p.appendChild(document.createTextNode(' '));
     var w=st.length+((st.match(/[.!?]/g)||[]).length*10)+((st.match(/,/g)||[]).length*3);
     sents.push({el:sp,para:pi,text:st,start:joined.length,w:w});
     joined+=st+' ';
    });
   });
   if(!sents.length)return;
   var tw=0;sents.forEach(function(s){s.wstart=tw;tw+=s.w;s.wend=tw;});
   var beatsEl=document.getElementById('pf-beats-'+id)||document.querySelector('.pf-beats');
   var declared=beatsEl?parseFloat(beatsEl.dataset.pfDuration)||0:0;
   var anchors=[{t:0,pos:0}],searchFrom=0;
   if(beatsEl)[].slice.call(beatsEl.querySelectorAll('.pf-beat')).forEach(function(b){
    var t0=parseFloat(b.dataset.t0)||0;if(!(t0>0))return;
    var title=b.querySelector('.pf-beat-title'),note='';
    [].slice.call(b.querySelectorAll('span')).forEach(function(sp){
     var tx=norm(sp.textContent);
     if(title&&tx===norm(title.textContent))return;
     if(/^(Now playing|Selected point)$/.test(tx))return;
     if(tx.length>note.length&&tx.length<400)note=tx;});
    var at=-1;
    if(note){at=joined.indexOf(note.slice(0,60),searchFrom);
     if(at<0)at=joined.indexOf(note.slice(0,40));}
    if(at>=0){anchors.push({t:t0,pos:at});searchFrom=at+1;}
    else if(declared>0)anchors.push({t:t0,pos:Math.round(joined.length*t0/declared)});
   });
   anchors.sort(function(x,y){return x.t-y.t;});
   var mono=[],mp=-1;anchors.forEach(function(an){if(an.pos>=mp){mono.push(an);mp=an.pos;}});
   var u={audio:a,tr:tr,paras:paras,sents:sents,anchors:mono,declared:declared,last:-1};
   a.__pfBH=u;units.push(u);
  });
 }
 function idxAt(u,t,dur){
  var scale=(u.declared>0&&dur>0)?dur/u.declared:1;
  function wpos(cp){for(var i=0;i<u.sents.length;i++){var s=u.sents[i];
   if(cp<=s.start)return s.wstart;
   if(cp<s.start+s.text.length)return s.wstart+(cp-s.start)/Math.max(1,s.text.length)*s.w;}
   return u.sents[u.sents.length-1].wend;}
  var pts=u.anchors.map(function(an){return{t:an.t*scale,pos:wpos(an.pos)};});
  pts.push({t:dur||1,pos:u.sents[u.sents.length-1].wend});
  var pos=0;
  for(var i=0;i<pts.length-1;i++){
   if(t>=pts[i].t&&t<=pts[i+1].t){var span=pts[i+1].t-pts[i].t;
    pos=pts[i].pos+(span>0?(t-pts[i].t)/span:0)*(pts[i+1].pos-pts[i].pos);break;}
   if(t>pts[i+1].t)pos=pts[i+1].pos;
  }
  for(var j=0;j<u.sents.length;j++)if(pos<u.sents[j].wend)return j;
  return u.sents.length-1;
 }
 function tick(){
  if(!units.length)build();
  units.forEach(function(u){
   var dur=(u.audio.duration&&isFinite(u.audio.duration))?u.audio.duration:u.declared;
   if(!dur)return;
   var idx=idxAt(u,u.audio.currentTime||0,dur);
   if(idx!==u.last){
    if(u.last>=0)u.sents[u.last].el.classList.remove('pf-sent-now');
    document.querySelectorAll('.pf-sent-now').forEach(function(e){if(e!==u.sents[idx].el)e.classList.remove('pf-sent-now');});
    u.sents[idx].el.classList.add('pf-sent-now');u.last=idx;
    var panel=document.querySelector('.pfu-tabpanel');
    var det=panel&&panel.querySelector('[id^="studio-transcript-details-"]');
    if(panel&&det&&det.open&&Date.now()>(window.__pfTranscriptManualUntil||0)){
     var pr=panel.getBoundingClientRect(),er=u.sents[idx].el.getBoundingClientRect();
     if(er.top<pr.top+8||er.bottom>pr.bottom-8)
      panel.scrollTop+=er.top-pr.top-Math.max(24,pr.height*0.3);
    }
   }
   document.querySelectorAll('[id^="studio-transcript-"] p.pf-line-now').forEach(function(p){p.classList.remove('pf-line-now');});
  });
 }
 build();[600,1800,4000].forEach(function(ms){setTimeout(build,ms);});
 setInterval(tick,150);
 document.addEventListener('timeupdate',tick,true);
 document.addEventListener('seeked',function(){setTimeout(tick,20);},true);
})();

/* FINAL20261217BI absolute fullscreen whole phone body */
(function(){if(window.__pfBI)return;window.__pfBI=1;
 var active=null;
 function fit(p){
  var c=p.querySelector('.studio-canvas'),v=p.querySelector('.studio-scene-vis');
  if(!c||!v)return;
  var w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;
  var s=Math.min(w/980,h/506);
  var x=Math.round((w-980*s)/2),y=Math.round((h-506*s)/2);
  v.style.setProperty('transform','translate('+x+'px,'+y+'px) scale('+s+')','important');
  v.style.setProperty('transform-origin','0 0','important');
  p.__pfBGKey='bi:'+w+'x'+h;
 }
 function cleanInline(p){['transform','left','top','right','bottom','width','height','margin'].forEach(function(k){p.style.removeProperty(k);});}
 function show(p){var ov=p.querySelector('.pf-ios-ov');if(ov)ov.classList.add('on');
  p.classList.remove('pf-bh-hide');p.classList.add('pf-bh-tap','pf-bg-tap','pf-bd-tap');
  p.__pfBHhide=0;p.__pfAWUntil=Date.now()+2500;
  if(window.__pfBHshow)window.__pfBHshow(p);}
 function enter(p,mode){
  if(!p.__pfBIHome){
   var ph=document.createElement('div');ph.className='pf-bi-home';ph.style.display='none';
   p.parentNode.insertBefore(ph,p);p.__pfBIHome=ph;
  }
  if(p.parentNode!==document.body)document.body.appendChild(p);
  active=p;p.__pfBIMode=mode;
  p.classList.remove('pf-fs-land','pf-fs-centre');
  p.classList.add(mode==='land'?'pf-fs-land':'pf-fs-centre','pf-pseudo-fullscreen');
  cleanInline(p);
  document.documentElement.classList.add('pf-bi-fs');
  document.body.classList.add('pf-fs-open');document.body.style.overflow='hidden';
  var c=p.querySelector('.pf-fs-choice');if(c)c.classList.remove('on');
  show(p);fit(p);
  requestAnimationFrame(function(){fit(p);window.dispatchEvent(new Event('resize'));[120,350,700].forEach(function(ms){setTimeout(function(){if(active===p)fit(p);},ms);});});
  /* native fullscreen whole phone body; pseudo fixed inset 0 remains fallback */
  try{
   var req=p.requestFullscreen||p.webkitRequestFullscreen;
   if(document.fullscreenElement===p){p.__pfBIWasNative=1;
    try{if(screen.orientation&&screen.orientation.lock&&mode==='land'&&document.fullscreenElement===p&&screen.orientation.type&&screen.orientation.type.indexOf('landscape')<0){/* lock only after native settles */setTimeout(function(){try{screen.orientation.lock('landscape').catch(function(){});}catch(err){}},600);}}catch(err){}
    setTimeout(function(){fit(p);},150);}
   else if(req){
    var r=req.call(p,{navigationUI:'hide'});
    if(r&&r.catch)r=req.call(p);
    if(r&&r.then)r.then(function(){
      try{if(screen.orientation&&screen.orientation.lock){
        if(mode==='land')screen.orientation.lock('landscape').catch(function(){});
        else if(screen.orientation.unlock)screen.orientation.unlock();
      }}catch(err){}
      setTimeout(function(){fit(p);},150);
    }).catch(function(){fit(p);});
   }
  }catch(err){try{var r2=p.requestFullscreen&&p.requestFullscreen();if(r2&&r2.catch)r2.catch(function(){});}catch(e2){}}
 }
 function exit(p){
  p=p||active;if(!p)return;
  p.classList.remove('pf-pseudo-fullscreen','pf-fs-land','pf-fs-centre','pf-bh-tap','pf-bg-tap','pf-bd-tap');
  p.classList.add('pf-bh-hide');p.__pfBHhide=1;p.__pfAWUntil=0;cleanInline(p);
  var ov=p.querySelector('.pf-ios-ov');if(ov)ov.classList.remove('on');
  document.documentElement.classList.remove('pf-bi-fs');
  document.body.classList.remove('pf-fs-open');document.body.style.overflow='';
  try{if(screen.orientation&&screen.orientation.unlock)screen.orientation.unlock();}catch(err){}
  if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen().catch(function(){});
  else if(document.webkitFullscreenElement&&document.webkitExitFullscreen)document.webkitExitFullscreen();
  var home=p.__pfBIHome;
  if(home&&home.parentNode){home.parentNode.insertBefore(p,home);home.remove();p.__pfBIHome=null;}
  if(active===p)active=null;
  requestAnimationFrame(function(){fit(p);window.dispatchEvent(new Event('resize'));});
 }
 window.__pfBIEnter=enter;window.__pfBIExit=exit;
 document.addEventListener('click',function(e){
  var modeBtn=e.target.closest&&e.target.closest('.pf-fs-choice [data-mode]');
  if(modeBtn){var p=modeBtn.closest('.player,.pf-free-player');if(!p)return;
   e.preventDefault();e.stopImmediatePropagation();
   enter(p,modeBtn.dataset.mode==='land'?'land':'centre');return;}
  var sw=e.target.closest&&e.target.closest('.pf-az-mode');
  if(sw){var p2=sw.closest('.player,.pf-free-player');if(!p2)return;
   e.preventDefault();e.stopImmediatePropagation();
   enter(p2,p2.classList.contains('pf-fs-land')?'centre':'land');return;}
  var close=e.target.closest&&e.target.closest('.pf-ios-ov [data-a="close"]');
  if(close){var p3=close.closest('.player,.pf-free-player');
   if(p3&&(p3.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p3)){
    e.preventDefault();e.stopImmediatePropagation();exit(p3);return;}}
 },true);
 document.addEventListener('fullscreenchange',function(){
  if(active&&!document.fullscreenElement&&active.__pfBIWasNative){exit(active);}
  if(active&&document.fullscreenElement===active){active.__pfBIWasNative=1;setTimeout(function(){fit(active);},120);}
 });
 document.addEventListener('webkitfullscreenchange',function(){
  if(active&&document.webkitFullscreenElement===active){active.__pfBIWasNative=1;setTimeout(function(){fit(active);},120);}
 });
 document.addEventListener('keydown',function(e){if(e.key==='Escape'&&active)exit(active);},true);
 window.addEventListener('resize',function(){if(active)fit(active);});
 window.addEventListener('orientationchange',function(){if(active)setTimeout(function(){fit(active);},200);});
 /* sole owner: strip fighting inline transforms while fullscreen */
 new MutationObserver(function(){
  if(active&&(active.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===active)){
   if(active.style.transform||active.style.width||active.style.height)cleanInline(active);
  }
 }).observe(document.documentElement,{attributes:true,attributeFilter:['style','class'],subtree:true});
})();

/* FINAL20261217BJ free one player clickable list no tabs duplicate */
(function(){if(window.__pfBJ)return;window.__pfBJ=1;
 if(location.pathname.indexOf('free-lessons')<0)return;
 function txt(el){return el?(el.textContent||'').replace(/\s+/g,' ').trim():'';}
 function cardOf(w){return w.closest('article,li,section');}
 function titleOf(w,i){
  var v=w.querySelector('video');
  var t=v&&(v.getAttribute('aria-label')||v.title);
  if(!t){var c=cardOf(w);var h=c&&c.querySelector('h2,h3,h4');t=txt(h);}
  return t||('Free lesson '+(i+1));}
 function durOf(w){
  var c=cardOf(w);var m=txt(c).match(/\b\d+:\d{2}\b/);return m?m[0]:'';}
 function tick(){
  document.querySelectorAll('.pf-free-tabs,.pf-free-panel,.pf-free-caption,.pf-clarity-eyebrow').forEach(function(e){e.remove();});
  var wraps=[].slice.call(document.querySelectorAll('.pf-free-player')).filter(function(w){return !w.parentElement||!w.parentElement.closest('.pf-free-player');});
  wraps.forEach(function(w){w.__pfAOTabs=1;});
  if(wraps.length<2)return;
  var main=wraps[0],mv=main.querySelector('video');if(!mv)return;
  var mainCard=cardOf(main);
  wraps.forEach(function(w,i){
   if(i===0)return;
   w.classList.add('pf-bf-hidden');
   var v=w.querySelector('video');if(v&&!v.paused)v.pause();
   var c=cardOf(w);
   if(c&&c!==mainCard&&!c.contains(main))c.classList.add('pf-bj-hidden-card');
  });
  /* duplicate titles: hide card headings, keep one now-playing line */
  if(mainCard)mainCard.querySelectorAll(':scope > h2,:scope > h3,:scope > h4').forEach(function(h){h.classList.add('pf-bj-hidden-card');});
  var now=document.querySelector('.pf-bj-now');
  if(!now){now=document.createElement('div');now.className='pf-bj-now';
   main.parentNode.insertBefore(now,main);}
  if(!now.textContent)now.textContent='1 of '+wraps.length+' · '+titleOf(main,0);
  var list=document.querySelector('.pf-bj-free-list');
  if(list){list.querySelectorAll('button').forEach(function(b){b.disabled=false;});return;}
  document.querySelectorAll('.pf-bf-free-list').forEach(function(e){e.remove();});
  list=document.createElement('div');list.className='pf-bj-free-list';
  list.setAttribute('aria-label','Free lessons list');
  wraps.forEach(function(w,i){
   var v=w.querySelector('video'),title=titleOf(w,i);
   var b=document.createElement('button');b.type='button';
   if(i===0)b.className='on';
   b.innerHTML='<span class="n"></span><span class="t"></span><span class="d"></span>';
   b.querySelector('.n').textContent=(i+1)+' of '+wraps.length;
   b.querySelector('.t').textContent=title;
   b.querySelector('.d').textContent=durOf(w);
   b.addEventListener('click',function(){
    list.querySelectorAll('button').forEach(function(x){x.classList.remove('on');});
    b.classList.add('on');
    now.textContent=(i+1)+' of '+wraps.length+' · '+title;
    var src=v&&(v.getAttribute('src')||v.getAttribute('data-src')||v.getAttribute('data-video-src'));
    if(!src&&v){var so=v.querySelector('source[src],source[data-src]');
     src=so&&(so.getAttribute('src')||so.getAttribute('data-src'));}
    if(src){
     if(mv.getAttribute('src')!==src){mv.setAttribute('src',src);mv.load();}
     var ov=main.querySelector('.pf-be-signin');if(ov)ov.remove();
     var pr=mv.play();if(pr&&pr.catch)pr.catch(function(){});
    }else{
     mv.removeAttribute('src');try{mv.load();}catch(e){}
     if(!main.querySelector('.pf-be-signin')){
      var o=document.createElement('div');o.className='pf-be-signin';
      o.innerHTML='<span>Sign in free to watch this lesson</span><a href="/signin">Sign in free</a>';
      main.appendChild(o);}
    }
    main.scrollIntoView({behavior:'smooth',block:'start'});
   });
   list.appendChild(b);
  });
  main.parentNode.insertBefore(list,main.nextSibling);
 }
 tick();setInterval(tick,800);
 document.addEventListener('DOMContentLoaded',tick);
})();

/* FINAL20261217BK restore player above tabs no overlap */
(function(){if(window.__pfBK)return;window.__pfBK=1;
 function isFs(p){return p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p||document.webkitFullscreenElement===p;}
 function tick(){
  var p=document.querySelector('.player');if(!p)return;
  var tabs=document.querySelector('.pfu-tabs');
  if(!isFs(p)){
   /* stranded portalled player at body end = vanished: restore above tabs */
   if(p.parentNode===document.body||(tabs&&p.parentNode!==tabs.parentNode&&tabs.parentNode.querySelector('.player')!==p)){
    var home=p.__pfBIHome;
    if(home&&home.parentNode){home.parentNode.insertBefore(p,home);home.remove();p.__pfBIHome=null;}
    else if(tabs)tabs.parentNode.insertBefore(p,tabs);
   }else if(tabs&&p.parentNode===tabs.parentNode&&(p.compareDocumentPosition(tabs)&Node.DOCUMENT_POSITION_PRECEDING)){
    tabs.parentNode.insertBefore(p,tabs);
   }
   p.classList.remove('pf-fs-land','pf-fs-centre');
   document.documentElement.classList.remove('pf-bi-fs');
   if(document.body.classList.contains('pf-fs-open')&&!document.querySelector('.pf-pseudo-fullscreen')){
    document.body.classList.remove('pf-fs-open');document.body.style.overflow='';}
   ['display','visibility','opacity','transform','left','top','width','height','position'].forEach(function(k){
    if(p.style.getPropertyValue(k))p.style.removeProperty(k);});
   var h=Math.round(p.getBoundingClientRect().height);
   var cap=Math.round(Math.min(window.innerWidth*0.62+60,560));
   if(h>40&&h<=cap)document.documentElement.style.setProperty('--pf-player-h',h+'px');
   else if(h>cap)document.documentElement.style.setProperty('--pf-player-h',cap+'px');
  }
  document.querySelectorAll('a,button').forEach(function(el){
   if(/^\s*(\?\s*)?Need help\?\s*$/.test((el.textContent||'').replace(/\s+/g,' ')))
    el.classList.add('pf-help-pill-z');el.style.setProperty('font-size','13px','important');el.style.setProperty('bottom','calc(14px + env(safe-area-inset-bottom,0px))','important');});
 }
 tick();setInterval(tick,500);
 document.addEventListener('fullscreenchange',function(){setTimeout(tick,80);setTimeout(tick,400);});
 document.addEventListener('webkitfullscreenchange',function(){setTimeout(tick,80);});
 window.addEventListener('resize',tick);
})();

/* FINAL20261217BL free readable Udemy list no dark cards */
(function(){if(window.__pfBL)return;window.__pfBL=1;
 if(location.pathname.indexOf('free-lessons')<0)return;
 function tick(){
  var list=document.querySelector('.pf-bj-free-list');if(!list)return;
  var el=list;
  for(var i=0;i<6&&el&&el!==document.body;i++){
   el.classList.add('pf-bl-light-card');
   el.style.setProperty('background','transparent','important');
   el.style.setProperty('background-image','none','important');
   el.style.setProperty('box-shadow','none','important');
   el.style.setProperty('border','0','important');
   el=el.parentElement;
  }
  var now=document.querySelector('.pf-bj-now');
  if(now){now.classList.add('pf-bl-light-card');}
 }
 tick();setInterval(tick,800);document.addEventListener('DOMContentLoaded',tick);
})();

/* FINAL20261217BM free pause single owner no overlapping titles */
(function(){if(window.__pfBM)return;window.__pfBM=1;
 if(location.pathname.indexOf('free-lessons')<0)return;
 function sync(p){
  var v=p.querySelector('video');if(!v)return;
  p.querySelectorAll('[data-a="play"]').forEach(function(b){
   b.innerHTML=v.paused?'&#9654;':'&#10074;&#10074;';
   b.setAttribute('aria-label',v.paused?'Play':'Pause');});
 }
 function toggle(p){
  var v=p.querySelector('video');if(!v||!v.getAttribute('src'))return;
  if(v.paused){var r=v.play();if(r&&r.catch)r.catch(function(){});}
  else v.pause();
  setTimeout(function(){sync(p);},60);
 }
 window.addEventListener('click',function(e){
  var p=e.target.closest&&e.target.closest('.pf-free-player');if(!p)return;
  var b=e.target.closest('[data-a="play"]');
  if(b){e.preventDefault();e.stopImmediatePropagation();toggle(p);return;}
  if(e.target.tagName==='VIDEO'){e.preventDefault();e.stopImmediatePropagation();toggle(p);}
 },true);
 function tick(){
  document.querySelectorAll('.pf-free-top,.pf-free-caption').forEach(function(e){e.remove();});
  /* unwrap nested duplicate players: inner hidden wrap tick was pausing main */
  document.querySelectorAll('.pf-free-player .pf-free-player').forEach(function(inner){
   var parent=inner.parentNode;
   while(inner.firstChild)parent.insertBefore(inner.firstChild,inner);
   inner.remove();});
  var first=document.querySelector('.pf-free-player');
  if(first)first.classList.remove('pf-bf-hidden');
  var main=document.querySelector('.pf-free-player:not(.pf-bf-hidden)');
  if(main){
   var card=main.closest('article,li,section');
   if(card)card.querySelectorAll(':scope > h1,:scope > h2,:scope > h3,:scope > h4').forEach(function(h){
    h.classList.add('pf-bm-dup-title');});
   sync(main);
   var v=main.querySelector('video');
   if(v&&!v.__pfBM){v.__pfBM=1;
    v.addEventListener('play',function(){sync(main);});
    v.addEventListener('pause',function(){sync(main);});}
  }
 }
 tick();setInterval(tick,700);document.addEventListener('DOMContentLoaded',tick);
})();

/* FINAL20261217BN close only fullscreen, fit full width readable */
(function(){if(window.__pfBN)return;window.__pfBN=1;
 function isFs(p){return p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p||document.webkitFullscreenElement===p;}
 function setTr(v,tr){if(v.__pfBNTr!==tr){v.__pfBNTr=tr;v.style.setProperty('transform',tr,'important');
  v.style.setProperty('position','absolute','important');}}
 function tick(){
  var p=document.querySelector('.player');if(!p)return;
  var fs=isFs(p);
  if(!fs){
   if(document.body.classList.contains('pf-fs-open')&&!document.querySelector('.pf-pseudo-fullscreen')){
    document.body.classList.remove('pf-fs-open');document.body.style.overflow='';}
   p.querySelectorAll('[data-a="close"],.pf-fs-close').forEach(function(b){
    b.classList.add('pf-bn-close-hidden');
    b.style.setProperty('display','none','important');});
  }else{
   p.querySelectorAll('[data-a="close"],.pf-fs-close').forEach(function(b){
    b.classList.remove('pf-bn-close-hidden');b.style.removeProperty('display');});
  }
  var canvas=p.querySelector('.studio-canvas');if(!canvas)return;
  var vw=window.innerWidth,vh=window.innerHeight,tr;
  if(fs&&p.classList.contains('pf-fs-land')){
   var s=Math.min(vh/980,vw/506);
   tr='translate(-50%,-50%) rotate(90deg) scale('+s+')';
   canvas.querySelectorAll('.studio-scene-vis').forEach(function(v){
    v.style.setProperty('left','50%','important');v.style.setProperty('top','50%','important');
    v.style.setProperty('transform-origin','center center','important');setTr(v,tr);});
  }else if(fs){
   var s2=Math.min(vw/980,vh/506);
   tr='translate('+((vw-980*s2)/2)+'px,'+((vh-506*s2)/2)+'px) scale('+s2+')';
   canvas.querySelectorAll('.studio-scene-vis').forEach(function(v){
    v.style.setProperty('left','0','important');v.style.setProperty('top','0','important');
    v.style.setProperty('transform-origin','0 0','important');setTr(v,tr);});
  }else{
   var w=canvas.getBoundingClientRect().width||vw;
   var s3=w/980;
   tr='scale('+s3+')';
   canvas.style.setProperty('height',(w*506/980)+'px','important');
   canvas.querySelectorAll('.studio-scene-vis').forEach(function(v){
    v.style.setProperty('left','0','important');v.style.setProperty('top','0','important');
    v.style.setProperty('transform-origin','0 0','important');setTr(v,tr);});
  }
 }
 tick();/* BQ no interval BN */
 document.addEventListener('fullscreenchange',function(){setTimeout(tick,60);setTimeout(tick,350);});
 document.addEventListener('webkitfullscreenchange',function(){setTimeout(tick,60);});
 window.addEventListener('resize',tick);
})();

/* FINAL20261217BO single owner close fit free highlight cache bust */
(function(){if(window.__pfBO)return;window.__pfBO=1;
 function isFs(p){return p&&(p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p||document.webkitFullscreenElement===p);}
 function enforce(){
  document.querySelectorAll('.pfu-close-fs').forEach(function(b){b.remove();});
  var p=document.querySelector('.player');
  if(p){
   var fs=isFs(p);
   if(!fs){
    if(document.body.classList.contains('pf-fs-open')&&!document.querySelector('.pf-pseudo-fullscreen')){
     document.body.classList.remove('pf-fs-open');document.body.style.overflow='';}
    p.querySelectorAll('.pf-fs-close,[data-a="close"]').forEach(function(b){
     b.style.setProperty('display','none','important');
     b.style.setProperty('visibility','hidden','important');
     b.style.setProperty('opacity','0','important');
     b.style.setProperty('pointer-events','none','important');});
    var canvas=p.querySelector('.studio-canvas');
    if(canvas){
     var w=p.getBoundingClientRect().width||window.innerWidth;
     canvas.style.setProperty('width','100%','important');
     canvas.style.setProperty('height',(w*506/980)+'px','important');
     canvas.style.setProperty('margin','0','important');
     canvas.style.setProperty('padding','0','important');
     var s=w/980;
     canvas.querySelectorAll('.studio-scene-vis').forEach(function(v){
      v.style.setProperty('position','absolute','important');
      v.style.setProperty('left','0','important');
      v.style.setProperty('top','0','important');
      v.style.setProperty('width','980px','important');
      v.style.setProperty('height','506px','important');
      v.style.setProperty('max-width','none','important');
      v.style.setProperty('transform-origin','0 0','important');
      var tr='scale('+s+')';
      v.__pfBOTr=tr;if(v.style.getPropertyValue('transform')!==tr)v.style.setProperty('transform',tr,'important');
     });
    }
   }
  }
  /* free list: readable rows, highlight follows now-playing */
  var list=document.querySelector('.pf-bj-free-list');
  if(list){
   list.style.setProperty('background','#FFFFFF','important');
   list.style.setProperty('color','#1C1D1F','important');
   var now=document.querySelector('.pf-bj-now');
   var m=now&&(now.textContent||'').match(/^\s*(\d+)\s+of\s+\d+/);
   var idx=m?parseInt(m[1],10)-1:-1;
   list.querySelectorAll('button').forEach(function(b,i){
    var on=(i===idx);
    if(idx>=0)b.classList.toggle('on',on);
    b.style.setProperty('background',on?'#FFF3CD':'#FFFFFF','important');
    b.style.setProperty('color','#1C1D1F','important');
    b.style.setProperty('border-color',on?'#C9A326':'#D1D7DC','important');
    b.style.setProperty('box-shadow',on?'inset 4px 0 0 #C9A326':'none','important');
    b.querySelectorAll('.t').forEach(function(e){e.style.setProperty('color','#1C1D1F','important');});
    b.querySelectorAll('.n').forEach(function(e){e.style.setProperty('color',on?'#7A5C00':'#6A6F73','important');});
    b.querySelectorAll('.d').forEach(function(e){e.style.setProperty('color','#6A6F73','important');e.style.setProperty('opacity','1','important');});
   });
  }
 }
 enforce();
 /* BQ no interval enforce BO */
 document.addEventListener('fullscreenchange',function(){setTimeout(enforce,30);setTimeout(enforce,300);});
 document.addEventListener('webkitfullscreenchange',function(){setTimeout(enforce,30);});
 window.addEventListener('resize',enforce);
 if(window.MutationObserver){
  var mo=new MutationObserver(function(muts){
   for(var i=0;i<muts.length;i++){
    var t=muts[i].target;
    if(t&&t.classList&&(t.classList.contains('pfu-close-fs')||t.classList.contains('pf-fs-close'))){enforce();return;}
   }
  });
  mo.observe(document.documentElement,{childList:true,subtree:true});
 }
})();

/* FINAL20261217BP landscape close centred visible fit free highlight */
(function(){if(window.__pfBP)return;window.__pfBP=1;
 function isFs(p){return p&&(p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p||document.webkitFullscreenElement===p);}
 function fit(){
  var p=document.querySelector('.player');
  if(p){
   var fs=isFs(p),land=p.classList.contains('pf-fs-land');
   var canvas=p.querySelector('.studio-canvas');
   if(canvas){
    var vw=window.innerWidth,vh=window.innerHeight,tr;
    if(fs&&land){
     canvas.style.removeProperty('inset');canvas.style.removeProperty('width');canvas.style.removeProperty('height');var cw=Math.max(vw,vh),ch=Math.min(vw,vh);
     var s=Math.min(cw/920,ch/506);
     tr='translate('+Math.round((cw-980*s)/2)+'px,'+Math.round((ch-506*s)/2)+'px) scale('+s+')';
    }else if(fs){
     var s2=vw/920;
     canvas.style.setProperty('position','absolute','important');
     canvas.style.setProperty('inset','0','important');
     canvas.style.setProperty('width','100%','important');
     canvas.style.setProperty('height','100%','important');
     canvas.style.setProperty('overflow','hidden','important');
     canvas.style.setProperty('background','#0B1F3D','important');
     tr='translate('+Math.round((vw-980*s2)/2)+'px,'+Math.round((vh-506*s2)/2)+'px) scale('+s2+')';
    }else{
     var w=p.getBoundingClientRect().width||vw;
     var s3=w/920;
     canvas.style.setProperty('width','100%','important');
     canvas.style.setProperty('height',(w*506/920)+'px','important');
     canvas.style.setProperty('overflow','hidden','important');
     tr='translate('+Math.round((w-980*s3)/2)+'px,0px) scale('+s3+')';
    }
    canvas.querySelectorAll('.studio-scene-vis').forEach(function(v){
     v.style.setProperty('position','absolute','important');
     v.style.setProperty('left','0','important');
     v.style.setProperty('top','0','important');
     v.style.setProperty('width','980px','important');
     v.style.setProperty('height','506px','important');
     v.style.setProperty('max-width','none','important');
     v.style.setProperty('transform-origin','0 0','important');
     v.__pfBPTr=tr;v.style.setProperty('transform',tr,'important');
    });
   }
   if(fs){
    var close=p.querySelector('.pf-fs-close');
    if(!close){close=document.createElement('button');close.className='pf-fs-close';close.type='button';close.textContent='\u00d7 Close';p.appendChild(close);}
    close.classList.remove('pf-bn-close-hidden');
    ['display','visibility','opacity','pointer-events'].forEach(function(k){close.style.removeProperty(k);});
    close.style.setProperty('display','block','important');
    close.style.setProperty('visibility','visible','important');
    close.style.setProperty('opacity','1','important');
    close.style.setProperty('pointer-events','auto','important');
    close.style.setProperty('z-index','2147483647','important');
   }
  }
  document.querySelectorAll('.pf-bf-free-list').forEach(function(e){e.remove();});
  var list=document.querySelector('.pf-bj-free-list');
  if(list){
   list.style.setProperty('background','#FFFFFF','important');
   var now=document.querySelector('.pf-bj-now');
   var m=now&&(now.textContent||'').match(/^\s*(\d+)\s+of\s+\d+/);
   var idx=m?parseInt(m[1],10)-1:-1;
   list.querySelectorAll('button').forEach(function(b,i){
    var on=(i===idx);
    if(idx>=0)b.classList.toggle('on',on);
    b.style.setProperty('background',on?'#FFF3CD':'#FFFFFF','important');
    b.style.setProperty('color','#1C1D1F','important');
    b.querySelectorAll('.t').forEach(function(e){e.style.setProperty('color','#1C1D1F','important');});
    b.querySelectorAll('.n').forEach(function(e){e.style.setProperty('color',on?'#7A5C00':'#6A6F73','important');});
   });
  }
 }
 document.addEventListener('click',function(e){
  var close=e.target.closest&&e.target.closest('.pf-fs-close');
  if(close){var p=close.closest('.player');
   if(p&&isFs(p)){e.preventDefault();e.stopImmediatePropagation();
    if(window.__pfBIExit)window.__pfBIExit(p);
    else{p.classList.remove('pf-pseudo-fullscreen','pf-fs-land','pf-fs-centre');document.body.classList.remove('pf-fs-open');}
    setTimeout(fit,80);return;}}
  var b=e.target.closest&&e.target.closest('.pf-bj-free-list button');
  if(b){var list=b.closest('.pf-bj-free-list');
   list.querySelectorAll('button').forEach(function(x){x.classList.remove('on');});
   b.classList.add('on');setTimeout(fit,80);}
 },true);
 fit();/* BQ no interval fit BP */
 document.addEventListener('fullscreenchange',function(){setTimeout(fit,60);setTimeout(fit,350);});
 window.addEventListener('resize',fit);
})();

/* FINAL20261217BQ stable no jump single owner */
(function(){if(window.__pfBQ)return;window.__pfBQ=1;
 function isFs(p){return p&&(p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p||document.webkitFullscreenElement===p);}
 function setP(el,k,v){if(el.style.getPropertyValue(k)!==v)el.style.setProperty(k,v,'important');}
 function fit(){
  var p=document.querySelector('.player');
  if(p){
   var fs=isFs(p),land=p.classList.contains('pf-fs-land');
   var canvas=p.querySelector('.studio-canvas');
   if(canvas){
    var vw=window.innerWidth,vh=window.innerHeight,tr,key;
    if(fs&&land){
     var cw=Math.max(vw,vh),ch=Math.min(vw,vh);
     var s=Math.min(cw/920,ch/506);
     tr='translate('+Math.round((cw-980*s)/2)+'px,'+Math.round((ch-506*s)/2)+'px) scale('+s+')';
     key='land'+vw+'x'+vh;
    }else if(fs){
     var s2=vw/920;
     setP(canvas,'position','absolute');setP(canvas,'inset','0');
     setP(canvas,'width','100%');setP(canvas,'height','100%');
     setP(canvas,'overflow','hidden');setP(canvas,'background','#0B1F3D');
     tr='translate('+Math.round((vw-980*s2)/2)+'px,'+Math.round((vh-506*s2)/2)+'px) scale('+s2+')';
     key='centre'+vw+'x'+vh;
    }else{
     var w=p.getBoundingClientRect().width||vw;
     var s3=w/920;
     setP(canvas,'width','100%');
     setP(canvas,'height',(w*506/920)+'px');
     setP(canvas,'overflow','hidden');
     tr='translate('+Math.round((w-980*s3)/2)+'px,0px) scale('+s3+')';
     key='normal'+Math.round(w);
    }
    var _v0=canvas.querySelector('.studio-scene-vis');if(p.__pfBQKey!==key||!_v0||_v0.style.transform!==tr){
     p.__pfBQKey=key;p.__pfBQTr=tr;
     canvas.querySelectorAll('.studio-scene-vis').forEach(function(v){
      setP(v,'position','absolute');setP(v,'left','0');setP(v,'top','0');
      setP(v,'width','980px');setP(v,'height','506px');
      setP(v,'max-width','none');setP(v,'transform-origin','0 0');
      setP(v,'transform',tr);
     });
    }
   }
   /* exactly one Close, only in fullscreen; write only on change */
   document.querySelectorAll('.pfu-close-fs').forEach(function(b){b.remove();});
   var close=p.querySelector('.pf-fs-close');
   if(fs&&!close){close=document.createElement('button');close.className='pf-fs-close';close.type='button';close.textContent='\u00d7 Close';p.appendChild(close);}
   if(close){
    if(fs){close.classList.remove('pf-bn-close-hidden');
     setP(close,'display','block');setP(close,'visibility','visible');
     setP(close,'opacity','1');setP(close,'pointer-events','auto');
     setP(close,'z-index','2147483647');
    }else{
     setP(close,'display','none');setP(close,'visibility','hidden');
     setP(close,'opacity','0');setP(close,'pointer-events','none');
    }
   }
   if(!fs&&document.body.classList.contains('pf-fs-open')&&!document.querySelector('.pf-pseudo-fullscreen')){
    document.body.classList.remove('pf-fs-open');document.body.style.overflow='';}
  }
  /* free list highlight follows now-playing, readable rows */
  document.querySelectorAll('.pf-bf-free-list').forEach(function(e){e.remove();});
  var list=document.querySelector('.pf-bj-free-list');
  if(list){
   var now=document.querySelector('.pf-bj-now');
   var m=now&&(now.textContent||'').match(/^\s*(\d+)\s+of\s+\d+/);
   var idx=m?parseInt(m[1],10)-1:-1;
   list.querySelectorAll('button').forEach(function(b,i){
    var on=(i===idx);
    if(idx>=0&&b.classList.contains('on')!==on)b.classList.toggle('on',on);
    setP(b,'background',on?'#FFF3CD':'#FFFFFF');
    setP(b,'color','#1C1D1F');
    b.querySelectorAll('.t').forEach(function(e){setP(e,'color','#1C1D1F');});
    b.querySelectorAll('.n').forEach(function(e){setP(e,'color',on?'#7A5C00':'#6A6F73');});
   });
  }
 }
 window.__pfBQFit=fit;
 document.addEventListener('click',function(e){
  var close=e.target.closest&&e.target.closest('.pf-fs-close');
  if(close){var p=close.closest('.player');
   if(p&&isFs(p)){e.preventDefault();e.stopImmediatePropagation();
    if(window.__pfBIExit)window.__pfBIExit(p);
    else{p.classList.remove('pf-pseudo-fullscreen','pf-fs-land','pf-fs-centre');document.body.classList.remove('pf-fs-open');}
    p.__pfBQKey=null;setTimeout(fit,80);setTimeout(fit,400);return;}}
  var b=e.target.closest&&e.target.closest('.pf-bj-free-list button');
  if(b){var list=b.closest('.pf-bj-free-list');
   list.querySelectorAll('button').forEach(function(x){x.classList.remove('on');});
   b.classList.add('on');}
  setTimeout(fit,80);setTimeout(fit,400);
 },true);
 fit();
 window.addEventListener('resize',fit);
 window.addEventListener('orientationchange',function(){setTimeout(fit,120);});
 document.addEventListener('fullscreenchange',function(){var p=document.querySelector('.player');if(p)p.__pfBQKey=null;setTimeout(fit,60);setTimeout(fit,400);});
 document.addEventListener('webkitfullscreenchange',function(){setTimeout(fit,60);});
 if(window.ResizeObserver){
  var lastW=0,ro=new ResizeObserver(function(entries){
   var w=entries[0]&&entries[0].contentRect&&entries[0].contentRect.width;
   if(w&&Math.abs(w-lastW)>1){lastW=w;fit();}
  });
  var p0=document.querySelector('.player');if(p0)ro.observe(p0);
 }
 if(window.MutationObserver){
  var mo=new MutationObserver(function(){fit();});
  var now0=document.querySelector('.pf-bj-now');
  if(now0)mo.observe(now0,{childList:true,characterData:true,subtree:true});
  /* single owner: if an older event writer overwrites scene transform, reapply once.
     No interval; observer fires only on actual style mutation, then sees expected value. */
  var guarding=false;
  var so=new MutationObserver(function(){
   if(guarding)return;
   var p=document.querySelector('.player');
   var v=p&&p.querySelector('.studio-scene-vis');
   if(p&&v&&p.__pfBQTr&&v.style.transform!==p.__pfBQTr){
    guarding=true;p.__pfBQKey=null;fit();guarding=false;
   }
  });
  document.querySelectorAll('.studio-scene-vis').forEach(function(v){
   so.observe(v,{attributes:true,attributeFilter:['style']});});
 }
})();

/* FINAL20261217BR actual fullscreen only */
(function(){if(window.__pfBR)return;window.__pfBR=1;
 var active=null,mode='centre',native=0;
 function fit(){if(window.__pfBQFit)window.__pfBQFit();}
 function vvSize(p){
  if(native||!active)return;
  var vv=window.visualViewport;
  var w=vv?vv.width:window.innerWidth,h=vv?vv.height:window.innerHeight;
  var x=vv?vv.offsetLeft:0,y=vv?vv.offsetTop:0;
  p.style.setProperty('left',x+'px','important');
  p.style.setProperty('top',y+'px','important');
  p.style.setProperty('width',w+'px','important');
  p.style.setProperty('height',h+'px','important');
  p.style.setProperty('min-width',w+'px','important');
  p.style.setProperty('min-height',h+'px','important');
 }
 function clearVv(p){['left','top','width','height','min-width','min-height'].forEach(function(k){p.style.removeProperty(k);});}
 function lockOrientation(){
  try{
   if(!screen.orientation)return;
   if(mode==='land'&&screen.orientation.lock)screen.orientation.lock('landscape').catch(function(){});
   else if(mode!=='land'&&screen.orientation.unlock)screen.orientation.unlock();
  }catch(err){}
 }
 function onNative(){
  native=1;if(active){clearVv(active);active.__pfBRNative=1;}
  lockOrientation();setTimeout(fit,60);setTimeout(fit,350);
 }
 function onNativeFail(){native=0;if(active){active.__pfBRNative=0;vvSize(active);}setTimeout(fit,60);}
 function requestNative(p){
  native=0;
  var video=p.querySelector('video');
  try{
   if(p.requestFullscreen){
    var r;
    try{r=p.requestFullscreen({navigationUI:'hide'});}
    catch(err){r=p.requestFullscreen();}
    if(r&&r.then)r.then(onNative).catch(function(){
     /* options form rejected: one plain retry inside transient activation */
     try{var r2=p.requestFullscreen();if(r2&&r2.then)r2.then(onNative).catch(onNativeFail);else onNative();}
     catch(err2){onNativeFail();}
    });
    else onNative();
    return;
   }
   if(p.webkitRequestFullscreen){p.webkitRequestFullscreen();onNative();return;}
   /* iPhone Safari: no element fullscreen, native video fullscreen only */
   if(video&&video.webkitEnterFullscreen){video.webkitEnterFullscreen();onNative();return;}
  }catch(err){}
  onNativeFail();
 }
 function enter(p,m){
  if(!p.__pfBIHome){
   var ph=document.createElement('div');ph.className='pf-bi-home';ph.style.display='none';
   if(p.parentNode)p.parentNode.insertBefore(ph,p);p.__pfBIHome=ph;
  }
  if(p.parentNode!==document.body)document.body.appendChild(p);
  active=p;mode=m;p.__pfBIMode=m;
  p.classList.remove('pf-fs-land','pf-fs-centre');
  p.classList.add(m==='land'?'pf-fs-land':'pf-fs-centre','pf-pseudo-fullscreen');
  ['transform','margin'].forEach(function(k){p.style.removeProperty(k);});
  document.documentElement.classList.add('pf-br-fs','pf-bi-fs');
  document.body.classList.add('pf-fs-open');document.body.style.overflow='hidden';
  var c=p.querySelector('.pf-fs-choice');if(c)c.classList.remove('on');
  var ov=p.querySelector('.pf-ios-ov');if(ov)ov.classList.add('on');
  p.classList.remove('pf-bh-hide');p.classList.add('pf-bh-tap','pf-bg-tap','pf-bd-tap');
  p.__pfBHhide=0;p.__pfAWUntil=Date.now()+2500;
  if(window.__pfBHshow)window.__pfBHshow(p);
  vvSize(p);fit();
  /* native request synchronously inside the user click */
  if(document.fullscreenElement===p||document.webkitFullscreenElement===p)onNative();
  else requestNative(p);
  requestAnimationFrame(function(){vvSize(p);fit();});
  [150,400,800].forEach(function(ms){setTimeout(function(){if(active===p){vvSize(p);fit();}},ms);});
 }
 function exit(p){
  p=p||active;if(!p)return;
  var wasNative=native;active=null;native=0;
  p.classList.remove('pf-pseudo-fullscreen','pf-fs-land','pf-fs-centre','pf-bh-tap','pf-bg-tap','pf-bd-tap');
  p.classList.add('pf-bh-hide');p.__pfBHhide=1;p.__pfAWUntil=0;p.__pfBRNative=0;
  clearVv(p);p.style.removeProperty('transform');p.style.removeProperty('margin');
  var ov=p.querySelector('.pf-ios-ov');if(ov)ov.classList.remove('on');
  document.documentElement.classList.remove('pf-br-fs','pf-bi-fs');
  document.body.classList.remove('pf-fs-open');document.body.style.overflow='';
  try{if(screen.orientation&&screen.orientation.unlock)screen.orientation.unlock();}catch(err){}
  if(wasNative||document.fullscreenElement){
   if(document.exitFullscreen)document.exitFullscreen().catch(function(){});
   else if(document.webkitExitFullscreen)document.webkitExitFullscreen();
  }
  var home=p.__pfBIHome;
  if(home&&home.parentNode){home.parentNode.insertBefore(p,home);home.remove();p.__pfBIHome=null;}
  p.__pfBQKey=null;
  requestAnimationFrame(function(){fit();window.dispatchEvent(new Event('resize'));});
  setTimeout(fit,120);setTimeout(fit,450);
 }
 window.__pfBREnter=enter;window.__pfBRExit=exit;
 window.__pfBIEnter=enter;window.__pfBIExit=exit;
 /* window capture runs before BI document-capture handler */
 window.addEventListener('click',function(e){
  var t=e.target;if(!t||!t.closest)return;
  var modeBtn=t.closest('.pf-fs-choice [data-mode]');
  if(modeBtn){var p=modeBtn.closest('.player,.pf-free-player');if(!p)return;
   e.preventDefault();e.stopImmediatePropagation();
   enter(p,modeBtn.dataset.mode==='land'?'land':'centre');return;}
  var sw=t.closest('.pf-az-mode');
  if(sw){var p2=sw.closest('.player,.pf-free-player');if(!p2)return;
   e.preventDefault();e.stopImmediatePropagation();
   enter(p2,p2.classList.contains('pf-fs-land')?'centre':'land');return;}
  var close=t.closest('.pf-fs-close,.pf-ios-ov [data-a="close"]');
  if(close){var p3=close.closest('.player,.pf-free-player');
   if(p3&&(active===p3||p3.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p3)){
    e.preventDefault();e.stopImmediatePropagation();exit(p3);return;}}
 },true);
 function fsChange(){
  var el=document.fullscreenElement||document.webkitFullscreenElement;
  if(active&&el===active){onNative();return;}
  if(active&&native&&!el){exit(active);return;}
  setTimeout(fit,60);setTimeout(fit,350);
 }
 document.addEventListener('fullscreenchange',fsChange);
 document.addEventListener('webkitfullscreenchange',fsChange);
 document.addEventListener('keydown',function(e){if(e.key==='Escape'&&active)exit(active);},true);
 window.addEventListener('resize',function(){if(active){vvSize(active);fit();}});
 window.addEventListener('orientationchange',function(){if(active)setTimeout(function(){vvSize(active);fit();},150);});
 if(window.visualViewport)window.visualViewport.addEventListener('resize',function(){if(active){vvSize(active);fit();}});
})();

/* FINAL20261217BS fit help free durations */
(function(){if(window.__pfBS)return;window.__pfBS=1;
 function fmt(s){s=Math.max(0,Math.floor(s||0));return Math.floor(s/60)+':'+('0'+s%60).slice(-2);}
 function norm(t){return (t||'').replace(/\s+/g,' ').trim().toLowerCase();}
 function setText(n,txt){if(n&&n.textContent!==txt)n.textContent=txt;}
 /* fit: clear stale canvas inline props on mode change, never write transform */
 function clean(){var p=document.querySelector('.player');if(!p)return;
  var c=p.querySelector('.studio-canvas');if(!c)return;
  var fs=p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p;
  if(fs&&p.classList.contains('pf-fs-land'))
   ['width','height','min-width','min-height','inset'].forEach(function(k){c.style.removeProperty(k);});
  else if(!fs){['position','inset'].forEach(function(k){c.style.removeProperty(k);});
   if(window.__pfBQFit)window.__pfBQFit();}}
 window.addEventListener('resize',clean);
 document.addEventListener('fullscreenchange',function(){setTimeout(clean,0);});
 var p0=document.querySelector('.player');
 if(p0&&window.MutationObserver)new MutationObserver(clean).observe(p0,{attributes:true,attributeFilter:['class']});
 /* need help: one pill, message icon, fixed only */
 var MSG='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4V6a2 2 0 0 1 2-2z"/></svg>';
 function help(){
  var pills=[].slice.call(document.querySelectorAll('#pf-support-float,a,button')).filter(function(el){
   return el.id==='pf-support-float'||(/need help/i.test(el.textContent||'')&&getComputedStyle(el).position==='fixed');});
  pills.forEach(function(el,i){
   if(i>0){el.classList.add('pf-bs-hidden');return;}
   el.classList.add('pf-help-pill-z');el.style.setProperty('font-size','13px','important');el.style.setProperty('bottom','calc(14px + env(safe-area-inset-bottom,0px))','important');
   if(!el.__pfBSHelp){el.__pfBSHelp=1;el.innerHTML=MSG+'<span>Need help</span>';}});}
 /* free hero/list */
 function cardOf(w){var el=w,card=w;
  while(el.parentElement&&el.parentElement!==document.body){
   el=el.parentElement;
   if(el.querySelectorAll('.pf-free-player').length!==1)break;
   if(el.querySelector('.pf-bj-free-list,.pf-bj-now'))break;
   card=el;}
  return card;}
 function durOf(w){var v=w.querySelector('video');
  if(v&&v.duration&&isFinite(v.duration))return fmt(v.duration);
  var dd=v&&(v.getAttribute('data-duration')||w.getAttribute('data-duration'));
  if(dd)return dd;
  var c=cardOf(w).cloneNode(true);
  c.querySelectorAll('.pf-free-player,.pf-bj-free-list,.pf-free-tabs,.pf-free-panel').forEach(function(e){e.remove();});
  var m=(c.textContent||'').match(/\b\d+:\d{2}\b/g)||[];
  return m.filter(function(x){return x!=='0:00';})[0]||'';}
 function free(){if(location.pathname.indexOf('free-lessons')<0)return;
  var h1=document.querySelector('h1');
  if(h1){var hero=h1.closest('section,header,[class*="hero"]')||h1.parentElement;
   if(hero&&!hero.querySelector('.pf-bj-free-list'))hero.classList.add('pf-bs-hero');}
  var wraps=[].slice.call(document.querySelectorAll('.pf-free-player')).filter(function(w){return !w.parentElement||!w.parentElement.closest('.pf-free-player');});
  wraps.forEach(function(w,i){if(i===0)return;
   w.classList.add('pf-bf-hidden');
   var card=cardOf(w);if(card!==w)card.classList.add('pf-bs-hidden');
   var v=w.querySelector('video');
   if(v&&(v.getAttribute('src')||v.getAttribute('data-src'))&&v.preload!=='metadata'){
    v.preload='metadata';v.addEventListener('loadedmetadata',tick,{once:true});}});
  var list=document.querySelector('.pf-bj-free-list');if(!list)return;
  var titles={};
  list.querySelectorAll('button').forEach(function(b,i){
   var t=b.querySelector('.t');if(t)titles[norm(t.textContent)]=1;
   var d=b.querySelector('.d'),w=wraps[i];
   if(d&&w&&(!d.textContent.trim()||d.textContent.trim()==='0:00')){
    var nd=durOf(w);if(nd&&nd!==d.textContent)d.textContent=nd;}});
  document.querySelectorAll('h2,h3,h4').forEach(function(h){
   if(h.closest('.pf-bj-free-list,.pf-free-player,.pf-bs-hero'))return;
   if(titles[norm(h.textContent)])h.classList.add('pf-bs-hidden');});
  document.querySelectorAll('.pf-free-top,.pf-free-caption,.pf-clarity-eyebrow,.pf-free-tabs,.pf-free-panel')
   .forEach(function(e){e.remove();});}
 function tick(){help();free();}
 tick();document.addEventListener('DOMContentLoaded',tick);
 [300,1000,2500].forEach(function(t){setTimeout(tick,t);});
 if(window.MutationObserver&&document.body){var queued=false;
  new MutationObserver(function(ms){var rel=ms.some(function(m){return m.type==='childList'||(m.target.parentElement&&m.target.parentElement.closest&&m.target.parentElement.closest('.pf-bj-free-list'));});
   if(!rel||queued)return;queued=true;
   setTimeout(function(){queued=false;tick();},150);})
   .observe(document.body,{childList:true,subtree:true,characterData:true});}
 /* duration truth: total = audio duration, seed declared, write on change */
 function durTick(){
  document.querySelectorAll('audio[id^="studio-audio-"]').forEach(function(a){
   var id=a.id.replace(/^studio-audio-/,'');
   var st=window.PA_STUDIOS&&PA_STUDIOS[id];
   var single=!st||!st.data||!st.data.scenes||st.data.scenes.length<=1;
   var beats=document.getElementById('pf-beats-'+id);
   var declared=parseFloat(beats&&beats.getAttribute('data-pf-duration'))||
    (st&&st.data&&st.data.scenes&&st.data.scenes[0]&&st.data.scenes[0].duration_sec)||0;
   var dur=(isFinite(a.duration)&&a.duration>0&&single)?a.duration:declared;
   if(!dur)return;
   if(st&&single)st.total=dur;
   var d=fmt(dur),cur=fmt(a.currentTime||0),txt=cur+' / '+d;
   document.querySelectorAll('.ctrl-time,[id^="studio-time-"],[id^="pf-audio-time-"]')
    .forEach(function(n){if(!/seek|slider/i.test(n.id))setText(n,txt);});
   document.querySelectorAll('.pf-ios-dur').forEach(function(n){setText(n,d);});
   document.querySelectorAll('.lesson-meta-line').forEach(function(n){
    setText(n,n.textContent.replace(/Narration\s+\d+:\d+/,'Narration '+d));});
   document.querySelectorAll('.lesson-main p > span,.pf-player-card p,.lesson-main span,.lesson-main p').forEach(function(n){
    if(n.children.length>1)return;
    var t=n.textContent.trim();
    if(/^About \d+:\d+$/.test(t))setText(n,'About '+d);
    else if(/^Narration:\s*\d+:\d+$/.test(t))n.innerHTML='<b>Narration:</b> '+d;
    else if(/^Listening length:\s*\d+:\d+$/.test(t))setText(n,'Listening length: '+d);});
   var sl=document.getElementById('pf-audio-slider-'+id);
   if(sl&&sl.max!=String(dur))sl.max=dur;
  });}
 durTick();setInterval(durTick,500);
 ['loadedmetadata','durationchange','seeked','play'].forEach(function(ev){
  document.addEventListener(ev,function(){setTimeout(durTick,30);},true);});
})();

/* FINAL20261217BT landscape topbar help free */
(function(){if(window.__pfBT)return;window.__pfBT=1;
 function setP(el,k,v){if(el&&el.style.getPropertyValue(k)!==v)el.style.setProperty(k,v,'important');}
 /* landscape: size rotated canvas/overlay in px from the player rect itself,
    never dvh/dvw (simulator iframe resolved those to a narrow strip) */
 function land(){
  var p=document.querySelector('.player');
  if(!p)return;
  var fs=p.classList.contains('pf-fs-land')&&(p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p);
  if(!fs){
   if(p.__pfBTLand){p.__pfBTLand=0;
    [p.querySelector('.studio-canvas'),p.querySelector('.pf-ios-ov')].forEach(function(c){
     if(!c)return;
     ['position','left','top','right','bottom','width','height','min-width','min-height','transform','transform-origin']
      .forEach(function(k){c.style.removeProperty(k);});});
    p.__pfBQKey=null;if(window.__pfBQFit)window.__pfBQFit();}
   return;}
  p.__pfBTLand=1;
  var r=p.getBoundingClientRect();
  var vw=Math.round(r.width)||window.innerWidth,vh=Math.round(r.height)||window.innerHeight;
  var portrait=vh>=vw;
  var cw=portrait?vh:vw,ch=portrait?vw:vh;
  [p.querySelector('.studio-canvas'),p.querySelector('.pf-ios-ov')].forEach(function(c){
   if(!c)return;
   setP(c,'position','absolute');setP(c,'left','50%');setP(c,'top','50%');
   setP(c,'right','auto');setP(c,'bottom','auto');
   setP(c,'width',cw+'px');setP(c,'height',ch+'px');
   setP(c,'min-width',cw+'px');setP(c,'min-height',ch+'px');
   setP(c,'transform-origin','center');
   setP(c,'transform',portrait?'translate(-50%,-50%) rotate(90deg)':'translate(-50%,-50%)');
  });
  var s=Math.min(cw/920,ch/506);
  var tr='translate('+Math.round((cw-980*s)/2)+'px,'+Math.round((ch-506*s)/2)+'px) scale('+s+')';
  p.__pfBQKey='bt-land'+vw+'x'+vh;p.__pfBQTr=tr;
  p.querySelectorAll('.studio-scene-vis').forEach(function(v){
   setP(v,'position','absolute');setP(v,'left','0');setP(v,'top','0');
   setP(v,'width','980px');setP(v,'height','506px');setP(v,'max-width','none');
   setP(v,'transform-origin','0 0');setP(v,'transform',tr);
  });
 }
 /* need help: above bottom nav off lesson pages, small pill on lesson pages */
 function help(){
  var pill=document.querySelector('.pf-help-pill-z');if(!pill)return;
  var lesson=document.body.classList.contains('pf-udemy-v4')||/\/lessons\//.test(location.pathname);
  var bottom=(lesson||window.innerWidth>1023)?'calc(14px + env(safe-area-inset-bottom,0px))':'calc(92px + env(safe-area-inset-bottom,0px))';
  setP(pill,'bottom',bottom);setP(pill,'font-size','13px');
 }
 /* free durations: fill 0:00 rows from card text (no word-boundary trap) */
 function freeDur(){
  if(location.pathname.indexOf('free-lessons')<0)return;
  var list=document.querySelector('.pf-bj-free-list');if(!list)return;
  var wraps=[].slice.call(document.querySelectorAll('.pf-free-player'))
   .filter(function(w){return !w.parentElement||!w.parentElement.closest('.pf-free-player');});
  list.querySelectorAll('button').forEach(function(b,i){
   var d=b.querySelector('.d');if(!d||(d.textContent&&d.textContent!=='0:00'))return;
   var w=wraps[i];if(!w)return;
   var v=w.querySelector('video');
   if(v&&v.duration&&isFinite(v.duration)){
    var s=Math.floor(v.duration);d.textContent=Math.floor(s/60)+':'+('0'+s%60).slice(-2);return;}
   var el=w,card=w;
   while(el.parentElement&&el.parentElement!==document.body){
    el=el.parentElement;
    if(el.querySelectorAll('.pf-free-player').length!==1)break;
    if(el.querySelector('.pf-bj-free-list,.pf-bj-now'))break;
    card=el;}
   var c=card.cloneNode(true);
   c.querySelectorAll('.pf-free-player,.pf-bj-free-list,.pf-free-tabs,.pf-free-panel').forEach(function(e){e.remove();});
   var m=(c.textContent||'').match(/(?:^|\D)(\d+:\d{2})(?!\d)/g)||[];
   var hit=m.map(function(x){return x.replace(/^\D/,'');}).filter(function(x){return x!=='0:00';})[0];
   if(hit)d.textContent=hit;
  });
 }
 function tick(){land();help();freeDur();}
 tick();document.addEventListener('DOMContentLoaded',tick);
 [150,600,1500].forEach(function(t){setTimeout(tick,t);});
 window.addEventListener('resize',tick);
 window.addEventListener('orientationchange',function(){setTimeout(tick,150);});
 document.addEventListener('fullscreenchange',function(){setTimeout(tick,60);setTimeout(tick,400);});
 document.addEventListener('click',function(){setTimeout(tick,80);setTimeout(tick,450);},true);
 var p0=document.querySelector('.player');
 if(p0&&window.MutationObserver)new MutationObserver(function(){setTimeout(tick,0);})
  .observe(p0,{attributes:true,attributeFilter:['class']});
})();

/* FINAL20261217BU notes saved to account */
(function(){if(window.__pfBU)return;window.__pfBU=1;
 var URL_='https://eofsotgclhwsdwvbbtib.supabase.co/rest/v1/learner_notes';
 var KEY='sb_publishable_4d5gOEpkTOMp7NadcV9ErA_Ujcc2ahU';
 var cloud=null,loading=false; /* lesson_id -> note, null until loaded */
 function session(){
  try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);
   if(!/^sb-.*-auth-token$/.test(k))continue;
   var v=JSON.parse(localStorage.getItem(k)||'null');if(!v)continue;
   var s=v.currentSession||v;
   if(s&&s.access_token&&s.user&&s.user.id)return{id:s.user.id,token:s.access_token};
  }}catch(e){}
  return null;
 }
 function req(method,path,body,prefer){
  var u=session();if(!u)return Promise.resolve(null);
  var h={apikey:KEY,Authorization:'Bearer '+u.token,'Content-Type':'application/json'};
  if(prefer)h.Prefer=prefer;
  return fetch(URL_+path,{method:method,headers:h,body:body?JSON.stringify(body):undefined})
   .then(function(r){if(!r.ok)return null;return r.json().catch(function(){return[];});})
   .catch(function(){return null;});
 }
 function lessonId(key){return String(key||'').replace(/^studio-/,'');}
 function upsert(id,note){
  var u=session();if(!u||!id)return Promise.resolve(false);
  if(!note)return del(id);
  return req('POST','?on_conflict=user_id,lesson_id',
   [{user_id:u.id,lesson_id:id,note:note,updated_at:new Date().toISOString()}],
   'resolution=merge-duplicates,return=representation')
   .then(function(r){if(r&&cloud)cloud[id]=note;return !!r;});
 }
 function del(id){
  var u=session();if(!u||!id)return Promise.resolve(false);
  return req('DELETE','?user_id=eq.'+encodeURIComponent(u.id)+
   '&lesson_id=eq.'+encodeURIComponent(id),null,'return=representation')
   .then(function(r){if(r&&cloud)delete cloud[id];return !!r;});
 }
 function localNotes(){
  var out={};
  try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i),v=localStorage.getItem(k);
   if(!v)continue;
   if(k.indexOf('pa-note-')===0)out[lessonId(k.slice(8))]=v;
   else if(k.indexOf('pf-free-note-')===0)out['free:'+k.slice(13)]=v;
  }}catch(e){}
  return out;
 }
 function applyToPage(){
  if(!cloud)return;
  document.querySelectorAll('[id^="studio-note-editor-"]').forEach(function(ed){
   var ta=ed.querySelector('textarea');if(!ta)return;
   var id=lessonId(ta.id.replace('studio-note-text-',''));
   var note=cloud[id];
   if(note==null)return;
   if(ta.value!==note)ta.value=note;
   try{localStorage.setItem('pa-note-studio-'+id,note);}catch(e){}
   var view=ed.querySelector('.pf-note-saved-text');
   if(view){view.textContent=note;view.style.display=note?'block':'none';}
   var box=document.querySelector('.pf-saved-note');
   if(box){box.textContent=note;box.style.display=note?'block':'none';}
  });
 }
 function status(id,text){
  var msg=document.getElementById('studio-note-saved-'+id);
  if(msg){msg.textContent=text;msg.style.display='';}
 }
 function load(){
  var u=session();if(!u||loading)return;loading=true;
  req('GET','?user_id=eq.'+encodeURIComponent(u.id)+'&select=lesson_id,note&limit=2000')
  .then(function(rows){
   loading=false;
   if(!rows)return; /* table not applied yet: stay local, retry next load */
   cloud={};rows.forEach(function(r){cloud[r.lesson_id]=r.note;});
   /* one-time migration: upload local notes the account does not have */
   var local=localNotes(),jobs=[];
   Object.keys(local).forEach(function(id){
    if(cloud[id]==null&&local[id])jobs.push(upsert(id,local[id]));
   });
   Promise.all(jobs).then(function(){
    try{localStorage.setItem('pa-notes-migrated-'+u.id,'1');}catch(e){}
    applyToPage();
   });
   applyToPage();
  });
 }
 /* save: wrap the existing saver, then write through to the account */
 function wrapSave(){
  var orig=window.pfSaveNote;
  if(orig&&!orig.__pfBU){
   window.pfSaveNote=function(id){
    orig(id);
    var ta=document.getElementById('studio-note-text-'+id);
    var note=ta?ta.value:'';
    if(!session()){status(id,'Note saved on this device. Sign in to save it to your account.');return;}
    upsert(lessonId(id),note).then(function(ok){
     status(id,ok?'Note saved to your account.':'Note saved on this device.');
    });
   };
   window.pfSaveNote.__pfBU=1;
  }
 }
 /* delete: lesson delete button and free-notes delete button */
 document.addEventListener('click',function(e){
  var t=e.target;
  var delBtn=t.closest?t.closest('.pf-note-delete'):null;
  if(delBtn){
   var ed=delBtn.closest('[id^="studio-note-editor-"]');
   var ta=ed?ed.querySelector('textarea'):null;
   if(ta)del(lessonId(ta.id.replace('studio-note-text-','')));
   return;
  }
  var panel=t.closest?t.closest('.pf-free-panel'):null;
  if(panel&&t.tagName==='BUTTON'){
   var btns=panel.querySelectorAll('button');
   var title=(document.querySelector('.pf-bj-now')||{}).textContent||'';
   if(btns[1]===t&&title)del('free:'+title.trim());
   else if(btns[0]===t&&title){
    var fta=panel.querySelector('textarea');
    if(fta)upsert('free:'+title.trim(),fta.value);
   }
  }
 },true);
 wrapSave();
 document.addEventListener('DOMContentLoaded',function(){wrapSave();load();});
 [800,2500].forEach(function(t){setTimeout(function(){wrapSave();if(!cloud)load();else applyToPage();},t);});
 window.__pfBUNotes={load:load,upsert:upsert,del:del,cloud:function(){return cloud;}};
})();

/* FINAL20261217BV udemy seek table contain play landscape help */
(function(){if(window.__pfBV)return;window.__pfBV=1;
 function setP(el,k,v){if(el&&el.style.getPropertyValue(k)!==v)el.style.setProperty(k,v,'important');}
 function media(p){return p?p.querySelector('audio,video'):document.querySelector('audio[id^="studio-audio"]');}
 function studioId(p){var a=p&&p.querySelector('audio[id^="studio-audio-"]');
  if(a)return a.id.replace('studio-audio-','');
  var s=p&&p.querySelector('.studio-progress input[id^="studio-slider-"]');
  return s?s.id.replace('studio-slider-',''):null;}
 function show(p){if(!p)return;p.classList.add('pf-bv-show');
  clearTimeout(p.__pfBVHide);p.__pfBVHide=setTimeout(function(){p.classList.remove('pf-bv-show');},2000);}
 function seekPct(inp){var max=parseFloat(inp.max)||1000,v=parseFloat(inp.value)||0;
  var pct=(max?v/max*100:0)+'%';inp.style.setProperty('--pf-seek-pct',pct);inp.style.setProperty('--pfu-seek',pct);}
 function layout(){
  document.querySelectorAll('.player .playerbar').forEach(function(bar){
   var prog=bar.querySelector('.studio-progress'),row=bar.querySelector('.ctrl-row');
   if(prog&&prog.parentElement!==bar)bar.insertBefore(prog,row||bar.firstChild);
   if(prog){var inp=prog.querySelector('input[type="range"]');if(inp)seekPct(inp);}});
  document.querySelectorAll('.pf-free-player .pf-free-bar').forEach(function(bar){
   var seek=bar.querySelector('.pf-free-seek'),row=bar.querySelector('.pf-free-row');
   if(seek&&seek.parentElement!==bar)bar.insertBefore(seek,row||bar.firstChild);});
 }
 /* contain fit: scale by 980 (never 920), whole scene/table visible, no crop */
 function fit(){
  layout();
  var p=document.querySelector('.player');if(!p)return;
  var canvas=p.querySelector('.studio-canvas');if(!canvas)return;
  var fs=p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p||document.webkitFullscreenElement===p;
  var land=p.classList.contains('pf-fs-land');
  var vv=window.visualViewport;
  var vw=Math.round((vv&&vv.width)||window.innerWidth),vh=Math.round((vv&&vv.height)||window.innerHeight);
  var cw,ch,s,tr;
  if(fs){
   setP(p,'position','fixed');setP(p,'left','0');setP(p,'top','0');setP(p,'right','auto');setP(p,'bottom','auto');
   setP(p,'width',vw+'px');setP(p,'height',vh+'px');setP(p,'min-width',vw+'px');setP(p,'min-height',vh+'px');
   setP(p,'margin','0');setP(p,'transform','none');setP(p,'background','#000');
   if(land&&vh>vw){cw=vh;ch=vw;}else{cw=vw;ch=vh;}
   [canvas,p.querySelector('.pf-ios-ov')].forEach(function(c){if(!c)return;
    setP(c,'position','absolute');setP(c,'left','50%');setP(c,'top','50%');setP(c,'right','auto');setP(c,'bottom','auto');
    setP(c,'width',cw+'px');setP(c,'height',ch+'px');setP(c,'min-width',cw+'px');setP(c,'min-height',ch+'px');
    setP(c,'max-width','none');setP(c,'max-height','none');setP(c,'margin','0');setP(c,'overflow','hidden');
    setP(c,'transform-origin','center');
    setP(c,'transform',(land&&vh>vw)?'translate(-50%,-50%) rotate(90deg)':'translate(-50%,-50%)');});
   s=Math.min(cw/980,ch/506);
   tr='translate('+Math.round((cw-980*s)/2)+'px,'+Math.round((ch-506*s)/2)+'px) scale('+s+')';
  }else{
   if(p.__pfBVFs){p.__pfBVFs=0;
    ['position','left','top','right','bottom','width','height','min-width','min-height','margin','transform','background']
     .forEach(function(k){p.style.removeProperty(k);});
    [canvas,p.querySelector('.pf-ios-ov')].forEach(function(c){if(!c)return;
     ['position','left','top','right','bottom','width','height','min-width','min-height','max-width','max-height','transform','transform-origin']
      .forEach(function(k){c.style.removeProperty(k);});});}
   var w=Math.round(p.getBoundingClientRect().width)||vw;
   cw=w;ch=Math.round(w*506/980);s=cw/980;
   setP(canvas,'width','100%');setP(canvas,'height',ch+'px');setP(canvas,'overflow','hidden');
   tr='translate(0px,0px) scale('+s+')';
  }
  if(fs)p.__pfBVFs=1;
  p.__pfBVTr=tr;p.__pfBQKey='bv'+(fs?(land?'land':'centre'):'normal')+cw+'x'+ch;p.__pfBQTr=tr;
  canvas.querySelectorAll('.studio-scene-vis').forEach(function(v){
   setP(v,'position','absolute');setP(v,'left','0');setP(v,'top','0');
   setP(v,'width','980px');setP(v,'height','506px');setP(v,'max-width','none');
   setP(v,'transform-origin','0 0');setP(v,'transform',tr);});
  var _v=canvas.querySelector('.studio-scene-vis');if(_v){p.__pfBVTrNorm=_v.style.transform;p.__pfBQTr=_v.style.transform;}
 }
 function help(){
  var top=document.querySelector('.pfu-topbar');
  var pills=[].slice.call(document.querySelectorAll('.pf-help-pill-z'));
  var pill=pills.filter(function(x){return x.classList.contains('pf-bv-help-docked');})[0]||pills[0];
  if(!pill&&top){pill=document.createElement('a');pill.className='pf-help-pill-z';
   pill.href='https://www.linkedin.com/company/payments-training-hub';
   pill.target='_blank';pill.rel='noopener';
   pill.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4V6a2 2 0 0 1 2-2z" fill="currentColor"/></svg><span>Need help</span>';}
  if(!pill)return;
  pills.forEach(function(x){if(x!==pill)x.style.setProperty('display','none','important');});
  if(top&&pill.parentElement!==top){pill.classList.add('pf-bv-help-docked');top.appendChild(pill);}
  else if(top)pill.classList.add('pf-bv-help-docked');
 }
 function bind(){
  document.querySelectorAll('.player,.pf-free-player').forEach(function(p){
   if(p.__pfBVBound)return;p.__pfBVBound=1;
   var m=media(p);
   if(m){var sync=function(){p.classList.toggle('pf-bv-playing',!m.paused&&!m.ended);
     if(m.paused)p.classList.add('pf-bv-show');};
    m.addEventListener('play',sync);m.addEventListener('pause',sync);m.addEventListener('ended',sync);sync();}
   p.querySelectorAll('.studio-progress input[type="range"],.pf-free-seek input[type="range"],.pf-ios-bottom input[type="range"]')
    .forEach(function(inp){inp.addEventListener('input',function(){seekPct(inp);show(p);});seekPct(inp);});
  });
 }
 function paintRows(){
  document.querySelectorAll('.studio-scene-vis table.explorer-table tbody tr').forEach(function(r,i){
   var cur=r.classList.contains('beat-current')||r.classList.contains('field-active');
   r.querySelectorAll('td').forEach(function(td){
    td.__pfBgAB=cur?'#FDE68A':'#FFFFFF';
    td.style.setProperty('background',cur?'#FEF3C7':(i%2?'#F8FAFC':'#FFFFFF'),'important');});});
 }
 function tick(){bind();fit();help();paintRows();}
 /* play/pause single owner: centre circle and bar button both really toggle, once */
 document.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('.pf-ios-ov [data-a="play"],.playerbar [id^="studio-play-"],.playerbar [aria-label="Play lesson"],.playerbar [aria-label="Pause lesson"]');
  if(!b)return;
  var p=b.closest('.player');if(!p)return;
  e.preventDefault();e.stopImmediatePropagation();show(p);
  var id=studioId(p);
  if(id&&typeof window.studioTogglePlay==='function')window.studioTogglePlay(id);
  else{var m=media(p);if(m){if(m.paused){var r=m.play();if(r&&r.catch)r.catch(function(){});}else m.pause();}}
  setTimeout(tick,60);
 },true);
 document.addEventListener('click',function(e){
  var p=e.target.closest&&e.target.closest('.player,.pf-free-player');
  if(p)show(p);
  setTimeout(tick,90);setTimeout(tick,500);
 },true);
 tick();document.addEventListener('DOMContentLoaded',tick);
 [150,600,1500].forEach(function(t){setTimeout(tick,t);});
 window.addEventListener('resize',tick);
 window.addEventListener('orientationchange',function(){setTimeout(tick,150);});
 document.addEventListener('fullscreenchange',function(){setTimeout(tick,60);setTimeout(tick,450);});
 if(window.visualViewport)window.visualViewport.addEventListener('resize',tick);
 var p0=document.querySelector('.player');
 if(p0&&window.MutationObserver){
  new MutationObserver(function(){setTimeout(tick,0);})
   .observe(p0,{attributes:true,attributeFilter:['class']});
  var guarding=false;
  var so=new MutationObserver(function(){
   if(guarding)return;
   var p=document.querySelector('.player');
   var v=p&&p.querySelector('.studio-scene-vis');
   if(p&&v&&p.__pfBVTrNorm&&v.style.transform!==p.__pfBVTrNorm){
    guarding=true;fit();guarding=false;}});
  document.querySelectorAll('.studio-scene-vis').forEach(function(v){
   so.observe(v,{attributes:true,attributeFilter:['style']});});
 }
})();

/* FINAL20261217BW desktop smaller no grey pill crown home hover */
(function(){if(window.__pfBW)return;window.__pfBW=1;
 function tick(){
  document.querySelectorAll('.pf-ios-bottom').forEach(function(n){n.setAttribute('aria-hidden','true');n.style.setProperty('display','none','important');});
  document.querySelectorAll('.pfu-brand').forEach(function(a){
   a.setAttribute('href','/');a.setAttribute('aria-label','Payments Training Hub home');
   a.style.setProperty('cursor','pointer','important');a.style.setProperty('pointer-events','auto','important');});
  document.querySelectorAll('.pf-logo-mark').forEach(function(m){
   if(m.closest('a'))return;var a=document.createElement('a');a.href='/';
   a.setAttribute('aria-label','Payments Training Hub home');a.className='pfu-brand';
   m.parentNode.insertBefore(a,m);a.appendChild(m);});
  document.querySelectorAll('.player').forEach(function(p){
   if(p.__pfBWBound)return;p.__pfBWBound=1;
   var show=function(){p.classList.add('pf-bw-show');clearTimeout(p.__pfBWHide);
    p.__pfBWHide=setTimeout(function(){p.classList.remove('pf-bw-show');},2000);};
   p.addEventListener('mouseenter',show);p.addEventListener('mousemove',show);
   p.addEventListener('mouseleave',function(){clearTimeout(p.__pfBWHide);p.classList.remove('pf-bw-show');});
  });
 }

 /* normal fullscreen only: chooser hidden, auto-enter centre */
 if(!window.__pfBWChoiceObs&&window.MutationObserver){
  window.__pfBWChoiceObs=new MutationObserver(function(){
   document.querySelectorAll('.pf-fs-choice.on').forEach(function(c){
    c.classList.remove('on');var p=c.closest('.player,.pf-free-player');
    if(p&&window.__pfBIEnter)window.__pfBIEnter(p,'centre');});});
  window.__pfBWChoiceObs.observe(document.documentElement,{attributes:true,attributeFilter:['class'],subtree:true});}

 /* BW main seek bar in fullscreen + arrow first/last */
 function bwBarArrows(){
  document.querySelectorAll('.player.pf-pseudo-fullscreen .playerbar,.player:fullscreen .playerbar')
   .forEach(function(bar){if(bar.style.getPropertyValue('display')!=='flex')
    bar.style.setProperty('display','flex','important');});
  document.querySelectorAll('.pfu-prev,.pfu-next').forEach(function(b){
   b.setAttribute('aria-label',b.classList.contains('pfu-next')?'Next lesson':'Previous lesson');});
 }
 bwBarArrows();
 if(window.MutationObserver&&!window.__pfBWBarObs){
  window.__pfBWBarObs=new MutationObserver(function(){bwBarArrows();});
  window.__pfBWBarObs.observe(document.documentElement,{attributes:true,attributeFilter:['style','class'],subtree:true});}
 setInterval(bwBarArrows,700);
 tick();document.addEventListener('DOMContentLoaded',tick);
 [150,600,1500].forEach(function(t){setTimeout(tick,t);});
 document.addEventListener('click',function(){setTimeout(tick,90);},true);
 document.addEventListener('fullscreenchange',function(){setTimeout(tick,60);});
})();

/* FINAL20261217BX contrast everywhere readable */
(function(){if(window.__pfBX)return;window.__pfBX=1;
 function rgb(s){var m=String(s||'').match(/rgba?\(([^)]+)\)/);if(!m)return null;var p=m[1].split(',').map(Number);if(p.length>3&&p[3]===0)return null;return p.slice(0,3);}
 function lum(c){return c.map(function(v){v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4);}).reduce(function(a,v,i){return a+v*[.2126,.7152,.0722][i];},0);}
 function ratio(a,b){var x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
 function bg(e){for(var n=e;n&&n!==document.documentElement;n=n.parentElement){var s=getComputedStyle(n);var c=rgb(s.backgroundColor);if(c)return c;var g=rgb(s.backgroundImage);if(g)return g;}return[255,255,255];}
 function fix(){
  document.querySelectorAll('button,li,a,span,div').forEach(function(e){if(/captions on\/off/i.test(e.textContent||'')&&e.children.length<3)e.style.setProperty('display','none','important');});
  var els=document.querySelectorAll('h1,h2,h3,h4,h5,p,li,a,span,small,td,th,label,button,strong');
  var n=0;
  for(var i=0;i<els.length&&n<3500;i++){var e=els[i];n++;
   if(e.closest('.player,.studio-canvas,svg,canvas,video,.pf-ios-overlay'))continue;
   if(!e.childNodes.length||![].some.call(e.childNodes,function(x){return x.nodeType===3&&x.textContent.trim();}))continue;
   var r=e.getBoundingClientRect();if(!r.width||!r.height)continue;
   var s=getComputedStyle(e);if(s.visibility==='hidden'||s.display==='none'||Number(s.opacity)===0)continue;
   var fg=rgb(s.color);if(!fg)continue;var b=bg(e);
   var large=parseFloat(s.fontSize)>=24||(parseFloat(s.fontSize)>=18.66&&Number(s.fontWeight)>=700);
   if(ratio(fg,b)>=(large?3:4.5))continue;
   var dark=[23,32,51],light=[248,250,252];
   e.style.setProperty('color',ratio(dark,b)>=ratio(light,b)?'#172033':'#F8FAFC','important');
   e.setAttribute('data-pf-bx','1');
  }
 }
 var t;function queue(){clearTimeout(t);t=setTimeout(fix,120);}
 fix();document.addEventListener('DOMContentLoaded',queue);
 [400,1200,3000].forEach(function(x){setTimeout(fix,x);});
 window.addEventListener('resize',queue);
 if(window.MutationObserver)new MutationObserver(queue).observe(document.documentElement,{childList:true,subtree:true});
})();

/* FINAL20261217BY mobile defects readable player kept */
(function(){if(window.__pfBY)return;window.__pfBY=1;
 function txt(e){return (e&&e.textContent||'').trim();}
 function fitTables(){document.querySelectorAll('.player .studio-scene-vis').forEach(function(s){
   s.querySelectorAll('svg').forEach(function(v){v.setAttribute('preserveAspectRatio','xMidYMid meet');});
   var t=s.querySelector('table.explorer-table');if(!t)return;
   var sizes=[30,27,24,21,19,17,15];
   for(var i=0;i<sizes.length;i++){s.style.setProperty('font-size',sizes[i]+'px','important');t.style.setProperty('font-size',sizes[i]+'px','important');
     if(t.scrollHeight<=512||t.getBoundingClientRect().height/Math.max(.01,(s.getBoundingClientRect().height/506))<=512)break;}
   s.classList.add('pf-by-fit');s.setAttribute('data-pf-by-font',s.style.fontSize);
 });}
 function allInOne(){document.querySelectorAll('h1,h2,h3,h4,strong').forEach(function(e){
   if(/all[-\s]?in[-\s]?one/i.test(txt(e))&&txt(e).length<90){e.classList.add('pf-by-allinone-heading');e.style.setProperty('color','#FFFFFF','important');}});}
 function mediaRetry(){document.querySelectorAll('video').forEach(function(v){
   if(v.__pfBY)return;v.__pfBY=1;v.preload='metadata';
   v.addEventListener('error',function(){var src=v.currentSrc||v.src||v.dataset.src;if(!src||v.__pfBYRetry)return;v.__pfBYRetry=1;
     setTimeout(function(){try{v.src=src;v.load();}catch(e){}},600);},true);});
  document.querySelectorAll('div,p,span').forEach(function(e){
   if(/^unable to play media\.?$/i.test(txt(e))){e.textContent='Tap play to watch this lesson.';e.classList.add('pf-by-media-note');}});}
 function contents(){document.querySelectorAll('div,p,section,aside').forEach(function(e){
   if(!/contents? could not load|could not load contents?/i.test(txt(e))||txt(e).length>180)return;
   var side=document.querySelector('.pfu-sidebar');e.classList.add('pf-by-contents');
   if(side&&side.innerHTML.trim()){e.innerHTML=side.innerHTML;}
   else{e.innerHTML='<strong>Course content</strong><br><a href="/courses">Browse all lessons</a>';}});}
 function controls(){document.querySelectorAll('.player,.pf-free-player').forEach(function(p){
   var bar=p.querySelector('.playerbar');if(!bar)return;
   function has(label){return bar.querySelector('[aria-label="'+label+'"]');}
   function media(){return p.querySelector('video,audio')||document.querySelector('audio');}
   function add(label,symbol,fn){if(has(label))return;var b=document.createElement('button');b.type='button';b.className='pf-by-ctl';
     b.setAttribute('aria-label',label);b.title=label;b.textContent=symbol;b.addEventListener('click',function(ev){ev.stopPropagation();fn();});
     var play=bar.querySelector('[aria-label="Play lesson"],[aria-label="Pause lesson"],[aria-label="Play"],[aria-label="Pause"]');
     if(play&&play.nextSibling)bar.insertBefore(b,play.nextSibling);else bar.appendChild(b);}
   add('Back 10 seconds','↺',function(){var m=media();if(m)m.currentTime=Math.max(0,m.currentTime-10);});
   add('Forward 10 seconds','↻',function(){var m=media();if(m)m.currentTime=Math.min(m.duration||1e9,m.currentTime+10);});
   if(!has('Mute narration')&&!has('Volume'))add('Volume','♪',function(){var m=media();if(m)m.muted=!m.muted;});
 });}
 function sidebar(){if(window.innerWidth>900)return;var side=document.querySelector('.pfu-sidebar'),p=document.querySelector('.player');if(!side||!p)return;
   var r=p.getBoundingClientRect(),top=Math.max(54,Math.min(window.innerHeight-180,r.bottom));
   side.style.setProperty('top',top+'px','important');
   side.style.setProperty('max-height','calc(100dvh - '+top+'px - 76px)','important');}
 function run(){fitTables();allInOne();mediaRetry();contents();controls();sidebar();}
 var t;function queue(){clearTimeout(t);t=setTimeout(run,100);}
 run();document.addEventListener('DOMContentLoaded',queue);
 [500,1500,3500].forEach(function(x){setTimeout(run,x);});
 window.addEventListener('resize',queue);window.addEventListener('scroll',queue,{passive:true});
 if(window.MutationObserver)new MutationObserver(queue).observe(document.documentElement,{childList:true,subtree:true});
})();

/* FINAL20261217BY2 compact module nav readable */
(function(){if(window.__pfBY2)return;window.__pfBY2=1;
 function moduleBox(){document.querySelectorAll('h1,h2,h3,h4,div,section,aside').forEach(function(e){
  if(/^in this module$/i.test((e.textContent||'').trim())){var box=e.closest('section,aside,div');if(box)box.classList.add('pf-by-module');}});}
 function fitRows(){document.querySelectorAll('.player .studio-scene-vis table.explorer-table').forEach(function(t){
  var rows=[].slice.call(t.querySelectorAll('tr'));rows.forEach(function(r){r.style.removeProperty('display');});
  var scene=t.closest('.studio-scene-vis');scene.style.setProperty('font-size','24px','important');t.style.setProperty('font-size','24px','important');
  function over(){return t.scrollHeight>512;}
  if(!over())return;
  var cur=rows.findIndex(function(r){return /beat-current|field-active/.test(r.className);});if(cur<0)cur=1;
  rows.forEach(function(r,i){if(i!==0&&Math.abs(i-cur)>1)r.style.setProperty('display','none','important');});
  if(over()){scene.style.setProperty('font-size','19px','important');t.style.setProperty('font-size','19px','important');
   rows.forEach(function(r,i){if(i!==0&&i!==cur)r.style.setProperty('display','none','important');});}
  scene.classList.add('pf-by-fit');});}
 function pad(){if(window.innerWidth<=900)document.body.style.setProperty('padding-bottom','132px','important');}
 function run(){moduleBox();fitRows();pad();}
 var t;function queue(){clearTimeout(t);t=setTimeout(run,100);}
 run();document.addEventListener('DOMContentLoaded',queue);
 [500,1500,3500].forEach(function(x){setTimeout(run,x);});
 window.addEventListener('resize',queue);
 if(window.MutationObserver)new MutationObserver(queue).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
})();

/* FINAL20261217BY3 compact bar table final */
(function(){if(window.__pfBY3)return;window.__pfBY3=1;
 function run(){
  if(window.innerWidth<=900){document.body.style.setProperty('padding-bottom','132px','important');
   document.querySelectorAll('.player:not(:fullscreen):not(.pf-pseudo-fullscreen) .playerbar').forEach(function(bar){
    bar.style.setProperty('position','relative','important');bar.style.setProperty('bottom','auto','important');
    bar.style.setProperty('left','auto','important');bar.style.setProperty('right','auto','important');
    bar.style.setProperty('width','100%','important');bar.style.setProperty('display','flex','important');
    bar.style.setProperty('flex-wrap','wrap','important');bar.style.setProperty('background','#0B1B35','important');
    bar.style.setProperty('opacity','1','important');bar.style.setProperty('transform','none','important');});}
  document.querySelectorAll('.player .studio-scene-vis table.explorer-table').forEach(function(t){
   if(t.scrollHeight<=512)return;var rows=[].slice.call(t.querySelectorAll('tr'));
   var cur=rows.findIndex(function(r){return /beat-current|field-active/.test(r.className);});if(cur<0)cur=1;
   var scene=t.closest('.studio-scene-vis');scene.style.setProperty('font-size','19px','important');t.style.setProperty('font-size','19px','important');
   rows.forEach(function(r,i){if(i!==0&&Math.abs(i-cur)>1)r.style.setProperty('display','none','important');});
   if(t.scrollHeight>512)rows.forEach(function(r,i){if(i!==0&&i!==cur)r.style.setProperty('display','none','important');});
  });}
 var t;function queue(){clearTimeout(t);t=setTimeout(run,120);}
 run();[600,1600,3600].forEach(function(x){setTimeout(run,x);});
 window.addEventListener('resize',queue);
 if(window.MutationObserver)new MutationObserver(queue).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style']});
})();

/* FINAL20261217BY4 table clip player height */
(function(){if(window.__pfBY4)return;window.__pfBY4=1;
 function run(){document.querySelectorAll('.player .studio-scene-vis table.explorer-table').forEach(function(t){
  var cur=t.querySelector('tr.beat-current,tr.field-active');if(!cur)return;
  var head=t.querySelector('thead');t.scrollTop=Math.max(0,cur.offsetTop-(head?head.offsetHeight:0));});}
 var t;function queue(){clearTimeout(t);t=setTimeout(run,150);}
 run();[700,1700,3700].forEach(function(x){setTimeout(run,x);});
 if(window.MutationObserver)new MutationObserver(queue).observe(document.documentElement,{attributes:true,subtree:true,attributeFilter:['class']});
})();

/* FINAL20261217BY5 inline height table clip */
(function(){if(window.__pfBY5)return;window.__pfBY5=1;
 function run(){
  if(window.innerWidth<=900)document.querySelectorAll('.player').forEach(function(p){
   if(p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p)return;
   p.style.setProperty('height','calc(56.25vw + 64px)','important');
   p.style.setProperty('min-height','calc(56.25vw + 64px)','important');});
  document.querySelectorAll('.player .studio-scene-vis table.explorer-table').forEach(function(t){
   t.style.setProperty('display','block','important');t.style.setProperty('height','506px','important');
   t.style.setProperty('max-height','506px','important');t.style.setProperty('overflow','hidden','important');});}
 run();[700,1700,3700].forEach(function(x){setTimeout(run,x);});
 window.addEventListener('resize',run);
})();

/* FINAL20261217BY6 table wrap focus */
(function(){if(window.__pfBY6)return;window.__pfBY6=1;
 function run(){document.querySelectorAll('.player .studio-scene-vis table.explorer-table').forEach(function(t){
  if(!t.parentElement.classList.contains('pf-by-tablewrap')){var w=document.createElement('div');w.className='pf-by-tablewrap';
   w.style.cssText='height:506px!important;max-height:506px!important;overflow:hidden!important;width:100%!important';
   t.parentElement.insertBefore(w,t);w.appendChild(t);}
  var rows=[].slice.call(t.querySelectorAll('tr'));
  var cur=rows.findIndex(function(r){return /beat-current|field-active/.test(r.className);});if(cur<0)cur=1;
  if(t.scrollHeight>512)rows.forEach(function(r,i){if(i!==0&&Math.abs(i-cur)>1)r.style.setProperty('display','none','important');});
 });}
 var t;function queue(){clearTimeout(t);t=setTimeout(run,180);}
 run();[800,1800,3800].forEach(function(x){setTimeout(run,x);});
 if(window.MutationObserver)new MutationObserver(queue).observe(document.documentElement,{attributes:true,subtree:true,attributeFilter:['class']});
})();

/* FINAL20261217BZ drawer hero free intro metadata tabs search dialog */
(function(){if(window.__pfBZ)return;window.__pfBZ=1;
 function txt(e){return (e&&e.textContent||'').trim();}
 function drawer(){var d=document.getElementById('pfDrawer'),sc=document.querySelector('.pf-drawer-scrim');
  if(d){var open=/open|visible|active|show/.test(d.className)||d.getAttribute('aria-hidden')==='false'||document.body.classList.contains('pf-drawer-open');
   d.classList.toggle('pf-bz-closed',!open);if(sc)sc.classList.toggle('pf-bz-closed',!open);}
  document.querySelectorAll('button').forEach(function(b){if(/^hide$/i.test(txt(b))){b.classList.add('pf-bz-hide');
   if(!b.__pfBZ){b.__pfBZ=1;b.addEventListener('click',function(){var s=document.querySelector('.pfu-sidebar');
    if(s){s.classList.add('pfu-sidebar-closed');s.style.setProperty('display','none','important');}b.setAttribute('aria-expanded','false');});}}});}
 function hero(){document.querySelectorAll('.pth-home2,.pf-hero,.hero,.pf-hero-landing').forEach(function(h){
  h.querySelectorAll('video').forEach(function(v){v.muted=true;v.setAttribute('playsinline','');v.preload='metadata';
   if(v.paused&&v.getAttribute('src')){var p=v.play();if(p&&p.catch)p.catch(function(){});}});});}
 function signedIn(){try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);
   if(/auth-token|supabase.*auth|pa-auth|session/i.test(k)&&localStorage.getItem(k))return true;}}catch(e){}
  var a=document.getElementById('authState');return !!(a&&!/not signed in/i.test(txt(a))&&txt(a));}
 function fmt(s){if(!isFinite(s)||s<0)return '0:00';s=Math.round(s);return Math.floor(s/60)+':'+('0'+(s%60)).slice(-2);}
 function free(){var si=signedIn();
  document.querySelectorAll('.pf-be-signin').forEach(function(o){if(si||document.querySelector('video[src],video source[src]'))o.remove();});
  document.querySelectorAll('video').forEach(function(v){
   function upd(){var box=v.closest('.player,.pf-free-player,section,div')||document;
    box.querySelectorAll('.pf-time,.time,.player-time,[class*="duration"],[class*="time"]').forEach(function(e){
     if(v.duration&&(Date.now()-(v.__pfBZSeekAt||0)>2500))e.textContent=fmt(v.__pfBZSeek!=null&&Date.now()-(v.__pfBZSeekAt||0)<=2500?v.__pfBZSeek:v.currentTime)+' / '+fmt(v.duration);});}
   if(!v.__pfBZ){v.__pfBZ=1;v.addEventListener('loadedmetadata',upd);v.addEventListener('durationchange',upd);v.addEventListener('timeupdate',upd);}
   upd();
   var wrap=v.closest('.player,.pf-free-player');var bar=wrap?wrap.querySelector('.playerbar'):null;
   if(bar)bar.querySelectorAll('input[type="range"]').forEach(function(r){if(r.__pfBZ)return;r.__pfBZ=1;r.disabled=false;
    r.addEventListener('input',function(){if(v.duration){var max=parseFloat(r.max)||100;r.max=max;
     var target=Math.min(v.duration,Math.max(0,(parseFloat(r.value)/max)*v.duration));v.__pfBZSeek=target;v.__pfBZSeekAt=Date.now();try{v.currentTime=target;}catch(e){}var bx=v.closest('.player,.pf-free-player');if(bx)bx.querySelectorAll('.pf-time,.time,.player-time').forEach(function(e){e.textContent=fmt(target)+' / '+fmt(v.duration);});}});});});}
 function intro(){document.querySelectorAll('h1,h2,h3,h4').forEach(function(h){
  if(/^(introduction|intro|welcome|overview)$/i.test(txt(h))){var s=h.closest('section,div,article');if(s)s.classList.add('pf-bz-intro');}});}
 function metadata(){document.querySelectorAll('.lesson-meta-line,.lesson-meta,.pf-meta').forEach(function(e){
   var t=txt(e),m=t.match(/About\s+(\d+:\d{2})/i);
   if(m){var nt=t.replace(new RegExp('\\s*Narration:\\s*'+m[1].replace(':','\\:')+'\\b','i'),'');
    if(nt!==t&&e.children.length===0)e.textContent=nt;}
   var seen={};e.querySelectorAll('span,small').forEach(function(c){var k=txt(c);
    if(k&&seen[k])c.classList.add('pf-bz-dup');seen[k]=1;});});
  document.querySelectorAll('.pf-footer,footer').forEach(function(f){var seen={};
   f.querySelectorAll('a,li,p').forEach(function(c){var k=(c.getAttribute&&c.getAttribute('href')||'')+'|'+txt(c);
    if(txt(c)&&seen[k])c.classList.add('pf-bz-dup');seen[k]=1;});});}
 var ROUTES=/^(courses|pricing|search|situations|dashboard|signin|free-lessons|career-vault|support|about|reference|explorer|practice|tests|simulators|investigation-lab|weekly-case|ba-studio|course-map|my-purchases|payment|verify|mba-catalog|certification|mock-tests)(\/.*|#.*)?$/;
 function links(){document.querySelectorAll('a[href]').forEach(function(a){var h=a.getAttribute('href');if(!h)return;
   var m=h.match(/^(?:\.\.\/|\.\/)+(.+)$/);if(m&&ROUTES.test(m[1]))a.setAttribute('href','/'+m[1]);
   else if(ROUTES.test(h))a.setAttribute('href','/'+h);
   else if(/^(?:\.\.\/|\.\/)?assets\//.test(h))a.setAttribute('href','/'+h.replace(/^(?:\.\.\/|\.\/)+/,''));
   else if(h==='../'||h==='..')a.setAttribute('href','/');});
  document.querySelectorAll('img[src],link[href]').forEach(function(e){var a=e.tagName==='IMG'?'src':'href',h=e.getAttribute(a);
   if(h&&/^(?:\.\.\/|\.\/)?assets\//.test(h))e.setAttribute(a,'/'+h.replace(/^(?:\.\.\/|\.\/)+/,''));});}
 function search(){document.querySelectorAll('[class*="search-result"],.search-card,.pf-search-card').forEach(function(e){
  e.style.setProperty('max-height','none','important');e.style.setProperty('overflow','visible','important');
  e.querySelectorAll('*').forEach(function(c){c.style.setProperty('white-space','normal','important');
   c.style.setProperty('text-overflow','clip','important');c.style.setProperty('max-height','none','important');});});}
 function dialog(){document.querySelectorAll('dialog,[role="dialog"],.modal,.pf-modal,[class*="popup"],[class*="dialog"]').forEach(function(d){
   if(!/all[-\s]?in[-\s]?one/i.test(txt(d)))return;
   var b=[].slice.call(d.querySelectorAll('button,[aria-label*="close" i],.close,[class*="close"]')).find(function(x){return /close|×|✕/i.test(txt(x)+(x.getAttribute('aria-label')||'')+(x.className||''));});
   if(!b||!/close|×|✕/i.test(txt(b)+(b.getAttribute('aria-label')||''))){b=document.createElement('button');
    b.type='button';b.textContent='×';b.setAttribute('aria-label','Close');d.appendChild(b);}
   b.classList.add('pf-bz-dialog-close');
   if(!b.__pfBZ){b.__pfBZ=1;b.addEventListener('click',function(ev){ev.stopPropagation();ev.preventDefault();
    try{localStorage.setItem('pf-bz-aio-closed',String(Date.now()));}catch(e){}
    if(d.close)try{d.close();}catch(e){} d.style.setProperty('display','none','important');d.removeAttribute('open');});}
   if(!d.__pfBZ){d.__pfBZ=1;d.addEventListener('click',function(ev){if(ev.target===d)b.click();});
    document.addEventListener('keydown',function(ev){if(ev.key==='Escape'&&getComputedStyle(d).display!=='none')b.click();});}});}
 function run(){drawer();hero();free();intro();metadata();links();search();dialog();}
 var t;function queue(){clearTimeout(t);t=setTimeout(run,100);}
 run();document.addEventListener('DOMContentLoaded',queue);
 [500,1500,3500].forEach(function(x){setTimeout(run,x);});
 window.addEventListener('resize',queue);
 if(window.MutationObserver)new MutationObserver(queue).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['class','aria-hidden','src']});
})();

/* FINAL20261217CA compact homepage buttons premium hero */
(function(){if(window.__pfCA)return;window.__pfCA=1;
 function txt(e){return (e&&e.textContent||'').trim().replace(/\s+/g,' ');}
 function run(){if(!/^\/(index\.html)?$/.test(location.pathname))return;
  document.querySelectorAll('.pa-premium-banner,section,div').forEach(function(e){
   var t=txt(e);if(e.children.length<8&&/^Premium Member\b/.test(t)&&/Continue:/.test(t)&&t.length<260)e.classList.add('pf-ca-premium');});
  document.querySelectorAll('a,button').forEach(function(e){var t=txt(e);
   if(/^(Watch 8 free lessons|See courses and pricing|Courses & pricing)$/.test(t)){e.classList.add('pf-ca-btn');
    if(t==='See courses and pricing')e.textContent='Courses & pricing';}
   if(/^Explore All Courses\b/.test(t))e.classList.add('pf-ca-hide');
   if(t==='Free'&&e.closest('.pth-home2,.pf-clarity-hero'))e.classList.add('pf-ca-hide');});}
 var t;function q(){clearTimeout(t);t=setTimeout(run,80);}
 run();document.addEventListener('DOMContentLoaded',q);[400,1200,3000].forEach(function(x){setTimeout(run,x);});
 if(window.MutationObserver)new MutationObserver(q).observe(document.documentElement,{childList:true,subtree:true});
})();

/* FINAL20261217CB scene top no strip logo seek table arrows metadata */
(function(){if(window.__pfCB)return;window.__pfCB=1;
 function txt(e){return (e&&e.textContent||'').trim().replace(/\s+/g,' ');}
 function metadata(){document.querySelectorAll('.lesson-meta-line,.lesson-meta,.pf-meta,.pfu-meta,[class*="meta"]').forEach(function(e){
   if(e.closest('.player'))return;var t=txt(e);if(!/About\s+\d+:\d{2}/.test(t)||!/Narration:\s*\d+:\d{2}/.test(t))return;
   var walker=document.createTreeWalker(e,NodeFilter.SHOW_TEXT),nodes=[];
   while(walker.nextNode())nodes.push(walker.currentNode);
   nodes.forEach(function(n){n.nodeValue=n.nodeValue.replace(/\s*Narration:\s*\d+:\d{2}\b/g,'');});
   e.querySelectorAll('span,small,b,strong').forEach(function(c){if(/^Narration:\s*\d+:\d{2}$/.test(txt(c)))c.classList.add('pf-cb-dup');});});}
 function top(){document.querySelectorAll('.pf-topbar-card').forEach(function(e){e.style.setProperty('display','none','important');});
  var bar=document.querySelector('.pfu-topbar'),player=document.querySelector('.player');
  if(bar&&player){var gap=player.getBoundingClientRect().top-bar.getBoundingClientRect().bottom;
   if(gap>1){var host=player.closest('.pf-player-card,.studio,.lesson-main,main')||player;
    host.style.setProperty('margin-top','0','important');host.style.setProperty('padding-top','0','important');}}}
 function run(){metadata();top();}
 var t;function q(){clearTimeout(t);t=setTimeout(run,80);}
 run();document.addEventListener('DOMContentLoaded',q);[400,1200,3000].forEach(function(x){setTimeout(run,x);});
 if(window.MutationObserver)new MutationObserver(q).observe(document.documentElement,{childList:true,subtree:true});
})();

/* FINAL20261217CB2 FOUC contrast sticky seek metadata */
(function(){if(window.__pfCB2)return;window.__pfCB2=1;
 function run(){document.querySelectorAll('.pfu-brand').forEach(function(b){b.style.setProperty('font-size','0','important');b.style.removeProperty('bottom');});
  document.querySelectorAll('.pfu-overview p,.pfu-tabpanel p').forEach(function(e){var t=e.textContent||'';
   if(/About\s+\d+:\d{2}/.test(t)&&/Narration:\s*\d+:\d{2}/.test(t)){
    var w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT),ns=[];while(w.nextNode())ns.push(w.currentNode);
    ns.forEach(function(n){n.nodeValue=n.nodeValue.replace(/\s*Narration:\s*\d+:\d{2}\b/g,'');});}});}
 run();document.addEventListener('DOMContentLoaded',run);[300,1000,2500].forEach(function(x){setTimeout(run,x);});
 if(window.MutationObserver)new MutationObserver(function(){setTimeout(run,50);}).observe(document.documentElement,{childList:true,subtree:true});
})();

/* FINAL20261217CB3 speed menu fullscreen seek controls topbar */
(function(){if(window.__pfCB3)return;window.__pfCB3=1;
 var RATES=[0.5,0.75,1,1.25,1.5,2];
 function media(p){return p.querySelector('audio,video');}
 function setRate(p,r){r=Math.min(2,Math.max(.5,Math.round(r*100)/100));var m=media(p);if(m)m.playbackRate=r;
  p.__pfCBRate=r;var b=p.querySelector('.pf-cb-speed');if(b)b.textContent=r+'x';
  p.querySelectorAll('.pf-cb-speed-menu button[data-rate]').forEach(function(x){x.setAttribute('aria-pressed',String(parseFloat(x.dataset.rate)===r));});}
 function speed(p){var bar=p.querySelector('.playerbar');if(!bar||bar.querySelector('.pf-cb-speed'))return;
  var b=document.createElement('button');b.type='button';b.className='pf-cb-speed';b.textContent='1x';
  b.setAttribute('aria-label','Playback speed');b.setAttribute('aria-haspopup','menu');
  var menu=document.createElement('div');menu.className='pf-cb-speed-menu';menu.setAttribute('role','menu');
  menu.innerHTML='<button type="button" data-step="-0.25" aria-label="Reduce speed">−</button>'+
   RATES.map(function(r){return '<button type="button" data-rate="'+r+'" aria-pressed="'+(r===1)+'">'+r+'x</button>';}).join('')+
   '<button type="button" data-step="0.25" aria-label="Increase speed">+</button>';
  var fs=bar.querySelector('[aria-label="Fullscreen"],[data-a="full"]');
  if(fs&&fs.parentElement)fs.parentElement.insertBefore(b,fs);else bar.appendChild(b);p.appendChild(menu);
  b.addEventListener('click',function(e){e.stopPropagation();menu.classList.toggle('on');});
  menu.addEventListener('click',function(e){var x=e.target.closest('button');if(!x)return;e.stopPropagation();
   if(x.dataset.rate)setRate(p,parseFloat(x.dataset.rate));
   else setRate(p,(p.__pfCBRate||1)+parseFloat(x.dataset.step));});
  document.addEventListener('click',function(e){if(!menu.contains(e.target)&&e.target!==b)menu.classList.remove('on');});}
 function fix(){document.querySelectorAll('.pfu-brand').forEach(function(b){b.style.setProperty('font-size','0','important');b.style.removeProperty('bottom');});
  document.querySelectorAll('.pfu-overview p,.pfu-tabpanel p').forEach(function(e){var t=e.textContent||'';
   if(/About\s+\d+:\d{2}/.test(t)&&/Narration:\s*\d+:\d{2}/.test(t)){
    var w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT),ns=[];while(w.nextNode())ns.push(w.currentNode);
    ns.forEach(function(n){n.nodeValue=n.nodeValue.replace(/\s*Narration:\s*\d+:\d{2}\b/g,'');});}});
  document.querySelectorAll('.player').forEach(speed);}
 fix();document.addEventListener('DOMContentLoaded',fix);
 [200,600,1200,2500,4000].forEach(function(x){setTimeout(fix,x);});
 if(window.MutationObserver)new MutationObserver(function(){setTimeout(fix,60);}).observe(document.documentElement,{childList:true,subtree:true});
})();

/* FINAL20261217CB4 seek edge metadata race */
(function(){if(window.__pfCB4)return;window.__pfCB4=1;
 function fix(){document.querySelectorAll('.pfu-brand').forEach(function(b){b.style.setProperty('font-size','0','important');});
  document.querySelectorAll('p').forEach(function(e){var t=e.textContent||'';
   if(/About\s+\d+:\d{2}/.test(t)&&/Narration:\s*\d+:\d{2}/.test(t)&&/Reading time/.test(t)){
    var w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT),ns=[];while(w.nextNode())ns.push(w.currentNode);
    ns.forEach(function(n){n.nodeValue=n.nodeValue.replace(/\s*Narration:\s*\d+:\d{2}\b/g,'');});}});}
 var n=0,iv=setInterval(function(){fix();if(++n>20)clearInterval(iv);},500);fix();
})();

/* FINAL20261217CB5 simulator drawer free fullscreen nav transcript */
(function(){if(window.__pfCB5)return;window.__pfCB5=1;
 function fix(){document.querySelectorAll('p span').forEach(function(s){
   if(/^Narration:\s*\d+:\d{2}$/.test((s.textContent||'').trim()))s.remove();});
  document.querySelectorAll('.pfu-brand').forEach(function(b){b.style.setProperty('font-size','0','important');});}
 var n=0,iv=setInterval(function(){fix();if(++n>20)clearInterval(iv);},500);fix();
})();

/* FINAL20261217CB6 metadata centre controls */
(function(){if(window.__pfCB6)return;window.__pfCB6=1;
 function fix(){document.querySelectorAll('.pfu-brand').forEach(function(b){b.style.setProperty('font-size','0','important');});
  document.querySelectorAll('p').forEach(function(e){var t=e.textContent||'';
   if(!/About\s+\d+:\d{2}/.test(t)||!/Reading time/.test(t))return;
   e.querySelectorAll('span').forEach(function(s){var x=(s.textContent||'').trim();
    if(/^About\s+(\d+:\d{2})$/.test(x))s.textContent=x.replace(/^About\s+/,'');
    else if(/^(Narration:|Reading time:)/.test(x))s.remove();});});}
 var n=0,iv=setInterval(function(){fix();if(++n>40)clearInterval(iv);},250);fix();
})();
