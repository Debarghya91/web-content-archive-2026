/* Pricing reel currency toggle: sole owner. Prices are one-year, no monthly/yearly claim. */
(function(){if(window.__pfPricingReel)return;window.__pfPricingReel=1;
 function set(cur){
  document.querySelectorAll('.pf-pricing-reel [data-inr]').forEach(function(e){e.textContent=cur==='usd'?e.dataset.usd:e.dataset.inr;});
  document.querySelectorAll('.pf-pr-toggle button').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.cur===cur?'true':'false');});
  try{localStorage.setItem('pf-pricing-currency',cur);}catch(e){}
 }
 function run(){
  document.querySelectorAll('.pf-pr-toggle button').forEach(function(b){
   if(b.__pfBound)return;b.__pfBound=1;
   b.addEventListener('click',function(){set(b.dataset.cur);});});
  var cur='inr';try{cur=localStorage.getItem('pf-pricing-currency')||'inr';}catch(e){}
  if(cur==='usd')set('usd');
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run);else run();
})();
