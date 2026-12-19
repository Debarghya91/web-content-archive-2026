/* Fallback native player sole owner 20261219player15all.
   Self-contained: no bundles.js/auth.js dependency (their Supabase
   CDN load had no timeout, so this page could sit on "Checking your
   access" forever and never open). Reads the stored Supabase session
   directly, refreshes an expired token, checks user_purchases over
   REST with hard timeouts, and always lands on a clear state:
   player, sign-in, denied, or error with retry. Never blank. */
(function(){
'use strict';
var SUPABASE_URL='https://eofsotgclhwsdwvbbtib.supabase.co';
var SUPABASE_ANON='sb_publishable_4d5gOEpkTOMp7NadcV9ErA_Ujcc2ahU';
var TOKEN_KEY='sb-eofsotgclhwsdwvbbtib-auth-token';
var id=(new URLSearchParams(location.search).get('lesson')||'').trim();
var gate=document.getElementById('gate'),gateTitle=document.getElementById('gateTitle'),
    gateText=document.getElementById('gateText'),signIn=document.getElementById('signIn'),
    retry=document.getElementById('retry'),courseLink=document.getElementById('courseLink');
signIn.href='/signin?next='+encodeURIComponent('/watch?lesson='+id);
document.getElementById('back').href='/lessons/'+id;
retry.addEventListener('click',function(){run();});
function show(title,msg,opts){
  opts=opts||{};
  gate.hidden=false;gateTitle.textContent=title;gateText.textContent=msg;
  signIn.hidden=!opts.signIn;retry.hidden=!opts.retry;courseLink.hidden=!opts.course;
}
function fmt(s){s=Math.max(0,Math.floor(s||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
function vttTime(s){s=Math.max(0,+s||0);var h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=(s%60).toFixed(3);
  return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':'+String(x).padStart(6,'0');}
function timedFetch(url,opts,ms){
  opts=opts||{};
  if(typeof AbortController==='function'){
    var ctl=new AbortController();opts.signal=ctl.signal;
    var t=setTimeout(function(){ctl.abort();},ms||8000);
    return fetch(url,opts).then(function(r){clearTimeout(t);return r;},
      function(e){clearTimeout(t);throw e;});
  }
  return fetch(url,opts);
}
function cookieVal(name){
  var parts=(document.cookie||'').split(';');
  for(var i=0;i<parts.length;i++){
    var p=parts[i].replace(/^\s+/,'');
    if(p.indexOf(name+'=')===0)return p.slice(name.length+1);
  }
  return null;
}
function storedSession(){
  var raw=null;
  try{raw=localStorage.getItem(TOKEN_KEY);}catch(e){}
  if(!raw){
    try{raw=sessionStorage.getItem(TOKEN_KEY);}catch(e){}
  }
  if(!raw){
    /* First-party cookie copy written by auth.js, chunked. */
    var base='pth_auth_'+TOKEN_KEY.replace(/[^A-Za-z0-9]/g,'_');
    var n=parseInt(cookieVal(base+'_n')||'0',10),joined='';
    for(var i=0;i<n;i++){var c=cookieVal(base+'_'+i);if(c===null){joined='';break;}joined+=c;}
    if(joined){try{raw=decodeURIComponent(joined);}catch(e){raw=joined;}}
  }
  if(!raw)return null;
  try{var s=JSON.parse(raw);return (s&&s.access_token)?s:null;}catch(e){return null;}
}
function jwtPayload(token){
  try{
    var part=String(token).split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
    while(part.length%4)part+='=';
    return JSON.parse(decodeURIComponent(escape(atob(part))));
  }catch(e){return null;}
}
function refresh(session){
  if(!session.refresh_token)return Promise.reject(new Error('no refresh token'));
  return timedFetch(SUPABASE_URL+'/auth/v1/token?grant_type=refresh_token',{
    method:'POST',
    headers:{'apikey':SUPABASE_ANON,'Content-Type':'application/json'},
    body:JSON.stringify({refresh_token:session.refresh_token})
  },8000).then(function(r){
    if(!r.ok)throw new Error('refresh '+r.status);
    return r.json();
  }).then(function(s){
    if(!s||!s.access_token)throw new Error('refresh empty');
    try{localStorage.setItem(TOKEN_KEY,JSON.stringify(s));}catch(e){}
    return s;
  });
}
function checkPurchases(session){
  var payload=jwtPayload(session.access_token)||{};
  var userId=payload.sub||(session.user&&session.user.id);
  if(payload.app_metadata&&payload.app_metadata.is_admin===true)return Promise.resolve(true);
  if(session.user&&session.user.app_metadata&&session.user.app_metadata.is_admin===true)return Promise.resolve(true);
  if(!userId)return Promise.reject(new Error('no user id'));
  var url=SUPABASE_URL+'/rest/v1/user_purchases?select=product_id,expires_at,status&user_id=eq.'+encodeURIComponent(userId);
  return timedFetch(url,{headers:{'apikey':SUPABASE_ANON,'Authorization':'Bearer '+session.access_token}},8000)
  .then(function(r){
    if(r.status===401||r.status===403)throw new Error('auth '+r.status);
    if(!r.ok)throw new Error('purchases '+r.status);
    return r.json();
  }).then(function(rows){
    var now=Date.now();
    return (rows||[]).some(function(row){
      if(!row||String(row.status)!=='active')return false;
      if(row.expires_at&&Date.parse(row.expires_at)<=now)return false;
      var pid=String(row.product_id||'')
        .replace(/^com\.paymentstraininghub\.app\./,'').replace(/\.renewal$/,'');
      return pid==='integrated'||pid==='all-in-one';
    });
  });
}

var catalog=null,flatLessons=[],currentIndex=-1;
function lessonHref(lid){return '/watch?lesson='+encodeURIComponent(lid);}
function renderPicker(){
  if(!catalog)return;
  var q=(document.getElementById('lessonSearch').value||'').toLowerCase().trim();
  var modId=document.getElementById('moduleSelect').value;
  var list=document.getElementById('moduleList');list.innerHTML='';
  var shownLessons=0,shownModules=0;
  catalog.modules.forEach(function(mod){
    if(modId&&mod.id!==modId)return;
    var lessons=mod.lessons.filter(function(les){
      return !q||les.title.toLowerCase().indexOf(q)>=0||mod.title.toLowerCase().indexOf(q)>=0||('module '+mod.number).indexOf(q)>=0;
    });
    if(!lessons.length)return;
    shownModules++;shownLessons+=lessons.length;
    var det=document.createElement('details');det.className='module';
    if(q||modId||lessons.some(function(l){return l.id===id;}))det.open=true;
    var sum=document.createElement('summary');
    sum.textContent='Module '+mod.number+': '+mod.title+' ('+lessons.length+' lessons)';
    det.appendChild(sum);
    var ol=document.createElement('ol');
    lessons.forEach(function(les){
      var li=document.createElement('li'),a=document.createElement('a');
      a.href=lessonHref(les.id);a.textContent=les.title;
      if(les.id===id)a.setAttribute('aria-current','page');
      li.appendChild(a);ol.appendChild(li);
    });
    det.appendChild(ol);list.appendChild(det);
  });
  document.getElementById('pickerStatus').textContent=shownLessons+' lessons in '+shownModules+' modules shown.';
}
function setupCatalog(){
  return timedFetch('/assets/watch-catalog.json?v=20261219player15all',{credentials:'same-origin'},10000)
  .then(function(r){if(!r.ok)throw new Error('catalog '+r.status);return r.json();})
  .then(function(data){
    catalog=data;flatLessons=[];
    var sel=document.getElementById('moduleSelect');
    catalog.modules.forEach(function(mod){
      var opt=document.createElement('option');opt.value=mod.id;
      opt.textContent='Module '+mod.number+': '+mod.title;sel.appendChild(opt);
      mod.lessons.forEach(function(les){flatLessons.push({id:les.id,title:les.title,module:mod});});
    });
    currentIndex=flatLessons.findIndex(function(l){return l.id===id;});
    document.getElementById('catalogCount').textContent=catalog.lessonCount+' lessons across '+catalog.moduleCount+' modules.';
    document.getElementById('pickerCard').hidden=false;
    document.getElementById('lessonSearch').addEventListener('input',renderPicker);
    sel.addEventListener('change',renderPicker);
    renderPicker();
    var prev=document.getElementById('prevLesson'),next=document.getElementById('nextLesson');
    if(currentIndex>0){prev.href=lessonHref(flatLessons[currentIndex-1].id);prev.textContent='Previous: '+flatLessons[currentIndex-1].title;prev.hidden=false;}
    if(currentIndex>=0&&currentIndex<flatLessons.length-1){next.href=lessonHref(flatLessons[currentIndex+1].id);next.textContent='Next: '+flatLessons[currentIndex+1].title;next.hidden=false;}
    if(currentIndex>=0){
      var cur=flatLessons[currentIndex];
      document.getElementById('subtitle').textContent='Module '+cur.module.number+': '+cur.module.title+' · Lesson '+(currentIndex+1)+' of '+flatLessons.length;
    }
    return currentIndex>=0;
  });
}
function start(){
  show('Loading lesson','Access confirmed. Loading the fallback player.');
  setupCatalog().then(function(inCatalog){
    if(!inCatalog){
      show('Choose a lesson','Access confirmed. Choose any Integrated lesson from the list below.',{course:false});
      return;
    }
    loadLesson();
  }).catch(function(){
    if(/^ch\d+s\d+$/.test(id))loadLesson();
    else show('Lesson list could not load','Check your connection and try again.',{retry:true});
  });
}
function loadLesson(){
  timedFetch('/lessons/'+id,{credentials:'same-origin',cache:'no-store'},10000)
  .then(function(r){if(!r.ok)throw new Error('lesson '+r.status);return r.text();})
  .then(function(html){
    var doc=new DOMParser().parseFromString(html,'text/html');
    var title=((doc.querySelector('h1')||{}).textContent||doc.title.replace(/\s*\|\s*Payments Training Hub\s*$/,'')).trim();
    document.getElementById('title').textContent=title;
    document.title=title+' | Fallback player | Payments Training Hub';
    var audio=doc.querySelector('audio[src],audio source[src]');
    var audioSrc=audio&&(audio.getAttribute('src')||'');
    var player=document.getElementById('player');
    if(audioSrc){
      audioSrc=new URL(audioSrc,new URL('/lessons/'+id,location.href)).href;
      player.src=audioSrc;
    }else{
      player.removeAttribute('src');
      document.getElementById('captionLine').textContent='Audio is not available for this lesson yet. The readable lesson text and transcript are shown below.';
    }
    var captionOverlay=document.getElementById('captionOverlay'),
        ccToggle=document.getElementById('ccToggle'),ccSize=17;
    function setCc(on){
      captionOverlay.hidden=!on;
      ccToggle.setAttribute('aria-pressed',on?'true':'false');
      ccToggle.textContent=on?'CC Captions on':'CC Captions off';
      if(player.textTracks&&player.textTracks[0])player.textTracks[0].mode=on?'showing':'hidden';
    }
    ccToggle.addEventListener('click',function(){setCc(captionOverlay.hidden);});
    document.getElementById('ccSmaller').addEventListener('click',function(){
      ccSize=Math.max(13,ccSize-2);captionOverlay.style.fontSize=ccSize+'px';});
    document.getElementById('ccBigger').addEventListener('click',function(){
      ccSize=Math.min(26,ccSize+2);captionOverlay.style.fontSize=ccSize+'px';});
    var beats=[].slice.call(doc.querySelectorAll('li.pf-beat')).map(function(li){
      var clone=li.cloneNode(true);
      clone.querySelectorAll('[hidden],[data-pf-now-playing],[data-pf-selected]').forEach(function(n){n.remove();});
      var titleEl=clone.querySelector('.pf-beat-title');
      var beatTitle=titleEl?titleEl.textContent.replace(/\s+/g,' ').trim():'';
      if(titleEl)titleEl.remove();
      var body=clone.textContent.replace(/\s+/g,' ').trim();
      var text=beatTitle?(body?beatTitle+'. '+body:beatTitle):body;
      return{t0:parseFloat(li.getAttribute('data-t0'))||0,t1:parseFloat(li.getAttribute('data-t1'))||0,
        title:beatTitle,body:body,text:text};
    }).filter(function(b){return b.text;});
    if(!beats.length){
      var nodes=doc.querySelectorAll('main h2,main h3,article h2,article h3');
      beats=[].slice.call(nodes).slice(0,40).map(function(n,i){
        var t=n.textContent.replace(/\s+/g,' ').trim();
        var next=n.nextElementSibling;
        var body=next?next.textContent.replace(/\s+/g,' ').trim().slice(0,500):'';
        return{t0:i*30,t1:(i+1)*30,title:t,body:body,text:t+(body?'. '+body:'')};
      }).filter(function(b){return b.text;});
      if(!beats.length)beats=[{t0:0,t1:30,title:title,body:'Open the normal lesson page for the full lesson text.',text:title}];
    }
    if(beats.length){
      var vtt='WEBVTT\n\n'+beats.map(function(b,i){
        var end=b.t1>b.t0?b.t1:(beats[i+1]?beats[i+1].t0:b.t0+30);
        return vttTime(b.t0)+' --> '+vttTime(end)+'\n'+b.text.replace(/-->/g,'->')+'\n';
      }).join('\n');
      var track=document.createElement('track');
      track.kind='captions';track.label='English';track.srclang='en';track.default=true;
      track.src=URL.createObjectURL(new Blob([vtt],{type:'text/vtt'}));
      player.appendChild(track);
      if(player.textTracks&&player.textTracks[0])player.textTracks[0].mode='showing';
      var box=document.getElementById('beats');box.innerHTML='';
      beats.forEach(function(b){
        var btn=document.createElement('button');btn.type='button';btn.className='beat';
        btn.dataset.t0=b.t0;
        var sm=document.createElement('small');sm.textContent=fmt(b.t0);btn.appendChild(sm);
        btn.appendChild(document.createTextNode(b.text));
        btn.addEventListener('click',function(){player.currentTime=b.t0;player.play();});
        box.appendChild(btn);
      });
      document.getElementById('transcriptCard').hidden=false;
      var stageTitle=document.getElementById('stageTitle'),
          stageText=document.getElementById('stageText'),
          captionLine=document.getElementById('captionLine');
      function syncBeat(){
        var cur=null,curBeat=beats[0];
        box.querySelectorAll('.beat').forEach(function(el,i){
          if(player.currentTime>=parseFloat(el.dataset.t0)){cur=el;curBeat=beats[i];}
          el.removeAttribute('aria-current');
        });
        if(cur)cur.setAttribute('aria-current','true');
        if(curBeat){
          stageTitle.textContent=curBeat.title||title;
          stageText.textContent=curBeat.body||'';
          captionLine.textContent=curBeat.text;
          captionOverlay.textContent=curBeat.text;
          captionOverlay.scrollTop=0;
        }
      }
      player.addEventListener('timeupdate',syncBeat);
      player.addEventListener('seeked',syncBeat);
      syncBeat();
    }
    var mp4=(html.match(/https:\/\/paymentforge-videos\.pages\.dev\/[A-Za-z0-9._\/-]+\.mp4/)||[])[0];
    if(mp4){
      var d=document.getElementById('diagram');d.src=mp4;
      /* Portrait infographic MP4s render tiny and unreadable in a
         landscape stage: only show landscape diagrams. */
      d.addEventListener('loadedmetadata',function(){
        if(d.videoWidth>=d.videoHeight)d.style.display='block';
      });
      player.addEventListener('play',function(){d.play().catch(function(){});});
      player.addEventListener('seeked',function(){try{d.currentTime=player.currentTime;}catch(e){}});
      player.addEventListener('pause',function(){d.pause();});
      player.addEventListener('ratechange',function(){d.playbackRate=player.playbackRate;});
    }
    gate.hidden=true;
    document.getElementById('playerCard').hidden=false;
  }).catch(function(){
    show('Lesson could not load',
      'We could not load this lesson in the fallback player. Check your connection and try again, or open the normal lesson page.',
      {retry:true});
  });
}
function run(){
  show('Checking your access','Please wait while we verify your Integrated course access.');
  var session=storedSession();
  if(!session){
    show('Sign in to watch','Please sign in with your course account to use the fallback player. You will come back to this lesson after signing in.',{signIn:true});
    return;
  }
  var payload=jwtPayload(session.access_token)||{};
  var expired=payload.exp&&payload.exp*1000<=Date.now()+30000;
  var ready=expired?refresh(session):Promise.resolve(session);
  ready.then(checkPurchases).then(function(ok){
    if(!ok){
      show('Integrated access needed',
        'This lesson is included with Integrated course access. Your signed-in account does not show that access. Sign in with the account you bought with, or view the Integrated Course.',
        {signIn:true,course:true});
      return;
    }
    start();
  }).catch(function(err){
    if(expired||(err&&/^auth /.test(String(err.message||'')))){
      show('Sign in again','Your sign-in session has expired. Please sign in again and you will come back to this lesson.',{signIn:true});
    }else{
      show('Access check failed','We could not verify your access just now. Check your connection and try again.',{retry:true,signIn:true});
    }
  });
}
run();
})();
