/* Pricing prototype redo 19 Dec 2026. Sole owner of pricing cards.
   Per-card trigger: each card animates when IT scrolls into view.
   Old section-level observer deleted (section taller than viewport). */
(function(){
'use strict';
var ANIM_MS=2000,cur='inr',generation=0;
var reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var chaChing=new Audio('data:audio/mpeg;base64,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TEFNRTMuMTAwqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqRSsnZIwAAkfkfyOxBL5EZXmjPW5rXLcrTqJyMIXUXQJyWshaQ1j7ry6Fi8X98z0ak+JI9DSJgnFc4X0ZaQ0JChgboOWAcewAftJxokCPMuLZ3b92dnZaZsydFUeiCKROHswP1j7l2/0gyIzNMQU1FMy4x//t0ROMAAZ45wIKAF4A2RNfwLfRUR+jk8OG+jEjrk580Fk1gMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//t0ZLeP8iQrKdAvZRonY2TmAMxaAAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'),lastCha=0,primed=false;
chaChing.preload='auto';chaChing.volume=.85;
/* Cha-ching unlock, fresh 19 Dec 2026. Root cause of silence: scroll is
   not a user-activation gesture, and a muted prime does not reliably
   unlock later unmuted playback (Safari). Sole owner: WebAudio buffer
   decoded on first gesture + pending queue. If the price drop finishes
   before any gesture, the sound is queued and plays on the first
   pointer/touch/key/click anywhere; after unlock it plays at drop time. */
var chaCtx=null,chaBuf=null,chaPending=false,chaSrc=null;
function chaPlayNow(){
 var now=Date.now();if(now-lastCha<1200)return true;lastCha=now;
 if(chaCtx&&chaBuf&&chaCtx.state==='running'){
  try{if(chaSrc){try{chaSrc.stop();}catch(e){}}
   chaSrc=chaCtx.createBufferSource();chaSrc.buffer=chaBuf;
   var g=chaCtx.createGain();g.gain.value=.85;
   chaSrc.connect(g);g.connect(chaCtx.destination);chaSrc.start(0);
   return true;}catch(e){}
 }
 try{chaChing.muted=false;chaChing.volume=.85;
  chaChing.pause();chaChing.currentTime=0;
  var pr=chaChing.play();
  if(pr&&pr.catch)pr.catch(function(){lastCha=0;chaPending=true;});
  return true;}catch(e){lastCha=0;return false;}
}
function unlockAudio(){
 var AC=window.AudioContext||window.webkitAudioContext;
 if(AC&&!chaCtx){try{chaCtx=new AC();}catch(e){chaCtx=null;}}
 if(chaCtx&&chaCtx.state==='suspended'){chaCtx.resume();}
 if(chaCtx&&!chaBuf&&!primed){primed=true;
  try{var b64=chaChing.src.split(',')[1];
   var bin=atob(b64),bytes=new Uint8Array(bin.length);
   for(var i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
   chaCtx.decodeAudioData(bytes.buffer.slice(0),function(buf){
    chaBuf=buf;
    if(chaPending){chaPending=false;lastCha=0;chaPlayNow();}
   },function(){primed=false;});
  }catch(e){primed=false;}
 }
 if(chaPending&&(chaBuf||!chaCtx)){
  chaPending=false;lastCha=0;chaPlayNow();
 }else if(!chaCtx&&!primed){primed=true;
  try{chaChing.muted=true;var pr=chaChing.play();
   var done=function(){chaChing.pause();chaChing.currentTime=0;chaChing.muted=false;};
   if(pr&&pr.then)pr.then(done,function(){chaChing.muted=false;primed=false;});
   else done();}catch(e){chaChing.muted=false;primed=false;}
 }
}
['pointerdown','touchstart','keydown','click'].forEach(function(ev){
 document.addEventListener(ev,unlockAudio,{passive:true});});
function coin(){
 if(chaCtx&&chaBuf){chaPlayNow();return;}
 /* No unlock yet (scroll is not a gesture): queue for first gesture. */
 chaPending=true;
}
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
function finish(r,sound){
 r.orig.textContent=fmt(cur,r.o[cur]);r.sale.textContent=fmt(cur,r.p[cur]);
 r.orig.classList.add('pf-struck');r.sale.classList.remove('pf-counting');
 var d=r.o[cur]-r.p[cur];
 r.sv.textContent='You save '+fmt(cur,d)+' · '+Math.round(d/r.o[cur]*100)+'% off';
 r.sv.classList.add('pf-show');r.card.dataset.pfDone='1';if(sound)coin();
}
function animateCard(card,forceSound){
 var r=refs(card);if(!r)return;
 if(card.classList.contains('pa-owned-card')||reduce){finish(r,forceSound);return;}
 var gen=generation;
 r.orig.classList.remove('pf-struck');r.sv.classList.remove('pf-show');
 r.orig.textContent=fmt(cur,r.o[cur]);r.sale.textContent=fmt(cur,r.o[cur]);r.sale.classList.add('pf-counting');
 var t0=performance.now();
 function step(now){
  if(gen!==generation)return;
  var t=Math.min(1,(now-t0)/ANIM_MS);
  r.sale.textContent=fmt(cur,r.o[cur]+(r.p[cur]-r.o[cur])*ease(t));
  if(t<1){requestAnimationFrame(step);}else{finish(r,true);}
 }
 requestAnimationFrame(step);
}
function animateAll(forceSound){generation++;cards().forEach(function(c,i){
 setTimeout(function(){animateCard(c,forceSound);},i*180);});}
function wiggle(btn){if(!btn)return;btn.classList.remove('pf-replay-go');
 void btn.offsetWidth;btn.classList.add('pf-replay-go');
 setTimeout(function(){btn.classList.remove('pf-replay-go');},650);}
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
var homeGen=0;
function animateHome(card,delay,forceSound){
 var cross=card.querySelector('.pth-cross'),price=card.querySelector('.pth-price'),save=card.querySelector('.pth-save');
 if(!cross||!price)return;
 if(!price.dataset.pfO){price.dataset.pfO=num(cross.textContent);price.dataset.pfP=num(price.textContent);}
 var o=+price.dataset.pfO,p=+price.dataset.pfP;if(!o||!p)return;
 function done(sound){price.textContent=fmt('inr',p);price.classList.remove('pf-counting');
  cross.classList.add('pf-struck');if(save)save.classList.add('pf-show');if(sound)coin();}
 if(reduce){done(forceSound);return;}
 if(save)save.classList.remove('pf-show');
 cross.classList.remove('pf-struck');
 price.textContent=fmt('inr',o);price.classList.add('pf-counting');
 var gen=homeGen,t0=null;
 function step(now){if(gen!==homeGen)return;if(t0===null)t0=now;var t=Math.min(1,(now-t0)/2000);
  price.textContent=fmt('inr',o+(p-o)*ease(t));
  if(t<1)requestAnimationFrame(step);else done(true);}
 setTimeout(function(){requestAnimationFrame(step);},delay||0);
}
function initHome(){
 var prices=Array.from(document.querySelectorAll('.pth-card .pth-price'));
 var btn=document.querySelector('.pth-replay-home');
 if(btn)btn.addEventListener('click',function(){
  unlockAudio();wiggle(btn);homeGen++;
  prices.forEach(function(e,i){animateHome(e.closest('.pth-card'),i*180,true);});});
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
 if(replay)replay.addEventListener('click',function(){
  unlockAudio();wiggle(replay);animateAll(true);});
 var saved='inr';try{saved=localStorage.getItem('pf-pricing-currency')||'inr';}catch(e){}
 setCurrency(saved==='usd'?'usd':'inr',false);
 if(reduce||!('IntersectionObserver' in window)){animateAll();return;}
 /* Replay on scroll re-entry, same as homepage: observe the price itself,
    arm on entry, disarm on exit, stagger cards. 2s countdown, same as homepage. */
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
