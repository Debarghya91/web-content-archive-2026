/* Payments Training Hub measurement: GA4 conversion events. */
(function(){function fire(name,params){if(typeof gtag==='function'){gtag('event',name,params||{});}}
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a');if(!a)return;
var href=a.getAttribute('href')||'';var ev=a.getAttribute('data-pf-event');
if(ev){fire(ev,{link_url:href});return;}
if(/\/pricing/.test(href))fire('pricing_click',{link_url:href});
else if(/free-lessons/.test(href))fire('free_lessons_click',{link_url:href});
else if(/\/assets\/templates\//.test(href))fire('template_download',{link_url:href});
else if(/cheat-sheet\.pdf/.test(href))fire('cheatsheet_download',{link_url:href});
else if(/^https?:\/\//.test(href)&&href.indexOf('paymentstraininghub.com')===-1)fire('outbound_click',{link_url:href});},true);})();

/* AI referral + matrix events (23 Dec 2026) */
(function(){try{var r=document.referrer||'';
var src=/chatgpt\.com/.test(r)?'chatgpt':/perplexity\.ai/.test(r)?'perplexity':/google\./.test(r)?'google':/microsoft\.com|bing\.com/.test(r)?'microsoft':'';
if(src&&typeof gtag==='function')gtag('event','ai_referral',{source:src,page:location.pathname});}catch(e){}})();
