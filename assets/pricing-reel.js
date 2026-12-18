/* Pricing price animation (prototype exact): 1400ms easeOutCubic countdown
   original -> selling, strike draw, savings pill. Sole owner of currency toggle. */
(function(){if(window.__pfPricingReel)return;window.__pfPricingReel=1;
 var ANIM_MS=1400,runId=0,cur='inr';
 var reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function fmt(c,n){return c==='usd'?'$'+n.toFixed(2):'₹'+Math.round(n).toLocaleString('en-IN');}
 function num(t){return parseFloat(String(t).replace(/[^0-9.]/g,''))||0;}
 function ease(p){return 1-Math.pow(1-p,3);}
 function cards(){return Array.prototype.slice.call(document.querySelectorAll('.pf-pricing-reel .pf-pricing-card'));}
 function refs(card){
  var price=card.querySelector('.pf-pr-price');if(!price)return null;
  var orig=price.querySelector('s'),sale=price.querySelector('span:not(.pf-pr-savings)');
  if(!orig||!sale)return null;
  var sv=card.querySelector('.pf-pr-savings');
  if(!sv){sv=document.createElement('span');sv.className='pf-pr-savings';sv.setAttribute('aria-hidden','true');
   price.parentNode.insertBefore(sv,price.nextSibling);}
  return{card:card,orig:orig,sale:sale,sv:sv,
   o:{inr:num(orig.dataset.inr),usd:num(orig.dataset.usd)},
   p:{inr:num(sale.dataset.inr),usd:num(sale.dataset.usd)}};}
 function savings(r){var d=r.o[cur]-r.p[cur],pct=Math.round(d/r.o[cur]*100);
  return 'You save '+fmt(cur,d)+' · '+pct+'% off';}
 function owned(r){return r.card.classList.contains('pa-owned-card');}
 function finish(r){r.sale.textContent=fmt(cur,r.p[cur]);r.orig.textContent=fmt(cur,r.o[cur]);
  r.orig.classList.add('struck');r.sv.textContent=savings(r);r.sv.classList.add('show');}
 function animateCard(card){
  var id=runId;var r=refs(card);if(!r)return;
   r.orig.classList.remove('struck');r.sv.classList.remove('show');
   r.orig.textContent=fmt(cur,r.o[cur]);
   if(reduce||owned(r)){finish(r);return;}
   r.sale.textContent=fmt(cur,r.o[cur]);
   var t0=performance.now();
   function step(now){if(id!==runId)return;
    var t=Math.min(1,(now-t0)/ANIM_MS);
    r.sale.textContent=fmt(cur,r.o[cur]+(r.p[cur]-r.o[cur])*ease(t));
    if(t<1){requestAnimationFrame(step);return;}
    finish(r);}
   requestAnimationFrame(step);}
 function animate(){runId++;cards().forEach(animateCard);}
 function set(c,anim){
  cur=c;
  document.querySelectorAll('.pf-pricing-reel [data-inr]').forEach(function(e){
   if(e.closest('.pf-pr-price'))return; /* price handled by animation */
   e.textContent=c==='usd'?e.dataset.usd:e.dataset.inr;});
  document.querySelectorAll('.pf-pr-toggle button').forEach(function(b){
   b.setAttribute('aria-pressed',b.dataset.cur===c?'true':'false');});
  try{localStorage.setItem('pf-pricing-currency',c);}catch(e){}
  if(anim)animate();}
 function run(){
  var sec=document.querySelector('.pf-pricing-reel');if(!sec)return;
  sec.classList.add('pf-pr-anim');
  document.querySelectorAll('.pf-pr-toggle button').forEach(function(b){
   if(b.__pfBound)return;b.__pfBound=1;
   b.addEventListener('click',function(){if(b.dataset.cur!==cur)set(b.dataset.cur,true);});
   b.addEventListener('keydown',function(e){
    if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;
    var next=cur==='inr'?'usd':'inr';set(next,true);
    var nb=document.querySelector('.pf-pr-toggle button[data-cur="'+next+'"]');if(nb)nb.focus();});});
  var replay=sec.querySelector('.pf-pr-replay');
  if(replay&&!replay.__pfBound){replay.__pfBound=1;replay.addEventListener('click',animate);}
  var saved='inr';try{saved=localStorage.getItem('pf-pricing-currency')||'inr';}catch(e){}
  set(saved==='usd'?'usd':'inr',false);
  /* starting prices, animate once when section first appears (prototype) */
  cards().forEach(function(card){var r=refs(card);if(r&&!reduce&&!owned(r))r.sale.textContent=fmt(cur,r.o[cur]);});
  if(reduce){animate();return;}
  /* Per-card trigger: the whole section is taller than a mobile viewport,
     so a section-level threshold never fires there. Each card animates
     when it itself scrolls into view. */
  if(!('IntersectionObserver' in window)){animate();return;}
  var io=new IntersectionObserver(function(es){
   es.forEach(function(e){if(e.isIntersecting){io.unobserve(e.target);animateCard(e.target);}});
  },{threshold:0.3,rootMargin:'10000px 0px -8% 0px'});
  cards().forEach(function(card){io.observe(card);});}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run);else run();
})();
