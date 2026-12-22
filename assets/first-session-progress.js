/* First-session progress (23 Dec 2026): progress is visible from the
   very first free lesson, not after a finished chapter. Free-video
   starts/completions live in their own key so course totals stay clean;
   paid lesson completions are read from the existing progress key. */
(function(){
  'use strict';
  var FREE_KEY='pth-free-progress-v1', COURSE_KEY='payments-academy-progress-v1';
  var FREE=[
    ['iso-swift-intro','ISO 20022 and SWIFT, without the confusion'],
    ['payment-lifecycle','Where does a payment actually go after you press send?'],
    ['screening','Accepted by the bank, but still not completed. Why?'],
    ['investigation','Beneficiary says: money has not arrived. Now what?'],
    ['payment-apis','API returned success. So why is there no settlement?'],
    ['clearing-settlement','Clearing is not settlement'],
    ['correspondent-banking','How does a bank pay into a country where it has no branch?'],
    ['iso20022-vs-swift','ISO 20022 vs SWIFT, answered properly']];
  function read(k){try{return JSON.parse(localStorage.getItem(k))||{}}catch(e){return{}}}
  function free(){var p=read(FREE_KEY);p.started=p.started||{};p.completed=p.completed||{};return p}
  function save(p){try{localStorage.setItem(FREE_KEY,JSON.stringify(p))}catch(e){}}
  function courseDone(){var p=read(COURSE_KEY),n=0;if(p.lessons)Object.keys(p.lessons).forEach(function(id){if(p.lessons[id])n++});return n}
  function state(){var p=free(),done=0,started=0,next=null;
    FREE.forEach(function(f,i){if(p.completed[f[0]])done++;if(p.started[f[0]]||p.completed[f[0]])started++;
      if(!next&&!p.completed[f[0]])next={id:f[0],title:f[1],n:i+1};});
    return {done:done,started:started,next:next,course:courseDone(),total:FREE.length};}
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  function panelHTML(s,compact){
    var pct=Math.round(s.done/s.total*100);
    var head=s.done===s.total?'Free lessons complete. Your first win is banked.':
      s.done>0?'You have finished '+s.done+' of '+s.total+' free lessons. Keep going.':
      s.started>0?'First lesson started. Finish it and this bar moves.':
      'Your progress starts with lesson 1, not after a full chapter.';
    var next=s.next?('Next: Lesson '+s.next.n+' of '+s.total+' — '+esc(s.next.title)):'Next: explore the full courses when you are ready.';
    var href=s.next?('free-lessons#flLessons'):'courses';
    var cta=s.done===s.total?'Explore courses':(s.started>0?'Continue free lessons':'Start free lesson 1');
    if(location.pathname.indexOf('free-lessons')>-1&&s.next){href='#flLessons';cta='Go to lesson '+s.next.n;}
    return '<div class="pth-fsp-head"><div><p class="pth-fsp-kicker">Your first session</p>'+
      '<h2>'+head+'</h2><p>'+next+(s.course?' You also have '+s.course+' course lesson'+(s.course===1?'':'s')+' complete.':'')+'</p></div>'+
      '<div class="pth-fsp-count" aria-label="'+s.done+' of '+s.total+' free lessons complete"><strong>'+s.done+'/'+s.total+'</strong><span>free lessons</span></div></div>'+
      '<div class="pth-fsp-track" role="progressbar" aria-valuemin="0" aria-valuemax="'+s.total+'" aria-valuenow="'+s.done+'" aria-label="Free lesson progress"><span style="width:'+pct+'%"></span></div>'+
      '<div class="pth-fsp-steps" aria-hidden="true">'+FREE.map(function(f,i){
        var p=free(),cls=p.completed[f[0]]?'done':(p.started[f[0]]?'started':'');
        return '<span class="'+cls+'">'+(p.completed[f[0]]?'✓':(i+1))+'</span>'}).join('')+'</div>'+
      '<p class="pth-fsp-actions"><a class="pth-fsp-btn" href="'+href+'">'+cta+'</a>'+
      (compact?'':'<a class="pth-fsp-link" href="dashboard">See My Progress</a>')+'</p>';
  }
  function render(){var s=state();
    document.querySelectorAll('[data-pth-first-progress]').forEach(function(el){
      el.innerHTML=panelHTML(s,el.getAttribute('data-pth-first-progress')==='compact');});
    document.querySelectorAll('.fl-card').forEach(function(card){
      var v=card.querySelector('video[data-fl-src]');if(!v)return;
      var id=idOf(v),p=free(),badge=card.querySelector('.pth-fsp-badge');
      if(!badge){badge=document.createElement('p');badge.className='pth-fsp-badge';
        var body=card.querySelector('.fl-body');if(body)body.appendChild(badge);}
      badge.textContent=p.completed[id]?'✓ Completed — progress saved':
        p.started[id]?'● Started — finish this lesson to move your bar':'○ Not started yet';
      badge.classList.toggle('done',!!p.completed[id]);});
  }
  function idOf(v){var src=v.getAttribute('data-fl-src')||v.currentSrc||'';
    var m=src.match(/free-videos\/([a-z0-9-]+)\.mp4/i);return m?m[1]:'';}
  function mark(id,kind){if(!id)return;var p=free();p[kind][id]=Date.now();p.last=id;save(p);render();
    try{document.dispatchEvent(new CustomEvent('pth:progress',{detail:{id:id,kind:kind}}))}catch(e){}}
  function wireVideos(){document.querySelectorAll('video[data-fl-src]').forEach(function(v){
    if(v.dataset.pthFsp)return;v.dataset.pthFsp='1';var id=idOf(v);
    v.addEventListener('play',function(){mark(id,'started')});
    v.addEventListener('timeupdate',function(){
      if(v.duration&&v.currentTime/v.duration>=0.9)mark(id,'completed');});
    v.addEventListener('ended',function(){mark(id,'completed')});});}
  function init(){render();wireVideos();
    /* Free videos unlock after sign-in checks; re-wire if sources swap. */
    setTimeout(function(){render();wireVideos()},1200);
    window.addEventListener('storage',render);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
  window.PTHFirstProgress={state:state,render:render};
})();
