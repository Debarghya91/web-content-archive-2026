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

/* Homepage pricing animation, fresh 19 Dec 2026.
   Root cause of invisible animation: old code observed the whole tall card
   (threshold 0.25) while the price sits at the card bottom, so the 1.4s
   countdown finished off-screen before the price was scrolled into view.
   Fix: observe the price element itself, run 2s, replay on re-entry. */
function animateHome(card,delay){
 var cross=card.querySelector('.pth-cross'),price=card.querySelector('.pth-price'),save=card.querySelector('.pth-save');
 if(!cross||!price)return;
 if(!price.dataset.pfO){price.dataset.pfO=num(cross.textContent);price.dataset.pfP=num(price.textContent);}
 var o=+price.dataset.pfO,p=+price.dataset.pfP;if(!o||!p)return;
 function done(){price.textContent=fmt('inr',p);price.classList.remove('pf-counting');
  cross.classList.add('pf-struck');if(save)save.classList.add('pf-show');}
 if(reduce){done();return;}
 if(save)save.classList.remove('pf-show');
 cross.classList.remove('pf-struck');
 price.textContent=fmt('inr',o);price.classList.add('pf-counting');
 var t0=null;
 function step(now){if(t0===null)t0=now;var t=Math.min(1,(now-t0)/2000);
  price.textContent=fmt('inr',o+(p-o)*ease(t));
  if(t<1)requestAnimationFrame(step);else done();}
 setTimeout(function(){requestAnimationFrame(step);},delay||0);
}
function initHome(){
 var prices=Array.from(document.querySelectorAll('.pth-card .pth-price'));
 if(!prices.length)return;
 if(reduce||!('IntersectionObserver' in window)){
  prices.forEach(function(e){animateHome(e.closest('.pth-card'),0);});return;}
 var io=new IntersectionObserver(function(es){
  var n=0;
  es.forEach(function(e){
   var card=e.target.closest('.pth-card');
   if(e.isIntersecting&&!e.target.dataset.pfArmed){
    e.target.dataset.pfArmed='1';animateHome(card,n++*180);}
   else if(!e.isIntersecting){delete e.target.dataset.pfArmed;}
  });},{threshold:0.5});
 prices.forEach(function(e){io.observe(e);});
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
 /* Replay on scroll re-entry, same as homepage: observe the price itself,
    arm on entry, disarm on exit, stagger cards. 1.4s countdown kept. */
 var prices=cards().map(function(c){return c.querySelector('.pf-pr-price');}).filter(Boolean);
 var io=new IntersectionObserver(function(entries){
  var n=0;
  entries.forEach(function(e){
   var card=e.target.closest('.pf-pricing-card');
   if(e.isIntersecting&&!e.target.dataset.pfArmed){
    e.target.dataset.pfArmed='1';
    (function(c,d){setTimeout(function(){animateCard(c);},d);})(card,n++*180);}
   else if(!e.isIntersecting){delete e.target.dataset.pfArmed;}
  });},{threshold:0.5});
 prices.forEach(function(e){io.observe(e);});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
else init();
})();
