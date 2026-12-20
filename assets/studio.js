

/* ===== Visual Learning Engine: audio-driven synchronisation ===== */
/* The audio element currentTime is the ONLY source of truth. No timers. */
/* Beat timestamps are ESTIMATED (proportional allocation of narration */
/* text against the real audio duration). Never claimed as precise. */
var PA_STUDIO_DATA = {};
var PA_STUDIOS = {};
/* Lock-first gating (17 Nov 2026): samples whose init the lesson gate
   held back because the page's lesson starts locked. studioInit
   records them here instead of initialising; studioStartPending runs
   them once the entitlement check resolves to access. */
var PA_STUDIO_PENDING = {};
/* Audio failover (10 Nov 2026): the mirror audio host. ONE constant, in
   this one place, so the fallback URL changes in a single spot if the
   mirror host moves. The player tries the primary audio URL first; on a
   load error or an 8-second load timeout it switches the audio source to
   AUDIO_FALLBACK_HOST + '/audio/<lesson>.mp3' and retries automatically.
   Only when both hosts fail does the error box appear. */
var AUDIO_FALLBACK_HOST = 'https://paymentforge-audio-backup.pages.dev';
var AUDIO_LOAD_TIMEOUT_MS = 8000;
/* Detailed explanations render as separate paragraphs, never one wall
   of text (website parity, item 6, 12 Nov 2026). These mirrors follow
   the same rules as the Python helpers in studio_html: the source
   paragraphs array when it is exactly the transcript, else blank lines,
   else sentence boundaries grouped into paragraphs of three to five
   sentences. Wording is never changed. No lookbehind regex: older
   Safari would reject the whole script block on a syntax error. */
var PARA_ABBREV = {mr:1, mrs:1, ms:1, dr:1, st:1, vs:1, etc:1, no:1, fig:1, approx:1, dept:1, est:1, jr:1, sr:1, prof:1, capt:1, lt:1, col:1, gen:1, sgt:1};
function studioEscHtml(s){
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function studioNormWs(s){
  return String(s == null ? '' : s).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
}
function studioSplitSentences(text){
  var norm = studioNormWs(text);
  if(!norm) return [];
  var parts = [];
  var start = 0;
  for(var i = 0; i < norm.length; i++){
    var ch = norm.charAt(i);
    if(ch !== '.' && ch !== '!' && ch !== '?') continue;
    var j = i + 1;
    if(j < norm.length && (norm.charAt(j) === '"' || norm.charAt(j) === "'" || norm.charAt(j) === ')' || norm.charAt(j) === ']')) j++;
    if(j < norm.length && norm.charAt(j) === ' '){
      parts.push(norm.substring(start, j).replace(/^\s+|\s+$/g, ''));
      start = j + 1;
      i = j;
    }
  }
  var tail = norm.substring(start).replace(/^\s+|\s+$/g, '');
  if(tail) parts.push(tail);
  var out = [];
  for(var k = 0; k < parts.length; k++){
    var part = parts[k];
    if(!part) continue;
    if(out.length){
      var prev = out[out.length - 1];
      var m = prev.match(/([A-Za-z]+)\.["')\]]?$/);
      if(m && (m[1].length === 1 || PARA_ABBREV[m[1].toLowerCase()])){
        out[out.length - 1] = prev + ' ' + part;
        continue;
      }
    }
    out.push(part);
  }
  return out;
}
function studioGroupSentences(sentences){
  var paras = [];
  var cur = [];
  var curLen = 0;
  for(var i = 0; i < sentences.length; i++){
    var s = sentences[i];
    if(cur.length && (cur.length >= 5 || (cur.length >= 3 && curLen >= 500))){
      paras.push(cur.join(' '));
      cur = [];
      curLen = 0;
    }
    cur.push(s);
    curLen += s.length + 1;
  }
  if(cur.length) paras.push(cur.join(' '));
  return paras;
}
function studioSplitTextParagraphs(text){
  var raw = (text == null ? '' : String(text));
  if(!studioNormWs(raw)) return [];
  var chunks = raw.split(/\n\s*\n/);
  var paras = [];
  for(var i = 0; i < chunks.length; i++){
    var sents = studioSplitSentences(chunks[i]);
    if(sents.length) paras = paras.concat(studioGroupSentences(sents));
  }
  if(!paras.length) paras = [studioNormWs(raw)];
  return paras;
}
function studioTranscriptParagraphs(transcript, paragraphs){
  var items = [];
  if(paragraphs){
    for(var i = 0; i < paragraphs.length; i++){
      var p = studioNormWs(paragraphs[i]);
      if(p) items.push(p);
    }
  }
  if(items.length && studioNormWs(transcript) === studioNormWs(items.join(' '))) return items;
  return studioSplitTextParagraphs(transcript);
}
function studioParagraphsHtml(text){
  var paras = studioSplitTextParagraphs(text);
  var html = '';
  for(var i = 0; i < paras.length; i++){ html += '<p>' + studioEscHtml(paras[i]) + '</p>'; }
  return html;
}
function studioInit(sampleId){
  if(PA_STUDIOS[sampleId]) return;
  /* Lock-first gating (17 Nov 2026): bundles.js runs before this file
     and marks the sample of a lesson that starts locked in
     PA_GATE_EARLY_LOCKED. Do not initialise at all: no state, no
     listeners, no scene load, no autoplay flag, no background fetch,
     no audio source. The gate calls studioStartPending() when the
     entitlement check resolves to access. */
  if(typeof window.PA_GATE_EARLY_LOCKED === 'object' && window.PA_GATE_EARLY_LOCKED &&
     window.PA_GATE_EARLY_LOCKED[sampleId]){
    PA_STUDIO_PENDING[sampleId] = true;
    return;
  }
  var data = PA_STUDIO_DATA[sampleId];
  var root = document.getElementById('studio-' + sampleId);
  if(!root || !data){ studioShowError(sampleId, 'This lesson player could not start: the lesson data is missing. Try reloading the page.'); return; }
  var audio = document.getElementById('studio-audio-' + sampleId);
  if(!audio){ studioShowError(sampleId, 'This lesson player could not start: the narration audio is missing. Try reloading the page.'); return; }
  if(audio.__studioBound) return; /* handlers registered once only */
  audio.__studioBound = sampleId;
  var st = {data: data, audio: audio, scene: 0, beat: -1, captions: false,
            total: 0, starts: [], doneScenes: {}, seenStages: {}, endTimer: null,
            wantAutoplay: (function(){try{return localStorage.getItem('pth-autoplay-next')!=='0';}catch(e){return true;}})(), userStopped: false, autoplayDone: false, visualTimer: null, visualT: 0, visualMode: false,
            audioProgressAt: 0, audioLoadKicked: false, pendingSeek: null,
            seekFrom: 0, seekVerifyTimer: null, seekGateTimer: null,
            seekGateActive: false, seekGateMuted: false,
            seekGateSavedMuted: false, seekGateWantPaused: false,
            blobSeq: 0, blobUrl: null, blobFile: null, blobFetching: null};
  var t = 0;
  data.scenes.forEach(function(s){ st.starts.push(t); t += s.duration_sec; });
  st.total = t;
  PA_STUDIOS[sampleId] = st;
  /* Restore the persisted mute choice (set by the player mute button on
     this or an earlier lesson) before the first scene loads, so a reload
     or an auto-advance to the next lesson does not turn the sound back
     on. studioLoadScene applies the global below. */
  try {
    var savedMute = sessionStorage.getItem('pa-sound-muted');
    if(savedMute !== null && typeof soundMuted !== 'undefined') soundMuted = (savedMute === '1');
  } catch(e){}
  audio.addEventListener('timeupdate', function(){ studioRefresh(sampleId); });
  audio.addEventListener('timeupdate', function(){
    /* Fix round 3: advancing playback is proof of life. The error box
       can be shown by a stale failure signal after loadeddata and
       canplay already fired, so those hide paths never run again and
       the box stays up while the narration plays. Only a moving
       playhead proves the error stale. A genuinely dead source never
       advances currentTime, so this cannot hide a real failure. */
    if(st.audioFailed && !audio.paused && audio.readyState >= 2 && audio.currentTime > 0){
      st.audioFailed = false;
      studioHideError(sampleId);
    }
  });
  audio.addEventListener('ended', function(){ studioSceneEnded(sampleId); });
  audio.addEventListener('play', function(){
    document.querySelectorAll('audio').forEach(function(other){
      if(other !== audio && !other.paused){ other.pause(); try { other.currentTime = 0; } catch(e){} }
    });
    st.autoplayDone = true; studioSetPlayLabel(sampleId); studioDisarmAutoplayRetry(sampleId);
  });
  audio.addEventListener('pause', function(){ studioSetPlayLabel(sampleId); studioStopVisual(sampleId); });
  /* First-play buffering: show a loading state until the audio can
     actually play, so a slow connection does not look like a dead
     player. 'waiting' covers stalls mid-lesson; 'playing' is the proof
     sound started, so it hides the loading state and forces a caption
     refresh from the real audio position. */
  audio.addEventListener('waiting', function(){ studioShowLoading(sampleId, true); });
  audio.addEventListener('canplay', function(){ studioShowLoading(sampleId, false); });
  audio.addEventListener('playing', function(){ studioShowLoading(sampleId, false); studioRefresh(sampleId); studioSetPlayLabel(sampleId); });
  /* Audio failover (10 Nov 2026): a load error, or no playable data
     within AUDIO_LOAD_TIMEOUT_MS, switches the source to the mirror host
     automatically. 'loadeddata'/'canplay' from either host clears the
     timer, so a working clip never trips the failover. */
  audio.addEventListener('error', function(){
    /* Fix batch 2, fix 3: only a live error counts. A stale error
       signal from a superseded load must not fail over (or show the
       error box) while the current source is still loading: changing
       src resets audio.error, so a stale event sees no error here.
       Fix round 3: only a FATAL error fails over. While the browser
       reports seeking, the error belongs to the seek's re-download
       and the seek verify owns the position; failing over would
       discard the buffer and reset playback to 0:00. With playable
       data present (readyState 2 or more) a mid-stream download
       error must not discard a working buffer either: the buffered
       narration keeps playing and the fetch resumes on continued
       playback, while failing over resets the position for a
       transient snag. Only an error with no playable data is a
       genuine load failure. */
    if(!audio.error) return;
    if(audio.seeking) return;
    if(audio.readyState >= 2) return;
    studioAudioFailed(sampleId);
  });
  audio.addEventListener('loadeddata', function(){ studioAudioLoaded(sampleId); });
  audio.addEventListener('canplay', function(){ studioAudioLoaded(sampleId); });
  /* Load liveness (15 Nov 2026, polish round): progress events prove
     bytes are arriving, which the load timer uses to tell a slow fetch
     from a stalled one. networkState alone cannot: it reads IDLE while
     a request waits for its first byte and while a paused element's
     fetch is suspended. */
  audio.addEventListener('progress', function(){
    st.audioProgressAt = Date.now();
    /* Fix round 3: bytes arriving after a failure prove the current
       source alive, so a shown error box is stale. A genuinely dead
       source delivers no bytes, so this cannot hide a real failure. */
    if(st.audioFailed){ st.audioFailed = false; studioHideError(sampleId); }
  });
  /* After any seek completes, re-sync the display from the real audio
     position, so a seek the browser applied late (or not at all) cannot
     leave the timeline showing a stale time. */
  audio.addEventListener('seeked', function(){ studioRefresh(sampleId); });
  /* Netflix-style controls (Nov 2026): the bar lives inside the video and
     shows only on hover, on mouse move, or when paused. While playing it
     hides after 3s of stillness; moving the mouse brings it back.
     Touch devices have no hover: auto-hiding the bar after 3s leaves the
     reader tapping once just to reveal the controls, so on coarse
     pointers the bar stays visible and never auto-hides. */
  var coarsePointer = false;
  try { coarsePointer = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); } catch(e){}
  st.coarsePointer = coarsePointer;
  var player = root.querySelector('.player');
  var hideTimer = null;
  var pfLessonPlayer = !!(root.closest && root.closest('.lesson-main')); /* lesson controls sole owner is the PTH native controller below */
  function showControls(){
    if(!player || pfLessonPlayer) return;
    player.classList.add('show-controls');
    if(hideTimer){ clearTimeout(hideTimer); hideTimer = null; }
    if(!coarsePointer && audio && !audio.paused){
      hideTimer = setTimeout(function(){
        /* Never hide the bar while a settings popover is open: the
           popover lives inside the bar, so hiding it would make the
           settings unclickable mid-adjustment (15 Nov 2026, fix 3). */
        var popOpen = false;
        if(player) player.querySelectorAll('.ctrl-popover').forEach(function(p){
          if(p.style.display === 'block') popOpen = true;
        });
        if(player && !popOpen) player.classList.remove('show-controls');
      }, 3000);
    }
  }
  if(player){
    player.addEventListener('mousemove', showControls);
    player.addEventListener('mouseenter', showControls);
    player.addEventListener('click', showControls);
    player.addEventListener('mouseleave', function(){
      if(hideTimer){ clearTimeout(hideTimer); hideTimer = null; }
      if(!coarsePointer && audio && !audio.paused) player.classList.remove('show-controls');
    });
    player.addEventListener('touchstart', showControls, {passive: true});
  }
  audio.addEventListener('play', showControls);
  audio.addEventListener('pause', function(){
    if(hideTimer){ clearTimeout(hideTimer); hideTimer = null; }
    if(player) player.classList.add('show-controls');
  });
  showControls();
  studioRenderMarkers(sampleId);
  studioLoadScene(sampleId, 0, false);
  /* The big Play button must be visible from the start when the narration
     is not playing (for example autoplay blocked): the 'play' event hides
     it as soon as sound starts, so it never covers a playing lesson. */
  if(audio.paused) studioShowPlayOverlay(sampleId, true);
  studioSyncMuteButton(sampleId);
  studioRestoreBookmark(sampleId);
}
/* Start any studio inits the lock-first gate held back. Called by the
   lesson gate after the entitlement check resolves to access. Safe to
   call repeatedly: initialised samples are skipped, and a sample that
   is still locked stays pending. */
function studioStartPending(){
  var ids = Object.keys(PA_STUDIO_PENDING);
  for(var i = 0; i < ids.length; i++){
    var id = ids[i];
    delete PA_STUDIO_PENDING[id];
    if(PA_STUDIOS[id]) continue;
    if(window.PA_GATE_EARLY_LOCKED && window.PA_GATE_EARLY_LOCKED[id]){
      PA_STUDIO_PENDING[id] = true;
      continue;
    }
    try { studioInit(id); }
    catch(e){ if(window.console) console.error('studio init failed', id, e); }
  }
}
/* Central playback attempt. fromUser=true shows a visible error when the
   browser refuses playback (for example iOS Safari blocking autoplay);
   fromUser=false (the open-page autoplay attempt) shows no error; the
   user taps the control-bar play button. The old big play overlay was
   removed (Nov 2026) because it overlapped the caption. */
function studioPlayAudio(sampleId, fromUser){
  var st = PA_STUDIOS[sampleId];
  if(!st || !st.audio) return;
  if(st.audio.readyState === 0){ try { st.audio.load(); } catch(e){} }
  /* First-play buffering: show a loading state until the audio can
     actually play. It hides on the 'playing' event. */
  if(st.audio.readyState < 2) studioShowLoading(sampleId, true);
  var p = st.audio.play();
  if(p && p.catch){
    p.catch(function(){
      studioShowLoading(sampleId, false);
      /* A failed load goes through failover, not the autoplay path:
         retrying play on a dead source never helps, and the mirror
         host may answer where the primary did not. Only a live media
         error with no playable data counts: networkState alone can
         read NO_SOURCE transiently right after load(), before resource
         selection runs, and failing over on it discards a healthy
         load (15 Nov 2026, fix round 3). A genuine source failure
         always sets audio.error, so nothing real is missed. */
      if(st.audio && st.audio.error && st.audio.readyState < 2){
        studioAudioFailed(sampleId);
        return;
      }
      if(fromUser){
        studioShowError(sampleId, 'Playback could not start. Tap Play again.');
      } else {
        /* iOS Safari blocks autoplay with sound before the first tap.
           Player55: start muted where the browser permits it, then
           unmute on the first interaction anywhere on the page. If
           even muted playback is refused, hold at beat 0 and retry
           on first interaction as before. */
        studioMutedAutoplay(sampleId);
        return;
      }
      studioShowPlayOverlay(sampleId, true);
    });
  }
}
/* Autoplay retry: when the browser blocks autoplay with sound, keep trying
   to start the narration on the first interaction anywhere on the page.
   The listener removes itself once the audio is playing, so it never
   fires again. No tap on the Play button is required. */
function studioArmAutoplayRetry(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st || st.autoplayRetryArmed) return;
  /* Lock-first defence in depth (17 Nov 2026): never arm the retry
     for a sample the lesson gate has marked locked. */
  if(window.PA_GATE_EARLY_LOCKED && window.PA_GATE_EARLY_LOCKED[sampleId]) return;
  st.autoplayRetryArmed = true;
  var retry = function(ev){
    /* Fix round 4: an interaction that began on a control must not
       start playback here. pointerdown fires before click in the same
       gesture, so a tap on a Play button used to play here and then
       immediately pause in the button's click toggle, and the first
       tap appeared to do nothing. Taps on controls own their click
       handlers, so the retry skips them and stays armed for the next
       interaction elsewhere. The canvas is a toggle surface too (its
       click handler toggles play), so it is skipped as well. Taps on
       plain content, scroll touches and key presses with no control
       focused still start the narration, as before. A call with no
       event (the visibility handler) is unaffected. */
    if(ev && ev.target && ev.target.closest &&
       ev.target.closest('button, input, select, textarea, a, .studio-canvas')) return;
    var s2 = PA_STUDIOS[sampleId];
    if(!s2 || s2.userStopped || s2.autoplayDone || !s2.audio || !s2.audio.paused){
      studioDisarmAutoplayRetry(sampleId);
      return;
    }
    studioTryPlay(sampleId, false);
    var s3 = PA_STUDIOS[sampleId];
    if(s3 && s3.audio && !s3.audio.paused) studioDisarmAutoplayRetry(sampleId);
  };
  st.autoplayRetryHandler = retry;
  st.autoplayRetryVisHandler = function(){
    if(!document.hidden) retry();
  };
  document.addEventListener('pointerdown', retry, {passive: true});
  document.addEventListener('keydown', retry);
  document.addEventListener('touchstart', retry, {passive: true});
  document.addEventListener('visibilitychange', st.autoplayRetryVisHandler);
}
/* Player55 muted autoplay fallback: lesson autoplays on load where
   the browser permits; muted only when sound autoplay is refused,
   unmuted on the first interaction. A persisted user mute choice is
   never overridden. */
function studioMutedAutoplay(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st || !st.audio) return;
  if(window.PA_GATE_EARLY_LOCKED && window.PA_GATE_EARLY_LOCKED[sampleId]) return;
  if(st.userStopped) return;
  var userMuted = (typeof soundMuted !== 'undefined') ? !!soundMuted : false;
  st.autoplayMuted = !userMuted;
  st.audio.muted = true;
  var p;
  try { p = st.audio.play(); } catch(e){ p = null; }
  function ok(){
    studioShowLoading(sampleId, false);
    studioShowPlayOverlay(sampleId, false);
    if(st.autoplayMuted) studioArmAutoplayUnmute(sampleId);
  }
  function no(){
    st.autoplayMuted = false;
    st.audio.muted = userMuted;
    studioArmAutoplayRetry(sampleId);
    studioShowPlayOverlay(sampleId, true);
  }
  if(p && p.then){ p.then(ok).catch(no); }
  else if(!st.audio.paused){ ok(); }
  else { no(); }
}
function studioArmAutoplayUnmute(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st || st.autoplayUnmuteArmed) return;
  st.autoplayUnmuteArmed = true;
  var unmute = function(ev){
    var s2 = PA_STUDIOS[sampleId];
    document.removeEventListener('pointerdown', unmute, true);
    document.removeEventListener('touchstart', unmute, true);
    document.removeEventListener('keydown', unmute, true);
    if(!s2) return;
    s2.autoplayUnmuteArmed = false;
    if(!s2.autoplayMuted || s2.userStopped) return;
    s2.autoplayMuted = false;
    /* Player57: never suppress the same tap's click. If the first
       tap is on Play/canvas it pauses, as the user intended; the
       unmute above still applies for when they resume. */
    s2.audio.muted = false;
    try { if(typeof soundMuted !== 'undefined') soundMuted = false; } catch(e){}
    studioSyncMuteButton(sampleId);
  };
  document.addEventListener('pointerdown', unmute, true);
  document.addEventListener('touchstart', unmute, {capture: true, passive: true});
  document.addEventListener('keydown', unmute, true);
}
function studioDisarmAutoplayRetry(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  if(st.autoplayRetryHandler){
    document.removeEventListener('pointerdown', st.autoplayRetryHandler);
    document.removeEventListener('keydown', st.autoplayRetryHandler);
    document.removeEventListener('touchstart', st.autoplayRetryHandler);
    st.autoplayRetryHandler = null;
  }
  if(st.autoplayRetryVisHandler){
    document.removeEventListener('visibilitychange', st.autoplayRetryVisHandler);
    st.autoplayRetryVisHandler = null;
  }
  st.autoplayRetryArmed = false;
}
/* Hard stop for a locked lesson (17 Nov 2026): clear every flag that
   can restart playback after a pause, disarm the retry, and pause.
   paGateSilence calls this; pausing alone is not enough, because the
   async setSrc callback and the failover path re-read these flags. */
function studioCancelAutoplay(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(st){ st.wantAutoplay = false; st.audioPlayWanted = false; st.autoplayMuted = false; st.userStopped = true; }
  studioDisarmAutoplayRetry(sampleId);
  try {
    var a = document.getElementById('studio-audio-' + sampleId);
    if(a && a.pause) a.pause();
  } catch(e){}
}
function studioStopVisual(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  if(st.visualTimer){ clearInterval(st.visualTimer); st.visualTimer = null; }
  st.visualMode = false;
}
function studioTryPlay(sampleId, fromUser){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  if(!fromUser && st.userStopped) return;
  if(typeof pauseAllAudio === 'function') pauseAllAudio();
  /* Start the narration from the audio position (0 after a blocked
     autoplay). Never jump to a visual clock: the visuals no longer run
     ahead of the audio, so there is nothing to catch up to. */
  studioStopVisual(sampleId);
  if(fromUser) st.autoplayMuted = false;
  st.audio.muted = (typeof soundMuted !== 'undefined') ? soundMuted : st.audio.muted;
  /* A user-initiated play is a play the failover must resume after a
     host switch, so the mirror picks up where the primary stopped. */
  st.audioPlayWanted = true;
  studioPlayAudio(sampleId, fromUser);
}
function studioShowError(sampleId, msg){
  var e = document.getElementById('studio-error-' + sampleId);
  if(e){ e.textContent = msg; e.style.display = 'block'; }
}
function studioShowLoading(sampleId, show){
  var l = document.getElementById('studio-loading-' + sampleId);
  if(l){ l.textContent=''; l.style.display='none'; } /* silent loading only, no wording */
}
function studioHideError(sampleId){
  var e = document.getElementById('studio-error-' + sampleId);
  if(e) e.style.display = 'none';
}
function studioShowPlayOverlay(sampleId, show){
  var o = document.getElementById('studio-overlay-' + sampleId);
  if(!o) return;
  /* Once both audio hosts have failed, the Play button stays hidden: the
     error box with Retry is the way back, and a Play button that can
     never produce sound would be a dead end. */
  if(show){
    var st = PA_STUDIOS[sampleId];
    if(st && st.audioFailed) return;
  }
  o.style.display = show ? 'flex' : 'none';
}
/* ---- Audio failover (10 Nov 2026) ---- */
/* The player tries the primary audio URL first. On a load error or an
   8-second load timeout it switches to the mirror host automatically and
   retries, without the learner doing anything. Only when both hosts fail
   does the error box appear, with Retry and a link to the transcript. */
function studioAudioFileName(sampleId){
  var st = PA_STUDIOS[sampleId];
  var src = (st && st.audio) ? (st.audio.currentSrc || st.audio.src || '') : '';
  /* Fix round 5: after the blob swap the element source is a blob: URL
     whose last path segment is an opaque id, not the lesson file. The
     cached blob file name is the real file, so failover builds the
     mirror URL from it instead of a bogus id. */
  if(src.indexOf('blob:') === 0 && st && st.blobFile) return st.blobFile;
  var parts = src.split('/');
  return parts[parts.length - 1] || '';
}
function studioFallbackAudioUrl(sampleId){
  return AUDIO_FALLBACK_HOST + '/audio/' + studioAudioFileName(sampleId);
}
function studioArmAudioLoadTimer(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  studioDisarmAudioLoadTimer(sampleId);
  st.audioLoadTimer = setTimeout(function(){
    var s2 = PA_STUDIOS[sampleId];
    if(!s2 || !s2.audio || s2.audioFailed) return;
    /* Metadata arrived: the host answered and the file is real, so the
       timer stands down. A paused, never-played element can sit at
       readyState 1 with its fetch suspended indefinitely; failing over
       would discard a healthy load and show the error box for audio
       that plays fine on tap (15 Nov 2026, polish round: the retest
       showed the error on first load on all three sampled lessons
       although Play started the narration at once). From here only a
       genuine error event fails over. */
    if(s2.audio.readyState >= 1) return;
    /* Bytes arrived within this window: the download is alive, however
       slow, so re-arm for another full window. A progressing download
       is never a failure, no matter how many windows it needs: the old
       capped re-arm budget failed over a slow-but-alive cold-cache
       fetch and showed the error box for audio that plays fine
       (15 Nov 2026, fix round 3). Only a full silent window counts. */
    var progressed = s2.audioProgressAt &&
      (Date.now() - s2.audioProgressAt < AUDIO_LOAD_TIMEOUT_MS);
    if(progressed){
      studioArmAudioLoadTimer(sampleId);
      return;
    }
    /* Nothing arrived and no metadata: the browser may never have
       started the fetch (deferred preload of a paused element). Kick
       it once with load() before giving up on this host. */
    if(!s2.audioLoadKicked){
      s2.audioLoadKicked = true;
      try { s2.audio.load(); } catch(e){}
      studioArmAudioLoadTimer(sampleId);
      return;
    }
    /* Paused with no error: the browser may have suspended the fetch
       or never started it (autoplay blocked on a reload, deferred
       preload). Failing over here discards a healthy load and, on the
       mirror, shows the error box for audio that plays fine on tap
       (15 Nov 2026, fix round 2: the reload error on two sampled
       lessons). Stand down instead: tapping Play kicks the load, and
       a genuine failure surfaces through the error event, which fails
       over on its own. Only a lesson actually trying to play with
       nothing arriving fails over from this timer. */
    if(s2.audio.paused && !s2.audio.error) return;
    studioAudioFailed(sampleId);
  }, AUDIO_LOAD_TIMEOUT_MS);
}
function studioDisarmAudioLoadTimer(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(st && st.audioLoadTimer){ clearTimeout(st.audioLoadTimer); st.audioLoadTimer = null; }
}
/* ---- Background fetch + blob swap (15 Nov 2026, fix round 5) ---- */
/* Both audio hosts ignore Range requests (verified: a Range request
   returns the whole file with 200 OK and no Content-Range), so the
   browser media pipeline cannot fetch the middle of a file and seeks
   past the downloaded frontier fail no matter what the seek code
   does: a paused seek resets to 0:00, a playing seek does nothing,
   while a fully downloaded lesson seeks fine. The fix removes the
   pipeline's dependence on Range entirely. In parallel with normal
   progressive playback, the whole MP3 is fetched in the background
   (the hosts send Access-Control-Allow-Origin *, so the bytes are
   readable cross-origin); when the fetch completes, the element
   source swaps to a blob: URL built from those bytes. A blob: URL
   seeks locally with no network request, so every seek works on
   every lesson length. The swap is not a scene load: it never goes
   through studioLoadScene/setSrc, never zeroes the position, never
   clears a pending seek, never re-arms the load timer and never
   re-triggers the autoplay attempt. A failed background fetch
   degrades silently to today's progressive behaviour. The seek
   verify and the gated seek stay untouched as backstops: after the
   swap every target reads as buffered, so the gate never waits. */
/* Cache key for a fetched file: the file name only. The mirror host
   serves the same file under the same name, so a blob fetched from
   the primary is the same narration after a failover, and file names
   are unique per lesson, so the key cannot mistake one lesson for
   another. Query strings (signed URLs) are stripped. */
function studioBlobFileKey(url){
  try {
    var p = String(url || '').split('?')[0].split('#')[0];
    return p.split('/').pop() || '';
  } catch(e){ return ''; }
}
/* Start (or reuse) the background full-file fetch for a source URL.
   Called from setSrc on every scene load, from the failover branch
   with the mirror URL, and from Retry with the primary URL; every
   caller assigns the progressive source first. Idempotent: a cached
   blob swaps in at once, an in-flight fetch owns the swap, and a
   newer call supersedes an older fetch through the blobSeq token. */
function studioStartBlobFetch(sampleId, url){
  return; /* Blob fetch/swap disabled 9 Dec 2026: source swap replayed audio. Progressive playback only. */
  var st = PA_STUDIOS[sampleId];
  if(!st || !st.audio || !url) return;
  if(typeof fetch !== 'function') return;
  if(typeof URL === 'undefined' || !URL.createObjectURL) return;
  var file = studioBlobFileKey(url);
  if(!file) return;
  if(st.blobFile === file && st.blobUrl){
    studioSwapToBlob(sampleId, st.blobUrl);
    return;
  }
  if(st.blobFetching === file) return;
  /* A different file: drop the old cached blob. Every caller assigns
     the new progressive source before calling here, so the element
     no longer uses the old blob. */
  if(st.blobUrl){
    try { URL.revokeObjectURL(st.blobUrl); } catch(e){}
    st.blobUrl = null;
    st.blobFile = null;
  }
  st.blobSeq = (st.blobSeq || 0) + 1;
  var mySeq = st.blobSeq;
  st.blobFetching = file;
  var settled = false;
  var finish = function(blob){
    if(settled) return;
    settled = true;
    if(st.blobFetching === file) st.blobFetching = null;
    if(!blob) return;
    if(mySeq !== st.blobSeq) return;
    var blobUrl = null;
    try { blobUrl = URL.createObjectURL(blob); } catch(e){}
    if(!blobUrl) return;
    st.blobUrl = blobUrl;
    st.blobFile = file;
    studioSwapToBlob(sampleId, blobUrl);
  };
  function fetchOne(u, thenMirror){
    var p = null;
    try { p = fetch(u); } catch(e){ p = null; }
    if(!p || !p.then){
      if(thenMirror) fetchMirror();
      else finish(null);
      return;
    }
    p.then(function(res){
      if(!res || !res.ok) throw new Error('audio fetch failed');
      return res.blob();
    }).then(function(blob){
      if(!blob || !blob.size) throw new Error('audio fetch empty');
      finish(blob);
    }).catch(function(){
      if(thenMirror) fetchMirror();
      else finish(null);
    });
  }
  function fetchMirror(){
    /* One retry on the mirror host, then give up silently:
       progressive playback continues exactly as today. */
    if(mySeq !== st.blobSeq){ finish(null); return; }
    fetchOne(AUDIO_FALLBACK_HOST + '/audio/' + file, false);
  }
  var isMirror = String(url).indexOf(AUDIO_FALLBACK_HOST) === 0;
  fetchOne(url, !isMirror);
}
/* Swap the element source to a fetched blob, preserving the exact
   position and paused/playing state. The element itself never
   changes, so the Listen card displays, the wire script, the
   timeupdate refresh and every listener keep working from the same
   clock. The restore runs on whichever of loadedmetadata/canplay
   fires first, and a newer scene load or a superseding fetch aborts
   it through the loadSeq/blobUrl guards. */
function studioSwapToBlob(sampleId, blobUrl){
  return; /* Disabled: never swap audio source. */
  var st = PA_STUDIOS[sampleId];
  if(!st || !st.audio || !blobUrl) return;
  /* Never swap over a shown failure: the error box and Retry own a
     genuinely failed load. Retry clears the failure and restarts the
     fetch, so a cached blob still helps on the retry. */
  if(st.audioFailed) return;
  var a = st.audio;
  try { if(a.src === blobUrl) return; } catch(e){}
  /* Never swap source mid-playback: reloading the element can replay
     already-heard audio. Defer until pause/ended; progressive playback
     continues meanwhile. */
  if(!a.paused && !a.ended){
    if(st.deferredBlobUrl !== blobUrl){
      st.deferredBlobUrl = blobUrl;
      var deferSwap = function(){
        if(st.deferredBlobUrl !== blobUrl) return;
        st.deferredBlobUrl = null;
        if(st.blobUrl === blobUrl) studioSwapToBlob(sampleId, blobUrl);
      };
      a.addEventListener('pause', deferSwap, {once: true});
      a.addEventListener('ended', deferSwap, {once: true});
    }
    return;
  }
  st.deferredBlobUrl = null;
  var myLoadSeq = st.loadSeq;
  var pos = 0;
  var wasPlaying = false;
  var wasMuted = false;
  var rate = 1;
  try { pos = a.currentTime || 0; } catch(e){}
  try { wasPlaying = !a.paused; } catch(e){}
  try { wasMuted = !!a.muted; } catch(e){}
  try { rate = a.playbackRate || 1; } catch(e){}
  var restored = false;
  var restore = function(){
    if(restored) return;
    restored = true;
    var s2 = PA_STUDIOS[sampleId];
    if(!s2 || !s2.audio) return;
    if(s2.loadSeq !== myLoadSeq || s2.blobUrl !== blobUrl) return;
    var a2 = s2.audio;
    /* A pending seek owns the position: it is the newest user intent,
       and the seek path settles it from here. Otherwise restore the
       exact captured position, so the swap is inaudible and the
       displays, captions and beats do not jump. */
    var target = pos;
    if(s2.pendingSeek !== null && isFinite(s2.pendingSeek)) target = s2.pendingSeek;
    try { a2.muted = wasMuted; } catch(e){}
    try { a2.playbackRate = rate; } catch(e){}
    try { a2.currentTime = target; } catch(e){}
    if(wasPlaying){
      try {
        var p = a2.play();
        if(p && p.catch){ p.catch(function(){}); }
      } catch(e){}
    }
    studioRefresh(sampleId);
  };
  a.addEventListener('loadedmetadata', restore, {once: true});
  a.addEventListener('canplay', restore, {once: true});
  try { a.src = blobUrl; } catch(e){ return; }
  try { a.load(); } catch(e){}
}
function studioAudioLoaded(sampleId){
  /* First playable data from either host: the load worked, so stop the
     failover timer, clear any earlier failure state, and hide the error
     box if a spurious failover showed it. Data arriving proves the
     error display stale; without this the box stays up until Play,
     even though the audio is ready (15 Nov 2026, polish round). */
  studioDisarmAudioLoadTimer(sampleId);
  var st = PA_STUDIOS[sampleId];
  if(st) st.audioFailed = false;
  studioHideError(sampleId);
}
function studioAudioFailed(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st || !st.audio || st.audioFailed) return;
  studioDisarmAudioLoadTimer(sampleId);
  studioShowLoading(sampleId, false);
  if(!st.audioFailedOver){
    /* First failure: switch silently to the mirror host and retry. The
       learner sees only a brief loading state. Resume from the same
       position when the failure happened mid-lesson. */
    st.audioFailedOver = true;
    var mirror = studioFallbackAudioUrl(sampleId);
    var wasPlaying = !st.audio.paused;
    var wantPlay = !st.userStopped && (st.wantAutoplay || wasPlaying || !!st.audioPlayWanted);
    var pos = st.audio.currentTime || 0;
    st.audioLoadKicked = false;
    st.audioProgressAt = 0;
    /* A seek verify pending from the old source must not re-assert its
       target onto the fresh load: drop it (15 Nov 2026, fix round 3). */
    if(st.seekVerifyTimer){ clearTimeout(st.seekVerifyTimer); st.seekVerifyTimer = null; }
    st.pendingSeek = null;
    studioClearSeekGate(sampleId);
    st.audio.src = mirror;
    /* Fix round 5: the background fetch follows the failover to the
       mirror host; a blob cached from the primary (same file) swaps
       in at once. */
    studioStartBlobFetch(sampleId, mirror);
    if(pos > 1){
      /* Restore the position through the verified seek helper, on
         whichever of loadedmetadata/canplay fires first, and only
         while the element is still near the start: a bare
         currentTime assignment here can be silently ignored, which
         reads as a reset to 0:00 (15 Nov 2026, polish round). */
      var restored = false;
      var restore = function(){
        if(restored) return;
        restored = true;
        if(st.audio && st.audio.currentTime < 1) studioSeekAudio(sampleId, pos);
      };
      st.audio.addEventListener('loadedmetadata', restore, {once: true});
      st.audio.addEventListener('canplay', restore, {once: true});
    }
    try { st.audio.load(); } catch(e){}
    studioArmAudioLoadTimer(sampleId);
    studioShowLoading(sampleId, true);
    if(wantPlay) studioPlayAudio(sampleId, false);
    return;
  }
  /* Both hosts failed: show the fallback box with Retry and a link to
     the transcript. Nothing else to try automatically. Never show it
     while sound is actually playing: a stale failure signal must not
     cover a working lesson (15 Nov 2026, fix round 2). */
  if(!st.audio.paused && st.audio.readyState >= 2) return;
  st.audioFailed = true;
  studioShowAudioError(sampleId);
}
function studioShowAudioError(sampleId){
  var e = document.getElementById('studio-error-' + sampleId);
  if(!e) return;
  var st = PA_STUDIOS[sampleId];
  e.innerHTML = '';
  var t = document.createElement('span');
  t.className = 'studio-error-title';
  t.textContent = 'Audio could not be loaded';
  e.appendChild(t);
  e.appendChild(document.createTextNode('The narration did not load from either audio host. You can still read the full lesson below.'));
  var row = document.createElement('span');
  row.className = 'studio-error-actions';
  var retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'studio-btn';
  retry.textContent = 'Retry audio';
  retry.setAttribute('onclick', "studioRetryAudio('" + sampleId + "')");
  row.appendChild(retry);
  var tr = document.createElement('a');
  tr.href = '#studio-transcript-details-' + sampleId;
  tr.textContent = 'Read the transcript';
  tr.setAttribute('onclick', "studioOpenTranscript('" + sampleId + "');return false;");
  row.appendChild(tr);
  e.appendChild(row);
  e.style.display = 'block';
  studioShowPlayOverlay(sampleId, false);
}
function studioRetryAudio(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st || !st.audio) return;
  /* Start over from the primary host: the failover chain runs again
     (primary, then mirror) if the problem is still there. */
  st.audioFailed = false;
  st.audioFailedOver = false;
  st.audioLoadKicked = false;
  st.audioProgressAt = 0;
  st.pendingSeek = null;
  if(st.seekVerifyTimer){ clearTimeout(st.seekVerifyTimer); st.seekVerifyTimer = null; }
  studioClearSeekGate(sampleId);
  studioHideError(sampleId);
  var primary = st.primaryAudioUrl || ((st.data.scenes[0] || {}).audio || '');
  if(!primary) return;
  st.audio.src = primary;
  try { st.audio.load(); } catch(e){}
  studioArmAudioLoadTimer(sampleId);
  studioShowLoading(sampleId, true);
  /* Fix round 5: restart the background fetch before playing, so a
     cached blob swaps in before playback starts. */
  studioStartBlobFetch(sampleId, primary);
  studioPlayAudio(sampleId, true);
}
function studioOpenTranscript(sampleId){
  var d = document.getElementById('studio-transcript-details-' + sampleId);
  if(d){
    d.open = true;
    d.scrollIntoView({behavior: 'smooth', block: 'nearest'});
  }
}
function studioClearEndTimer(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(st && st.endTimer){ clearTimeout(st.endTimer); st.endTimer = null; }
}
function studioHideUpNext(sampleId){
  var u = document.getElementById('studio-upnext-' + sampleId);
  if(u) u.style.display = 'none';
}
function studioReplayLesson(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  studioClearEndTimer(sampleId);
  studioHideUpNext(sampleId);
  studioLoadScene(sampleId, 0, true);
}
function studioRenderMarkers(sampleId){
  var st = PA_STUDIOS[sampleId];
  var wrap = document.getElementById('studio-markers-' + sampleId);
  if(!wrap) return;
  wrap.innerHTML = '';
  st.starts.forEach(function(s, i){
    if(i === 0) return;
    var m = document.createElement('span');
    m.className = 'studio-marker';
    m.style.left = (s / st.total * 100) + '%';
    m.title = 'Scene ' + (i + 1) + ': ' + st.data.scenes[i].title;
    wrap.appendChild(m);
  });
}
function studioLoadScene(sampleId, idx, autoplay){
  var st = PA_STUDIOS[sampleId];
  if(!st || idx < 0 || idx >= st.data.scenes.length) return;
  /* Load-sequence token (15 Nov 2026, fix 1): a stale async setSrc from
     an earlier scene load can never reset a newer scene or position. */
  st.loadSeq = (st.loadSeq || 0) + 1;
  var mySeq = st.loadSeq;
  studioStopVisual(sampleId);
  var scene = st.data.scenes[idx];
  st.scene = idx; st.beat = -1; st.seenStages = {};
  studioClearEndTimer(sampleId);
  studioHideUpNext(sampleId);
  var audio = st.audio;
  var wasPlaying = !audio.paused;
  var setSrc = function(url){
    /* Stale-load guard: if a newer scene load has started, this
       callback belongs to the old one and must not touch the audio. */
    if(mySeq !== st.loadSeq) return;
    /* Remember the primary URL for Retry, clear any earlier failure
       state, and start the load timer: if nothing is playable within
       8 seconds the player fails over to the mirror host on its own. */
    var wasFailed = st.audioFailed || !!audio.error;
    st.primaryAudioUrl = url;
    st.audioFailedOver = false;
    st.audioFailed = false;
    st.audioLoadWaits = 0;
    st.audioLoadKicked = false;
    st.audioProgressAt = 0;
    st.pendingSeek = null;
    if(st.seekVerifyTimer){ clearTimeout(st.seekVerifyTimer); st.seekVerifyTimer = null; }
    studioClearSeekGate(sampleId);
    studioHideError(sampleId);
    /* Fix batch 2, fix 3: reassigning the URL the element is already
       loading restarts the load and discards in-flight progress, which
       can turn a slow load into a failure. When the resolved target
       matches the current source, the load is in flight or has data,
       and the previous load did not fail, keep the in-flight load and
       only reset the position; a different URL, or a failed load,
       still reassigns. The lesson URL redirects to the audio host, so
       currentSrc (the post-redirect URL) never equals the resolved
       scene URL and the old comparison always restarted the load.
       Compare the file name too: the same file already loading or
       loaded on either host is the same narration. File names are
       unique per lesson, so this cannot mistake one lesson for
       another (15 Nov 2026, polish round). */
    var sameUrl = false;
    try {
      var curSrc = audio.currentSrc || audio.src || '';
      var targetHref = new URL(url, document.baseURI).href;
      sameUrl = (curSrc === targetHref) ||
        (curSrc !== '' && curSrc.split('/').pop().split('?')[0] ===
          targetHref.split('/').pop().split('?')[0]);
    } catch(e){}
    var loadLive = audio.readyState > 0 || audio.networkState === 2;
    if(!(sameUrl && loadLive && !wasFailed)){
      audio.src = url;
    }
    audio.currentTime = 0;
    studioArmAudioLoadTimer(sampleId);
    /* Fix round 5: start the background full-file fetch now, before the
       autoplay attempt, so a cached blob swaps in before playback
       starts and a fresh fetch gets the longest possible head start. */
    studioStartBlobFetch(sampleId, url);
    /* The open-page autoplay attempt: studioInit sets wantAutoplay, and
       this runs once the source is set, whether paAudioUrl answered
       synchronously or not. A refusal here is expected on iOS Safari
       before the first tap, so it shows the big play overlay, not an error. */
    if(st.wantAutoplay){
      st.wantAutoplay = false;
      st.audioPlayWanted = true;
      studioPlayAudio(sampleId, false);
    } else if(autoplay || wasPlaying) {
      studioPlayAudio(sampleId, true);
    }
  };
  /* Signed audio URLs when auth is on (dormant: paAudioUrl falls back to
     the public path while auth is off). */
  if(typeof paAudioUrl === 'function'){ paAudioUrl(scene.audio, setSrc); }
  else { setSrc(scene.audio); }
  if(typeof soundMuted !== 'undefined') audio.muted = soundMuted;
  var speed = document.getElementById('studio-speed-' + sampleId);
  if(speed) audio.playbackRate = parseFloat(speed.value) || 1;
  document.querySelectorAll('#studio-' + sampleId + ' .studio-scene-vis').forEach(function(el){
    el.classList.remove('active');
  });
  var vis = document.getElementById('studio-vis-' + sampleId + '-' + idx);
  if(vis) vis.classList.add('active');
  var tag = document.getElementById('studio-tag-' + sampleId);
  if(tag) tag.textContent = 'Scene ' + (idx + 1) + ' / ' + st.data.scenes.length;
  var prog = document.getElementById('studio-prog-' + sampleId);
  if(prog) prog.textContent = 'Scene ' + (idx + 1) + ' of ' + st.data.scenes.length;
  var bar = document.getElementById('studio-bar-' + sampleId);
  if(bar){
    var done = Object.keys(st.doneScenes).length;
    bar.style.width = Math.round(done / st.data.scenes.length * 100) + '%';
  }
  var concept = document.getElementById('studio-concept-' + sampleId);
  if(concept) concept.textContent = scene.title;
  var pts = document.getElementById('studio-points-' + sampleId);
  if(pts){
    pts.innerHTML = '';
    studioPointLabels(scene).forEach(function(p){
      var li = document.createElement('li'); li.textContent = p; pts.appendChild(li);
    });
  }
  var terms = document.getElementById('studio-terms-' + sampleId);
  if(terms){
    terms.innerHTML = '';
    (scene.terms || []).forEach(function(tm){
      var p = document.createElement('p');
      p.className = 'keyterm';
      var b = document.createElement('b'); b.textContent = tm.term + ': ';
      p.appendChild(b); p.appendChild(document.createTextNode(tm.def));
      terms.appendChild(p);
    });
  }
  var tr = document.getElementById('studio-transcript-' + sampleId);
  if(tr){
    tr.innerHTML = '';
    studioTranscriptParagraphs(scene.transcript || '', scene.paragraphs || []).forEach(function(p){
      var pe = document.createElement('p'); pe.className = 'transcript'; pe.textContent = p; tr.appendChild(pe);
    });
  }
  studioRefresh(sampleId, 0);
  studioSyncStepButtons(sampleId);
}
function studioRefresh(sampleId, tOverride){
  var st = PA_STUDIOS[sampleId];
  if(!st || !st.audio) return;
  var scene = st.data.scenes[st.scene];
  if(!scene) return;
  var t = (typeof tOverride === 'number') ? tOverride : st.audio.currentTime;
  if(!isFinite(t) || t < 0) t = 0;
  if(t > scene.duration_sec) t = scene.duration_sec;
  var beatIdx = 0;
  (scene.beats || []).forEach(function(b, i){
    if(t >= b.t0) beatIdx = i;
  });
  var root21=document.getElementById('studio-'+sampleId);
  if(root21){root21.setAttribute('data-pa-played','1');root21.querySelectorAll('.studio-scene-vis.active svg').forEach(function(svg){svg.setAttribute('preserveAspectRatio','xMidYMid meet');});}
  if(beatIdx !== st.beat) studioApplyBeat(sampleId, beatIdx);
  studioAlignApply(sampleId, t);
  var V = st.starts[st.scene] + t;
  studioSyncStepButtons(sampleId);
}
/* Alignment fix (8 Dec 2026): deterministic field auto-map for beats
   whose highlights are empty or resolve to nothing in the visual.
   Existing resolving highlights are never overridden. Field identity
   is the data-field id plus its first table cell (the label); the
   long meaning text is deliberately not matched, it mentions almost
   every concept and would highlight spuriously. */
var STUDIO_FIELD_EXPAND = {
  grp:'group', hdr:'header', pmt:'payment', intr:'interbank', bk:'bank',
  sttlm:'settlement', amt:'amount', dt:'date', inf:'information',
  dbtr:'debtor', cdtr:'creditor', agt:'agent', acct:'account',
  chrgs:'charges', rmt:'remittance', rltd:'related', reqd:'requested',
  exctn:'execution', instd:'instructed', orgnl:'original', tx:'transaction',
  sts:'status', purp:'purpose', nm:'name', pstl:'postal', adr:'address',
  bal:'balance', ntry:'entry', bookg:'booking', val:'value', cdt:'credit',
  dbt:'debit', ind:'indicator', dtls:'details', addtl:'additional',
  msg:'message', cre:'creation', tm:'time', nb:'number', txs:'transactions',
  ctrl:'control', instr:'instruction', mtd:'method', fin:'financial',
  instn:'institution', clr:'clearing', sys:'system', mbr:'member',
  id:'identification', ref:'reference', ccy:'currency', xchg:'exchange',
  rate:'rate', ultmt:'ultimate', initg:'initiating', pty:'party',
  svc:'service', lvl:'level', ctgy:'category', lcl:'local', schme:'scheme',
  prtry:'proprietary', issr:'issuer', bic:'bic', lei:'lei', iban:'iban',
  uetr:'uetr', endtoend:'end to end'
};
var STUDIO_MT_FIELD = {
  ':20:':'transaction reference', ':21:':'related reference',
  ':23b:':'bank operation code', ':25:':'account identification',
  ':28c:':'statement number sequence', ':30:':'value date',
  ':32a:':'value date currency amount', ':33b:':'currency instructed amount',
  ':50a:':'ordering customer', ':52a:':'ordering institution',
  ':53a:':'sender correspondent', ':54a:':'receiver correspondent',
  ':56a:':'intermediary institution', ':57a:':'account with institution beneficiary bank',
  ':59a:':'beneficiary customer', ':60f:':'opening balance',
  ':60m:':'opening balance', ':61:':'statement line entry',
  ':62f:':'closing balance', ':62m:':'closing balance',
  ':70:':'remittance information', ':71a:':'details charges',
  ':71b:':'charges', ':72:':'sender receiver information',
  ':86:':'information account owner'
};
var STUDIO_GENERIC_TOKEN = {bank:1, payment:1, account:1, customer:1,
  field:1, message:1, the:1, and:1, for:1, with:1, from:1, that:1,
  this:1, into:1};
var STUDIO_TOKEN_SYNONYM = {payer:'debtor', originator:'debtor',
  payee:'creditor', beneficiary:'creditor', settled:'settlement',
  settling:'settlement', credited:'credit', crediting:'credit',
  debited:'debit', debiting:'debit', authorised:'authorisation',
  authorized:'authorisation', authorization:'authorisation',
  references:'reference', amounts:'amount', dates:'date'};
function studioFieldTokens(text){
  var spaced = String(text || '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase();
  var out = {}, parts = spaced.split(/[^a-z0-9]+/);
  parts.forEach(function(w){
    if(!w) return;
    var expanded = STUDIO_FIELD_EXPAND[w];
    var words = expanded ? expanded.split(' ') : [w];
    words.forEach(function(x){
      if(STUDIO_TOKEN_SYNONYM[x]) x = STUDIO_TOKEN_SYNONYM[x];
      if(x.length > 3 && x.charAt(x.length - 1) === 's') x = x.slice(0, -1);
      if(x && !STUDIO_GENERIC_TOKEN[x]) out[x] = 1;
    });
  });
  return out;
}
function studioAutoMapFields(vis, scene, beatIdx, danglingText){
  var beat = (scene.beats || [])[beatIdx] || {};
  if(vis.querySelector('.beat-frame')) return [];
  var byId = {}, order = [];
  vis.querySelectorAll('[data-field]').forEach(function(el){
    if(el.closest && el.closest('.beat-frame')) return;
    var id = el.getAttribute('data-field');
    if(!id || byId[id]) return;
    var label = id;
    var cell = el.querySelector ? el.querySelector('td,th') : null;
    if(cell && cell.textContent) label = cell.textContent;
    byId[id] = {id: id, label: label, els: []};
    order.push(byId[id]);
  });
  if(!order.length) return [];
  vis.querySelectorAll('[data-field]').forEach(function(el){
    var rec = byId[el.getAttribute('data-field')];
    if(rec) rec.els.push(el);
  });
  var titleText = String(beat.title || '') + ' ' + String(danglingText || '');
  /* Score against the beat's full transcript segment (its note
     sentence up to the next beat's note), not the note alone: the
     note is one sentence and misses most field mentions. */
  var noteText = String(beat.note || '');
  var transcript = String(scene.transcript || '');
  if(transcript && noteText){
    var starts = [], pos = 0;
    (scene.beats || []).forEach(function(b){
      var key = String(b.note || '').slice(0, 60);
      var at = key ? transcript.indexOf(key, pos) : -1;
      starts.push(at);
      if(at !== -1) pos = at + 1;
    });
    if(starts[beatIdx] !== -1 && starts[beatIdx] !== undefined){
      var end = transcript.length;
      for(var j = beatIdx + 1; j < starts.length; j++){
        if(starts[j] !== -1){ end = starts[j]; break; }
      }
      noteText = transcript.slice(starts[beatIdx], end);
    }
  }
  var titleTokens = studioFieldTokens(titleText);
  var noteTokens = studioFieldTokens(noteText);
  var titleLow = titleText.toLowerCase(), noteLow = noteText.toLowerCase();
  order.forEach(function(rec, i){
    rec.idx = i; rec.score = 0;
    var mt = STUDIO_MT_FIELD[rec.id.toLowerCase()];
    var tokens = studioFieldTokens(rec.id + ' ' + rec.label + ' ' + (mt || ''));
    Object.keys(tokens).forEach(function(tok){
      if(titleTokens[tok]) rec.score += 3;
      if(noteTokens[tok]) rec.score += 1;
    });
    var idLow = rec.id.toLowerCase();
    var bareId = idLow.replace(/:/g, '');
    if(idLow.length >= 3 && (titleLow.indexOf(idLow) !== -1 || titleLow.indexOf(bareId) !== -1)) rec.score += 10;
    else if(idLow.length >= 3 && (noteLow.indexOf(idLow) !== -1 || noteLow.indexOf(bareId) !== -1)) rec.score += 6;
  });
  var scored = order.filter(function(r){ return r.score > 0; });
  if(!scored.length) return [];
  scored.sort(function(a, b){ return (b.score - a.score) || (a.idx - b.idx); });
  var top = scored[0].score, picked = [];
  scored.forEach(function(r){
    if(picked.length < 3 && r.score >= Math.max(1, Math.ceil(top * 0.6))) picked.push(r);
  });
  var els = [];
  picked.forEach(function(r){ r.els.forEach(function(el){ els.push(el); }); });
  return els;
}
/* Visual-audio alignment (15 Dec 2026, owner rule): the visual must
   show only what the narration is discussing. Generic templates
   (MT viewer, XML explorer) carry fields a lesson never mentions
   (e.g. MT940 fields in a lesson that never discusses them), and
   beat highlight_fields were assigned cyclically, not from the
   spoken text: audit found 2,382 of 2,687 field rows never
   mentioned in their lesson transcript and 2,575 of 2,929 beat
   highlights outside their spoken segment. Fix, derived from the
   transcript itself at runtime for every lesson: a field row never
   mentioned in the narration is hidden; the highlighted row/node
   is the one mentioned in the sentence being spoken now (sentence
   timing proportional to transcript length, same estimate as
   captions and beats). Arbitrary beat highlights no longer win. */
function studioAlignSentences(scene){
  var tr = String(scene.transcript || '');
  var out = [], re = /[^.!?]+[.!?]+|\S[^.!?]*$/g, m;
  while((m = re.exec(tr)) !== null){
    if(m[0].trim()) out.push({text: m[0].toLowerCase(), start: m.index});
    if(m.index + m[0].length >= tr.length) break;
  }
  var dur = scene.duration_sec || 0, total = Math.max(1, tr.length);
  out.forEach(function(s){ s.t0 = dur * s.start / total; });
  return out;
}
function studioAlignMention(id, sentLow){
  var raw = String(id || ''), low = raw.toLowerCase();
  if(!low || /^beat-\d+$/.test(low)) return false;
  var mt = low.match(/^:(\d+)([a-z])?:$/);
  if(mt){
    if(sentLow.indexOf(low) !== -1) return true;
    if(new RegExp('field\\s*' + mt[1] + (mt[2] || '[a-z]?') + '\\b').test(sentLow)) return true;
    if(mt[2] && new RegExp('\\b' + mt[1] + mt[2] + '\\b').test(sentLow)) return true;
    var meaning = STUDIO_MT_FIELD[low];
    if(meaning){
      var toks = meaning.split(' ').filter(function(w){ return w.length > 3; });
      if(toks.length && toks.every(function(w){ return sentLow.indexOf(w) !== -1; })) return true;
    }
    return false;
  }
  if(sentLow.indexOf(low) !== -1) return true;
  var spaced = low.replace(/[-_]+/g, ' ');
  if(spaced !== low && sentLow.indexOf(spaced) !== -1) return true;
  var tokens = Object.keys(studioFieldTokens(raw));
  if(tokens.length && tokens.every(function(t){
    return new RegExp('\\b' + t).test(sentLow);
  })) return true;
  return false;
}
function studioAlignInit(st, scene, vis){
  var sents = studioAlignSentences(scene);
  try { /* FINAL20261217AB beat-anchored timing */
    var trAB = String(scene.transcript || '');
    var anchorsAB = [{pos: 0, t: 0}], posAB = 0;
    (scene.beats || []).forEach(function(b){
      var keyAB = String(b.note || '').slice(0, 60);
      var atAB = keyAB ? trAB.indexOf(keyAB, posAB) : -1;
      if(atAB >= 0 && typeof b.t0 === 'number'){
        anchorsAB.push({pos: atAB, t: b.t0}); posAB = atAB + 1;
      }
    });
    anchorsAB.push({pos: Math.max(1, trAB.length), t: scene.duration_sec || 0});
    anchorsAB.sort(function(x, y){ return x.pos - y.pos; });
    var cleanAB = [];
    anchorsAB.forEach(function(a){
      if(!cleanAB.length || (a.pos > cleanAB[cleanAB.length-1].pos && a.t >= cleanAB[cleanAB.length-1].t)) cleanAB.push(a);
    });
    if(cleanAB.length > 2){
      sents.forEach(function(sen){
        for(var k = 0; k < cleanAB.length - 1; k++){
          if(sen.start >= cleanAB[k].pos && sen.start <= cleanAB[k+1].pos){
            var spanAB = Math.max(1, cleanAB[k+1].pos - cleanAB[k].pos);
            sen.t0 = cleanAB[k].t + (sen.start - cleanAB[k].pos) / spanAB * (cleanAB[k+1].t - cleanAB[k].t);
            break;
          }
        }
      });
    }
  } catch(eAB){}
  var els = [];
  vis.querySelectorAll('[data-field],[data-node]').forEach(function(el){
    if(el.closest && el.closest('.beat-frame')) return;
    var isField = el.hasAttribute('data-field');
    var id = el.getAttribute(isField ? 'data-field' : 'data-node');
    if(!id || id === 'payment-dot' || /^beat-\d+$/.test(id)) return;
    var hits = {}, first = -1;
    sents.forEach(function(s, i){
      if(studioAlignMention(id, s.text)){ hits[i] = 1; if(first < 0) first = s.t0; }
    });
    /* Never discussed in this lesson: a field row must not show. */
    if(isField && first < 0) el.style.display = ''; /* FINAL20261217C: never hide table rows */
    els.push({el: el, isField: isField, hits: hits, first: first});
  });
  st.align = {scene: st.scene, sents: sents, els: els, key: ''};
}
function studioAlignApply(sampleId, t){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  var scene = st.data.scenes[st.scene];
  var vis = document.getElementById('studio-vis-' + sampleId + '-' + st.scene);
  if(!scene || !vis) return;
  try {
    if(!st.align || st.align.scene !== st.scene) studioAlignInit(st, scene, vis);
    var a = st.align, si = 0;
    a.sents.forEach(function(s, i){ if(t >= s.t0) si = i; });
    var key = st.scene + '|' + si + '|' + st.beat;
    if(a.key === key) return;
    a.key = key;
    var current = null;
    var usedCurrentAB = false; /* FINAL20261217AB single discussed item */
    var sentAB = (a.sents[si] && a.sents[si].text) || '';
    var bestAB = null, bestPosAB = 1e9;
    a.els.forEach(function(rec){
      if(!rec.hits[si]) return;
      var idAB = String(rec.el.getAttribute(rec.isField ? 'data-field' : 'data-node') || '').toLowerCase();
      var pAB = sentAB.indexOf(idAB);
      if(pAB < 0) pAB = sentAB.indexOf(idAB.replace(/[-_]+/g, ' '));
      if(pAB < 0) pAB = 5000;
      if(pAB < bestPosAB){ bestPosAB = pAB; bestAB = rec; }
    });
    if(!bestAB) return; /* FINAL20261217AB keep beat highlight, no stale clear */
    a.els.forEach(function(rec){
      var el = rec.el;
      el.classList.remove('field-active', 'node-active', 'beat-on', 'beat-off', 'beat-past', 'beat-current');
      if(rec === bestAB && !usedCurrentAB){ /* FINAL20261217AB earliest mention */
        usedCurrentAB = true;
        el.classList.add(rec.isField ? 'field-active' : 'node-active', 'beat-on', 'beat-current');
        if(rec.isField && !current) current = el;
      } else if(rec.hits[si] || (rec.first >= 0 && rec.first <= t)){
        el.classList.add('beat-on', 'beat-past');
      } else {
        el.classList.add('beat-off');
      }
    });
    if(current){
      var cv = vis.closest ? vis.closest('.studio-canvas') : null;
      if(cv) cv.scrollTop = 0; /* FINAL20261217H */
    }
  } catch(e){ if(window.console) console.error('studio align failed', sampleId, e); }
}
function studioApplyBeat(sampleId, beatIdx){
  var st = PA_STUDIOS[sampleId];
  var scene = st.data.scenes[st.scene];
  var beat = (scene.beats || [])[beatIdx];
  if(!beat) return;
  st.beat = beatIdx;
  studioSyncStepButtons(sampleId);
  /* Single-lesson page: the stage tag shows the step, not "Scene 1 of 1". */
  var tag = document.getElementById('studio-tag-' + sampleId);
  if(tag && st.data.scenes.length === 1){
    var nb = (scene.beats || []).length;
    if(nb > 1) tag.textContent = 'Step ' + (beatIdx + 1) + ' of ' + nb;
  }
  var root = document.getElementById('studio-' + sampleId);
  var vis = document.getElementById('studio-vis-' + sampleId + '-' + st.scene);
  if(vis){
    /* Beat frames (Nov 2026): show only the frame for this beat, so the
       visual changes in sync with the narration. */
    vis.querySelectorAll('.beat-frame').forEach(function(fr){
      var fi = parseInt(fr.getAttribute('data-frame'), 10);
      if(fi === beatIdx) fr.classList.add('active');
      else fr.classList.remove('active');
    });
    vis.querySelectorAll('[data-node]').forEach(function(el){ el.classList.remove('node-active'); });
    vis.querySelectorAll('[data-conn]').forEach(function(el){ el.classList.remove('conn-active'); });
    vis.querySelectorAll('[data-field]').forEach(function(el){ el.classList.remove('field-active'); });
    /* Match by attribute value, never by building a selector from a
       highlight id: dangling or unusual ids (spaces, colons) are then
       a graceful no-op instead of a selector error aborting the beat. */
    var activeEls = [];
    var dangling = [];
    [['highlight_nodes', 'data-node', 'node-active'],
     ['highlight_conns', 'data-conn', 'conn-active'],
     ['highlight_fields', 'data-field', 'field-active']].forEach(function(spec){
      var wanted = {};
      (beat[spec[0]] || []).forEach(function(id){ wanted[String(id)] = 1; });
      var found = {};
      vis.querySelectorAll('[' + spec[1] + ']').forEach(function(el){
        var id = el.getAttribute(spec[1]);
        if(wanted[id]){ el.classList.add(spec[2]); activeEls.push(el); found[id] = 1; }
      });
      Object.keys(wanted).forEach(function(id){ if(!found[id]) dangling.push(id); });
    });
    var hasResolvingHighlight = activeEls.length > 0;
    if(!activeEls.length){
      try {
        studioAutoMapFields(vis, scene, beatIdx, dangling.join(' ')).forEach(function(el){
          el.classList.add('field-active'); activeEls.push(el);
        });
      } catch(e){ if(window.console) console.error('studio auto-map failed', sampleId, e); }
    }
    var beatEls = [];
    var maxBeat = 0;
    vis.querySelectorAll('[data-beat]').forEach(function(el){
      /* Beat frames carry their own done/now/dim state per frame; the
         generic beat-on/beat-off toggle would fight it, so skip any
         element inside a .beat-frame. Other visuals still use it. */
      if(el.closest && el.closest('.beat-frame')) return;
      var k = parseInt(el.getAttribute('data-beat'), 10);
      if(isNaN(k)) return;
      beatEls.push([el, k]);
      if(k > maxBeat) maxBeat = k;
    });
    var lastBeat = (scene.beats || []).length - 1;
    beatEls.forEach(function(pair){
      var el = pair[0], k = pair[1];
      /* Some visuals number more steps than the narration has beats
         (e.g. 12 table rows over 6 beats); scale those thresholds
         onto the beat range so every element can turn on. Visuals
         already within range keep their exact thresholds. */
      var threshold = (lastBeat > 0 && maxBeat > lastBeat)
        ? Math.ceil(k * lastBeat / maxBeat) : k;
      /* Cumulative reveal left earlier nodes at full opacity, so they
         read as highlighted alongside the current beat (ch3s3). Only
         the current threshold, or an element this beat highlights,
         stays full opacity; earlier revealed elements dim but remain
         readable, later ones keep the existing beat-off dim. A
         highlighted element is forced current even if its reveal
         threshold is still ahead. */
      var isActive = activeEls.some(function(a){
        return a === el || (el.contains && el.contains(a)) ||
               (a.contains && a.contains(el));
      });
      el.classList.remove('beat-on', 'beat-off', 'beat-past', 'beat-current');
      if(isActive || (!hasResolvingHighlight && threshold === beatIdx)){
        el.classList.add('beat-on', 'beat-current');
      } else if(threshold <= beatIdx){
        el.classList.add('beat-on', 'beat-past');
      } else {
        el.classList.add('beat-off');
      }
    });
    try{var _cv=vis.closest?vis.closest('.studio-canvas'):null;var _act=vis.querySelector('tr.beat-current,tr.field-active');if(_cv){_cv.scrollTop=0;} /* FINAL20261217H */}catch(e){}
    vis.querySelectorAll('[data-stage]').forEach(function(el){
      var key = el.getAttribute('data-stage');
      el.classList.remove('done', 'now');
      if((beat.highlight_nodes || []).indexOf(key) !== -1) el.classList.add('now');
      else if(st.seenStages[key]) el.classList.add('done');
    });
    (beat.highlight_nodes || []).forEach(function(id){ st.seenStages[id] = true; });
    /* Payment dot: every layout (desktop and mobile SVG) has its own dot,
       and each dot is placed in the top-right corner of its own node, clear
       of the centred label text. The old code moved only the first dot to
       the node centre, where it sat on top of the label. */
    var dots = vis.querySelectorAll('[data-node="payment-dot"]');
    var target = (beat.highlight_nodes || [])[0];
    dots.forEach(function(dot){
      if(!target) return;
      try {
        var svg = dot.closest ? dot.closest('svg') : null;
        var node = svg ? svg.querySelector('[data-node="' + target + '"]')
                       : vis.querySelector('[data-node="' + target + '"]');
        if(node && node.getBBox){
          var bb = node.getBBox();
          dot.setAttribute('cx', bb.x + bb.width - 14);
          dot.setAttribute('cy', bb.y + 14);
        }
      } catch(e){}
    });
  }
  st.captionKey = null;
  if(st.align) st.align.key = '';
  studioAlignApply(sampleId, st.audio ? (st.audio.currentTime || 0) : 0);
  var concept = document.getElementById('studio-concept-' + sampleId);
  if(concept) concept.textContent = beat.title;
}
function studioSceneEnded(sampleId){
  var st = PA_STUDIOS[sampleId];
  var scene = st.data.scenes[st.scene];
  st.doneScenes[scene.id] = true;
  if(typeof lessonDone === 'function') lessonDone(scene.id);
  var bar = document.getElementById('studio-bar-' + sampleId);
  if(bar) bar.style.width = Math.round(Object.keys(st.doneScenes).length / st.data.scenes.length * 100) + '%';
  if(st.scene + 1 < st.data.scenes.length){
    studioLoadScene(sampleId, st.scene + 1, true);
  } else {
    studioSetPlayLabel(sampleId, false);
    studioClearEndTimer(sampleId);
    /* Player45 (owner order 20 Dec 2026): at true lesson end only,
       the native player waits briefly, showing only a cancel cross,
       then goes to the next lesson. Taps still never navigate. The native build
       owns the countdown and its cross; this is its only
       end-of-lesson signal, so scene ends cannot trigger it. */
    if(window.__pthLessonEnded && window.__pthLessonEnded[sampleId]){
      window.__pthLessonEnded[sampleId]();
    }
  }
}
function studioSeekVirtual(sampleId, permille){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  var V = permille / 1000 * st.total;
  /* A non-finite seek (bad slider value or missing durations) must never
     reset the display to 0:00; ignore it instead. */
  if(!isFinite(V) || V < 0) return;
  if(V >= st.total) V = st.total - 0.1;
  var idx = 0;
  st.starts.forEach(function(s, i){ if(V >= s) idx = i; });
  var offset = V - st.starts[idx];
  var audio = st.audio;
  var apply = function(){
    studioSeekAudio(sampleId, offset);
  };
  if(idx !== st.scene){
    var wasPlaying = !audio.paused;
    studioLoadScene(sampleId, idx, false);
    if(audio.readyState >= 1) apply();
    else audio.addEventListener('loadedmetadata', apply, {once: true});
    if(wasPlaying) studioPlayAudio(sampleId, true);
  } else {
    apply();
  }
}
function studioSetPlayLabel(sampleId, playing){
  var st = PA_STUDIOS[sampleId];
  /* Derive the state from the audio element when the caller does not say:
     a source change can fire a stray pause event after playback started,
     and the label must always match what the reader hears. */
  if(typeof playing === 'undefined' && st && st.audio) playing = !st.audio.paused;
  var b = document.getElementById('studio-play-' + sampleId);
  if(b){
    var icPlay = b.querySelector('.ctrl-ic-play');
    var icPause = b.querySelector('.ctrl-ic-pause');
    if(icPlay) icPlay.style.display = playing ? 'none' : '';
    if(icPause) icPause.style.display = playing ? '' : 'none';
    b.setAttribute('aria-label', playing ? 'Pause lesson' : 'Play lesson');
  }
  /* The big play overlay is the video-player state: shown whenever the
     narration is not really playing, hidden while it plays. A 'play'
     event alone is not proof of sound: it fires when play() is invoked,
     even for a dead source with no data yet, so hiding the overlay and
     the error box on it left a failed load with no visible Play button
     and no error. Only readyState 2 or more (real audio data, confirmed
     by the 'playing' event below) counts as playing. Until then the Play
     button stays visible, so a stalled or failed load never leaves the
     learner with no way to start the audio. */
  var reallyPlaying = !!(playing && st && st.audio && st.audio.readyState >= 2);
  studioShowPlayOverlay(sampleId, !reallyPlaying);
  if(reallyPlaying){
    /* Real sound proves any shown error stale: the failover timer can
       show the box after the load events already fired, and nothing
       else clears it, so it stayed up while the narration played
       (15 Nov 2026, fix round 2). Clear the failure state outright. */
    if(st) st.audioFailed = false;
    studioHideError(sampleId);
    studioHideUpNext(sampleId);
    /* Refresh the caption from the current beat, so a stale caption
       from a blocked autoplay never survives into playback. */
    if(st) studioApplyBeat(sampleId, st.beat < 0 ? 0 : st.beat);
  }
}
function studioTogglePlay(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  var a = st.audio;
  if(a.paused){
    st.userStopped = false;
    studioClearEndTimer(sampleId);
    studioTryPlay(sampleId, true);
  } else {
    /* Player57: a user pause is a hard stop. Nothing (autoplay
       retry, visibility return, unmute, seek gate, blob swap) may
       restart playback until the user presses Play again. */
    st.userStopped = true;
    st.wantAutoplay = false;
    st.audioPlayWanted = false;
    st.autoplayMuted = false;
    studioDisarmAutoplayRetry(sampleId);
    a.pause();
  }
}
function studioReplayScene(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  studioClearEndTimer(sampleId);
  studioHideUpNext(sampleId);
  st.audio.currentTime = 0;
  studioTryPlay(sampleId, true);
  studioRefresh(sampleId, 0);
}
/* Step buttons: on a multi-scene sample they move between scenes (the
   original behaviour); on a single-lesson page there is only one scene,
   so they step between the beats of that lesson instead. */
function studioPrevScene(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  if(st.data.scenes.length > 1){
    if(st.scene > 0) studioLoadScene(sampleId, st.scene - 1, true);
  } else {
    studioStepBeat(sampleId, -1);
  }
}
function studioNextScene(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  if(st.data.scenes.length > 1){
    if(st.scene + 1 < st.data.scenes.length) studioLoadScene(sampleId, st.scene + 1, true);
  } else {
    studioStepBeat(sampleId, 1);
  }
}
/* Seek the audio to the previous or next beat start, so the frame,
   highlight and caption follow. A paused lesson stays paused; a playing
   one keeps playing from the new position. */
function studioStepBeat(sampleId, dir){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  var scene = st.data.scenes[st.scene];
  if(!scene) return;
  var beats = scene.beats || [];
  if(!beats.length) return;
  /* Derive the current step from the audio position, not from the
     cached beat index, so a step taken right after a seek lands on
     the step the narration is actually in (15 Nov 2026, fix 2). */
  var pos = st.audio.currentTime || 0;
  var cur = 0;
  beats.forEach(function(b, i){ if(pos >= (b.t0 || 0)) cur = i; });
  var target = cur + dir;
  if(target < 0 || target >= beats.length) return;
  var t = beats[target].t0 || 0;
  studioClearEndTimer(sampleId);
  studioHideUpNext(sampleId);
  studioSeekAudio(sampleId, t + 0.01);
}
function studioSyncStepButtons(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  var prev = document.getElementById('studio-prevscene-' + sampleId);
  var next = document.getElementById('studio-nextscene-' + sampleId);
  if(!prev && !next) return;
  var scene = st.data.scenes[st.scene];
  if(st.data.scenes.length > 1){
    if(prev) prev.disabled = st.scene === 0;
    if(next) next.disabled = st.scene === st.data.scenes.length - 1;
  } else {
    var n = (scene && scene.beats ? scene.beats.length : 0);
    var pos = (st.audio && st.audio.currentTime) || 0;
    var b = 0;
    ((scene && scene.beats) || []).forEach(function(bt, i){ if(pos >= (bt.t0 || 0)) b = i; });
    if(prev) prev.disabled = b === 0;
    if(next) next.disabled = b >= n - 1;
  }
}
/* Short step labels for "Key learning points": the beat titles, not the
   narration sentences, so the list does not repeat the transcript. */
function studioPointLabels(scene){
  var beats = scene.beats || [];
  if(beats.length){
    return beats.map(function(b){
      var t = (b.title || '').replace(/^\s+|\s+$/g, '');
      return t || studioShortLabel(b.note || '');
    });
  }
  return (scene.points || []).map(function(p){ return studioShortLabel(p); });
}
function studioShortLabel(text){
  var t = String(text || '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '').replace(/[.?!]+$/, '');
  var cut = t.split(/[,;:]/)[0];
  var words = cut.split(' ').filter(function(w){ return w; });
  if(words.length > 8) cut = words.slice(0, 8).join(' ');
  return cut;
}
function studioSetSpeed(sampleId, v){
  var st = PA_STUDIOS[sampleId];
  if(st) st.audio.playbackRate = parseFloat(v) || 1;
  var b = document.getElementById('studio-speedbtn-' + sampleId);
  if(b) b.textContent = (parseFloat(v) || 1) + 'x';
}
/* Playback speed cycles 0.75x, 1x, 1.25x, 1.5x (Coursera-style "1x" button). */
var PA_SPEEDS = [0.75, 1, 1.25, 1.5];
function studioCycleSpeed(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  var cur = st.audio.playbackRate || 1;
  var i = PA_SPEEDS.indexOf(cur);
  var nxt = PA_SPEEDS[(i + 1) % PA_SPEEDS.length];
  studioSetSpeed(sampleId, nxt);
}
/* Seek helper (15 Nov 2026, fix round 4): a seek target past the
   downloaded frontier must never be set directly. Both audio hosts
   ignore Range requests, so setting currentTime beyond the buffered
   range restarts the download from the start and the position reads
   as a reset to 0:00; when paused, the fetch can also stall and
   freeze the frontier. So a target inside the buffered range seeks
   immediately with a settled-position verify as backstop, while a
   target past the frontier waits (gated) until the download reaches
   it, driving the fetch with muted playback when paused, and only
   then applies. The polish round clamped to the seekable range,
   which dragged seeks back toward the start; there is still no
   seekable clamp, the gate waits for the buffer instead of
   clamping to it. Setting currentTime before metadata has loaded
   is silently ignored, so an unready element defers to
   loadedmetadata/canplay first, then gates. */
/* Is the target inside (or within half a second of) a downloaded
   range? The tolerance covers rounding at range ends. */
function studioSeekBuffered(a, t){
  try {
    var b = a.buffered;
    for(var i = 0; i < b.length; i++){
      if(b.start(i) <= t + 0.5 && b.end(i) >= t - 0.5) return true;
    }
  } catch(e){}
  return false;
}
/* Tear down a gated-seek wait: stop the poll timer, restore the muted
   state the gate changed, hide the buffering indicator, and stop the
   muted fetch-driver playback when the gate started it for a user who
   was paused. Safe to call when no gate is active. Called when a newer
   seek supersedes the wait, and when failover, retry or a scene load
   drops the pending seek, so no stale gate can touch a fresh load. */
function studioClearSeekGate(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  if(st.seekGateTimer){ clearTimeout(st.seekGateTimer); st.seekGateTimer = null; }
  if(!st.seekGateActive) return;
  st.seekGateActive = false;
  if(st.seekGateMuted && st.audio){
    try { st.audio.muted = (typeof soundMuted !== 'undefined') ? soundMuted : st.seekGateSavedMuted; } catch(e){}
  }
  st.seekGateMuted = false;
  if(st.seekGateWantPaused && st.audio && !st.audio.paused){
    try { st.audio.pause(); } catch(e){}
  }
  studioShowLoading(sampleId, false);
}
/* Arm the settled-position verify after a seek is applied: a seek can
   take a moment to settle, so re-assert only a SETTLED position behind
   the target (a lost seek) or, when paused, off the target in either
   direction. A playing lesson that has advanced past the target must
   never be yanked back. While the browser reports seeking, the seek is
   still in flight: re-asserting currentTime then aborts it and
   restarts the download, so wait instead (up to five extra checks). A
   newer seek supersedes this one through the pendingSeek token. */
function studioSeekArmVerify(sampleId, t){
  var st = PA_STUDIOS[sampleId];
  if(!st || !st.audio) return;
  var a = st.audio;
  if(st.seekVerifyTimer) clearTimeout(st.seekVerifyTimer);
  var verify = function(left, waits){
    st.seekVerifyTimer = null;
    if(st.pendingSeek !== t) return;
    if(a.seeking){
      if(waits > 0){
        st.seekVerifyTimer = setTimeout(function(){ verify(left, waits - 1); }, 1200);
      } else {
        st.pendingSeek = null;
      }
      return;
    }
    var cur = a.currentTime;
    var behind = isFinite(cur) && (cur < t - 1.5);
    var offWhilePaused = isFinite(cur) && a.paused && (Math.abs(cur - t) > 1.5);
    if((behind || offWhilePaused) && left > 0){
      try { a.currentTime = t; } catch(e){}
      studioRefresh(sampleId, t);
      st.seekVerifyTimer = setTimeout(function(){ verify(left - 1, waits); }, 1800);
    } else {
      st.pendingSeek = null;
    }
  };
  st.seekVerifyTimer = setTimeout(function(){ verify(2, 5); }, 1200);
}
/* Apply a seek whose target is buffered: set the position, refresh the
   displays, and arm the settled-position verify. */
function studioSeekApply(sampleId, t){
  var st = PA_STUDIOS[sampleId];
  if(!st || !st.audio) return;
  try { st.audio.currentTime = t; } catch(e){}
  studioRefresh(sampleId, t);
  studioSeekArmVerify(sampleId, t);
}
/* Gated seek: the target is past the downloaded frontier. Wait for the
   frontier to pass the target, driving the fetch with muted playback
   when paused (a paused element's download can stall), then apply the
   seek and restore the state the user expects: a paused seek ends
   paused at the target, a playing seek keeps playing from it. After
   about 20 seconds the seek applies anyway as a last resort, so a
   stalled download degrades to the old behaviour instead of hanging.
   A newer seek supersedes the wait through the pendingSeek token. */
function studioSeekGate(sampleId, t){
  var st = PA_STUDIOS[sampleId];
  if(!st || !st.audio) return;
  var a = st.audio;
  st.seekGateActive = true;
  st.seekGateWantPaused = a.paused;
  st.seekGateSavedMuted = a.muted;
  /* Mute while the fetch catches up: the narration must not play aloud
     from the old position while the user waits for the target. */
  if(!a.muted){
    try { a.muted = true; } catch(e){}
    st.seekGateMuted = true;
  }
  studioShowLoading(sampleId, true);
  if(a.paused){
    try {
      var p = a.play();
      if(p && p.catch){ p.catch(function(){}); }
    } catch(e){}
  }
  var deadline = Date.now() + 20000;
  var tick = function(){
    if(st.pendingSeek !== t || !st.seekGateActive) return;
    var reached = false;
    try { reached = studioSeekBuffered(a, t); } catch(e){}
    if(!reached && Date.now() < deadline){
      st.seekGateTimer = setTimeout(tick, 400);
      return;
    }
    /* Frontier reached, or last resort after the timeout: tear the
       gate down (restoring mute and the paused state) and apply. */
    studioClearSeekGate(sampleId);
    if(st.pendingSeek !== t) return;
    studioSeekApply(sampleId, t);
  };
  st.seekGateTimer = setTimeout(tick, 400);
}
function studioSeekAudio(sampleId, t){
  var st = PA_STUDIOS[sampleId];
  if(!st || !st.audio) return;
  var a = st.audio;
  if(!isFinite(t) || t < 0) t = 0;
  var dur = a.duration;
  if(isFinite(dur) && dur > 0 && t > dur) t = Math.max(0, dur - 0.05);
  /* One pending seek at a time: a newer seek supersedes any gated wait
     or verify from an earlier one. */
  studioClearSeekGate(sampleId);
  if(st.seekVerifyTimer){ clearTimeout(st.seekVerifyTimer); st.seekVerifyTimer = null; }
  st.pendingSeek = t;
  var start = function(){
    if(st.pendingSeek !== t) return;
    /* Player57: seek directly to the exact target. The old gated
       seek waited up to 20s for the download frontier while muted
       playback ran on from the old position, so dragging the
       scroller appeared broken and never landed on the timestamp. */
    studioSeekApply(sampleId, t);
  };
  if(a.readyState >= 1){ start(); return; }
  var onceMeta = function(){
    try { a.removeEventListener('loadedmetadata', onceMeta); } catch(e){}
    try { a.removeEventListener('canplay', oncePlay); } catch(e){}
    start();
  };
  var oncePlay = function(){
    try { a.removeEventListener('canplay', oncePlay); } catch(e){}
    try { a.removeEventListener('loadedmetadata', onceMeta); } catch(e){}
    start();
  };
  a.addEventListener('loadedmetadata', onceMeta);
  a.addEventListener('canplay', oncePlay);
}
/* Skip forward or back by a number of seconds; the frame, highlight and
   caption follow because the audio position is the source of truth. */
function studioSkip(sampleId, secs){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  var a = st.audio;
  var scene = st.data.scenes[st.scene];
  var sceneDur = (scene && scene.duration_sec) || 0;
  var dur = a.duration || st.total || 0;
  var cap = dur;
  if(sceneDur && (!cap || sceneDur < cap)) cap = sceneDur;
  /* The audio position is the only clock: skip from where the narration
     actually is, never from a visual timer. */
  var cur = a.currentTime;
  if(!isFinite(cur) || cur < 0) cur = 0;
  var t = cur + secs;
  if(t < 0) t = 0;
  /* Stop a fraction short of the end: seeking to exactly the duration
     fires 'ended' and auto-advances, which reads as a reset. */
  if(cap && t > cap - 0.05) t = Math.max(0, cap - 0.05);
  studioClearEndTimer(sampleId);
  studioHideUpNext(sampleId);
  studioSeekAudio(sampleId, t);
}
/* Fullscreen sole owner is window.studioFullscreen in the PTH native controller below. */
/* Open the (collapsed) transcript from the right tool rail. */
function pfOpenTranscript(sampleId){
  var d = document.getElementById('studio-transcript-details-' + sampleId);
  if(d){ d.open = true; d.scrollIntoView({behavior:'smooth', block:'start'}); }
}
/* Like / dislike / flag under a lesson. Visual only; like and dislike are
   mutually exclusive. */
function pfFeedback(btn, kind){
  if(!btn) return;
  var row = btn.parentNode;
  if(kind === 'like' || kind === 'dislike'){
    var sibs = row ? row.querySelectorAll('.fb-btn') : [];
    for(var i = 0; i < sibs.length; i++){
      var k = sibs[i].getAttribute('data-kind');
      if(k === 'like' || k === 'dislike'){
        sibs[i].classList.remove('active');
        sibs[i].setAttribute('aria-pressed', 'false');
      }
    }
    btn.classList.add('active');
    btn.setAttribute('aria-pressed', 'true');
  } else {
    var on = btn.classList.toggle('active');
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}
/* Dive deeper card collapse (the chevron at its top right). */
function pfToggleDive(btn){
  var card = btn ? btn.closest('.dive-deeper') : null;
  if(!card) return;
  var collapsed = card.classList.toggle('collapsed');
  btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
}
/* Dive deeper buttons (post-audit): show the panel for simple, summary or
   example; practice questions scrolls to the Check your understanding card. */
function pfDive(sampleId, kind){
  var card = document.getElementById('studio-' + sampleId);
  if(!card) return;
  var panel = document.getElementById('dive-panel-' + sampleId);
  var btns = card.querySelectorAll('.dive-btn');
  for(var i = 0; i < btns.length; i++){ btns[i].classList.remove('active'); }
  if(kind === 'practice'){
    var quiz = document.getElementById('pf-quiz-' + sampleId);
    if(panel) panel.classList.remove('open');
    if(quiz){
      quiz.scrollIntoView({behavior:'smooth', block:'start'});
      quiz.classList.add('fw-flash');
      setTimeout(function(){ quiz.classList.remove('fw-flash'); }, 1800);
    }
    return;
  }
  var btn = card.querySelector('.dive-btn[data-kind="' + kind + '"]');
  if(btn) btn.classList.add('active');
  if(!panel) return;
  var body = panel.querySelector('.dive-panel-body');
  if(!body) return;
  var data = null;
  try { data = JSON.parse(document.getElementById('pf-dive-data-' + sampleId).textContent); } catch(e){}
  if(!data) return;
  var html = '';
  if(kind === 'simple' && data.simple){
    html = '<h3>In simple terms</h3>' + studioParagraphsHtml(data.simple);
  } else if(kind === 'summary' && data.summary){
    html = '<h3>Summary</h3>' + studioParagraphsHtml(data.summary);
  } else if(kind === 'example' && data.example){
    html = '<h3>Real-life example</h3>' + studioParagraphsHtml(data.example);
  }
  body.innerHTML = html;
  panel.classList.add('open');
}
/* Check your understanding: one tap per option, immediate feedback. */
function pfCheckAnswer(sampleId, btn){
  var card = document.getElementById('pf-quiz-' + sampleId);
  if(!card || !btn) return;
  var opts = card.querySelectorAll('.quiz-opt');
  var answer = parseInt(card.getAttribute('data-answer'), 10);
  var chosen = parseInt(btn.getAttribute('data-idx'), 10);
  var fb = document.getElementById('pf-quiz-fb-' + sampleId);
  for(var i = 0; i < opts.length; i++){
    opts[i].disabled = true;
    if(i === answer) opts[i].classList.add('correct');
    if(i === chosen && chosen !== answer) opts[i].classList.add('wrong');
  }
  if(fb){
    var expl = '';
    var why = '';
    try {
      var data = JSON.parse(document.getElementById('pf-quiz-data-' + sampleId).textContent);
      expl = data.explanation || '';
      why = data.why_wrong && data.why_wrong[chosen] ? data.why_wrong[chosen] : '';
    } catch(e){}
    /* The generic why_wrong ('This is not correct for this question.' +
       a restatement of the explanation) adds nothing: it repeats the
       answer. Show the 'why wrong' block only when it says something
       specific, e.g. 'This describes a different concept...'. */
    var whyUseful = false;
    if(why){
      var w = why.trim();
      if(w.indexOf('This is not correct for this question') !== 0 && w !== 'This is the correct answer.'){
        whyUseful = true;
      }
    }
    var head = (chosen === answer)
      ? '<b>Correct.</b> '
      : '<b>Not quite.</b> ';
    var html = head;
    if(expl) html += '<h4 class="quiz-fb-h">Why this is the answer</h4>' + studioParagraphsHtml(expl);
    if(whyUseful) html += '<h4 class="quiz-fb-h">Why your choice was wrong</h4>' + studioParagraphsHtml(why);
    html += '<button type="button" class="studio-btn" onclick="pfDismissQuiz(this)">Got it, hide this</button>';
    fb.innerHTML = html;
    fb.classList.add('open');
  }
}
/* Dismiss the quiz feedback once the reader has read it. The feedback
   collapses to a small 'Show the explanation' link so it can be reopened. */
function pfDismissQuiz(btn){
  if(!btn) return;
  var fb = btn.closest ? btn.closest('.quiz-feedback') : null;
  if(!fb) return;
  var card = fb.closest ? fb.closest('.fw-card') : null;
  fb.style.display = 'none';
  if(card && !card.querySelector('.pf-quiz-show')){
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'studio-btn pf-quiz-show';
    b.textContent = 'Show the explanation';
    b.onclick = function(){
      fb.style.display = '';
      b.remove();
    };
    card.appendChild(b);
  }
}
/* Multi-question lesson quiz (10 Nov 2026): one tap per option,
   instant feedback per question, and a score line for the whole quiz.
   When every question is answered, the result is saved in this
   browser under payments-academy-progress-v1 (quiz: lesson id mapped
   to true when every answer was correct), which is the store the
   dashboard already reads for its quiz totals. A quiz answer also
   counts as learning activity for the day, for the dashboard streak. */
function pfCheckQuizAnswer(sampleId, qidx, btn){
  var q = document.getElementById('pf-quiz-q-' + sampleId + '-' + qidx);
  if(!q || !btn) return;
  var opts = q.querySelectorAll('.quiz-opt');
  var answer = parseInt(q.getAttribute('data-answer'), 10);
  var chosen = parseInt(btn.getAttribute('data-idx'), 10);
  for(var i = 0; i < opts.length; i++){
    opts[i].disabled = true;
    if(i === answer) opts[i].classList.add('correct');
    if(i === chosen && chosen !== answer) opts[i].classList.add('wrong');
  }
  var fb = document.getElementById('pf-quiz-fb-' + sampleId + '-' + qidx);
  if(fb){
    var expl = '';
    try { expl = JSON.parse(document.getElementById('pf-quiz-data-' + sampleId + '-' + qidx).textContent).explanation || ''; } catch(e){}
    var head = (chosen === answer) ? '<b>Correct.</b> ' : '<b>Not quite.</b> ';
    fb.innerHTML = head + (expl ? '<h4 class="quiz-fb-h">Why this is the answer</h4>' + studioParagraphsHtml(expl) : '');
    fb.classList.add('open');
  }
  var card = document.getElementById('pf-quiz-' + sampleId);
  if(!card) return;
  var total = parseInt(card.getAttribute('data-total'), 10) || 0;
  var qs = card.querySelectorAll('.pf-quiz-q');
  var done = 0, correct = 0;
  for(var j = 0; j < qs.length; j++){
    var picked = qs[j].querySelector('.quiz-opt.wrong');
    var right = qs[j].querySelector('.quiz-opt.correct');
    var anyDisabled = qs[j].querySelector('.quiz-opt:disabled');
    if(anyDisabled){ done++; if(!picked && right) correct++; }
  }
  var score = document.getElementById('pf-quiz-score-' + sampleId);
  if(score){
    score.textContent = done >= total
      ? ('You scored ' + correct + ' out of ' + total + '. ' + (correct === total ? 'All correct, well done.' : 'Re-read the lesson and try again on your next visit.'))
      : ('Answered ' + done + ' of ' + total + ' questions.');
  }
  if(done >= total && total > 0){
    var lid = sampleId.replace(/^studio-/, '');
    try {
      var p = JSON.parse(localStorage.getItem('payments-academy-progress-v1')) || {};
      if(!p.quiz) p.quiz = {};
      p.quiz[lid] = (correct === total);
      localStorage.setItem('payments-academy-progress-v1', JSON.stringify(p));
    } catch(e){}
    if(typeof paRecordActivity === 'function'){ try { paRecordActivity('quizzes'); } catch(e){} }
  }
}
/* Reveal the exercise answer. */
function pfRevealExercise(sampleId){
  var ans = document.getElementById('pf-ex-answer-' + sampleId);
  if(!ans) return;
  ans.classList.toggle('open');
  var btn = document.getElementById('pf-ex-btn-' + sampleId);
  if(btn) btn.textContent = ans.classList.contains('open') ? 'Hide the answer' : 'Show the answer';
}
/* Save note: a small editor under the title, stored in localStorage per
   lesson. No server. */
function pfToggleNote(sampleId){
  var ed = document.getElementById('studio-note-editor-' + sampleId);
  if(!ed) return;
  var open = ed.style.display === 'block';
  ed.style.display = open ? 'none' : 'block';
  if(!open){
    var ta = document.getElementById('studio-note-text-' + sampleId);
    if(ta){
      try { ta.value = localStorage.getItem('pa-note-' + sampleId) || ''; } catch(e){}
      ta.focus();
    }
  }
}
function pfSaveNote(sampleId){
  var ta = document.getElementById('studio-note-text-' + sampleId);
  if(!ta) return;
  try { localStorage.setItem('pa-note-' + sampleId, ta.value); } catch(e){}
  var msg = document.getElementById('studio-note-saved-' + sampleId);
  if(msg) msg.style.display = '';
  var ed = document.getElementById('studio-note-editor-' + sampleId);
  if(ed) ed.style.display = 'none';
}
function studioSetVolume(sampleId, v){
  var st = PA_STUDIOS[sampleId];
  if(st) st.audio.volume = parseFloat(v);
}
/* Keep the player mute button in step with the audio element. Called on
   init (after restoring the persisted choice) and on every toggle. */
function studioSyncMuteButton(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  var muted = !!st.audio.muted;
  var b = document.getElementById('studio-mute-' + sampleId);
  if(!b) return;
  var lab = b.querySelector('.studio-mute-label');
  if(lab) lab.textContent = muted ? 'Unmute' : 'Mute';
  b.setAttribute('aria-label', muted ? 'Unmute narration' : 'Mute narration');
  b.classList.toggle('muted', muted);
  var waves = b.querySelectorAll('.studio-mute-waves');
  for(var i = 0; i < waves.length; i++){ waves[i].style.display = muted ? 'none' : ''; }
  var x = b.querySelector('.studio-mute-x');
  if(x) x.style.display = muted ? '' : 'none';
}
function studioToggleMute(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  if(st.suppressToggleUntil && Date.now() < st.suppressToggleUntil) return;
  st.autoplayMuted = false;
  st.audio.muted = !st.audio.muted;
  var muted = st.audio.muted;
  /* Carry the choice across scenes and lessons: the player reloads its
     audio on every scene change and navigation loads a new page, and both
     used to reset the sound to On because studioLoadScene re-applied the
     global (false) mute flag. Persist the choice and keep the global and
     the header toggle in step. */
  try {
    if(typeof soundMuted !== 'undefined') soundMuted = muted;
    sessionStorage.setItem('pa-sound-muted', muted ? '1' : '0');
  } catch(e){}
  var hb = document.getElementById('muteToggle');
  if(hb) hb.textContent = muted ? 'Sound: Off' : 'Sound: On';
  studioSyncMuteButton(sampleId);
}
function studioBookmark(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  try {
    localStorage.setItem('pa-studio-bookmark-' + sampleId, JSON.stringify({
      scene: st.scene, time: st.audio.currentTime
    }));
    var b = document.getElementById('studio-bookmark-' + sampleId);
    if(b) b.textContent = 'Bookmarked Scene ' + (st.scene + 1);
  } catch(e){}
}
function studioRestoreBookmark(sampleId){
  var btn = document.getElementById('studio-resume-' + sampleId);
  if(!btn) return;
  var raw = null;
  try { raw = localStorage.getItem('pa-studio-bookmark-' + sampleId); } catch(e){}
  if(!raw){ btn.style.display = 'none'; return; }
  try {
    var bm = JSON.parse(raw);
    btn.style.display = 'inline-block';
    btn.textContent = 'Resume: Scene ' + (bm.scene + 1);
    btn.onclick = function(){
      var st = PA_STUDIOS[sampleId];
      studioLoadScene(sampleId, bm.scene, false);
      var apply = function(){
        try { st.audio.currentTime = bm.time || 0; } catch(e){}
        studioRefresh(sampleId, bm.time || 0);
      };
      if(st.audio.readyState >= 1) apply();
      else st.audio.addEventListener('loadedmetadata', apply, {once: true});
      studioPlayAudio(sampleId, true);
    };
  } catch(e){ btn.style.display = 'none'; }
}
function studioMarkSceneDone(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  var scene = st.data.scenes[st.scene];
  st.doneScenes[scene.id] = true;
  if(typeof lessonDone === 'function') lessonDone(scene.id);
  var bar = document.getElementById('studio-bar-' + sampleId);
  if(bar) bar.style.width = Math.round(Object.keys(st.doneScenes).length / st.data.scenes.length * 100) + '%';
}
/* Global previous / next lesson navigation (fixes the missing buttons). */
function goLesson(sid){
  var m = sid.match(/^(ch\d+)s(\d+)$/);
  if(!m) return;
  var chid = m[1], sidx = parseInt(m[2], 10) - 1;
  if(typeof pauseAllAudio === 'function') pauseAllAudio();
  var page = document.getElementById(chid);
  if(!page) return;
  if(!page.classList.contains('active')){
    if(typeof openChapter === 'function') openChapter(chid);
  }
  var sampleId = null;
  Object.keys(PA_STUDIO_DATA).forEach(function(k){
    if(PA_STUDIO_DATA[k].chapter_id === chid) sampleId = k;
  });
  if(sampleId && PA_STUDIOS[sampleId]){
    studioLoadScene(sampleId, sidx, true);
    var st = document.getElementById('studio-' + sampleId);
    if(st) st.scrollIntoView({behavior: 'smooth'});
  } else {
    var el = document.getElementById(sid);
    if(el){
      el.scrollIntoView({behavior: 'smooth'});
      if(typeof playSectionAudio === 'function') playSectionAudio(sid);
    }
  }
}
/* Go to a lesson and autoplay its narration on arrival. Single-page
   behaviour: open the lesson inside the page. The multi-page build
   overrides this in nav.js to load lessons/<id>.html?autoplay=1. */
function goLessonAuto(sid){
  goLesson(sid);
}
function goChapterContents(chid){
  var toc = document.getElementById('toc-' + chid);
  if(toc) toc.scrollIntoView({behavior: 'smooth'});
}
/* Initialise every studio queued by the module pages above. This block
   runs after the function definitions, so the queue is drained here.
   Each init is guarded so one bad scene can never abort the rest. */
(window.__PA_STUDIO_QUEUE || []).forEach(function(item){
  PA_STUDIO_DATA[item[0]] = item[1];
  try { studioInit(item[0]); }
  catch(e){ if(window.console) console.error('studio init failed', item[0], e); }
});

/* PTH NATIVE PLAYER (20 Dec 2026): single controller, built from
   scratch. The V4 and DJ builders and their CSS are deleted. This
   module is the sole owner of lesson layout, top bar, sidebar, tabs,
   panels, search, seek UI, centre/bottom controls,
   fullscreen and native MP4 sync. Core studio functions remain the
   sole owner of gating, audio loading/failover, gated seek, scene
   beats and alignment; every button routes through them. */
(function(){
'use strict';
var VERIFIED_MP4 = new Set('camt053-statement-v1 camt056-cancel-v1 card-e2e-v1 card-four-corner-v1 ch100s1 ch100s2 ch100s3 ch100s5 ch100s6 ch10s1 ch10s10 ch10s11 ch10s12 ch10s2 ch10s4 ch10s5 ch10s6 ch10s7 ch10s9 ch11s1 ch11s10 ch11s12 ch11s2 ch11s3 ch11s4 ch11s5 ch11s6 ch11s7 ch11s8 ch11s9 ch12s1 ch12s2 ch12s3 ch12s4 ch12s5 ch12s6 ch12s7 ch12s8 ch13s10 ch13s13 ch13s2 ch13s4 ch13s5 ch13s7 ch13s8 ch13s9 ch15s2 ch15s3 ch15s4 ch15s5 ch15s6 ch15s9 ch16s1 ch16s3 ch16s5 ch16s6 ch17s1 ch17s10 ch17s11 ch17s2 ch17s3 ch17s4 ch17s5 ch17s6 ch17s7 ch18s1 ch18s2 ch18s4 ch18s5 ch18s6 ch18s7 ch19s1 ch19s10 ch19s2 ch19s3 ch19s4 ch19s5 ch19s6 ch19s7 ch19s8 ch19s9 ch20s2 ch20s3 ch20s4 ch20s6 ch20s7 ch20s8 ch20s9 ch21s1 ch21s3 ch21s4 ch21s6 ch21s8 ch22s1 ch22s2 ch22s4 ch22s5 ch22s6 ch22s7 ch23s1 ch23s2 ch23s3 ch23s4 ch23s5 ch23s6 ch24s2 ch24s3 ch24s4 ch24s6 ch24s7 ch25s2 ch25s3 ch25s8 ch26s8 ch27s11 ch27s2 ch27s4 ch27s6 ch27s7 ch27s8 ch28s5 ch28s7 ch29s3 ch29s7 ch29s9 ch30s4 ch30s7 ch31s1 ch31s2 ch31s3 ch31s4 ch31s5 ch31s6 ch32s1 ch32s2 ch32s3 ch32s4 ch32s5 ch32s6 ch32s7 ch33s1 ch33s10 ch33s11 ch33s12 ch33s2 ch33s3 ch33s4 ch33s5 ch33s6 ch33s7 ch34s1 ch34s4 ch34s5 ch34s6 ch34s8 ch35s1 ch35s2 ch35s3 ch35s4 ch35s5 ch35s6 ch35s7 ch36s1 ch36s2 ch36s3 ch36s5 ch36s6 ch36s7 ch37s1 ch37s2 ch37s3 ch37s4 ch37s5 ch37s6 ch37s7 ch38s3 ch38s6 ch38s7 ch39s1 ch39s10 ch39s11 ch39s13 ch39s2 ch39s4 ch39s5 ch39s6 ch39s8 ch39s9 ch40s1 ch40s2 ch40s3 ch40s4 ch40s5 ch40s6 ch40s7 ch41s1 ch41s2 ch41s3 ch41s4 ch41s5 ch41s6 ch41s8 ch41s9 ch42s1 ch42s3 ch42s4 ch42s5 ch42s6 ch42s7 ch43s1 ch43s3 ch43s5 ch43s6 ch43s7 ch44s1 ch44s2 ch44s3 ch44s4 ch44s5 ch44s6 ch44s7 ch44s8 ch45s1 ch45s2 ch45s3 ch45s4 ch45s5 ch45s7 ch46s1 ch46s2 ch46s3 ch46s4 ch46s6 ch46s7 ch46s8 ch46s9 ch47s1 ch47s10 ch47s11 ch47s2 ch47s3 ch47s6 ch47s7 ch47s8 ch47s9 ch48s1 ch48s10 ch48s2 ch48s3 ch48s4 ch48s5 ch48s6 ch48s7 ch48s8 ch48s9 ch49s1 ch49s2 ch49s3 ch49s4 ch49s5 ch49s6 ch4s9 ch50s1 ch50s2 ch50s3 ch50s4 ch50s5 ch50s6 ch51s1 ch51s2 ch51s3 ch51s4 ch51s5 ch52s1 ch52s10 ch52s4 ch52s6 ch52s8 ch52s9 ch53s1 ch53s2 ch53s3 ch53s4 ch53s5 ch53s6 ch53s8 ch54s1 ch54s10 ch54s11 ch54s12 ch54s13 ch54s14 ch54s15 ch54s16 ch54s17 ch54s18 ch54s2 ch54s3 ch54s5 ch54s6 ch54s8 ch54s9 ch55s1 ch55s2 ch55s3 ch55s4 ch55s5 ch55s6 ch55s7 ch56s1 ch56s2 ch56s3 ch56s4 ch56s5 ch56s6 ch56s7 ch56s8 ch57s2 ch57s3 ch57s4 ch57s5 ch57s6 ch57s7 ch58s1 ch58s2 ch58s3 ch58s5 ch58s6 ch58s7 ch58s8 ch59s1 ch59s2 ch59s3 ch59s4 ch59s5 ch59s6 ch59s7 ch59s8 ch5s1 ch5s11 ch5s12 ch5s13 ch5s14 ch5s15 ch5s16 ch5s17 ch5s18 ch5s19 ch5s2 ch5s3 ch5s4 ch5s5 ch5s6 ch5s7 ch5s8 ch5s9 ch60s1 ch60s10 ch60s2 ch60s3 ch60s4 ch60s5 ch60s6 ch60s7 ch60s8 ch60s9 ch61s1 ch61s2 ch61s3 ch61s4 ch61s5 ch61s6 ch61s7 ch62s1 ch62s3 ch62s4 ch62s5 ch62s6 ch62s7 ch62s8 ch62s9 ch63s1 ch63s2 ch63s3 ch63s4 ch63s7 ch64s1 ch64s3 ch64s4 ch64s5 ch64s6 ch64s7 ch64s8 ch65s1 ch65s2 ch65s3 ch65s4 ch65s5 ch65s6 ch65s7 ch66s1 ch66s2 ch66s3 ch66s4 ch66s5 ch66s7 ch67s1 ch67s2 ch67s4 ch67s5 ch67s6 ch67s7 ch68s10 ch68s3 ch68s5 ch68s6 ch68s7 ch68s8 ch69s1 ch69s2 ch69s3 ch69s4 ch69s5 ch69s6 ch6s1 ch6s10 ch6s11 ch6s12 ch6s2 ch6s5 ch6s6 ch6s7 ch70s1 ch70s2 ch70s3 ch70s4 ch71s1 ch71s3 ch71s4 ch71s5 ch71s7 ch72s1 ch72s3 ch72s6 ch72s7 ch73s1 ch73s10 ch73s11 ch73s12 ch73s13 ch73s14 ch73s15 ch73s16 ch73s17 ch73s18 ch73s2 ch73s4 ch73s5 ch73s7 ch73s8 ch73s9 ch74s10 ch74s11 ch74s12 ch74s13 ch74s14 ch74s15 ch74s16 ch74s17 ch74s18 ch74s2 ch74s4 ch74s5 ch74s6 ch74s7 ch74s8 ch74s9 ch75s1 ch75s2 ch75s3 ch75s5 ch75s6 ch75s7 ch75s8 ch75s9 ch76s1 ch76s2 ch76s3 ch76s4 ch76s7 ch76s8 ch76s9 ch77s1 ch77s10 ch77s2 ch77s3 ch77s4 ch77s5 ch77s6 ch77s7 ch77s8 ch77s9 ch78s1 ch78s2 ch78s3 ch78s4 ch79s1 ch79s3 ch79s4 ch79s5 ch79s7 ch79s8 ch79s9 ch7s1 ch7s2 ch7s3 ch7s4 ch7s5 ch7s6 ch7s7 ch7s8 ch80s1 ch80s2 ch80s3 ch80s5 ch80s6 ch80s7 ch81s1 ch81s2 ch81s4 ch81s6 ch82s1 ch82s3 ch82s4 ch82s5 ch82s6 ch83s1 ch83s2 ch83s3 ch83s4 ch83s6 ch83s7 ch84s1 ch84s2 ch84s4 ch85s1 ch85s3 ch85s6 ch86s1 ch86s4 ch86s8 ch87s1 ch88s1 ch88s2 ch88s3 ch88s4 ch88s6 ch88s8 ch89s1 ch89s2 ch89s3 ch89s4 ch89s6 ch8s1 ch8s11 ch8s12 ch8s13 ch8s14 ch8s2 ch8s3 ch8s6 ch8s7 ch8s8 ch8s9 ch90s1 ch90s5 ch90s6 ch90s7 ch90s8 ch90s9 ch91s1 ch91s4 ch91s5 ch91s6 ch91s8 ch91s9 ch92s1 ch92s10 ch92s2 ch92s6 ch92s8 ch92s9 ch93s1 ch93s4 ch93s6 ch93s8 ch94s1 ch94s10 ch94s2 ch94s3 ch94s4 ch94s5 ch94s6 ch94s7 ch94s8 ch94s9 ch95s1 ch95s2 ch95s3 ch95s4 ch95s5 ch95s7 ch95s9 ch96s1 ch96s2 ch96s3 ch96s4 ch96s5 ch96s6 ch96s7 ch96s8 ch96s9 ch97s1 ch97s2 ch97s3 ch97s4 ch97s5 ch97s6 ch97s7 ch97s8 ch98s1 ch98s2 ch98s3 ch98s4 ch98s5 ch98s6 ch98s7 ch98s8 ch99s1 ch99s2 ch99s3 ch99s4 ch99s5 ch99s6 ch99s7 ch99s8 ch9s1 ch9s2 ch9s3 ch9s4 ch9s5 ch9s6 ch9s7 ch9s8 ch9s9 chargeback-v1 e2e-payment-flow-v4 fx-quotes-v1 mt101-corporate-v1 mt103-pacs008-map-v1 mt103-serial-cover-v1 mt940-statement-v1 nostro-vostro-v1 pacs002-status-v1 pacs004-return-v1 pacs008-transfer-v1 pacs009-cover-v1 pain001-initiation-v1 pain008-debit-v1 recall-return-v1 sct-inst-v1 sdd-core-flow-v1 sepa-sct-v1'.split(' '));
function fmt(s){s=Math.max(0,Math.floor(s||0));return Math.floor(s/60)+':'+('0'+(s%60)).slice(-2);}
function fmtTotal(s){s=Math.max(0,Math.round(s||0));return Math.floor(s/60)+':'+('0'+(s%60)).slice(-2);}
function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
function btn(cls,label,html){var b=el('button',cls);b.type='button';b.setAttribute('aria-label',label);b.title=label;if(html!=null)b.innerHTML=html;return b;}
var ICONS={
 play:'<path d="M8 5v14l11-7z" fill="currentColor"/>',
 pause:'<rect x="6" y="5" width="4" height="14" fill="currentColor"/><rect x="14" y="5" width="4" height="14" fill="currentColor"/>',
 back:'<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 3v5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
 fwd:'<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 3v5h-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
 vol:'<path d="M11 5 6 9H2v6h4l5 4z" fill="currentColor"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
 mute:'<path d="M11 5 6 9H2v6h4l5 4z" fill="currentColor"/><path d="M22 9l-6 6M16 9l6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
 full:'<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
 search:'<circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m20.5 20.5-4.8-4.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
 dots:'<circle cx="12" cy="5" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="12" cy="19" r="2" fill="currentColor"/>',
 left:'<path d="m15 18-6-6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
 right:'<path d="m9 18 6-6-6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
 x:'<path d="M18 6 6 18M6 6l12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'};
function icon(name){return '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">'+ICONS[name]+'</svg>';}
function splitSents(txt){
 var p=String(txt||'').replace(/(\d)\.(\d)/g,'$1\u0001$2');
 var m=p.match(/[^.!?]+[.!?]+["']?\s*/g)||[p];
 return m.map(function(x){return x.replace(/\u0001/g,'.').trim();}).filter(Boolean);
}
function build(root){
 if(root.dataset.pthNative)return;
 var id=(root.id||'').replace(/^studio-/,'');
 var main=root.closest('.lesson-main');
 var player=root.querySelector('.player');
 var canvas=root.querySelector('.studio-canvas');
 if(!id||!main||!player||!canvas)return;
 root.dataset.pthNative='1';
 root.classList.add('pth-root');
 player.classList.add('pth-player');
 document.body.classList.add('pth-native-player');
 var bare=id.replace(/^studio-/,'');
 var audio=document.getElementById('studio-audio-'+id);
 var h1=main.querySelector('h1');
 var title=h1?h1.textContent.trim():'Lesson';
 var moduleLabel='';
 main.querySelectorAll('a[href*="chapters/"]').forEach(function(a){
  var t=a.textContent.replace(/\s+/g,' ').trim();
  if(/^Module\s+\d+\s*:/.test(t)&&!moduleLabel)moduleLabel=t;
 });
 function st(){return window.PA_STUDIOS&&PA_STUDIOS[id];}
 function gated(){
  var n=root;
  while(n&&n!==document.body){
   if(n.getAttribute&&n.getAttribute('data-pa-gate-hidden'))return true;
   n=n.parentNode;
  }
  return !!(window.PA_GATE_EARLY_LOCKED&&PA_GATE_EARLY_LOCKED[id]&&!st());
 }
 function beats(){
  var s=st();
  if(s&&s.data&&s.data.scenes&&s.data.scenes[0]&&(s.data.scenes[0].beats||[]).length){
   var bs=s.data.scenes[0].beats,dur=s.total||s.data.scenes[0].duration_sec||0;
   return bs.map(function(b,i){return{t:b.t0||0,t1:(i+1<bs.length?bs[i+1].t0:(b.t1||dur)),title:b.title||b.note||('Point '+(i+1)),note:b.note||''};});
  }
  var out=[];
  document.querySelectorAll('#pf-beats-'+id+' .pf-beat').forEach(function(li){
   var t=li.querySelector('.pf-beat-title');
   out.push({t:parseFloat(li.getAttribute('data-t0')||li.getAttribute('data-pf-seek'))||0,
    t1:parseFloat(li.getAttribute('data-t1'))||0,
    title:t?t.textContent.trim():'Lesson point',note:li.textContent.replace(/\s+/g,' ').trim()});
  });
  return out;
 }
 var beatList=beats();
 function total(){
  var s=st();
  /* Player57: true media duration wins over the scene table, whose
     duration_sec can be shorter than the audio (4:39 / 4:36). */
  if(s&&audio&&isFinite(audio.duration)&&audio.duration>0&&s.data.scenes.length===1)
   return audio.duration;
  if(s&&s.total)return s.total;
  var ld=window.PA_STUDIO_DATA&&PA_STUDIO_DATA[id];
  if(ld&&ld.scenes&&ld.scenes.length){
   var lt=0;ld.scenes.forEach(function(sc){lt+=sc.duration_sec||0;});
   if(lt>0)return lt;
  }
  var dm=root.querySelector('[data-pf-duration]');
  if(dm){var dv=parseFloat(dm.getAttribute('data-pf-duration'));if(dv>0)return dv;}
  if(beatList.length&&beatList[beatList.length-1].t1)return beatList[beatList.length-1].t1;
  return audio&&isFinite(audio.duration)&&audio.duration>0?audio.duration:0;
 }
 function virt(){
  var s=st();
  if(s&&audio)return (s.starts[s.scene]||0)+(audio.currentTime||0);
  return audio?audio.currentTime||0:0;
 }
 function seekTo(t,play){
  if(gated())return;
  var tot=total();
  t=Math.max(0,tot?Math.min(t,tot-0.1):t);
  if(st()&&st().data.scenes.length===1&&typeof studioSeekAudio==='function'){
   studioSeekAudio(id,t);
  }else if(st()&&typeof studioSeekVirtual==='function'&&tot){
   studioSeekVirtual(id,Math.max(0,Math.min(999,Math.round(t/tot*1000))));
  }else if(audio){
   try{audio.currentTime=t;}catch(e){}
  }
  if(play&&audio&&audio.paused){
   setTimeout(function(){
    if(audio.paused&&!gated()){
     if(st()&&typeof studioTogglePlay==='function')studioTogglePlay(id);
     else{var p=audio.play();if(p&&p.catch)p.catch(function(){});}
    }
   },350);
  }
  setTimeout(syncAll,120);
 }
 function togglePlay(){
  if(gated())return;
  if(st()&&typeof studioTogglePlay==='function')studioTogglePlay(id);
  else if(audio){
   if(audio.paused){var p=audio.play();if(p&&p.catch)p.catch(function(){});}
   else audio.pause();
  }
  syncAll();setTimeout(syncAll,120);
 }
 /* ---- native MP4: verified allowlist only. ch38s1 removed
    20 Dec 2026 (unverified, Safari/Air blank); it uses the scene
    fallback until its MP4 is verified. Scene stays visible until
    the video can actually paint; error/stall falls back to scene. */
 var video=null;
 if(audio&&VERIFIED_MP4.has(bare)){
  video=document.createElement('video');
  video.className='pth-native-video';
  video.muted=true;video.playsInline=true;video.preload='auto';
  video.setAttribute('playsinline','');
  video.setAttribute('disablepictureinpicture','');
  video.setAttribute('aria-hidden','true');
  var mp4Url='https://paymentforge-videos.pages.dev/'+bare+'.mp4';
  video.src=mp4Url;
  canvas.insertBefore(video,canvas.firstChild);
  root.classList.add('pth-no-video');
  var ready=false,blobTried=false;
  var lastVSeek=0,lastVPlay=0;
  function vsync(){
   if(!video||!audio)return;
   try{
    /* Player34: never seek while a seek is in flight and never more
       than once per 2s. The video host ignores Range, so a seek on
       every audio timeupdate restarted the download forever and the
       frame stayed at the opening beat (empty labels) while audio
       played on. Drift under 0.75s is left alone. */
    var drift=Math.abs((video.currentTime||0)-(audio.currentTime||0));
    var now=Date.now();
    if(drift>0.75&&!video.seeking&&video.readyState>=1&&now-lastVSeek>2000){
     lastVSeek=now;video.currentTime=audio.currentTime||0;
    }
    if(video.playbackRate!==(audio.playbackRate||1))video.playbackRate=audio.playbackRate||1;
    if(audio.paused){if(!video.paused)video.pause();}
    else if(video.paused&&now-lastVPlay>1000){
     lastVPlay=now;var p=video.play();if(p&&p.catch)p.catch(function(){});
    }
   }catch(e){}
  }
  ['play','pause','seeking','seeked','ratechange','loadedmetadata','timeupdate','playing'].forEach(function(ev){
   audio.addEventListener(ev,vsync);
  });
  function showVideo(){
   if(ready)return;ready=true;
   root.classList.add('pth-has-video');
   root.classList.remove('pth-no-video');
   /* Single visual owner: native MP4 paints, scene table/SVG hidden. */
   canvas.querySelectorAll('.studio-scene-vis,table.explorer-table,.beat-frames').forEach(function(n){n.hidden=true;n.style.display='none';});
   vsync();
  }
  function dropVideo(){
   root.classList.remove('pth-has-video');
   root.classList.add('pth-no-video');
   canvas.querySelectorAll('.studio-scene-vis,table.explorer-table,.beat-frames').forEach(function(n){n.hidden=false;n.style.display='';});
   if(video&&video.parentNode)video.parentNode.removeChild(video);
   video=null;
  }
  function blobFallback(){
   if(ready||blobTried||!video)return;
   blobTried=true;
   fetch(mp4Url).then(function(r){if(!r.ok)throw new Error(r.status);return r.blob();})
    .then(function(b){if(video){video.src=URL.createObjectURL(b);video.load();}})
    .catch(dropVideo);
  }
  video.addEventListener('loadeddata',showVideo);
  video.addEventListener('canplay',showVideo);
  video.addEventListener('error',blobFallback);
  setTimeout(function(){if(!ready&&video&&video.readyState<2)blobFallback();},8000);
  setTimeout(function(){if(!ready)dropVideo();},20000);
 }else{
  root.classList.add('pth-no-video');
 }
 /* ---- layout: main column + What you will learn right pane.
    Course content lives only in the tabs below the player. ---- */
 var preNodes=[];
 for(var pn=main.firstChild;pn&&pn!==root;pn=pn.nextSibling){
  if(pn.nodeType===1)preNodes.push(pn);
 }
 var layout=el('div','pth-layout'),maincol=el('div','pth-maincol');
 main.insertBefore(layout,main.firstChild);
 layout.appendChild(maincol);
 maincol.appendChild(root);
 var sidebar=el('aside','pth-sidebar');
 sidebar.setAttribute('aria-label','Lesson highlights');
 layout.appendChild(sidebar);

 /* prev / next lesson */
 var nextHref=null,prevHref=null;
 document.querySelectorAll('a,button').forEach(function(n){
  var oc=n.getAttribute('onclick')||'';
  var m=oc.match(/goLesson(?:Auto)?\('([^']+)'\)/);
  if(/go to next item/i.test(n.textContent||'')){
   if(m)nextHref='../lessons/'+m[1];
   else if(n.tagName==='A'&&n.getAttribute('href'))nextHref=n.getAttribute('href');
  }
  if(/previous lesson/i.test(n.textContent||'')){
   if(m)prevHref='../lessons/'+m[1];
   else if(n.tagName==='A'&&n.getAttribute('href'))prevHref=n.getAttribute('href');
  }
 });
 var sources=document.getElementById('pf-sources-'+bare);
 if(!nextHref&&sources){
  var links=[].slice.call(sources.querySelectorAll('a[href*="lessons/"]'));
  var cur=location.pathname.replace(/\.html$/,'').replace(/\/$/,'');
  var cand=links.filter(function(a){
   return a.pathname.replace(/\.html$/,'').replace(/\/$/,'')!==cur;
  });
  if(cand.length)nextHref=cand[cand.length-1].getAttribute('href');
 }
 /* Player35 (owner order): Previous then Next at right end of bottom
    control bar, after fullscreen. No below-player duplicate. */
 var backBtn=btn('pth-ctrl pth-nav-ctrl','Previous lesson',icon('left')+'<span>Previous</span>');
 var contBtn=btn('pth-ctrl pth-nav-ctrl pth-nav-primary','Next lesson','<span>Next</span>'+icon('right'));
 backBtn.disabled=!prevHref;contBtn.disabled=!nextHref;
 backBtn.addEventListener('click',function(ev){ev.preventDefault();ev.stopPropagation();if(prevHref)location.href=prevHref;});
 contBtn.addEventListener('click',function(ev){ev.preventDefault();ev.stopPropagation();if(nextHref)location.href=nextHref;});
 /* Player57: next-lesson autoplay silently within 3s of the true
    lesson end, only while the autoplay toggle is on. No cross, no
    countdown wording, nothing on screen. */
 var autoNextOn=true;
 try{autoNextOn=localStorage.getItem('pth-autoplay-next')!=='0';}catch(e){}
 var nextTimer=null,nextCancelled=false,nextFired=false,loadAt=Date.now(),userTouched=false;
 ['pointerdown','touchstart','keydown'].forEach(function(ev){document.addEventListener(ev,function(){userTouched=true;},{passive:true,once:true});});
 function stopNextCountdown(){
  if(nextTimer){clearTimeout(nextTimer);nextTimer=null;}
 }
 function startNextCountdown(){
  if(!nextHref||gated()||nextCancelled||nextTimer||nextFired||!autoNextOn)return;
  var tot=total();
  if(!audio||!audio.ended||!tot||virt()<tot-2)return;
  /* No chain skipping: an auto-arrived lesson that somehow ends
     within 20s of load with no user interaction does not chain. */
  try{
   var arrived=parseInt(sessionStorage.getItem('pth-auto-next-at')||'0',10);
   if(arrived&&Date.now()-arrived<20000&&!userTouched)return;
  }catch(e){}
  nextFired=true;
  nextTimer=setTimeout(function(){
   stopNextCountdown();
   if(nextHref&&autoNextOn&&audio&&audio.ended){
    try{sessionStorage.setItem('pth-auto-next-at',String(Date.now()));}catch(e){}
    location.href=nextHref;
   }
  },3000);
 }
 window.__pthLessonEnded=window.__pthLessonEnded||{};
 window.__pthLessonEnded[id]=startNextCountdown;
 if(audio){
  /* Replay, restart or seek cancels; playing again re-arms the end. */
  audio.addEventListener('play',function(){nextCancelled=false;if(!audio.ended)nextFired=false;stopNextCountdown();});
  audio.addEventListener('seeking',stopNextCountdown);
 }
 if(video){
  video.addEventListener('ended',function(){
   if(audio&&(audio.ended||(isFinite(audio.duration)&&audio.duration>0&&audio.currentTime>=audio.duration-0.5))){
    startNextCountdown();
   }
  });
 }
 var sideText=el('div','pth-side-text');sidebar.appendChild(sideText);

 /* ---- tabs + panels ---- */
 var tabs=el('div','pth-ltabs');tabs.setAttribute('role','tablist');
 var panels=el('div','pth-panels');
 player.insertAdjacentElement('afterend',panels);
 player.insertAdjacentElement('afterend',tabs);
 var panelMap={};
 ['Overview','Course content','Transcript','Notes'].forEach(function(name){
  var p=el('section','pth-panel');
  p.dataset.panel=name;p.hidden=name!=='Overview';
  panels.appendChild(p);panelMap[name]=p;
 });
 var searchPanel=el('section','pth-search');
 searchPanel.hidden=true;
 panels.insertAdjacentElement('beforebegin',searchPanel);
 var tabBtns={};
 /* Player47: simple search bar inside the tabs area only. No Search
    tab; typing replaces tab contents with this lesson's transcript
    matches, clearing returns to the tabs. */
 var searchBar=el('div','pth-search-bar');
 /* Player55: icon-only search before the Overview tab, no visible
    search wording; accessible label only, expands on tap. */
 tabs.appendChild(searchBar);
 ['Overview','Course content','Transcript','Notes'].forEach(function(name){
  var b=btn('pth-ltab'+(name==='Overview'?' pth-ltab-on':''),name,name);
  b.removeAttribute('title');
  b.setAttribute('role','tab');
  b.addEventListener('click',function(){showPanel(name);});
  tabs.appendChild(b);tabBtns[name]=b;
 });
 var activePanel='Overview';
 function showPanel(name){
  if(!panelMap[name])name='Overview';
  activePanel=name;
  searchPanel.hidden=true;panels.hidden=false;
  if(typeof searchInput!=='undefined'&&searchInput)searchInput.value='';
  searchBar.classList.remove('pth-search-open');
  var _st=searchBar.querySelector('.pth-search-toggle');
  if(_st)_st.setAttribute('aria-expanded','false');
  Object.keys(panelMap).forEach(function(k){panelMap[k].hidden=k!==name;});
  Object.keys(tabBtns).forEach(function(k){
   tabBtns[k].classList.toggle('pth-ltab-on',k===name);
   tabBtns[k].setAttribute('aria-selected',k===name?'true':'false');
  });
  if(name==='Transcript')setTimeout(function(){syncTranscript(true);},60);
 }
 /* move existing lesson content into exactly one panel each */
 var overview=panelMap.Overview;
 preNodes.forEach(function(n){
  if(n.classList.contains('pf-topbar-card')){n.remove();return;}
  overview.appendChild(n);
 });
 var transcript=document.getElementById('studio-transcript-details-'+id);
 var noteEditor=document.getElementById('studio-note-editor-'+id);
 Array.prototype.slice.call(root.children).forEach(function(n){
  if(n===player||n===tabs||n===panels||n===searchPanel||n.tagName==='SCRIPT')return;
  if(n===transcript||n.classList.contains('transcript-card')){
   panelMap.Transcript.appendChild(n);return;
  }
  if(sources&&(n===sources||n.classList.contains('upnext'))){
   n.remove();return;
  }
  if(n===noteEditor)return;
  overview.appendChild(n);
 });
 if(transcript&&transcript.parentNode!==panelMap.Transcript)panelMap.Transcript.appendChild(transcript);
 if(transcript&&transcript.tagName==='DETAILS')transcript.open=true;
 /* Player52: transcript starts immediately after tabs. No Show
    transcript summary, no Transcript heading, no empty card shell. */
 if(transcript){var trSum=transcript.querySelector(':scope > summary');if(trSum)trSum.remove();}
 panelMap.Transcript.querySelectorAll('.transcript-card').forEach(function(n){n.remove();});
 root.querySelectorAll('details.studio-transcript:not([id^="studio-transcript-details-"])').forEach(function(n){n.remove();});
 if(sources)sources.remove();
 var upnext=document.getElementById('studio-upnext-'+id);
 if(upnext)upnext.remove();
 /* Right pane only: What you will learn, Real-World Example,
    What you have learnt. Course content stays in the tabs. */
 var sideIcons={
  learn:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg>',
  real:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z"/></svg>',
  learnt:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.7 2.7L16.5 9"/></svg>'};
 [['learn',/^What you will learn/i],['learnt',/^What you have learnt/i]].forEach(function(pair,idx){
  var heads=[].slice.call(main.querySelectorAll('h2,h3')).filter(function(h){return pair[1].test((h.textContent||'').trim())&&!sidebar.contains(h);});
  if(!heads.length)return;
  var h=heads[0],sec=el('section','pth-side-sec pth-side-'+pair[0]);
  sec.style.animationDelay=(idx*0.12)+'s';
  var badge=el('span','pth-side-icon');badge.setAttribute('aria-hidden','true');badge.innerHTML=sideIcons[pair[0]];
  var card=h.closest('.pf-card,.card');
  if(card){sec.appendChild(card);h.insertBefore(badge,h.firstChild);}
  else{sec.appendChild(h);h.insertBefore(badge,h.firstChild);
   var nxt=h.nextElementSibling;
   if(nxt&&(nxt.classList.contains('pf-card')||nxt.classList.contains('card')))sec.appendChild(nxt);}
  sideText.appendChild(sec);
 });
 /* Player52: What you have learnt is never empty. If the learnt
    section is missing or has no body text, fill it from the
    lesson's own Key learning points / Takeaway already on page. */
 (function(){
  var learnt=sideText.querySelector('.pth-side-learnt');
  function bodyText(sec){if(!sec)return '';var c=sec.cloneNode(true);var h=c.querySelector('h2,h3');if(h)h.remove();return (c.textContent||'').replace(/\s+/g,' ').trim();}
  if(learnt&&bodyText(learnt))return;
  if(!learnt){
   learnt=el('section','pth-side-sec pth-side-learnt');
   var lh=el('h2',null,'What you have learnt');
   var lb=el('span','pth-side-icon');lb.setAttribute('aria-hidden','true');lb.innerHTML=sideIcons.learnt;
   lh.insertBefore(lb,lh.firstChild);learnt.appendChild(lh);sideText.appendChild(learnt);
  }
  var pts=main.querySelector('[id^="studio-points-"]');
  var take=main.querySelector('.fw-card');
  if(pts&&pts.children.length){var ul=document.createElement('ul');[].slice.call(pts.children).forEach(function(li){ul.appendChild(li.cloneNode(true));});learnt.appendChild(ul);}
  else if(take){[].slice.call(take.querySelectorAll('p')).forEach(function(p){if(!p.classList.contains('fw-label'))learnt.appendChild(p.cloneNode(true));});}
 })();
 if(!sideText.children.length)layout.classList.add('pth-sidebar-closed');
 main.querySelectorAll('.pf-card').forEach(function(n){
  if(panels.contains(n)||player.contains(n)||sidebar.contains(n))return;
  overview.appendChild(n);
 });
 /* Fallback player removed; Previous/Next live only in the bottom
    control bar. Strip original in-page next/previous/continue. */
 main.querySelectorAll('.go-next,.upnext,.pth-fallback-link').forEach(function(n){if(!player.contains(n))n.remove();});
 main.querySelectorAll('a,button').forEach(function(n){
  if(player.contains(n))return;
  var t=(n.textContent||'').replace(/[\u2190-\u21ff]/g,' ').replace(/\s+/g,' ').trim();
  if(/^(go to next item|previous lesson|next lesson|continue to the next lesson|continue|back|previous|next)$/i.test(t)){
   var card=n.closest('.pf-card');(card||n).remove();
  }
 });
 /* ---- course beats: Course content tab only ---- */
 var beatBtns=[];
 /* Player50: Real-World Example lives below Course content items
    in the Course content tab only, and only when present. */
 var realSec=null;
 (function(){
  var heads=[].slice.call(main.querySelectorAll('h2,h3')).filter(function(h){return /^Real[- ]World Example/i.test((h.textContent||'').trim())&&!sidebar.contains(h);});
  if(!heads.length)return;
  var h=heads[0];realSec=el('section','pth-real-sec');
  var badge=el('span','pth-side-icon');badge.setAttribute('aria-hidden','true');badge.innerHTML=sideIcons.real;
  var sib=h.nextElementSibling;
  h.insertBefore(badge,h.firstChild);realSec.appendChild(h);
  if(sib&&(sib.classList.contains('pf-card')||sib.classList.contains('card')))realSec.appendChild(sib);
 })();
 function buildBeats(){
  beatList=beats();
  panelMap['Course content'].innerHTML='';beatBtns=[];
  beatList.forEach(function(b,i){
   [panelMap['Course content']].forEach(function(host){
    var btnEl=el('button','pth-beat');btnEl.type='button';
    btnEl.dataset.t=b.t;
    var cb=document.createElement('input');
    cb.type='checkbox';cb.disabled=true;
    cb.setAttribute('aria-label','Point '+(i+1)+' completed');
    var tx=el('span','pth-beat-text',(i+1)+'. '+b.title);
    var dur=b.t1>b.t?Math.max(1,Math.round((b.t1-b.t)/60)):0;
    tx.appendChild(el('small',null,'\u25B6 '+(dur?dur+'min':fmt(b.t))));
    btnEl.appendChild(cb);btnEl.appendChild(tx);
    btnEl.addEventListener('click',function(){seekTo(b.t,true);});
    host.appendChild(btnEl);beatBtns.push({btn:btnEl,cb:cb,beat:b,index:i});
   });
  });
  if(realSec)panelMap['Course content'].appendChild(realSec);
 }
 buildBeats();
 var watched={};
 function syncBeats(){
  var t=virt(),cur=0;
  beatList.forEach(function(b,i){if(t>=b.t)cur=i;});
  beatList.forEach(function(b,i){
   if(b.t1&&t>=b.t1-1)watched[i]=true;
  });
  beatBtns.forEach(function(o){
   o.btn.classList.toggle('pth-beat-on',o.index===cur);
   o.cb.checked=!!watched[o.index];
  });
  return cur;
 }
 /* ---- notes ---- */
 var notes=panelMap.Notes;
 notes.appendChild(el('label','pth-note-label','Add a note'));
 var noteTa;
 if(noteEditor){
  noteEditor.style.display='';
  notes.appendChild(noteEditor);
  noteTa=noteEditor.querySelector('textarea');
  noteEditor.querySelectorAll('button').forEach(function(b){b.remove();});
 }else{
  noteTa=document.createElement('textarea');
  notes.appendChild(noteTa);
 }
 noteTa.className='pth-note-text';
 noteTa.setAttribute('aria-label','Lesson note');
 noteTa.placeholder='Write a note for this lesson';
 var noteKeys=['pf-note-'+id,'pa-note-'+id];
 try{noteTa.value=localStorage.getItem(noteKeys[0])||localStorage.getItem(noteKeys[1])||'';}catch(e){}
 var noteSaved=el('span','pth-note-saved','');
 function saveNote(show){
  try{noteKeys.forEach(function(k){localStorage.setItem(k,noteTa.value);});}catch(e){}
  if(show){noteSaved.textContent='Saved';setTimeout(function(){noteSaved.textContent='';},2500);}
 }
 noteTa.addEventListener('input',function(){saveNote(false);});
 var saveBtn=btn('pth-save-note','Save note','Save note');
 saveBtn.addEventListener('click',function(){saveNote(true);});
 notes.appendChild(saveBtn);notes.appendChild(noteSaved);
 window.pfToggleNote=function(){showPanel('Notes');setTimeout(function(){noteTa.focus();},60);};
 window.pfSaveNote=function(){saveNote(true);};
 /* ---- search ---- */
 searchPanel.innerHTML='';
 var searchInput=document.createElement('input');
 searchInput.type='search';
 searchInput.setAttribute('aria-label','Search this lesson transcript');searchInput.placeholder='Search course content';
 var searchClose=btn('pth-search-clear','Clear search',icon('x'));
 searchClose.hidden=true;
 var searchToggle=btn('pth-search-toggle','Search this lesson transcript',icon('search'));
 searchToggle.removeAttribute('title');
 searchToggle.setAttribute('aria-expanded','false');
 searchBar.appendChild(searchToggle);
 
 function openSearch(){
  searchPanel.hidden=false;panels.hidden=true;
  searchToggle.setAttribute('aria-expanded','true');searchToggle.classList.add('pth-ltab-on');
  searchClose.hidden=false;
  searchStart.hidden=!!searchInput.value;if(!searchInput.value)searchOut.innerHTML='';
  setTimeout(function(){searchInput.focus();},30);
 }
 function closeSearch(){
  searchInput.value='';searchOut.innerHTML='';
  searchToggle.setAttribute('aria-expanded','false');searchToggle.classList.remove('pth-ltab-on');
  showPanel(activePanel);
 }
 searchToggle.addEventListener('click',function(){
  if(searchPanel.hidden)openSearch();else closeSearch();
 });
 var searchOut=el('div','pth-search-results');
 var searchHead=el('div','pth-search-overlay-head');
 var searchGo=btn('pth-search-go','Search',icon('search'));
 searchHead.appendChild(searchInput);searchHead.appendChild(searchGo);searchHead.appendChild(searchClose);
 var searchStart=el('div','pth-search-start');
 searchStart.appendChild(el('h2',null,'Start a new search'));
 searchStart.appendChild(el('p',null,'To find captions, lectures or resources'));
 searchPanel.appendChild(searchHead);
 searchPanel.appendChild(searchStart);
 searchPanel.appendChild(searchOut);
 function runSearch(){
  var q=searchInput.value.trim().toLowerCase();
  searchOut.innerHTML='';
  searchClose.hidden=false;
  searchStart.hidden=!!q;if(!q){searchOut.innerHTML='';return;}
  panels.hidden=true;searchPanel.hidden=false;
  var items=[];
  var full=transcript?(transcript.textContent||'').replace(/\s+/g,' ').trim():'';
  if(full){
   var sents=splitSents(full),tot=total();
   sents.forEach(function(sent,i){items.push({txt:sent,t:tot?tot*i/Math.max(1,sents.length):0});});
  }
  var seen={},found=0;
  items.forEach(function(it){
   var low=it.txt.toLowerCase(),at=low.indexOf(q);
   if(at<0||seen[low.slice(0,80)])return;
   seen[low.slice(0,80)]=1;found++;
   var r=el('button','pth-search-result');r.type='button';
   var start=Math.max(0,at-45),snippet=it.txt.slice(start,start+150);
   var sat=snippet.toLowerCase().indexOf(q);
   var ts=el('span','pth-search-time',fmt(it.t));r.appendChild(ts);
   r.appendChild(document.createTextNode(snippet.slice(0,sat)));
   var mk=document.createElement('mark');
   mk.textContent=snippet.slice(sat,sat+q.length);
   r.appendChild(mk);
   r.appendChild(document.createTextNode(snippet.slice(sat+q.length)));
   r.addEventListener('click',function(){
    seekTo(it.t,true);showPanel('Transcript');
   });
   searchOut.appendChild(r);
  });
  if(!found)searchOut.appendChild(el('p','pth-search-none','No matches in this lesson'));
 }
 searchInput.addEventListener('input',runSearch);
 searchInput.addEventListener('keydown',function(ev){
  ev.stopPropagation();
  if(ev.key==='Escape'){closeSearch();}
 });
 searchClose.addEventListener('click',function(){closeSearch();});
 searchGo.addEventListener('click',function(){runSearch();searchInput.focus();});
 /* ---- transcript: one timing map ---- */
 var trParas=[],trLines=[],trBuilt=false;
 var trFollow=true,trProgrammatic=false,trReturn=null,lastPara=-1,lastLine=-1;
 var trHost=null;
 if(transcript){
  trReturn=btn('pth-tr-return','Return to current line','Return to current line');
  trReturn.hidden=true;
  trReturn.addEventListener('click',function(){
   trFollow=true;trReturn.hidden=true;syncTranscript(true);
  });
  transcript.appendChild(trReturn);
  ['wheel','touchmove'].forEach(function(ev){
   transcript.addEventListener(ev,function(){
    if(activePanel==='Transcript'&&!trProgrammatic){
     trFollow=false;if(trReturn)trReturn.hidden=false;
    }
   },{passive:true});
  });
 }
 function buildTranscript(){
  if(trBuilt||!transcript)return;
  var s=st();
  var bs=beatList.length?beatList:beats();
  if(!bs.length)return;
  trHost=transcript.querySelector('.transcript')||transcript;
  var scene=s&&s.data&&s.data.scenes&&s.data.scenes[0];
  var full=String((scene&&scene.transcript)||trHost.textContent||'').replace(/\s+/g,' ').trim();
  if(!full)return;
  trBuilt=true;
  trHost.innerHTML='';trHost.classList.add('pth-tr-host');
  function normMap(txt){
   var n='',map=[];
   for(var i=0;i<txt.length;i++){
    var c=txt[i].toLowerCase();
    if(/[a-z0-9]/.test(c)){n+=c;map.push(i);}
    else if(n&&n[n.length-1]!==' '){n+=' ';map.push(i);}
   }
   return{n:n,map:map};
  }
  var nm=normMap(full),starts=[],searchFrom=0,normFrom=0;
  bs.forEach(function(b){
   var probe=(b.note||'').trim().slice(0,40);
   var at=probe?full.indexOf(probe,searchFrom):-1;
   if(at<0&&probe){
    var np=normMap(probe).n.trim();
    var na=np?nm.n.indexOf(np,normFrom):-1;
    if(na>=0)at=nm.map[na];
   }
   if(at<searchFrom)at=-1;
   starts.push(at>=0?at:searchFrom);
   if(at>=0){
    searchFrom=at+probe.length;
    while(normFrom<nm.map.length&&nm.map[normFrom]<searchFrom)normFrom++;
   }
  });
  bs.forEach(function(b,bi){
   var seg=full.slice(starts[bi],bi+1<bs.length?starts[bi+1]:full.length).trim();
   if(!seg)seg=(b.note||'').trim();
   if(!seg)return;
   var sents=splitSents(seg);
   var chars=sents.reduce(function(a,x){return a+x.length;},0)||1;
   var cursor=b.t||0,span=(b.t1||b.t||0)-(b.t||0);
   if(!(span>0))span=1;
   var para=el('p','pth-tr-para');
   para.dataset.t0=cursor;para.dataset.t1=cursor+span;
   var ts=btn('pth-tr-ts','Seek to '+fmt(cursor),fmt(cursor));
   (function(at){ts.addEventListener('click',function(){
    trFollow=true;if(trReturn)trReturn.hidden=true;
    seekTo(at,false);setTimeout(function(){syncTranscript(true);},350);
   });})(cursor);
   para.appendChild(ts);
   trHost.appendChild(para);trParas.push(para);
   sents.forEach(function(sent){
    var dur=span*sent.length/chars;
    var line=el('span','pth-tr-line');
    line.dataset.t0=cursor;line.dataset.t1=cursor+dur;
    line.textContent=sent+' ';
    (function(at){line.addEventListener('click',function(){
     trFollow=true;if(trReturn)trReturn.hidden=true;
     seekTo(at,false);setTimeout(function(){syncTranscript(true);},350);
    });})(cursor);
    para.appendChild(line);trLines.push(line);cursor+=dur;
   });
  });
  lastPara=-1;lastLine=-1;
 }
 function timedIndex(list,v){
  var idx=0;
  list.forEach(function(n,i){if(v>=parseFloat(n.dataset.t0))idx=i;});
  return idx;
 }
 function syncTranscript(force){
  if(!trBuilt)buildTranscript();
  if(!trLines.length||!transcript)return;
  var v=virt();
  var li=timedIndex(trLines,v),pi=timedIndex(trParas,v);
  if(li!==lastLine){
   trLines.forEach(function(n,i){n.classList.toggle('pth-tr-on',i===li);});
   lastLine=li;
  }
  var paraChanged=pi!==lastPara;
  if(paraChanged){
   trParas.forEach(function(n,i){n.classList.toggle('pth-tr-para-on',i===pi);});
   lastPara=pi;
  }
  if(activePanel!=='Transcript')return;
  if(force)trFollow=true;
  if(trReturn)trReturn.hidden=trFollow;
  if(!trFollow)return;
  var para=trParas[pi];if(!para)return;
  var off=para.getBoundingClientRect().top-transcript.getBoundingClientRect().top;
  if(force||paraChanged||off<0||off>70){
   trProgrammatic=true;
   transcript.scrollTop=Math.max(0,transcript.scrollTop+off-46);
   setTimeout(function(){trProgrammatic=false;},120);
  }
 }
 window.studioOpenTranscript=function(){showPanel('Transcript');};
 /* ---- controls: one fresh bar, every button wired here ---- */
 var loading=document.getElementById('studio-loading-'+id);
 var errorBox=document.getElementById('studio-error-'+id);
 if(loading)player.appendChild(loading);
 if(errorBox)player.appendChild(errorBox);
 if(audio&&audio.parentNode!==player)player.appendChild(audio);
 var bar=el('div','pth-bar');
 var progress=el('div','pth-progress');
 var slider=document.createElement('input');
 slider.type='range';slider.min='0';slider.max='1000';slider.value='0';
 slider.id='studio-slider-'+id;
 slider.setAttribute('aria-label','Lesson timeline');
 progress.appendChild(slider);
 bar.appendChild(progress);
 var row=el('div','pth-ctrl-row');
 bar.appendChild(row);
 player.appendChild(bar);
 var playBtn=btn('pth-ctrl','Play lesson',icon('play'));
 playBtn.id='studio-play-'+id;
 var backBtn2=btn('pth-ctrl','Back 10 seconds',icon('back'));
 var speedBtn=btn('pth-ctrl pth-speed','Playback speed','1x');
 speedBtn.id='studio-speedbtn-'+id;
 var fwdBtn=btn('pth-ctrl','Forward 10 seconds',icon('fwd'));
 var timeEl=el('span','pth-time','0:00 / 0:00');
 timeEl.id='studio-time-'+id;
 var spacer=el('span','pth-spacer');
 var muteBtn=btn('pth-ctrl','Mute narration',icon('vol'));
 muteBtn.id='studio-mute-'+id;
 var volWrap=el('span','pth-vol-wrap');
 var vol=document.createElement('input');
 vol.type='range';vol.min='0';vol.max='1';vol.step='0.05';vol.value='1';
 vol.setAttribute('aria-label','Volume');
 volWrap.appendChild(vol);
 var fsBtn=btn('pth-ctrl','Fullscreen',icon('full'));
 /* Player55: YouTube-like autoplay toggle immediately before the
    fullscreen icon. Persisted; controls next-lesson autoplay. */
 var autoBtn=btn('pth-ctrl pth-autoplay-toggle','Autoplay next lesson','');
 function paintAutoBtn(){
  autoBtn.setAttribute('aria-pressed',autoNextOn?'true':'false');
  autoBtn.title=autoNextOn?'Autoplay is on':'Autoplay is off';
  autoBtn.setAttribute('aria-label',autoBtn.title);
  autoBtn.innerHTML='<img class="pth-autoplay-icon" src="/assets/autoplay-'+(autoNextOn?'on':'off')+'.png" alt="" aria-hidden="true">';
 }
 paintAutoBtn();
 var credit=el('p','pth-icon-credit');
 credit.innerHTML='Autoplay icons by <a href="https://www.flaticon.com/free-icons/autoplay" title="autoplay icons" rel="noopener">yaicon - Flaticon</a>';
 var foot=document.querySelector('footer');
 if(foot)foot.appendChild(credit);else player.insertAdjacentElement('afterend',credit);
 autoBtn.addEventListener('click',function(ev){
  ev.stopPropagation();
  autoNextOn=!autoNextOn;
  try{localStorage.setItem('pth-autoplay-next',autoNextOn?'1':'0');}catch(e){}
  paintAutoBtn();
  if(!autoNextOn){nextCancelled=true;stopNextCountdown();}
  else nextCancelled=false;
  showControls();
 });
 /* Coursera reference order: play, volume, back 10, time, forward 10,
    speed, autoplay, fullscreen, Previous, Next. */
 [playBtn,muteBtn,volWrap,backBtn2,timeEl,fwdBtn,speedBtn,spacer,autoBtn,fsBtn,backBtn,contBtn]
  .forEach(function(n){row.appendChild(n);});
 playBtn.addEventListener('click',function(ev){ev.stopPropagation();togglePlay();});
 backBtn2.addEventListener('click',function(ev){ev.stopPropagation();seekTo(virt()-10,false);showControls();});
 fwdBtn.addEventListener('click',function(ev){ev.stopPropagation();seekTo(virt()+10,false);showControls();});
 speedBtn.addEventListener('click',function(ev){
  ev.stopPropagation();
  if(gated())return;
  if(st()&&typeof studioCycleSpeed==='function')studioCycleSpeed(id);
  else if(audio){
   var speeds=[0.75,1,1.25,1.5],i=speeds.indexOf(audio.playbackRate||1);
   audio.playbackRate=speeds[(i+1)%speeds.length];
  }
  syncAll();
 });
 muteBtn.addEventListener('click',function(ev){
  ev.stopPropagation();
  if(gated())return;
  if(st()&&typeof studioToggleMute==='function')studioToggleMute(id);
  else if(audio)audio.muted=!audio.muted;
  syncAll();
 });
 vol.addEventListener('input',function(ev){
  ev.stopPropagation();
  if(!audio||gated())return;
  audio.volume=parseFloat(vol.value);
  audio.muted=audio.volume===0;
  if(typeof studioSetVolume==='function')studioSetVolume(id,vol.value);
  syncAll();
 });
 vol.addEventListener('click',function(ev){ev.stopPropagation();});
 vol.addEventListener('pointerdown',function(){controlsHeld=true;showControls();});
 ['pointerup','pointercancel'].forEach(function(ev){vol.addEventListener(ev,function(){controlsHeld=false;showControls();});});
 /* seek */
 var dragging=false;
 function paintSeek(frac){
  frac=isFinite(frac)?Math.max(0,Math.min(1,frac)):0;
  slider.value=Math.round(frac*1000);
  slider.style.setProperty('--pth-seek',(frac*100)+'%');
 }
 function syncSeek(){
  var tot=total();
  var cur=tot?Math.min(virt(),tot):virt();
  if(!dragging)paintSeek(tot?cur/tot:0);
  timeEl.textContent=fmt(cur)+' / '+fmtTotal(tot);
 }
 function fracAt(ev){
  var r=progress.getBoundingClientRect();
  return r.width?Math.max(0,Math.min(1,(ev.clientX-r.left)/r.width)):0;
 }
 var dragFrac=0;
 function dragStart(x){dragging=true;controlsHeld=true;showControls();dragFrac=fracAt({clientX:x});paintSeek(dragFrac);var tot=total();if(tot)timeEl.textContent=fmt(dragFrac*tot)+' / '+fmtTotal(tot);}
 function dragMove(x){if(!dragging)return;dragFrac=fracAt({clientX:x});paintSeek(dragFrac);var tot=total();if(tot)timeEl.textContent=fmt(dragFrac*tot)+' / '+fmtTotal(tot);}
 function dragEnd(x){if(!dragging)return;dragging=false;controlsHeld=false;if(typeof x==='number')dragFrac=fracAt({clientX:x});var tot=total();if(tot)seekTo(dragFrac*tot,false);showControls();setTimeout(syncSeek,150);}
 progress.addEventListener('pointerdown',function(ev){ev.preventDefault();ev.stopPropagation();try{progress.setPointerCapture(ev.pointerId);}catch(e){}dragStart(ev.clientX);});
 progress.addEventListener('pointermove',function(ev){if(dragging){ev.preventDefault();dragMove(ev.clientX);}});
 progress.addEventListener('pointerup',function(ev){ev.preventDefault();ev.stopPropagation();dragEnd(ev.clientX);});
 progress.addEventListener('pointercancel',function(){dragEnd();syncSeek();});
 progress.addEventListener('touchstart',function(ev){ev.preventDefault();ev.stopPropagation();dragStart(ev.touches[0].clientX);},{passive:false});
 progress.addEventListener('touchmove',function(ev){ev.preventDefault();dragMove(ev.touches[0].clientX);},{passive:false});
 progress.addEventListener('touchend',function(ev){ev.preventDefault();ev.stopPropagation();dragEnd(ev.changedTouches[0].clientX);},{passive:false});
 progress.addEventListener('touchcancel',function(){dragEnd();syncSeek();});
 slider.addEventListener('input',function(ev){
  ev.stopPropagation();paintSeek((parseFloat(slider.value)||0)/1000);
 });
 slider.addEventListener('change',function(ev){
  ev.stopPropagation();showControls();var tot=total();
  if(tot)seekTo((parseFloat(slider.value)||0)/1000*tot,false);
 });
 slider.addEventListener('keydown',function(ev){
  var step=ev.key==='ArrowRight'?10:ev.key==='ArrowLeft'?-10:0;
  if(step){ev.preventDefault();seekTo(virt()+step,false);}
 });
 /* centre controls */
 var centre=el('div','pth-centre');
 var cBack=btn('pth-cbtn','Back 10 seconds',icon('back'));
 var cPlay=btn('pth-cbtn pth-cbtn-main','Play lesson',icon('play'));
 var cFwd=btn('pth-cbtn','Forward 10 seconds',icon('fwd'));
 centre.appendChild(cBack);centre.appendChild(cPlay);centre.appendChild(cFwd);
 player.appendChild(centre);
 cBack.addEventListener('click',function(ev){ev.stopPropagation();seekTo(virt()-10,false);showControls();});
 cPlay.addEventListener('click',function(ev){ev.stopPropagation();togglePlay();showControls();});
 cFwd.addEventListener('click',function(ev){ev.stopPropagation();seekTo(virt()+10,false);showControls();});
 canvas.addEventListener('click',function(ev){
  if(ev.target.closest&&ev.target.closest('button,a,input,select,textarea,.pth-bar,.pth-centre'))return;
  if(player.classList.contains('pth-hide-controls')){showControls();return;}
  togglePlay();showControls();
 });
 /* Player42: taps on bar/centre gaps do nothing. They must
    not fall through to canvas toggle or any navigation. Only real
    buttons/inputs inside those zones act. */
 player.addEventListener('click',function(ev){
  var t=ev.target;
  if(t.closest&&t.closest('.pth-bar,.pth-centre')&&!t.closest('button,a,input,select,textarea')){
   ev.preventDefault();ev.stopPropagation();showControls();
  }
 },true);
 /* Player53 auto-hide (20 Dec 2026): every control (seek, buttons,
    Previous/Next, speed, volume, fullscreen, centre, close cross)
    disappears 2s after play starts and 2s after the last
    interaction. Tap/move/focus brings them back. Paused,
    dragging, countdown visible or
    keyboard focus keeps controls visible. */
 var hideTimer=null,controlsHeld=false;
 function controlsPinned(){
  if(!audio||audio.paused||audio.ended)return true;
  if(dragging||controlsHeld)return true;
  if(typeof menuOpen!=='undefined'&&menuOpen)return true;
  var ae=document.activeElement;
  if(ae&&player.contains(ae)){
   try{if(ae.matches(':focus-visible'))return true;}catch(e){}
  }
  return false;
 }
 function scheduleHide(){
  if(hideTimer){clearTimeout(hideTimer);hideTimer=null;}
  if(controlsPinned())return;
  hideTimer=setTimeout(function(){
   hideTimer=null;
   if(!controlsPinned())player.classList.add('pth-hide-controls');
  },2000);
 }
 function showControls(){
  player.classList.remove('pth-hide-controls');
  centre.classList.toggle('pth-show',!(audio&&!audio.paused));
  scheduleHide();
 }
 /* Screen wake lock while playing (YouTube behaviour); release on
    pause/end/hide, reacquire on visibility return while playing. */
 var wakeLock=null;
 function requestWake(){
  if(!navigator.wakeLock||wakeLock||document.hidden)return;
  if(!(audio&&!audio.paused&&!audio.ended))return;
  navigator.wakeLock.request('screen').then(function(w){
   wakeLock=w;
   w.addEventListener('release',function(){if(wakeLock===w)wakeLock=null;});
  }).catch(function(){});
 }
 function releaseWake(){
  if(wakeLock){var w=wakeLock;wakeLock=null;try{w.release();}catch(e){}}
 }
 if(audio){
  audio.addEventListener('play',requestWake);
  audio.addEventListener('playing',requestWake);
  audio.addEventListener('pause',releaseWake);
  audio.addEventListener('ended',releaseWake);
 }
 document.addEventListener('visibilitychange',function(){
  if(document.hidden)releaseWake();else requestWake();
 });
 ['mousemove','touchstart','pointerdown','click','focusin','keydown'].forEach(function(ev){
  player.addEventListener(ev,showControls,{passive:true});
 });
 player.addEventListener('focusout',function(){setTimeout(showControls,0);});
 player.addEventListener('mouseleave',scheduleHide);
 if(audio){
  audio.addEventListener('play',showControls);
  audio.addEventListener('playing',showControls);
  audio.addEventListener('pause',showControls);
  audio.addEventListener('ended',showControls);
 }
 /* fullscreen: native, pseudo fallback for iPhone Safari */
 var closeBtn=btn('pth-fs-close','Close fullscreen',icon('x'));
 player.appendChild(closeBtn);
 function isFs(){
  return document.fullscreenElement===player||player.classList.contains('pth-pseudo-fs');
 }
 function enterFs(){
  if(isFs())return;
  function pseudo(){
   player.classList.add('pth-pseudo-fs');
   document.body.classList.add('pth-fs-on');
   document.body.style.overflow='hidden';
  }
  var req=player.requestFullscreen||player.webkitRequestFullscreen;
  if(req){
   try{
    var p=req.call(player);
    if(p&&p.catch)p.catch(pseudo);
    setTimeout(function(){if(!document.fullscreenElement&&!player.classList.contains('pth-pseudo-fs'))pseudo();},600);
   }catch(e){pseudo();}
  }else pseudo();
  try{
   if(screen.orientation&&screen.orientation.lock){
    var lp=screen.orientation.lock('landscape');
    if(lp&&lp.catch)lp.catch(function(){});
   }
  }catch(e){}
 }
 function exitFs(){
  if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen();
  player.classList.remove('pth-pseudo-fs');
  document.body.classList.remove('pth-fs-on');
  document.body.style.overflow='';
  try{if(screen.orientation&&screen.orientation.unlock)screen.orientation.unlock();}catch(e){}
 }
 function toggleFs(){if(isFs())exitFs();else enterFs();}
 fsBtn.addEventListener('click',function(ev){ev.stopPropagation();toggleFs();showControls();});
 closeBtn.addEventListener('click',function(ev){ev.stopPropagation();exitFs();showControls();});
 window.studioFullscreen=function(){toggleFs();};
 document.addEventListener('fullscreenchange',function(){
  document.body.classList.toggle('pth-fs-on',!!document.fullscreenElement);
  showControls();
 });
 /* ---- top bar + menu ---- */
 var top=el('div','pth-topbar');
 var brand=el('a','pth-brand');
 brand.href='../';
 brand.setAttribute('aria-label','Payments Training Hub home');
 brand.innerHTML='<span class="pth-brand-logo" aria-hidden="true"><svg viewBox="0 0 1024 1024"><circle cx="512" cy="512" r="504" fill="#0B1B30"/><polygon points="512,360 350,300 190,330 190,700 350,665 512,720" fill="#E8C66A"/><polygon points="512,360 674,300 834,330 834,700 674,665 512,720" fill="#F5D682"/><path d="M512 360v360" stroke="#0B1B30" stroke-width="18"/><polygon points="512,150 585,260 540,260 540,390 484,390 484,260 439,260" fill="#E8C66A"/></svg></span><span class="pth-brand-text">Payments Training Hub</span>';
 top.appendChild(brand);
 var topTitle=el('div','pth-top-title',(moduleLabel?moduleLabel+' \u00B7 ':'')+title);
 topTitle.title=topTitle.textContent;
 top.appendChild(topTitle);
 var progressEl=el('div','pth-progress-label','Your progress 0%');
 top.appendChild(progressEl);
 var menuBtn=btn('pth-menu-btn','Lesson menu',icon('dots'));
 menuBtn.setAttribute('aria-expanded','false');
 top.appendChild(menuBtn);
 document.body.insertBefore(top,document.body.firstChild);
 var menu=el('aside','pth-menu');
 menu.setAttribute('aria-label','Lesson menu');
 menu.hidden=true;
 document.body.appendChild(menu);
 var menuOpen=false;
 function setMenu(on){
  menuOpen=!!on;menu.hidden=!on;
  menuBtn.setAttribute('aria-expanded',on?'true':'false');
  showControls();
 }
 function menuItem(label,fn){
  var b=el('button','pth-menu-item',label);b.type='button';
  b.addEventListener('click',function(){setMenu(false);fn(b);});
  menu.appendChild(b);return b;
 }
 var menuPlay=menuItem('Play',function(){togglePlay();});
 menuItem('Restart lesson',function(){seekTo(0,true);});
 menuItem('Course content',function(){showPanel('Course content');});
 menuItem('Playback speed',function(){speedBtn.click();});
 menuItem('Transcript',function(){showPanel('Transcript');});
 menuItem('Notes',function(){showPanel('Notes');});
 menuItem('Fullscreen',function(){toggleFs();});
 menuBtn.addEventListener('click',function(ev){
  ev.stopPropagation();setMenu(!menuOpen);
 });
 document.addEventListener('click',function(ev){
  if(menuOpen&&!menu.contains(ev.target))setMenu(false);
 });
 document.addEventListener('keydown',function(ev){
  if(ev.key==='Escape'){
   setMenu(false);
   if(player.classList.contains('pth-pseudo-fs'))exitFs();
   return;
  }
  var tag=(ev.target&&ev.target.tagName)||'';
  if(/INPUT|TEXTAREA|SELECT/.test(tag)||ev.target.isContentEditable)return;
  if(ev.key===' '||ev.key==='k'){ev.preventDefault();togglePlay();}
  else if(ev.key==='ArrowRight')seekTo(virt()+10,false);
  else if(ev.key==='ArrowLeft')seekTo(virt()-10,false);
  else if(ev.key==='f')toggleFs();
  else if(ev.key==='m')muteBtn.click();
 });
 /* ---- sync ---- */
 function rowWindow(){
  if(root.classList.contains('pth-has-video'))return;
  var vis=root.querySelector('.studio-scene-vis.active')||root.querySelector('.studio-scene-vis');
  if(!vis)return;
  vis.querySelectorAll('svg').forEach(function(svg){
   svg.setAttribute('preserveAspectRatio','xMidYMid meet');
  });
  var rows=[].slice.call(vis.querySelectorAll('table.explorer-table tbody tr'));
  if(rows.length<=5)return;
  var cur=rows.findIndex(function(r){
   return r.classList.contains('beat-current')||r.classList.contains('field-active');
  });
  if(cur<0)cur=syncBeats();
  var start=Math.max(0,Math.min(cur-2,rows.length-5));
  rows.forEach(function(r,i){
   r.classList.toggle('pth-row-hide',i<start||i>=start+5);
  });
 }
 var lastPlaying=null,lastMuted=null;
 function syncAll(){
  var playing=!!(audio&&!audio.paused);
  /* Player34: centre and bottom share one state, and icons swap only
     when the state changes. Rewriting innerHTML on every timeupdate
     replaced the SVG between mousedown and mouseup, swallowing
     play/pause clicks while playing. */
  if(playing!==lastPlaying){
   lastPlaying=playing;
   playBtn.innerHTML=icon(playing?'pause':'play');
   playBtn.setAttribute('aria-label',playing?'Pause lesson':'Play lesson');
   cPlay.innerHTML=icon(playing?'pause':'play');
   cPlay.setAttribute('aria-label',playing?'Pause lesson':'Play lesson');
   menuPlay.textContent=playing?'Pause':'Play';
  }
  var muted=!!(audio&&(audio.muted||audio.volume===0));
  if(muted!==lastMuted){lastMuted=muted;muteBtn.innerHTML=icon(muted?'mute':'vol');}
  muteBtn.setAttribute('aria-label',muted?'Unmute narration':'Mute narration');
  if(audio&&document.activeElement!==vol)vol.value=audio.muted?0:audio.volume;
  speedBtn.textContent=((audio&&audio.playbackRate)||1)+'x';
  var tot=total(),pct=tot?Math.min(100,Math.round(virt()/tot*100)):0;
  progressEl.textContent='Your progress '+pct+'%';
  syncBeats();syncSeek();syncTranscript(false);rowWindow();
  if(!playing){
   player.classList.remove('pth-hide-controls');
   centre.classList.add('pth-show');
  }
 }
 if(audio){
  ['timeupdate','seeked','seeking','loadedmetadata','durationchange','ratechange','volumechange']
   .forEach(function(ev){audio.addEventListener(ev,syncAll);});
  ['play','playing'].forEach(function(ev){
   audio.addEventListener(ev,function(){syncAll();showControls();});
  });
  ['pause','ended'].forEach(function(ev){
   audio.addEventListener(ev,function(){syncAll();showControls();});
  });
 }
 /* core studio may initialise after gating resolves: rebuild
    data-dependent parts once it appears, then stop polling. */
 var tries=0;
 var poll=setInterval(function(){
  tries++;
  if(st()){
   buildBeats();
   if(!trBuilt)buildTranscript();
   syncAll();
   clearInterval(poll);
  }else if(tries>40)clearInterval(poll);
 },500);
 buildTranscript();
 showPanel('Overview');
 syncAll();showControls();
 try{history.scrollRestoration='manual';}catch(e){} if(!location.hash){window.scrollTo(0,0);requestAnimationFrame(function(){window.scrollTo(0,0);});}
}
function init(){
 /* One bad build must never trap the zero-flash shell: ready is set
    unconditionally so main always paints (scene visible) even if a
    controller step throws in Safari. Drawer markup/code is removed
    from lesson pages entirely (20 Dec 2026). */
 document.querySelectorAll('.lesson-main .studio[id^="studio-"]').forEach(function(r){
  try{ build(r); }catch(e){ if(window.console)console.error('pth build failed',e); }
 });
 /* zero-flash shell deleted: main paints immediately */
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
else init();
[600,1600].forEach(function(ms){setTimeout(init,ms);});
})();
