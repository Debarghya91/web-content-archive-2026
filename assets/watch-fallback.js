/* Fallback native player sole owner 20261219player9.
   Bypasses scene JS entirely: native <video controls> + lesson audio,
   optional muted diagram loop, captions track and transcript beats
   parsed from the gated lesson page. Auth fails closed via paGateState. */
(function(){
'use strict';
var id=(new URLSearchParams(location.search).get('lesson')||'').trim();
var gate=document.getElementById('gate'),gateText=document.getElementById('gateText'),signIn=document.getElementById('signIn');
function deny(msg){gateText.textContent=msg;signIn.hidden=false;}
if(!/^ch\d+s\d+$/.test(id)){deny('This fallback link is missing a valid lesson. Open it from your course lesson.');return;}
signIn.href='signin?next='+encodeURIComponent('watch?lesson='+id);
document.getElementById('back').href='lessons/'+id;
function fmt(s){s=Math.max(0,Math.floor(s||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
function vttTime(s){s=Math.max(0,+s||0);var h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=(s%60).toFixed(3);return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':'+String(x).padStart(6,'0');}
function start(){
  fetch('lessons/'+id+'.html',{credentials:'same-origin',cache:'no-store'}).then(function(r){
    if(!r.ok)throw new Error('lesson '+r.status);return r.text();
  }).then(function(html){
    var doc=new DOMParser().parseFromString(html,'text/html');
    var title=(doc.querySelector('h1')||{}).textContent||doc.title.replace(/\s*\|\s*Payments Training Hub\s*$/,'');
    document.getElementById('title').textContent=title.trim();
    document.title=title.trim()+' | Fallback player | Payments Training Hub';
    var audio=doc.querySelector('audio[src],audio source[src]');
    var audioSrc=audio&&(audio.getAttribute('src')||'');
    if(!audioSrc)throw new Error('no lesson audio');
    audioSrc=new URL(audioSrc,new URL('lessons/'+id+'.html',location.href)).href;
    var player=document.getElementById('player');
    player.src=audioSrc;
    var beats=[].slice.call(doc.querySelectorAll('li.pf-beat')).map(function(li){
      return{t0:parseFloat(li.getAttribute('data-t0'))||0,t1:parseFloat(li.getAttribute('data-t1'))||0,
        text:(li.textContent||'').replace(/\s+/g,' ').trim()};
    }).filter(function(b){return b.text;});
    if(beats.length){
      var vtt='WEBVTT\n\n'+beats.map(function(b,i){
        var end=b.t1>b.t0?b.t1:(beats[i+1]?beats[i+1].t0:b.t0+30);
        return vttTime(b.t0)+' --> '+vttTime(end)+'\n'+b.text.replace(/-->/g,'->')+'\n';
      }).join('\n');
      var track=document.createElement('track');
      track.kind='captions';track.label='English';track.srclang='en';track.default=true;
      track.src=URL.createObjectURL(new Blob([vtt],{type:'text/vtt'}));
      player.appendChild(track);
      var box=document.getElementById('beats');
      beats.forEach(function(b){
        var btn=document.createElement('button');btn.type='button';btn.className='beat';
        btn.dataset.t0=b.t0;
        var sm=document.createElement('small');sm.textContent=fmt(b.t0);btn.appendChild(sm);
        btn.appendChild(document.createTextNode(b.text));
        btn.addEventListener('click',function(){player.currentTime=b.t0;player.play();});
        box.appendChild(btn);
      });
      document.getElementById('transcriptCard').hidden=false;
      player.addEventListener('timeupdate',function(){
        var cur=null;
        box.querySelectorAll('.beat').forEach(function(el){
          var on=player.currentTime>=parseFloat(el.dataset.t0);
          if(on)cur=el;el.removeAttribute('aria-current');
        });
        if(cur)cur.setAttribute('aria-current','true');
      });
    }
    var table=doc.querySelector('table.explorer-table');
    if(table){
      var tc=document.createElement('section');tc.className='card';
      var th=document.createElement('h2');th.textContent='Lesson table';tc.appendChild(th);
      var clone=table.cloneNode(true);clone.removeAttribute('style');
      clone.querySelectorAll('[style]').forEach(function(el){el.removeAttribute('style');});
      var wrap=document.createElement('div');wrap.style.overflowX='auto';wrap.appendChild(clone);tc.appendChild(wrap);
      document.querySelector('main').appendChild(tc);
    }
    var mp4=(html.match(/https:\/\/paymentforge-videos\.pages\.dev\/[A-Za-z0-9._\/-]+\.mp4/)||[])[0];
    if(mp4){
      var d=document.getElementById('diagram');d.src=mp4;d.style.display='block';
      player.addEventListener('play',function(){d.play().catch(function(){});});
      player.addEventListener('pause',function(){d.pause();});
      player.addEventListener('ratechange',function(){d.playbackRate=player.playbackRate;});
    }
    gate.hidden=true;
    document.getElementById('playerCard').hidden=false;
  }).catch(function(){deny('We could not load this lesson in the fallback player. Please sign in again or contact support from the course page.');});
}
var waits=0;
(function auth(){
  if(typeof paGateState!=='function'){
    if(++waits>100){deny('Sign-in check is unavailable. Please sign in and try again.');return;}
    setTimeout(auth,50);return;
  }
  paGateState().then(function(st){
    var ok=st&&(st.isAdmin||(st.owned&&(st.owned.integrated||st.owned['all-in-one']))||
      (typeof paGateCanRead==='function'&&paGateCanRead(id,st)));
    if(!st||!st.signedIn){deny('Please sign in with your course account to use the fallback player.');return;}
    if(!ok){deny('This lesson is included with Integrated course access. Your account does not show that access.');return;}
    start();
  }).catch(function(){deny('Sign-in check failed. Please sign in and try again.');});
})();
})();
