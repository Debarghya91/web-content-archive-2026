/* Pricing prototype redo 19 Dec 2026. Sole owner of pricing cards.
   Per-card trigger: each card animates when IT scrolls into view.
   Old section-level observer deleted (section taller than viewport). */
(function(){
'use strict';
var ANIM_MS=1400,cur='inr',generation=0;
var reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function fmt(c,n){return c==='usd'?'$'+n.toFixed(2):'₹'+Math.round(n).toLocaleString('en-IN');}
function num(t){return parseFloat(String(t).replace(/[^0-9.]/g,''))||0;}
function ease(p){return 1-Math.pow(1-p,3);}
function refs(card){
 var price=card.querySelector('.pf-pr-price');if(!price)return null;
 var orig=price.querySelector('s'),sale=price.querySelector('span');
 if(!orig||!sale)return null;
 var sv=card.querySelector('.pf-pr-savings');
 if(!sv){sv=document.createElement('span');sv.className='pf-pr-savings';
  sv.setAttribute('aria-hidden','true');price.after(sv);}
 return{card:card,orig:orig,sale:sale,sv:sv,
  o:{inr:num(orig.dataset.inr),usd:num(orig.dataset.usd)},
  p:{inr:num(sale.dataset.inr),usd:num(sale.dataset.usd)}};
}
function finish(r){
 r.orig.textContent=fmt(cur,r.o[cur]);r.sale.textContent=fmt(cur,r.p[cur]);
 r.orig.classList.add('pf-struck');
 var d=r.o[cur]-r.p[cur];
 r.sv.textContent='You save '+fmt(cur,d)+' · '+Math.round(d/r.o[cur]*100)+'% off';
 r.sv.classList.add('pf-show');r.card.dataset.pfDone='1';
}
function animateCard(card){
 var r=refs(card);if(!r)return;
 if(card.classList.contains('pa-owned-card')||reduce){finish(r);return;}
 var gen=generation;
 r.orig.classList.remove('pf-struck');r.sv.classList.remove('pf-show');
 r.orig.textContent=fmt(cur,r.o[cur]);r.sale.textContent=fmt(cur,r.o[cur]);
 var t0=performance.now();
 function step(now){
  if(gen!==generation)return;
  var t=Math.min(1,(now-t0)/ANIM_MS);
  r.sale.textContent=fmt(cur,r.o[cur]+(r.p[cur]-r.o[cur])*ease(t));
  if(t<1){requestAnimationFrame(step);}else{finish(r);}
 }
 requestAnimationFrame(step);
}
function animateAll(){generation++;cards().forEach(animateCard);}
function cards(){return Array.from(document.querySelectorAll('.pf-pricing-reel .pf-pricing-card'));}
function setCurrency(c,animate){
 cur=c;
 document.querySelectorAll('.pf-pricing-reel [data-inr]').forEach(function(e){
  if(e.closest('.pf-pr-price'))return;
  e.textContent=c==='usd'?e.dataset.usd:e.dataset.inr;});
 document.querySelectorAll('.pf-pr-toggle button').forEach(function(b){
  b.setAttribute('aria-pressed',String(b.dataset.cur===c));});
 try{localStorage.setItem('pf-pricing-currency',c);}catch(e){}
 if(animate){animateAll();}
 else{cards().forEach(function(card){var r=refs(card);if(!r)return;
  r.orig.textContent=fmt(cur,r.o[cur]);
  if(!reduce&&!card.classList.contains('pa-owned-card'))r.sale.textContent=fmt(cur,r.o[cur]);});}
}

/* Homepage pricing cards: same countdown owner as pricing page. */
function animateHome(card){
 var cross=card.querySelector('.pth-cross'),price=card.querySelector('.pth-price'),save=card.querySelector('.pth-save');
 if(!cross||!price)return;
 var o=num(cross.textContent),p=num(price.textContent);if(!o||!p)return;
 function done(){price.textContent=fmt('inr',p);cross.classList.add('pf-struck');if(save)save.classList.add('pf-show');}
 if(reduce){done();return;}
 if(save)save.classList.remove('pf-show');
 price.textContent=fmt('inr',o);
 var t0=performance.now();
 function step(now){var t=Math.min(1,(now-t0)/ANIM_MS);
  price.textContent=fmt('inr',o+(p-o)*ease(t));
  if(t<1)requestAnimationFrame(step);else done();}
 requestAnimationFrame(step);
}
function initHome(){
 var cards=Array.from(document.querySelectorAll('.pth-card .pth-price')).map(function(e){return e.closest('.pth-card');});
 if(!cards.length)return;
 if(reduce||!('IntersectionObserver' in window)){cards.forEach(animateHome);return;}
 var io=new IntersectionObserver(function(es){es.forEach(function(e){
  if(e.isIntersecting){io.unobserve(e.target);animateHome(e.target);}});},
  {threshold:0.25,rootMargin:'0px 0px -5% 0px'});
 cards.forEach(function(c){io.observe(c);});
}
function init(){initHome();
 var sec=document.querySelector('.pf-pricing-reel');if(!sec)return;
 document.querySelectorAll('.pf-pr-toggle button').forEach(function(b){
  b.addEventListener('click',function(){if(b.dataset.cur!==cur)setCurrency(b.dataset.cur,true);});
  b.addEventListener('keydown',function(e){
   if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;
   var next=cur==='inr'?'usd':'inr';setCurrency(next,true);
   var nb=document.querySelector('.pf-pr-toggle button[data-cur="'+next+'"]');if(nb)nb.focus();});});
 var replay=sec.querySelector('.pf-pr-replay');
 if(replay)replay.addEventListener('click',animateAll);
 var saved='inr';try{saved=localStorage.getItem('pf-pricing-currency')||'inr';}catch(e){}
 setCurrency(saved==='usd'?'usd':'inr',false);
 if(reduce||!('IntersectionObserver' in window)){animateAll();return;}
 var io=new IntersectionObserver(function(entries){
  entries.forEach(function(e){
   if(e.isIntersecting){io.unobserve(e.target);animateCard(e.target);}});
 },{threshold:0.25,rootMargin:'0px 0px -5% 0px'});
 cards().forEach(function(card){io.observe(card);});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
else init();
})();
