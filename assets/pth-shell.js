/* One fixed sidebar + main-area-only navigation (30 Dec 2026). */
(function(){'use strict';
var drawer=document.getElementById('pfDrawer');if(!drawer)return;
document.body.classList.add('pth-shell');
var brand=drawer.querySelector('.pf-drawer-brand');if(brand)brand.remove();
/* ONE fixed header (ordered, never removed): adopt any in-main header
   out of <main> so main swaps can never duplicate or reload it; delete
   every other header copy. Auth state is owned by auth.js. */
var mainEl=document.querySelector('main');
var headers=Array.prototype.slice.call(document.querySelectorAll('.pth-main-header'));
var hd=headers[0]||null;
headers.slice(1).forEach(function(n){n.remove();});
if(!hd){
 hd=document.createElement('header');hd.className='pf-topnav pth-main-header pth-shell-header';
 hd.innerHTML='<div class="pf-topnav-row1"><a class="pf-topnav-word" href="/"><span class="pf-home-logo-mark"><img src="/assets/pth-logo-clean.png" alt="" width="76" height="50"></span><span class="pth-brand-text">PAYMENTS TRAINING HUB<small>Understand Payments. Master Banking. Build Your Career.</small></span></a><nav class="pf-topnav-right"><a href="/">Home</a><a href="/courses">Courses</a><a href="/reference">Resources</a><a href="/pricing">Pricing</a><a href="/about">About</a><a href="/signin" class="pth-signin-link">Sign In</a><a href="/free-lessons" class="pth-getstarted">Get Started</a><a class="pth-hdr-btn" href="/dashboard" hidden>Dashboard</a><span class="pth-hdr-premium" hidden>PREMIUM</span><a class="pth-hdr-continue" href="/dashboard" hidden>Continue</a></nav></div>';
}
hd.classList.add('pth-shell-header');
if(mainEl&&hd.parentNode!==mainEl.parentNode||mainEl&&mainEl.contains(hd)){mainEl.parentNode.insertBefore(hd,mainEl);}
hd.querySelectorAll('img').forEach(function(i){i.src='/assets/pth-logo-clean.png';});
if(!document.querySelector('.pth-mobile-bar')){
 var bar=document.createElement('div');bar.className='pth-mobile-bar';
 bar.innerHTML='<button type="button" class="pth-mobile-menu" aria-label="Open menu">&#9776;</button><img class="pth-mobile-logo" src="/assets/pth-logo-clean.png?v=20261230shell18" alt="" width="54" height="36"><span>Payments Training Hub</span>';
 document.body.insertBefore(bar,document.body.firstChild);
 bar.querySelector('.pth-mobile-menu').addEventListener('click',function(){drawer.classList.toggle('is-open');});var scrim=document.querySelector('.pf-drawer-scrim');if(scrim)scrim.addEventListener('click',function(){drawer.classList.remove('is-open');});
}
try{var savedScroll=sessionStorage.getItem('pthDrawerScroll');if(savedScroll)drawer.scrollTop=+savedScroll;}catch(e){}
drawer.addEventListener('scroll',function(){try{sessionStorage.setItem('pthDrawerScroll',String(drawer.scrollTop));}catch(e){}},{passive:true});
function mark(){
 var here=location.pathname.replace(/\.html$/,'').replace(/\/$/,'')||'/';
 var chosen=null;
 Array.prototype.forEach.call(drawer.querySelectorAll('a[href]'),function(a){
  a.classList.remove('pf-drawer-active');a.removeAttribute('aria-current');
  if(chosen)return;
  var p;try{p=new URL(a.href,location.href).pathname.replace(/\.html$/,'').replace(/\/$/,'')||'/';}catch(e){return;}
  if(p===here)chosen=a;
 });
 Array.prototype.forEach.call(drawer.querySelectorAll('.pf-drawer-active'),function(a){a.classList.remove('pf-drawer-active');a.removeAttribute('aria-current');});
 if(chosen){chosen.classList.add('pf-drawer-active');chosen.setAttribute('aria-current','page');}
}
if(!drawer.querySelector('a[href="/free-lessons"],a[href="free-lessons"],a[href="/free-lessons.html"]')){
 var list=drawer.querySelector('.pf-drawer-list');
 if(list){var fr=document.createElement('a');fr.className='pf-drawer-row';fr.href='/free-lessons';fr.innerHTML='<span class="pf-drawer-row-text"><span class="pf-drawer-title">Free Lessons</span><span class="pf-drawer-sub">Start free, no card required</span></span>';list.appendChild(fr);}
}
mark();
document.addEventListener('click',function(e){var b=e.target.closest?e.target.closest('[data-pf-drawer-open]'):null;if(b){e.preventDefault();drawer.classList.toggle('is-open');}});
var loaded={};Array.prototype.forEach.call(document.scripts,function(s){if(s.src)loaded[new URL(s.src,location.href).pathname]=1;});
function eligible(a,e){
 if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return false;
 if(!a||a.target==='_blank'||a.hasAttribute('download'))return false;
 var u;try{u=new URL(a.href,location.href);}catch(x){return false;}
 if(u.origin!==location.origin)return false;
 if(u.pathname===location.pathname&&u.hash)return false;
 if(/\.(pdf|zip|mp3|mp4|png|jpg|jpeg|webp|svg|ico|json|xml|txt)$/i.test(u.pathname))return false;
 if(/^\/(lessons|payment|checkout|signin|signup)(\/|$)/.test(u.pathname))return false; /* lesson = immersive player; payment/auth full load */
 return true;
}
function syncHead(doc){
 document.title=doc.title;
 ['description'].forEach(function(n){var a=document.querySelector('meta[name="'+n+'"]'),b=doc.querySelector('meta[name="'+n+'"]');if(a&&b)a.content=b.content;});
 var c=document.querySelector('link[rel="canonical"]'),d=doc.querySelector('link[rel="canonical"]');if(c&&d)c.href=d.href;
 Array.prototype.forEach.call(document.head.querySelectorAll('style[data-pth-page-style]'),function(s){s.remove();});
 Array.prototype.forEach.call(doc.head.querySelectorAll('style'),function(s){var n=document.createElement('style');n.setAttribute('data-pth-page-style','1');n.textContent=s.textContent;document.head.appendChild(n);});
 var want={};Array.prototype.forEach.call(doc.head.querySelectorAll('link[rel="stylesheet"]'),function(l){want[new URL(l.href,location.href).pathname]=l.href;});
 Array.prototype.forEach.call(document.head.querySelectorAll('link[rel="stylesheet"][data-pth-page-css]'),function(l){if(!want[new URL(l.href,location.href).pathname])l.remove();});
 Object.keys(want).forEach(function(p){if(!document.head.querySelector('link[rel="stylesheet"][href*="'+p+'"]')){var l=document.createElement('link');l.rel='stylesheet';l.href=want[p];l.setAttribute('data-pth-page-css','1');document.head.appendChild(l);}});
}
function runScripts(doc){
 var scripts=Array.prototype.slice.call(doc.body.querySelectorAll('script'));
 var chain=Promise.resolve();
 scripts.forEach(function(s){
  if(s.type&&s.type!=='text/javascript'&&s.type!=='module')return;
  chain=chain.then(function(){return new Promise(function(resolve){
   if(s.src){var p=new URL(s.src,location.href).pathname;if(loaded[p])return resolve();loaded[p]=1;var n=document.createElement('script');n.src=s.src;var done=false;var fin=function(){if(!done){done=true;resolve();}};n.onload=n.onerror=fin;setTimeout(fin,1500);document.body.appendChild(n);}
   else{var dcl=[],orig=document.addEventListener;document.addEventListener=function(t,f,o){if(t==='DOMContentLoaded'){dcl.push(f);return;}return orig.call(document,t,f,o);};try{(0,eval)(s.textContent);}catch(e){}document.addEventListener=orig;dcl.forEach(function(f){try{f();}catch(e){}});resolve();}
  });});
 });
 return chain;
}
var busy=false,cache={};
function prefetch(url){if(cache[url])return cache[url];cache[url]=fetch(url,{credentials:'same-origin',headers:{'Accept':'text/html'}}).then(function(r){if(!r.ok)throw new Error(r.status);return r.text();}).catch(function(e){delete cache[url];throw e;});return cache[url];}
document.addEventListener('pointerover',function(e){var a=e.target.closest?e.target.closest('a[href]'):null;if(a&&eligible(a,{button:0}))prefetch(a.href).catch(function(){});},{passive:true});
if('requestIdleCallback' in window)requestIdleCallback(function(){['/pricing','/courses','/course-map','/free-lessons'].forEach(function(u){prefetch(new URL(u,location.href).href).catch(function(){});});},{timeout:3000});
function navigate(url,push){
 if(busy)return Promise.reject(new Error('busy'));busy=true;
 var watchdog=setTimeout(function(){busy=false;document.body.classList.remove('pth-main-loading');},6000);
 document.body.classList.add('pth-main-loading');
 return prefetch(url).then(function(html){
  var doc=new DOMParser().parseFromString(html,'text/html');
  var next=doc.querySelector('main'),cur=document.querySelector('main');
  if(!next||!cur)throw new Error('no main');
  next.querySelectorAll('.pth-main-header,.pf-topnav').forEach(function(n){n.remove();}); /* fixed header lives outside main */
  syncHead(doc);
  var cls=(doc.body.className||'').replace(/\bpf-nav-open\b/g,'');
  document.body.className=(cls+' pth-shell').trim();
  var keepScroll=drawer.scrollTop;
  cur.replaceWith(document.importNode(next,true));
  if(push)history.pushState({pthShell:1},'',url);
  window.scrollTo(0,0);drawer.scrollTop=keepScroll;mark();
  return runScripts(doc).then(function(){drawer.scrollTop=keepScroll;mark();});
 }).then(function(){
  clearTimeout(watchdog);busy=false;document.body.classList.remove('pth-main-loading');
  try{document.dispatchEvent(new CustomEvent('pth:main-loaded',{detail:{url:location.href}}));}catch(e){}
  if(window.paAuthRefreshState)try{window.paAuthRefreshState();}catch(e){} if(window.paRefreshOwnedUI)try{window.paRefreshOwnedUI();}catch(e){}
 }).catch(function(e){clearTimeout(watchdog);busy=false;document.body.classList.remove('pth-main-loading');throw e;});
}
document.addEventListener('click',function(e){
 var a=e.target.closest?e.target.closest('a[href]'):null;
 if(!eligible(a,e))return;
 e.preventDefault();e.stopImmediatePropagation();drawer.classList.remove('is-open');
 navigate(a.href,true).catch(function(){location.href=a.href;});
},true);
window.addEventListener('popstate',function(){navigate(location.href,false).catch(function(){location.reload();});});
})();

/* Cult8 pricing arrows: three cards visible, arrows scroll one card. */
(function(){function init(){document.querySelectorAll('.pth-hp-cards').forEach(function(c){if(c.dataset.arrows)return;c.dataset.arrows='1';var w=document.createElement('div');w.className='pth-hp-cards-wrap';c.parentNode.insertBefore(w,c);w.appendChild(c);['prev','next'].forEach(function(d){var b=document.createElement('button');b.type='button';b.className='pth-price-arrow '+d;b.setAttribute('aria-label',d==='prev'?'Previous plans':'Next plans');b.textContent=d==='prev'?'\u2039':'\u203a';b.addEventListener('click',function(){var card=c.querySelector('.pth-hp-card');var step=card?card.offsetWidth+18:320;c.scrollBy({left:d==='prev'?-step:step,behavior:'smooth'});});w.appendChild(b);});});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
document.addEventListener('pth:main-loaded',init);})();

/* CULT15 persistent fixed background video, content scrolls through. */
(function(){function init(){if(!/^\/(index\.html)?$/.test(location.pathname)){var o=document.getElementById('pth-fixed-bg');if(o)o.remove();var sh=document.getElementById('pth-fixed-shade');if(sh)sh.remove();return;}if(document.getElementById('pth-fixed-bg'))return;
var v=document.createElement('video');v.id='pth-fixed-bg';v.muted=true;v.loop=true;v.autoplay=true;v.playsInline=true;v.preload='none';v.poster='/assets/hero/pth-bg-poster.jpg';v.setAttribute('aria-hidden','true');
var s=document.createElement('div');s.id='pth-fixed-shade';s.setAttribute('aria-hidden','true');
var host=document.querySelector('main')||document.body;host.insertBefore(s,host.firstChild);host.insertBefore(v,host.firstChild);
document.querySelectorAll('.pth-hero-bg,.pth-hero-shade').forEach(function(e){e.remove();});
function load(){if(v.src)return;v.src='/assets/hero/pth-bg.mp4';var p=v.play();if(p&&p.catch)p.catch(function(){});}
if('requestIdleCallback' in window)requestIdleCallback(load,{timeout:2500});else setTimeout(load,900);
document.addEventListener('visibilitychange',function(){if(document.hidden)v.pause();else{var p=v.play();if(p&&p.catch)p.catch(function(){});}});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
document.addEventListener('pth:main-loaded',init);})();

/* CULT16 Watch free lessons inside Learn payments stealth block. */
(function(){function init(){var box=document.querySelector('.pth-welcome-copy');if(!box||box.dataset.watch)return;
var a=[].slice.call(document.querySelectorAll('a')).filter(function(x){return /Watch free lessons/.test(x.textContent||'');})[0];
if(!a)return;box.dataset.watch='1';a.style.marginTop='18px';box.appendChild(a);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
document.addEventListener('pth:main-loaded',init);})();

/* CULT23 fix relative drawer links: Payment Cases and My Progress from any page */
(function(){var map={situations:'/situations','payment-cases':'/situations',dashboard:'/dashboard','my-progress':'/dashboard',pricing:'/pricing',courses:'/courses','free-lessons':'/free-lessons','career-vault':'/career-vault',contents:'/contents',pathways:'/pathways',domains:'/domains',guides:'/guides',labs:'/labs','interview-prep':'/interview-prep','free-kits':'/free-kits',about:'/about',faq:'/faq',contact:'/contact',signin:'/signin'};
function fix(){document.querySelectorAll('a[href]').forEach(function(a){var h=a.getAttribute('href');if(!h)return;var base=h.replace(/^\.?\//,'').replace(/\.html$/,'').split('#')[0].split('?')[0].split('/').pop();if(map[base]&&(h.indexOf('http')!==0))a.setAttribute('href',map[base]);});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',fix);else fix();setTimeout(fix,600);})();

/* CULT30 Need help: originally bottom right, draggable anywhere, tap opens LinkedIn Page */
(function(){function add(){if(document.getElementById('pth-need-help'))return;
var a=document.createElement('a');a.id='pth-need-help';
a.href='https://www.linkedin.com/company/payments-training-hub';a.target='_blank';a.rel='noopener';
a.textContent='Need help?';
a.setAttribute('style','position:fixed;right:16px;bottom:16px;z-index:950;background:linear-gradient(90deg,#e11d48,#ff3d81,#2563eb);color:#fff;font:700 14px Inter,system-ui,sans-serif;padding:11px 18px;border-radius:999px;text-decoration:none;box-shadow:0 10px 28px rgba(0,0,0,.45);touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none');
document.querySelectorAll('a,button').forEach(function(e){if(e.id!=='pth-need-help'&&/need help/i.test(e.textContent||''))e.remove();});
document.body.appendChild(a);
var sx,sy,ox,oy,dragged=false;
a.addEventListener('pointerdown',function(e){var r=a.getBoundingClientRect();sx=e.clientX;sy=e.clientY;ox=r.left;oy=r.top;dragged=false;a.setPointerCapture(e.pointerId);});
a.addEventListener('pointermove',function(e){if(sx===undefined)return;var dx=e.clientX-sx,dy=e.clientY-sy;
if(Math.abs(dx)>8||Math.abs(dy)>8)dragged=true;
if(dragged){var x=Math.max(0,Math.min(window.innerWidth-a.offsetWidth,ox+dx));
var y=Math.max(0,Math.min(window.innerHeight-a.offsetHeight,oy+dy));
a.style.left=x+'px';a.style.top=y+'px';a.style.right='auto';a.style.bottom='auto';}});
a.addEventListener('pointerup',function(){sx=undefined;});
a.addEventListener('click',function(e){if(dragged){e.preventDefault();dragged=false;}});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',add);else add();})();

/* CULT34 sidebar proper main headings */
(function(){var map={'BA/PO Studio':'BA and PO Studio','Practice':'Practice Scenarios','Resources':'Reference Library','Payment Simulator':'Payment Simulators','Practice & Labs':'Practise and Labs'};
function fix(){document.querySelectorAll('#pfDrawer .pf-drawer-title,#pfDrawer .pf-drawer-cat').forEach(function(e){var t=(e.textContent||'').trim();if(map[t])e.textContent=map[t];});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',fix);else fix();setTimeout(fix,700);})();

/* CULT35 one shared hero tab component reused on all pages except learning lesson pages (and auth/payment, which must not break). Duplicate Need help guard. */
(function(){
function isLearning(){return /\/chapters\//.test(location.pathname)||document.body.classList.contains('pth-native-player')||!!document.querySelector('.pth-lesson,.lesson-shell,video#pfLessonVideo');}
function isAuthPay(){return /\/(signin|signup|register|payment|checkout)(\.html)?\/?$/.test(location.pathname)||!!document.querySelector('.pf-auth-wrap,.signin-card');}
function hero(){
 document.querySelectorAll('#pf-support-float,.pth-help-dock').forEach(function(e){e.remove();});
 if(isLearning()||isAuthPay())return;
 if(document.querySelector('.pth-hero-price,.pth-hero-tab'))return;
 var main=document.querySelector('main');if(!main)return;
 var s=document.createElement('section');s.className='pth-hero-tab';s.setAttribute('aria-label','Payments Training Hub');
 s.innerHTML='<h2>Understand Payments. <span class="pth-motto-master">Master Banking.</span> Build Your Career.</h2><p>Learn payments end to end, practise real cases, prepare for interviews.</p><div class="pth-hero-steps"><span>Explore</span><span class="arr">&#8594;</span><span>Learn</span><span class="arr">&#8594;</span><span>Advance</span></div><div class="pth-hero-cta"><a href="/free-lessons">Watch free lessons</a><a class="ghost" href="/pricing">See pricing</a></div>';
 main.insertBefore(s,main.firstChild);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',hero);else hero();
document.addEventListener('pth:main-loaded',hero);
setTimeout(hero,800);setTimeout(hero,2000);
})();

/* CULT36 Udemy-style top bar, one component all pages except learning */
(function(){
function build(){
 if(/\/chapters\//.test(location.pathname)||document.body.classList.contains('pth-native-player'))return;
 var hd=document.querySelector('.pth-main-header');if(!hd||hd.dataset.udemy)return;hd.dataset.udemy='1';
 var signed=!!document.querySelector('.pth-hdr-continue:not([hidden])');
 hd.innerHTML='<div class="pth-udemy-bar"><a class="pf-topnav-word" href="/"><img src="/assets/pth-logo-clean.png" alt=""><span class="pth-brand-text">Payments Training Hub<small>Understand Payments. Master Banking. Build Your Career.</small></span></a><a class="pth-explore" href="/courses">Explore</a><form class="pth-search-pill" action="/search" method="get" role="search"><span aria-hidden="true">&#128269;</span><input name="q" type="search" placeholder="Search for anything" aria-label="Search"></form><nav class="pth-udemy-nav"><a href="/">Home</a><a href="/courses">Courses</a><a href="/reference">Resources</a><a href="/pricing">Pricing</a><a href="/about">About</a><a href="/signin" class="pth-signin-link">Sign In</a><a href="/free-lessons" class="pth-getstarted">Get Started</a><a class="pth-hdr-btn" href="/dashboard" hidden>Dashboard</a><span class="pth-hdr-premium" hidden>PREMIUM</span><a class="pth-hdr-continue" href="/dashboard" hidden>Continue</a><a class="pth-avatar" href="/dashboard" aria-label="My account">P</a></nav></div>';
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build);else build();
document.addEventListener('pth:main-loaded',build);setTimeout(build,600);
})();

/* CULT39 website lesson: remove separate Previous/Next tab bar */
(function(){function clean(){document.querySelectorAll('.pth-bottom-nav').forEach(function(e){e.remove();});
document.querySelectorAll('.pth-ltab').forEach(function(e){if(/^(previous|next)(\s+lesson)?$/i.test((e.textContent||'').trim()))e.remove();});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',clean);else clean();
document.addEventListener('pth:main-loaded',clean);setTimeout(clean,800);setTimeout(clean,2000);})();
