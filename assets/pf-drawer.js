/* ===== Payments Training Hub side panel and tab bar (app parity, 12 Nov 2026, worker 1) =====
   Mirrors the iOS app drawer: slide in panel, dim background, tap dim or
   swipe left to close, swipe right from the left edge to open. Also marks
   the active drawer row and tab from the current path, runs the Appearance
   popover (dark mode, larger text plus the sound toggle). No dependencies. Every lookup is
   guarded: on a page missing an element, the matching feature quietly
   does nothing instead of throwing. */
(function(){
'use strict';

function $(s, r){
  try{ return (r || document).querySelector(s); }catch(e){ return null; }
}
function $all(s, r){
  try{ return Array.prototype.slice.call((r || document).querySelectorAll(s)); }catch(e){ return []; }
}
function isDesktop(){
  try{ return !!(window.matchMedia && window.matchMedia('(min-width:1024px)').matches); }catch(e){ return false; }
}
function isPlayerPage(){
  try{ return !!(document.body && document.body.classList.contains('pth-native-player')); }catch(e){ return false; }
}
function reduceMotion(){
  try{ return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }catch(e){ return false; }
}
function lsGet(k){
  try{ return window.localStorage.getItem(k); }catch(e){ return null; }
}
function lsSet(k, v){
  try{ window.localStorage.setItem(k, v); }catch(e){ /* storage unavailable */ }
}

var drawer = null;
var scrim = null;
var lastOpener = null;

/* ---------- open, close, toggle ---------- */
function syncInert(){
  if(!drawer) return;
  try{
    if(!('inert' in drawer)) return;
    drawer.inert = !drawer.classList.contains('is-open');
  }catch(e){ /* ignore */ }
}
function setExpanded(open){
  $all('[data-pf-drawer-open]').forEach(function(b){
    try{ b.setAttribute('aria-expanded', open ? 'true' : 'false'); }catch(e){ /* ignore */ }
  });
}
function openDrawer(opener){
  if(!drawer) return;
  if(opener) lastOpener = opener;
  drawer.classList.add('is-open');
  drawer.removeAttribute('aria-hidden'); drawer.removeAttribute('inert');
  drawer.setAttribute('data-pth-drawer-state','open');
  drawer.style.transform='none'; drawer.style.visibility='visible';
  if(scrim){ scrim.classList.add('is-open'); scrim.style.display='block'; }
  if(isPlayerPage() || !isDesktop()){
    try{ document.body.classList.add('pf-nav-open'); }catch(e){ /* ignore */ }
  }
  setExpanded(true);
  syncInert();
  try{ drawer.focus({preventScroll:true}); }catch(e){
    try{ drawer.focus(); }catch(e2){ /* ignore */ }
  }
}
function closeDrawer(returnFocus){
  if(!drawer) return;
  drawer.classList.remove('is-open');
  drawer.setAttribute('aria-hidden','true');
  drawer.setAttribute('data-pth-drawer-state','closed');
  drawer.style.transform='translateX(-102%)'; drawer.style.visibility='hidden';
  if(scrim){ scrim.classList.remove('is-open'); scrim.style.display='none'; }
  try{ document.body.classList.remove('pf-nav-open'); }catch(e){ /* ignore */ }
  setExpanded(false);
  syncInert();
  if(returnFocus && lastOpener){
    try{ lastOpener.focus({preventScroll:true}); }catch(e){
      try{ lastOpener.focus(); }catch(e2){ /* ignore */ }
    }
  }
}
function toggleDrawer(opener){
  if(!drawer) return;
  if(drawer.classList.contains('is-open')) closeDrawer(true);
  else openDrawer(opener || null);
}

/* ---------- active row and tab from the current path ---------- */
function activeKeys(){
  var path = '';
  try{ path = window.location.pathname || ''; }catch(e){ path = ''; }
  var file = path.split('/').pop() || 'index';
  if(file.slice(-5) === '.html') file = file.slice(0,-5);
  if(file === '' || file === 'index') return {drawer:'home', tab:'home'};
  if(file === 'search') return {drawer:'search', tab:'search'};
  if(file === 'courses' || file === 'curriculum-index' || file === 'course-map'
     || path.indexOf('/lessons/') !== -1 || path.indexOf('/chapters/') !== -1
     || path.indexOf('/courses/') !== -1) return {drawer:'learn', tab:'learn'};
  if(file === 'situations' || path.indexOf('/situations/') !== -1) return {drawer:'paymentCases', tab:'cases'};
  if(file === 'tests' || path.indexOf('/tests/') !== -1) return {drawer:'testSeries', tab:''};
  if(file === 'practice' || file === 'mission-control' || file === 'reconciliation-war-room'
     || file === 'labs-simulators'  || file === 'diagnostic'
     || path.indexOf('/practice/') !== -1 ) return {drawer:'practice', tab:''};
  if(file === 'weekly-case') return {drawer:'weeklyFreeCase', tab:''};
  if(file === 'dashboard' || file === 'portfolio') return {drawer:'myProgress', tab:'progress'};
  if(file === 'simulators' || file === 'labs'
     || path.indexOf('/simulators/') !== -1 || path.indexOf('/labs/') !== -1) return {drawer:'simulator', tab:''};
  if(file === 'explorer' || file === 'iso-lab' || file === 'mapping-workbench') return {drawer:'isoExplorer', tab:''};
  if(file === 'investigation-lab' || path.indexOf('/investigation-lab') !== -1) return {drawer:'exceptionLab', tab:''};
  if(file === 'ba-studio') return {drawer:'baStudio', tab:''};
  if(file === 'signin') return {drawer:'profile', tab:''};
  if(file === 'pricing') return {drawer:'pricing', tab:''};
  if(file === 'free-lessons') return {drawer:'freeLessons', tab:''};
  if(file === 'reference' || path.indexOf('/reference/') !== -1) return {drawer:'reference', tab:''};
  if(file === 'payment' || file === 'my-purchases') return {drawer:'myPurchases', tab:''};
  if(file === 'career-vault' || file === 'career-vault') return {drawer:'careerVault', tab:''};
  if(file === 'support' || file === 'contact') return {drawer:'helpAndSupport', tab:''};
  if(file === 'about') return {drawer:'about', tab:''};
  return {drawer:'', tab:''};
}
function markActive(){
  var keys = activeKeys();
  {
    $all('[data-drawer]').forEach(function(el){
      try{
        var on = el.getAttribute('data-drawer') === keys.drawer;
        el.classList.toggle('pf-drawer-active', on);
        if(el.tagName === 'A'){
          if(on) el.setAttribute('aria-current', 'page');
          else el.removeAttribute('aria-current');
        }
      }catch(e){ /* ignore */ }
    });
  }
  {
    $all('.pf-tabbar-item[data-tab]').forEach(function(el){
      try{ el.classList.toggle('is-active', !!keys.tab && el.getAttribute('data-tab') === keys.tab); }catch(e){ /* ignore */ }
    });
  }
  try{
    var here = (window.location.pathname || '/').replace(/\.html$/,'').replace(/\/$/,'') || '/';
    $all('.pth-clean-nav a[href]').forEach(function(el){
      var href = (el.getAttribute('href') || '').replace(/\.html$/,'').replace(/\/$/,'') || '/';
      if(href === here) el.setAttribute('aria-current','page');
      else if(el.getAttribute('aria-current') === 'page') el.removeAttribute('aria-current');
    });
  }catch(e){ /* ignore */ }
}

/* ---------- My Purchases row: point at the purchases page from any depth ----------
   The drawer markup is baked into every page at build time, so older
   deployed pages still link this row at pricing.html. Repoint it at run
   time so the row lands on my-purchases.html from every depth until the
   next full rebuild reaches all pages. Idempotent: pages whose markup
   already carries the right relative link get the same value back. */
/* Pricing row lock (23 Dec 2026): Pricing is always immediately after
   Home and before Courses in the side panel, signed in or out, desktop
   or mobile. Runtime enforcement also repairs stale cached page markup
   that predates the baked-in Pricing row. */
function ensurePricingRow(){
  if(!drawer) return;
  var home = drawer.querySelector('a[data-drawer="home"]');
  if(!home || !home.parentNode) return;
  var row = drawer.querySelector('a[data-drawer="pricing"]');
  var path = '';
  try{ path = window.location.pathname || ''; }catch(e){ path = ''; }
  var parts = path.split('/').filter(function(p){ return p !== ''; });
  if(parts.length && parts[parts.length - 1].indexOf('.') !== -1) parts.pop();
  var href = '';
  for(var i = 0; i < parts.length; i++) href += '../';
  href += 'pricing';
  if(!row){
    row = document.createElement('a');
    row.className = 'pf-drawer-row';
    row.setAttribute('data-drawer','pricing');
    row.innerHTML = '<span class="pf-drawer-icon"><svg class="pf-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20.59 13.41 11 3H4v7l9.59 9.59a2 2 0 0 0 2.82 0l4.18-4.18a2 2 0 0 0 0-2.82z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg></span><span class="pf-drawer-row-text"><span class="pf-drawer-title">Pricing</span><span class="pf-drawer-sub">Course prices and access</span></span><span class="pf-drawer-chev"><svg class="pf-ic-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m9 5 7 7-7 7"/></svg></span>';
  }
  row.setAttribute('href', href);
  row.removeAttribute('hidden');
  row.style.setProperty('display','flex','important');
  row.style.visibility = 'visible';
  row.style.opacity = '1';
  if(home.nextSibling !== row) home.parentNode.insertBefore(row, home.nextSibling);
}

function repointPurchasesRow(){
  var row = null;
  try{ row = document.querySelector('a[data-drawer="myPurchases"]'); }catch(e){ row = null; }
  if(!row) return;
  var path = '';
  try{ path = window.location.pathname || ''; }catch(e){ path = ''; }
  var parts = path.split('/').filter(function(p){ return p !== ''; });
  if(parts.length && parts[parts.length - 1].indexOf('.') !== -1) parts.pop();
  var href = '';
  for(var i = 0; i < parts.length; i++) href += '../';
  href += 'my-purchases';
  try{ row.setAttribute('href', href); }catch(e){ /* ignore */ }
}

/* ---------- Appearance popover: dark mode, larger text, sound toggle ---------- */
var DARK_MODE_KEY = 'pf.appearance.darkMode';
var LARGER_TEXT_KEY = 'pf.appearance.largerText';
function applyDarkMode(on){
  try{
    if(document.body&&document.body.classList.contains('pth-checkout-page')){on=false;}
    if(document.documentElement){document.documentElement.classList.toggle('pf-dark', !!on);document.documentElement.style.colorScheme=on?'dark':'light';}
  }catch(e){ /* ignore */ }
}
function darkModeDefault(){
  try{
    if(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) return true;
  }catch(e){ /* ignore */ }
  return false;
}
function applyLargerText(on){
  try{
    if(document.documentElement) document.documentElement.classList.toggle('pf-large-text', !!on);
  }catch(e){ /* ignore */ }
}
function initAppearance(){
  /* Dark mode (15 Nov 2026, fix 8): same storage key and default rule
     as the early script in the page head, so the checkbox always
     agrees with the class already on the page. */
  var darkBox = $('#pfDarkMode');
  var storedDark = lsGet(DARK_MODE_KEY);
  var darkOn = storedDark === null ? darkModeDefault() : storedDark === 'true';
  applyDarkMode(darkOn);
  if(darkBox){
    try{ darkBox.checked = darkOn; darkBox.disabled=false; }catch(e){ /* ignore */ }
    darkBox.addEventListener('change', function(){
      var v = false;
      try{ v = !!darkBox.checked; }catch(e){ v = false; }
      applyDarkMode(v);
      lsSet(DARK_MODE_KEY, v ? 'true' : 'false');
    });
  }
  var box = $('#pfLargerText');
  var on = lsGet(LARGER_TEXT_KEY) === 'true';
  applyLargerText(on);
  if(box){
    try{ box.checked = on; }catch(e){ /* ignore */ }
    box.addEventListener('change', function(){
      var v = false;
      try{ v = !!box.checked; }catch(e){ v = false; }
      applyLargerText(v);
      lsSet(LARGER_TEXT_KEY, v ? 'true' : 'false');
    });
  }
  $all('[data-pf-appearance-toggle]').forEach(function(btn){
    btn.addEventListener('click', function(){
      var pop = $('#pfAppearance');
      if(!pop) return;
      var willOpen = !pop.classList.contains('is-open');
      pop.classList.toggle('is-open', willOpen);
      try{ btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false'); }catch(e){ /* ignore */ }
    });
  });
}

/* ---------- swipe: left on the panel closes, right from the left edge opens ---------- */
function initSwipe(){
  if(!drawer) return;
  var startX = null, startY = null;
  drawer.addEventListener('touchstart', function(ev){
    try{
      var t = ev.changedTouches && ev.changedTouches[0];
      if(!t) return;
      startX = t.clientX; startY = t.clientY;
    }catch(e){ startX = null; }
  }, {passive:true});
  drawer.addEventListener('touchend', function(ev){
    if(startX === null) return;
    try{
      var t = ev.changedTouches && ev.changedTouches[0];
      if(!t) return;
      var dx = t.clientX - startX;
      var dy = t.clientY - startY;
      if(dx < -60 && Math.abs(dx) > Math.abs(dy)) closeDrawer(true);
    }catch(e){ /* ignore */ }
    startX = null; startY = null;
  }, {passive:true});
  var edgeX = null, edgeY = null;
  document.addEventListener('touchstart', function(ev){
    try{
      var t = ev.changedTouches && ev.changedTouches[0];
      if(!t) return;
      if(t.clientX < 24 && drawer && !drawer.classList.contains('is-open')){
        edgeX = t.clientX; edgeY = t.clientY;
      } else { edgeX = null; }
    }catch(e){ edgeX = null; }
  }, {passive:true});
  document.addEventListener('touchend', function(ev){
    if(edgeX === null) return;
    try{
      var t = ev.changedTouches && ev.changedTouches[0];
      if(!t) return;
      var dx = t.clientX - edgeX;
      var dy = t.clientY - edgeY;
      if(dx > 60 && Math.abs(dx) > Math.abs(dy) * 2 && !isDesktop()) openDrawer(null);
    }catch(e){ /* ignore */ }
    edgeX = null; edgeY = null;
  }, {passive:true});
}


/* ---------- Learner corner: resume, path, progress (16 Dec 2026) ----------
   Compact icon links pinned in the corner of the side panel, replacing
   the homepage Resume learning / Continue your path / Your Progress
   sections. Shown to signed-in learners and anyone with stored
   progress. Standard inline SVG icons, currentColor, with labels. */
function initLearnerCorner(){
  if(!drawer || $('.pf-learner-corner', drawer)) return;
  var done=0;
  try{
    var stored=JSON.parse(lsGet('payments-academy-progress-v1')||'null');
    if(stored&&stored.lessons) Object.keys(stored.lessons).forEach(function(id){ if(stored.lessons[id]) done++; });
  }catch(e){}
  var signedIn=false;
  try{
    if(document.documentElement.classList.contains('pth-signed-in')) signedIn=true;
    for(var i=0;i<window.localStorage.length;i++){
      var k=window.localStorage.key(i);
      if(/^sb-.*-auth-token$/.test(k)&&/access_token/.test(window.localStorage.getItem(k)||'')){ signedIn=true; break; }
    }
  }catch(e){}
  if(!signedIn && !done) return;
  var path=''; try{ path=window.location.pathname||''; }catch(e){}
  var parts=path.split('/').filter(function(x){ return x!==''; });
  if(parts.length && parts[parts.length-1].indexOf('.')!==-1) parts.pop();
  var prefix=''; for(var j=0;j<parts.length;j++) prefix+='../';
  var ic=function(body){ return '<svg class="pf-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+body+'</svg>'; };
  var items=[
    {href:prefix+'dashboard', label:'Resume', title:'Resume learning',
     icon:ic('<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l6-3.5z" fill="currentColor" stroke="none"/>')},
    {href:prefix+'courses#guided-paths', label:'Path', title:'Continue your path',
     icon:ic('<circle cx="6" cy="19" r="2.4"/><circle cx="18" cy="5" r="2.4"/><path d="M8.2 17.6C13 15 11 9.6 15.8 6.6" stroke-dasharray="3 3"/>')},
    {href:prefix+'dashboard', label:'Progress', title:'Your progress'+(done?': '+done+' lessons complete':''),
     icon:ic('<path d="M4 20V4"/><path d="M4 20h16"/><path d="M8 16v-4M12 16V9M16 16v-6"/><path d="m7 10 4-3 3 2 4-4"/>')}
  ];
  var style=document.createElement('style');
  /* LEARNER CORNER CONTRAST LOCK (16 Dec 2026): labels dark navy on
     the light box, !important + #pfDrawer specificity so the global
     drawer near-white text rule can never make them invisible. */
  style.textContent='#pfDrawer .pf-learner-corner{display:flex;gap:8px;margin:0 16px 12px;padding:10px;background:#F5F7FA!important;border:1px solid #E8EDF5;border-radius:16px;flex:0 0 auto;color:#0B1B35!important}'
    +'#pfDrawer .pf-learner-corner a{flex:1 1 0;display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 2px;border-radius:12px;color:#0B1B35!important;text-decoration:none;font-size:12px;font-weight:700;line-height:1.2;opacity:1!important;visibility:visible!important}'
    +'#pfDrawer .pf-learner-corner a span{color:#0B1B35!important;opacity:1!important;visibility:visible!important}'
    +'#pfDrawer .pf-learner-corner a svg{color:#173F8C!important;opacity:1!important}'
    +'#pfDrawer .pf-learner-corner a:hover,#pfDrawer .pf-learner-corner a:focus-visible{background:rgba(23,63,140,.10)!important;outline:2px solid #173F8C;outline-offset:1px}'
    +'#pfDrawer .pf-learner-corner .pf-learner-count{font-size:11px;font-weight:600;color:#334155!important}'
    +'html.pf-dark #pfDrawer .pf-learner-corner{background:#12233F!important;border-color:#24365A;color:#EEF3FB!important}'
    +'html.pf-dark #pfDrawer .pf-learner-corner a,html.pf-dark #pfDrawer .pf-learner-corner a span{color:#EEF3FB!important}'
    +'html.pf-dark #pfDrawer .pf-learner-corner a svg{color:#F5C542!important}'
    +'html.pf-dark #pfDrawer .pf-learner-corner .pf-learner-count{color:#C7D2E4!important}';
  document.head.appendChild(style);
  var box=document.createElement('nav');
  box.className='pf-learner-corner';
  box.setAttribute('aria-label','Resume, learning path and progress');
  items.forEach(function(it,idx){
    var a=document.createElement('a');
    a.href=it.href; a.title=it.title; a.setAttribute('aria-label',it.title);
    a.innerHTML=it.icon+'<span>'+it.label+'</span>'+(idx===2&&done?'<span class="pf-learner-count">'+done+' done</span>':'');
    box.appendChild(a);
  });
  var anchor=$('.pf-drawer-keep',drawer)||$('.pf-drawer-foot',drawer);
  if(anchor) drawer.insertBefore(box,anchor); else drawer.appendChild(box);
}

/* ---------- wire up ---------- */
function init(){
  drawer = $('#pfDrawer');
  scrim = $('#pfDrawerScrim');
  var names={helpAndSupport:'Help & Support',learn:'Courses',freeLessons:'Free Lessons',practice:'Practice',reference:'Resources',communityChallenge:'Community',profile:'Profile & Settings'};
  Object.keys(names).forEach(function(k){var el=document.querySelector('[data-drawer="'+k+'"]');if(el){var t=el.querySelector('.pf-drawer-title')||el;if(t===el){}else t.textContent=names[k];}});
  /* Interview Prep row replaced by Career Vault with a NEW sign
     (13 Dec 2026), including on any stale cached page markup. */
  var cvRow=document.querySelector('[data-drawer="interviewPrep"],[data-drawer="careerVault"]');
  if(cvRow){
    cvRow.setAttribute('data-drawer','careerVault');
    cvRow.href=cvRow.href.replace(/interview-prep(\.html)?$/,'career-vault');
    var cvTitle=cvRow.querySelector('.pf-drawer-title');
    if(cvTitle) cvTitle.innerHTML='Career Vault';
    var cvSub=cvRow.querySelector('.pf-drawer-sub');
    if(cvSub) cvSub.textContent='Interview guides and questions';
  }
  ensurePricingRow();
  markActive();
  repointPurchasesRow();
  initLearnerCorner();
  initAppearance();
  if(!drawer) return;
  $all('[data-pf-drawer-open]').forEach(function(btn){
    btn.addEventListener('click', function(){ toggleDrawer(btn); });
  });
  if(scrim) scrim.addEventListener('click', function(){ closeDrawer(true); });
  $all('.pf-drawer-row').forEach(function(row){
    if(row.tagName === 'A'){
      row.addEventListener('click', function(){ if(!isDesktop()||isPlayerPage()) closeDrawer(false); });
    }
  });
  document.addEventListener('keydown', function(ev){
    if(!ev || ev.key !== 'Escape') return;
    if(drawer.classList.contains('is-open') && (isPlayerPage() || !isDesktop())) closeDrawer(true);
  });
  window.addEventListener('resize', function(){ syncInert(); });
  initSwipe();
  if(isDesktop() && !isPlayerPage() && window.location.pathname.indexOf('/lessons/')===-1){ openDrawer(null); } else { closeDrawer(false); }
  syncInert();
}

if(document.readyState === 'loading'){
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

window.PFDrawer = {
  open: openDrawer,
  close: closeDrawer,
  toggle: toggleDrawer
};

})();
