#!/usr/bin/env python3
"""Udemy player v4, all lesson screens (16 Dec 2026).

Replaces pilot10 static slide + restored player with Udemy whole-page
player: black top bar, course-content sidebar, tabs, animated beats
scale-to-fit 16:9 (never vertical, no inner scroll), synced sentence
caption, purple seek bar, blob seek, fullscreen incl iPhone pseudo,
mobile play opens fullscreen. Idempotent; strips pilot10 blocks,
appends v4 to both CSS layers + studio.js, cache-busts every lesson.
"""
import glob,os,re
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERSION="20261216udemyv4"
CSS=r"""/* PLAYER UDEMY V4 (16 Dec 2026): Udemy whole-page player, all lessons.
   Black top bar, 16:9 landscape stage (never vertical), animated beat
   visuals scale-to-fit (no inner scroll), purple seek bar, course-content
   sidebar right on desktop / below on mobile, tabs under player,
   semi-transparent three-dot overlay menu. Same mobile and desktop. */
body.pf-udemy-v4{margin:0!important;padding:0!important;background:#fff!important}
body.pf-udemy-v4 main{max-width:none!important;padding:0!important;margin:0!important}
html.pf-dark body.pf-udemy-v4{background:#0B1220!important}
body.pf-udemy-v4 .pf-drawer,body.pf-udemy-v4 .pf-drawer-scrim,body.pf-udemy-v4 .pf-topbar-app,body.pf-udemy-v4 .pf-tabbar{display:none!important}
body.pf-udemy-v4 .lesson-page{padding:0!important;margin:0!important;max-width:none!important}
body.pf-udemy-v4 .lesson-shell{display:block!important;max-width:none!important;margin:0!important;padding:0!important}
body.pf-udemy-v4 .lesson-main{display:block!important;background:#fff!important;border:0!important;border-radius:0!important;box-shadow:none!important;padding:0!important;margin:0!important;max-width:none!important}
html.pf-dark body.pf-udemy-v4 .lesson-main{background:#0B1220!important}
body.pf-udemy-v4 .lesson-main>*:not(.pfu-layout){max-width:1100px;margin-left:auto!important;margin-right:auto!important;padding-left:20px;padding-right:20px;box-sizing:border-box}
body.pf-udemy-v4 .pf-player-card,body.pf-udemy-v4 .pf-tab-card,body.pf-udemy-v4 .pf-topbar-card,body.pf-udemy-v4 .pf-udemy-top,body.pf-udemy-v4 .pf-udemy-menu,body.pf-udemy-v4 .pf-sync-card,body.pf-udemy-v4 .studio-audio-actions{display:none!important}
/* Udemy black top bar */
.pfu-topbar{position:sticky;top:0;z-index:950;display:flex;align-items:center;gap:14px;height:56px;padding:0 16px;background:#1C1D1F;color:#fff;box-sizing:border-box}
.pfu-brand{font-weight:800;font-size:17px;color:#fff;text-decoration:none;white-space:nowrap}
.pfu-brand span{color:#A435F0}
.pfu-top-sep{width:1px;height:28px;background:#4B4C4F;flex:0 0 auto}
.pfu-top-title{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:16px;color:#fff}
.pfu-progress{display:flex;align-items:center;gap:8px;color:#fff;font-size:14px;white-space:nowrap}
.pfu-progress-ring{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font-size:10px;font-weight:700;color:#fff;background:conic-gradient(#A435F0 var(--pfu-p,0%),#4B4C4F 0)}
.pfu-progress-ring i{width:26px;height:26px;border-radius:50%;background:#1C1D1F;display:grid;place-items:center;font-style:normal}
.pfu-dots{width:44px;height:44px;min-width:44px;border:1px solid #6A6B6F;border-radius:6px;background:transparent;color:#fff;cursor:pointer;display:grid;place-items:center;padding:0}
.pfu-dots:hover{background:#2D2F31}
/* Layout: player + course content */
.pfu-layout{display:grid;grid-template-columns:minmax(0,1fr) 380px;align-items:start;background:#fff}
html.pf-dark .pfu-layout{background:#0B1220}
.pfu-layout.pfu-sidebar-closed{grid-template-columns:minmax(0,1fr)}
.pfu-layout.pfu-sidebar-closed .pfu-sidebar{display:none}
.pfu-maincol{min-width:0;background:#fff}
html.pf-dark .pfu-maincol{background:#0B1220}
body.pf-udemy-v4 .lesson-main .studio{background:#fff!important}
html.pf-dark body.pf-udemy-v4 .lesson-main .studio{background:#0B1220!important}
.pfu-sidebar{position:sticky;top:56px;height:calc(100vh - 56px);overflow-y:auto;background:#fff;border-left:1px solid #D1D7DC;box-sizing:border-box}
html.pf-dark .pfu-sidebar{background:#0F172A;border-left-color:#1E293B;color:#E5E7EB}
.pfu-side-head{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid #D1D7DC;position:sticky;top:0;background:inherit;z-index:2}
html.pf-dark .pfu-side-head{border-bottom-color:#1E293B}
.pfu-side-head b{font-size:17px}
.pfu-side-close{width:40px;height:40px;border:0;background:transparent;font-size:22px;cursor:pointer;color:inherit}
.pfu-beat{display:flex;gap:10px;width:100%;text-align:left;border:0;border-bottom:1px solid #E8E9EB;background:transparent;color:inherit;padding:12px 16px;cursor:pointer;box-sizing:border-box;font-size:15px;line-height:1.35}
html.pf-dark .pfu-beat{border-bottom-color:#1E293B}
.pfu-beat:hover{background:#F7F9FA}html.pf-dark .pfu-beat:hover{background:#1E293B}
.pfu-beat.pfu-active{background:#E8E9EB}html.pf-dark .pfu-beat.pfu-active{background:#1E293B}
.pfu-beat input{margin-top:3px;width:18px;height:18px;flex:0 0 auto;accent-color:#A435F0}
.pfu-beat small{display:block;color:#6A6F73;margin-top:3px;font-size:13px}
html.pf-dark .pfu-beat small{color:#94A3B8}
.pfu-side-res{display:block;padding:14px 16px;color:#5624D0;font-weight:700;text-decoration:none}
html.pf-dark .pfu-side-res{color:#C4B5FD}
/* Player stage: always landscape 16:9, never vertical, no inner scroll */
body.pf-udemy-v4 .lesson-main .studio{margin:0!important;padding:0!important;background:#000}
body.pf-udemy-v4 .lesson-main .player{position:relative!important;width:100%!important;aspect-ratio:16/9!important;max-height:calc(100vh - 56px)!important;background:#000!important;border:0!important;border-radius:0!important;overflow:hidden!important;margin:0 auto!important}
body.pf-udemy-v4 .lesson-main .studio-canvas{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;aspect-ratio:auto!important;min-height:0!important;max-height:none!important;padding:0!important;margin:0!important;background:#000!important;overflow:hidden!important;display:block!important}
body.pf-udemy-v4 .studio-scene-vis{position:absolute!important;left:0;top:0;width:980px!important;max-width:none!important;overflow:hidden!important;transform-origin:0 0;background:linear-gradient(160deg,#0B1F3D,#071426);color:#E5EDF7;padding:26px 34px;box-sizing:border-box}
body.pf-udemy-v4 .studio-scene-vis svg{width:100%!important;height:auto!important;display:block}
body.pf-udemy-v4 .studio-scene-vis .xml-panel,body.pf-udemy-v4 .studio-scene-vis .xml-caption{display:none!important}
body.pf-udemy-v4 .studio-scene-vis table{width:100%;border-collapse:collapse;font-size:17px}
body.pf-udemy-v4 .studio-scene-vis th{background:#14365E!important;color:#fff!important;text-align:left;padding:10px 12px}
body.pf-udemy-v4 .studio-scene-vis td{background:rgba(255,255,255,.06)!important;color:#E5EDF7!important;padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.14);vertical-align:top}
body.pf-udemy-v4 .studio-scene-vis tr.field-active td,body.pf-udemy-v4 .studio-scene-vis tr.beat-current td{background:#FEF3C7!important;color:#111827!important}
body.pf-udemy-v4 .studio-scene-vis tr.pfu-row-hidden{display:none!important}
body.pf-udemy-v4 .studio-play-overlay{position:absolute!important;inset:0!important;z-index:40!important;background:transparent!important;border:0!important;cursor:pointer;display:grid!important;place-items:center!important}
body.pf-udemy-v4 .studio-play-circle{width:76px;height:76px;border-radius:50%;background:rgba(28,29,31,.85);border:2px solid rgba(255,255,255,.85);display:grid;place-items:center}
body.pf-udemy-v4 .studio-play-label{display:none!important}
body.pf-udemy-v4 .pfu-side-arrow{position:absolute;top:50%;transform:translateY(-50%);z-index:45;width:44px;height:64px;border:0;background:#A435F0;color:#fff;font-size:28px;cursor:pointer;display:grid;place-items:center}
body.pf-udemy-v4 .pfu-prev{left:0;border-radius:0 6px 6px 0}
body.pf-udemy-v4 .pfu-next{right:0;border-radius:6px 0 0 6px}
/* Caption overlay (current sentence, synced) */
html body.pf-udemy-v4 .lesson-main .studio .player .studio-caption{position:absolute!important;left:50%!important;transform:translateX(-50%)!important;bottom:86px!important;z-index:42!important;width:max-content;max-width:min(92%,900px)!important;max-height:34%;overflow:hidden;margin:0!important;padding:8px 14px!important;background:rgba(0,0,0,.80)!important;border:0!important;border-radius:6px!important;color:#fff!important;font-size:clamp(13px,1.6vw,19px)!important;line-height:1.4!important;text-align:center!important;pointer-events:none!important}
html body.pf-udemy-v4 .lesson-main .studio .player .studio-caption b{color:#F5C542!important}
html body.pf-udemy-v4 .lesson-main .studio .player .studio-caption[data-captions="off"]{display:none!important}
body.pf-udemy-v4 .player .studio-loading,body.pf-udemy-v4 .player .studio-error{position:absolute!important;left:50%;top:18px;transform:translateX(-50%);z-index:70;background:rgba(0,0,0,.85);color:#fff;padding:10px 16px;border-radius:8px;margin:0}
/* Udemy control bar */
body.pf-udemy-v4 .player .playerbar{position:absolute!important;left:0!important;right:0!important;bottom:0!important;top:auto!important;z-index:60!important;padding:0 12px 6px!important;background:linear-gradient(to top,rgba(0,0,0,.92),rgba(0,0,0,.55) 70%,transparent)!important;box-sizing:border-box;opacity:1;transition:opacity .25s}
body.pf-udemy-v4 .player.pfu-hide-controls .playerbar,body.pf-udemy-v4 .player.pfu-hide-controls .pfu-side-arrow{opacity:0;pointer-events:none}
body.pf-udemy-v4 .player .studio-progress{position:relative;height:26px;display:flex;align-items:center}
body.pf-udemy-v4 .player .studio-progress input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:5px;border-radius:3px;background:linear-gradient(to right,#A435F0 var(--pfu-seek,0%),rgba(255,255,255,.45) var(--pfu-seek,0%));cursor:pointer;touch-action:none;margin:0}
body.pf-udemy-v4 .player .studio-progress input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;border-radius:50%;background:#A435F0;border:2px solid #fff}
body.pf-udemy-v4 .player .studio-progress input[type=range]::-moz-range-thumb{width:14px;height:14px;border-radius:50%;background:#A435F0;border:2px solid #fff}
body.pf-udemy-v4 .player .studio-markers{display:none!important}
body.pf-udemy-v4 .player .ctrl-row{display:flex!important;align-items:center;gap:2px;flex-wrap:nowrap;overflow:visible}
body.pf-udemy-v4 .player .ctrl-btn{width:44px;height:44px;min-width:44px;border:0;background:transparent;color:#fff;cursor:pointer;display:grid;place-items:center;padding:0;font-size:15px;font-weight:700}
body.pf-udemy-v4 .player .ctrl-btn:hover{background:rgba(255,255,255,.14);border-radius:6px}
body.pf-udemy-v4 .player .ctrl-time{color:#fff;font-size:14px;white-space:nowrap;padding:0 6px}
body.pf-udemy-v4 .player .player-stage,body.pf-udemy-v4 .player .ctrl-step{display:none!important}
body.pf-udemy-v4 .player .playerbar-spacer{flex:1}
body.pf-udemy-v4 .ctrl-popover{position:absolute;bottom:56px;right:8px;background:rgba(28,29,31,.96);border:1px solid #4B4C4F;border-radius:8px;padding:12px;z-index:80;min-width:230px;color:#fff}
body.pf-udemy-v4 .ctrl-popover .studio-btn{display:block;width:100%;text-align:left;background:transparent;border:0;color:#fff;padding:10px 8px;cursor:pointer;font-size:15px}
body.pf-udemy-v4 .pfu-speed-row{display:flex;gap:6px;flex-wrap:wrap;padding:8px}
body.pf-udemy-v4 .pfu-speed-row button{border:1px solid #6A6B6F;background:transparent;color:#fff;border-radius:6px;padding:8px 10px;cursor:pointer;min-height:40px}
body.pf-udemy-v4 .pfu-speed-row button.pfu-on{background:#A435F0;border-color:#A435F0}
/* Fullscreen: fill screen, stage letterboxed landscape, never vertical */
body.pf-udemy-v4 .player:fullscreen,body.pf-udemy-v4 .player.pf-pseudo-fullscreen{width:100%!important;height:100%!important;max-height:none!important;aspect-ratio:auto!important;background:#000!important}
body.pf-udemy-v4 .player.pf-pseudo-fullscreen{position:fixed!important;inset:0!important;width:100dvw!important;height:100dvh!important;z-index:2147483000!important}
body.pf-udemy-v4 .player:fullscreen .studio-canvas,body.pf-udemy-v4 .player.pf-pseudo-fullscreen .studio-canvas{width:min(100%,177.78vh)!important;height:min(100%,56.25vw)!important;left:50%!important;top:50%!important;transform:translate(-50%,-50%)}
/* Tabs + overview under player */
.pfu-tabs{display:flex;gap:26px;padding:0 24px;background:#fff;border-bottom:1px solid #D1D7DC;overflow-x:auto}
html.pf-dark .pfu-tabs{background:#0B1220;border-bottom-color:#1E293B}
.pfu-tabs button{border:0;background:transparent;padding:16px 2px;font-size:16px;cursor:pointer;color:inherit;white-space:nowrap;border-bottom:2px solid transparent}
.pfu-tabs button.pfu-tab-on{font-weight:800;border-bottom-color:#A435F0}
.pfu-overview{background:#fff;color:#1C1D1F;padding:8px 24px 24px;max-width:980px;box-sizing:border-box}
html.pf-dark .pfu-overview{background:#0B1220;color:#E5E7EB}
.pfu-overview .pf-group-img{display:none!important}
/* Three-dot semi-transparent overlay menu */
.pfu-menu{position:fixed;top:56px;right:0;z-index:960;width:min(340px,92vw);max-height:calc(100dvh - 56px);overflow-y:auto;background:rgba(28,29,31,.94);backdrop-filter:blur(10px);color:#fff;padding:10px;box-sizing:border-box;transform:translateX(105%);transition:transform .25s}
.pfu-menu.pfu-open{transform:none}
.pfu-menu button{display:flex;width:100%;align-items:center;justify-content:space-between;gap:10px;border:0;border-bottom:1px solid rgba(255,255,255,.14);background:transparent;color:#fff;padding:14px 10px;font-size:16px;cursor:pointer;text-align:left;min-height:48px}
.pfu-menu button:hover{background:rgba(255,255,255,.10)}
@media(max-width:900px){
 .pfu-layout{display:block}
 .pfu-sidebar{position:static;height:auto;max-height:none;border-left:0;border-top:1px solid #D1D7DC}
 .pfu-brand{font-size:15px}.pfu-progress span{display:none}
 body.pf-udemy-v4 .lesson-main .player{max-height:none!important}
 body.pf-udemy-v4 .player .ctrl-btn{width:40px;min-width:40px;height:44px}
 html body.pf-udemy-v4 .lesson-main .studio .player .studio-caption{position:absolute!important;left:50%!important;transform:translateX(-50%)!important;bottom:86px!important;z-index:42!important;width:max-content;max-width:min(92%,900px)!important;max-height:34%;overflow:hidden;margin:0!important;padding:8px 14px!important;background:rgba(0,0,0,.80)!important;border:0!important;border-radius:6px!important;color:#fff!important;font-size:clamp(13px,1.6vw,19px)!important;line-height:1.4!important;text-align:center!important;pointer-events:none!important}
 .pfu-tabs{gap:18px;padding:0 16px}.pfu-overview{padding:8px 16px 20px}
}
@media(max-width:520px){
 .pfu-top-title{font-size:14px}.pfu-brand{display:none}.pfu-top-sep{display:none}
 body.pf-udemy-v4 .player .ctrl-time{font-size:12px;padding:0 2px}
 body.pf-udemy-v4 .pfu-side-arrow{width:36px;height:52px}
}
body.pf-udemy-v4 .pfu-tabs{display:flex!important}
body.pf-udemy-v4 .pfu-overview{display:block!important}
body.pf-udemy-v4 .pfu-layout{display:grid!important}
@media(max-width:900px){body.pf-udemy-v4 .pfu-layout{display:block!important}}
html body.pf-udemy-v4 .lesson-main .studio>.pfu-tabs{display:flex!important}
html body.pf-udemy-v4 .lesson-main .studio>.pfu-overview{display:block!important}
html body.pf-udemy-v4 .lesson-main .pfu-layout .pfu-maincol .studio>.pfu-tabs{display:flex!important}
html body.pf-udemy-v4 .lesson-main .pfu-layout .pfu-maincol .studio>.pfu-overview{display:block!important}
"""
JS=r"""/* PLAYER UDEMY V4 (16 Dec 2026): Udemy whole-page player, all lessons.
   Animated beats (original scene visuals, scale-to-fit, no inner scroll),
   synced caption sentence, course-content sidebar, tabs, three-dot
   semi-transparent overlay menu, purple seek bar, fullscreen incl.
   iPhone pseudo-fullscreen, mobile play opens fullscreen landscape.
   Paid gating untouched: all play/seek goes through studio functions. */
(function(){
  'use strict';
  function fmt(s){s=Math.max(0,Math.round(s||0));var m=Math.floor(s/60),r=s%60;return m+':'+(r<10?'0':'')+r;}
  function el(tag,cls,html){var e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e;}
  function beatsOf(id){
    var out=[],st=window.PA_STUDIOS&&PA_STUDIOS[id];
    if(st&&st.data&&st.data.scenes&&st.data.scenes[0]&&(st.data.scenes[0].beats||[]).length){
      var bs=st.data.scenes[0].beats,dur=st.total||st.data.scenes[0].duration_sec||0;
      bs.forEach(function(b,i){out.push({t:b.t0||0,t1:(i+1<bs.length?bs[i+1].t0:dur),title:b.title||b.note||('Point '+(i+1))});});
      return out;
    }
    document.querySelectorAll('#pf-beats-'+id+' .pf-beat').forEach(function(li){
      var t=li.querySelector('.pf-beat-title');
      out.push({t:parseFloat(li.getAttribute('data-t0')||li.getAttribute('data-pf-seek'))||0,
                t1:parseFloat(li.getAttribute('data-t1'))||0,
                title:t?t.textContent.trim():'Lesson point'});
    });
    return out;
  }
  function seekPlay(id,t){
    var st=window.PA_STUDIOS&&PA_STUDIOS[id];
    if(!st)return; /* gated / not initialised: never bypass */
    if(typeof studioSeekVirtual==='function'&&st.total)studioSeekVirtual(id,Math.max(0,Math.min(999,t/st.total*1000)));
    var a=st.audio,tries=0;
    var iv=setInterval(function(){
      tries++;if(tries>30){clearInterval(iv);return;}
      if(Math.abs(a.currentTime-t)<=2.5||a.currentTime>t+2.5){
        clearInterval(iv);if(a.paused&&typeof studioTogglePlay==='function')studioTogglePlay(id);
      }
    },400);
  }
  function enterFullscreen(player){
    if(document.fullscreenElement||player.classList.contains('pf-pseudo-fullscreen'))return;
    var req=player.requestFullscreen||player.webkitRequestFullscreen;
    function pseudo(){player.classList.add('pf-pseudo-fullscreen');document.body.style.overflow='hidden';fitAll();}
    if(req){
      try{
        var p=req.call(player);
        if(p&&p.catch)p.catch(pseudo);
        setTimeout(function(){if(!document.fullscreenElement)pseudo();},600);
      }catch(e){pseudo();}
    }else pseudo();
    try{if(screen.orientation&&screen.orientation.lock)screen.orientation.lock('landscape').catch(function(){});}catch(e){}
  }
  function exitFullscreen(player){
    if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen();
    player.classList.remove('pf-pseudo-fullscreen');document.body.style.overflow='';
    try{if(screen.orientation&&screen.orientation.unlock)screen.orientation.unlock();}catch(e){}
    setTimeout(fitAll,80);
  }
  /* Override fullscreen: iPhone Safari has no div fullscreen API. */
  window.studioFullscreen=function(sampleId){
    var root=document.getElementById('studio-'+sampleId);
    var player=root?root.querySelector('.player'):null;if(!player)return;
    if(document.fullscreenElement||player.classList.contains('pf-pseudo-fullscreen'))exitFullscreen(player);
    else enterFullscreen(player);
  };

  /* Blob seek: audio hosts ignore Range, so a seek past the buffered
     frontier resets to 0. Fetch the file once, swap to a seekable blob
     only on seek (never mid-playback), then land on the target. */
  var origSeekAudio=window.studioSeekAudio,blobCache={};
  function ensureBlob(id){
    if(blobCache[id])return blobCache[id];
    var st=window.PA_STUDIOS&&PA_STUDIOS[id];if(!st)return Promise.reject(new Error('no studio'));
    var url=st.audio.currentSrc||st.audio.src;
    blobCache[id]=fetch(url).then(function(r){if(!r.ok)throw new Error('audio fetch '+r.status);return r.blob();})
      .then(function(b){return URL.createObjectURL(b);});
    return blobCache[id];
  }
  window.studioSeekAudio=function(sampleId,t){
    var st=window.PA_STUDIOS&&PA_STUDIOS[sampleId];
    if(!st||!isFinite(t)){if(origSeekAudio)origSeekAudio(sampleId,t);return;}
    var a=st.audio;
    st.pendingSeek=t;
    if(typeof studioRefresh==='function')studioRefresh(sampleId,t);
    var buffered=false;
    try{for(var i=0;i<a.buffered.length;i++){if(t>=a.buffered.start(i)&&t<=a.buffered.end(i))buffered=true;}}catch(e){}
    if(String(a.currentSrc||'').indexOf('blob:')===0){ /* buffered claim lies on no-Range hosts: direct seek resets to 0, always blob-swap first */
      try{a.currentTime=t;}catch(e){}
      setTimeout(function(){if(Math.abs(a.currentTime-t)<=2)st.pendingSeek=null;},600);
      return;
    }
    var wantPlay=!a.paused,rate=a.playbackRate,vol=a.volume,muted=a.muted;
    ensureBlob(sampleId).then(function(blobUrl){
      if(String(a.currentSrc||'').indexOf('blob:')!==0){
        a.src=blobUrl;a.playbackRate=rate;a.volume=vol;a.muted=muted;
      }
      var land=function(){
        try{a.currentTime=t;}catch(e){}
        st.pendingSeek=null;
        if(typeof studioRefresh==='function')studioRefresh(sampleId,t);
        if(wantPlay){var p=a.play();if(p&&p.catch)p.catch(function(){});}
      };
      if(a.readyState>=1)land();
      else a.addEventListener('loadedmetadata',land,{once:true});
    }).catch(function(){st.pendingSeek=null;if(origSeekAudio)origSeekAudio(sampleId,t);});
  };
  /* Rescale beat timings to the actual narration length when the
     regenerated voice is longer/shorter than the scene metadata, so
     visuals, captions and sidebar stay in sync with the audio. */
  function rescaleBeats(id){
    var st=window.PA_STUDIOS&&PA_STUDIOS[id];if(!st||st.__pfuRescaled)return;
    var scene=st.data.scenes[st.scene];if(!scene)return;
    var dur=st.audio.duration;
    if(!isFinite(dur)||!dur||!scene.duration_sec)return;
    var ratio=dur/scene.duration_sec;
    if(Math.abs(ratio-1)<0.05){st.__pfuRescaled=true;return;}
    (scene.beats||[]).forEach(function(b){if(b.t0!=null)b.t0*=ratio;if(b.t1!=null)b.t1*=ratio;});
    scene.duration_sec=dur;st.total=dur;st.starts=[0];st.__pfuRescaled=true;
    if(typeof studioRefresh==='function')studioRefresh(id,st.audio.currentTime||0);
  }
  var fitters=[];
  function fitAll(){fitters.forEach(function(f){try{f();}catch(e){}});}
  window.addEventListener('resize',fitAll);
  document.addEventListener('fullscreenchange',function(){setTimeout(fitAll,80);});

  function build(root){
    if(root.dataset.pfuV4)return;
    var id=(root.id||'').replace(/^studio-/,'');if(!id)return;
    var player=root.querySelector('.player'),canvas=root.querySelector('.studio-canvas');
    var main=document.querySelector('.lesson-main');if(!player||!canvas||!main)return;
    root.dataset.pfuV4='1';
    document.body.classList.remove('pf-player-pilot10');
    document.body.classList.add('pf-udemy-v4');
    /* Remove pilot static slide + pilot menu (the one-slide defect). */
    canvas.querySelectorAll('.pf-sync-card,.pf-udemy-top,.pf-udemy-menu').forEach(function(n){n.remove();});
    var h1=main.querySelector('h1');
    var title=h1?h1.textContent.trim():'Lesson';
    var audio=document.getElementById('studio-audio-'+id);
    var beats=beatsOf(id);
    var total=(window.PA_STUDIOS&&PA_STUDIOS[id]&&PA_STUDIOS[id].total)||(beats.length?beats[beats.length-1].t1:0);

    /* Top black bar */
    var top=el('div','pfu-topbar');
    top.innerHTML='<a class="pfu-brand" href="../">Payments <span>Training Hub</span></a><span class="pfu-top-sep"></span>';
    var tt=el('div','pfu-top-title');tt.textContent=title;top.appendChild(tt);
    var prog=el('div','pfu-progress','<span>Your progress</span>');
    var ring=el('span','pfu-progress-ring','<i>0%</i>');prog.appendChild(ring);top.appendChild(prog);
    var dots=el('button','pfu-dots','<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="5" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="19" r="2" fill="currentColor"/></svg>');
    dots.type='button';dots.setAttribute('aria-label','Lesson menu');dots.setAttribute('aria-expanded','false');
    top.appendChild(dots);
    document.body.insertBefore(top,document.body.firstChild);

    var preNodes=[];for(var pn=main.firstChild;pn&&pn!==root;pn=pn.nextSibling){if(pn.nodeType===1)preNodes.push(pn);}
    /* Layout: player column + course-content sidebar */
    var layout=el('div','pfu-layout'),maincol=el('div','pfu-maincol');
    main.insertBefore(layout,main.firstChild);
    layout.appendChild(maincol);
    maincol.appendChild(root);
    var sidebar=el('aside','pfu-sidebar');sidebar.setAttribute('aria-label','Course content');
    var sideHead=el('div','pfu-side-head','<b>Course content</b>');
    var sideClose=el('button','pfu-side-close','&times;');sideClose.type='button';
    sideClose.setAttribute('aria-label','Close course content');
    sideClose.addEventListener('click',function(){layout.classList.add('pfu-sidebar-closed');setTimeout(fitAll,60);});
    sideHead.appendChild(sideClose);sidebar.appendChild(sideHead);
    var beatBtns=[];
    beats.forEach(function(b,i){
      var btn=el('button','pfu-beat');btn.type='button';btn.dataset.t=b.t;
      var cb=document.createElement('input');cb.type='checkbox';cb.disabled=true;
      cb.setAttribute('aria-label','Point '+(i+1)+' completed');
      var tx=el('span');tx.textContent=(i+1)+'. '+b.title;
      var dur=b.t1>b.t?Math.max(1,Math.round((b.t1-b.t)/60)):0;
      var sm=el('small');sm.textContent='▶ '+(dur?dur+'min':fmt(b.t));
      tx.appendChild(sm);btn.appendChild(cb);btn.appendChild(tx);
      btn.addEventListener('click',function(){seekPlay(id,b.t);});
      sidebar.appendChild(btn);beatBtns.push(btn);
    });
    var res=el('a','pfu-side-res','Resources');res.href='#pf-sources-'+id;
    sidebar.appendChild(res);
    layout.appendChild(sidebar);

    /* Tabs + overview (pre-player content moves below player) */
    var tabs=el('div','pfu-tabs');tabs.setAttribute('role','tablist');
    var overview=el('div','pfu-overview');
    [['Overview',function(){overview.scrollIntoView({behavior:'smooth'});}],
     ['Transcript',function(){if(typeof studioOpenTranscript==='function')studioOpenTranscript(id);}],
     ['Notes',function(){if(typeof pfToggleNote==='function')pfToggleNote(id);}],
     ['Resources',function(){var s=document.getElementById('pf-sources-'+id);if(s)s.scrollIntoView({behavior:'smooth'});}]
    ].forEach(function(spec,i){
      var b=el('button',i===0?'pfu-tab-on':'');b.type='button';b.textContent=spec[0];
      b.addEventListener('click',function(){
        tabs.querySelectorAll('button').forEach(function(x){x.classList.remove('pfu-tab-on');});
        b.classList.add('pfu-tab-on');spec[1]();
      });
      tabs.appendChild(b);
    });
    player.insertAdjacentElement('afterend',overview);player.insertAdjacentElement('afterend',tabs);
    /* Move everything that was above the player (title, agenda, beats)
       into Overview, in original order. */
    preNodes.forEach(function(n){
      if(n.classList.contains('pf-player-card')||n.classList.contains('pf-tab-card')||n.classList.contains('pf-topbar-card'))return;
      overview.appendChild(n);
    });

    /* Caption + loading/error inside player */
    ['studio-caption-','studio-loading-','studio-error-'].forEach(function(p){
      var n=document.getElementById(p+id);if(n)player.appendChild(n);
    });
    /* Prev / next point arrows (Udemy purple side buttons) */
    function curBeat(){var t=audio?audio.currentTime:0,c=0;beats.forEach(function(b,i){if(t>=b.t)c=i;});return c;}
    var prev=el('button','pfu-side-arrow pfu-prev','‹');prev.type='button';prev.setAttribute('aria-label','Previous point');
    var next=el('button','pfu-side-arrow pfu-next','›');next.type='button';next.setAttribute('aria-label','Next point');
    prev.addEventListener('click',function(ev){ev.stopPropagation();var c=Math.max(0,curBeat()-1);seekPlay(id,beats[c]?beats[c].t:0);});
    next.addEventListener('click',function(ev){ev.stopPropagation();var c=Math.min(beats.length-1,curBeat()+1);seekPlay(id,beats[c]?beats[c].t:0);});
    player.appendChild(prev);player.appendChild(next);

    /* Control order: play, -10, speed, +10, time, transcript, spacer,
       mute/volume, settings, fullscreen, course content */
    var bar=player.querySelector('.playerbar'),row=bar?bar.querySelector('.ctrl-row'):null;
    if(row){
      var kids=Array.prototype.slice.call(row.children);
      function pick(pred){for(var i=0;i<kids.length;i++){if(pred(kids[i]))return kids[i];}return null;}
      var playB=pick(function(k){return k.id==='studio-play-'+id;});
      var muteB=pick(function(k){return k.id==='studio-mute-'+id;});
      var backB=pick(function(k){return (k.getAttribute('aria-label')||'').indexOf('Back 10')===0;});
      var fwdB=pick(function(k){return (k.getAttribute('aria-label')||'').indexOf('Forward 10')===0;});
      var timeS=pick(function(k){return k.classList&&k.classList.contains('ctrl-time');});
      var speedB=pick(function(k){return k.id==='studio-speedbtn-'+id;});
      var setW=pick(function(k){return k.classList&&k.classList.contains('ctrl-settings-wrap');});
      var fsB=pick(function(k){return k.getAttribute('aria-label')==='Fullscreen';});
      var spacer=pick(function(k){return k.classList&&k.classList.contains('playerbar-spacer');});
      var trB=el('button','ctrl-btn','<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>');
      trB.type='button';trB.setAttribute('aria-label','Transcript');trB.title='Transcript';
      trB.addEventListener('click',function(){if(typeof studioOpenTranscript==='function')studioOpenTranscript(id);});
      var ccB=el('button','ctrl-btn','<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M15 3v18" stroke="currentColor" stroke-width="2"/></svg>');
      ccB.type='button';ccB.setAttribute('aria-label','Course content');ccB.title='Course content';
      ccB.addEventListener('click',function(){layout.classList.toggle('pfu-sidebar-closed');setTimeout(fitAll,60);});
      [playB,backB,speedB,fwdB,timeS,trB,spacer,muteB,setW,fsB,ccB].forEach(function(k){if(k)row.appendChild(k);});
      /* Speed options inside settings popover */
      var pop=document.getElementById('studio-settings-'+id);
      if(pop&&!pop.querySelector('.pfu-speed-row')){
        var sr=el('div','pfu-speed-row');
        [0.75,1,1.25,1.5,2].forEach(function(v){
          var b=el('button','',v+'x');b.type='button';
          b.addEventListener('click',function(){
            if(typeof studioSetSpeed==='function')studioSetSpeed(id,v);
            sr.querySelectorAll('button').forEach(function(x){x.classList.toggle('pfu-on',x===b);});
          });
          if(v===1)b.classList.add('pfu-on');
          sr.appendChild(b);
        });
        pop.insertBefore(sr,pop.firstChild);
      }
    }

    /* Three-dot semi-transparent overlay menu */
    var menu=el('aside','pfu-menu');menu.setAttribute('aria-label','Lesson menu');
    function menuItem(label,fn){
      var b=el('button');b.type='button';
      var s=el('span');s.textContent=label;b.appendChild(s);
      b.addEventListener('click',function(){setMenu(false);fn(b);});
      menu.appendChild(b);return b;
    }
    var playItem=menuItem('Play',function(){if(typeof studioTogglePlay==='function')studioTogglePlay(id);});
    menuItem('Restart lesson',function(){seekPlay(id,0);});
    menuItem('Course content',function(){layout.classList.remove('pfu-sidebar-closed');setTimeout(fitAll,60);});
    menuItem('Transcript',function(){if(typeof studioOpenTranscript==='function')studioOpenTranscript(id);});
    menuItem('Captions on/off',function(){if(typeof studioToggleCaptions==='function')studioToggleCaptions(id);});
    menuItem('Playback speed',function(){if(typeof studioCycleSpeed==='function')studioCycleSpeed(id);});
    menuItem('Add a note',function(){if(typeof pfToggleNote==='function')pfToggleNote(id);});
    menuItem('Resources',function(){var s=document.getElementById('pf-sources-'+id);if(s)s.scrollIntoView({behavior:'smooth'});});
    menuItem('Fullscreen',function(){window.studioFullscreen(id);});
    document.body.appendChild(menu);
    function setMenu(on){menu.classList.toggle('pfu-open',!!on);dots.setAttribute('aria-expanded',on?'true':'false');}
    dots.addEventListener('click',function(ev){ev.stopPropagation();setMenu(!menu.classList.contains('pfu-open'));});
    document.addEventListener('click',function(ev){if(!menu.contains(ev.target))setMenu(false);});
    document.addEventListener('keydown',function(ev){
      if(ev.key==='Escape'){setMenu(false);if(player.classList.contains('pf-pseudo-fullscreen'))exitFullscreen(player);}
      var tag=(ev.target&&ev.target.tagName)||'';
      if(/INPUT|TEXTAREA|SELECT/.test(tag))return;
      if(ev.key===' '||ev.key==='k'){ev.preventDefault();if(typeof studioTogglePlay==='function')studioTogglePlay(id);}
      else if(ev.key==='ArrowRight'&&typeof studioSkip==='function')studioSkip(id,10);
      else if(ev.key==='ArrowLeft'&&typeof studioSkip==='function')studioSkip(id,-10);
      else if(ev.key==='f')window.studioFullscreen(id);
      else if(ev.key==='m'&&typeof studioToggleMute==='function')studioToggleMute(id);
    });

    /* Scale-to-fit animated stage + table row window */
    var vis=canvas.querySelector('.studio-scene-vis');
    function fit(){
      if(!vis)return;
      var cw=canvas.clientWidth,ch=canvas.clientHeight;if(!cw||!ch)return;
      vis.style.transform='none';
      var vw=980,vh=vis.scrollHeight||vis.offsetHeight||506;
      var scale=Math.min(cw/vw,ch/vh);
      var x=(cw-vw*scale)/2,y=(ch-vh*scale)/2;
      vis.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')';
    }
    fitters.push(fit);
    function rowWindow(){
      if(!vis)return;
      var rows=vis.querySelectorAll('table tbody tr[data-beat]');
      if(rows.length<=7)return;
      var c=curBeat(),maxB=0;
      rows.forEach(function(r){maxB=Math.max(maxB,parseInt(r.getAttribute('data-beat'),10)||0);});
      var last=Math.max(1,beats.length-1);
      rows.forEach(function(r){
        var k=parseInt(r.getAttribute('data-beat'),10)||0;
        var th=maxB>last?Math.ceil(k*last/maxB):k;
        r.classList.toggle('pfu-row-hidden',th<c-1||th>c+1);
      });
    }
    /* Controls auto-hide while playing; tap/move shows */
    var hideT=null;
    function showControls(){
      player.classList.remove('pfu-hide-controls');
      if(hideT)clearTimeout(hideT);
      if(audio&&!audio.paused)hideT=setTimeout(function(){
        var pop=document.getElementById('studio-settings-'+id);
        if(pop&&pop.style.display==='block')return;
        player.classList.add('pfu-hide-controls');
      },3000);
    }
    ['mousemove','touchstart','click'].forEach(function(ev){player.addEventListener(ev,showControls,{passive:true});});

    /* Mobile: first play opens fullscreen landscape (Udemy app behaviour) */
    var overlay=canvas.querySelector('.studio-play-overlay');
    if(overlay)overlay.addEventListener('click',function(){
      if(window.matchMedia&&window.matchMedia('(max-width:900px)').matches&&audio&&audio.paused){
        enterFullscreen(player);
      }
    },true);


    /* Caption: show the current sentence only, not the whole paragraph. */
    function shortenCaption(){
      var cap=document.getElementById('studio-caption-'+id);if(!cap)return;
      var full=cap.dataset.pfuFull||'';
      var text=cap.textContent||'';
      if(text.length>60&&text!==cap.dataset.pfuShort){full=text;cap.dataset.pfuFull=full;}
      if(!full||full.length<=190)return;
      var m=full.match(/^([^:]{2,60}:)\s*([\s\S]*)$/);
      var head=m?m[1]+' ':'',body=m?m[2]:full;
      var sents=body.match(/[^.!?]+[.!?]+["']?\s*/g)||[body];
      if(sents.length<2)return;
      var t=audio?audio.currentTime:0,c=curBeat(),b=beats[c]||{t:0,t1:total};
      var frac=b.t1>b.t?Math.max(0,Math.min(0.999,(t-b.t)/(b.t1-b.t))):0;
      var sent=sents[Math.floor(frac*sents.length)].trim();
      var short=head+sent;
      if(cap.dataset.pfuShort!==short){
        cap.dataset.pfuShort=short;
        cap.innerHTML='';var bb=document.createElement('b');bb.textContent=head;
        cap.appendChild(bb);cap.appendChild(document.createTextNode(sent));
      }
    }
    var slider=document.getElementById('studio-slider-'+id);
    function sync(){
      var t=audio?audio.currentTime:0,c=curBeat();
      beatBtns.forEach(function(b,i){
        b.classList.toggle('pfu-active',i===c);
        var cb=b.querySelector('input');if(cb)cb.checked=i<c;
      });
      var pct=total?Math.min(100,Math.round(t/total*100)):0;
      ring.style.setProperty('--pfu-p',pct+'%');
      var ri=ring.querySelector('i');if(ri)ri.textContent=pct+'%';
      if(slider)slider.style.setProperty('--pfu-seek',(total?t/total*100:0)+'%');
      playItem.querySelector('span').textContent=(audio&&!audio.paused)?'Pause':'Play';
      rowWindow();fit();shortenCaption();
    }
    if(audio){
      audio.addEventListener('timeupdate',sync);
      audio.addEventListener('play',function(){sync();showControls();});
      audio.addEventListener('pause',function(){sync();player.classList.remove('pfu-hide-controls');});
      audio.addEventListener('seeked',sync);
      audio.addEventListener('loadedmetadata',function(){rescaleBeats(id);beats=beatsOf(id);sync();});
    }
    if(slider)slider.addEventListener('input',function(){
      slider.style.setProperty('--pfu-seek',(parseFloat(slider.value)/10)+'%');
    });
    sync();fit();
    if(!location.hash){window.scrollTo(0,0);setTimeout(function(){window.scrollTo(0,0);},350);}
    setInterval(function(){canvas.querySelectorAll('.pf-sync-card,.pf-udemy-top,.pf-udemy-menu').forEach(function(n){n.remove();});document.body.classList.remove('pf-player-pilot10');},1500);
    [300,1000,2500].forEach(function(ms){setTimeout(function(){sync();fit();},ms);});
  }
  function initAll(){
    document.querySelectorAll('.lesson-main .studio[id^="studio-"]').forEach(build);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initAll);
  else initAll();
  [500,1500,3500].forEach(function(ms){setTimeout(initAll,ms);});
})();
"""
def strip_pilot(s):
    i=s.find("/* PLAYER UDEMY PILOT10")
    return s[:i].rstrip()+"\n" if i>=0 else s
for f in ("assets/pf-theme.css","assets/studio.css"):
    p=os.path.join(ROOT,f);s=strip_pilot(open(p,encoding="utf-8").read())
    if "PLAYER UDEMY V4" not in s:s=s.rstrip()+"\n\n"+CSS.strip()+"\n"
    open(p,"w",encoding="utf-8").write(s);print("css",f)
p=os.path.join(ROOT,"assets/studio.js");s=strip_pilot(open(p,encoding="utf-8").read())
if "PLAYER UDEMY V4" not in s:s=s.rstrip()+"\n\n"+JS.strip()+"\n"
open(p,"w",encoding="utf-8").write(s);print("js assets/studio.js")
n=0
for p in sorted(glob.glob(os.path.join(ROOT,"lessons","*.html"))):
    s=open(p,encoding="utf-8").read()
    if "studio-studio-" not in s:continue
    s2=re.sub(r"(assets/(?:pf-theme\.css|studio\.css|studio\.js)\?v=)[^\"']+",r"\g<1>"+VERSION,s)
    s2=s2.replace("pf-player-pilot10 ","").replace(' class="pf-player-pilot10"',"")
    if "pf-udemy-v4" not in s2.split("<body",1)[1][:300]:
        if '<body class="' in s2:s2=s2.replace('<body class="','<body class="pf-udemy-v4 ',1)
        elif "<body>" in s2:s2=s2.replace("<body>",'<body class="pf-udemy-v4">',1)
    if s2!=s:open(p,"w",encoding="utf-8").write(s2)
    assert s2.count(VERSION)>=3,p
    n+=1
print("UDEMY V4 DONE",n,"lessons",VERSION)
