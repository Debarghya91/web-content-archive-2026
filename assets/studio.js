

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
            wantAutoplay: true, visualTimer: null, visualT: 0, visualMode: false,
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
    studioSetPlayLabel(sampleId); studioDisarmAutoplayRetry(sampleId);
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
  var slider = document.getElementById('studio-slider-' + sampleId);
  if(slider){
    slider.addEventListener('input', function(){
      studioSeekVirtual(sampleId, parseFloat(slider.value));
    });
    /* Scrub state: while the reader drags the slider, timeupdate must not
       fight the thumb. The old code used document.activeElement, but a
       clicked slider keeps focus forever, so the slider froze at the
       clicked value while playback advanced. A drag flag plus a blur on
       release fixes both. */
    var scrubStart = function(){ st.sliderScrubbing = true; };
    var scrubEnd = function(){
      st.sliderScrubbing = false;
      try { slider.blur(); } catch(e){}
      studioRefresh(sampleId);
    };
    slider.addEventListener('pointerdown', scrubStart);
    slider.addEventListener('mousedown', scrubStart);
    slider.addEventListener('touchstart', scrubStart, {passive: true});
    slider.addEventListener('pointerup', scrubEnd);
    slider.addEventListener('mouseup', scrubEnd);
    slider.addEventListener('touchend', scrubEnd);
    slider.addEventListener('change', scrubEnd);
  }
  /* Tapping the canvas toggles play/pause (standard video behaviour).
     The old big play overlay is gone; the control-bar play button is the
     main control, and a tap on the canvas itself also toggles. */
  var canvas = root.querySelector('.studio-canvas');
  if(canvas) canvas.addEventListener('click', function(ev){
    var tgt = ev.target;
    if(tgt && tgt.closest && tgt.closest('button, input, select, a')) return;
    studioTogglePlay(sampleId);
  });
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
  function showControls(){
    if(!player) return;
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
           HOLD at beat 0: do not advance the visuals on their own
           timeline, or the diagram runs ahead of the narration and the
           reader taps Play to find the opening already skipped. The
           sound is retried automatically on the first interaction
           anywhere on the page (any tap, scroll touch or key press),
           not only on the Play button, so the narration starts from 0
           by itself as soon as the browser allows it. */
        studioArmAutoplayRetry(sampleId);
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
    if(!s2 || !s2.audio || !s2.audio.paused){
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
  if(st){ st.wantAutoplay = false; st.audioPlayWanted = false; }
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
  if(typeof pauseAllAudio === 'function') pauseAllAudio();
  /* Start the narration from the audio position (0 after a blocked
     autoplay). Never jump to a visual clock: the visuals no longer run
     ahead of the audio, so there is nothing to catch up to. */
  studioStopVisual(sampleId);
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
  if(l) l.style.display = show ? 'block' : 'none';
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
    var wantPlay = st.wantAutoplay || wasPlaying || !!st.audioPlayWanted;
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
function studioShowUpNext(sampleId){
  var u = document.getElementById('studio-upnext-' + sampleId);
  if(u){
    u.style.display = 'block';
    u.scrollIntoView({behavior: 'smooth', block: 'nearest'});
  }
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
  var tp = document.getElementById('studio-transcript-full-' + sampleId);
  if(tp){
    tp.innerHTML = '';
    st.data.scenes.forEach(function(s){
      var h = document.createElement('h4'); h.textContent = s.title; tp.appendChild(h);
      studioTranscriptParagraphs(s.transcript || '', s.paragraphs || []).forEach(function(tp2){
        var pe2 = document.createElement('p'); pe2.textContent = tp2; tp.appendChild(pe2);
      });
    });
  }
  studioRefresh(sampleId, 0);
  studioSyncStepButtons(sampleId);
}
/* Full current paragraph for the caption (8 Dec 2026): beat.note is
   only the first sentence, so the caption showed a one-liner. The
   narration reads the transcript in order, so the paragraph being
   spoken is found by cumulative paragraph length against the audio
   position (same proportional estimate as the beat timestamps). */
function studioCaptionParagraph(st, scene, t){
  if(!st.captionParas || st.captionParasScene !== st.scene){
    st.captionParas = studioTranscriptParagraphs(scene.transcript || '', scene.paragraphs || []);
    st.captionParasScene = st.scene;
    st.captionParaIdx = -1;
  }
  var paras = st.captionParas;
  if(!paras.length) return {idx: -1, text: ''};
  var total = 0;
  paras.forEach(function(p){ total += p.length + 1; });
  var pos = (scene.duration_sec > 0) ? (t / scene.duration_sec) * total : 0;
  var acc = 0;
  for(var i = 0; i < paras.length; i++){
    acc += paras[i].length + 1;
    if(pos < acc) return {idx: i, text: paras[i]};
  }
  return {idx: paras.length - 1, text: paras[paras.length - 1]};
}
function studioWriteCaption(sampleId, t){return; /* FINAL20261217AM AH sole caption writer, matches transcript */
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  var scene = st.data.scenes[st.scene];
  var beat = (scene.beats || [])[st.beat < 0 ? 0 : st.beat];
  if(!scene || !beat) return;
  var para = studioCaptionParagraph(st, scene, t);
  var key = st.scene + '|' + (st.beat < 0 ? 0 : st.beat) + '|' + para.idx;
  if(st.captionKey === key) return;
  st.captionKey = key;
  st.captionParaIdx = para.idx;
  var cap = document.getElementById('studio-caption-' + sampleId);
  if(cap){
    cap.innerHTML = '';
    var b = document.createElement('b'); b.textContent = beat.title + ': ';
    cap.appendChild(b);
    cap.appendChild(document.createTextNode(para.text || beat.note || ''));
    cap.dataset.captions = st.captions ? 'on' : 'off';
    cap.style.display = st.captions ? 'block' : 'none';
  }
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
  if(beatIdx !== st.beat) studioApplyBeat(sampleId, beatIdx);
  studioAlignApply(sampleId, t);
  studioWriteCaption(sampleId, t);
  var V = st.starts[st.scene] + t;
  var slider = document.getElementById('studio-slider-' + sampleId);
  if(slider && !st.sliderScrubbing) slider.value = Math.round(V / st.total * 1000);
  var tm = document.getElementById('studio-time-' + sampleId);
  if(tm && typeof fmtTime === 'function') tm.textContent = fmtTime(V) + ' / ' + fmtTime(st.total);
  /* Listen card display (15 Nov 2026, fix round 2): this refresh writes
     it as well as the lesson-page wire script. The polish round made
     the wire script the sole writer, and the live retest then showed
     the Listen display stuck at 0:00 on all three sampled lessons
     while this timeline advanced, although the wire script is valid
     and listens to the same element. Both writers read the same audio
     clock and, on a single-scene lesson, the same position, so they
     agree; the redundancy means the display moves even if one writer
     is ever silenced. The slider write keeps the focus guard: the
     wire script owns the slider while it is being dragged. */
  var lt = document.getElementById('pf-audio-time-' + sampleId);
  if(lt && typeof fmtTime === 'function') lt.textContent = fmtTime(V) + ' / ' + fmtTime(st.total);
  var ls = document.getElementById('pf-audio-slider-' + sampleId);
  if(ls && document.activeElement !== ls) ls.value = V;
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
  studioWriteCaption(sampleId, st.audio ? (st.audio.currentTime || 0) : 0);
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
    /* End of the lesson. Show the end state at once (the up-next prompt
       with the next lesson), then auto-advance to the next lesson within
       1 second. If this is the final lesson there is no next lesson, so
       the end state simply stays visible. */
    studioShowUpNext(sampleId);
    studioClearEndTimer(sampleId);
    st.endTimer = setTimeout(function(){
      var nx = st.data.next_id;
      if(nx && typeof goLessonAuto === 'function'){ goLessonAuto(nx); }
      else if(nx && typeof goLesson === 'function'){ goLesson(nx); }
    }, 1000);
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
    studioClearEndTimer(sampleId);
    studioTryPlay(sampleId, true);
  } else {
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
    if(studioSeekBuffered(a, t)){ studioSeekApply(sampleId, t); return; }
    studioSeekGate(sampleId, t);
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
/* Fullscreen the whole player (canvas plus control bar). */
function studioFullscreen(sampleId){
  var root = document.getElementById('studio-' + sampleId);
  var player = root ? root.querySelector('.player') : null;
  if(!player) return;
  if(document.fullscreenElement){
    document.exitFullscreen();
  } else if(player.requestFullscreen){
    player.requestFullscreen();
  }
}
/* Settings popover (volume, captions, replay). One open at a time; a click
   anywhere else closes it. */
function studioToggleSettings(sampleId, ev){
  if(ev) ev.stopPropagation();
  var p = document.getElementById('studio-settings-' + sampleId);
  if(!p) return;
  var open = p.style.display === 'block';
  studioCloseAllSettings();
  p.style.display = open ? 'none' : 'block';
}
function studioCloseAllSettings(){
  var pops = document.querySelectorAll('.ctrl-popover');
  for(var i = 0; i < pops.length; i++){ pops[i].style.display = 'none'; }
}
document.addEventListener('click', function(ev){
  /* Clicks inside the popover (or its settings button wrapper) must not
     close it; the popover itself also stops propagation, so this is a
     second guard for any popover without the inline handler. */
  var t = ev && ev.target;
  if(t && t.closest && (t.closest('.ctrl-popover') || t.closest('.ctrl-settings-wrap'))) return;
  studioCloseAllSettings();
});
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
function studioToggleCaptions(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  st.captions = !st.captions;
  var cap = document.getElementById('studio-caption-' + sampleId);
  if(cap){ cap.dataset.captions = st.captions ? 'on' : 'off'; cap.style.display = st.captions ? 'block' : 'none'; }
  var b = document.getElementById('studio-captions-' + sampleId);
  if(b) b.textContent = st.captions ? 'Captions: On' : 'Captions: Off';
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

/* PLAYER UDEMY V4 (16 Dec 2026): Udemy whole-page player, all lessons.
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
    if(typeof studioSeekVirtual==='function'&&st.total)studioSeekVirtual(id,Math.max(0,Math.min(999,t/st.total*1000)));else if(st.audio){try{st.audio.currentTime=t;}catch(e){}} if(st.audio&&st.audio.paused){var pp=st.audio.play();if(pp&&pp.catch)pp.catch(function(){});}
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
        setTimeout(function(){if(!document.fullscreenElement&&Date.now()-(player.__pfFsExitAB||0)>900)pseudo();},600); /* FINAL20261217AB */
      }catch(e){pseudo();}
    }else pseudo();
    try{if(screen.orientation&&screen.orientation.lock){var lp=screen.orientation.lock(screen.orientation.type||'portrait') /* AV keep orientation */;if(lp&&lp.catch)lp.catch(function(){});}}catch(e){} setTimeout(function(){try{if(screen.orientation&&screen.orientation.lock){var lp2=screen.orientation.lock(screen.orientation.type||'portrait') /* AV keep orientation */;if(lp2&&lp2.catch)lp2.catch(function(){});}}catch(e){}},700);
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
    var st=window.PA_STUDIOS&&PA_STUDIOS[sampleId];if(!st||!isFinite(t))return;
    var a=st.audio;st.pendingSeek=t;
    try{a.currentTime=t;}catch(e){}
    if(typeof studioRefresh==='function')studioRefresh(sampleId,t);
    var p=a.play();if(p&&p.catch)p.catch(function(){});
    setTimeout(function(){st.pendingSeek=null;},800);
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
    scene.beats.forEach(function(b){if(!b.pfuBeatRescaled){b.t0=(b.t0||0)*ratio;b.t1=(b.t1||dur)*ratio;b.pfuBeatRescaled=1;}});scene.duration_sec=dur;st.total=dur;st.starts=[0];st.__pfuRescaled=true;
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
      var vw=980,vh=vis.offsetHeight||506;
      var cap=document.getElementById('studio-caption-'+id);
      var reserve=cw<640?0:92;
      var availH=Math.max(80,ch-reserve);
      var scale=cw/vw; /* FINAL20261217N fill width */
      var x=(cw-vw*scale)/2,y;
      y=vis.querySelector('table')?0:Math.max(0,(availH-vh*scale)/2); /* FINAL20261217H stable fit */
      var _tr='translate('+Math.round(x)+'px,'+Math.round(y)+'px) scale('+scale+')';if(vis.__pfTr!==_tr){vis.__pfTr=_tr;vis.style.transform=_tr;} /* FINAL20261217I */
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
        r.classList.remove('pfu-row-hidden'); /* FINAL20261217H */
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
      /* fullscreen only from fullscreen button, not overlay click */
    },true);


    /* Caption: show the current sentence only, not the whole paragraph. */
    function shortenCaption(){return; /* FINAL20261217AL single source AH only, no prefix */
      var cap=document.getElementById('studio-caption-'+id);if(!cap)return;
      var full=cap.dataset.pfuFull||'';
      var text=cap.textContent||'';
      if(text.length>60&&text!==cap.dataset.pfuShort){full=text;cap.dataset.pfuFull=full;}
      if(!full||full.length<=120)return;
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
        var cb=b.querySelector('input');if(cb)cb.checked=(window.__pfWatched&&window.__pfWatched[i])||false;
      });
      var pct=total?Math.min(100,Math.round(t/total*100)):0;
      ring.style.setProperty('--pfu-p',pct+'%');
      var ri=ring.querySelector('i');if(ri)ri.textContent=pct+'%';
      if(slider){slider.style.setProperty('--pfu-seek',(total?t/total*100:0)+'%');if(document.activeElement!==slider)slider.value=total?Math.round(t/total*1000):0;}
      playItem.querySelector('span').textContent=(audio&&!audio.paused)?'Pause':'Play';
      rowWindow();fit();shortenCaption();
    }
    if(audio){
      audio.addEventListener('timeupdate',function(){window.__pfWatched=window.__pfWatched||{};beats.forEach(function(b,i){var lt=audio.__pfLastT||0;if(audio.currentTime>=b.t1-1&&audio.currentTime-lt<2&&lt>=b.t)window.__pfWatched[i]=true;});audio.__pfLastT=audio.currentTime;sync();});
      audio.addEventListener('play',function(){sync();showControls();});
      audio.addEventListener('pause',function(){sync();player.classList.remove('pfu-hide-controls');});
      audio.addEventListener('seeked',sync);
      audio.addEventListener('loadedmetadata',function(){rescaleBeats(id);beats=beatsOf(id);sync();});
    }
    if(slider){var doSeek=function(ev){ev.stopPropagation();var v=parseFloat(slider.value);slider.style.setProperty('--pfu-seek',(v/10)+'%');if(total)seekPlay(id,total*v/1000);};slider.addEventListener('input',doSeek);slider.addEventListener('change',doSeek);slider.addEventListener('click',doSeek);}
    sync();fit();
    if(!location.hash){window.scrollTo(0,0);setTimeout(function(){window.scrollTo(0,0);},350);}
    setInterval(function(){shortenCaption();canvas.querySelectorAll('.pf-sync-card,.pf-udemy-top,.pf-udemy-menu').forEach(function(n){n.remove();});document.body.classList.remove('pf-player-pilot10');},4000);
    [300,1000,2500].forEach(function(ms){setTimeout(function(){sync();fit();},ms);});
  }
  function initAll(){
    document.querySelectorAll('.lesson-main .studio[id^="studio-"]').forEach(build);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initAll);
  else initAll();
  [500,1500,3500].forEach(function(ms){setTimeout(initAll,ms);});
})();


(function(){function tick(){document.querySelectorAll('.studio-caption').forEach(function(cap){if(cap.dataset.pfuClose)return;cap.dataset.pfuClose='1';cap.style.pointerEvents='none';var b=document.createElement('span');b.style.display='none'; /* FINAL20261217AL no caption close/prefix */b.textContent='\u00d7';b.setAttribute('aria-label','Close captions');b.style.cssText='position:absolute;right:4px;top:2px;background:transparent;border:0;color:#fff;font-size:18px;cursor:pointer;padding:2px 8px';b.onclick=function(){cap.style.display='none';cap.dataset.captions='off';var id=cap.id.replace('studio-caption-','');var st=window.PA_STUDIOS&&PA_STUDIOS[id];if(st)st.captions=false;};cap.appendChild(b);});document.querySelectorAll('audio').forEach(function(a){var p=a.closest('.player');if(p)p.classList.toggle('pfu-playing',!a.paused&&!a.ended);});}setInterval(tick,2000);tick();})();


(function(){function tick(){document.querySelectorAll('.player.pf-pseudo-fullscreen').forEach(function(p){if(p.querySelector('.pfu-close-fs'))return;var b=document.createElement('button');b.className='pfu-close-fs';b.textContent='\u00d7 Close';b.style.cssText='position:absolute;right:14px;top:14px;z-index:999;background:rgba(0,0,0,.75);color:#fff;border:1px solid #fff;border-radius:8px;padding:10px 14px;font-size:16px';b.onclick=function(ev){ev.stopPropagation();p.classList.remove('pf-pseudo-fullscreen');document.body.style.overflow='';b.remove();window.dispatchEvent(new Event('resize'));};p.appendChild(b);});}setInterval(tick,1000);tick();})();

/* PLAYER FINAL20261217 */
(function(){
 function fmt(s){s=Math.max(0,Math.floor(s||0));return Math.floor(s/60)+':'+('0'+s%60).slice(-2)}
 function clean(){
  document.querySelectorAll('.pf-float-audio,[class*="float-audio"],.studio-play-overlay,.studio-play-circle').forEach(function(n){n.remove()});
  document.querySelectorAll('body > div,body > button').forEach(function(n){var t=(n.textContent||'').trim();if(/^(Playing|Paused)\b/.test(t)&&t.length<180&&!n.closest('.player'))n.remove()});
  if(window.PA_STUDIOS)Object.keys(PA_STUDIOS).forEach(function(id){var st=PA_STUDIOS[id];if(st&&!st.__pfFinalCap){st.captions=false;st.__pfFinalCap=1}});
  document.querySelectorAll('.studio-caption').forEach(function(c){if(!c.dataset.pfUserCap&&!c.dataset.pfUserCapB){c.dataset.captions='off' /* FINAL20261217AB */;c.style.display='none'}});
  document.querySelectorAll('[id^="studio-captions-"]').forEach(function(b){if(!b.dataset.pfUserCap)b.textContent='Captions: Off'});
  try{var s=JSON.stringify(localStorage).toLowerCase();if(/premium|all-in-one|allinone|owner/.test(s))document.body.classList.add('pf-premium')}catch(e){}
  document.querySelectorAll('audio').forEach(function(a){
   if(a.dataset.pfFinal)return;a.dataset.pfFinal='1';var last=a.currentTime||0;
   a.addEventListener('timeupdate',function(){var now=a.currentTime;if(now-last>2||now<last-2){/* seek: no tick */}last=now});
   a.addEventListener('loadedmetadata',function(){var d=fmt(a.duration);document.querySelectorAll('.ctrl-time,[id^="pf-audio-time-"]').forEach(function(n){n.textContent=fmt(a.currentTime)+' / '+d});document.querySelectorAll('.lesson-meta-line').forEach(function(n){n.textContent=n.textContent.replace(/Narration\s+\d+:\d+/,'Narration '+d)})});
  });
 }
 var oldToggle=window.studioToggleCaptions;
 if(oldToggle&&!oldToggle.__pfFinal){window.studioToggleCaptions=function(id){var c=document.getElementById('studio-caption-'+id);if(c)c.dataset.pfUserCap='1';var b=document.getElementById('studio-captions-'+id);if(b)b.dataset.pfUserCap='1';oldToggle(id);if(c){c.dataset.captions=c.style.display==='none'?'off':'on'}};window.studioToggleCaptions.__pfFinal=1}
 clean();setInterval(clean,1500);
})();

(function(){function clean(){document.querySelectorAll('.pfu-side-close').forEach(function(n){n.remove()})}clean();setInterval(clean,1500);
document.addEventListener('click',function(ev){document.querySelectorAll('.pfu-layout:not(.pfu-sidebar-closed)').forEach(function(l){var s=l.querySelector('.pfu-sidebar');if(s&&!s.contains(ev.target)&&!ev.target.closest('[aria-label="Course content"],.player,.pfu-tabs,.pfu-dots,.pfu-menu'))l.classList.add('pfu-sidebar-closed')})},true);})();

/* PLAYER FINAL20261217B */
(function(){
 function idOf(root){return (root.id||'').replace(/^studio-/,'')}
 function panelFor(tabs){
  var p=tabs.nextElementSibling;
  if(!p||!p.classList.contains('pfu-tabpanel')){p=document.createElement('div');p.className='pfu-tabpanel';p.style.setProperty('display','block','important');tabs.insertAdjacentElement('afterend',p);}
  return p;
 }
 function showTab(tabs,name){
  var y=window.scrollY,panel=panelFor(tabs),studio=tabs.closest('.studio'),id=studio?idOf(studio):'';
  tabs.querySelectorAll('button').forEach(function(b){b.classList.toggle('pfu-tab-on',b.textContent.trim()===name);b.setAttribute('aria-selected',b.textContent.trim()===name?'true':'false')});
  var stash=studio&&studio.querySelector('.pfu-tab-stash');
  if(!stash&&studio){stash=document.createElement('div');stash.className='pfu-tab-stash';stash.style.display='none';studio.appendChild(stash);}
  [...panel.children].forEach(function(n){if(n.classList.contains('pfu-panel-close'))n.remove();else if(stash)stash.appendChild(n);});
  panel.innerHTML='';
  if(name!=='Overview'){var x=document.createElement('button');x.type='button';x.className='pfu-panel-close';x.textContent='Close';x.addEventListener('click',function(ev){ev.preventDefault();showTab(tabs,'Overview')});panel.appendChild(x);}
  var node=null;
  if(name==='Overview')node=studio&&studio.querySelector('.pfu-overview');
  else if(name==='Transcript'){node=document.getElementById('studio-transcript-details-'+id);if(node)node.open=true;}
  else if(name==='Notes'){node=document.getElementById('studio-note-editor-'+id);if(node){node.style.display='block';var ta=document.getElementById('studio-note-text-'+id);if(ta){try{ta.value=localStorage.getItem('pa-note-'+id)||ta.value}catch(e){}}}}
  else if(name==='Resources')node=document.getElementById('pf-sources-'+id.replace(/^studio-/,''))||document.querySelector('[id^="pf-sources-"]');
  if(node)panel.appendChild(node);else{var d=document.createElement('p');d.textContent=name+' is not available for this lesson.';panel.appendChild(d);}
  if(name==='Notes'){var t2=document.getElementById('studio-note-text-'+id);if(t2)try{t2.focus({preventScroll:true})}catch(e){}}
  requestAnimationFrame(function(){window.scrollTo(0,y)});
 }
 function setupTabs(){
  document.querySelectorAll('.pfu-tabs').forEach(function(tabs){
   if(tabs.dataset.pfFinalB)return;tabs.dataset.pfFinalB='1';
   var panel=panelFor(tabs),studio=tabs.closest('.studio');
   var ov=studio&&studio.querySelector('.pfu-overview');if(ov)panel.appendChild(ov);
   var tr=studio&&studio.querySelector('[id^="studio-transcript-details-"]');if(tr)tr.open=false;
   tabs.addEventListener('click',function(ev){
    var b=ev.target.closest('button');if(!b)return;
    ev.preventDefault();ev.stopPropagation();ev.stopImmediatePropagation();
    showTab(tabs,b.textContent.trim());
   },true);
  });
 }
 function clean(){
  document.querySelectorAll('.pf-player-card,.pf-float-audio,[class*="float-audio"],[id^="pf-audio-status-"],.pfu-side-close,.studio-play-overlay,.studio-play-circle').forEach(function(n){n.remove()});
  document.querySelectorAll('body > div,body > button,body > a').forEach(function(n){var t=(n.textContent||'').trim();var s=getComputedStyle(n);if((s.position==='fixed'||s.position==='sticky')&&/^(Playing|Paused)\b/.test(t)&&t.length<200)n.remove()});
  var tops=document.querySelectorAll('.pfu-topbar');tops.forEach(function(n,i){if(i>0)n.remove()});
  try{[localStorage,sessionStorage].forEach(function(store){Object.keys(store).forEach(function(k){if(/caption/i.test(k))store.removeItem(k)})})}catch(e){}
  if(window.PA_STUDIOS)Object.keys(PA_STUDIOS).forEach(function(id){var st=PA_STUDIOS[id],cap=document.getElementById('studio-caption-'+id),btn=document.getElementById('studio-captions-'+id);
   if(cap&&!cap.dataset.pfUserCapB&&!cap.dataset.pfUserCap){st.captions=false /* FINAL20261217AB */;cap.dataset.captions='off';cap.style.display='none';if(btn)btn.textContent='Captions: Off'}});
  try{var s=(JSON.stringify(localStorage)+JSON.stringify(sessionStorage)).toLowerCase();if(/premium|all-in-one|allinone|owner|integrated/.test(s)||document.querySelector('[data-premium="true"],.pa-premium-banner'))document.body.classList.add('pf-premium')}catch(e){}
  setupTabs();
  document.querySelectorAll('.studio-scene-vis tr').forEach(function(tr){if(!tr.dataset.pfFinalCRow){tr.dataset.pfFinalCRow='1';}tr.style.setProperty('opacity','1','important');tr.classList.remove('pfu-row-hidden'); /* FINAL20261217H */});
  var brand=document.querySelector('.pfu-brand');if(brand&&!brand.querySelector('.pfu-premium-pill')){var pill=document.createElement('span');pill.className='pfu-premium-pill';pill.textContent='PREMIUM';void pill; /* FINAL20261217AJ no premium pill fight */}
  document.querySelectorAll('.studio-scene-vis td').forEach(function(td){var _rAB=td.closest?td.closest('tr'):null;var _bgAB=(_rAB&&(_rAB.classList.contains('beat-current')||_rAB.classList.contains('field-active')))?'#FDE68A':'#FFFFFF';if(td.__pfBgAB!==_bgAB){td.__pfBgAB=_bgAB;td.style.setProperty('background',_bgAB,'important');} /* FINAL20261217AB no yellow blink */td.style.setProperty('color','#0B1B30','important');td.style.setProperty('opacity','1','important');td.style.setProperty('white-space','normal','important');td.style.setProperty('text-align','left','important');td.style.setProperty('overflow','visible','important')});
  document.querySelectorAll('.pfu-prev,.pfu-next').forEach(function(btn){
   if(btn.dataset.pfFinalBArrow)return;btn.dataset.pfFinalBArrow='1';
   var isNext=btn.classList.contains('pfu-next');
   btn.setAttribute('aria-label',isNext?'Next lesson':'Previous lesson');btn.title=isNext?'Next lesson':'Previous lesson';
   btn.addEventListener('click',function(ev){
    ev.preventDefault();ev.stopPropagation();ev.stopImmediatePropagation();
    var id=null;
    document.querySelectorAll('button[onclick]').forEach(function(b){var oc=b.getAttribute('onclick')||'';var m=oc.match(/goLesson(?:Auto)?\('([^']+)'\)/);if(!m)return;
     if(isNext&&(b.classList.contains('go-next')||/Next lesson/.test(b.textContent)))id=m[1];
     if(!isNext&&/Previous lesson/.test(b.textContent))id=m[1];});
    if(id){var ext=/\.html$/.test(location.pathname)?'.html':'';location.href=id+ext;}
   },true);
  });
 }
 var prevToggle=window.studioToggleCaptions;
 if(prevToggle&&!prevToggle.__pfFinalB){window.studioToggleCaptions=function(id){var c=document.getElementById('studio-caption-'+id);if(c)c.dataset.pfUserCapB='1';prevToggle(id);var st=window.PA_STUDIOS&&PA_STUDIOS[id];if(c&&st){c.dataset.captions=st.captions?'on':'off';c.style.display=st.captions?'block':'none'}};window.studioToggleCaptions.__pfFinalB=1}
 window.studioOpenTranscript=function(id){var tabs=document.querySelector('.pfu-tabs');if(tabs)showTab(tabs,'Transcript')};
 window.pfOpenTranscript=window.studioOpenTranscript;
 window.pfToggleNote=function(id){var tabs=document.querySelector('.pfu-tabs');if(tabs)showTab(tabs,'Notes')};
 document.addEventListener('pointerdown',function(ev){
  document.querySelectorAll('.pfu-layout:not(.pfu-sidebar-closed)').forEach(function(l){var s=l.querySelector('.pfu-sidebar');
   if(s&&!s.contains(ev.target)&&!ev.target.closest('[aria-label="Course content"],.pfu-dots,.pfu-menu,.player,.pfu-tabs'))l.classList.add('pfu-sidebar-closed')});
 },true);
 document.addEventListener('click',function(ev){var a=ev.target.closest&&ev.target.closest('a[href^="#pf-sources-"],a.pfu-side-res');if(a){ev.preventDefault();var tabs=document.querySelector('.pfu-tabs');if(tabs)showTab(tabs,'Resources')}},true);
 document.querySelectorAll('audio').forEach(function(a){a.addEventListener('seeked',function(){
  if(window.PA_STUDIOS)Object.keys(PA_STUDIOS).forEach(function(id){var st=PA_STUDIOS[id];if(st.audio===a){st.beat=-1;if(st.align)st.align.key='';if(typeof studioRefresh==='function')studioRefresh(id,a.currentTime)}});
 })});
 clean();setInterval(clean,1200);
 if(window.MutationObserver)new MutationObserver(function(){clean()}).observe(document.body,{childList:true,subtree:false});
})();

/* PLAYER FINAL20261217C */


/* PLAYER FINAL20261217D scene AC guard: table window never empty, never cut */
(function(){
 function guard(){
  document.querySelectorAll('.studio-scene-vis table').forEach(function(tb){
   var rows=[].slice.call(tb.querySelectorAll('tbody tr'));
   if(!rows.length)return;
   var cur=rows.findIndex(function(r){return r.classList.contains('beat-current')||r.classList.contains('field-active')});
   if(cur<0)cur=0;
   var WIN=window.innerWidth<640?4:5,start=cur===0?0:Math.max(0,Math.min(cur-1,Math.max(0,rows.length-WIN))); /* FINAL20261217H */
   rows.forEach(function(r,i){
    var show=i>=start&&i<start+WIN;
    r.style.setProperty('display',show?'table-row':'none','important');
    r.style.setProperty('opacity','1','important');
    r.style.setProperty('visibility','visible','important');
   });
   tb.querySelectorAll('thead th').forEach(function(th){
    th.style.setProperty('white-space','nowrap','important');
    th.style.setProperty('word-break','normal','important');
    th.style.setProperty('overflow-wrap','normal','important');
   });
  });
 }
 guard();setInterval(guard,900);
 document.addEventListener('seeked',guard,true);
})();

/* PLAYER FINAL20261217D2 guard */
(function(){
 function premium(){
  try{
   var s='';
   [localStorage,sessionStorage].forEach(function(st){Object.keys(st).forEach(function(k){s+=' '+k+' '+(st.getItem(k)||'').slice(0,300);});});
   s=s.toLowerCase();
   var entitled=/premium|all-in-one|allinone|owner|integrated|entitlement|subscription|purchased|career.?vault|plan[^a-z]{0,3}(pro|paid|premium)/.test(s);
   var signedIn=/sb-[a-z0-9-]+-auth-token|supabase\.auth|pa-auth|auth-token/.test(s);
   var gate=document.querySelector('[data-pa-gate-hidden="true"],#pa-buy-prompt-overlay:not([style*="none"])');
   var playable=!!document.querySelector('.lesson-main audio[src],.lesson-main audio source[src]');
   if(entitled||(signedIn&&playable&&!gate)||document.querySelector('[data-premium="true"],.pa-premium-banner,[class*="premium-pill"]'))
     document.body.classList.add('pf-premium');
  }catch(e){}
  var brand=document.querySelector('.pfu-brand');
  if(brand&&!brand.querySelector('.pfu-premium-pill')){
    var pill=document.createElement('span');pill.className='pfu-premium-pill';pill.textContent='PREMIUM';void pill; /* FINAL20261217AJ no premium pill fight */
  }
 }
 function guard(){
  premium();
  if(window.PA_STUDIOS)Object.keys(PA_STUDIOS).forEach(function(id){
   var st=PA_STUDIOS[id];if(!st||!st.audio||!st.data)return;
   var t=st.audio.currentTime||0;
   /* Start/step sync: at 0 always step 1; after seek refresh beat. */
   if(t<0.5&&st.beat!==0){st.beat=-1;if(st.align)st.align.key='';if(typeof studioRefresh==='function')studioRefresh(id,0);}
   var vis=document.getElementById('studio-vis-'+id+'-'+st.scene);
   if(vis){
    vis.querySelectorAll('.beat-frame').forEach(function(fr){
      var on=parseInt(fr.getAttribute('data-frame'),10)===(st.beat<0?0:st.beat);
      fr.classList.toggle('active',on);
      fr.style.setProperty('opacity',on?'1':'0','important');
      fr.style.setProperty('visibility',on?'visible':'hidden','important');
    });
    /* Scene never panned above player / header never cut. */
    var canvas=vis.closest?vis.closest('.studio-canvas'):null;
    if(canvas){
      var cw=canvas.clientWidth,ch=canvas.clientHeight;
      if(cw&&ch){
        var scale=cw/980,avail=Math.max(80,ch-(cw<640?0:92));
        var vh=vis.offsetHeight||506;
        /* table window handled below; clamp pan so top stays visible
           until current row would leave the stage */
        var y=0;
        if(vh*scale>avail){
          var cur=vis.querySelector('tr.beat-current,tr.field-active');
          if(cur&&cur.offsetTop*scale>avail*0.55)
            y=Math.max(avail-vh*scale,avail*0.45-cur.offsetTop*scale);
        }else y=(avail-vh*scale)/2;
        /* FINAL20261217H stable: no D2 pan */
        vis.style.setProperty('transform-origin','0 0','important');
      }
    }
   }
  });
  document.querySelectorAll('.studio-scene-vis table').forEach(function(tb){
   var rows=[].slice.call(tb.querySelectorAll('tbody tr'));if(!rows.length)return;
   var cur=rows.findIndex(function(r){return r.classList.contains('beat-current')||r.classList.contains('field-active');});
   if(cur<0)cur=0;
   var WIN=window.innerWidth<640?4:5,start=cur===0?0:Math.max(0,Math.min(cur-1,Math.max(0,rows.length-WIN))); /* FINAL20261217H */
   if(cur===0)start=0;
   rows.forEach(function(r,i){
     var show=i>=start&&i<start+WIN;
     r.style.setProperty('display',show?'table-row':'none','important');
     r.style.setProperty('opacity','1','important');
     r.style.setProperty('visibility','visible','important');
     r.querySelectorAll('td').forEach(function(td){
       td.style.setProperty('display','table-cell','important');
       (function(_bg){if(td.__pfBgAB!==_bg){td.__pfBgAB=_bg;td.style.setProperty('background',_bg,'important');}})(r.classList.contains('beat-current')||r.classList.contains('field-active')?'#FDE68A':'#FFFFFF'); /* FINAL20261217AB */
       td.style.setProperty('color','#0B1B30','important');
       td.style.setProperty('opacity','1','important');
       td.style.setProperty('white-space','normal','important');
       td.style.setProperty('overflow','visible','important');
     });
   });
   var thead=tb.querySelector('thead');
   if(thead)thead.style.setProperty('display','table-header-group','important');
   tb.style.setProperty('display','table','important');
   tb.querySelectorAll('thead th').forEach(function(th){
     th.style.setProperty('display','table-cell','important');
     th.style.setProperty('white-space','nowrap','important');
     th.style.setProperty('word-break','normal','important');
     th.style.setProperty('overflow-wrap','normal','important');
     th.style.setProperty('color','#fff','important');
     th.style.setProperty('background','#14365E','important');
     th.style.setProperty('opacity','1','important');
   });
  });
 }
 guard();setInterval(guard,700);
 document.addEventListener('seeked',function(){setTimeout(guard,30);},true);
 document.addEventListener('loadedmetadata',function(){setTimeout(guard,30);},true);
})();

/* PLAYER FINAL20261217E guard */
(function(){
 function killPill(){
  document.querySelectorAll('.pf-player-card,.pf-float-audio,[class*="float-audio"],[id^="pf-audio-status-"],.pfu-side-close,.studio-play-overlay,.studio-play-circle').forEach(function(n){n.remove()});
  document.querySelectorAll('body > div,body > button,body > a').forEach(function(n){var t=(n.textContent||'').trim();var s=getComputedStyle(n);if((s.position==='fixed'||s.position==='sticky')&&/^(Playing|Paused)\b/.test(t)&&t.length<220)n.remove()});
 }
 function premium(){
  var signed=false;try{[localStorage,sessionStorage].forEach(function(st){Object.keys(st).forEach(function(k){if(/auth-token|supabase|pa-auth|premium|entitlement|owner|integrated|subscription/i.test(k+' '+(st.getItem(k)||'').slice(0,200)))signed=true;});});}catch(e){}
  var playable=!!document.querySelector('.lesson-main audio');
  if(signed||playable)document.body.classList.add('pf-premium');
  var brand=document.querySelector('.pfu-brand');
  if(brand&&!brand.querySelector('.pfu-premium-pill')){var p=document.createElement('span');p.className='pfu-premium-pill';p.textContent='PREMIUM';void p; /* FINAL20261217AJ */}
 }
 function guard(){
  killPill();premium();
  if(window.PA_STUDIOS)Object.keys(PA_STUDIOS).forEach(function(id){
   var st=PA_STUDIOS[id];if(!st||!st.audio)return;
   if((st.audio.currentTime||0)<0.5&&st.beat!==0){st.beat=-1;if(st.align)st.align.key='';if(typeof studioRefresh==='function')studioRefresh(id,0);}
   var vis=document.getElementById('studio-vis-'+id+'-'+st.scene);
   if(vis){var frames=vis.querySelectorAll('.beat-frame');var any=false;
    frames.forEach(function(fr){var on=parseInt(fr.getAttribute('data-frame'),10)===(st.beat<0?0:st.beat);fr.classList.toggle('active',on);if(on)any=true;});
    if(frames.length&&!any)frames[0].classList.add('active');
    vis.style.setProperty('opacity','1','important');vis.style.setProperty('visibility','visible','important');
   }
  });
  document.querySelectorAll('.studio-scene-vis table').forEach(function(tb){
   var rows=[].slice.call(tb.querySelectorAll('tbody tr'));if(!rows.length)return;
   var cur=rows.findIndex(function(r){return r.classList.contains('beat-current')||r.classList.contains('field-active')});if(cur<0)cur=0;
   var WIN=window.innerWidth<640?4:5,start=cur===0?0:Math.max(0,Math.min(cur-1,Math.max(0,rows.length-WIN))); /* FINAL20261217H */
   rows.forEach(function(r,i){var show=i>=start&&i<start+WIN;
    r.style.setProperty('display',show?'table-row':'none','important');
    r.style.setProperty('opacity','1','important');r.style.setProperty('visibility','visible','important');
    r.querySelectorAll('td').forEach(function(td){(function(_bg){if(td.__pfBgAB!==_bg){td.__pfBgAB=_bg;td.style.setProperty('background',_bg,'important');}})((r.classList.contains('beat-current')||r.classList.contains('field-active'))?'#FDE68A':'#FFFFFF'); /* FINAL20261217AB */td.style.setProperty('color','#0B1B30','important');td.style.setProperty('opacity','1','important');});
   });
   tb.querySelectorAll('thead th').forEach(function(th){th.style.setProperty('white-space','nowrap','important');th.style.setProperty('word-break','normal','important');th.style.setProperty('overflow-wrap','normal','important');});
  });
 }
 guard();setInterval(guard,700);
 document.addEventListener('seeked',function(){setTimeout(guard,30)},true);
 try{new MutationObserver(function(){killPill()}).observe(document.body,{childList:true,subtree:false});}catch(e){}
})();

/* PLAYER FINAL20261217F guard */
(function(){
 document.querySelectorAll('.bf-paydot,.bf-dot-travel,.bf-pulse').forEach(function(n){n.remove()});
 /* Asset query inconsistency: if this lesson loaded old-query assets, reload once cache-busted */
 try{
  var s=document.querySelector('script[src*="studio.js"]');
  var v=s?(s.getAttribute('src').split('v=')[1]||''):'';
  if(v&&v.indexOf('20261217')!==0&&!sessionStorage.getItem('pfv-f')){
   sessionStorage.setItem('pfv-f','1');
   var u=new URL(location.href);u.searchParams.set('pfv','20261217f');location.replace(u.toString());
  }
 }catch(e){}
 setInterval(function(){document.querySelectorAll('.bf-paydot,.bf-dot-travel,.bf-pulse').forEach(function(n){n.remove()})},900);
})();

/* PLAYER FINAL20261217G guard */
(function(){
 function fmt(s){s=Math.max(0,Math.floor(s||0));return Math.floor(s/60)+':'+('0'+s%60).slice(-2)}
 /* Next/prev arrow: resolve real target, hide if none, never blank */
 function arrowTarget(isNext){
  var id=null;
  document.querySelectorAll('button[onclick],a[onclick]').forEach(function(b){
   var oc=b.getAttribute('onclick')||'',m=oc.match(/goLesson(?:Auto)?\('([^']+)'\)/);if(!m||b.disabled)return;
   if(isNext&&(b.classList.contains('go-next')||/next lesson|go to next/i.test(b.textContent)))id=m[1];
   if(!isNext&&/previous lesson/i.test(b.textContent))id=m[1];
  });
  if(id)return id+( /\.html$/.test(location.pathname)?'.html':'');
  var links=[].slice.call(document.querySelectorAll('a[href]'));
  var a=links.find(function(x){return isNext?/next lesson/i.test(x.textContent):/previous lesson/i.test(x.textContent)});
  return a?a.getAttribute('href'):null;
 }
 function fixArrows(){
  document.querySelectorAll('.pfu-prev,.pfu-next').forEach(function(btn){
   var isNext=btn.classList.contains('pfu-next'),target=arrowTarget(isNext);
   btn.disabled=!target;if(btn.dataset.pfTarget!==(target||''))btn.dataset.pfTarget=target||'';
   if(btn.dataset.pfGArrow)return;btn.dataset.pfGArrow='1';
   btn.addEventListener('click',function(ev){
    ev.preventDefault();ev.stopPropagation();ev.stopImmediatePropagation();
    var t=arrowTarget(isNext);if(t&&t!==location.pathname.split('/').pop())location.href=t;
   },true);
  });
 }
 function guard(){
  fixArrows();
  if(window.PA_STUDIOS)Object.keys(PA_STUDIOS).forEach(function(id){
   var st=PA_STUDIOS[id];if(!st||!st.audio)return;
   var a=st.audio,t=a.currentTime||0;
   /* Step-final fix: before play / at start force step 1 */
   if(t<1&&a.paused&&st.beat!==0&&typeof studioApplyBeat==='function'){
     try{studioApplyBeat(id,0)}catch(e){}
     var tag=document.getElementById('studio-tag-'+id);
     var nb=st.data&&st.data.scenes[st.scene]&&(st.data.scenes[st.scene].beats||[]).length;
     if(tag&&nb>1)tag.textContent='Step 1 of '+nb;
   }
   /* Duration mismatch: audio duration is truth everywhere */
   if(isFinite(a.duration)&&a.duration>0){
     st.total=a.duration;
     var d=fmt(a.duration),cur=fmt(t);
     document.querySelectorAll('.ctrl-time,[id^="studio-time-"],[id^="pf-audio-time-"]').forEach(function(n){
       if(!/seek|slider/i.test(n.id))n.textContent=cur+' / '+d;});
     document.querySelectorAll('.lesson-meta-line').forEach(function(n){
       n.textContent=n.textContent.replace(/Narration\s+\d+:\d+/,'Narration '+d);});
   }
   var vis=document.getElementById('studio-vis-'+id+'-'+st.scene);
   if(vis){
     var frames=vis.querySelectorAll('.beat-frame');
     if(frames.length){
       var want=(t<1&&a.paused)?0:(st.beat<0?0:st.beat),any=false;
       frames.forEach(function(fr){var on=parseInt(fr.getAttribute('data-frame'),10)===want;
         fr.classList.toggle('active',on);if(on)any=true;
         fr.style.setProperty('display',on?'block':'none','important');});
       if(!any){frames[0].classList.add('active');frames[0].style.setProperty('display','block','important');}
     }
     /* Empty-table fix: force table parts visible, 4-5 row window, no pan-off */
     vis.querySelectorAll('table').forEach(function(tb){
       tb.style.setProperty('display','table','important');
       tb.style.setProperty('visibility','visible','important');
       tb.style.setProperty('opacity','1','important');
       var rows=[].slice.call(tb.querySelectorAll('tbody tr'));if(!rows.length)return;
       var cur=rows.findIndex(function(r){return r.classList.contains('beat-current')||r.classList.contains('field-active')});
       if(cur<0)cur=0;
       var WIN=window.innerWidth<640?4:5;
       var start=cur===0?0:Math.max(0,Math.min(cur-1,Math.max(0,rows.length-WIN)));
       rows.forEach(function(r,i){var show=i>=start&&i<start+WIN;
         r.style.setProperty('display',show?'table-row':'none','important');
         r.style.setProperty('visibility','visible','important');
         r.style.setProperty('opacity','1','important');
         r.querySelectorAll('td').forEach(function(td){
           td.style.setProperty('display','table-cell','important');
           td.style.setProperty('visibility','visible','important');
           td.style.setProperty('opacity','1','important');td.style.setProperty('font-size',window.innerWidth<640?'11px':'13px' /*DC smaller table text*/,'important');td.style.setProperty('line-height','1.3','important');});
       });
       var thead=tb.querySelector('thead');
       if(thead){thead.style.setProperty('display','table-header-group','important');
         thead.querySelectorAll('th').forEach(function(th){
           th.style.setProperty('display','table-cell','important');
           th.style.setProperty('white-space','nowrap','important');});}
     });
   }
  });
  /* Mute/settings reachable on mobile */
  document.querySelectorAll('[id^="studio-mute-"],.ctrl-settings-wrap').forEach(function(n){
    var _p=n.closest('.player');
    n.style.setProperty('display',(n.classList.contains('pf-bf-tapkeep')&&_p&&!_p.classList.contains('pf-bd-tap'))?'none':'flex','important');
    n.style.setProperty('visibility','visible','important');
    n.style.setProperty('opacity','1','important');});
 }
 guard();setInterval(guard,300);
 document.addEventListener('loadedmetadata',function(){setTimeout(guard,30)},true);
 document.addEventListener('durationchange',function(){setTimeout(guard,30)},true);
 document.addEventListener('seeked',function(){setTimeout(guard,30)},true);
 window.addEventListener('resize',function(){setTimeout(guard,60)});
})();

/* PLAYER FINAL20261217H stable guard: write only on change */
(function(){
 var last={};
 function stable(){
  /* FINAL20261217AA removed transform-none guard that fought rotated fullscreen */
  document.querySelectorAll('.studio-canvas').forEach(function(c){
    if(c.scrollTop)c.scrollTop=0;if(c.scrollLeft)c.scrollLeft=0;});
  document.querySelectorAll('.studio-scene-vis').forEach(function(vis,i){
    var canvas=vis.closest?vis.closest('.studio-canvas'):null;if(!canvas)return;
    var cw=canvas.clientWidth,ch=canvas.clientHeight;if(!cw||!ch)return;
    var scale=cw/980,isTable=!!vis.querySelector('table');
    var y=isTable?0:Math.max(0,(ch-(vis.offsetHeight||506)*scale)/2);
    var tr='translate(0px,'+Math.round(y)+'px) scale('+scale+')';
    var key=i+'|'+cw+'x'+ch+'|'+(isTable?'t':'f');
    if(last[key]!==tr){last[key]=tr;vis.style.setProperty('transform',tr,'important');
      vis.style.setProperty('transform-origin','0 0','important');}
  });
 }
 stable();/* BQ no interval stable H */
 window.addEventListener('resize',function(){last={};setTimeout(stable,80)});
 document.addEventListener('fullscreenchange',function(){last={};setTimeout(stable,80);setTimeout(stable,350)});
})();

/* PLAYER FINAL20261217I seek drag + course click everywhere */
(function(){
 function audioOf(slider){
  var id=(slider.id||'').replace(/^studio-slider-/,'');
  var st=window.PA_STUDIOS&&PA_STUDIOS[id];
  if(st&&st.audio)return{id:id,a:st.audio,st:st};
  var root=slider.closest?slider.closest('.studio,.player'):null;
  var a=root?root.querySelector('audio'):document.querySelector('audio');
  return{id:id,a:a,st:st};
 }

 var blobCache={};
 function pfSeek(a,t,id){
  if(!a)return;
  var wasPaused=a.paused; /* FINAL20261217AM paused seek stays paused */
  try{a.currentTime=t;}catch(e){}
  if(!wasPaused){var p=a.play();if(p&&p.catch)p.catch(function(){});}
  setTimeout(function(){
   if(Math.abs(a.currentTime-t)<=3||a.currentTime>t)return; /* seek landed */
   var url=a.currentSrc||a.src;if(!url||url.indexOf('blob:')===0)return;
   if(!blobCache[url])blobCache[url]=fetch(url).then(function(r){if(!r.ok)throw new Error(r.status);return r.blob();}).then(function(b){return URL.createObjectURL(b);});
   blobCache[url].then(function(bu){
    var onMeta=function(){a.removeEventListener('loadedmetadata',onMeta);try{a.currentTime=t;}catch(e){}
     if(typeof studioRefresh==='function'&&id){try{studioRefresh(id,t);}catch(e){}}
     if(!wasPaused){var pp=a.play();if(pp&&pp.catch)pp.catch(function(){});}}; /* FINAL20261217AM */
    a.addEventListener('loadedmetadata',onMeta);a.src=bu;a.load();
   }).catch(function(){});
  },700);
 }
 /* background preload blob on first play so fallback-host seeks are instant */
 document.addEventListener('play',function(ev){
  var a=ev.target;if(!a||a.tagName!=='AUDIO')return;
  var url=a.currentSrc||a.src;if(!url||url.indexOf('blob:')===0||blobCache[url])return;
  blobCache[url]=fetch(url).then(function(r){if(!r.ok)throw new Error(r.status);return r.blob();}).then(function(b){return URL.createObjectURL(b);}).catch(function(){delete blobCache[url];});
 },true);
 function seekTo(slider,frac,play){
  var o=audioOf(slider),a=o.a;if(!a)return;
  var dur=(o.st&&o.st.total)||a.duration;
  if(!isFinite(dur)||!dur)return;
  var t=Math.max(0,Math.min(dur-0.25,frac*dur));
  slider.value=Math.round(frac*1000);
  slider.style.setProperty('--pfu-seek',(frac*100)+'%');
  if(o.st)o.st.pendingSeek=t;pfSeek(a,t,o.id); /* FINAL20261217AM seekTo no forced play */
  if(typeof studioRefresh==='function'&&o.id){try{studioRefresh(o.id,t);}catch(e){}}
  if(play&&!a.paused){var p=a.play();if(p&&p.catch)p.catch(function(){});} /* FINAL20261217AM */
 }
 var drag=null,lastSeek=0;
 function fracOf(ev,slider){var r=slider.getBoundingClientRect();if(!r.width)return 0;
  var x=(ev.touches&&ev.touches[0])?ev.touches[0].clientX:ev.clientX;
  return Math.max(0,Math.min(1,(x-r.left)/r.width));}
 document.addEventListener('pointerdown',function(ev){
  var s=ev.target.closest?ev.target.closest('input[id^="studio-slider-"]'):null;
  if(!s)return;
  ev.preventDefault();ev.stopPropagation();ev.stopImmediatePropagation();
  drag=s;try{s.setPointerCapture(ev.pointerId);}catch(e){}
  seekTo(s,fracOf(ev,s),true);lastSeek=Date.now();
 },true);
 document.addEventListener('pointermove',function(ev){
  if(!drag||!(ev.buttons&1)){drag=null;return;}ev.preventDefault();ev.stopPropagation();
  var f=fracOf(ev,drag);
  drag.value=Math.round(f*1000);drag.style.setProperty('--pfu-seek',(f*100)+'%');
  if(Date.now()-lastSeek>180){lastSeek=Date.now();seekTo(drag,f,true);}
 },true);
 ['pointerup','pointercancel'].forEach(function(type){
  document.addEventListener(type,function(ev){
   if(!drag)return;var s=drag;drag=null;
   ev.preventDefault();ev.stopPropagation();ev.stopImmediatePropagation();
   seekTo(s,fracOf(ev,s),true);
  },true);});
 /* keyboard seek on slider */
 document.addEventListener('input',function(ev){
  var s=ev.target;if(!s.id||s.id.indexOf('studio-slider-')!==0||drag)return;
  ev.stopPropagation();seekTo(s,(parseFloat(s.value)||0)/1000,true);
 },true);
 /* course content click everywhere incl mobile */
 document.addEventListener('click',function(ev){
  var btn=ev.target.closest?ev.target.closest('.pfu-beat,[data-pf-seek],.pf-beat'):null;
  if(!btn)return;
  var layout=btn.closest?btn.closest('.pfu-layout'):null;
  if(layout)layout.classList.remove('pfu-sidebar-closed');
  var t=parseFloat(btn.dataset&&btn.dataset.t);
  if(!isFinite(t))t=parseFloat(btn.getAttribute('data-pf-seek')||btn.getAttribute('data-t0'));
  if(!isFinite(t))return;
  ev.preventDefault();ev.stopPropagation();ev.stopImmediatePropagation();
  var root=(layout&&layout.querySelector('.studio[id^="studio-"]'))||document.querySelector('.studio[id^="studio-"]');
  var id=root?(root.id||'').replace(/^studio-/,''):'';
  var st=window.PA_STUDIOS&&PA_STUDIOS[id],a=st&&st.audio;
  if(!a){var sl=document.getElementById('studio-slider-'+id);if(sl){var o=audioOf(sl);a=o.a;}}
  if(!a)return;
  if(st)st.pendingSeek=t;pfSeek(a,t,id);
  if(typeof studioRefresh==='function'&&id){try{studioRefresh(id,t);}catch(e){}}
  var p=a.play();if(p&&p.catch)p.catch(function(){});
  document.querySelectorAll('.pfu-beat').forEach(function(b){b.classList.toggle('pfu-active',b===btn);});
 },true);
 /* mobile: points always reachable, never auto-close sidebar */
 function mobilePoints(){return; /* FINAL20261217AB D7 drawer, do not force open */
  if(window.innerWidth>900)return;
  document.querySelectorAll('.pfu-layout').forEach(function(l){
   l.classList.remove('pfu-sidebar-closed');
   var s=l.querySelector('.pfu-sidebar');if(s){s.style.display='block';s.removeAttribute('hidden');}
  });
 }
 mobilePoints();setInterval(mobilePoints,1500);
 window.addEventListener('resize',mobilePoints);
})();

/* PLAYER FINAL20261217I sync audio truth + sticky */
(function(){
 function syncAll(){
  if(!window.PA_STUDIOS)return;
  Object.keys(PA_STUDIOS).forEach(function(id){
   var st=PA_STUDIOS[id],a=st&&st.audio;if(!a)return;
   if(isFinite(a.duration)&&a.duration&&Math.abs((st.total||0)-a.duration)>1&&st.__pfuRescaled)st.total=a.duration;
   if(!a.paused&&typeof studioRefresh==='function'){try{studioRefresh(id,a.currentTime);}catch(e){}}
  });
 }
 setInterval(syncAll,1000);
 document.addEventListener('seeked',function(ev){
  var a=ev.target;if(!a||a.tagName!=='AUDIO'||!window.PA_STUDIOS)return;
  Object.keys(PA_STUDIOS).forEach(function(id){var st=PA_STUDIOS[id];
   if(st.audio===a){st.beat=-1;if(st.align)st.align.key='';
    if(typeof studioRefresh==='function'){try{studioRefresh(id,a.currentTime);}catch(e){}}}});
 },true);
 document.addEventListener('fullscreenchange',function(){setTimeout(syncAll,120);setTimeout(syncAll,450);});
})();

/* PLAYER FINAL20261217J no blink guard write only change */
(function(){
 var seen=new WeakMap();
 function fix(){
  document.querySelectorAll('.player video,.studio-scene-vis').forEach(function(n){
   var key=n.style.opacity+'|'+n.style.visibility;
   if(seen.get(n)!==key){seen.set(n,key);
    if(n.style.opacity&&n.style.opacity!=='1')n.style.setProperty('opacity','1','important');
    if(n.style.visibility&&n.style.visibility!=='visible')n.style.setProperty('visibility','visible','important');}
  });
  document.querySelectorAll('.player.pfu-hide-controls').forEach(function(p){
   var a=p.querySelector('audio');if(!a||a.paused)p.classList.remove('pfu-hide-controls');});
 }
 fix();setInterval(fix,2000);
})();

/* PLAYER FINAL20261217L saved notes visible + pill readable */
(function(){
 function fixNotes(){
  document.querySelectorAll('.pfu-tabpanel').forEach(function(panel){
   var ed=panel.querySelector('[id^="studio-note-editor-"]');
   var tabs=panel.previousElementSibling;
   var notesOn=tabs&&[...tabs.querySelectorAll('button')].some(function(b){return b.textContent.trim()==='Notes'&&b.classList.contains('pfu-tab-on');});
   if(!notesOn)return;
   if(!ed){ed=document.querySelector('[id^="studio-note-editor-"]');if(ed)panel.appendChild(ed);}
   if(!ed)return;
   ed.style.setProperty('display','block','important');
   var ta=ed.querySelector('textarea');if(!ta)return;
   var key=ta.id.replace('studio-note-text-','');
   var saved='';try{saved=localStorage.getItem('pa-note-'+key)||localStorage.getItem('pa-note-'+key.replace(/^studio-/,''))||'';}catch(e){}
   if(saved&&!ta.value)ta.value=saved;
   var box=panel.querySelector('.pf-saved-note');
   if(saved){if(!box){box=document.createElement('div');box.className='pf-saved-note';panel.insertBefore(box,ed);}
    if(box.textContent!==saved)box.textContent=saved;box.style.display='block';}
   else if(box)box.style.display='none';
  });
 }
 document.addEventListener('click',function(){setTimeout(fixNotes,80);setTimeout(fixNotes,350);},true);
 fixNotes();setInterval(fixNotes,1500);
 var origSave=window.pfSaveNote;
 if(origSave&&!origSave.__pfL){window.pfSaveNote=function(id){origSave(id);
  var ed=document.getElementById('studio-note-editor-'+id);
  if(ed)ed.style.setProperty('display','block','important');setTimeout(fixNotes,80);};
  window.pfSaveNote.__pfL=1;}
})();

/* FINAL20261217O no free button in courses, module compact card, transcript auto-scroll highlight */
(function(){try{
 function isFree(){return /free-lessons/.test(location.pathname);}
 function clean(){
  if(!isFree()){document.querySelectorAll('a,button').forEach(function(el){
   if(/^\s*Watch free video lessons\s*$/i.test(el.textContent||''))el.remove();});}
  document.querySelectorAll('p,div,span,section').forEach(function(el){
   if(el.children.length>4)return;var t=(el.textContent||'').trim();
   if(/^Module \d+ of \d+/.test(t)&&/See the full contents/.test(t)&&t.length<400)el.classList.add('pf-module-card');});
 }
 function transcript(){
  var panel=document.querySelector('.pfu-tabpanel');if(!panel)return;
  var audio=document.querySelector('audio');if(!audio)return;
  var blocks=[].slice.call(panel.querySelectorAll('p,li,[data-t],[data-start]')).filter(function(e){return (e.textContent||'').trim().length>20;});
  if(!blocks.length)return;
  var total=audio.duration||0,ct=audio.currentTime||0;if(!total)return;
  var idx=Math.min(blocks.length-1,Math.floor(ct/total*blocks.length));
  blocks.forEach(function(b,i){b.classList.toggle('pf-transcript-current',i===idx);});
  var cur=blocks[idx];
  if(cur&&panel.offsetParent!==null&&cur.__pfScrolled!==idx){cur.__pfScrolled=idx;
   panel.scrollTo({top:Math.max(0,cur.offsetTop-panel.offsetTop-40),behavior:'smooth'});}
 }
 clean();setInterval(clean,1500);/* FINAL20261217X old transcript scroller off */
 new MutationObserver(clean).observe(document.documentElement,{childList:true,subtree:true});
}catch(e){}})();

/* FINAL20261217Q fullscreen fill: scene height = canvas height / scale */
(function(){
 function fix(){
  var fs=document.querySelector('.player.pf-pseudo-fullscreen,.player:fullscreen');
  document.body.classList.toggle('pf-fs-open',!!fs);
  document.querySelectorAll('.studio-scene-vis').forEach(function(vis){
   var player=vis.closest?vis.closest('.player'):null;
   var inFs=player&&(player.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===player);
   if(!inFs){if(vis.dataset.pfFsH){delete vis.dataset.pfFsH;vis.style.removeProperty('height');}return;}
   var canvas=vis.closest('.studio-canvas');if(!canvas)return;
   var cw=canvas.clientWidth,ch=canvas.clientHeight;if(!cw||!ch)return;
   var scale=cw/980,h=Math.round(Math.max(200,ch-76)/scale)+'px';
   if(vis.dataset.pfFsH!==h){vis.dataset.pfFsH=h;vis.style.setProperty('height',h,'important');}
   var tb=vis.querySelector('table');
   if(tb&&tb.dataset.pfFsH!==h){tb.dataset.pfFsH=h;tb.style.setProperty('height','100%','important');}
  });
 }
 fix();setInterval(fix,400);
 document.addEventListener('fullscreenchange',function(){setTimeout(fix,60);setTimeout(fix,350);});
 window.addEventListener('resize',function(){setTimeout(fix,60);});
})();

/* FINAL20261217S transcript soft highlight word said */
(function(){
 function splitWords(block){
  if(block.dataset.pfWords)return;
  var walker=document.createTreeWalker(block,NodeFilter.SHOW_TEXT,null,false),nodes=[];
  while(walker.nextNode())nodes.push(walker.currentNode);
  if(!nodes.length)return;
  block.dataset.pfWords='1';
  nodes.forEach(function(node){
   var parts=node.nodeValue.split(/(\s+)/);
   if(parts.length<2)return;
   var frag=document.createDocumentFragment();
   parts.forEach(function(part){
    if(!part)return;
    if(/^\s+$/.test(part)){frag.appendChild(document.createTextNode(part));}
    else{var sp=document.createElement('span');sp.className='pf-word';sp.textContent=part;frag.appendChild(sp);}
   });
   node.parentNode.replaceChild(frag,node);
  });
 }
 function tick(){
  var panel=document.querySelector('.pfu-tabpanel');
  var audio=document.querySelector('audio');
  if(!panel||!audio||!audio.duration||!isFinite(audio.duration))return;
  if(panel.offsetParent===null&&getComputedStyle(panel).display==='none')return;
  var det=panel.querySelector('[id^="studio-transcript-details-"]');if(!det||!det.open)return;
  var blocks=[].slice.call(det.querySelectorAll('p,li,[data-t],[data-start]'))
    .filter(function(e){return (e.textContent||'').trim().length>20;});
  if(!blocks.length)return;
  var total=audio.duration,ct=audio.currentTime||0;
  var frac=Math.max(0,Math.min(0.9999,ct/total));
  var idx=Math.min(blocks.length-1,Math.floor(frac*blocks.length));
  var blockFrac=frac*blocks.length-idx;
  blocks.forEach(function(b,i){
   if(i!==idx){var old=b.querySelector('.pf-word-said');if(old)old.classList.remove('pf-word-said');}
  });
  var cur=blocks[idx];splitWords(cur);
  var words=cur.querySelectorAll('.pf-word');if(!words.length)return;
  var wi=Math.min(words.length-1,Math.floor(blockFrac*words.length));
  words.forEach(function(w,i){w.classList.toggle('pf-word-said',i===wi);});
 }
 /* FINAL20261217X old word tick off */
 void 0;
 document.addEventListener('seeked',function(){setTimeout(tick,30);},true);
})();

/* FINAL20261217U wheel on player contained + transcript auto-scroll */
(function(){
 document.addEventListener('wheel',function(ev){
  var p=ev.target&&ev.target.closest?ev.target.closest('.player,.pf-free-player'):null;
  if(!p)return;
  ev.preventDefault();ev.stopPropagation();
 },{passive:false,capture:true});
 function tick(){
  var panel=document.querySelector('.pfu-tabpanel');
  var audio=document.querySelector('audio');
  if(!panel||!audio||!audio.duration||!isFinite(audio.duration))return;
  var details=panel.querySelector('[id^="studio-transcript-details-"]');
  if(!details||!details.open)return;
  var blocks=[].slice.call(details.querySelectorAll('p,li,[data-t],[data-start]'))
    .filter(function(e){return (e.textContent||'').trim().length>20;});
  if(!blocks.length)return;
  var frac=Math.max(0,Math.min(0.9999,(audio.currentTime||0)/audio.duration));
  var idx=Math.min(blocks.length-1,Math.floor(frac*blocks.length));
  var cur=blocks[idx];
  blocks.forEach(function(b){b.classList.remove('pf-transcript-current');});
  var pr=panel.getBoundingClientRect(),cr=cur.getBoundingClientRect();
  cur.__pfScrolled=idx;
  if(cr.top<pr.top+8||cr.bottom>pr.bottom-8){
   panel.style.scrollBehavior='auto';
   panel.scrollTop+=cr.top-pr.top-Math.max(24,pr.height*0.25);
  }
 }
 /* FINAL20261217X old scroll tick off */
 void 0;
 document.addEventListener('seeked',function(){setTimeout(tick,30);},true);
})();

/* FINAL20261217W top logo crown, sticky height, landscape lock, transcript cleanup */
(function(){
 function logo(){document.querySelectorAll('.pfu-brand').forEach(function(b){
  b.querySelectorAll('.pfu-premium-pill').forEach(function(p){p.remove();});
  if(!b.querySelector('.pf-logo-mark')){b.innerHTML='<span class="pf-logo-mark" aria-label="Payments Training Hub"><svg viewBox="0 0 40 28" aria-hidden="true"><path d="M7 8l5 4 8-7 8 7 5-4-2 10H9L7 8z" fill="#F5C542"/><path d="M8 21c4-2 8-2 12 1 4-3 8-3 12-1v5c-4-2-8-2-12 1-4-3-8-3-12-1v-5z" fill="#fff"/></svg></span>';}
 });}
 function height(){var p=document.querySelector('.pfu-maincol .studio .player');if(p&&!p.classList.contains('pf-pseudo-fullscreen')&&document.fullscreenElement!==p)document.documentElement.style.setProperty('--pf-player-h',p.getBoundingClientRect().height+'px');}
 function clean(){logo();height();
  document.querySelectorAll('.pf-transcript-current').forEach(function(e){e.classList.remove('pf-transcript-current');});
  document.querySelectorAll('.pf-word-said').forEach(function(e){if(!e.closest('[id^="studio-transcript-details-"]'))e.classList.remove('pf-word-said');});
 }
 function lock(){try{if(screen.orientation&&screen.orientation.lock){var p=screen.orientation.lock(screen.orientation.type||'portrait') /* AV keep orientation */;if(p&&p.catch)p.catch(function(){});}}catch(e){}}
 document.addEventListener('fullscreenchange',function(){if(document.fullscreenElement)setTimeout(lock,30);setTimeout(clean,80);});
 window.addEventListener('resize',height);window.addEventListener('orientationchange',function(){setTimeout(clean,80);});
 clean();setInterval(clean,700);
})();

/* FINAL20261217X exact beat-anchored transcript word sync + center scroll, no Playing line */
(function(){
 function killPlaying(){document.querySelectorAll('#paUiNowPlaying,.pa-ui-now-playing').forEach(function(n){n.remove();});}
 function norm(w){return (w||'').toLowerCase().replace(/[^a-z0-9.]+/g,'');}
 function splitWords(block){
  if(block.dataset.pfWordsX)return;
  var walker=document.createTreeWalker(block,NodeFilter.SHOW_TEXT,null,false),nodes=[];
  while(walker.nextNode())nodes.push(walker.currentNode);
  block.dataset.pfWordsX='1';
  nodes.forEach(function(node){
   var parts=node.nodeValue.split(/(\s+)/);if(parts.length<2)return;
   var frag=document.createDocumentFragment();
   parts.forEach(function(part){if(!part)return;
    if(/^\s+$/.test(part))frag.appendChild(document.createTextNode(part));
    else{var sp=document.createElement('span');sp.className='pf-word';sp.textContent=part;frag.appendChild(sp);}});
   node.parentNode.replaceChild(frag,node);
  });
 }
 var cache=null;
 function build(panel,det,audio){
  var blocks=[].slice.call(det.querySelectorAll('p,li')).filter(function(e){return (e.textContent||'').trim().length>20;});
  if(!blocks.length)return null;
  blocks.forEach(splitWords);
  var words=[];blocks.forEach(function(b){[].slice.call(b.querySelectorAll('.pf-word')).forEach(function(w){words.push(w);});});
  if(!words.length)return null;
  var normWords=words.map(function(w){return norm(w.textContent);});
  var anchors=[{t:0,i:0}];
  document.querySelectorAll('.pf-beat[data-t0]').forEach(function(beat){
   var t=parseFloat(beat.getAttribute('data-t0'));if(!(t>0))return;
   var spans=beat.querySelectorAll('span');var text='';
   spans.forEach(function(sp){if(!sp.classList.contains('pf-beat-title')&&!sp.hasAttribute('data-pf-now-playing')&&!sp.hasAttribute('data-pf-selected')&&sp.children.length===0)text+=' '+sp.textContent;});
   var bw=text.trim().split(/\s+/).map(norm).filter(Boolean);
   if(bw.length<5)return;
   var probe=bw.slice(0,Math.min(8,bw.length)),found=-1;
   for(var i=0;i+probe.length<=normWords.length;i++){
    var ok=true;for(var j=0;j<probe.length;j++){if(normWords[i+j]!==probe[j]){ok=false;break;}}
    if(ok){found=i;break;}
   }
   if(found>0)anchors.push({t:t,i:found});
  });
  anchors.sort(function(a,b){return a.t-b.t;});
  var clean=[];anchors.forEach(function(a){if(!clean.length||(a.t>clean[clean.length-1].t&&a.i>clean[clean.length-1].i))clean.push(a);});
  return {panel:panel,det:det,audio:audio,blocks:blocks,words:words,anchors:clean,last:-1,lastTop:-1};
 }
 function wordAt(c,ct,dur){
  var a=c.anchors.concat([{t:dur,i:c.words.length}]);
  for(var k=0;k<a.length-1;k++){
   if(ct>=a[k].t&&ct<=a[k+1].t){
    var span=Math.max(0.001,a[k+1].t-a[k].t),f=Math.max(0,Math.min(1,(ct-a[k].t)/span));
    return Math.max(0,Math.min(c.words.length-1,Math.floor(a[k].i+f*(a[k+1].i-a[k].i))));
   }
  }
  return ct<=0?0:c.words.length-1;
 }
 function tick(){
  killPlaying();
  var panel=document.querySelector('.pfu-tabpanel'),audio=document.querySelector('audio');
  if(!panel||!audio||!audio.duration||!isFinite(audio.duration))return;
  var det=panel.querySelector('[id^="studio-transcript-details-"]');
  if(!det||!det.open){cache=null;return;}
  if(!cache||cache.det!==det||cache.audio!==audio||!det.contains(cache.words[0]))cache=build(panel,det,audio);
  if(!cache)return;
  var idx=wordAt(cache,audio.currentTime||0,audio.duration);
  if(idx!==cache.last){
   if(cache.last>=0&&cache.words[cache.last])cache.words[cache.last].classList.remove('pf-word-said');
   document.querySelectorAll('.pf-word-said').forEach(function(w){if(w!==cache.words[idx])w.classList.remove('pf-word-said');});
   cache.words[idx].classList.add('pf-word-said');cache.last=idx;
  }
  var word=cache.words[idx],pr=panel.getBoundingClientRect(),wr=word.getBoundingClientRect();
  if(!pr.height||!wr.height)return;
  var target=panel.scrollTop+(wr.top+wr.height/2)-(pr.top+pr.height/2);
  target=Math.max(0,Math.min(panel.scrollHeight-panel.clientHeight,target));
  if(Date.now()>(window.__pfTranscriptManualUntil||0)&&Math.abs(panel.scrollTop-target)>2){panel.scrollTop=target;cache.lastTop=target;} /* FINAL20261217Z manual lock */
 }
 killPlaying();setInterval(tick,120);
 document.addEventListener('timeupdate',tick,true);
 document.addEventListener('seeked',function(){setTimeout(tick,20);},true);
 document.addEventListener('play',function(){setTimeout(tick,20);},true);
 new MutationObserver(killPlaying).observe(document.documentElement,{childList:true,subtree:true});
})();

/* FINAL20261217Y collected player fixes */
(function(){
 var inFrame=false;try{inFrame=window.self!==window.top;}catch(e){inFrame=true;}
 function topToggle(){if(document.querySelector('.pf-top-toggle')||!document.querySelector('.pfu-topbar'))return;var b=document.createElement('button');b.className='pf-top-toggle';b.type='button';b.textContent='⌃';b.title='Collapse top line';b.onclick=function(){document.body.classList.toggle('pf-top-collapsed');b.textContent=document.body.classList.contains('pf-top-collapsed')?'⌄':'⌃';};document.body.appendChild(b);}
 function freeBtn(){if(/free-lessons/.test(location.pathname))return;document.querySelectorAll('a,button').forEach(function(el){if(/watch free video lessons/i.test(el.textContent||'')){var card=el.closest('section,article,div');el.remove();if(card&&/watch free video lessons/i.test(card.textContent||'')&&card.children.length<4)card.remove();}});}
 function notes(){document.querySelectorAll('[id^="studio-note-editor-"]').forEach(function(ed){if(ed.dataset.pfY)return;ed.dataset.pfY='1';var ta=ed.querySelector('textarea');if(!ta)return;var key=ta.id.replace('studio-note-text-','');var saved='';try{saved=localStorage.getItem('pa-note-'+key)||'';}catch(e){}if(saved&&!ta.value)ta.value=saved;var view=document.createElement('div');view.className='pf-note-saved-text';view.textContent=saved;view.style.display=saved?'block':'none';ed.appendChild(view);var del=document.createElement('button');del.type='button';del.className='pf-note-delete';del.textContent='Delete note';del.onclick=function(){try{localStorage.removeItem('pa-note-'+key);localStorage.removeItem('pa-note-'+key.replace(/^studio-/,''));}catch(e){}ta.value='';view.textContent='';view.style.display='none';};ed.appendChild(del);ta.addEventListener('change',function(){view.textContent=ta.value;view.style.display=ta.value?'block':'none';});});}
 function single(){document.querySelectorAll('.beat-frame.active,.studio-scene-vis').forEach(function(scope){var rows=scope.querySelectorAll('tr.beat-current,tr.field-active');rows.forEach(function(r,i){if(i>0){r.classList.remove('beat-current');r.classList.remove('field-active');}});});}
 document.addEventListener('click',function(e){var btn=e.target.closest&&e.target.closest('[data-action="fullscreen"],.ctrl-fullscreen,[aria-label="Fullscreen"],[title="Fullscreen"]');if(!btn)return;var player=btn.closest('.player')||document.querySelector('.player');if(!player)return;if(inFrame||window.innerWidth<900){e.preventDefault();e.stopImmediatePropagation();player.classList.toggle('pf-pseudo-fullscreen');try{if(screen.orientation&&screen.orientation.lock)screen.orientation.lock(screen.orientation.type||'portrait') /* AV keep orientation */.catch(function(){});}catch(err){}}},true);
 document.addEventListener('keydown',function(e){if(e.key==='Escape')document.querySelectorAll('.pf-pseudo-fullscreen').forEach(function(p){p.classList.remove('pf-pseudo-fullscreen');});});
 function tick(){topToggle();freeBtn();notes();single();}
 tick();setInterval(tick,700);
 new MutationObserver(function(){freeBtn();notes();}).observe(document.documentElement,{childList:true,subtree:true});
})();

/* FINAL20261217Z fullscreen fit + transcript manual scroll + help */
(function(){
 window.__pfTranscriptManualUntil=0;
 function markManual(e){var p=e.target&&e.target.closest&&e.target.closest('.pfu-tabpanel');if(p)window.__pfTranscriptManualUntil=Date.now()+9000;}
 ['touchstart','touchmove','wheel','pointerdown'].forEach(function(n){document.addEventListener(n,markManual,{passive:true,capture:true});});
 function help(){document.querySelectorAll('a,button,div').forEach(function(el){if(el.children.length===0&&/^\s*(\?|Need help\?)\s*$/.test(el.textContent||'')){var pill=el.closest('a,button')||el;pill.classList.add('pf-help-pill-z');}});}
 function fit(){
  var fs=document.querySelector('.player.pf-pseudo-fullscreen,.player:fullscreen');
  document.body.classList.toggle('pf-fs-open',!!fs);
  var det=document.querySelector('.pfu-tabpanel [id^="studio-transcript-details-"]');
  document.body.classList.toggle('pf-transcript-open',!!(det&&det.open));
  if(fs&&window.innerWidth<900&&window.innerHeight>window.innerWidth&&fs.classList.contains('pf-pseudo-fullscreen')&&!fs.classList.contains('pf-fs-centre')){ /* FINAL20261217AX centre no turn */
   var fk=window.innerWidth+'x'+window.innerHeight;
   if(fs.__pfFsKeyAA!==fk){fs.__pfFsKeyAA=fk;
   fs.style.setProperty('position','fixed','important');fs.style.setProperty('left','50%','important');fs.style.setProperty('top','50%','important');
   fs.style.setProperty('right','auto','important');fs.style.setProperty('bottom','auto','important');
   fs.style.setProperty('width','100dvh','important');fs.style.setProperty('height','100dvw','important');
   fs.style.setProperty('transform','translate(-50%,-50%) rotate(90deg)','important');fs.style.setProperty('transform-origin','center center','important');}
  } /* FINAL20261217AA write only on change */
  if(false)document.querySelectorAll('.player.pf-pseudo-fullscreen .studio-scene-vis,.player:fullscreen .studio-scene-vis').forEach(function(vis){ /* FINAL20261217AM AI sole fit writer, no tiny letterbox */
   var player=vis.closest('.player'),canvas=vis.closest('.studio-canvas');if(!player||!canvas)return;
   var pw=player.clientWidth,ph=player.clientHeight;if(!pw||!ph)return;
   var availW=pw,availH=ph;
   var sk=pw+'x'+ph;
   if(vis.__pfScaleKeyAA===sk&&vis.__pfTrZ)return;
   vis.__pfScaleKeyAA=sk;
   var vh=506;
   var scale=Math.min(availW/980,availH/vh); /* FINAL20261217AA stable scale once per resize */
   var x=Math.max(0,(pw-980*scale)/2),y=Math.max(0,(availH-vh*scale)/2);
   var tr='translate('+Math.round(x)+'px,'+Math.round(y)+'px) scale('+scale+')';
   if(vis.__pfTrZ!==tr){vis.__pfTrZ=tr;vis.style.setProperty('transform',tr,'important');vis.style.setProperty('transform-origin','0 0','important');}
  });
 }
 help();fit();/* BQ no interval AA */ /* FINAL20261217AA slower guard */
 window.addEventListener('resize',function(){setTimeout(fit,30);setTimeout(fit,250);});
 document.addEventListener('fullscreenchange',function(){setTimeout(fit,30);setTimeout(fit,300);});
 document.addEventListener('click',function(){setTimeout(fit,30);setTimeout(fit,300);},true);
})();

/* FINAL20261217AA help force-hide in fullscreen, write only on change */
(function(){
 function tick(){
  var fs=!!document.querySelector('.player.pf-pseudo-fullscreen,.player:fullscreen');
  if(document.body.__pfFsAA!==fs){document.body.__pfFsAA=fs;document.body.classList.toggle('pf-fs-open',fs);}
  if(!fs)return;
  document.querySelectorAll('a,button,div').forEach(function(el){
   if(el.children.length===0&&/Need help/.test(el.textContent||'')){
    var pill=el.closest('a,button')||el.parentElement||el;
    if(pill.__pfHiddenAA!==1){pill.__pfHiddenAA=1;pill.classList.add('pf-help-pill-z');pill.style.setProperty('display','none','important');}
   }});
 }
 tick();setInterval(tick,700);
 document.addEventListener('fullscreenchange',tick);
 document.addEventListener('click',function(){setTimeout(tick,60);},true);
})();

/* FINAL20261217AA reparent fullscreen to body, no ancestor transform glitch */
(function(){
 var ph=null,player=null;
 function tick(){
  var fs=document.querySelector('.player.pf-pseudo-fullscreen');
  if(fs&&fs.parentElement!==document.body){
   player=fs;ph=document.createComment('pf-fs-placeholder');
   fs.parentElement.insertBefore(ph,fs);document.body.appendChild(fs);
  }else if(!fs&&player&&ph&&ph.parentElement){
   ph.parentElement.insertBefore(player,ph);ph.remove();ph=null;player=null;
  }
 }
 setInterval(tick,300);
 document.addEventListener('click',function(){setTimeout(tick,40);setTimeout(tick,350);},true);
})();

/* FINAL20261217AB fullscreen exit reliable: Close, Escape, toggle */
(function(){
 var savedScroll=null,wasFs=false;
 function clearInline(p){
  ['position','left','top','right','bottom','width','height','transform','transform-origin','z-index'].forEach(function(k){p.style.removeProperty(k);});
  p.__pfFsKeyAA=null;
  var vis=p.querySelector('.studio-scene-vis');
  if(vis){vis.__pfScaleKeyAA=null;vis.__pfTrZ=null;}
 }
 function exitAll(){
  var players=document.querySelectorAll('.player.pf-pseudo-fullscreen,.player:fullscreen');
  var any=players.length||document.fullscreenElement;
  if(document.fullscreenElement&&document.exitFullscreen){try{var r=document.exitFullscreen();if(r&&r.catch)r.catch(function(){});}catch(e){}}
  document.querySelectorAll('.player').forEach(function(p){
   if(p.classList.contains('pf-pseudo-fullscreen')||p.style.transform&&/rotate\(90deg\)/.test(p.style.transform)){
    p.__pfFsExitAB=Date.now();
    p.classList.remove('pf-pseudo-fullscreen');
    clearInline(p);
   }
  });
  document.body.style.overflow='';
  document.body.classList.remove('pf-fs-open');
  try{if(screen.orientation&&screen.orientation.unlock)screen.orientation.unlock();}catch(e){}
  if(any&&savedScroll!==null){var y=savedScroll;savedScroll=null;setTimeout(function(){window.scrollTo(0,y);},60);}
  setTimeout(function(){window.dispatchEvent(new Event('resize'));},80);
  setTimeout(function(){window.dispatchEvent(new Event('resize'));},350);
 }
 window.__pfExitFullscreenAB=exitAll;
 document.addEventListener('click',function(e){
  var t=e.target;
  var close=t.closest&&t.closest('.pfu-close-fs,.pf-fs-close,[aria-label="Close"],[title="Close"]');
  if(close&&document.querySelector('.player.pf-pseudo-fullscreen,.player:fullscreen')){
   e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();exitAll();return;
  }
  var btn=t.closest&&t.closest('[data-action="fullscreen"],.ctrl-fullscreen,[aria-label="Fullscreen"],[title="Fullscreen"]');
  if(btn&&document.querySelector('.player.pf-pseudo-fullscreen,.player:fullscreen')){
   /* toggle while in fullscreen = exit; beat Y/core handlers that re-enter */
   e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();exitAll();
  }
 },true);
 document.addEventListener('keydown',function(e){
  if(e.key==='Escape'&&document.querySelector('.player.pf-pseudo-fullscreen,.player:fullscreen')){
   e.preventDefault();e.stopPropagation();exitAll();
  }
 },true);
 /* watch enter to save scroll; sweep leftover inline rotate when not fs */
 function tick(){
  var fs=document.querySelector('.player.pf-pseudo-fullscreen,.player:fullscreen');
  if(fs&&!wasFs){wasFs=true;savedScroll=window.scrollY||0;}
  if(!fs&&wasFs){wasFs=false;}
  if(!fs){
   document.querySelectorAll('.player').forEach(function(p){
    if(p.style.transform&&/rotate\(90deg\)/.test(p.style.transform))clearInline(p);
   });
   if(document.body.style.overflow==='hidden'&&!document.querySelector('.pf-pseudo-fullscreen'))document.body.style.overflow='';
  }
 }
 setInterval(tick,500);
 document.addEventListener('fullscreenchange',function(){setTimeout(tick,60);});
})();

/* FINAL20261217AB close button also in native fullscreen */
(function(){
 if(window.__pfCloseAB)return;window.__pfCloseAB=1;
 function ensure(){
  var fs=document.querySelector('.player.pf-pseudo-fullscreen,.player:fullscreen');
  if(!fs)return;
  if(fs.querySelector('.pfu-close-fs,.pf-fs-close'))return;
  var b=document.createElement('button');b.className='pf-fs-close';b.type='button';
  b.textContent='\u00d7 Close';b.setAttribute('aria-label','Close');
  b.style.cssText='position:absolute;right:14px;top:14px;z-index:2147483001;background:rgba(0,0,0,.75);color:#fff;border:1px solid #fff;border-radius:8px;padding:10px 14px;font-size:16px;cursor:pointer';
  fs.appendChild(b);
 }
 setInterval(ensure,500);
 document.addEventListener('fullscreenchange',function(){setTimeout(ensure,60);});
 document.addEventListener('click',function(){setTimeout(ensure,60);setTimeout(ensure,400);},true);
})();

/* FINAL20261217AB D1-D7 menu speed options, captions toggle, sidebar drawer */
(function(){
 if(window.__pfD7AB)return;window.__pfD7AB=1;
 function studioId(){var r=document.querySelector('.studio[id^="studio-"]');return r?r.id.replace(/^studio-/,''):'';}
 function audio(){var id=studioId(),st=window.PA_STUDIOS&&PA_STUDIOS[id];return st?st.audio:document.querySelector('audio');}
 document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('.pfu-menu button');
  if(!btn)return;
  var label=(btn.textContent||'').trim();
  var menu=btn.closest('.pfu-menu');
  if(/^Playback speed/.test(label)){
   e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
   var row=menu.querySelector('.pf-ab-speed-row');
   if(row){row.remove();return;}
   row=document.createElement('div');row.className='pf-ab-speed-row';
   [0.75,1,1.25,1.5,2].forEach(function(v){
    var b=document.createElement('button');b.type='button';b.textContent=v+'x';
    var a=audio();if(a&&Math.abs((a.playbackRate||1)-v)<0.01)b.className='pf-on';
    b.addEventListener('click',function(ev){
     ev.preventDefault();ev.stopPropagation();
     var id=studioId();
     if(typeof studioSetSpeed==='function')studioSetSpeed(id,v);
     var aa=audio();if(aa)aa.playbackRate=v;
     row.querySelectorAll('button').forEach(function(x){x.classList.toggle('pf-on',x===b);});
     menu.classList.add('pfu-open');
    });
    row.appendChild(b);
   });
   btn.insertAdjacentElement('afterend',row);
   menu.classList.add('pfu-open');
  }else if(/^Captions/.test(label)){
   e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
   var id=studioId(),st=window.PA_STUDIOS&&PA_STUDIOS[id];
   var cap=document.getElementById('studio-caption-'+id)||document.querySelector('.studio-caption');
   var on=!(st&&st.captions);
   if(st)st.captions=on;
   if(cap){cap.dataset.pfUserCapB='1';cap.dataset.captions=on?'on':'off';
    cap.style.setProperty('display',on?'block':'none','important');}
   var span=btn.querySelector('span')||btn;
   span.textContent=on?'Captions: On':'Captions: Off';
   menu.classList.add('pfu-open');
  }else if(/^Course content/.test(label)){
   var layout=document.querySelector('.pfu-layout');
   if(layout&&window.innerWidth<=900){
    e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
    layout.classList.toggle('pfu-sidebar-closed');
    menu.classList.remove('pfu-open');
   }
  }
 },true);
 /* mobile sidebar starts closed as drawer, desktop open by default */
 function initSide(){
  var layout=document.querySelector('.pfu-layout');if(!layout||layout.__pfSideAB)return;
  layout.__pfSideAB=1;
  if(window.innerWidth<=900)layout.classList.add('pfu-sidebar-closed');
 }
 initSide();setInterval(initSide,1000);
})();

/* FINAL20261217AB D4 captions toggle all elements */
(function(){
 if(window.__pfCapAB)return;window.__pfCapAB=1;
 document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('.pfu-menu button');
  if(!btn||!/^Captions/.test((btn.textContent||'').trim()))return;
  setTimeout(function(){
   var on=/On/.test(btn.textContent);
   document.querySelectorAll('.studio-caption').forEach(function(cap){
    cap.dataset.pfUserCapB='1';cap.dataset.captions=on?'on':'off';
    cap.style.setProperty('display',on?'block':'none','important');
   });
  },30);
 },true);
})();

/* FINAL20261217AB D4D5 final flags and arrow inline */
(function(){
 if(window.__pfCapAB4)return;window.__pfCapAB4=1;
 function tick(){
  document.querySelectorAll('.pfu-side-arrow').forEach(function(a){
   a.style.setProperty('z-index','140','important');
   a.style.setProperty('opacity','1','important');
   a.style.setProperty('pointer-events','auto','important');
  });
  document.querySelectorAll('.studio-caption').forEach(function(cap){
   if(cap.dataset.captions==='on'){
    cap.dataset.pfUserCap='1';cap.dataset.pfUserCapB='1';
    if(getComputedStyle(cap).display==='none')cap.style.setProperty('display','block','important');
   }
  });
 }
 tick();setInterval(tick,600);
 document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('.pfu-menu button');
  if(btn&&/^Captions/.test((btn.textContent||'').trim()))setTimeout(tick,40);
 },true);
})();

/* FINAL20261217AC safe-area: viewport-fit, notch reserve, measured sticky offsets */
(function(){
 if(window.__pfSafeAC)return;window.__pfSafeAC=1;
 try{
  var m=document.querySelector('meta[name="viewport"]');
  if(m&&!/viewport-fit/.test(m.content))m.content=m.content+', viewport-fit=cover';
  if(/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1))
   document.documentElement.classList.add('pf-notch');
 }catch(e){}
 function measure(){
  var p=document.querySelector('.pfu-maincol .studio .player,.player');
  if(p){var h=Math.round(p.getBoundingClientRect().height);
   if(h>0&&document.documentElement.style.getPropertyValue('--pf-player-h')!==h+'px')
    document.documentElement.style.setProperty('--pf-player-h',h+'px');}
 }
 measure();setInterval(measure,800);
 setInterval(function(){document.querySelectorAll('.studio-caption[data-captions="on"]').forEach(function(c){if(c.style.display!=='-webkit-box')c.style.setProperty('display','block','important') /* FINAL20261217AM */;});},700); /* FINAL20261217AI */ /* FINAL20261217AC caption clamp */
 window.addEventListener('resize',measure);
 window.addEventListener('orientationchange',function(){setTimeout(measure,250);});
})();
/* FINAL20261217AD semi-transparent captions */

/* FINAL20261217AE rAF sync rescale + hands-on strip + line marker */
(function(){
 if(window.__pfAE)return;window.__pfAE=1;
 function stripHands(){
  document.querySelectorAll('.pf-beat,.studio-scene-vis li,.studio-scene-vis tr').forEach(function(e){
   if(/hands[- ]on exercise/i.test(e.textContent||''))e.style.setProperty('display','none','important');});
 }
 stripHands();
 var lastBeat=-1,lastLine=null;
 function tick(){
  requestAnimationFrame(tick);
  var audio=document.querySelector('audio[id^="studio-audio"]');if(!audio)return;
  var beats=[].slice.call(document.querySelectorAll('.pf-beat'));if(!beats.length)return;
  var declared=parseFloat((document.querySelector('.pf-beats')||{}).dataset&&document.querySelector('.pf-beats').dataset.pfDuration)||0;
  var dur=audio.duration&&isFinite(audio.duration)?audio.duration:declared;
  var scale=(declared>0&&dur>0)?dur/declared:1;
  var t=audio.currentTime||0,idx=0;
  beats.forEach(function(b,i){var t0=parseFloat(b.dataset.t0)*scale,t1=parseFloat(b.dataset.t1)*scale;
   if(t>=t0&&t<t1)idx=i;});
  if(idx!==lastBeat){lastBeat=idx;
   beats.forEach(function(b,i){b.classList.toggle('pf-line-now',i===idx);});
   /* FINAL20261217AJ transcript paragraph owned by AH only */
  }
 }
 requestAnimationFrame(tick);
})();

/* FINAL20261217AF */

/* FINAL20261217AG transcript immediate current line, no Close */
(function(){
 if(window.__pfAG)return;window.__pfAG=1;
 var manualUntil=0;
 document.addEventListener('touchmove',function(e){if(e.target.closest&&e.target.closest('.pfu-tabpanel'))manualUntil=Date.now()+9000;},{passive:true});
 document.addEventListener('wheel',function(e){if(e.target.closest&&e.target.closest('.pfu-tabpanel'))manualUntil=Date.now()+9000;},{passive:true});
 function show(panel,force){
  if(!panel)return;
  panel.querySelectorAll('.pfu-panel-close').forEach(function(n){n.remove();});
  var d=panel.querySelector('details.studio-transcript');if(!d)return;
  if(!d.open)d.open=true;
  var sum=d.querySelector('summary');if(sum&&sum.style.display!=='none')sum.style.setProperty('display','none','important'); /* FINAL20261217AI */
  if(!force&&Date.now()<manualUntil)return;
  var line=d.querySelector('.pf-line-now')||d.querySelector('p');
  if(!line)return;
  /* FINAL20261217BH sentence line only, no whole para */
  var target=line.offsetTop-panel.clientHeight/2+line.offsetHeight/2;
  /* offsetTop is relative to offsetParent; use rects for accuracy */
  var pr=panel.getBoundingClientRect(),lr=line.getBoundingClientRect();
  target=panel.scrollTop+(lr.top-pr.top)-panel.clientHeight/2+lr.height/2;
  if(force||(panel.__pfLineAI!==line&&Math.abs(panel.scrollTop-target)>24)){panel.__pfLineAI=line;panel.scrollTop=Math.max(0,target);} /* FINAL20261217AI no refresh blink */
 }
 function tick(force){
  document.querySelectorAll('.pfu-panel-close').forEach(function(n){n.remove();});
  document.querySelectorAll('.pfu-tabpanel').forEach(function(p){show(p,force);});
 }
 document.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('.pfu-tabs button');
  if(b&&b.textContent.trim()==='Transcript'){manualUntil=0;setTimeout(function(){tick(true);},60);setTimeout(function(){tick(true);},300);}
 },true);
 tick(true);setInterval(function(){var a=document.querySelector('audio[id^="studio-audio"]');if(a&&!a.paused&&!a.ended)tick(false);},700); /* FINAL20261217AI stopped = no interval work */
})();

/* FINAL20261217AH single source: caption text = current transcript sentence.
   Beat notes anchor transcript char positions to audio time; interpolation
   between anchors picks ONE sentence used for both caption and line marker. */
(function(){
 if(window.__pfAH)return;window.__pfAH=1;
 function norm(s){return (s||'').replace(/\s+/g,' ').trim();}
 function sentences(text){
  /* FINAL20261217AL protect pacs.008, decimals, abbreviations */
  text=text.replace(/([A-Za-z0-9])\.([A-Za-z0-9])/g,'$1\u0001$2')
           .replace(/\b(e\.g|i\.e|etc|Mr|Mrs|Dr|vs|No)\./g,'$1\u0001');
  var out=[],re=/[^.!?]+[.!?]+["')\]]*\s*/g,m,last=0;
  while((m=re.exec(text))){if(m[0].trim())out.push({text:m[0].trim().split('\u0001').join('.'),start:m.index,end:m.index+m[0].length});last=re.lastIndex;}
  if(last<text.length&&text.slice(last).trim())out.push({text:text.slice(last).trim().split('\u0001').join('.'),start:last,end:text.length});
  return out.length?out:[{text:text,start:0,end:text.length}];
 }
 function build(audio){
  var id=audio.id.replace('studio-audio-','');
  var cap=document.getElementById('studio-caption-'+id);
  var tr=document.getElementById('studio-transcript-'+id);
  if(!cap||!tr)return null;
  var paras=[].slice.call(tr.querySelectorAll(':scope > p'));
  if(!paras.length)paras=[].slice.call(tr.querySelectorAll('p'));
  if(!paras.length)return null;
  var joined='',sents=[];
  paras.forEach(function(p,pi){
   var base=joined.length;var txt=norm(p.textContent);
   sentences(txt).forEach(function(s){ /* FINAL20261217AS pause-weighted timing */
    var w=s.text.length+((s.text.match(/[.!?]/g)||[]).length*10)+((s.text.match(/,/g)||[]).length*3);
    sents.push({text:s.text,para:pi,start:base+s.start,end:base+s.end,w:w});});
   joined+=txt+' ';
  });
  var __w=0;sents.forEach(function(s){s.wstart=__w;__w+=s.w;s.wend=__w;});
  var beatsEl=document.getElementById('pf-beats-'+id)||document.querySelector('.pf-beats');
  var declared=beatsEl?parseFloat(beatsEl.dataset.pfDuration)||0:0;
  var anchors=[{t:0,pos:0}];
  if(beatsEl){
   var searchFrom=0;
   [].slice.call(beatsEl.querySelectorAll('.pf-beat')).forEach(function(b){
    var spans=b.querySelectorAll('span span,span');
    var note='';
    /* note is the span after the title span */
    var title=b.querySelector('.pf-beat-title');
    var all=[].slice.call(b.querySelectorAll('span'));
    for(var i=0;i<all.length;i++){var tx=norm(all[i].textContent);
     if(title&&tx===norm(title.textContent))continue;
     if(/^(Now playing|Selected point)$/.test(tx))continue;
     if(tx.length>note.length&&tx.length<400)note=tx;}
    var t0=parseFloat(b.dataset.t0)||0;
    if(note){
     var at=joined.indexOf(note.slice(0,60),searchFrom);
     if(at<0)at=joined.indexOf(note.slice(0,40));
     if(at>=0){anchors.push({t:t0,pos:at});searchFrom=at+1;}
     else if(declared>0){anchors.push({t:t0,pos:Math.round(joined.length*t0/declared)});} /* BG drift anchor */
    }
   });
  }
  anchors.sort(function(a,b){return a.t-b.t;});
  var mono=[],maxPos=0;
  anchors.forEach(function(a){if(a.pos>=maxPos){mono.push(a);maxPos=a.pos;}});
  return {audio:audio,cap:cap,paras:paras,sents:sents,total:joined.length,
          anchors:mono,declared:declared,last:-1,lastPara:-1};
 }
 var units=[];
 function init(){
  document.querySelectorAll('audio[id^="studio-audio-"]').forEach(function(a){
   if(a.__pfAH)return;var u=build(a);if(u){a.__pfAH=u;units.push(u);}
  });
 }
 function sentenceAt(u,t,dur){
  var scale=(u.declared>0&&dur>0)?dur/u.declared:1;
  function wpos(cp){var r=0;for(var i=0;i<u.sents.length;i++){var s=u.sents[i];
    if(cp<=s.start)return s.wstart;if(cp<s.end)return s.wstart+(cp-s.start)/Math.max(1,s.end-s.start)*s.w;r=s.wend;}return r;}
  var pts=u.anchors.map(function(a){return{t:a.t*scale,pos:wpos(a.pos)};});
  pts.push({t:dur||1,pos:u.sents.length?u.sents[u.sents.length-1].wend:u.total}); /* FINAL20261217AS */
  var pos=u.total;
  for(var i=0;i<pts.length-1;i++){
   if(t>=pts[i].t&&t<=pts[i+1].t){
    var span=pts[i+1].t-pts[i].t;
    var f=span>0?(t-pts[i].t)/span:0;
    pos=pts[i].pos+f*(pts[i+1].pos-pts[i].pos);break;
   }
  }
  if(t<pts[0].t)pos=0;
  for(var j=0;j<u.sents.length;j++)if(pos<u.sents[j].wend)return j; /* FINAL20261217AS weighted */
  return u.sents.length-1;
 }
 function tick(){
  requestAnimationFrame(tick);
  if(!units.length)init();
  units.forEach(function(u){
   var dur=(u.audio.duration&&isFinite(u.audio.duration))?u.audio.duration:u.declared;
   if(!dur)return;
   var idx=sentenceAt(u,u.audio.currentTime||0,dur);
   var s=u.sents[idx];if(!s)return;
   if(u.audio.paused&&idx===u.last&&s.para===u.lastPara&&u.paras[s.para]&&u.paras[s.para].classList.contains('pf-line-now'))return; /* FINAL20261217AI paused no repaint */
   if(idx!==u.last||!u.cap.querySelector('.pf-ah-cap-text')||u.cap.querySelector('.pf-ah-cap-text').textContent!==s.text){ /* FINAL20261217AM caption=highlight sentence */
    u.last=idx;
    var span=u.cap.querySelector('.pf-ah-cap-text');
    if(!span){u.cap.innerHTML='';span=document.createElement('span');
     span.className='pf-ah-cap-text';u.cap.appendChild(span);}
    span.textContent=s.text; /* FINAL20261217AL exact transcript sentence */
    u.cap.style.setProperty('font-size',s.text.length>220?'11px':s.text.length>150?'12.5px':s.text.length>100?'13.5px':'15px','important');
    u.cap.dataset.pfAhSentence=s.text;
    u.cap.dataset.pfuShort=s.text;u.cap.dataset.pfuFull='';
   }
   var st=window.PA_STUDIOS&&PA_STUDIOS[u.audio.id.replace('studio-audio-','')];
   var on=st?!!st.captions:u.cap.dataset.captions==='on';
   if(on&&u.cap.dataset.pfUserCapB!=='1')u.cap.dataset.pfUserCapB='1';
   var capState=on?'on':'off';
   if(u.cap.dataset.captions!==capState)u.cap.dataset.captions=capState;
   var capDisp=on?'block':'none'; /* FINAL20261217AM no clamp box */
   if(u.__pfCapDisp!==capDisp){u.__pfCapDisp=capDisp;
    u.cap.style.setProperty('display',capDisp,'important');} /* FINAL20261217AI write on change */
   if(s.para!==u.lastPara||!(u.paras[s.para]&&u.paras[s.para].classList.contains('pf-line-now'))){
    u.lastPara=s.para;
    u.paras.forEach(function(p){p.classList.remove('pf-line-now');}); /* FINAL20261217BH sentence only */
   }
  });
 }
 init();[600,1800,4000].forEach(function(ms){setTimeout(init,ms);});
 requestAnimationFrame(tick);
})();

/* FINAL20261217AI paused-stable + whole-scene centred fit, write-on-change */
(function(){
 if(window.__pfAI)return;window.__pfAI=1;
 function setPaused(){
  var a=document.querySelector('audio[id^="studio-audio"]');
  var paused=!a||a.paused||a.ended;
  if(document.body.__pfPausedAI!==paused){document.body.__pfPausedAI=paused;
   document.body.classList.toggle('pf-audio-paused',paused);}
 }
 ['play','pause','ended','seeked'].forEach(function(n){
  document.addEventListener(n,setPaused,true);});
 setPaused();
 function fit(){
  setPaused();
  document.querySelectorAll('.player .studio-scene-vis').forEach(function(vis){
   if(vis.offsetParent===null&&getComputedStyle(vis).display==='none')return;
   var player=vis.closest('.player'),canvas=vis.closest('.studio-canvas');
   if(!player||!canvas)return;
   var pw=player.classList.contains('pf-fs-land')?canvas.clientWidth:player.clientWidth,ph=player.classList.contains('pf-fs-land')?canvas.clientHeight:player.clientHeight; /* FINAL20261217BI land fit */
   if(!pw||!ph)return;
   var fs=player.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===player;
   var availW=pw; /* FINAL20261217AK fit screen full width */
   var availH=fs?ph:Math.max(120,ph-52); /* FINAL20261217AV fs centred middle fit max */
   var vh=506; /* FINAL20261217AJ design stage height */
   var scale=Math.min(availW/980,availH/vh);
   var x=Math.max(0,(pw-980*scale)/2);
   var y=Math.max(0,(availH-vh*scale)/2); /* FINAL20261217AS centred above bar */
   var tr='translate('+Math.round(x)+'px,'+Math.round(y)+'px) scale('+scale.toFixed(4)+')';
   if(vis.style.height!=='506px')vis.style.setProperty('height','506px','important'); /* FINAL20261217AJ design height pin */
   if(vis.__pfTrAI!==tr||vis.style.transform!==tr){
    vis.__pfTrAI=tr;
    vis.style.setProperty('transform',tr,'important');
    vis.style.setProperty('transform-origin','0 0','important');
   }
  });
 }
 fit();
 /* BQ no interval fit AI */
 window.addEventListener('resize',function(){setTimeout(fit,30);setTimeout(fit,300);});
 document.addEventListener('fullscreenchange',function(){setTimeout(fit,30);setTimeout(fit,300);setTimeout(fit,700);});
 document.addEventListener('click',function(){setTimeout(fit,60);setTimeout(fit,350);},true);
})();

/* FINAL20261217AM labels, notes delete, fs close/help sync */
(function(){if(window.__pfAM)return;window.__pfAM=1;
 function tick(){
  var fs=document.querySelector('.player.pf-pseudo-fullscreen,.player:fullscreen');
  document.body.classList.toggle('pf-fs-open',!!fs);
  if(fs){var bar=fs.querySelector('.playerbar');if(bar){bar.style.setProperty('display','none','important') /* FINAL20261217AW no fs bar */;bar.style.setProperty('visibility','visible','important');bar.style.setProperty('opacity','1','important');}
   var cl=fs.querySelector('.pf-fs-close,.pfu-close-fs');if(cl){cl.style.setProperty('display','block','important');cl.style.setProperty('z-index','2147483002','important');}}
  document.querySelectorAll('a,button,div').forEach(function(el){
   if(el.children.length===0&&/Need help/.test(el.textContent||'')){
    var pill=el.closest('a,button')||el.parentElement||el;pill.classList.add('pf-help-pill-z');
    pill.style.setProperty('display',fs?'none':'','important');}});
  document.querySelectorAll('.player .studio-caption').forEach(function(c){c.style.setProperty('bottom','78px','important');}); /* FINAL20261217AM caption above controls inline */
  /* captions label unambiguous everywhere */
  if(window.PA_STUDIOS)Object.keys(PA_STUDIOS).forEach(function(id){var st=PA_STUDIOS[id];
   var label=st&&st.captions?'Captions: On':'Captions: Off';
   var b=document.getElementById('studio-captions-'+id);if(b&&b.textContent!==label)b.textContent=label;
   document.querySelectorAll('.pfu-menu button').forEach(function(mb){
    if(/^Captions/.test((mb.textContent||'').trim())&&mb.textContent.trim()!==label)mb.textContent=label;});});
  /* notes delete only when saved note exists */
  document.querySelectorAll('[id^="studio-note-editor-"]').forEach(function(ed){
   var ta=ed.querySelector('textarea');if(!ta)return;
   var key=ta.id.replace('studio-note-text-','');var saved='';
   try{saved=localStorage.getItem('pa-note-'+key)||localStorage.getItem('pa-note-'+key.replace(/^studio-/,''))||'';}catch(e){}
   ed.querySelectorAll('.pf-note-delete').forEach(function(d){d.classList.toggle('pf-note-empty',!saved.trim());});
   var view=ed.querySelector('.pf-note-saved-text');if(view&&!saved.trim())view.style.display='none';});
 }
 tick();setInterval(tick,800);
 document.addEventListener('click',function(){setTimeout(tick,60);setTimeout(tick,400);},true);
 document.addEventListener('fullscreenchange',function(){setTimeout(tick,60);});
})();
/* FINAL20261217AN force-live AM, no-store */

/* FINAL20261217AO icons + free tabs/captions, handlers untouched */
(function(){if(window.__pfAO)return;window.__pfAO=1;
 var P={play:'M8 5v14l11-7z',pause:'M6 5h4v14H6zM14 5h4v14h-4z',
 back:'M12 5V1L6 7l6 6V9c3.3 0 6 2.7 6 6s-2.7 6-6 6-6-2.7-6-6H4c0 4.4 3.6 8 8 8s8-3.6 8-8-3.6-8-8-8z',
 fwd:'M12 5V1l6 6-6 6V9c-3.3 0-6 2.7-6 6s2.7 6 6 6 6-2.7 6-6h2c0 4.4-3.6 8-8 8s-8-3.6-8-8 3.6-8 8-8z',
 vol:'M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z',
 mute:'M3 9v6h4l5 5V4L7 9H3zm13.6 3 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4L13.8 12l-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4L16.6 12z',
 cc:'M19 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm-8 7H9.5v-.5h-2V13h2v-.5H11V14H9a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h2v2H9.5v.5h2V11zm7 0h-1.5v-.5h-2V13h2v-.5H18V14h-2a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h2v2h-1.5v.5h2V11z',
 full:'M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z',
 menu:'M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
 speed:'M12 4a8 8 0 1 0 8 8h-2a6 6 0 1 1-6-6v2.3L16.5 6 15 4.5 12 7.5V4z'};
 function svg(n){return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+P[n]+'"/></svg>';}
 function iconFor(b){
  var l=((b.getAttribute('aria-label')||'')+' '+(b.title||'')).toLowerCase();
  if(/play|pause/.test(l))return 'play';if(/back 10/.test(l))return 'back';
  if(/forward 10/.test(l))return 'fwd';if(/mute|volume/.test(l))return 'vol';
  if(/caption/.test(l))return 'cc';if(/fullscreen/.test(l))return 'full';
  if(/setting|menu/.test(l))return 'menu';if(/speed/.test(l))return 'speed';return null;}
 function icons(){
  document.querySelectorAll('.playerbar .ctrl-btn,.pf-free-bar button').forEach(function(b){
   var n=iconFor(b);if(!n)return;
   var audio=document.querySelector('audio');var vid=b.closest('.pf-free-player')&&b.closest('.pf-free-player').querySelector('video');
   var media=vid||audio;
   if(n==='play'&&media)n=media.paused?'play':'pause';
   if(n==='vol'&&media&&media.muted)n='mute';
   var key=n+(n==='speed'?b.textContent.trim():'');
   if(b.__pfAOIcon===key)return;b.__pfAOIcon=key;
   var txt=n==='speed'?'<span class="pf-ico-txt">'+b.textContent.trim()+'</span>':'';
   if(n==='back'||n==='fwd')txt='<span class="pf-ico-txt">10</span>';
   b.innerHTML=svg(n)+txt;});
 }
 function freeTabs(){
  document.querySelectorAll('.pf-free-player').forEach(function(wrap){
   if(wrap.__pfAOTabs)return;wrap.__pfAOTabs=1;
   var v=wrap.querySelector('video');if(!v)return;
   var title=v.getAttribute('aria-label')||'Free lesson';
   var cap=document.createElement('div');cap.className='pf-free-caption';cap.textContent=title;wrap.appendChild(cap);
   var bar=wrap.querySelector('.pf-free-bar');
   if(bar&&!bar.querySelector('[data-a="cc"]')){
    var cc=document.createElement('button');cc.type='button';cc.dataset.a='cc';
    cc.setAttribute('aria-label','Captions');cc.title='Captions: Off';
    cc.addEventListener('click',function(){cap.classList.toggle('on');
     cc.title=cap.classList.contains('on')?'Captions: On':'Captions: Off';});
    var full=bar.querySelector('[data-a="full"]');bar.querySelector('.pf-free-row').insertBefore(cc,full);}
   var card=wrap.closest('article,section,li,div');
   var desc='';if(card){var ps=card.querySelectorAll('p');for(var i=0;i<ps.length;i++){var t=ps[i].textContent.trim();if(t.length>40){desc=t;break;}}}
   var tabs=document.createElement('div');tabs.className='pf-free-tabs';tabs.setAttribute('role','tablist');
   var panel=document.createElement('div');panel.className='pf-free-panel';
   var names=['Overview','Transcript','Notes','Resources'];
   function show(name){
    tabs.querySelectorAll('button').forEach(function(b){b.setAttribute('aria-selected',b.textContent===name?'true':'false');});
    if(name==='Overview')panel.innerHTML='<h3></h3><p></p>';
    else if(name==='Transcript')panel.innerHTML='<p>Turn on Captions in the player controls. A full transcript for this free video is being prepared.</p>';
    else if(name==='Notes'){panel.innerHTML='<textarea aria-label="Your notes" placeholder="Write your notes"></textarea><p><button type="button">Save note</button> <button type="button">Delete note</button></p><p class="pf-free-saved"></p>';
     var ta=panel.querySelector('textarea'),sv=panel.querySelector('.pf-free-saved');
     var key='pf-free-note-'+title;try{ta.value=localStorage.getItem(key)||'';}catch(e){}
     sv.textContent=ta.value;
     panel.querySelectorAll('button')[0].onclick=function(){try{localStorage.setItem(key,ta.value);}catch(e){}sv.textContent=ta.value;};
     panel.querySelectorAll('button')[1].onclick=function(){try{localStorage.removeItem(key);}catch(e){}ta.value='';sv.textContent='';};}
    else panel.innerHTML='<p><a href="/free-lessons">All free lessons</a> &middot; <a href="/courses">Browse courses</a></p>';
    if(name==='Overview'){panel.querySelector('h3').textContent=title;panel.querySelector('p').textContent=desc||title;}
   }
   names.forEach(function(n){var b=document.createElement('button');b.type='button';b.textContent=n;
    b.setAttribute('role','tab');b.addEventListener('click',function(){show(n);});tabs.appendChild(b);});
   wrap.parentNode.insertBefore(panel,wrap.nextSibling);
   wrap.parentNode.insertBefore(tabs,panel);show('Overview');
  });
 }
 function tick(){icons();freeTabs();}
 tick();
 document.addEventListener('click',function(){setTimeout(tick,80);},true);
})();
/* FINAL20261217AP canvas min-height + header */

/* FINAL20261217AP no-rotate fs, scene scale, single cue */
(function(){if(window.__pfAP)return;window.__pfAP=1;
 function fit(){
  document.querySelectorAll('.player').forEach(function(p){
   if(p.classList.contains('pf-pseudo-fullscreen')){
    ['transform','transform-origin','left','top','right','bottom','width','height','position'].forEach(function(k){p.style.removeProperty(k);});
    p.__pfFsKeyAA=null;
   }
   var vis=p.querySelector('.studio-scene-vis');if(!vis)return;
   var _c=p.querySelector('.studio-canvas');var pw=p.classList.contains('pf-fs-land')&&_c?_c.clientWidth:p.clientWidth,ph=p.classList.contains('pf-fs-land')&&_c?_c.clientHeight+52:p.clientHeight;if(!pw||!ph)return;
   var scale=Math.min(pw/980,Math.max(120,ph-52)/506); /* FINAL20261217BI land fit */ /* FINAL20261217AS scene above bar */
   var x=Math.round((pw-980*scale)/2),y=Math.round(Math.max(0,(Math.max(120,ph-52)-506*scale)/2)); /* FINAL20261217AS */
   var tr='translate('+x+'px,'+y+'px) scale('+scale+')';
   if(vis.__pfTrAP!==tr){vis.__pfTrAP=tr;vis.style.setProperty('transform',tr,'important');vis.style.setProperty('transform-origin','0 0','important');}
  });
  /* single cue: caption text = highlighted transcript sentence (AH dataset) */
  document.querySelectorAll('.player .studio-caption').forEach(function(c){
   var s=c.dataset.pfAhSentence;if(!s)return;
   var span=c.querySelector('.pf-ah-cap-text');
   if(span&&span.textContent!==s)span.textContent=s;
  });
 }
 fit();
 window.addEventListener('resize',fit);document.addEventListener('fullscreenchange',fit);
 document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('[data-action="fullscreen"],.ctrl-fullscreen,[aria-label="Fullscreen"],[title="Fullscreen"],[data-a="full"]');
  if(!btn)return;
  var p=btn.closest('.player,.pf-free-player');if(!p)return;
  setTimeout(function(){
   /* native first on next frames; pseudo (no rotate) already toggled by core */
   if(!document.fullscreenElement&&!p.classList.contains('pf-pseudo-fullscreen')){
    var req=p.requestFullscreen||p.webkitRequestFullscreen;
    if(req){try{var r=req.call(p);if(r&&r.catch)r.catch(function(){p.classList.add('pf-pseudo-fullscreen');});}catch(err){p.classList.add('pf-pseudo-fullscreen');}}
    else p.classList.add('pf-pseudo-fullscreen');
   }
   /* FINAL20261217AV no screen turn rotate, keep orientation */
   fit();
  },120);
 },true);
})();

/* FINAL20261217AQ no-rotate fs, scene scale, single cue */
(function(){if(window.__pfAQ)return;window.__pfAQ=1;
 function fit(){
  document.querySelectorAll('.player').forEach(function(p){
   if(p.classList.contains('pf-pseudo-fullscreen')){
    ['transform','transform-origin','left','top','right','bottom','width','height','position'].forEach(function(k){p.style.removeProperty(k);});
    p.__pfFsKeyAA=null;
   }
   var vis=p.querySelector('.studio-scene-vis');if(!vis)return;
   var _c=p.querySelector('.studio-canvas');var pw=p.classList.contains('pf-fs-land')&&_c?_c.clientWidth:p.clientWidth,ph=p.classList.contains('pf-fs-land')&&_c?_c.clientHeight+52:p.clientHeight;if(!pw||!ph)return;
   var scale=Math.min(pw/980,Math.max(120,ph-52)/506); /* FINAL20261217BI land fit */ /* FINAL20261217AS scene above bar */
   var x=Math.round((pw-980*scale)/2),y=Math.round(Math.max(0,(Math.max(120,ph-52)-506*scale)/2)); /* FINAL20261217AS */
   var tr='translate('+x+'px,'+y+'px) scale('+scale+')';
   if(vis.__pfTrAQ!==tr){vis.__pfTrAQ=tr;vis.style.setProperty('transform',tr,'important');vis.style.setProperty('transform-origin','0 0','important');}
  });
  /* single cue: caption text = highlighted transcript sentence (AH dataset) */
  document.querySelectorAll('.player .studio-caption').forEach(function(c){
   var s=c.dataset.pfAhSentence;if(!s)return;
   var span=c.querySelector('.pf-ah-cap-text');
   if(span&&span.textContent!==s)span.textContent=s;
  });
 }
 fit();
 window.addEventListener('resize',fit);document.addEventListener('fullscreenchange',fit);
 document.addEventListener('click',function(e){
  var btn=e.target.closest&&e.target.closest('[data-action="fullscreen"],.ctrl-fullscreen,[aria-label="Fullscreen"],[title="Fullscreen"],[data-a="full"]');
  if(!btn)return;
  var p=btn.closest('.player,.pf-free-player');if(!p)return;
  setTimeout(function(){
   /* native first on next frames; pseudo (no rotate) already toggled by core */
   if(!document.fullscreenElement&&!p.classList.contains('pf-pseudo-fullscreen')){
    var req=p.requestFullscreen||p.webkitRequestFullscreen;
    if(req){try{var r=req.call(p);if(r&&r.catch)r.catch(function(){p.classList.add('pf-pseudo-fullscreen');});}catch(err){p.classList.add('pf-pseudo-fullscreen');}}
    else p.classList.add('pf-pseudo-fullscreen');
   }
   /* FINAL20261217AV no screen turn rotate, keep orientation */
   fit();
  },120);
 },true);
})();

/* FINAL20261217AR help message icon + scene above bar */
(function(){if(window.__pfAR)return;window.__pfAR=1;
 var ico='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z"/></svg>';
 function tick(){
  document.querySelectorAll('a,button,div').forEach(function(el){
   if(el.children.length===0&&/^\s*(\?|Need help\?)\s*$/.test(el.textContent||'')){
    var pill=el.closest('a,button')||el;pill.classList.add('pf-help-pill-z');
    if(!pill.__pfAR){pill.__pfAR=1;pill.innerHTML=ico+'<span>Need help?</span>';}
   }});
  document.querySelectorAll('.player').forEach(function(p){
   var vis=p.querySelector('.studio-scene-vis');if(!vis)return;
   var _c=p.querySelector('.studio-canvas');var pw=p.classList.contains('pf-fs-land')&&_c?_c.clientWidth:p.clientWidth,ph=p.classList.contains('pf-fs-land')&&_c?_c.clientHeight+52:p.clientHeight;if(!pw||!ph)return;
   var availH=Math.max(120,ph-52); /* FINAL20261217BI land fit */
   var scale=Math.min(pw/980,availH/506);
   var x=Math.round((pw-980*scale)/2),y=Math.round(Math.max(0,(availH-506*scale)/2));
   var tr='translate('+x+'px,'+y+'px) scale('+scale+')';
   if(vis.__pfTrAR!==tr){vis.__pfTrAR=tr;vis.__pfTrAQ=tr;
    vis.style.setProperty('transform',tr,'important');}
   var cap=p.querySelector('.studio-caption');
   if(cap)cap.style.setProperty('bottom','58px','important');
  });
 }
 tick();/* BQ no interval AR */window.addEventListener('resize',tick);
})();

/* FINAL20261217AS remove CC button/menu, transcript remains */
(function(){if(window.__pfAS)return;window.__pfAS=1;
 function tick(){
  document.querySelectorAll('.studio-caption,.pf-free-caption').forEach(function(c){
   c.style.setProperty('display','none','important');c.dataset.captions='off';});
  document.querySelectorAll('[id^="studio-captions-"],.ctrl-captions,[data-a="cc"],[aria-label="Captions"],[title^="Captions"]').forEach(function(b){b.remove();});
  document.querySelectorAll('.pfu-menu button,.ctrl-popover button,[id^="studio-settings-"] button').forEach(function(b){
   if(/caption/i.test(b.textContent||''))b.remove();});
  if(window.PA_STUDIOS)Object.keys(PA_STUDIOS).forEach(function(id){if(PA_STUDIOS[id])PA_STUDIOS[id].captions=false;});
 }
 tick();setInterval(tick,500);document.addEventListener('click',function(){setTimeout(tick,60);},true);
})();

/* FINAL20261217AT clean bar only, no caption text */
(function(){if(window.__pfAT)return;window.__pfAT=1;
 function tick(){
  document.querySelectorAll('.playerbar button,.pf-free-bar button').forEach(function(b){
   var l=((b.getAttribute('aria-label')||'')+' '+(b.title||'')+' '+(b.dataset.a||'')).toLowerCase();
   if(/caption/.test(l)||b.dataset.a==='cc')b.remove(); /* FINAL20261217AU keep fs controls */});
  document.querySelectorAll('.studio-caption,.pf-free-caption').forEach(function(c){c.style.setProperty('display','none','important');}); /* keep node: transcript timing source */
 }
 tick();
})();

/* FINAL20261217AW iOS overlay controls all work, auto-hide playing */
(function(){if(window.__pfAW)return;window.__pfAW=1;
 var I={close:'M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z',
 vol:'M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z',
 mute:'M3 9v6h4l5 5V4L7 9H3zm13.6 3 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4L13.8 12l-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4L16.6 12z',
 back:'M12 5V1L6 7l6 6V9c3.3 0 6 2.7 6 6s-2.7 6-6 6-6-2.7-6-6H4c0 4.4 3.6 8 8 8s8-3.6 8-8-3.6-8-8-8z',
 fwd:'M12 5V1l6 6-6 6V9c-3.3 0-6 2.7-6 6s2.7 6 6 6 6-2.7 6-6h2c0 4.4-3.6 8-8 8s-8-3.6-8-8 3.6-8 8-8z',
 play:'M8 5v14l11-7z',pause:'M6 5h4v14H6zM14 5h4v14h-4z'};
 function svg(n){return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+I[n]+'"/></svg>';}
 function fmt(t){t=Math.max(0,Math.floor(t||0));return Math.floor(t/60)+':'+('0'+t%60).slice(-2);}
 function media(p){return p.querySelector('audio,video')||document.querySelector('audio[id^="studio-audio"]');}
 function build(p){
  if(p.__pfAW)return;p.__pfAW=1;
  var ov=document.createElement('div');ov.className='pf-ios-ov';
  ov.innerHTML='<div class="pf-ios-top"><button class="pf-ios-btn" data-a="close" aria-label="Close">'+svg('close')+'</button>'+
   '<button class="pf-ios-btn" data-a="vol" aria-label="Volume">'+svg('vol')+'</button></div>'+
   '<div class="pf-ios-centre"><button class="pf-ios-btn" data-a="back" aria-label="Back 10 seconds">'+svg('back')+'</button>'+
   '<button class="pf-ios-btn pf-ios-play" data-a="play" aria-label="Play">'+svg('play')+'</button>'+
   '<button class="pf-ios-btn" data-a="fwd" aria-label="Forward 10 seconds">'+svg('fwd')+'</button></div>'+
   '<div class="pf-ios-menu" role="menu"></div>'+
   '<div class="pf-ios-bottom"><span class="pf-ios-time">0:00</span><input type="range" min="0" max="1000" value="0" aria-label="Seek"><span class="pf-ios-time pf-ios-dur">0:00</span>'+
   '<button class="pf-ios-speed" data-a="speed" aria-label="Playback speed">1x</button></div>';
  p.appendChild(ov);
  var menu=ov.querySelector('.pf-ios-menu');
  [0.75,1,1.25,1.5,2].forEach(function(r){
   var b=document.createElement('button');b.textContent=r+'x';b.dataset.rate=r;
   b.onclick=function(e){e.stopPropagation();var m=media(p);if(m)m.playbackRate=r;
    ov.querySelector('.pf-ios-speed').textContent=r+'x';menu.classList.remove('on');show(p);};
   menu.appendChild(b);});
  ov.addEventListener('click',function(e){
   var b=e.target.closest('[data-a]');var m=media(p);
   if(!b){if(m&&!m.paused)show(p);return;}
   e.stopPropagation();
   var a=b.dataset.a;
   if(a==='close'){if(window.__pfExitFullscreenAB)window.__pfExitFullscreenAB();
    p.classList.remove('pf-pseudo-fullscreen');document.body.style.overflow='';
    if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen().catch(function(){});}
   else if(!m)return;
   else if(a==='play'){if(m.paused){var r=m.play();if(r&&r.catch)r.catch(function(){});}else m.pause();}
   else if(a==='back')m.currentTime=Math.max(0,(m.currentTime||0)-10);
   else if(a==='fwd')m.currentTime=Math.min(m.duration||1e9,(m.currentTime||0)+10);
   else if(a==='vol'){m.muted=!m.muted;b.innerHTML=svg(m.muted?'mute':'vol');}
   else if(a==='speed')menu.classList.toggle('on');
   show(p);sync(p);
  });
  var seek=ov.querySelector('input[type="range"]');
  seek.addEventListener('input',function(e){e.stopPropagation();var m=media(p);
   if(m&&m.duration)m.currentTime=seek.value/1000*m.duration;show(p);});
  seek.addEventListener('click',function(e){e.stopPropagation();});
 }
 function show(p){var ov=p.querySelector('.pf-ios-ov');if(!ov)return;
  ov.classList.add('on');p.__pfAWUntil=Date.now()+2000; /* FINAL20261217BH */}
 function sync(p){
  var ov=p.querySelector('.pf-ios-ov');if(!ov)return;
  var m=media(p);var fs=p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p;
  if(!fs&&!p.classList.contains('pf-bh-tap')){if(p.__pfBHhide)ov.classList.remove('on');} /* FINAL20261217BH centre normal */
  if(!m)return;
  var paused=m.paused||m.ended;
  if((paused&&!p.__pfBHhide)||Date.now()<(p.__pfAWUntil||0))ov.classList.add('on');else ov.classList.remove('on'); /* FINAL20261217BH hide 2s */
  var play=ov.querySelector('[data-a="play"]');
  var want=paused?'play':'pause';
  if(play.__icon!==want){play.__icon=want;play.innerHTML=svg(want);play.setAttribute('aria-label',paused?'Play':'Pause');}
  var vol=ov.querySelector('[data-a="vol"]');
  var vw=m.muted?'mute':'vol';
  if(vol.__icon!==vw){vol.__icon=vw;vol.innerHTML=svg(vw);}
  ov.querySelector('.pf-ios-time').textContent=fmt(m.currentTime);
  ov.querySelector('.pf-ios-dur').textContent=fmt(m.duration);
  var seek=ov.querySelector('input[type="range"]');
  if(!p.__pfDrag&&document.activeElement!==seek&&m.duration)seek.value=Math.round((m.currentTime||0)/m.duration*1000);
  var sp=ov.querySelector('.pf-ios-speed');
  var label=(m.playbackRate||1)+'x';if(sp.textContent!==label)sp.textContent=label;
 }
 function tick(){document.querySelectorAll('.player,.pf-free-player').forEach(function(p){build(p);sync(p);});}
 tick();setInterval(tick,400);
 document.addEventListener('click',function(e){
  var p=e.target.closest&&e.target.closest('.player,.pf-free-player');
  if(p&&(p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p))show(p);
 },true);
 document.addEventListener('fullscreenchange',tick);
})();

/* FINAL20261217AX fullscreen choice landscape centred seek help free courses durations */
(function(){if(window.__pfAX)return;window.__pfAX=1;
 function playerOf(b){return b.closest('.player,.pf-free-player')||document.querySelector('.player');}
 function choice(p){
  var c=p.querySelector('.pf-fs-choice');
  if(!c){c=document.createElement('div');c.className='pf-fs-choice';
   c.innerHTML='<button data-mode="land">Landscape fullscreen<small>Whole screen, turned</small></button><button data-mode="centre">Centred fullscreen<small>Middle of screen, no turn</small></button>';
   c.addEventListener('click',function(e){var b=e.target.closest('[data-mode]');if(!b)return;e.stopPropagation();
    p.classList.remove('pf-fs-land','pf-fs-centre');p.classList.add(b.dataset.mode==='land'?'pf-fs-land':'pf-fs-centre','pf-pseudo-fullscreen');
    document.body.style.overflow='hidden';document.body.classList.add('pf-fs-open');c.classList.remove('on');
    var m=p.querySelector('audio,video');if(m&&m.paused){/* paused overlay shows via AW sync */}});
   p.appendChild(c);}
  return c;
 }
 window.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('[data-action="fullscreen"],.ctrl-fullscreen,[aria-label="Fullscreen"],[title="Fullscreen"],[data-a="full"]');
  if(!b)return;var p=playerOf(b);if(!p)return;
  if(p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p)return; /* exit handled elsewhere */
  e.preventDefault();e.stopImmediatePropagation();choice(p).classList.add('on');
 },true);
 function fmt(t){t=Math.max(0,Math.floor(t||0));return Math.floor(t/60)+':'+('0'+t%60).slice(-2);}
 function tick(){
  document.querySelectorAll('a,button').forEach(function(el){
   if(/Need help/.test(el.textContent||'')){el.classList.add('pf-help-pill-z');
    el.style.setProperty('font-size','11px','important');el.style.setProperty('padding','6px 9px','important');
    el.style.setProperty('max-width','120px','important');el.style.setProperty('width','auto','important');}});
  document.querySelectorAll('.player,.pf-free-player').forEach(function(p){
   if(!p.classList.contains('pf-pseudo-fullscreen'))p.classList.remove('pf-fs-land','pf-fs-centre');
   if(p.classList.contains('pf-fs-centre'))p.style.setProperty('transform','none','important');
   if(p.classList.contains('pf-fs-land'))p.style.setProperty('transform','translate(-50%,-50%) rotate(90deg)','important');
   var m=p.querySelector('audio,video');
   if(m&&m.duration&&isFinite(m.duration)){
    p.querySelectorAll('.pf-ios-dur').forEach(function(el){el.textContent=fmt(m.duration);});}
  });
  if(/\/courses/.test(location.pathname)){
   var heads=[...document.querySelectorAll('h1,h2,h3')];
   var free=heads.find(h=>/Start free/i.test(h.textContent||''));
   if(free&&!document.querySelector('.pf-free-cards')){
    var d=document.createElement('div');d.className='pf-free-cards';
    d.innerHTML='<a href="/free-lessons">Watch 8 free video lessons<small>Same player, free after free sign-in</small></a>';
    free.parentNode.insertBefore(d,free.nextSibling);}
   if(!document.querySelector('.pf-courses-nav')&&heads.length){
    var nav=document.createElement('nav');nav.className='pf-courses-nav';
    nav.innerHTML='<a href="/free-lessons">Free lessons</a><a href="#integrated">Integrated</a><a href="#career-vault">Career Vault</a><a href="#all-in-one">All-in-One</a><a href="#smaller-courses">Smaller courses</a>';
    heads[0].parentNode.insertBefore(nav,heads[0].nextSibling);
    heads.forEach(function(h){var t=(h.textContent||'').toLowerCase();
     if(/integrated/.test(t)&&!h.id)h.id='integrated';
     if(/career vault/.test(t)&&!h.id)h.id='career-vault';
     if(/all-in-one|all in one/.test(t)&&!h.id)h.id='all-in-one';
     if(/smaller|individual course/.test(t)&&!h.id)h.id='smaller-courses';});}
  }
 }
 tick();
})();

/* FINAL20261217AZ clean single bar play seek time back forward volume speed settings fullscreen no CC */
(function(){if(window.__pfAZ)return;window.__pfAZ=1;
 var GEAR='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.4 13a7.5 7.5 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-1.7-1L14.9 3h-4l-.4 2.6a7.6 7.6 0 0 0-1.7 1l-2.4-1-2 3.4L6.4 11a7.5 7.5 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.6 7.6 0 0 0 1.7-1l2.4 1 2-3.4zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z" fill="currentColor"/></svg>';
 function role(el){
  var l=((el.getAttribute&&el.getAttribute('aria-label'))||'')+' '+((el.title)||'')+' '+(el.id||'')+' '+(el.className||'')+' '+((el.dataset&&el.dataset.a)||'');
  l=l.toLowerCase();
  if(/caption|data-a=.cc| cc /.test(l))return 'cc';
  if(el.classList&&(el.classList.contains('studio-progress')||el.classList.contains('pf-free-seek')))return 'seek';
  if(el.classList&&(el.classList.contains('ctrl-time')||el.classList.contains('pf-free-time')))return 'time';
  if(/studio-play-|data-a=.play|play lesson|play or pause/.test(l))return 'play';
  if(/back 10|data-a=.back/.test(l))return 'back';
  if(/forward 10|data-a=.fwd/.test(l))return 'fwd';
  if(/mute|volume|data-a=.mute/.test(l))return 'vol';
  if(/speed/.test(l))return 'speed';
  if(/settings/.test(l))return 'settings';
  if(/fullscreen|data-a=.full/.test(l))return 'full';
  return 'extra';
 }
 function clean(bar,row,seek){
  if(!bar||!row)return;
  if(seek&&seek.parentNode!==row)row.appendChild(seek);
  var want=['play','seek','time','back','fwd','vol','speed','settings','full'];
  var found={};
  Array.prototype.slice.call(row.children).forEach(function(el){
   var r=role(el);
   if(want.indexOf(r)<0||found[r]){el.classList.add('pf-az-hide');return;}
   found[r]=el;el.classList.remove('pf-az-hide');
  });
  want.forEach(function(r){if(found[r])row.appendChild(found[r]);});
  if(found.settings){
   var b=found.settings.tagName==='BUTTON'?found.settings:found.settings.querySelector('button');
   if(b&&b.__pfAZGear!==1){b.__pfAZGear=1;b.innerHTML=GEAR;b.setAttribute('aria-label','Player settings');b.title='Settings';}
  }
 }
 function tick(){
  document.querySelectorAll('.player .playerbar').forEach(function(bar){
   clean(bar,bar.querySelector('.ctrl-row'),bar.querySelector('.studio-progress'));});
  document.querySelectorAll('.pf-free-player .pf-free-bar').forEach(function(bar){
   var row=bar.querySelector('.pf-free-row');if(!row)return;
   if(!row.querySelector('[data-a="settings"]')){
    var s=document.createElement('button');s.type='button';s.dataset.a='settings';
    s.setAttribute('aria-label','Player settings');s.title='Settings';s.innerHTML=GEAR;
    s.addEventListener('click',function(e){e.stopPropagation();
     var sp=row.querySelector('[data-a="speed"]');if(sp)sp.click();});
    row.appendChild(s);}
   clean(bar,row,bar.querySelector('.pf-free-seek'));});
 }
 function modeBtn(){
  document.querySelectorAll('.player .pf-ios-top').forEach(function(top){
   if(top.querySelector('.pf-az-mode'))return;
   var b=document.createElement('button');b.type='button';b.className='pf-ios-btn pf-az-mode';
   b.setAttribute('aria-label','Switch fullscreen mode');b.title='Switch landscape / centred';
   b.textContent='\u21c4';b.style.fontSize='20px';
   b.addEventListener('click',function(e){e.stopPropagation();
    var p=top.closest('.player');if(!p)return;
    var land=p.classList.contains('pf-fs-land');
    p.classList.remove('pf-fs-land','pf-fs-centre');
    p.classList.add(land?'pf-fs-centre':'pf-fs-land','pf-pseudo-fullscreen');
    p.style.setProperty('transform',land?'none':'translate(-50%,-50%) rotate(90deg)','important');
   });
   top.appendChild(b);});
 }
 tick();modeBtn();
 })();

/* FINAL20261217BA close only fs arrows autohide help icon pth link durations */
(function(){if(window.__pfBA)return;window.__pfBA=1;
 var MSG='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4V6a2 2 0 0 1 2-2z" fill="currentColor"/></svg>';
 function fmt(t){t=Math.max(0,Math.floor(t||0));return Math.floor(t/60)+':'+('0'+t%60).slice(-2);}
 function tick(){
  document.querySelectorAll('.pf-fs-close,.pfu-close-fs').forEach(function(e){e.remove();});
  document.querySelectorAll('.player').forEach(function(p){
   var ovs=p.querySelectorAll('.pf-ios-ov');
   ovs.forEach(function(o,i){if(i>0)o.remove();});
   var closes=p.querySelectorAll('.pf-ios-ov [data-a="close"]');
   closes.forEach(function(c,i){if(i>0)c.remove();});
   if(!p.classList.contains('pf-pseudo-fullscreen')&&document.fullscreenElement!==p){
    if(ovs[0])ovs[0].classList.remove('on');}
   var m=p.querySelector('audio,video'),t=p.querySelector('.ctrl-time');
   if(m&&t&&m.duration&&isFinite(m.duration)){
    var txt=fmt(m.currentTime||0)+' / '+fmt(m.duration);
    if(t.textContent!==txt)t.textContent=txt;}
  });
  document.querySelectorAll('a').forEach(function(a){
   var txt=(a.textContent||'').trim().toLowerCase();
   if(/^(www\.)?paymentstraininghub\.com$/.test(txt)){
    var near=a.closest('.player')||(a.previousElementSibling&&a.previousElementSibling.classList&&a.previousElementSibling.classList.contains('player'));
    if(near||a.classList.contains('pf-watermark'))a.remove();}
   if(/need help/i.test(a.textContent||'')&&!a.__pfBAHelp){
    a.__pfBAHelp=1;a.classList.add('pf-help-pill-z');
    a.innerHTML=MSG+'<span>Need help</span>';}
  });
  document.querySelectorAll('button').forEach(function(b){
   if(/need help/i.test(b.textContent||'')&&!b.__pfBAHelp){
    b.__pfBAHelp=1;b.classList.add('pf-help-pill-z');
    b.innerHTML=MSG+'<span>Need help</span>';}});
 }
 document.addEventListener('pointerdown',function(e){
  var p=e.target.closest&&e.target.closest('.player');if(!p)return;
  p.classList.add('pf-az-show');clearTimeout(p.__pfAZT);
  p.__pfAZT=setTimeout(function(){p.classList.remove('pf-az-show');},2500);
 },true);
 document.addEventListener('mousemove',function(e){
  var p=e.target.closest&&e.target.closest('.player');if(!p)return;
  p.classList.add('pf-az-show');clearTimeout(p.__pfAZT);
  p.__pfAZT=setTimeout(function(){p.classList.remove('pf-az-show');},2500);
 },true);
 tick();
})();

/* FINAL20261217BB foundation label tag */
(function(){if(window.__pfBB)return;window.__pfBB=1;
 function tick(){document.querySelectorAll('.pf-pill,span').forEach(function(e){
  if(e.children.length===0&&/^foundation$/i.test((e.textContent||'').trim()))e.classList.add('pf-foundation-label');});}
 tick();})();

/* FINAL20261217BD just video fit minimal bar tap overlay stable no blink */
(function(){if(window.__pfBD)return;window.__pfBD=1;
 function role(el){
  var l=(((el.getAttribute&&el.getAttribute('aria-label'))||'')+' '+(el.title||'')+' '+(el.className||'')).toLowerCase();
  if(el.classList&&el.classList.contains('studio-progress'))return 'seek';
  if(el.classList&&el.classList.contains('ctrl-time'))return 'time';
  if(/play lesson|pause lesson|play or pause/.test(l))return 'play';
  if(/fullscreen/.test(l))return 'full';
  return 'other';
 }
 function fit(p){
  var c=p.querySelector('.studio-canvas'),v=p.querySelector('.studio-scene-vis');
  if(!c||!v)return;
  var w=c.clientWidth,h=c.clientHeight;
  if(!w||!h)return;
  var s=Math.min(w/980,h/506);
  var x=Math.round((w-980*s)/2),y=Math.round((h-506*s)/2);
  var key=s.toFixed(4)+':'+x+':'+y;
  if(p.__pfBDKey===key)return;
  p.__pfBDKey=key;
  v.style.setProperty('transform','translate('+x+'px,'+y+'px) scale('+s+')','important');
  v.style.setProperty('transform-origin','0 0','important');
 }
 function clean(p){
  var row=p.querySelector('.playerbar .ctrl-row');
  if(row){
   var seen={};
   Array.prototype.slice.call(row.children).forEach(function(el){
    var r=role(el),keep=(r!=='other'&&!seen[r]);
    if(keep)seen[r]=1;
    if(el.classList.contains('pf-bd-keep')!==keep)el.classList.toggle('pf-bd-keep',keep);
   });
   ['play','seek','time','full'].forEach(function(r){
    var el=Array.prototype.slice.call(row.children).filter(function(e){return role(e)===r&&e.classList.contains('pf-bd-keep');})[0];
    if(el&&row.lastChild!==el)row.appendChild(el);
   });
  }
  var ovs=p.querySelectorAll('.pf-ios-ov');
  ovs.forEach(function(o,i){if(i>0)o.remove();});
  var closes=p.querySelectorAll('.pf-ios-ov [data-a="close"]');
  closes.forEach(function(c,i){if(i>0)c.remove();});
  var inp=p.querySelector('.studio-progress input[type="range"]');
  if(inp){
   var pct=inp.max>0?(100*inp.value/inp.max):0;
   var pv=pct.toFixed(1)+'%';
   if(inp.style.getPropertyValue('--pf-seek-pct')!==pv)inp.style.setProperty('--pf-seek-pct',pv);
  }
  fit(p);
 }
 function tick(){document.querySelectorAll('.player').forEach(clean);}
 document.addEventListener('pointerdown',function(e){
  var p=e.target.closest&&e.target.closest('.player');
  if(!p)return;
  if(e.target.closest('.playerbar,button,a,input,.pf-ios-ov,.pf-fs-choice'))return;
  if(p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p)return;
  p.classList.toggle('pf-bd-tap');
  clearTimeout(p.__pfBDT);
  if(p.classList.contains('pf-bd-tap')){
   p.__pfBDT=setTimeout(function(){p.classList.remove('pf-bd-tap');},2500);
  }
 },true);
 tick();
 window.addEventListener('resize',tick);
 document.addEventListener('fullscreenchange',function(){setTimeout(tick,60);});
})();

/* FINAL20261217BE free playable signed in clear sign in */
(function(){if(window.__pfBE)return;window.__pfBE=1;
 if(location.pathname.indexOf('free-lessons')<0)return;
 function tick(){
  document.querySelectorAll('video').forEach(function(v){
   var src=v.getAttribute('src')||v.currentSrc;
   if(!src){
    var ds=v.getAttribute('data-src')||v.getAttribute('data-video-src');
    var so=v.querySelector('source[src],source[data-src]');
    if(ds){v.setAttribute('src',ds);src=ds;}
    else if(so&&(so.getAttribute('data-src'))){v.setAttribute('src',so.getAttribute('data-src'));src=v.getAttribute('src');}
   }
   var wrap=v.closest('.pf-free-player')||v.parentNode;
   if(!wrap)return;
   var ov=wrap.querySelector('.pf-be-signin');
   if(src){
    if(ov)ov.remove();
    if(v.preload==='none')v.preload='metadata';
   }else if(!ov){
    ov=document.createElement('div');ov.className='pf-be-signin';
    ov.innerHTML='<span>Sign in free to watch this lesson</span><a href="/signin">Sign in free</a>';
    wrap.appendChild(ov);
   }
  });
 }
 tick();setInterval(tick,800);
})();

/* FINAL20261217BF tap bar volume menu free one player list click change */
(function(){if(window.__pfBF)return;window.__pfBF=1;
 function role(el){
  var l=(((el.getAttribute&&el.getAttribute('aria-label'))||'')+' '+(el.title||'')+' '+(el.className||'')).toLowerCase();
  if(/mute|volume/.test(l))return 'vol';
  if(el.classList&&el.classList.contains('ctrl-settings-wrap'))return 'menu';
  if(/settings/.test(l))return 'menu';
  return 'other';
 }
 function tick(){
  document.querySelectorAll('.player').forEach(function(p){
   var bar=p.querySelector('.playerbar');
   if(bar&&bar.parentNode!==p)p.appendChild(bar);
   var row=p.querySelector('.playerbar .ctrl-row');if(!row)return;
   var seen={};
   Array.prototype.slice.call(row.children).forEach(function(el){
    var r=role(el),keep=(r!=='other'&&!seen[r]);
    if(keep)seen[r]=1;
    if(el.classList.contains('pf-bf-tapkeep')!==keep)el.classList.toggle('pf-bf-tapkeep',keep);
   });
   /* order: play seek time volume menu fullscreen */
   var full=Array.prototype.slice.call(row.children).filter(function(e){return /fullscreen/i.test(e.getAttribute('aria-label')||'');})[0];
   ['vol','menu'].forEach(function(r){
    var el=Array.prototype.slice.call(row.children).filter(function(e){return role(e)===r&&e.classList.contains('pf-bf-tapkeep');})[0];
    if(el){if(full)row.insertBefore(el,full);else row.appendChild(el);}
   });
   if(full&&row.lastChild!==full)row.appendChild(full);
  });
  /* free: one player + list */
  if(location.pathname.indexOf('free-lessons')>=0){
   document.querySelectorAll('.pf-be-signin').forEach(function(o){
    if(!o.closest('.pf-free-player'))o.remove();});
   var wraps=Array.prototype.slice.call(document.querySelectorAll('.pf-free-player'));
   if(wraps.length>1&&!document.querySelector('.pf-bf-free-list')){
    var main=wraps[0],mv=main.querySelector('video');
    var list=document.createElement('div');list.className='pf-bf-free-list';
    list.setAttribute('aria-label','Free lessons list');
    wraps.forEach(function(w,i){
     var v=w.querySelector('video');
     var title=(v&&(v.getAttribute('aria-label')||v.title))||('Free lesson '+(i+1));
     var b=document.createElement('button');b.type='button';
     if(i===0)b.className='on';
     b.innerHTML='<span class="n">'+(i+1)+'</span><span></span>';
     b.querySelector('span:last-child').textContent=title;
     b.addEventListener('click',function(){
      list.querySelectorAll('button').forEach(function(x){x.classList.remove('on');});
      b.classList.add('on');
      var src=v&&(v.getAttribute('src')||v.getAttribute('data-src'));
      var top=main.querySelector('.pf-free-top span');
      if(top)top.textContent=title;
      if(src&&mv){
       if(mv.getAttribute('src')!==src){mv.setAttribute('src',src);mv.load();}
       var ov=main.querySelector('.pf-be-signin');if(ov)ov.remove();
       var pr=mv.play();if(pr&&pr.catch)pr.catch(function(){});
      }else if(mv){mv.removeAttribute('src');try{mv.load();}catch(e){}
      }
      main.scrollIntoView({behavior:'smooth',block:'start'});
     });
     list.appendChild(b);
     if(i>0)w.classList.add('pf-bf-hidden');
    });
    main.parentNode.insertBefore(list,main.nextSibling);
   }
  }
 }
 tick();
})();

/* FINAL20261217BG single state owner: tap, overlay, slider, transcript, free */
(function(){if(window.__pfBG)return;window.__pfBG=1;
 function media(p){return p&&(p.querySelector('audio,video')||document.querySelector('audio[id^="studio-audio"]'));}
 function show(p,ms){var ov=p.querySelector('.pf-ios-ov');if(ov)ov.classList.add('on');
  p.classList.add('pf-bg-tap','pf-bd-tap');clearTimeout(p.__pfBGT);
  p.__pfBGT=setTimeout(function(){p.classList.remove('pf-bg-tap','pf-bd-tap');
   var m=media(p);if(ov&&m&&!m.paused)ov.classList.remove('on');},ms||1800);}
 /* tap video: reveal controls 1-2s, do not toggle play */
 document.addEventListener('pointerdown',function(e){
  var p=e.target.closest&&e.target.closest('.player');if(!p)return;
  if(e.target.closest('.playerbar,button,a,input,.pf-ios-ov,.pf-fs-choice,select,textarea'))return;
  show(p,1800);
 },true);
 document.addEventListener('click',function(e){
  var p=e.target.closest&&e.target.closest('.player');
  if(p&&!e.target.closest('.playerbar,button,a,input,.pf-ios-ov,.pf-fs-choice')){
   e.stopImmediatePropagation();show(p,1800);return;}
  /* overlay: single owner, stop double handlers (play flip / back10 fail) */
  var b=e.target.closest&&e.target.closest('.pf-ios-ov [data-a]');
  if(b){var pl=b.closest('.player,.pf-free-player');var m=media(pl);if(!pl)return;
   e.preventDefault();e.stopImmediatePropagation();
   var a=b.dataset.a;
   if(a==='close'){pl.classList.remove('pf-pseudo-fullscreen','pf-fs-land','pf-fs-centre');
    pl.style.removeProperty('transform');var _bar=pl.querySelector('.playerbar');if(_bar)_bar.style.removeProperty('display');document.body.style.overflow='';
    document.body.classList.remove('pf-fs-open');
    var ov=pl.querySelector('.pf-ios-ov');if(ov)ov.classList.remove('on');
    if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen().catch(function(){});}
   else if(m&&a==='play'){if(m.paused){var r=m.play();if(r&&r.catch)r.catch(function(){});}else m.pause();}
   else if(m&&a==='back')m.currentTime=Math.max(0,(m.currentTime||0)-10);
   else if(m&&a==='fwd')m.currentTime=Math.min(m.duration||1e9,(m.currentTime||0)+10);
   else if(m&&a==='vol')m.muted=!m.muted;
   else if(a==='speed'){var menu=pl.querySelector('.pf-ios-menu');if(menu)menu.classList.toggle('on');}
   show(pl,2500);return;}
  var rate=e.target.closest&&e.target.closest('.pf-ios-menu button[data-rate]');
  if(rate){var p2=rate.closest('.player,.pf-free-player');var m2=media(p2);
   e.preventDefault();e.stopImmediatePropagation();
   if(m2)m2.playbackRate=parseFloat(rate.dataset.rate);
   var menu2=p2.querySelector('.pf-ios-menu');if(menu2)menu2.classList.remove('on');
   var sp=p2.querySelector('.pf-ios-speed');if(sp)sp.textContent=rate.dataset.rate+'x';
   show(p2,1800);return;}
  /* transcript click seek */
  var para=e.target.closest&&e.target.closest('[id^="studio-transcript-"]>p');
  if(para){var tr=para.closest('[id^="studio-transcript-"]');
   var id=tr.id.replace('studio-transcript-','');
   var au=document.getElementById('studio-audio-'+id)||document.querySelector('audio[id^="studio-audio"]');
   if(au&&au.duration){var paras=[].slice.call(tr.querySelectorAll(':scope > p'));
    var total=0,before=0;
    paras.forEach(function(x){var n=(x.textContent||'').length;if(x===para)before=total;total+=n;});
    au.currentTime=total?before/total*au.duration:0;
    var r2=au.play();if(r2&&r2.catch)r2.catch(function(){});}}
 },true);
 /* slider drag: owner flag, seek on input, no sync overwrite */
 document.addEventListener('pointerdown',function(e){
  var s=e.target.closest&&e.target.closest('.pf-ios-ov input[type="range"],.studio-progress input[type="range"]');
  if(!s)return;var p=s.closest('.player,.pf-free-player');if(p)p.__pfDrag=1;
 },true);
 ['pointerup','pointercancel'].forEach(function(ev){
  document.addEventListener(ev,function(){
   document.querySelectorAll('.player,.pf-free-player').forEach(function(p){
    if(p.__pfDrag){p.__pfDrag=0;show(p,1800);}});},true);});
 document.addEventListener('input',function(e){
  var s=e.target;if(!s.matches||!s.matches('.pf-ios-ov input[type="range"]'))return;
  var p=s.closest('.player,.pf-free-player');var m=media(p);
  if(p)p.__pfDrag=1;
  if(m&&m.duration&&isFinite(m.duration))m.currentTime=s.value/1000*m.duration;
  e.stopImmediatePropagation();
 },true);
 new MutationObserver(function(){document.querySelectorAll('.player').forEach(function(p){
   if(p.classList.contains('pf-fs-land')){p.style.removeProperty('transform');['left','top','width','height'].forEach(function(k){p.style.removeProperty(k);});}
   var _ov=p.querySelector('.pf-ios-ov');if(_ov&&_ov.parentNode!==p)p.appendChild(_ov);
   if(!p.classList.contains('pf-pseudo-fullscreen')){
    if(p.classList.contains('pf-fs-land')||p.classList.contains('pf-fs-centre'))
     p.classList.remove('pf-fs-land','pf-fs-centre');
    var bar=p.querySelector('.playerbar');
    if(bar&&bar.style.display==='none')bar.style.removeProperty('display');}});})
  .observe(document.body,{attributes:true,attributeFilter:['class'],subtree:true});
 /* free: pause hidden players, one playing only */
 function freeTick(){
  if(location.pathname.indexOf('free-lessons')<0)return;
  document.querySelectorAll('.pf-free-player.pf-bf-hidden video').forEach(function(v){
   if(!v.paused)v.pause();});
  var wraps=[].slice.call(document.querySelectorAll('.pf-free-player'));
  if(wraps.length>1){
   wraps.forEach(function(w,i){if(i>0)w.classList.add('pf-bf-hidden');});
   if(!document.querySelector('.pf-bf-free-list')){
    var main=wraps[0],mv=main.querySelector('video');
    var list=document.createElement('div');list.className='pf-bf-free-list';
    wraps.forEach(function(w,i){var v=w.querySelector('video');
     var title=(v&&(v.getAttribute('aria-label')||v.title))||('Free lesson '+(i+1));
     var b=document.createElement('button');b.type='button';if(i===0)b.className='on';
     b.innerHTML='<span class="n">'+(i+1)+'</span><span></span>';
     b.querySelector('span:last-child').textContent=title;
     b.addEventListener('click',function(){
      list.querySelectorAll('button').forEach(function(x){x.classList.remove('on');});
      b.classList.add('on');
      var src=v&&(v.getAttribute('src')||v.getAttribute('data-src'));
      if(src&&mv){if(mv.getAttribute('src')!==src){mv.setAttribute('src',src);mv.load();}
       var pr=mv.play();if(pr&&pr.catch)pr.catch(function(){});}
      main.scrollIntoView({behavior:'smooth',block:'start'});});
     list.appendChild(b);});
    main.parentNode.insertBefore(list,main.nextSibling);}}
 }
 setInterval(freeTick,800);
 /* fit once on resize, write on change */
 function fit(){
  document.querySelectorAll('.player').forEach(function(p){
   var c=p.querySelector('.studio-canvas'),v=p.querySelector('.studio-scene-vis');
   if(!c||!v)return;var w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;
   var s=Math.min(w/980,h/506);
   var x=Math.round((w-980*s)/2),y=Math.round((h-506*s)/2);
   var key=s.toFixed(4)+':'+x+':'+y;
   if(p.__pfBGKey===key)return;p.__pfBGKey=key;
   v.style.setProperty('transform','translate('+x+'px,'+y+'px) scale('+s+')','important');
   v.style.setProperty('transform-origin','0 0','important');});
 }
 fit();window.addEventListener('resize',fit);
 document.addEventListener('fullscreenchange',function(){setTimeout(fit,80);});
})();

/* FINAL20261217BH centre play pause tap, hide 2s, transcript line */
(function(){if(window.__pfBH)return;window.__pfBH=1;
 function media(p){return p&&(p.querySelector('audio,video')||document.querySelector('audio[id^="studio-audio"]'));}
 function show(p){if(!p)return;p.__pfBHhide=0;p.classList.remove('pf-bh-hide');
  p.classList.add('pf-bh-tap','pf-bg-tap','pf-bd-tap');
  var ov=p.querySelector('.pf-ios-ov');if(ov)ov.classList.add('on');
  p.__pfAWUntil=Date.now()+2000;clearTimeout(p.__pfBHT);
  p.__pfBHT=setTimeout(function(){hide(p);},2000);}
 function hide(p){p.__pfBHhide=1;p.__pfAWUntil=0;
  p.classList.remove('pf-bh-tap','pf-bg-tap','pf-bd-tap');p.classList.add('pf-bh-hide');
  var ov=p.querySelector('.pf-ios-ov');if(ov)ov.classList.remove('on');}
 window.__pfBHshow=show;
 document.addEventListener('pointerdown',function(e){
  var p=e.target.closest&&e.target.closest('.player,.pf-free-player');if(!p)return;
  if(e.target.closest('.playerbar,a,input,select,textarea,.pf-fs-choice'))return;
  show(p);
 },true);
 document.addEventListener('click',function(e){
  var p=e.target.closest&&e.target.closest('.player,.pf-free-player');if(!p)return;
  if(e.target.closest('[data-a="close"]')){setTimeout(function(){hide(p);p.classList.remove('pf-pseudo-fullscreen','pf-fs-land','pf-fs-centre');},30);return;}
  show(p);
 },true);
 /* transcript: sentence (line) highlight, advances all paras */
 function norm(s){return (s||'').replace(/\s+/g,' ').trim();}
 function splitSent(text){
  text=text.replace(/([A-Za-z0-9])\.([A-Za-z0-9])/g,'$1\u0001$2')
           .replace(/\b(e\.g|i\.e|etc|Mr|Mrs|Dr|vs|No)\./g,'$1\u0001');
  var out=[],re=/[^.!?]+[.!?]+["')\]]*\s*/g,m,last=0;
  while((m=re.exec(text))){if(m[0].trim())out.push(m[0].trim().split('\u0001').join('.'));last=re.lastIndex;}
  if(last<text.length&&text.slice(last).trim())out.push(text.slice(last).trim().split('\u0001').join('.'));
  return out.length?out:[text];
 }
 var units=[];
 function build(){
  document.querySelectorAll('audio[id^="studio-audio-"]').forEach(function(a){
   if(a.__pfBH)return;
   var id=a.id.replace('studio-audio-','');
   var tr=document.getElementById('studio-transcript-'+id);
   if(!tr)return;
   var paras=[].slice.call(tr.querySelectorAll(':scope > p'));
   if(!paras.length)paras=[].slice.call(tr.querySelectorAll('p'));
   if(!paras.length)return;
   var sents=[],joined='';
   paras.forEach(function(p,pi){
    var txt=norm(p.textContent);if(!txt)return;
    p.textContent='';p.classList.remove('pf-line-now');
    splitSent(txt).forEach(function(st){
     var sp=document.createElement('span');sp.className='pf-sent';sp.textContent=st;
     p.appendChild(sp);p.appendChild(document.createTextNode(' '));
     var w=st.length+((st.match(/[.!?]/g)||[]).length*10)+((st.match(/,/g)||[]).length*3);
     sents.push({el:sp,para:pi,text:st,start:joined.length,w:w});
     joined+=st+' ';
    });
   });
   if(!sents.length)return;
   var tw=0;sents.forEach(function(s){s.wstart=tw;tw+=s.w;s.wend=tw;});
   var beatsEl=document.getElementById('pf-beats-'+id)||document.querySelector('.pf-beats');
   var declared=beatsEl?parseFloat(beatsEl.dataset.pfDuration)||0:0;
   var anchors=[{t:0,pos:0}],searchFrom=0;
   if(beatsEl)[].slice.call(beatsEl.querySelectorAll('.pf-beat')).forEach(function(b){
    var t0=parseFloat(b.dataset.t0)||0;if(!(t0>0))return;
    var title=b.querySelector('.pf-beat-title'),note='';
    [].slice.call(b.querySelectorAll('span')).forEach(function(sp){
     var tx=norm(sp.textContent);
     if(title&&tx===norm(title.textContent))return;
     if(/^(Now playing|Selected point)$/.test(tx))return;
     if(tx.length>note.length&&tx.length<400)note=tx;});
    var at=-1;
    if(note){at=joined.indexOf(note.slice(0,60),searchFrom);
     if(at<0)at=joined.indexOf(note.slice(0,40));}
    if(at>=0){anchors.push({t:t0,pos:at});searchFrom=at+1;}
    else if(declared>0)anchors.push({t:t0,pos:Math.round(joined.length*t0/declared)});
   });
   anchors.sort(function(x,y){return x.t-y.t;});
   var mono=[],mp=-1;anchors.forEach(function(an){if(an.pos>=mp){mono.push(an);mp=an.pos;}});
   var u={audio:a,tr:tr,paras:paras,sents:sents,anchors:mono,declared:declared,last:-1};
   a.__pfBH=u;units.push(u);
  });
 }
 function idxAt(u,t,dur){
  var scale=(u.declared>0&&dur>0)?dur/u.declared:1;
  function wpos(cp){for(var i=0;i<u.sents.length;i++){var s=u.sents[i];
   if(cp<=s.start)return s.wstart;
   if(cp<s.start+s.text.length)return s.wstart+(cp-s.start)/Math.max(1,s.text.length)*s.w;}
   return u.sents[u.sents.length-1].wend;}
  var pts=u.anchors.map(function(an){return{t:an.t*scale,pos:wpos(an.pos)};});
  pts.push({t:dur||1,pos:u.sents[u.sents.length-1].wend});
  var pos=0;
  for(var i=0;i<pts.length-1;i++){
   if(t>=pts[i].t&&t<=pts[i+1].t){var span=pts[i+1].t-pts[i].t;
    pos=pts[i].pos+(span>0?(t-pts[i].t)/span:0)*(pts[i+1].pos-pts[i].pos);break;}
   if(t>pts[i+1].t)pos=pts[i+1].pos;
  }
  for(var j=0;j<u.sents.length;j++)if(pos<u.sents[j].wend)return j;
  return u.sents.length-1;
 }
 function tick(){
  if(!units.length)build();
  units.forEach(function(u){
   var dur=(u.audio.duration&&isFinite(u.audio.duration))?u.audio.duration:u.declared;
   if(!dur)return;
   var idx=idxAt(u,u.audio.currentTime||0,dur);
   if(idx!==u.last){
    if(u.last>=0)u.sents[u.last].el.classList.remove('pf-sent-now');
    document.querySelectorAll('.pf-sent-now').forEach(function(e){if(e!==u.sents[idx].el)e.classList.remove('pf-sent-now');});
    u.sents[idx].el.classList.add('pf-sent-now');u.last=idx;
    var panel=document.querySelector('.pfu-tabpanel');
    var det=panel&&panel.querySelector('[id^="studio-transcript-details-"]');
    if(panel&&det&&det.open&&Date.now()>(window.__pfTranscriptManualUntil||0)){
     var pr=panel.getBoundingClientRect(),er=u.sents[idx].el.getBoundingClientRect();
     if(er.top<pr.top+8||er.bottom>pr.bottom-8)
      panel.scrollTop+=er.top-pr.top-Math.max(24,pr.height*0.3);
    }
   }
   document.querySelectorAll('[id^="studio-transcript-"] p.pf-line-now').forEach(function(p){p.classList.remove('pf-line-now');});
  });
 }
 build();[600,1800,4000].forEach(function(ms){setTimeout(build,ms);});
 setInterval(tick,150);
 document.addEventListener('timeupdate',tick,true);
 document.addEventListener('seeked',function(){setTimeout(tick,20);},true);
})();

/* FINAL20261217BI absolute fullscreen whole phone body */
(function(){if(window.__pfBI)return;window.__pfBI=1;
 var active=null;
 function fit(p){
  var c=p.querySelector('.studio-canvas'),v=p.querySelector('.studio-scene-vis');
  if(!c||!v)return;
  var w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;
  var s=Math.min(w/980,h/506);
  var x=Math.round((w-980*s)/2),y=Math.round((h-506*s)/2);
  v.style.setProperty('transform','translate('+x+'px,'+y+'px) scale('+s+')','important');
  v.style.setProperty('transform-origin','0 0','important');
  p.__pfBGKey='bi:'+w+'x'+h;
 }
 function cleanInline(p){['transform','left','top','right','bottom','width','height','margin'].forEach(function(k){p.style.removeProperty(k);});}
 function show(p){var ov=p.querySelector('.pf-ios-ov');if(ov)ov.classList.add('on');
  p.classList.remove('pf-bh-hide');p.classList.add('pf-bh-tap','pf-bg-tap','pf-bd-tap');
  p.__pfBHhide=0;p.__pfAWUntil=Date.now()+2500;
  if(window.__pfBHshow)window.__pfBHshow(p);}
 function enter(p,mode){
  if(!p.__pfBIHome){
   var ph=document.createElement('div');ph.className='pf-bi-home';ph.style.display='none';
   p.parentNode.insertBefore(ph,p);p.__pfBIHome=ph;
  }
  if(p.parentNode!==document.body)document.body.appendChild(p);
  active=p;p.__pfBIMode=mode;
  p.classList.remove('pf-fs-land','pf-fs-centre');
  p.classList.add(mode==='land'?'pf-fs-land':'pf-fs-centre','pf-pseudo-fullscreen');
  cleanInline(p);
  document.documentElement.classList.add('pf-bi-fs');
  document.body.classList.add('pf-fs-open');document.body.style.overflow='hidden';
  var c=p.querySelector('.pf-fs-choice');if(c)c.classList.remove('on');
  show(p);fit(p);
  requestAnimationFrame(function(){fit(p);window.dispatchEvent(new Event('resize'));[120,350,700].forEach(function(ms){setTimeout(function(){if(active===p)fit(p);},ms);});});
  /* native fullscreen whole phone body; pseudo fixed inset 0 remains fallback */
  try{
   var req=p.requestFullscreen||p.webkitRequestFullscreen;
   if(document.fullscreenElement===p){p.__pfBIWasNative=1;
    try{if(screen.orientation&&screen.orientation.lock&&mode==='land'&&document.fullscreenElement===p&&screen.orientation.type&&screen.orientation.type.indexOf('landscape')<0){/* lock only after native settles */setTimeout(function(){try{screen.orientation.lock('landscape').catch(function(){});}catch(err){}},600);}}catch(err){}
    setTimeout(function(){fit(p);},150);}
   else if(req){
    var r=req.call(p,{navigationUI:'hide'});
    if(r&&r.catch)r=req.call(p);
    if(r&&r.then)r.then(function(){
      try{if(screen.orientation&&screen.orientation.lock){
        if(mode==='land')screen.orientation.lock('landscape').catch(function(){});
        else if(screen.orientation.unlock)screen.orientation.unlock();
      }}catch(err){}
      setTimeout(function(){fit(p);},150);
    }).catch(function(){fit(p);});
   }
  }catch(err){try{var r2=p.requestFullscreen&&p.requestFullscreen();if(r2&&r2.catch)r2.catch(function(){});}catch(e2){}}
 }
 function exit(p){
  p=p||active;if(!p)return;
  p.classList.remove('pf-pseudo-fullscreen','pf-fs-land','pf-fs-centre','pf-bh-tap','pf-bg-tap','pf-bd-tap');
  p.classList.add('pf-bh-hide');p.__pfBHhide=1;p.__pfAWUntil=0;cleanInline(p);
  var ov=p.querySelector('.pf-ios-ov');if(ov)ov.classList.remove('on');
  document.documentElement.classList.remove('pf-bi-fs');
  document.body.classList.remove('pf-fs-open');document.body.style.overflow='';
  try{if(screen.orientation&&screen.orientation.unlock)screen.orientation.unlock();}catch(err){}
  if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen().catch(function(){});
  else if(document.webkitFullscreenElement&&document.webkitExitFullscreen)document.webkitExitFullscreen();
  var home=p.__pfBIHome;
  if(home&&home.parentNode){home.parentNode.insertBefore(p,home);home.remove();p.__pfBIHome=null;}
  if(active===p)active=null;
  requestAnimationFrame(function(){fit(p);window.dispatchEvent(new Event('resize'));});
 }
 window.__pfBIEnter=enter;window.__pfBIExit=exit;
 document.addEventListener('click',function(e){
  var modeBtn=e.target.closest&&e.target.closest('.pf-fs-choice [data-mode]');
  if(modeBtn){var p=modeBtn.closest('.player,.pf-free-player');if(!p)return;
   e.preventDefault();e.stopImmediatePropagation();
   enter(p,modeBtn.dataset.mode==='land'?'land':'centre');return;}
  var sw=e.target.closest&&e.target.closest('.pf-az-mode');
  if(sw){var p2=sw.closest('.player,.pf-free-player');if(!p2)return;
   e.preventDefault();e.stopImmediatePropagation();
   enter(p2,p2.classList.contains('pf-fs-land')?'centre':'land');return;}
  var close=e.target.closest&&e.target.closest('.pf-ios-ov [data-a="close"]');
  if(close){var p3=close.closest('.player,.pf-free-player');
   if(p3&&(p3.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p3)){
    e.preventDefault();e.stopImmediatePropagation();exit(p3);return;}}
 },true);
 document.addEventListener('fullscreenchange',function(){
  if(active&&!document.fullscreenElement&&active.__pfBIWasNative){exit(active);}
  if(active&&document.fullscreenElement===active){active.__pfBIWasNative=1;setTimeout(function(){fit(active);},120);}
 });
 document.addEventListener('webkitfullscreenchange',function(){
  if(active&&document.webkitFullscreenElement===active){active.__pfBIWasNative=1;setTimeout(function(){fit(active);},120);}
 });
 document.addEventListener('keydown',function(e){if(e.key==='Escape'&&active)exit(active);},true);
 window.addEventListener('resize',function(){if(active)fit(active);});
 window.addEventListener('orientationchange',function(){if(active)setTimeout(function(){fit(active);},200);});
 /* sole owner: strip fighting inline transforms while fullscreen */
 new MutationObserver(function(){
  if(active&&(active.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===active)){
   if(active.style.transform||active.style.width||active.style.height)cleanInline(active);
  }
 }).observe(document.documentElement,{attributes:true,attributeFilter:['style','class'],subtree:true});
})();

/* FINAL20261217BJ free one player clickable list no tabs duplicate */
(function(){if(window.__pfBJ)return;window.__pfBJ=1;
 if(location.pathname.indexOf('free-lessons')<0)return;
 function txt(el){return el?(el.textContent||'').replace(/\s+/g,' ').trim():'';}
 function cardOf(w){return w.closest('article,li,section');}
 function titleOf(w,i){
  var v=w.querySelector('video');
  var t=v&&(v.getAttribute('aria-label')||v.title);
  if(!t){var c=cardOf(w);var h=c&&c.querySelector('h2,h3,h4');t=txt(h);}
  return t||('Free lesson '+(i+1));}
 function durOf(w){
  var c=cardOf(w);var m=txt(c).match(/\b\d+:\d{2}\b/);return m?m[0]:'';}
 function tick(){
  document.querySelectorAll('.pf-free-tabs,.pf-free-panel,.pf-free-caption,.pf-clarity-eyebrow').forEach(function(e){e.remove();});
  var wraps=[].slice.call(document.querySelectorAll('.pf-free-player'));
  wraps.forEach(function(w){w.__pfAOTabs=1;});
  if(wraps.length<2)return;
  var main=wraps[0],mv=main.querySelector('video');if(!mv)return;
  var mainCard=cardOf(main);
  wraps.forEach(function(w,i){
   if(i===0)return;
   w.classList.add('pf-bf-hidden');
   var v=w.querySelector('video');if(v&&!v.paused)v.pause();
   var c=cardOf(w);
   if(c&&c!==mainCard&&!c.contains(main))c.classList.add('pf-bj-hidden-card');
  });
  /* duplicate titles: hide card headings, keep one now-playing line */
  if(mainCard)mainCard.querySelectorAll(':scope > h2,:scope > h3,:scope > h4').forEach(function(h){h.classList.add('pf-bj-hidden-card');});
  var now=document.querySelector('.pf-bj-now');
  if(!now){now=document.createElement('div');now.className='pf-bj-now';
   main.parentNode.insertBefore(now,main);}
  if(!now.textContent)now.textContent='1 of '+wraps.length+' · '+titleOf(main,0);
  var list=document.querySelector('.pf-bj-free-list');
  if(list){list.querySelectorAll('button').forEach(function(b){b.disabled=false;});return;}
  document.querySelectorAll('.pf-bf-free-list').forEach(function(e){e.remove();});
  list=document.createElement('div');list.className='pf-bj-free-list';
  list.setAttribute('aria-label','Free lessons list');
  wraps.forEach(function(w,i){
   var v=w.querySelector('video'),title=titleOf(w,i);
   var b=document.createElement('button');b.type='button';
   if(i===0)b.className='on';
   b.innerHTML='<span class="n"></span><span class="t"></span><span class="d"></span>';
   b.querySelector('.n').textContent=(i+1)+' of '+wraps.length;
   b.querySelector('.t').textContent=title;
   b.querySelector('.d').textContent=durOf(w);
   b.addEventListener('click',function(){
    list.querySelectorAll('button').forEach(function(x){x.classList.remove('on');});
    b.classList.add('on');
    now.textContent=(i+1)+' of '+wraps.length+' · '+title;
    var src=v&&(v.getAttribute('src')||v.getAttribute('data-src')||v.getAttribute('data-video-src'));
    if(!src&&v){var so=v.querySelector('source[src],source[data-src]');
     src=so&&(so.getAttribute('src')||so.getAttribute('data-src'));}
    if(src){
     if(mv.getAttribute('src')!==src){mv.setAttribute('src',src);mv.load();}
     var ov=main.querySelector('.pf-be-signin');if(ov)ov.remove();
     var pr=mv.play();if(pr&&pr.catch)pr.catch(function(){});
    }else{
     mv.removeAttribute('src');try{mv.load();}catch(e){}
     if(!main.querySelector('.pf-be-signin')){
      var o=document.createElement('div');o.className='pf-be-signin';
      o.innerHTML='<span>Sign in free to watch this lesson</span><a href="/signin">Sign in free</a>';
      main.appendChild(o);}
    }
    main.scrollIntoView({behavior:'smooth',block:'start'});
   });
   list.appendChild(b);
  });
  main.parentNode.insertBefore(list,main.nextSibling);
 }
 tick();setInterval(tick,800);
 document.addEventListener('DOMContentLoaded',tick);
})();

/* FINAL20261217BK restore player above tabs no overlap */
(function(){if(window.__pfBK)return;window.__pfBK=1;
 function isFs(p){return p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p||document.webkitFullscreenElement===p;}
 function tick(){
  var p=document.querySelector('.player');if(!p)return;
  var tabs=document.querySelector('.pfu-tabs');
  if(!isFs(p)){
   /* stranded portalled player at body end = vanished: restore above tabs */
   if(p.parentNode===document.body||(tabs&&p.parentNode!==tabs.parentNode&&tabs.parentNode.querySelector('.player')!==p)){
    var home=p.__pfBIHome;
    if(home&&home.parentNode){home.parentNode.insertBefore(p,home);home.remove();p.__pfBIHome=null;}
    else if(tabs)tabs.parentNode.insertBefore(p,tabs);
   }else if(tabs&&p.parentNode===tabs.parentNode&&(p.compareDocumentPosition(tabs)&Node.DOCUMENT_POSITION_PRECEDING)){
    tabs.parentNode.insertBefore(p,tabs);
   }
   p.classList.remove('pf-fs-land','pf-fs-centre');
   document.documentElement.classList.remove('pf-bi-fs');
   if(document.body.classList.contains('pf-fs-open')&&!document.querySelector('.pf-pseudo-fullscreen')){
    document.body.classList.remove('pf-fs-open');document.body.style.overflow='';}
   ['display','visibility','opacity','transform','left','top','width','height','position'].forEach(function(k){
    if(p.style.getPropertyValue(k))p.style.removeProperty(k);});
   var h=Math.round(p.getBoundingClientRect().height);
   var cap=Math.round(Math.min(window.innerWidth*0.62+60,560));
   if(h>40&&h<=cap)document.documentElement.style.setProperty('--pf-player-h',h+'px');
   else if(h>cap)document.documentElement.style.setProperty('--pf-player-h',cap+'px');
  }
  document.querySelectorAll('a,button').forEach(function(el){
   if(/^\s*(\?\s*)?Need help\?\s*$/.test((el.textContent||'').replace(/\s+/g,' ')))
    el.classList.add('pf-help-pill-z');});
 }
 tick();setInterval(tick,500);
 document.addEventListener('fullscreenchange',function(){setTimeout(tick,80);setTimeout(tick,400);});
 document.addEventListener('webkitfullscreenchange',function(){setTimeout(tick,80);});
 window.addEventListener('resize',tick);
})();

/* FINAL20261217BL free readable Udemy list no dark cards */
(function(){if(window.__pfBL)return;window.__pfBL=1;
 if(location.pathname.indexOf('free-lessons')<0)return;
 function tick(){
  var list=document.querySelector('.pf-bj-free-list');if(!list)return;
  var el=list;
  for(var i=0;i<6&&el&&el!==document.body;i++){
   el.classList.add('pf-bl-light-card');
   el.style.setProperty('background','transparent','important');
   el.style.setProperty('background-image','none','important');
   el.style.setProperty('box-shadow','none','important');
   el.style.setProperty('border','0','important');
   el=el.parentElement;
  }
  var now=document.querySelector('.pf-bj-now');
  if(now){now.classList.add('pf-bl-light-card');}
 }
 tick();setInterval(tick,800);document.addEventListener('DOMContentLoaded',tick);
})();

/* FINAL20261217BM free pause single owner no overlapping titles */
(function(){if(window.__pfBM)return;window.__pfBM=1;
 if(location.pathname.indexOf('free-lessons')<0)return;
 function sync(p){
  var v=p.querySelector('video');if(!v)return;
  p.querySelectorAll('[data-a="play"]').forEach(function(b){
   b.innerHTML=v.paused?'&#9654;':'&#10074;&#10074;';
   b.setAttribute('aria-label',v.paused?'Play':'Pause');});
 }
 function toggle(p){
  var v=p.querySelector('video');if(!v||!v.getAttribute('src'))return;
  if(v.paused){var r=v.play();if(r&&r.catch)r.catch(function(){});}
  else v.pause();
  setTimeout(function(){sync(p);},60);
 }
 window.addEventListener('click',function(e){
  var p=e.target.closest&&e.target.closest('.pf-free-player');if(!p)return;
  var b=e.target.closest('[data-a="play"]');
  if(b){e.preventDefault();e.stopImmediatePropagation();toggle(p);return;}
  if(e.target.tagName==='VIDEO'){e.preventDefault();e.stopImmediatePropagation();toggle(p);}
 },true);
 function tick(){
  document.querySelectorAll('.pf-free-top,.pf-free-caption').forEach(function(e){e.remove();});
  /* unwrap nested duplicate players: inner hidden wrap tick was pausing main */
  document.querySelectorAll('.pf-free-player .pf-free-player').forEach(function(inner){
   var parent=inner.parentNode;
   while(inner.firstChild)parent.insertBefore(inner.firstChild,inner);
   inner.remove();});
  var first=document.querySelector('.pf-free-player');
  if(first)first.classList.remove('pf-bf-hidden');
  var main=document.querySelector('.pf-free-player:not(.pf-bf-hidden)');
  if(main){
   var card=main.closest('article,li,section');
   if(card)card.querySelectorAll(':scope > h1,:scope > h2,:scope > h3,:scope > h4').forEach(function(h){
    h.classList.add('pf-bm-dup-title');});
   sync(main);
   var v=main.querySelector('video');
   if(v&&!v.__pfBM){v.__pfBM=1;
    v.addEventListener('play',function(){sync(main);});
    v.addEventListener('pause',function(){sync(main);});}
  }
 }
 tick();setInterval(tick,700);document.addEventListener('DOMContentLoaded',tick);
})();

/* FINAL20261217BN close only fullscreen, fit full width readable */
(function(){if(window.__pfBN)return;window.__pfBN=1;
 function isFs(p){return p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p||document.webkitFullscreenElement===p;}
 function setTr(v,tr){if(v.__pfBNTr!==tr){v.__pfBNTr=tr;v.style.setProperty('transform',tr,'important');
  v.style.setProperty('position','absolute','important');}}
 function tick(){
  var p=document.querySelector('.player');if(!p)return;
  var fs=isFs(p);
  if(!fs){
   if(document.body.classList.contains('pf-fs-open')&&!document.querySelector('.pf-pseudo-fullscreen')){
    document.body.classList.remove('pf-fs-open');document.body.style.overflow='';}
   p.querySelectorAll('[data-a="close"],.pf-fs-close').forEach(function(b){
    b.classList.add('pf-bn-close-hidden');
    b.style.setProperty('display','none','important');});
  }else{
   p.querySelectorAll('[data-a="close"],.pf-fs-close').forEach(function(b){
    b.classList.remove('pf-bn-close-hidden');b.style.removeProperty('display');});
  }
  var canvas=p.querySelector('.studio-canvas');if(!canvas)return;
  var vw=window.innerWidth,vh=window.innerHeight,tr;
  if(fs&&p.classList.contains('pf-fs-land')){
   var s=Math.min(vh/980,vw/506);
   tr='translate(-50%,-50%) rotate(90deg) scale('+s+')';
   canvas.querySelectorAll('.studio-scene-vis').forEach(function(v){
    v.style.setProperty('left','50%','important');v.style.setProperty('top','50%','important');
    v.style.setProperty('transform-origin','center center','important');setTr(v,tr);});
  }else if(fs){
   var s2=Math.min(vw/980,vh/506);
   tr='translate('+((vw-980*s2)/2)+'px,'+((vh-506*s2)/2)+'px) scale('+s2+')';
   canvas.querySelectorAll('.studio-scene-vis').forEach(function(v){
    v.style.setProperty('left','0','important');v.style.setProperty('top','0','important');
    v.style.setProperty('transform-origin','0 0','important');setTr(v,tr);});
  }else{
   var w=canvas.getBoundingClientRect().width||vw;
   var s3=w/980;
   tr='scale('+s3+')';
   canvas.style.setProperty('height',(w*506/980)+'px','important');
   canvas.querySelectorAll('.studio-scene-vis').forEach(function(v){
    v.style.setProperty('left','0','important');v.style.setProperty('top','0','important');
    v.style.setProperty('transform-origin','0 0','important');setTr(v,tr);});
  }
 }
 tick();/* BQ no interval BN */
 document.addEventListener('fullscreenchange',function(){setTimeout(tick,60);setTimeout(tick,350);});
 document.addEventListener('webkitfullscreenchange',function(){setTimeout(tick,60);});
 window.addEventListener('resize',tick);
})();

/* FINAL20261217BO single owner close fit free highlight cache bust */
(function(){if(window.__pfBO)return;window.__pfBO=1;
 function isFs(p){return p&&(p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p||document.webkitFullscreenElement===p);}
 function enforce(){
  document.querySelectorAll('.pfu-close-fs').forEach(function(b){b.remove();});
  var p=document.querySelector('.player');
  if(p){
   var fs=isFs(p);
   if(!fs){
    if(document.body.classList.contains('pf-fs-open')&&!document.querySelector('.pf-pseudo-fullscreen')){
     document.body.classList.remove('pf-fs-open');document.body.style.overflow='';}
    p.querySelectorAll('.pf-fs-close,[data-a="close"]').forEach(function(b){
     b.style.setProperty('display','none','important');
     b.style.setProperty('visibility','hidden','important');
     b.style.setProperty('opacity','0','important');
     b.style.setProperty('pointer-events','none','important');});
    var canvas=p.querySelector('.studio-canvas');
    if(canvas){
     var w=p.getBoundingClientRect().width||window.innerWidth;
     canvas.style.setProperty('width','100%','important');
     canvas.style.setProperty('height',(w*506/980)+'px','important');
     canvas.style.setProperty('margin','0','important');
     canvas.style.setProperty('padding','0','important');
     var s=w/980;
     canvas.querySelectorAll('.studio-scene-vis').forEach(function(v){
      v.style.setProperty('position','absolute','important');
      v.style.setProperty('left','0','important');
      v.style.setProperty('top','0','important');
      v.style.setProperty('width','980px','important');
      v.style.setProperty('height','506px','important');
      v.style.setProperty('max-width','none','important');
      v.style.setProperty('transform-origin','0 0','important');
      var tr='scale('+s+')';
      v.__pfBOTr=tr;if(v.style.getPropertyValue('transform')!==tr)v.style.setProperty('transform',tr,'important');
     });
    }
   }
  }
  /* free list: readable rows, highlight follows now-playing */
  var list=document.querySelector('.pf-bj-free-list');
  if(list){
   list.style.setProperty('background','#FFFFFF','important');
   list.style.setProperty('color','#1C1D1F','important');
   var now=document.querySelector('.pf-bj-now');
   var m=now&&(now.textContent||'').match(/^\s*(\d+)\s+of\s+\d+/);
   var idx=m?parseInt(m[1],10)-1:-1;
   list.querySelectorAll('button').forEach(function(b,i){
    var on=(i===idx);
    if(idx>=0)b.classList.toggle('on',on);
    b.style.setProperty('background',on?'#FFF3CD':'#FFFFFF','important');
    b.style.setProperty('color','#1C1D1F','important');
    b.style.setProperty('border-color',on?'#C9A326':'#D1D7DC','important');
    b.style.setProperty('box-shadow',on?'inset 4px 0 0 #C9A326':'none','important');
    b.querySelectorAll('.t').forEach(function(e){e.style.setProperty('color','#1C1D1F','important');});
    b.querySelectorAll('.n').forEach(function(e){e.style.setProperty('color',on?'#7A5C00':'#6A6F73','important');});
    b.querySelectorAll('.d').forEach(function(e){e.style.setProperty('color','#6A6F73','important');e.style.setProperty('opacity','1','important');});
   });
  }
 }
 enforce();
 /* BQ no interval enforce BO */
 document.addEventListener('fullscreenchange',function(){setTimeout(enforce,30);setTimeout(enforce,300);});
 document.addEventListener('webkitfullscreenchange',function(){setTimeout(enforce,30);});
 window.addEventListener('resize',enforce);
 if(window.MutationObserver){
  var mo=new MutationObserver(function(muts){
   for(var i=0;i<muts.length;i++){
    var t=muts[i].target;
    if(t&&t.classList&&(t.classList.contains('pfu-close-fs')||t.classList.contains('pf-fs-close'))){enforce();return;}
   }
  });
  mo.observe(document.documentElement,{childList:true,subtree:true});
 }
})();

/* FINAL20261217BP landscape close centred visible fit free highlight */
(function(){if(window.__pfBP)return;window.__pfBP=1;
 function isFs(p){return p&&(p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p||document.webkitFullscreenElement===p);}
 function fit(){
  var p=document.querySelector('.player');
  if(p){
   var fs=isFs(p),land=p.classList.contains('pf-fs-land');
   var canvas=p.querySelector('.studio-canvas');
   if(canvas){
    var vw=window.innerWidth,vh=window.innerHeight,tr;
    if(fs&&land){
     canvas.style.removeProperty('inset');canvas.style.removeProperty('width');canvas.style.removeProperty('height');var cw=Math.max(vw,vh),ch=Math.min(vw,vh);
     var s=Math.min(cw/920,ch/506);
     tr='translate('+Math.round((cw-980*s)/2)+'px,'+Math.round((ch-506*s)/2)+'px) scale('+s+')';
    }else if(fs){
     var s2=vw/920;
     canvas.style.setProperty('position','absolute','important');
     canvas.style.setProperty('inset','0','important');
     canvas.style.setProperty('width','100%','important');
     canvas.style.setProperty('height','100%','important');
     canvas.style.setProperty('overflow','hidden','important');
     canvas.style.setProperty('background','#0B1F3D','important');
     tr='translate('+Math.round((vw-980*s2)/2)+'px,'+Math.round((vh-506*s2)/2)+'px) scale('+s2+')';
    }else{
     var w=p.getBoundingClientRect().width||vw;
     var s3=w/920;
     canvas.style.setProperty('width','100%','important');
     canvas.style.setProperty('height',(w*506/920)+'px','important');
     canvas.style.setProperty('overflow','hidden','important');
     tr='translate('+Math.round((w-980*s3)/2)+'px,0px) scale('+s3+')';
    }
    canvas.querySelectorAll('.studio-scene-vis').forEach(function(v){
     v.style.setProperty('position','absolute','important');
     v.style.setProperty('left','0','important');
     v.style.setProperty('top','0','important');
     v.style.setProperty('width','980px','important');
     v.style.setProperty('height','506px','important');
     v.style.setProperty('max-width','none','important');
     v.style.setProperty('transform-origin','0 0','important');
     v.__pfBPTr=tr;v.style.setProperty('transform',tr,'important');
    });
   }
   if(fs){
    var close=p.querySelector('.pf-fs-close');
    if(!close){close=document.createElement('button');close.className='pf-fs-close';close.type='button';close.textContent='\u00d7 Close';p.appendChild(close);}
    close.classList.remove('pf-bn-close-hidden');
    ['display','visibility','opacity','pointer-events'].forEach(function(k){close.style.removeProperty(k);});
    close.style.setProperty('display','block','important');
    close.style.setProperty('visibility','visible','important');
    close.style.setProperty('opacity','1','important');
    close.style.setProperty('pointer-events','auto','important');
    close.style.setProperty('z-index','2147483647','important');
   }
  }
  document.querySelectorAll('.pf-bf-free-list').forEach(function(e){e.remove();});
  var list=document.querySelector('.pf-bj-free-list');
  if(list){
   list.style.setProperty('background','#FFFFFF','important');
   var now=document.querySelector('.pf-bj-now');
   var m=now&&(now.textContent||'').match(/^\s*(\d+)\s+of\s+\d+/);
   var idx=m?parseInt(m[1],10)-1:-1;
   list.querySelectorAll('button').forEach(function(b,i){
    var on=(i===idx);
    if(idx>=0)b.classList.toggle('on',on);
    b.style.setProperty('background',on?'#FFF3CD':'#FFFFFF','important');
    b.style.setProperty('color','#1C1D1F','important');
    b.querySelectorAll('.t').forEach(function(e){e.style.setProperty('color','#1C1D1F','important');});
    b.querySelectorAll('.n').forEach(function(e){e.style.setProperty('color',on?'#7A5C00':'#6A6F73','important');});
   });
  }
 }
 document.addEventListener('click',function(e){
  var close=e.target.closest&&e.target.closest('.pf-fs-close');
  if(close){var p=close.closest('.player');
   if(p&&isFs(p)){e.preventDefault();e.stopImmediatePropagation();
    if(window.__pfBIExit)window.__pfBIExit(p);
    else{p.classList.remove('pf-pseudo-fullscreen','pf-fs-land','pf-fs-centre');document.body.classList.remove('pf-fs-open');}
    setTimeout(fit,80);return;}}
  var b=e.target.closest&&e.target.closest('.pf-bj-free-list button');
  if(b){var list=b.closest('.pf-bj-free-list');
   list.querySelectorAll('button').forEach(function(x){x.classList.remove('on');});
   b.classList.add('on');setTimeout(fit,80);}
 },true);
 fit();/* BQ no interval fit BP */
 document.addEventListener('fullscreenchange',function(){setTimeout(fit,60);setTimeout(fit,350);});
 window.addEventListener('resize',fit);
})();

/* FINAL20261217BQ stable no jump single owner */
(function(){if(window.__pfBQ)return;window.__pfBQ=1;
 function isFs(p){return p&&(p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p||document.webkitFullscreenElement===p);}
 function setP(el,k,v){if(el.style.getPropertyValue(k)!==v)el.style.setProperty(k,v,'important');}
 function fit(){
  var p=document.querySelector('.player');
  if(p){
   var fs=isFs(p),land=p.classList.contains('pf-fs-land');
   var canvas=p.querySelector('.studio-canvas');
   if(canvas){
    var vw=window.innerWidth,vh=window.innerHeight,tr,key;
    if(fs&&land){
     var cw=Math.max(vw,vh),ch=Math.min(vw,vh);
     var s=Math.min(cw/920,ch/506);
     tr='translate('+Math.round((cw-980*s)/2)+'px,'+Math.round((ch-506*s)/2)+'px) scale('+s+')';
     key='land'+vw+'x'+vh;
    }else if(fs){
     var s2=vw/920;
     setP(canvas,'position','absolute');setP(canvas,'inset','0');
     setP(canvas,'width','100%');setP(canvas,'height','100%');
     setP(canvas,'overflow','hidden');setP(canvas,'background','#0B1F3D');
     tr='translate('+Math.round((vw-980*s2)/2)+'px,'+Math.round((vh-506*s2)/2)+'px) scale('+s2+')';
     key='centre'+vw+'x'+vh;
    }else{
     var w=p.getBoundingClientRect().width||vw;
     var s3=w/920;
     setP(canvas,'width','100%');
     setP(canvas,'height',(w*506/920)+'px');
     setP(canvas,'overflow','hidden');
     tr='translate('+Math.round((w-980*s3)/2)+'px,0px) scale('+s3+')';
     key='normal'+Math.round(w);
    }
    var _v0=canvas.querySelector('.studio-scene-vis');if(p.__pfBQKey!==key||!_v0||_v0.style.transform!==tr){
     p.__pfBQKey=key;p.__pfBQTr=tr;
     canvas.querySelectorAll('.studio-scene-vis').forEach(function(v){
      setP(v,'position','absolute');setP(v,'left','0');setP(v,'top','0');
      setP(v,'width','980px');setP(v,'height','506px');
      setP(v,'max-width','none');setP(v,'transform-origin','0 0');
      setP(v,'transform',tr);
     });
    }
   }
   /* exactly one Close, only in fullscreen; write only on change */
   document.querySelectorAll('.pfu-close-fs').forEach(function(b){b.remove();});
   var close=p.querySelector('.pf-fs-close');
   if(fs&&!close){close=document.createElement('button');close.className='pf-fs-close';close.type='button';close.textContent='\u00d7 Close';p.appendChild(close);}
   if(close){
    if(fs){close.classList.remove('pf-bn-close-hidden');
     setP(close,'display','block');setP(close,'visibility','visible');
     setP(close,'opacity','1');setP(close,'pointer-events','auto');
     setP(close,'z-index','2147483647');
    }else{
     setP(close,'display','none');setP(close,'visibility','hidden');
     setP(close,'opacity','0');setP(close,'pointer-events','none');
    }
   }
   if(!fs&&document.body.classList.contains('pf-fs-open')&&!document.querySelector('.pf-pseudo-fullscreen')){
    document.body.classList.remove('pf-fs-open');document.body.style.overflow='';}
  }
  /* free list highlight follows now-playing, readable rows */
  document.querySelectorAll('.pf-bf-free-list').forEach(function(e){e.remove();});
  var list=document.querySelector('.pf-bj-free-list');
  if(list){
   var now=document.querySelector('.pf-bj-now');
   var m=now&&(now.textContent||'').match(/^\s*(\d+)\s+of\s+\d+/);
   var idx=m?parseInt(m[1],10)-1:-1;
   list.querySelectorAll('button').forEach(function(b,i){
    var on=(i===idx);
    if(idx>=0&&b.classList.contains('on')!==on)b.classList.toggle('on',on);
    setP(b,'background',on?'#FFF3CD':'#FFFFFF');
    setP(b,'color','#1C1D1F');
    b.querySelectorAll('.t').forEach(function(e){setP(e,'color','#1C1D1F');});
    b.querySelectorAll('.n').forEach(function(e){setP(e,'color',on?'#7A5C00':'#6A6F73');});
   });
  }
 }
 window.__pfBQFit=fit;
 document.addEventListener('click',function(e){
  var close=e.target.closest&&e.target.closest('.pf-fs-close');
  if(close){var p=close.closest('.player');
   if(p&&isFs(p)){e.preventDefault();e.stopImmediatePropagation();
    if(window.__pfBIExit)window.__pfBIExit(p);
    else{p.classList.remove('pf-pseudo-fullscreen','pf-fs-land','pf-fs-centre');document.body.classList.remove('pf-fs-open');}
    p.__pfBQKey=null;setTimeout(fit,80);setTimeout(fit,400);return;}}
  var b=e.target.closest&&e.target.closest('.pf-bj-free-list button');
  if(b){var list=b.closest('.pf-bj-free-list');
   list.querySelectorAll('button').forEach(function(x){x.classList.remove('on');});
   b.classList.add('on');}
  setTimeout(fit,80);setTimeout(fit,400);
 },true);
 fit();
 window.addEventListener('resize',fit);
 window.addEventListener('orientationchange',function(){setTimeout(fit,120);});
 document.addEventListener('fullscreenchange',function(){var p=document.querySelector('.player');if(p)p.__pfBQKey=null;setTimeout(fit,60);setTimeout(fit,400);});
 document.addEventListener('webkitfullscreenchange',function(){setTimeout(fit,60);});
 if(window.ResizeObserver){
  var lastW=0,ro=new ResizeObserver(function(entries){
   var w=entries[0]&&entries[0].contentRect&&entries[0].contentRect.width;
   if(w&&Math.abs(w-lastW)>1){lastW=w;fit();}
  });
  var p0=document.querySelector('.player');if(p0)ro.observe(p0);
 }
 if(window.MutationObserver){
  var mo=new MutationObserver(function(){fit();});
  var now0=document.querySelector('.pf-bj-now');
  if(now0)mo.observe(now0,{childList:true,characterData:true,subtree:true});
  /* single owner: if an older event writer overwrites scene transform, reapply once.
     No interval; observer fires only on actual style mutation, then sees expected value. */
  var guarding=false;
  var so=new MutationObserver(function(){
   if(guarding)return;
   var p=document.querySelector('.player');
   var v=p&&p.querySelector('.studio-scene-vis');
   if(p&&v&&p.__pfBQTr&&v.style.transform!==p.__pfBQTr){
    guarding=true;p.__pfBQKey=null;fit();guarding=false;
   }
  });
  document.querySelectorAll('.studio-scene-vis').forEach(function(v){
   so.observe(v,{attributes:true,attributeFilter:['style']});});
 }
})();

/* FINAL20261217CD points1-5 single scroller free top no bubbles udemy arrows align top */
(function(){if(window.__pfCD)return;window.__pfCD=1;
 function setP(el,k,v){if(el.style.getPropertyValue(k)!==v)el.style.setProperty(k,v,'important');}
 function isFs(p){return p&&(p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p||document.webkitFullscreenElement===p);}
 function fit(){
  document.querySelectorAll('.pf-courses-nav').forEach(function(e){e.remove();});
  var p=document.querySelector('.player');if(!p)return;
  var canvas=p.querySelector('.studio-canvas');if(!canvas)return;
  var vw=window.innerWidth,vh=window.innerHeight,fs=isFs(p),s,tr,h;
  if(fs){s=Math.min(vw/980,vh/506);h=vh;
   tr='translate('+Math.round((vw-980*s)/2)+'px, '+Math.round((vh-506*s)/2)+'px) scale('+s.toFixed(5)+')';
  }else{var w=p.getBoundingClientRect().width||vw;s=w/980;h=w*506/980;
   tr='translate(0px, 0px) scale('+s+')';}
  setP(canvas,'width','100%');setP(canvas,'height',h+'px');
  setP(canvas,'overflow','hidden');setP(canvas,'margin','0');setP(canvas,'padding','0');
  canvas.querySelectorAll('.studio-scene-vis').forEach(function(v){
   setP(v,'position','absolute');setP(v,'left','0');setP(v,'top','0');
   setP(v,'width','980px');setP(v,'height','506px');setP(v,'max-width','none');
   setP(v,'transform-origin','0 0');setP(v,'transform',tr);p.__pfBQTr=v.style.transform;});
  var hasPrev=false,hasNext=false;
  document.querySelectorAll('button[onclick]').forEach(function(b){
   var oc=b.getAttribute('onclick')||'';
   if(!/goLesson(?:Auto)?\(/.test(oc))return;
   if(b.classList.contains('go-next')||/Next lesson/.test(b.textContent))hasNext=true;
   if(/Previous lesson/.test(b.textContent))hasPrev=true;});
  var now=document.querySelector('.pf-bj-now');
  var m=now&&(now.textContent||'').match(/^\s*(\d+)\s+of\s+(\d+)/);
  if(m){var idx=parseInt(m[1],10),tot=parseInt(m[2],10);hasPrev=idx>1;hasNext=idx<tot;}
  var prev=p.querySelector('button.pfu-prev'),next=p.querySelector('button.pfu-next');
  if(prev)prev.classList.toggle('pf-cd-hide',!hasPrev);
  if(next)next.classList.toggle('pf-cd-hide',!hasNext);
  [prev,next].forEach(function(a){if(a){setP(a,'top',(h/2)+'px');setP(a,'width','28px');setP(a,'height','44px');}});
 }
 function freeTop(){
  var el=document.querySelector('.pf-bj-now')||document.querySelector('.player');
  if(!el)return;var y=el.getBoundingClientRect().top+window.scrollY-8;
  window.scrollTo(0,Math.max(0,y));}
 window.__pfCDFit=fit;
 document.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('.pf-bj-free-list button');
  if(b){setTimeout(freeTop,120);setTimeout(freeTop,450);setTimeout(freeTop,900);}
  setTimeout(fit,90);setTimeout(fit,450);
 },true);
 fit();[400,1200,3000].forEach(function(x){setTimeout(fit,x);});
 window.addEventListener('resize',fit);
 window.addEventListener('orientationchange',function(){setTimeout(fit,150);});
 document.addEventListener('fullscreenchange',function(){setTimeout(fit,90);setTimeout(fit,450);});
 if(window.MutationObserver){
  var busy=false;
  new MutationObserver(function(){
   if(busy)return;
   if(document.querySelector('.pf-courses-nav')){busy=true;fit();busy=false;}
  }).observe(document.documentElement,{childList:true,subtree:true});
 }
})();

/* FINAL20261217CD2 fullscreen seamless seek controls show 2s hover click hide */
(function(){if(window.__pfCD2)return;window.__pfCD2=1;
 var timer=null;
 function media(p){return p&&p.querySelector('audio,video');}
 function show(p){if(!p)return;var ov=p.querySelector('.pf-ios-ov');if(!ov)return;
  ov.classList.add('on');clearTimeout(timer);
  timer=setTimeout(function(){var m=media(p);if(!m||!m.paused)ov.classList.remove('on');},2000);}
 function bind(){document.querySelectorAll('.player').forEach(function(p){
  if(p.__pfCD2)return;p.__pfCD2=1;
  p.addEventListener('mousemove',function(){show(p);});
  p.addEventListener('mouseenter',function(){show(p);});
  p.addEventListener('click',function(e){
   if(e.target.closest&&e.target.closest('button,a,input,select,textarea,.pfu-tabs'))return;
   show(p);});
  var m=media(p);if(m)m.addEventListener('pause',function(){show(p);});
 });}
 bind();[500,1500,3500].forEach(function(x){setTimeout(bind,x);});
 document.addEventListener('fullscreenchange',function(){
  setTimeout(function(){if(window.__pfCDFit)window.__pfCDFit();bind();
   show(document.querySelector('.player'));},90);[500,900].forEach(function(x){setTimeout(function(){if(window.__pfCDFit)window.__pfCDFit();},x);});});
})();

/* FINAL20261217CE seek arrows 2s fullscreen fit menu course single seek */
(function(){if(window.__pfCE)return;window.__pfCE=1;
 function media(p){return p&&(p.querySelector('audio,video')||document.querySelector('audio[id^="studio-audio"]'));}
 function isFs(p){return p&&(p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p||document.webkitFullscreenElement===p);}
 function arrows(p,on){p.querySelectorAll('button.pfu-side-arrow').forEach(function(a){
   var vis=on&&!a.classList.contains('pf-cd-hide')&&!isFs(p);
   var o=vis?'0.95':'0',pe=vis?'auto':'none';
   if(a.style.getPropertyValue('opacity')!==o)a.style.setProperty('opacity',o,'important');
   if(a.style.getPropertyValue('pointer-events')!==pe)a.style.setProperty('pointer-events',pe,'important');});}
 function hide(p){if(!p)return;p.__pfCEUntil=0;p.__pfBHhide=1;p.__pfAWUntil=0;
  p.classList.remove('pf-ce-show','pf-bh-tap','pf-bg-tap','pf-bd-tap');p.classList.add('pf-bh-hide');
  var ov=p.querySelector('.pf-ios-ov');if(ov)ov.classList.remove('on');arrows(p,false);}
 function show(p){if(!p)return;clearTimeout(p.__pfCET);clearTimeout(p.__pfBGT);clearTimeout(p.__pfBHT);
  p.__pfBHhide=0;p.__pfCEUntil=Date.now()+2000;p.__pfAWUntil=p.__pfCEUntil;
  p.classList.add('pf-ce-show','pf-bh-tap','pf-bg-tap','pf-bd-tap');p.classList.remove('pf-bh-hide');
  var ov=p.querySelector('.pf-ios-ov');if(ov)ov.classList.add('on');arrows(p,true);
  p.__pfCET=setTimeout(function(){var m=media(p);
   if(p.__pfCEDrag){show(p);return;}
   if(!m||!m.paused)hide(p);else{p.__pfCEUntil=Date.now()+2000;p.__pfAWUntil=p.__pfCEUntil;
    p.__pfCET=setTimeout(function(){var m2=media(p);if(!m2||!m2.paused)hide(p);},2000);}},2000);}
 window.__pfCEShow=show;window.__pfCEHide=hide;
 function strip(p){if(!p)return;
  if(p.classList.contains('pf-fs-land'))p.classList.remove('pf-fs-land');
  if(isFs(p)){if(!p.classList.contains('pf-fs-centre'))p.classList.add('pf-fs-centre');
   ['transform','left','top','right','bottom','width','height','position','inset'].forEach(function(k){
    if(p.style.getPropertyValue(k))p.style.removeProperty(k);});}
  var c=p.querySelector('.studio-canvas');if(c&&isFs(p)&&c.style.transform)c.style.removeProperty('transform');
  var ov=p.querySelector('.pf-ios-ov');if(ov&&isFs(p)&&ov.style.transform)ov.style.removeProperty('transform');}
 function fit(p){strip(p);if(window.__pfCDFit)window.__pfCDFit();
  if(p&&isFs(p)){var canvas=p.querySelector('.studio-canvas');
   if(canvas){var vw=window.innerWidth,vh=window.innerHeight;
    var sc=Math.min(vw/980,vh/506);
    var tr='translate('+Math.round((vw-980*sc)/2)+'px,'+Math.round((vh-506*sc)/2)+'px) scale('+sc+')';
    canvas.style.setProperty('height',vh+'px','important');
    canvas.querySelectorAll('.studio-scene-vis').forEach(function(v){
     v.style.setProperty('transform',tr,'important');
     v.style.setProperty('transform-origin','0 0','important');
     p.__pfBQTr=v.style.transform;});}}}
 function enter(p){if(!p)return;strip(p);
  p.classList.add('pf-pseudo-fullscreen','pf-fs-centre');document.body.classList.add('pf-fs-open');
  document.body.style.overflow='hidden';show(p);fit(p);
  [90,350,700].forEach(function(x){setTimeout(function(){if(isFs(p)){fit(p);}},x);});
  try{var req=p.requestFullscreen||p.webkitRequestFullscreen;
   if(req&&document.fullscreenElement!==p){var r=req.call(p);if(r&&r.catch)r.catch(function(){});}}catch(e){}
  try{if(screen.orientation&&screen.orientation.unlock)screen.orientation.unlock();}catch(e){}}
 function exit(p){if(!p)return;
  p.classList.remove('pf-pseudo-fullscreen','pf-fs-land','pf-fs-centre');
  p.style.removeProperty('transform');document.body.classList.remove('pf-fs-open');
  document.body.style.overflow='';
  try{if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen().catch(function(){});}catch(e){}
  try{if(document.webkitFullscreenElement&&document.webkitExitFullscreen)document.webkitExitFullscreen();}catch(e){}
  show(p);[90,350].forEach(function(x){setTimeout(function(){fit(p);},x);});}
 window.__pfCEEnter=enter;window.__pfCEExit=exit;
 function clean(){
  document.querySelectorAll('.chips,.pf-courses-nav,.pf-fs-choice,.pf-az-mode').forEach(function(e){e.remove();});
  document.querySelectorAll('.pfu-menu button').forEach(function(b){
   var t=(b.textContent||'').replace(/\s+/g,' ').trim();
   if(!/^(restart|restart lesson|course content|playback speed|fullscreen)$/i.test(t))b.remove();
   else if(/^restart lesson$/i.test(t)){var sp=b.querySelector('span');
    if(sp)sp.textContent='Restart';else b.textContent='Restart';}});
  document.querySelectorAll('.player,.pf-free-player').forEach(function(p){
   strip(p);
   var ovs=p.querySelectorAll('.pf-ios-ov');
   ovs.forEach(function(o,i){if(i>0)o.remove();});
   var ov=ovs[0];
   if(ov){var bottom=ov.querySelector('.pf-ios-bottom');
    if(bottom&&!bottom.querySelector('.pf-ce-full')){
     var b=document.createElement('button');b.type='button';b.className='pf-ce-full';
     b.dataset.a='full';b.setAttribute('aria-label','Fullscreen');b.title='Fullscreen';
     b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>';
     bottom.appendChild(b);}}
   if(!p.__pfCEBind){p.__pfCEBind=1;
    p.addEventListener('pointerdown',function(){show(p);},true);
    p.addEventListener('mousemove',function(){show(p);},true);
    p.addEventListener('click',function(){show(p);},true);
    var m=media(p);
    if(m&&!m.__pfCEBind){m.__pfCEBind=1;
     m.addEventListener('pause',function(){show(p);});
     m.addEventListener('play',function(){show(p);});}}
  });
  document.querySelectorAll('.pfu-sidebar').forEach(function(sb){
   if(!sb.querySelector('.pfu-side-close')){
    var head=sb.querySelector('.pfu-side-head')||sb;
    var cb=document.createElement('button');cb.type='button';cb.className='pfu-side-close';
    cb.innerHTML='&times;';cb.setAttribute('aria-label','Close course content');
    cb.addEventListener('click',function(){
     var l=sb.closest('.pfu-layout');if(l)l.classList.add('pfu-sidebar-closed');});
    head.appendChild(cb);}});
  if(window.innerWidth<=900)document.querySelectorAll('.pfu-layout').forEach(function(l){
   if(!l.__pfCEInit){l.__pfCEInit=1;l.classList.add('pfu-sidebar-closed');}});
 }
 document.addEventListener('pointerdown',function(e){
  var s=e.target.closest&&e.target.closest('.pf-ios-ov input[type="range"]');
  if(s){var p=s.closest('.player,.pf-free-player');if(p){p.__pfCEDrag=1;show(p);}}},true);
 ['pointerup','pointercancel'].forEach(function(ev){
  document.addEventListener(ev,function(){
   document.querySelectorAll('.player,.pf-free-player').forEach(function(p){
    if(p.__pfCEDrag){p.__pfCEDrag=0;show(p);}});},true);});
 document.addEventListener('input',function(e){
  var s=e.target;if(s.matches&&s.matches('.pf-ios-ov input[type="range"]')){
   var p=s.closest('.player,.pf-free-player');if(p)show(p);}},true);
 document.addEventListener('click',function(e){
  var t=e.target;
  var close=t.closest&&t.closest('.pf-ios-ov [data-a="close"],.pf-fs-close');
  if(close){var pc=close.closest('.player,.pf-free-player');
   if(pc&&isFs(pc)){e.preventDefault();e.stopImmediatePropagation();exit(pc);return;}}
  var full=t.closest&&t.closest('[data-a="full"],[data-action="fullscreen"],.ctrl-fullscreen,[aria-label="Fullscreen"],[title="Fullscreen"],.pf-fs-choice [data-mode],.pf-az-mode');
  var menuFull=null;
  if(!full){var mb=t.closest&&t.closest('.pfu-menu button');
   if(mb&&/^\s*fullscreen\s*$/i.test(mb.textContent||''))menuFull=mb;}
  if(full||menuFull){
   var p=(full&&full.closest('.player,.pf-free-player'))||document.querySelector('.player,.pf-free-player');
   if(p){e.preventDefault();e.stopImmediatePropagation();
    document.querySelectorAll('.pfu-menu').forEach(function(m){m.classList.remove('pfu-open');});
    if(isFs(p))exit(p);else enter(p);return;}}
 },true);
 document.addEventListener('keydown',function(e){
  if(e.key==='Escape')document.querySelectorAll('.player,.pf-free-player').forEach(function(p){
   if(isFs(p))exit(p);});},true);
 document.addEventListener('fullscreenchange',function(){
  document.querySelectorAll('.player,.pf-free-player').forEach(function(p){
   strip(p);if(document.fullscreenElement===p){p.classList.add('pf-pseudo-fullscreen');
    document.body.classList.add('pf-fs-open');show(p);}
   fit(p);});});
 window.addEventListener('resize',function(){
  document.querySelectorAll('.player,.pf-free-player').forEach(strip);});
 if(window.MutationObserver){
  var busy=false;
  new MutationObserver(function(){
   if(busy)return;busy=true;
   document.querySelectorAll('.player,.pf-free-player').forEach(function(p){
    strip(p);
    if(p.__pfCEUntil&&Date.now()<p.__pfCEUntil){
     if(!p.classList.contains('pf-ce-show'))p.classList.add('pf-ce-show');
     var ov=p.querySelector('.pf-ios-ov');
     if(ov&&!ov.classList.contains('on'))ov.classList.add('on');}});
   document.querySelectorAll('.player').forEach(function(p){
    arrows(p,p.classList.contains('pf-ce-show'));
    if(isFs(p)){var v=p.querySelector('.studio-scene-vis');
     if(v&&p.__pfBQTr&&v.style.transform!==p.__pfBQTr)fit(p);}});
   if(document.querySelector('.chips,.pf-fs-choice,.pf-az-mode')||
      (document.querySelector('.pfu-sidebar')&&!document.querySelector('.pfu-side-close')))clean();
   busy=false;
  }).observe(document.documentElement,{attributes:true,attributeFilter:['class','style'],childList:true,subtree:true});
 }
 clean();[400,1200,3000].forEach(function(x){setTimeout(clean,x);});
})();

/* FINAL20261217CF seek drag arrows fs bubbles course freefs no-restart 10s close */
(function(){if(window.__pfCF)return;window.__pfCF=1;
 var PLAY='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
 var PAUSE='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
 var BACK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V1L7 6l5 5V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"/><text x="12" y="16" text-anchor="middle" font-size="6" fill="currentColor">10</text></svg>';
 var FWD='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V1l5 5-5 5V7a5 5 0 1 0 5 5h2a7 7 0 1 1-7-7z"/><text x="12" y="16" text-anchor="middle" font-size="6" fill="currentColor">10</text></svg>';
 var CLOSE='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z"/></svg>';
 var FULL='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>';
 function media(p){return p&&(p.querySelector('video,audio')||document.querySelector('audio[id^="studio-audio"],audio'));}
 function isFs(p){return p&&(p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p||document.webkitFullscreenElement===p);}
 function clearBtns(p){p.querySelectorAll('.pf-ios-ov button,.pf-ios-ov input').forEach(function(b){
   ['opacity','pointer-events','visibility'].forEach(function(k){b.style.removeProperty(k);});
   if(b.dataset&&b.dataset.a==='close'&&isFs(p)){
    b.style.setProperty('display','inline-flex','important');
    b.style.setProperty('opacity','1','important');
    b.style.setProperty('pointer-events','auto','important');
    b.style.setProperty('visibility','visible','important');}});}
 function show(p){clearBtns(p);if(window.__pfCEShow){window.__pfCEShow(p);clearBtns(p);}
  else if(p){p.classList.add('pf-ce-show');var o=p.querySelector('.pf-ios-ov');if(o)o.classList.add('on');}}
 function fmt(t){if(!isFinite(t)||t<0)t=0;var m=Math.floor(t/60),s=Math.floor(t%60);
  return m+':'+(s<10?'0':'')+s;}
 function btn(a,label,html,cls){var b=document.createElement('button');b.type='button';
  b.dataset.a=a;b.setAttribute('aria-label',label);b.title=label;b.innerHTML=html;
  if(cls)b.className=cls;return b;}
 function ensure(p){
  var ov=p.querySelector('.pf-ios-ov');
  if(!ov){ov=document.createElement('div');ov.className='pf-ios-ov';p.appendChild(ov);}
  var top=ov.querySelector('.pf-ios-top');
  if(!top){top=document.createElement('div');top.className='pf-ios-top';ov.insertBefore(top,ov.firstChild);}
  if(!top.querySelector('[data-a="close"]'))top.insertBefore(btn('close','Close',CLOSE,'pf-ios-btn'),top.firstChild);
  var centre=ov.querySelector('.pf-ios-centre');
  if(!centre){centre=document.createElement('div');centre.className='pf-ios-centre';ov.appendChild(centre);}
  if(!centre.querySelector('[data-a="back"]'))centre.insertBefore(btn('back','Back 10 seconds',BACK,'pf-ios-btn'),centre.firstChild);
  if(!centre.querySelector('[data-a="play"]')){
   var cb=centre.querySelector('[data-a="back"]');
   centre.insertBefore(btn('play','Play',PLAY,'pf-ios-btn pf-ios-play'),cb?cb.nextSibling:null);}
  if(!centre.querySelector('[data-a="fwd"]'))centre.appendChild(btn('fwd','Forward 10 seconds',FWD,'pf-ios-btn'));
  var bottom=ov.querySelector('.pf-ios-bottom');
  if(!bottom){bottom=document.createElement('div');bottom.className='pf-ios-bottom';ov.appendChild(bottom);}
  var range=bottom.querySelector('input[type="range"]');
  if(!range){range=document.createElement('input');range.type='range';range.min='0';
   range.max='1000';range.value='0';range.setAttribute('aria-label','Seek');bottom.appendChild(range);}
  if(!bottom.querySelector('[data-a="back"]'))bottom.insertBefore(btn('back','Back 10 seconds',BACK,'pf-cf-btn'),bottom.firstChild);
  if(!bottom.querySelector('[data-a="play"]')){
   var bb=bottom.querySelector('[data-a="back"]');
   bottom.insertBefore(btn('play','Play',PLAY,'pf-cf-btn'),bb?bb.nextSibling:null);}
  if(!bottom.querySelector('[data-a="fwd"]')){
   var pb=bottom.querySelector('[data-a="play"]');
   bottom.insertBefore(btn('fwd','Forward 10 seconds',FWD,'pf-cf-btn'),pb?pb.nextSibling:null);}
  if(!bottom.querySelector('.pf-ios-time')){
   var t=document.createElement('span');t.className='pf-ios-time';t.textContent='0:00';
   bottom.insertBefore(t,range);}
  if(!bottom.querySelector('.pf-ios-dur')){
   var d=document.createElement('span');d.className='pf-ios-time pf-ios-dur';d.textContent='0:00';
   bottom.insertBefore(d,range.nextSibling);}
  if(!bottom.querySelector('[data-a="speed"]')){
   var sp=btn('speed','Playback speed','1x','pf-ios-speed');bottom.appendChild(sp);}
  bottom.querySelectorAll('[data-a="full"]').forEach(function(x){
   x.dataset.a='cf-full';x.setAttribute('aria-label','Enter fullscreen');x.title='Enter fullscreen';});
  if(!bottom.querySelector('[data-a="cf-full"]'))bottom.appendChild(btn('cf-full','Enter fullscreen',FULL,'pf-ce-full'));
  sync(p);
 }
 function sync(p){var m=media(p);if(!m)return;
  p.querySelectorAll('[data-a="play"]').forEach(function(b){
   var want=m.paused?PLAY:PAUSE;
   if(b.__pfCFIcon!==want){b.__pfCFIcon=want;b.innerHTML=want;
    b.setAttribute('aria-label',m.paused?'Play':'Pause');}});
  var dur=m.duration||0,ct=m.currentTime||0;
  p.querySelectorAll('.pf-ios-ov input[type="range"]').forEach(function(r){
   if(!p.__pfCFDrag&&dur>0)r.value=Math.round(ct/dur*1000);});
  p.querySelectorAll('.pf-ios-bottom .pf-ios-time:not(.pf-ios-dur)').forEach(function(e){e.textContent=fmt(ct);});
  p.querySelectorAll('.pf-ios-dur').forEach(function(e){e.textContent=fmt(dur);});
  p.querySelectorAll('[data-a="speed"]').forEach(function(e){
   var v=(m.playbackRate||1)+'x';if(e.textContent!==v)e.textContent=v;});
 }
 function fit(p){if(!p||!isFs(p))return;
  var vw=window.innerWidth,vh=window.innerHeight;
  var v=p.querySelector('.studio-scene-vis');
  if(v){var sc=Math.min(vw/980,vh/506);
   var tr='translate('+Math.round((vw-980*sc)/2)+'px,'+Math.round((vh-506*sc)/2)+'px) scale('+sc+')';
   v.style.setProperty('transform',tr,'important');
   v.style.setProperty('transform-origin','0 0','important');p.__pfCFTr=tr;}
  var c=p.querySelector('.studio-canvas');
  if(c){c.style.setProperty('width',vw+'px','important');
   c.style.setProperty('height',vh+'px','important');}}
 function enter(p){if(!p)return;
  p.classList.remove('pf-fs-land');p.classList.add('pf-pseudo-fullscreen','pf-fs-centre');
  document.body.classList.add('pf-fs-open');document.body.style.overflow='hidden';
  show(p);fit(p);clearBtns(p);
  [60,250,600,1200].forEach(function(x){setTimeout(function(){if(isFs(p)){fit(p);sync(p);clearBtns(p);}},x);});
  try{var req=p.requestFullscreen||p.webkitRequestFullscreen;
   if(req&&document.fullscreenElement!==p){var r=req.call(p);
    if(r&&r.then)r.then(function(){
     try{if(screen.orientation&&screen.orientation.lock)screen.orientation.lock('landscape').catch(function(){});}catch(e){}
     fit(p);}).catch(function(){});}}catch(e){}}
 function exit(p){if(!p)return;
  p.classList.remove('pf-pseudo-fullscreen','pf-fs-land','pf-fs-centre');
  document.body.classList.remove('pf-fs-open');document.body.style.overflow='';
  try{if(screen.orientation&&screen.orientation.unlock)screen.orientation.unlock();}catch(e){}
  try{if(document.fullscreenElement&&document.exitFullscreen){var r=document.exitFullscreen();if(r&&r.catch)r.catch(function(){});}}catch(e){}
  try{if(document.webkitFullscreenElement&&document.webkitExitFullscreen)document.webkitExitFullscreen();}catch(e){}
  show(p);sync(p);}
 window.__pfCFEnter=enter;window.__pfCFExit=exit;
 function clean(){
  document.querySelectorAll('.pfu-menu button').forEach(function(b){
   var t=(b.textContent||'').replace(/\s+/g,' ').trim();
   if(!/^(course content|playback speed|fullscreen)$/i.test(t))b.remove();});
  document.querySelectorAll('.player,.pf-free-player').forEach(function(p){
   ensure(p);
   var m=media(p);
   if(m&&!m.__pfCFBind){m.__pfCFBind=1;
    ['timeupdate','loadedmetadata','durationchange','play','pause','ratechange'].forEach(function(ev){
     m.addEventListener(ev,function(){sync(p);});});}
   if(window.IntersectionObserver&&!p.__pfCFObs){p.__pfCFObs=1;
    new IntersectionObserver(function(es){es.forEach(function(e){
     document.body.classList.toggle('pf-cf-player-visible',e.isIntersecting);});},
     {threshold:0.25}).observe(p);}
  });
  document.querySelectorAll('.pfu-sidebar').forEach(function(sb){
   sb.removeAttribute('hidden');
   if(sb.style.display==='none')sb.style.removeProperty('display');});
 }
 function seekTo(p,range,clientX){var m=media(p);if(!m||!(m.duration>0))return;
  var r=range.getBoundingClientRect();if(r.width<=0)return;
  var ratio=Math.min(1,Math.max(0,(clientX-r.left)/r.width));
  m.currentTime=ratio*m.duration;range.value=Math.round(ratio*1000);sync(p);}
 window.addEventListener('pointerdown',function(e){
  var range=e.target.closest&&e.target.closest('.pf-ios-ov input[type="range"]');
  if(!range)return;var p=range.closest('.player,.pf-free-player');if(!p)return;
  e.preventDefault();e.stopPropagation();p.__pfCFDrag=1;p.__pfCEDrag=1;show(p);
  try{range.setPointerCapture(e.pointerId);}catch(err){}
  seekTo(p,range,e.clientX);
  var move=function(ev){if(p.__pfCFDrag&&(ev.buttons&1))seekTo(p,range,ev.clientX);};
  var up=function(){p.__pfCFDrag=0;p.__pfCEDrag=0;
   range.removeEventListener('pointermove',move);
   range.removeEventListener('pointerup',up);
   range.removeEventListener('pointercancel',up);show(p);sync(p);};
  range.addEventListener('pointermove',move);
  range.addEventListener('pointerup',up);
  range.addEventListener('pointercancel',up);
 },true);
 window.addEventListener('click',function(e){
  var t=e.target;
  var range=t.closest&&t.closest('.pf-ios-ov input[type="range"]');
  if(range){e.preventDefault();e.stopPropagation();return;}
  var mb=t.closest&&t.closest('.pfu-menu button');
  if(mb&&/^\s*course content\s*$/i.test(mb.textContent||'')){
   e.preventDefault();e.stopImmediatePropagation();
   document.querySelectorAll('.pfu-menu').forEach(function(x){x.classList.remove('pfu-open');});
   var layout=document.querySelector('.pfu-layout');
   if(layout){layout.classList.remove('pfu-sidebar-closed');
    var sb=layout.querySelector('.pfu-sidebar');
    if(sb){sb.removeAttribute('hidden');sb.style.removeProperty('display');
     sb.style.removeProperty('transform');sb.style.removeProperty('visibility');}}
   return;}
  var sc=t.closest&&t.closest('.pfu-side-close');
  if(sc){e.preventDefault();e.stopImmediatePropagation();
   var l=sc.closest('.pfu-layout');if(l)l.classList.add('pfu-sidebar-closed');return;}
  var b=t.closest&&t.closest('.pf-ios-ov [data-a]');
  if(!b)return;var p=b.closest('.player,.pf-free-player');if(!p)return;
  var a=b.dataset.a,m=media(p);
  if(a==='close'){e.preventDefault();e.stopImmediatePropagation();
   if(isFs(p))exit(p);else show(p);return;}
  if(a==='full'||a==='cf-full'){e.preventDefault();e.stopImmediatePropagation();
   if(isFs(p))exit(p);else enter(p);return;}
  if(a==='back'||a==='fwd'){e.preventDefault();e.stopImmediatePropagation();
   if(m){var d=a==='back'?-10:10;
    m.currentTime=Math.min(m.duration||1e9,Math.max(0,(m.currentTime||0)+d));sync(p);}
   show(p);return;}
  if(a==='play'){e.preventDefault();e.stopImmediatePropagation();
   if(m){if(m.paused){var r=m.play();if(r&&r.catch)r.catch(function(){});}else m.pause();}
   setTimeout(function(){sync(p);},30);show(p);return;}
  if(a==='vol'){e.preventDefault();e.stopImmediatePropagation();
   if(m)m.muted=!m.muted;show(p);return;}
  if(a==='speed'){e.preventDefault();e.stopImmediatePropagation();
   if(m){var rates=[0.75,1,1.25,1.5,2];
    var i=rates.indexOf(m.playbackRate||1);
    m.playbackRate=rates[(i+1)%rates.length];sync(p);}
   show(p);return;}
 },true);
 window.addEventListener('keydown',function(e){
  if(e.key==='Escape')document.querySelectorAll('.player,.pf-free-player').forEach(function(p){
   if(isFs(p))exit(p);});},true);
 document.addEventListener('fullscreenchange',function(){
  document.querySelectorAll('.player,.pf-free-player').forEach(function(p){
   if(document.fullscreenElement===p){p.classList.add('pf-pseudo-fullscreen');
    document.body.classList.add('pf-fs-open');show(p);fit(p);}
   else if(!p.classList.contains('pf-pseudo-fullscreen')){
    document.body.classList.remove('pf-fs-open');document.body.style.overflow='';}
   sync(p);});});
 window.addEventListener('resize',function(){
  document.querySelectorAll('.player,.pf-free-player').forEach(function(p){fit(p);});});
 if(window.MutationObserver){var busy=false;
  new MutationObserver(function(){if(busy)return;busy=true;
   try{
    var need=false;
    document.querySelectorAll('.pfu-menu button').forEach(function(b){
     if(!/^(course content|playback speed|fullscreen)$/i.test((b.textContent||'').trim()))need=true;});
    document.querySelectorAll('.player,.pf-free-player').forEach(function(p){
     if(!p.querySelector('.pf-ios-bottom [data-a="back"]')||
        !p.querySelector('.pf-ios-centre [data-a="fwd"]')||
        !p.querySelector('.pf-ios-ov [data-a="close"]'))need=true;
     if(isFs(p)){var v=p.querySelector('.studio-scene-vis');
      if(v&&p.__pfCFTr&&v.style.transform!==p.__pfCFTr)fit(p);}});
    if(need)clean();
   }finally{busy=false;}
  }).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style']});}
 clean();[400,1200,3000].forEach(function(x){setTimeout(clean,x);});
})();

/* FINAL20261217CG centre-middle inline-10s seek-drag bubbles freefs-confined */
(function(){if(window.__pfCG)return;window.__pfCG=1;
 var framed=false;try{framed=window.self!==window.top;}catch(e){framed=true;}
 window.__pfCGFramed=framed;
 if(framed&&window.Element&&Element.prototype.requestFullscreen){
  Element.prototype.requestFullscreen=function(){return Promise.resolve();};
  if(Element.prototype.webkitRequestFullscreen)
   Element.prototype.webkitRequestFullscreen=function(){};}
 function media(p){return p&&(p.querySelector('video,audio')||document.querySelector('audio[id^="studio-audio"],audio'));}
 function isFs(p){return p&&(p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p);}
 function show(p){if(window.__pfCEShow)window.__pfCEShow(p);
  else if(p){p.classList.add('pf-ce-show');var o=p.querySelector('.pf-ios-ov');if(o)o.classList.add('on');}}
 function enter(p){if(!p)return;
  p.classList.remove('pf-fs-land');p.classList.add('pf-pseudo-fullscreen','pf-fs-centre');
  document.body.classList.add('pf-fs-open');document.body.style.overflow='hidden';show(p);
  if(window.__pfCFEnter&&!framed){/* CF adds native on top-level only via its own path below */}
  if(!framed){try{var req=p.requestFullscreen;
   if(req&&document.fullscreenElement!==p){var r=req.call(p);
    if(r&&r.then)r.then(function(){
     try{if(screen.orientation&&screen.orientation.lock)screen.orientation.lock('landscape').catch(function(){});}catch(e){}
    }).catch(function(){});}}catch(e){}}
  [60,250,600].forEach(function(x){setTimeout(function(){if(isFs(p))show(p);},x);});}
 function exit(p){if(window.__pfCFExit){window.__pfCFExit(p);return;}
  if(!p)return;p.classList.remove('pf-pseudo-fullscreen','pf-fs-land','pf-fs-centre');
  document.body.classList.remove('pf-fs-open');document.body.style.overflow='';show(p);}
 window.__pfCGEnter=enter;window.__pfCGExit=exit;
 var BACK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V1L7 6l5 5V7a5 5 0 1 1-5 5H5a7 7 0 1 0 7-7z"/><text x="12" y="16" text-anchor="middle" font-size="6" fill="currentColor">10</text></svg>';
 var FWD='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5V1l5 5-5 5V7a5 5 0 1 0 5 5h2a7 7 0 1 1-7-7z"/><text x="12" y="16" text-anchor="middle" font-size="6" fill="currentColor">10</text></svg>';
 var PLAY='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
 function btn(a,label,html){var b=document.createElement('button');b.type='button';
  b.dataset.a=a;b.className='pf-cf-btn';b.setAttribute('aria-label',label);b.title=label;
  b.innerHTML=html;return b;}
 var visible=new Set();
 function clean(){
  document.querySelectorAll('.player,.pf-free-player').forEach(function(p){
   var bottom=p.querySelector('.pf-ios-bottom');
   if(bottom){
    var range=bottom.querySelector('input[type="range"]');
    if(!bottom.querySelector('[data-a="back"]'))
     bottom.insertBefore(btn('back','Back 10 seconds',BACK),bottom.firstChild);
    if(!bottom.querySelector('[data-a="play"]')){
     var bb=bottom.querySelector('[data-a="back"]');
     bottom.insertBefore(btn('play','Play',PLAY),bb?bb.nextSibling:null);}
    if(!bottom.querySelector('[data-a="fwd"]')){
     var pb=bottom.querySelector('[data-a="play"]');
     bottom.insertBefore(btn('fwd','Forward 10 seconds',FWD),pb?pb.nextSibling:null);}
    /* order back,play,fwd first so inline paid pill always shows them */
    ['fwd','play','back'].forEach(function(a){
     var b=bottom.querySelector('[data-a="'+a+'"]');
     if(b)bottom.insertBefore(b,bottom.firstChild);});
    bottom.querySelectorAll('[data-a="back"],[data-a="play"],[data-a="fwd"]').forEach(function(b){
     b.style.removeProperty('display');b.style.removeProperty('opacity');
     b.style.removeProperty('visibility');});
   }
   if(window.IntersectionObserver&&!p.__pfCGObs){p.__pfCGObs=1;
    new IntersectionObserver(function(es){es.forEach(function(e){
     if(e.isIntersecting)visible.add(p);else visible.delete(p);
     document.body.classList.toggle('pf-cg-player-visible',visible.size>0);});},
     {threshold:0.2}).observe(p);}
  });
 }
 var lastMove=0;
 window.addEventListener('pointermove',function(e){
  var p=e.target.closest&&e.target.closest('.player,.pf-free-player');if(!p)return;
  var now=Date.now();if(now-lastMove<350)return;lastMove=now;show(p);},true);
 window.addEventListener('pointerdown',function(e){
  var range=e.target.closest&&e.target.closest('.pf-ios-ov input[type="range"]');
  if(range){var p=range.closest('.player,.pf-free-player');
   if(p){p.classList.add('pf-cg-dragging');show(p);}}},true);
 ['pointerup','pointercancel'].forEach(function(ev){
  window.addEventListener(ev,function(){
   document.querySelectorAll('.pf-cg-dragging').forEach(function(p){
    p.classList.remove('pf-cg-dragging');show(p);});},true);});
 window.addEventListener('click',function(e){
  var t=e.target;
  var full=t.closest&&t.closest('.pf-ios-ov [data-a="full"],.pf-ios-ov [data-a="cf-full"],[data-action="fullscreen"],.ctrl-fullscreen');
  var menuFull=null;
  if(!full){var mb=t.closest&&t.closest('.pfu-menu button');
   if(mb&&/^\s*fullscreen\s*$/i.test(mb.textContent||''))menuFull=mb;}
  if(full||menuFull){
   var p=(full&&full.closest('.player,.pf-free-player'))||document.querySelector('.player,.pf-free-player');
   if(p){e.preventDefault();e.stopImmediatePropagation();
    document.querySelectorAll('.pfu-menu').forEach(function(m){m.classList.remove('pfu-open');});
    if(isFs(p))exit(p);else enter(p);}}
 },true);
 clean();setInterval(clean,700);
})();

/* FINAL20261217CH fs-middle-same-limits seek-end trio bubbles */
(function(){if(window.__pfCH)return;window.__pfCH=1;
 function media(p){return p&&(p.querySelector('audio,video')||document.querySelector('audio[id^="studio-audio"]'));}
 function isFs(p){return p&&(p.classList.contains('pf-pseudo-fullscreen')||document.fullscreenElement===p||document.webkitFullscreenElement===p);}
 function show(p){if(window.__pfCEShow)window.__pfCEShow(p);
  else if(p){p.classList.add('pf-ce-show');var o=p.querySelector('.pf-ios-ov');if(o)o.classList.add('on');}}
 function fmt(t){if(!isFinite(t)||t<0)t=0;var m=Math.floor(t/60),s=Math.floor(t%60);
  return m+':'+(s<10?'0':'')+s;}
 /* sole scene-fit owner: fullscreen box = normal box, always middle */
 function fit(p){
  if(!p||p.classList.contains('pf-free-player'))return;
  var canvas=p.querySelector('.studio-canvas');if(!canvas)return;
  var vw=window.innerWidth,vh=window.innerHeight,fs=isFs(p),s,tr,h;
  if(!fs){var w=Math.min(p.getBoundingClientRect().width||vw,vw);
   if(w>50)p.__pfCHNormalW=w;
   s=w/980;h=w*506/980;tr='translate(0px, 0px) scale('+s.toFixed(5)+')';
  }else{
   var nw=p.__pfCHNormalW||Math.min(vw,980);
   s=Math.min(vw/980,vh/506,nw/980);h=vh;
   tr='translate('+Math.round((vw-980*s)/2)+'px, '+Math.round((vh-506*s)/2)+'px) scale('+s.toFixed(5)+')';
  }
  if(canvas.style.getPropertyValue('height')!==h+'px')
   canvas.style.setProperty('height',h+'px','important');
  if(canvas.style.getPropertyValue('width')!=='100%')
   canvas.style.setProperty('width','100%','important');
  if(canvas.style.getPropertyValue('overflow')!=='hidden')
   canvas.style.setProperty('overflow','hidden','important');
  canvas.querySelectorAll('.studio-scene-vis').forEach(function(v){
   [['position','absolute'],['left','0px'],['top','0px'],['width','980px'],
    ['height','506px'],['max-width','none'],['transform-origin','0px 0px']].forEach(function(kv){
    if(v.style.getPropertyValue(kv[0])!==kv[1])v.style.setProperty(kv[0],kv[1],'important');});
   if(v.style.transform!==tr)v.style.setProperty('transform',tr,'important');
  });
  p.__pfBQTr=tr;p.__pfCFTr=tr;p.__pfCHTr=tr;
  if(!fs)p.querySelectorAll('button.pfu-side-arrow').forEach(function(a){
   a.style.setProperty('top',(h/2)+'px','important');});
 }
 window.__pfCHFit=fit;
 function sync(p){var m=media(p);if(!m)return;
  var dur=m.duration||0,ct=m.currentTime||0;
  var atEnd=dur>0&&(dur-ct)<=1.5;
  p.querySelectorAll('.pf-ios-ov input[type="range"]').forEach(function(r){
   if(!p.__pfCFDrag&&dur>0)r.value=atEnd?1000:Math.round(ct/dur*1000);});
  p.querySelectorAll('.pf-ios-bottom .pf-ios-time:not(.pf-ios-dur)').forEach(function(e){
   e.textContent=fmt(atEnd?dur:ct);});
  p.querySelectorAll('.pf-ios-dur').forEach(function(e){e.textContent=fmt(dur);});
 }
 window.__pfCHSync=sync;
 function play(m){if(!m)return;
  var dur=m.duration||0;
  if(dur>0&&(dur-(m.currentTime||0))<=1.5){try{m.currentTime=0;}catch(e){}}
  m.preload='auto';
  var go=function(){var r;try{r=m.play();}catch(e){}
   if(r&&r.catch)r.catch(function(){
    var retry=function(){m.removeEventListener('canplay',retry);
     var r2;try{r2=m.play();}catch(e){}if(r2&&r2.catch)r2.catch(function(){});};
    m.addEventListener('canplay',retry);
    try{m.load();}catch(e){}
    setTimeout(retry,1200);});};
  go();
 }
 /* trio/bottom act on pointerdown: preempts older click handlers that ate taps */
 window.addEventListener('pointerdown',function(e){
  var b=e.target.closest&&e.target.closest('.pf-ios-ov [data-a="back"],.pf-ios-ov [data-a="fwd"],.pf-ios-ov [data-a="play"]');
  if(!b)return;var p=b.closest('.player,.pf-free-player');if(!p)return;
  e.preventDefault();e.stopImmediatePropagation();
  p.__pfCHSuppress=Date.now()+800;
  var origA=b.dataset.a;b.dataset.a='ch-'+origA;
  setTimeout(function(){b.dataset.a=origA;},900);
  var m=media(p),a=origA;
  if(m){
   if(a==='play'){if(m.paused||m.ended)play(m);else m.pause();}
   else{var d=a==='back'?-10:10,dur=m.duration||0;
    var t=Math.max(0,(m.currentTime||0)+d);
    if(dur>0)t=Math.min(dur,t);
    try{m.currentTime=t;}catch(err){}
    if(m.paused&&a==='fwd'&&dur>0&&t>=dur-0.05){/* stay paused at end */}
   }
  }
  show(p);sync(p);fit(p);
  setTimeout(function(){sync(p);fit(p);},60);
 },true);
 window.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('.pf-ios-ov [data-a="back"],.pf-ios-ov [data-a="fwd"],.pf-ios-ov [data-a="play"]');
  if(!b)return;var p=b.closest('.player,.pf-free-player');
  if(p&&p.__pfCHSuppress&&Date.now()<p.__pfCHSuppress){
   e.preventDefault();e.stopImmediatePropagation();}
 },true);
 function bind(){
  document.querySelectorAll('.player,.pf-free-player').forEach(function(p){
   fit(p);sync(p);
   var m=media(p);
   if(m&&!m.__pfCHBind){m.__pfCHBind=1;m.preload='auto';
    ['timeupdate','seeked','ended','loadedmetadata','durationchange','play','pause'].forEach(function(ev){
     m.addEventListener(ev,function(){sync(p);fit(p);});});}
  });
 }
 bind();[400,1200,3000].forEach(function(x){setTimeout(bind,x);});
 setInterval(function(){
  document.querySelectorAll('.player').forEach(function(p){
   var v=p.querySelector('.studio-scene-vis');
   if(v&&p.__pfCHTr&&v.style.transform!==p.__pfCHTr)fit(p);
   else if(isFs(p))fit(p);
  });
 },100);
 window.addEventListener('resize',bind);
 window.addEventListener('orientationchange',function(){setTimeout(bind,150);});
 document.addEventListener('fullscreenchange',function(){
  [60,350,800].forEach(function(x){setTimeout(bind,x);});});
 document.addEventListener('click',function(){setTimeout(bind,90);setTimeout(bind,450);},true);
})();

/* FINAL20261217CI dedupe icons fullscreen durations no-flash */
(function(){if(window.__pfCI)return;window.__pfCI=1;
 var I={
 back:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 5.2A7 7 0 1 1 5 12"/><path d="M5 4.8v4h4"/><text x="12.4" y="15.4" text-anchor="middle">10</text></svg>',
 fwd:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 5.2A7 7 0 1 0 19 12"/><path d="M19 4.8v4h-4"/><text x="11.6" y="15.4" text-anchor="middle">10</text></svg>',
 play:'<svg viewBox="0 0 24 24" aria-hidden="true"><path class="pf-ci-fill" d="M8.5 5.5v13l10-6.5z"/></svg>',
 pause:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13M16 5.5v13"/></svg>',
 vol:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z"/><path d="M15 9.5a3.6 3.6 0 0 1 0 5M17.5 7a7 7 0 0 1 0 10"/></svg>',
 mute:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z"/><path d="m15.5 9.5 5 5m0-5-5 5"/></svg>',
 close:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>',
 full:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 4H4v4.5M15.5 4H20v4.5M8.5 20H4v-4.5M15.5 20H20v-4.5"/></svg>'};
 var FREE_DUR=['0:59','3:35','4:33','3:48','4:04','4:05','4:08','3:36','4:15'];
 function media(p){return p&&(p.querySelector('audio,video')||document.querySelector('audio[id^="studio-audio"]'));}
 function fmt(t){if(!isFinite(t)||t<0)return '';t=Math.round(t);
  return Math.floor(t/60)+':'+('0'+t%60).slice(-2);}
 function action(b){
  var a=b.dataset&&b.dataset.a;
  if(a==='back'||a==='fwd'||a==='play')return a;
  var l=((b.getAttribute('aria-label')||'')+' '+(b.title||'')).toLowerCase();
  if(/forward 10/.test(l))return 'fwd';
  if(/back 10|rewind 10/.test(l))return 'back';
  if(/^(play|pause)$/.test(l.trim()))return 'play';
  return '';}
 function dedupe(p){
  ['.pf-ios-centre','.pf-ios-bottom'].forEach(function(sel){
   var box=p.querySelector(sel);if(!box)return;
   ['back','play','fwd'].forEach(function(a){
    var keep=null;
    box.querySelectorAll('button').forEach(function(b){
     if(action(b)!==a)return;
     if(!keep){keep=b;b.dataset.a=a;}
     else b.remove();});});});
  /* legacy bars and stray bubbles: overlay centre+bottom are the only sets */
  p.querySelectorAll('button').forEach(function(b){
   var a=action(b);if(!a)return;
   if(b.closest('.pf-ios-centre,.pf-ios-bottom'))return;
   if(b.classList.contains('pfu-side-arrow'))return;
   b.remove();});
  p.querySelectorAll('.playerbar,.pf-free-bar').forEach(function(bar){
   bar.setAttribute('aria-hidden','true');});
 }
 function icons(p){
  var m=media(p);
  p.querySelectorAll('.pf-ios-ov button').forEach(function(b){
   var a=b.dataset&&b.dataset.a,name='';
   if(a==='back'||a==='fwd'||a==='close')name=a;
   else if(a==='play')name=(m&&!m.paused&&!m.ended)?'pause':'play';
   else if(a==='vol')name=(m&&m.muted)?'mute':'vol';
   else if(a==='cf-full'||a==='full'){name='full';
    b.dataset.a='cf-full';b.setAttribute('aria-label','Enter fullscreen');
    b.title='Enter fullscreen';}
   if(name&&b.__pfCIIcon!==name){b.__pfCIIcon=name;b.innerHTML=I[name];}
   if(a==='play')b.setAttribute('aria-label',name==='pause'?'Pause':'Play');
  });
 }
 function queueDuration(){
  var scripts=document.querySelectorAll('script:not([src])');
  for(var i=0;i<scripts.length;i++){
   var hit=(scripts[i].textContent||'').match(/"duration_sec"\s*:\s*([0-9.]+)/);
   if(hit)return parseFloat(hit[1]);}
  var m=document.querySelector('audio[id^="studio-audio"],.player audio,.player video');
  if(m&&isFinite(m.duration)&&m.duration>0)return m.duration;
  return 0;}
 function metadata(){
  var d=fmt(queueDuration());if(!d)return;
  document.querySelectorAll('p,span,li').forEach(function(el){
   if(el.closest('script,footer,.pf-footer,.pf-drawer,nav'))return;
   if(el.children.length>2)return;
   var t=el.textContent||'';
   if(!/(About|Narration|Listening length)\s*:?\s*\d+:\d{2}/.test(t))return;
   if(/Lesson\s+\d+\s+of\s+\d+,\s*Module/i.test(t))return; /* next-lesson line */
   if(/Reading time/i.test(t)&&!/About|Narration|Listening length/i.test(t))return;
   var walk=function(n){n.childNodes.forEach(function(c){
     if(c.nodeType===3)c.textContent=c.textContent.replace(/\d+:\d{2}/g,d);
     else if(c.nodeType===1&&!/^(B|STRONG)$/.test(c.tagName))walk(c);});};
   walk(el);
  });
  document.querySelectorAll('audio').forEach(function(a){
   var box=a.closest('p,div,section');if(!box)return;
   box.querySelectorAll('span').forEach(function(el){
    if(/^\s*0:00\s*\/\s*\d+:\d{2}\s*$/.test(el.textContent||''))
     el.textContent='0:00 / '+d;});});
 }
 function freeList(){
  var list=document.querySelector('.pf-bj-free-list');if(!list)return;
  var buttons=list.querySelectorAll('button');
  buttons.forEach(function(b,i){
   var d=b.querySelector('.d');
   if(d&&FREE_DUR[i]&&d.textContent!==FREE_DUR[i])d.textContent=FREE_DUR[i];});
  var on=list.querySelector('button.on')||buttons[0];
  var now=document.querySelector('.pf-bj-now');
  if(on&&now){
   var idx=[].indexOf.call(buttons,on);
   var title=(on.querySelector('.t')||{}).textContent||'';
   var want=(idx+1)+' of '+buttons.length+' · '+title;
   if(title&&now.textContent!==want)now.textContent=want;}
  document.querySelectorAll('h1,h2,h3,p,span').forEach(function(el){
   if(el.children.length)return;
   var t=el.textContent||'';
   if(/8 free lessons, about 31 minutes/i.test(t))
    el.textContent=t.replace(/8 free lessons, about 31 minutes/i,
     '8 free lessons, 32:04 in total');});
 }
 function clean(){
  document.querySelectorAll('.player,.pf-free-player').forEach(function(p){
   dedupe(p);icons(p);});
  metadata();freeList();
 }
 window.__pfCIClean=clean;
 clean();[250,800,1800,3500].forEach(function(x){setTimeout(clean,x);});
 setInterval(clean,600);
 document.addEventListener('click',function(){setTimeout(clean,80);setTimeout(clean,400);},true);
 document.addEventListener('loadedmetadata',function(){setTimeout(clean,30);},true);
 window.addEventListener('resize',clean);
})();

/* FINAL20261217CJ drawer full-height help chat-icon-only */
(function(){if(window.__pfCJ)return;window.__pfCJ=1;
 var CHAT='<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/><circle class="pf-cj-dot" cx="8.5" cy="11.5" r="1"/><circle class="pf-cj-dot" cx="12" cy="11.5" r="1"/><circle class="pf-cj-dot" cx="15.5" cy="11.5" r="1"/></svg>';
 function clean(){
  document.querySelectorAll('#pf-support-float,.pf-help-pill-z,.pf-clarity-need-help').forEach(function(el){
   if(el.closest&&el.closest('#pfDrawer'))return;
   el.classList.add('pf-cj-chat');
   el.setAttribute('aria-label','Need help? Open Help and Support');
   el.title='Need help';
   if(el.dataset.pfCj!=='1'||!el.querySelector('svg')||(el.textContent||'').trim()){
    el.dataset.pfCj='1';el.innerHTML=CHAT;}
  });
 }
 window.__pfCJClean=clean;
 clean();[250,800,1800,3500].forEach(function(x){setTimeout(clean,x);});
 setInterval(clean,600);
 document.addEventListener('click',function(){setTimeout(clean,80);},true);
})();

/* FINAL20261217CN udemy search tab inter white tabs purple contrast no-blink */
(function(){if(window.__pfCN)return;window.__pfCN=1;
 if(!document.querySelector('link[data-pf-inter]')){var l=document.createElement('link');l.rel='stylesheet';l.dataset.pfInter='1';
  l.href='https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap';document.head.appendChild(l);}
 var ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.8-4.8"/></svg>';
 function esc(s){return s.replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
 function hideOtherSearch(){
  document.querySelectorAll('.pf-tabbar [data-tab="search"],#pfDrawer [data-drawer="search"],.pf-header-search,header form[action*="search"],header a[href$="/search"],header a[href$="search"]').forEach(function(el){el.style.setProperty('display','none','important');});
 }
 function transcriptParas(){return Array.prototype.slice.call(document.querySelectorAll('.studio-transcript p,.transcript-card p,p.transcript'));}
 function doSearch(panel,q){
  var box=panel.querySelector('.pf-cn-results');box.innerHTML='';
  q=(q||'').trim();if(!q){panel.querySelector('h3').textContent='Start a new search';return;}
  var hits=[];
  transcriptParas().forEach(function(p){var t=(p.textContent||'').replace(/\s+/g,' ').trim();
   var i=t.toLowerCase().indexOf(q.toLowerCase());if(i>=0)hits.push({p:p,t:t,i:i});});
  document.querySelectorAll('.pfu-sidebar a,.pfu-sidebar li').forEach(function(a){var t=(a.textContent||'').replace(/\s+/g,' ').trim();
   if(t&&t.toLowerCase().indexOf(q.toLowerCase())>=0&&hits.length<30)hits.push({a:a,t:t,i:t.toLowerCase().indexOf(q.toLowerCase())});});
  panel.querySelector('h3').textContent=hits.length?('Results for "'+q+'" ('+hits.length+')'):'No results for "'+q+'"';
  panel.querySelector('p').textContent=hits.length?'':'Try another word from the lesson.';
  hits.slice(0,20).forEach(function(h){
   var b=document.createElement('button');b.type='button';b.className='pf-cn-result';
   var start=Math.max(0,h.i-70),snip=h.t.slice(start,h.i+q.length+110);
   b.innerHTML=esc(snip).replace(new RegExp('('+q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','ig'),'<mark>$1</mark>');
   b.onclick=function(){if(h.a){h.a.click();}else if(h.p){var d=h.p.closest('details');if(d)d.open=true;
     h.p.scrollIntoView({behavior:'smooth',block:'center'});h.p.style.background='#fff3cd';h.p.style.color='#1c1d1f';
     setTimeout(function(){h.p.style.background='';},2500);}};
   box.appendChild(b);});
 }
 function buildSearch(tabs){
  if(tabs.dataset.pfCn)return;tabs.dataset.pfCn='1';
  var panel=document.createElement('div');panel.className='pf-cn-search';panel.style.display='none';
  panel.innerHTML='<div class="pf-cn-search-row"><input type="search" placeholder="Search course content" aria-label="Search course content"><button type="button" class="pf-cn-search-go" aria-label="Search">'+ICON+'</button></div><h3>Start a new search</h3><p>To find captions, lectures or resources</p><div class="pf-cn-results"></div>';
  tabs.parentNode.insertBefore(panel,tabs.nextSibling);
  var input=panel.querySelector('input');
  function run(){doSearch(panel,input.value);}
  panel.querySelector('.pf-cn-search-go').addEventListener('click',run);
  input.addEventListener('keydown',function(e){if(e.key==='Enter'){e.preventDefault();run();}});
  input.addEventListener('input',function(){clearTimeout(panel.__t);panel.__t=setTimeout(run,350);});
  var searchTab=document.createElement('button');searchTab.type='button';searchTab.className='pf-cn-search-tab';
  searchTab.setAttribute('aria-label','Search');searchTab.title='Search';searchTab.innerHTML=ICON;
  var courseTab=document.createElement('button');courseTab.type='button';courseTab.textContent='Course content';
  courseTab.addEventListener('click',function(){panel.style.display='none';
   var layout=document.querySelector('.pfu-layout');if(layout)layout.classList.remove('pfu-sidebar-closed');
   var side=document.querySelector('.pfu-sidebar');if(side&&window.innerWidth<=900)side.scrollIntoView({behavior:'smooth',block:'start'});});
  searchTab.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
   var open=panel.dataset.open==='1';panel.dataset.open=open?'0':'1';panel.style.setProperty('display',open?'none':'block','important');
   tabs.querySelectorAll('button').forEach(function(b){b.classList.remove('pfu-tab-on');b.setAttribute('aria-selected','false');});
   if(!open){searchTab.classList.add('pfu-tab-on');searchTab.setAttribute('aria-selected','true');input.focus();}},true);
  tabs.insertBefore(courseTab,tabs.firstChild);tabs.insertBefore(searchTab,tabs.firstChild);
  tabs.querySelectorAll('button:not(.pf-cn-search-tab)').forEach(function(b){
   if(b!==courseTab)b.addEventListener('click',function(){panel.dataset.open='0';panel.style.setProperty('display','none','important');});});
 }
 /* contrast: dark on light or light on dark, everywhere outside player scene */
 function lum(c){var m=c.match(/[\d.]+/g);if(!m)return null;var r=+m[0]/255,g=+m[1]/255,b=+m[2]/255;
  function f(x){return x<=0.03928?x/12.92:Math.pow((x+0.055)/1.055,2.4);}
  return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b);}
 function bgOf(el){var n=el;while(n&&n!==document.body){var bg=getComputedStyle(n).backgroundColor;
   if(bg&&bg!=='transparent'&&!/rgba\([^)]*,\s*0\)/.test(bg))return bg;n=n.parentElement;}
  return getComputedStyle(document.body).backgroundColor;}
 function contrast(){
  document.querySelectorAll('main h1,main h2,main h3,main p,main li,main a,main span,main td,main th,.pf-card h1,.pf-card h2,.pf-card p').forEach(function(el){
   if(el.closest('.player,.pfu-bar,.pf-free-bar,svg,.pf-cn-search,.pfu-tabs,.pf-free-tabs'))return;
   if(!(el.textContent||'').trim())return;
   var cs=getComputedStyle(el),fg=lum(cs.color),bg=lum(bgOf(el));
   if(fg===null||bg===null)return;
   var ratio=(Math.max(fg,bg)+0.05)/(Math.min(fg,bg)+0.05);
   if(ratio<4.5)el.style.setProperty('color',bg<0.18?'#ffffff':'#1c1d1f','important');});
 }
 function tick(){hideOtherSearch();
  document.querySelectorAll('.pfu-tabs').forEach(buildSearch);contrast();}
 document.addEventListener('click',function(e){
  var st=e.target.closest&&e.target.closest('.pf-cn-search-tab');
  if(st){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
   var tabs=st.closest('.pfu-tabs'),panel=tabs&&tabs.parentNode.querySelector('.pf-cn-search');
   if(panel){var open=panel.dataset.open==='1';panel.dataset.open=open?'0':'1';
    panel.style.setProperty('display',open?'none':'block','important');
    if(!open){var inp=panel.querySelector('input');if(inp)inp.focus();}}return;}
  var ct=e.target.closest&&e.target.closest('.pfu-tabs button');
  if(ct&&ct.textContent.trim()==='Course content'){var lay=document.querySelector('.pfu-layout');
   if(lay)lay.classList.remove('pfu-sidebar-closed');}
 },true);
 tick();[300,900,2000,4000].forEach(function(x){setTimeout(tick,x);});
 document.addEventListener('click',function(){setTimeout(tick,120);},true);
})();

/* FINAL20261217CO lucide 22 stroke2 lesson player only inter typography lesson only */
(function(){if(window.__pfCO)return;window.__pfCO=1;
 if(document.querySelector('.pfu-layout,.pf-free-tabs')&&!document.querySelector('link[data-pf-inter]')){
  var l=document.createElement('link');l.rel='stylesheet';l.dataset.pfInter='1';
  l.href='https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap';document.head.appendChild(l);}
 function icons(){document.querySelectorAll('.player svg,.pfu-bar svg,.pf-free-bar svg,.pf-free-player svg').forEach(function(s){
  s.setAttribute('width','22');s.setAttribute('height','22');s.setAttribute('fill','none');
  s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','2');
  s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');});}
 icons();[300,900,2000].forEach(function(x){setTimeout(icons,x);});
 document.addEventListener('click',function(){setTimeout(icons,120);},true);
})();

/* FINAL20261217CQ udemy tabs seek single owner hide allinone contrast */
(function(){if(window.__pfCQ)return;window.__pfCQ=1;
 function $(s,r){return (r||document).querySelector(s);}
 function $$(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));}
 function storageText(){try{return (JSON.stringify(localStorage)+JSON.stringify(sessionStorage)).toLowerCase();}catch(e){return '';}}
 function signedIn(){var s=storageText();
  if(/auth-token|supabase\.auth|pa-auth|access_token/.test(s))return true;
  var so=$('#authSignOutBtn');if(so&&so.style.display!=='none'&&getComputedStyle(so).display!=='none')return true;
  return !!document.querySelector('.pa-premium-banner,[data-premium="true"]')||/premium member/.test(document.body.textContent.toLowerCase());}
 function paidAllInOne(){var s=storageText();
  return /all-in-one|allinone|premium|integrated|entitlement|purchased|subscription/.test(s)||
   !!document.querySelector('.pa-premium-banner,[data-premium="true"]')||/premium member/.test(document.body.textContent.toLowerCase());}
 /* tabs single row + arrows + course content same panel + no 3dot */
 function setupTabs(){
  $$('.pfu-dots,.pfu-menu').forEach(function(n){n.remove();});
  $$('.pfu-tabs').forEach(function(tabs){
   if(tabs.dataset.pfCq)return;tabs.dataset.pfCq='1';
   tabs.classList.add('pf-cq-tabs');
   var left=document.createElement('button');left.type='button';left.className='pf-cq-tab-arrow';left.style.left='0';
   left.setAttribute('aria-label','Scroll tabs left');left.textContent='\u2039';
   var right=document.createElement('button');right.type='button';right.className='pf-cq-tab-arrow';right.style.right='0';
   right.setAttribute('aria-label','Scroll tabs right');right.textContent='\u203a';
   tabs.insertBefore(left,tabs.firstChild);tabs.appendChild(right);
   left.addEventListener('click',function(e){e.stopPropagation();tabs.scrollBy({left:-220,behavior:'smooth'});});
   right.addEventListener('click',function(e){e.stopPropagation();tabs.scrollBy({left:220,behavior:'smooth'});});
   var panel=document.createElement('div');panel.className='pf-cq-course-panel';panel.style.display='none';
   var search=$('.pf-cn-search');
   if(search)search.insertAdjacentElement('afterend',panel);else tabs.insertAdjacentElement('afterend',panel);
   var side=$('.pfu-sidebar');
   if(side){var clone=side.cloneNode(true);clone.classList.remove('pfu-sidebar');clone.classList.add('pf-cq-course-clone');clone.removeAttribute('id');panel.appendChild(clone);}
   tabs.__pfCqPanel=panel;
  });
 }
 function showCourse(tabs){
  var panel=tabs.__pfCqPanel||$('.pf-cq-course-panel');if(!panel)return;
  if(!panel.querySelector('.pf-cq-course-clone')){var side=$('.pfu-sidebar');if(side){var clone=side.cloneNode(true);clone.classList.remove('pfu-sidebar');clone.classList.add('pf-cq-course-clone');panel.appendChild(clone);}}
  panel.style.setProperty('display','block','important');
  var ov=$('.pfu-overview');if(ov)ov.style.setProperty('display','none','important');
  var sp=$('.pf-cn-search');if(sp){sp.dataset.open='0';sp.style.setProperty('display','none','important');}
 }
 function hideCourse(){
  $$('.pf-cq-course-panel').forEach(function(p){p.style.setProperty('display','none','important');});
  var ov=$('.pfu-overview');if(ov)ov.style.removeProperty('display');
 }
 /* seek single owner: capture pointer, one seek, no double jump, playing preserved */
 function seekAudioFor(slider){
  var id=(slider.id||'').replace(/^studio-slider-/,'');
  if(id&&id!==slider.id){var a=document.getElementById('studio-audio-'+id);if(a)return a;}
  var host=slider.closest('.player,.pf-free-player,.studio,section,div');
  while(host){var au=host.querySelector&&host.querySelector('audio');if(au)return au;host=host.parentElement;}
  return document.querySelector('audio');
 }
 function isSeek(el){return el&&el.tagName==='INPUT'&&(el.type==='range')&&
  (/slider|seek/.test(el.id||'')||el.closest('.playerbar,.pfu-bar,.pf-free-bar,.player'));}
 var drag=null;
 document.addEventListener('pointerdown',function(e){
  if(!isSeek(e.target))return;
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  var slider=e.target,audio=seekAudioFor(slider);
  drag={slider:slider,audio:audio,wasPlaying:!!(audio&&!audio.paused),moved:false};
  try{slider.setPointerCapture(e.pointerId);}catch(err){}
  applySeek(e,true);
 },true);
 document.addEventListener('pointermove',function(e){
  if(!drag||!(e.buttons&1)||e.target!==drag.slider){if(!(e.buttons&1))drag=null;return;}
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();drag.moved=true;applySeek(e,true);
 },true);
 document.addEventListener('pointerup',function(e){
  if(!drag)return;
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  applySeek(e,false);
  var d=drag;drag=null;
  if(d.audio&&d.wasPlaying&&d.audio.paused){var p=d.audio.play();if(p&&p.catch)p.catch(function(){});}
  d.slider.dataset.pfCqSuppressClick=String(Date.now());
 },true);
 document.addEventListener('click',function(e){
  if(isSeek(e.target)){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();return;}
 },true);
 ['input','change'].forEach(function(type){
  document.addEventListener(type,function(e){
   if(isSeek(e.target)){e.stopPropagation();e.stopImmediatePropagation();}
  },true);
 });
 function applySeek(e,preview){
  if(!drag)return;
  var slider=drag.slider,rect=slider.getBoundingClientRect();
  if(!rect.width)return;
  var frac=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width));
  var max=parseFloat(slider.max)||1000;
  slider.value=Math.round(frac*max);
  slider.style.setProperty('--pfu-seek',(frac*100)+'%');
  var audio=drag.audio;
  if(audio&&isFinite(audio.duration)&&audio.duration>0){
   var t=frac*audio.duration;
   if(Math.abs(audio.currentTime-t)>0.05)audio.currentTime=t;
  }
  var player=slider.closest('.player');if(player)player.classList.remove('pfu-hide-controls','pf-az-hide');
 }
 /* Hide drawer + duplicate signout + signin consistency */
 function drawerFix(){
  var drawer=$('#pfDrawer');if(!drawer)return;
  var seen=false;
  $$('button,a',drawer).forEach(function(el){
   if(/^sign out$/i.test((el.textContent||'').trim())){
    if(seen)el.style.setProperty('display','none','important');else seen=true;
   }});
  if(signedIn()){
   var st=$('#authState');if(st&&/not signed in/i.test(st.textContent))st.textContent='Signed in';
   var si=$('#authSignInLink');if(si)si.style.setProperty('display','none','important');
   $$('a,button',drawer).forEach(function(el){
    if(/^sign in$/i.test((el.textContent||'').trim()))el.style.setProperty('display','none','important');});
  }else{
   $$('.pa-premium-banner').forEach(function(b){b.style.setProperty('display','none','important');});
  }
 }
 document.addEventListener('click',function(e){
  var hide=e.target.closest&&e.target.closest('.pa-ui-drawer-collapse,[aria-label="Hide the menu panel"]');
  if(hide){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
   document.body.classList.add('pa-ui-drawer-hidden','pf-cq-drawer-hidden');
   try{localStorage.setItem('pa-ui-drawer-hidden','1');}catch(err){}
   $$('[aria-label="Open menu"],[aria-label="Menu"],.pf-hamburger').forEach(function(b){b.setAttribute('aria-expanded','false');});
   return;}
  var show=e.target.closest&&e.target.closest('.pa-ui-drawer-restore,[aria-label="Show the menu panel"]');
  if(show){document.body.classList.remove('pf-cq-drawer-hidden');}
  var cloneBeat=e.target.closest&&e.target.closest('.pf-cq-course-clone .pfu-beat');
  if(cloneBeat){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
   var beats=$$('.pf-cq-course-clone .pfu-beat');var idx=beats.indexOf(cloneBeat);
   var orig=$$('.pfu-layout .pfu-sidebar .pfu-beat')[idx];if(orig)orig.click();return;}
  /* tabs */
  var tab=e.target.closest&&e.target.closest('.pfu-tabs button');
  if(tab){var label=(tab.textContent||'').trim()||tab.getAttribute('aria-label');
   var tabs=tab.closest('.pfu-tabs');
   if(label==='Course content'){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
    tabs.querySelectorAll('button').forEach(function(b){b.classList.remove('pfu-tab-on');b.setAttribute('aria-selected','false');});
    tab.classList.add('pfu-tab-on');tab.setAttribute('aria-selected','true');showCourse(tabs);return;}
   if(label!=='Search')hideCourse();
  }
  /* All-in-One opens both; paid redirects Integrated */
  var link=e.target.closest&&e.target.closest('a,button');
  if(link){var href=link.getAttribute&&link.getAttribute('href')||'';
   var text=(link.textContent||'').replace(/\s+/g,' ').trim();
   if(/bundle=all-in-one/.test(href)||(/^all-in-one$/i.test(text)&&href.indexOf('#')===0)||/buy all-in-one/i.test(text)){
    if(paidAllInOne()){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
     document.body.classList.add('pf-cq-allinone-open');
     window.location.href='/courses#integrated';return;}
   }
   if(paidAllInOne()&&/career vault/i.test(text)&&/buy/i.test(text)){
    e.preventDefault();window.location.href='/career-vault';return;}
  }
 },true);
 function allInOneOpen(){
  if(!paidAllInOne())return;
  document.body.classList.add('pf-cq-allinone-open');
  $$('a,button').forEach(function(el){
   var t=(el.textContent||'').replace(/\s+/g,' ').trim();
   if(/buy all-in-one/i.test(t)){el.textContent='Open Integrated';if(el.tagName==='A')el.setAttribute('href','/courses#integrated');}
   if(/buy career vault/i.test(t)){el.textContent='Open Career Vault';if(el.tagName==='A')el.setAttribute('href','/career-vault');}
  });
 }
 /* price contrast on dark */
 function lum(c){var m=c.match(/[\d.]+/g);if(!m)return null;
  function f(x){x=+x/255;return x<=0.03928?x/12.92:Math.pow((x+0.055)/1.055,2.4);}
  return .2126*f(m[0])+.7152*f(m[1])+.0722*f(m[2]);}
 function priceContrast(){
  $$('main *,section *').forEach(function(el){
   if(el.children.length||!/[₹$]/.test(el.textContent||''))return;
   var n=el,bg=null;
   while(n&&n!==document.body){var b=getComputedStyle(n).backgroundColor;
    if(b&&b!=='transparent'&&!/rgba\([^)]*,\s*0\)/.test(b)){bg=b;break;}n=n.parentElement;}
   if(!bg)return;var bl=lum(bg),fl=lum(getComputedStyle(el).color);
   if(bl===null||fl===null)return;
   var ratio=(Math.max(bl,fl)+.05)/(Math.min(bl,fl)+.05);
   if(ratio<4.5)el.style.setProperty('color',bl<0.18?'#ffffff':'#1c1d1f','important');
  });
 }
 function tick(){setupTabs();drawerFix();allInOneOpen();priceContrast();}
 tick();[300,900,2000,4000].forEach(function(x){setTimeout(tick,x);});
 document.addEventListener('click',function(){setTimeout(tick,150);},true);
})();

/* FINAL20261217CR lucide search slide tabs single panel */
(function(){if(window.__pfCR)return;window.__pfCR=1;
 var SEARCH='<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';
 var LEFT='<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>';
 var RIGHT='<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
 var ORDER=['Overview','Course content','Transcript','Notes','Resources'];
 var active='Overview';
 function label(b){return (b.textContent||'').replace(/\s+/g,' ').trim()||b.getAttribute('aria-label')||'';}
 function arrows(tabs){
  var a=tabs.querySelectorAll('.pf-cq-tab-arrow');
  a.forEach(function(x,i){var want=i===0?LEFT:RIGHT;if(x.innerHTML!==want)x.innerHTML=want;});
  if(a[0])a[0].classList.toggle('pf-cr-arrow-off',tabs.scrollLeft<=2);
  if(a[1])a[1].classList.toggle('pf-cr-arrow-off',tabs.scrollLeft+tabs.clientWidth>=tabs.scrollWidth-2);
 }
 function order(tabs){
  var search=tabs.querySelector('.pf-cn-search-tab');if(!search)return;
  if(search.innerHTML!==SEARCH)search.innerHTML=SEARCH;
  search.setAttribute('aria-label','Search');search.title='Search';
  var left=tabs.querySelector('.pf-cq-tab-arrow[aria-label="Scroll tabs left"]');
  var right=tabs.querySelector('.pf-cq-tab-arrow[aria-label="Scroll tabs right"]');
  var btns={};tabs.querySelectorAll('button').forEach(function(b){btns[label(b)]=b;});
  var want=[left,search].concat(ORDER.map(function(n){return btns[n];})).concat([right]).filter(Boolean);
  var now=Array.prototype.slice.call(tabs.children);
  if(want.length!==now.length||want.some(function(n,i){return now[i]!==n;}))
   want.forEach(function(n){tabs.appendChild(n);});
  if(!tabs.dataset.pfCrScroll){tabs.dataset.pfCrScroll='1';
   tabs.addEventListener('scroll',function(){arrows(tabs);},{passive:true});}
  arrows(tabs);
 }
 function setPanel(el,on){
  if(!el)return;
  el.classList.toggle('pf-cr-panel-off',!on);
  el.style.setProperty('display',on?'block':'none','important');
 }
 function enforce(){
  document.querySelectorAll('.pfu-tabs').forEach(function(tabs){
   order(tabs);
   var root=tabs.parentNode||document;
   var search=root.querySelector('.pf-cn-search');
   var course=root.querySelector('.pf-cq-course-panel');
   var panel=root.querySelector('.pfu-tabpanel');
   setPanel(search,active==='Search');
   if(search)search.dataset.open=active==='Search'?'1':'0';
   setPanel(course,active==='Course content');
   setPanel(panel,active!=='Search'&&active!=='Course content');
   if(panel&&active!=='Search'&&active!=='Course content'){
    var keep=null;
    if(active==='Overview')keep=panel.querySelector('.pfu-overview');
    else if(active==='Transcript')keep=panel.querySelector('[id^="studio-transcript-details-"]');
    else if(active==='Notes')keep=panel.querySelector('[id^="studio-note-editor-"]');
    else if(active==='Resources')keep=panel.querySelector('[id^="pf-sources-"]');
    Array.prototype.slice.call(panel.children).forEach(function(n){
     var on=!keep||n===keep||n.classList.contains('pfu-panel-close');
     n.classList.toggle('pf-cr-panel-off',!on);
     if(!on)n.style.setProperty('display','none','important');
     else if(n!==keep)n.style.removeProperty('display');
     else n.style.setProperty('display','block','important');
    });
   }
   tabs.querySelectorAll('button').forEach(function(b){
    var on=label(b)===active;
    b.classList.toggle('pfu-tab-on',on);b.setAttribute('aria-selected',on?'true':'false');
   });
  });
 }
 window.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('.pfu-tabs button');if(!b)return;
  var l=label(b);if(l==='Search'||ORDER.indexOf(l)>=0){active=l;
   [0,60,180].forEach(function(x){setTimeout(enforce,x);});}
 },true);
 function tick(){enforce();}
 tick();[300,900,2000,4000].forEach(function(x){setTimeout(tick,x);});
 window.addEventListener('resize',function(){setTimeout(enforce,60);});
})();

/* FINAL20261218CS compact tabs panels transcript */
(function(){if(window.__pfCS)return;window.__pfCS=1;
 var today='18 December 2026';
 function fix(){document.querySelectorAll('.pfu-tabs').forEach(function(t){t.style.setProperty('gap','0','important');t.querySelectorAll('button').forEach(function(b){b.style.setProperty('margin','0','important');});});
  document.querySelectorAll('.lesson-byline').forEach(function(e){
   e.textContent=e.textContent.replace(/Last reviewed [^.]+/,'Last reviewed '+today);});
  var ov=document.querySelector('.pfu-overview');
  var learn=document.querySelector('.learn-card');
  if(ov&&learn&&!ov.contains(learn)){
   var clone=learn.cloneNode(true);clone.classList.add('pf-cs-learn');
   var by=ov.querySelector('.lesson-byline');
   if(by&&by.nextSibling)ov.insertBefore(clone,by.nextSibling);else ov.appendChild(clone);
   learn.style.setProperty('display','none','important');
  }
  document.querySelectorAll('.pfu-sidebar').forEach(function(e){
   e.style.setProperty('display','none','important');});
  /* notes Cancel returns to overview panel state via existing toggle; ensure visible */
  document.querySelectorAll('[id^="studio-note-editor-"] button').forEach(function(b){
   if(b.textContent.trim()==='Cancel')b.classList.add('pf-cs-cancel');});
 }
 var lastScroll=0;
 function scrollTranscript(){
  var det=document.querySelector('[id^="studio-transcript-details-"]');
  if(!det||getComputedStyle(det).display==='none')return;
  var now=det.querySelector('.pf-sent-now,.transcript-current,.pf-line-now');
  if(!now)return;
  var r=now.getBoundingClientRect(),d=det.getBoundingClientRect();
  if(r.top<d.top+40||r.bottom>d.bottom-40){
   det.scrollTop+=r.top-d.top-(d.height/2)+(r.height/2);
  }
 }
 fix();[300,900,2000,4000].forEach(function(x){setTimeout(fix,x);});
 setInterval(scrollTranscript,700);
 document.addEventListener('click',function(){setTimeout(fix,80);setTimeout(scrollTranscript,250);},true);
})();

/* FINAL20261218CT lucide icons */
(function(){if(window.__pfCT)return;window.__pfCT=1;
 function svg(p){return '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>';}
 var MSG=svg('<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>');
 var SHARE=svg('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.59 13.51 6.83 3.98"/><path d="m15.41 6.51-6.82 3.98"/>');
 var SKIPB=svg('<path d="M19 20 9 12l10-8v16Z"/><path d="M5 19V5"/>');
 var SKIPF=svg('<path d="m5 4 10 8-10 8V4Z"/><path d="M19 5v14"/>');
 var CCL=svg('<circle cx="12" cy="12" r="10"/><path d="m14 16-4-4 4-4"/>');
 var CCR=svg('<circle cx="12" cy="12" r="10"/><path d="m10 8 4 4-4 4"/>');
 function fix(){
  document.querySelectorAll('.pf-help-pill-z,a[href="/support"],a[href$="/support"]').forEach(function(e){
   if(e.querySelector('svg')&&e.innerHTML!==MSG)e.innerHTML=MSG;});
  document.querySelectorAll('.pfu-prev').forEach(function(e){if(e.innerHTML!==SKIPB)e.innerHTML=SKIPB;});
  document.querySelectorAll('.pfu-next').forEach(function(e){if(e.innerHTML!==SKIPF)e.innerHTML=SKIPF;});
  document.querySelectorAll('[aria-label="Back 10 seconds"]').forEach(function(e){if(e.innerHTML!==CCL)e.innerHTML=CCL;});
  document.querySelectorAll('[aria-label="Forward 10 seconds"]').forEach(function(e){if(e.innerHTML!==CCR)e.innerHTML=CCR;});
  document.querySelectorAll('a,button').forEach(function(e){
   var t=(e.textContent||'').trim();
   if(/^(Share|Buy|Buy now|Purchase|Open Integrated|Open Career Vault)/i.test(t)&&!e.querySelector('.pf-ct-share-icon')){
    e.classList.add('pf-ct-share');
    e.insertAdjacentHTML('afterbegin','<span class="pf-ct-share-icon">'+SHARE+'</span>');
   }});
 }
 fix();[300,900,2000,4000].forEach(function(x){setTimeout(fix,x);});
 document.addEventListener('click',function(){setTimeout(fix,120);},true);
})();

/* FINAL20261218CU readability blank duplicate continuation */
(function(){if(window.__pfCU)return;window.__pfCU=1;
 function lum(c){var m=c.match(/\d+/g);if(!m)return 1;var v=m.slice(0,3).map(function(x){x=+x/255;return x<=.03928?x/12.92:Math.pow((x+.055)/1.055,2.4);});return .2126*v[0]+.7152*v[1]+.0722*v[2];}
 function fix(){
  document.querySelectorAll('main p,main li,main h1,main h2,main h3,.pfu-tabpanel p,.pfu-tabpanel li').forEach(function(e){
   if(e.closest('.player'))return;
   var bg=getComputedStyle(e).backgroundColor;
   var p=e.parentElement;while(p&&(!bg||bg==='rgba(0, 0, 0, 0)'||bg==='transparent')){bg=getComputedStyle(p).backgroundColor;p=p.parentElement;}
   if(bg&&lum(bg)<.25)e.style.setProperty('color','#ffffff','important');
   else if(bg)e.style.setProperty('color','#111827','important');
  });
  document.querySelectorAll('.pf-card,.card').forEach(function(e){
   if(!e.textContent.trim())e.style.setProperty('display','none','important');});
  var heads=[...document.querySelectorAll('h1,h2,h3,b')].filter(function(e){return e.textContent.trim()==='Course content';});
  heads.slice(1).forEach(function(e){var p=e.closest('.pfu-sidebar,aside,section,div');if(p&&!p.classList.contains('pf-cq-course-panel'))p.style.setProperty('display','none','important');});
 }
 fix();[400,1200,3000].forEach(function(x){setTimeout(fix,x);});
 document.addEventListener('click',function(){setTimeout(fix,150);},true);
})();

/* FINAL20261218CV final build */
(function(){if(window.__pfCV)return;window.__pfCV=1;
 function svg(p,s){return '<svg xmlns="http://www.w3.org/2000/svg" width="'+(s||22)+'" height="'+(s||22)+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>';}
 var MSG=svg('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M13 8H7"/><path d="M17 12H7"/>',24);
 var SHARE=svg('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.59 13.51 6.83 3.98"/><path d="m15.41 6.51-6.82 3.98"/>',18);
 var SKIPB=svg('<path d="M19 20 9 12l10-8v16Z"/><path d="M5 19V5"/>');
 var SKIPF=svg('<path d="m5 4 10 8-10 8V4Z"/><path d="M19 5v14"/>');
 var CCL=svg('<circle cx="12" cy="12" r="10"/><path d="m14 16-4-4 4-4"/>');
 var CCR=svg('<circle cx="12" cy="12" r="10"/><path d="m10 8 4 4-4 4"/>');
 /* single-owner play toggle: duplicate handlers caused blink twice + start */
 if(typeof window.studioTogglePlay==='function'&&!window.studioTogglePlay.__pfCV){
  var orig=window.studioTogglePlay,last=0;
  var wrapped=function(id){var n=Date.now();if(n-last<450)return;last=n;return orig(id);};
  wrapped.__pfCV=1;window.studioTogglePlay=wrapped;
 }
 var PRICES={'Integrated':'\u20B92,999','Career Vault':'\u20B91,299','All-in-One':'\u20B93,799'};
 function fix(){
  /* remove Notes / Resources sections and tabs */
  document.querySelectorAll('.pfu-tabs button').forEach(function(b){
   var t=b.textContent.trim();if(t==='Notes')b.remove();});
  document.querySelectorAll('[id^="studio-note-editor-"],.pf-tab-card').forEach(function(e){e.remove();});
  document.querySelectorAll('.pf-topbar-card button').forEach(function(b){
   if(b.textContent.trim()==='Notes')b.remove();});
  /* About / Narration / Reading time out, Status kept */
  document.querySelectorAll('.pfu-overview span,.lesson-main span,main p span').forEach(function(e){
   var t=e.textContent.trim();
   if(/^(About\s+\d|Narration:|Reading time:)/.test(t))e.style.setProperty('display','none','important');});
  /* clear back button */
  var top=document.querySelector('.pf-topbar-card');
  if(top&&!top.querySelector('.pf-cv-back')){
   var old=top.querySelector('.pf-topbar-btn');
   var href=old?old.getAttribute('href'):'../courses';
   var back=document.createElement('a');back.className='pf-cv-back';back.href=href||'../courses';
   back.setAttribute('aria-label','Back to module');back.textContent='\u2190 Back';
   top.insertBefore(back,top.firstChild);if(old)old.remove();
  }
  /* share button */
  if(top&&!top.querySelector('.pf-cv-share')){
   var sh=document.createElement('button');sh.type='button';sh.className='pf-cv-share';
   sh.innerHTML=SHARE+'<span>Share</span>';sh.setAttribute('aria-label','Share this lesson');
   sh.addEventListener('click',function(){
    var data={title:document.title,text:'Learn this payments lesson on Payments Training Hub',url:location.href};
    if(navigator.share)navigator.share(data).catch(function(){});
    else if(navigator.clipboard)navigator.clipboard.writeText(location.href).then(function(){sh.querySelector('span').textContent='Link copied';});
   });
   top.appendChild(sh);
  }
  /* messages-square help */
  var help=document.querySelector('.pf-help-pill-z,.pf-cv-help');
  if(help){if(help.innerHTML!==MSG)help.innerHTML=MSG;help.setAttribute('aria-label','Contact us');}
  else if(!document.querySelector('.pf-cv-help')){
   var h=document.createElement('a');h.className='pf-cv-help';h.href='/support';
   h.setAttribute('aria-label','Contact us');h.title='Contact us';h.innerHTML=MSG;
   document.body.appendChild(h);
  }
  /* skip + circle chevrons */
  document.querySelectorAll('.pfu-prev').forEach(function(e){if(e.innerHTML!==SKIPB)e.innerHTML=SKIPB;});
  document.querySelectorAll('.pfu-next').forEach(function(e){if(e.innerHTML!==SKIPF)e.innerHTML=SKIPF;});
  document.querySelectorAll('[aria-label="Back 10 seconds"]').forEach(function(e){if(e.innerHTML!==CCL)e.innerHTML=CCL;});
  document.querySelectorAll('[aria-label="Forward 10 seconds"]').forEach(function(e){if(e.innerHTML!==CCR)e.innerHTML=CCR;});
  /* contents page-not-found links -> courses */
  document.querySelectorAll('a[href$="/contents"],a[href="../contents"],a[href="/contents"],a[href$="/learn"]').forEach(function(a){
   a.setAttribute('href','/courses');});
  /* course content actual full titles */
  var beats=[].slice.call(document.querySelectorAll('.pf-beats .pf-beat-title'));
  if(beats.length)document.querySelectorAll('.pf-cq-course-panel button').forEach(function(b,i){
   var full=beats[i]&&beats[i].textContent.trim();
   if(full&&b.textContent.indexOf(full)===-1)b.textContent=(i+1)+'. '+full;});
  /* duplicate menu: keep first */
  var menus=[].slice.call(document.querySelectorAll('button,a')).filter(function(e){
   return (e.getAttribute('aria-label')||'').trim()==='Open menu';});
  menus.slice(1).forEach(function(e){e.style.setProperty('display','none','important');});
  /* blank prices / owner Open / current offer */
  var owner=/Premium|Open Integrated|Open Career Vault/.test(document.body.textContent)&&
            !/Buy Integrated Course \(\u20B9/.test(document.body.textContent);
  document.querySelectorAll('a,button').forEach(function(e){
   var t=e.textContent.trim();
   var m=t.match(/^Buy (Integrated Course|Career Vault|All-in-One)\s*\(\s*\)\.?$/);
   if(m){
    var key=m[1]==='Integrated Course'?'Integrated':m[1];
    e.textContent=owner?('Open '+m[1]):('Buy '+m[1]+' ('+PRICES[key]+')');
   }else if(owner&&/^Buy (Integrated Course|Career Vault|All-in-One)/.test(t)){
    e.textContent=t.replace(/^Buy /,'Open ').replace(/\s*\([^)]*\)\.?$/,'');
   }
  });
  if(!owner&&/Buy (Integrated|Career Vault|All-in-One)/.test(document.body.textContent)&&
     !document.querySelector('.pf-cv-offer')&&!/Current offer/i.test(document.body.textContent)){
   var main=document.querySelector('main');
   if(main){var o=document.createElement('div');o.className='pf-cv-offer';
    o.innerHTML='Current offer: <b>Integrated \u20B92,999</b> (was \u20B94,999) \u00B7 Career Vault \u20B91,299 \u00B7 All-in-One \u20B93,799';
    main.insertBefore(o,main.firstChild);}
  }
  /* tabs no gaps re-assert */
  document.querySelectorAll('.pfu-tabs').forEach(function(t){
   t.style.setProperty('gap','0','important');
   t.querySelectorAll('button').forEach(function(b){b.style.setProperty('margin','0','important');});});
 }
 function scrollTranscript(){
  var det=document.querySelector('[id^="studio-transcript-details-"]');
  if(!det||getComputedStyle(det).display==='none')return;
  var now=det.querySelector('.pf-sent-now,.transcript-current,.pf-line-now');
  if(!now)return;
  var r=now.getBoundingClientRect(),d=det.getBoundingClientRect();
  if(r.top<d.top+30||r.bottom>d.bottom-30)
   det.scrollTop+=r.top-d.top-(d.height/2)+(r.height/2);
 }
 fix();[300,900,2000,4000].forEach(function(x){setTimeout(fix,x);});
 setInterval(scrollTranscript,400);
})();

/* FINAL20261218CW desktop side course mobile tab player fit */
(function(){if(window.__pfCW)return;window.__pfCW=1;
 function fix(){
  document.querySelectorAll('.pfu-tabs button').forEach(function(b){
   if(b.textContent.trim()==='Course content')b.classList.add('pf-cw-course-tab');});
  /* dotted scene background: remove pattern fills */
  document.querySelectorAll('.studio-scene-vis pattern').forEach(function(p){
   var id=p.id;if(!id)return;
   document.querySelectorAll('[fill="url(#'+id+')"]').forEach(function(e){
    e.setAttribute('fill','transparent');e.style.display='none';});
   p.remove();});
  /* Save note removed everywhere */
  document.querySelectorAll('button,a').forEach(function(e){
   if(/^\s*(Save note|Delete note)\s*$/.test(e.textContent))e.remove();});
  document.querySelectorAll('[id^="studio-note-editor-"]').forEach(function(e){e.remove();});
  /* desktop: sidebar open by default */
  if(window.innerWidth>900)document.querySelectorAll('.pfu-layout').forEach(function(l){
   l.classList.remove('pfu-sidebar-closed');
   var sb=l.querySelector('.pfu-sidebar');if(sb){sb.style.removeProperty('display');sb.removeAttribute('hidden');}});
 }
 fix();[300,900,2000,4000].forEach(function(x){setTimeout(fix,x);});
 window.addEventListener('resize',fix);
 new MutationObserver(function(){fix();}).observe(document.body,{childList:true,subtree:true});
})();

/* FINAL20261218CX resources tab why indent desktop right panel */
(function(){if(window.__pfCX)return;window.__pfCX=1;
 function fix(){
  /* Resources tab present desktop + mobile (after Transcript) */
  document.querySelectorAll('.pfu-tabs').forEach(function(tabs){
   var has=[].some.call(tabs.querySelectorAll('button'),function(b){return b.textContent.trim()==='Resources';});
   if(!has){
    var b=document.createElement('button');b.type='button';b.textContent='Resources';
    b.className='pf-cx-resources-tab';b.setAttribute('aria-selected','false');
    var right=tabs.querySelector('.pf-cq-tab-arrow[aria-label="Scroll tabs right"]');
    if(right)tabs.insertBefore(b,right);else tabs.appendChild(b);
   }
  });
  /* desktop right course panel: undo inline hiding */
  if(window.innerWidth>900)document.querySelectorAll('.pfu-layout').forEach(function(l){
   l.classList.remove('pfu-sidebar-closed');
   var sb=l.querySelector('.pfu-sidebar');
   if(sb){sb.style.removeProperty('display');sb.removeAttribute('hidden');
    sb.querySelectorAll('.pfu-side-head').forEach(function(h){h.style.removeProperty('display');});}
  });
 }
 fix();[300,900,2000,4000].forEach(function(x){setTimeout(fix,x);});
 window.addEventListener('resize',fix);
 document.addEventListener('click',function(){setTimeout(fix,120);},true);
})();

/* FINAL20261218CY written search desktop icon mobile */
(function(){if(window.__pfCY)return;window.__pfCY=1;
 function fix(){
  document.querySelectorAll('.pfu-tabs .pf-cn-search-tab').forEach(function(b){
   if(!b.querySelector('.pf-cy-search-label')){
    var s=document.createElement('span');s.className='pf-cy-search-label';s.textContent='Search';
    b.appendChild(s);
   }
   b.setAttribute('aria-label','Search');b.title='Search';
  });
 }
 fix();[300,900,2000,4000].forEach(function(x){setTimeout(fix,x);});
 setInterval(fix,700);
 window.addEventListener('resize',fix);
})();

/* FINAL20261218CZ sitewide readability contrast duplicate help welcome controls */
(function(){if(window.__pfCZ)return;window.__pfCZ=1;
 function parseRGB(c){if(!c)return null;var m=String(c).match(/rgba?\(([^)]+)\)/);if(!m)return null;
  var p=m[1].split(',').map(function(x){return parseFloat(x);});
  if(p.length>3&&p[3]===0)return null;return p.slice(0,3);}
 function lum(rgb){var v=rgb.map(function(x){x=x/255;return x<=.03928?x/12.92:Math.pow((x+.055)/1.055,2.4);});
  return .2126*v[0]+.7152*v[1]+.0722*v[2];}
 function ratio(a,b){var x=lum(a),y=lum(b);if(x<y){var t=x;x=y;y=t;}return (x+.05)/(y+.05);}
 function effBg(e){var n=e;
  while(n&&n!==document.documentElement){
   var cs=getComputedStyle(n);
   var bg=parseRGB(cs.backgroundColor);if(bg)return bg;
   var img=cs.backgroundImage;
   if(img&&img!=='none'){var g=parseRGB(img);if(g)return g;}
   n=n.parentElement;}
  var bodyBg=parseRGB(getComputedStyle(document.body).backgroundColor);
  return bodyBg||[11,31,58];}
 function directText(e){for(var i=0;i<e.childNodes.length;i++){
   var n=e.childNodes[i];if(n.nodeType===3&&n.textContent.trim())return true;}return false;}
 function contrast(){
  var sel='p,li,h1,h2,h3,h4,h5,h6,span,div,a,button,td,th,label,small,strong,em,b,figcaption,dt,dd,summary';
  document.querySelectorAll(sel).forEach(function(e){
   if(!directText(e))return;
   if(e.closest('.player,.studio-scene,.studio-scene-vis,svg,canvas,video'))return;
   if(document.fullscreenElement&&document.fullscreenElement.contains(e))return;
   var cs=getComputedStyle(e);
   if(cs.display==='none'||cs.visibility==='hidden')return;
   var fg=parseRGB(cs.color);if(!fg)return;
   var bg=effBg(e);
   var size=parseFloat(cs.fontSize)||16;
   var bold=(parseInt(cs.fontWeight,10)||400)>=700;
   var need=(size>=24||(size>=18.66&&bold))?3:4.5;
   if(ratio(fg,bg)>=need)return;
   var white=[255,255,255],dark=[17,24,39];
   var pick=ratio(white,bg)>=ratio(dark,bg)?'#ffffff':'#111827';
   if(cs.color!==pick)e.style.setProperty('color',pick,'important');
   e.querySelectorAll(':scope > svg').forEach(function(s){
    s.style.setProperty('stroke',pick,'important');});
  });
  /* icon-only buttons: svg stroke follows readable colour */
  document.querySelectorAll('button,a').forEach(function(e){
   if(e.closest('.player,.studio-scene'))return;
   var svg=e.querySelector('svg');if(!svg)return;
   var cs=getComputedStyle(e),bg=effBg(e);
   var fg=parseRGB(cs.color);
   if(fg&&ratio(fg,bg)<3){
    var pick=ratio([255,255,255],bg)>=ratio([17,24,39],bg)?'#ffffff':'#111827';
    e.style.setProperty('color',pick,'important');
    svg.style.setProperty('stroke',pick,'important');}
  });
 }
 function dedupeHelp(){
  var cands=[].slice.call(document.querySelectorAll(
   '#pf-support-float,.pf-help-pill-z,.pf-cv-help,.pf-clarity-need-help,a[href="/support"],a[href$="/support"]'));
  var fixed=cands.filter(function(e){
   var cs=getComputedStyle(e);
   return cs.position==='fixed'&&cs.display!=='none'&&e.getBoundingClientRect().width>0;});
  fixed.slice(1).forEach(function(e){
   e.classList.add('pf-cz-help-duplicate');
   e.style.setProperty('display','none','important');});
 }
 function fix(){try{contrast();}catch(e){}try{dedupeHelp();}catch(e){}}
 fix();[300,900,2000,4000,8000].forEach(function(x){setTimeout(fix,x);});
 setInterval(fix,1500);
 document.addEventListener('click',function(){setTimeout(fix,200);},true);
})();

/* FINAL20261218DA player shorter centre buttons seek help linkedin */
(function(){if(window.__pfDA)return;window.__pfDA=1;
 var LINKEDIN='https://www.linkedin.com/company/payments-training-hub';
 var MSG='<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
 function media(p){return p&&(p.querySelector('audio,video')||document.querySelector('audio[id^="studio-audio"],audio'));}
 function fmt(t){if(!isFinite(t)||t<0)t=0;var m=Math.floor(t/60),s=Math.floor(t%60);
  return m+':'+(s<10?'0':'')+s;}
 function help(){
  var cands=[].slice.call(document.querySelectorAll(
   '#pf-support-float,.pf-help-pill-z,.pf-cv-help,.pf-clarity-need-help'));
  var fixed=cands.filter(function(e){var cs=getComputedStyle(e);
   return cs.position==='fixed'&&e.getBoundingClientRect().width>0;});
  var list=fixed.length?fixed:cands;
  list.forEach(function(e,i){
   if(i>0){e.classList.add('pf-da-help-duplicate');
    e.style.setProperty('display','none','important');return;}
   var a=e;
   if(e.tagName!=='A'){
    a=document.createElement('a');
    a.className=e.className;a.id=e.id;
    a.style.cssText=e.style.cssText;
    e.parentNode.replaceChild(a,e);
   }
   if(a.getAttribute('href')!==LINKEDIN)a.setAttribute('href',LINKEDIN);
   a.setAttribute('target','_blank');a.setAttribute('rel','noopener noreferrer');
   a.setAttribute('aria-label','Message us on LinkedIn');a.title='Message us on LinkedIn';
   if(a.innerHTML!==MSG)a.innerHTML=MSG;
   a.classList.remove('pf-da-help-duplicate','pf-cz-help-duplicate');
   a.style.removeProperty('display');
  });
 }
 /* seek: single owner drag, timestamp updates while scrolling the bar */
 var drag=null;
 function applySeek(e){
  if(!drag)return;
  var r=drag.slider.getBoundingClientRect();if(!r.width)return;
  var frac=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));
  var max=parseFloat(drag.slider.max)||1000;
  drag.slider.value=Math.round(frac*max);
  drag.slider.style.setProperty('--pfu-seek',(frac*100)+'%');
  drag.slider.style.setProperty('--pf-seek-pct',(frac*100)+'%');
  var m=drag.media;
  if(m&&isFinite(m.duration)&&m.duration>0){
   var t=frac*m.duration;
   try{if(Math.abs(m.currentTime-t)>0.05)m.currentTime=t;}catch(err){}
   var p=drag.slider.closest('.player,.pf-free-player');
   if(p)p.querySelectorAll('.pf-ios-time:not(.pf-ios-dur)').forEach(function(el){
    el.textContent=fmt(t);});
  }
 }
 document.addEventListener('pointerdown',function(e){
  var s=e.target.closest&&e.target.closest('.pf-ios-bottom input[type="range"]');
  if(!s)return;
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  drag={slider:s,media:media(s.closest('.player,.pf-free-player'))};
  try{s.setPointerCapture(e.pointerId);}catch(err){}
  applySeek(e);
 },true);
 document.addEventListener('pointermove',function(e){
  if(!drag)return;
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();applySeek(e);
 },true);
 ['pointerup','pointercancel'].forEach(function(type){
  document.addEventListener(type,function(e){
   if(!drag)return;
   e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
   applySeek(e);drag=null;
  },true);});
 document.addEventListener('click',function(e){
  if(e.target.closest&&e.target.closest('.pf-ios-bottom input[type="range"]')){
   e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();}
 },true);
 /* speed button: cycle rates, single owner */
 document.addEventListener('pointerdown',function(e){
  var b=e.target.closest&&e.target.closest('.pf-ios-bottom [data-a="speed"],.pf-ios-bottom .pf-ios-speed');
  if(!b)return;
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  var p=b.closest('.player,.pf-free-player'),m=media(p);if(!m)return;
  var rates=[1,1.25,1.5,2,0.75],i=rates.indexOf(m.playbackRate||1);
  m.playbackRate=rates[(i+1)%rates.length];
  if(p)p.querySelectorAll('[data-a="speed"],.pf-ios-speed').forEach(function(x){
   x.textContent=m.playbackRate+'x';});
 },true);
 function fix(){try{help();}catch(e){}}
 fix();[300,900,2000,4000].forEach(function(x){setTimeout(fix,x);});
 setInterval(fix,2000);
})();

/* FINAL20261218DB scene text single, no flicker, next lesson, below tabs */
(function(){if(window.__pfDB)return;window.__pfDB=1;
 var CCL='<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m14 16-4-4 4-4"/><path d="m18 16-4-4 4-4"/></svg>';
 var CCR='<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m10 8 4 4-4 4"/><path d="m6 8 4 4-4 4"/></svg>';
 function media(p){return p&&(p.querySelector('audio,video')||document.querySelector('audio[id^="studio-audio"],audio'));}
 function lock(b,html){
  if(!b||b.__pfDBLock)return;
  if(html&&b.innerHTML!==html)b.innerHTML=html;
  b.__pfDBLock=1;
  try{var cur=b.innerHTML;
   Object.defineProperty(b,'innerHTML',{configurable:true,
    get:function(){return cur;},set:function(){}});}catch(e){}
 }
 function nextLesson(){
  var res=document.querySelector('.pfu-side-res');
  if(!res||res.classList.contains('pf-db-next'))return;
  var nxt=null;
  document.querySelectorAll('a[href]').forEach(function(a){
   if(nxt||a===res)return;
   var t=(a.textContent||'').replace(/\s+/g,' ').trim();
   if(/continue to the next lesson/i.test(t))nxt={a:a,t:t.replace(/continue to the next lesson.*$/i,'').trim()};
  });
  if(nxt&&nxt.t){
   res.textContent='Next: '+nxt.t;
   res.setAttribute('href',nxt.a.getAttribute('href'));
   res.classList.add('pf-db-next');
   res.setAttribute('aria-label','Next lesson: '+nxt.t);
  }else{res.style.setProperty('display','none','important');}
 }
 function fix(){
  try{nextLesson();}catch(e){}
  document.querySelectorAll('[aria-label="Back 10 seconds"]').forEach(function(b){lock(b,CCL);});
  document.querySelectorAll('[aria-label="Forward 10 seconds"]').forEach(function(b){lock(b,CCR);});
  document.querySelectorAll('.player .pf-ios-bottom button,.player .pf-ios-centre button').forEach(function(b){
   var l=b.getAttribute('aria-label')||'';
   if(l==='Back 10 seconds'||l==='Forward 10 seconds')return;
   if(/play|pause/i.test(l))return; /* play icon must toggle */
   lock(b,null);
  });
 }
 /* single-owner play/pause: stop duplicate handlers flickering scene */
 document.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('.player [data-a="play"],.pf-free-player [data-a="play"],.player .pf-ios-centre button,.pf-free-player .pf-ios-centre button');
  if(!b)return;
  var l=b.getAttribute('aria-label')||'';
  if(/back|forward|close|full/i.test(l))return;
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  var p=b.closest('.player,.pf-free-player'),m=media(p);if(!m)return;
  if(m.paused){var r=m.play();if(r&&r.catch)r.catch(function(){});}else m.pause();
 },true);
 fix();[300,900,2000,4000].forEach(function(x){setTimeout(fix,x);});
 setInterval(fix,2000);
})();

/* FINAL20261218DC first-load controls race fix */
(function(){if(window.__pfDC)return;window.__pfDC=1;
 function media(p){return (p&&p.querySelector('audio,video'))||
  document.querySelector('audio[id^="studio-audio"],audio,video');}
 function prime(){
  document.querySelectorAll('audio[id^="studio-audio"],.player audio,.pf-free-player audio,video')
  .forEach(function(m){
   try{if(m.preload==='none'||!m.preload)m.preload='metadata';
    }catch(e){}
  });
 }
 var pending=null,drag=null;
 function fmt(t){if(!isFinite(t)||t<0)t=0;var m=Math.floor(t/60),s=Math.floor(t%60);
  return m+':'+(s<10?'0':'')+s;}
 function applyFrac(slider,frac){
  var p=slider.closest('.player,.pf-free-player'),m=media(p);
  var max=parseFloat(slider.max)||1000;
  slider.value=Math.round(frac*max);
  slider.style.setProperty('--pfu-seek',(frac*100)+'%');
  slider.style.setProperty('--pf-seek-pct',(frac*100)+'%');
  if(m&&isFinite(m.duration)&&m.duration>0){
   var t=frac*m.duration;
   try{if(Math.abs(m.currentTime-t)>0.05)m.currentTime=t;}catch(e){}
   pending=null;
   if(p)p.querySelectorAll('.pf-ios-time:not(.pf-ios-dur)').forEach(function(el){
    el.textContent=fmt(t);});
  }else if(m){
   pending={m:m,frac:frac,slider:slider};
   try{m.preload='metadata';if(m.readyState===0)m.load();}catch(e){}
   var on=function(){m.removeEventListener('loadedmetadata',on);
    if(pending&&pending.m===m)applyFrac(pending.slider,pending.frac);};
   m.addEventListener('loadedmetadata',on);
  }
 }
 function fracOf(slider,x){var r=slider.getBoundingClientRect();
  return r.width?Math.max(0,Math.min(1,(x-r.left)/r.width)):0;}
 window.addEventListener('pointerdown',function(e){
  var s=e.target.closest&&e.target.closest('.pf-ios-bottom input[type="range"],.player input[type="range"]');
  if(s){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
   drag=s;try{s.setPointerCapture(e.pointerId);}catch(err){}
   applyFrac(s,fracOf(s,e.clientX));return;}
  var b=e.target.closest&&e.target.closest('.player button,.pf-free-player button');
  if(!b)return;
  var l=(b.getAttribute('aria-label')||'')+' '+(b.getAttribute('data-a')||'');
  if(/close|full|next|prev|skip|share|search/i.test(l))return;
  var p=b.closest('.player,.pf-free-player'),m=media(p);if(!m)return;
  if(/speed/i.test(l)){
   e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
   var rates=[1,1.25,1.5,2,0.75],i=rates.indexOf(m.playbackRate||1);
   m.playbackRate=rates[(i+1)%rates.length];
   if(p)p.querySelectorAll('[data-a="speed"],.pf-ios-speed').forEach(function(x){
    x.textContent=m.playbackRate+'x';});
  }else if(/back|rewind/i.test(l)){
   e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
   prime();try{m.currentTime=Math.max(0,(m.currentTime||0)-10);}catch(err){}
  }else if(/forward/i.test(l)){
   e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
   prime();try{m.currentTime=(m.currentTime||0)+10;}catch(err){}
  }
 },true);
 window.addEventListener('pointermove',function(e){
  if(!drag||!(e.buttons&1)){drag=null;return;}e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  applyFrac(drag,fracOf(drag,e.clientX));},true);
 ['pointerup','pointercancel'].forEach(function(t){
  window.addEventListener(t,function(e){
   if(!drag)return;e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
   applyFrac(drag,fracOf(drag,e.clientX));drag=null;},true);});
 /* play/pause on click capture, before DB/older handlers, works first load */
 window.addEventListener('click',function(e){
  var s=e.target.closest&&e.target.closest('.pf-ios-bottom input[type="range"]');
  if(s){e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();return;}
  var b=e.target.closest&&e.target.closest('.player [data-a="play"],.pf-free-player [data-a="play"],.player .pf-ios-centre button,.pf-free-player .pf-ios-centre button');
  if(!b)return;
  var l=(b.getAttribute('aria-label')||'')+' '+(b.getAttribute('data-a')||'');
  if(/back|forward|close|full/i.test(l))return;
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  var m=media(b.closest('.player,.pf-free-player'));if(!m)return;
  if(m.paused){var r=m.play();if(r&&r.catch)r.catch(function(){});}else m.pause();
 },true);
 if(document.readyState==='loading')
  document.addEventListener('DOMContentLoaded',prime);else prime();
 [100,500,1500].forEach(function(x){setTimeout(prime,x);});
 function tableFix(){
  var fs=window.innerWidth<=900?'11px':'13px';
  document.querySelectorAll('.studio-scene-vis table th,.studio-scene-vis table td')
  .forEach(function(c){
   if(c.style.getPropertyValue('font-size')!==fs)
    c.style.setProperty('font-size',fs,'important');
   c.style.setProperty('padding',window.innerWidth<=900?'4px 6px':'5px 10px','important');
   c.style.setProperty('line-height','1.35','important');
  });
 }
 tableFix();setInterval(tableFix,1000);

})();

/* FINAL20261218DD fullscreen centre + tabs active front */
(function(){if(window.__pfDD)return;window.__pfDD=1;
 function sync(){
  var fs=document.querySelector('.player.pf-pseudo-fullscreen,.pf-free-player.pf-pseudo-fullscreen')||document.fullscreenElement;
  document.body.classList.toggle('pf-dd-fs',!!fs);
  if(fs)fs.querySelectorAll('.studio-scene-vis svg').forEach(function(s){
   if(s.getAttribute('preserveAspectRatio')!=='xMidYMid meet')
    s.setAttribute('preserveAspectRatio','xMidYMid meet');});
 }
 sync();setInterval(sync,400);
 document.addEventListener('fullscreenchange',sync);
})();

/* FINAL20261218DE resources only search btn next flicker hover fs centre */
(function(){if(window.__pfDE)return;window.__pfDE=1;
 /* hover scroll fix: scrollIntoView only after real user click/key */
 var lastAct=0;
 ['pointerdown','click','keydown','touchstart'].forEach(function(n){
  document.addEventListener(n,function(){lastAct=Date.now();},{capture:true,passive:true});});
 var origSIV=Element.prototype.scrollIntoView;
 Element.prototype.scrollIntoView=function(){
  if(Date.now()-lastAct<1800)return origSIV.apply(this,arguments);
  return;};
 var NEXT_ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m10 8 4 4-4 4"/></svg>';
 function activeTab(){
  var b=document.querySelector('.pfu-tabs button.pfu-tab-on,.pfu-tabs button[aria-selected="true"]');
  if(!b)return'overview';
  var t=(b.textContent||'').trim().toLowerCase();
  if(b.classList.contains('pf-cn-search-tab')||t==='search')return'search';
  if(t.indexOf('resource')>-1)return'resources';
  if(t.indexOf('transcript')>-1)return'transcript';
  if(t.indexOf('course')>-1)return'course';
  return'overview';}
 function sync(){
  document.querySelectorAll('.pf-top-toggle').forEach(function(e){e.remove();});
  document.body.classList.remove('pf-top-collapsed');
  var tab=activeTab();
  if(document.body.getAttribute('data-pf-de-tab')!==tab)
   document.body.setAttribute('data-pf-de-tab',tab);
  /* search button only: strip text nodes once */
  document.querySelectorAll('.pf-cn-search-tab').forEach(function(b){
   var tw=document.createTreeWalker(b,NodeFilter.SHOW_TEXT);var tn=[];
   while(tw.nextNode())if(tw.currentNode.textContent.trim())tn.push(tw.currentNode);
   tn.forEach(function(n){n.remove();});
   if(b.getAttribute('aria-label')!=='Search')b.setAttribute('aria-label','Search');b.title='Search';});
  document.querySelectorAll('.pf-cw-course-tab').forEach(function(b){
   var want=window.innerWidth>900?'none':'';
   if(b.style.display!==want)b.style.setProperty('display',want,'important');});
  /* next lesson: transform duplicate sidebar Resources, keep mobile clone */
  var nxt=document.querySelector('.pf-db-next');
  document.querySelectorAll('.pfu-sidebar .pfu-side-res').forEach(function(a){
   if(a.classList.contains('pf-de-next'))return;
   if(nxt&&nxt.getAttribute('href')){
    a.setAttribute('href',nxt.getAttribute('href'));
    a.className='pfu-side-res pf-de-next';
    a.innerHTML=NEXT_ICON+'<span>'+(nxt.textContent||'Next lesson').trim()+'</span>';
    a.setAttribute('aria-label',nxt.getAttribute('aria-label')||'Next lesson');
   }else a.style.display='none';});
  if(nxt&&!nxt.__pfDE){nxt.__pfDE=1;
   nxt.innerHTML=NEXT_ICON+'<span>'+(nxt.textContent||'Next lesson').trim()+'</span>';}
  /* fullscreen centre svg + one close */
  var fs=document.querySelector('.player.pf-pseudo-fullscreen,.pf-free-player.pf-pseudo-fullscreen')||document.fullscreenElement;
  if(fs){fs.querySelectorAll('.studio-scene-vis svg').forEach(function(s){
    if(s.getAttribute('preserveAspectRatio')!=='xMidYMid meet')
     s.setAttribute('preserveAspectRatio','xMidYMid meet');});
   var closes=[...fs.querySelectorAll('button')].filter(function(b){
    return/close/i.test((b.textContent||'')+' '+(b.getAttribute('aria-label')||''));});
   closes.forEach(function(b){if(!b.classList.contains('pf-df-close'))b.style.setProperty('display','none','important');});}
 }
 sync();setInterval(sync,350);
 document.addEventListener('fullscreenchange',sync);
})();

/* FINAL20261218DF lean play pause fullscreen centred extra close */
(function(){if(window.__pfDF)return;window.__pfDF=1;
 function playerOf(e){return e&&e.closest&&e.closest('.player,.pf-free-player');}
 function media(p){return (p&&p.querySelector('audio,video'))||
  document.querySelector('audio[id^="studio-audio"],audio,video');}
 function isFs(p){return p&&(p.classList.contains('pf-pseudo-fullscreen')||
  document.fullscreenElement===p||document.webkitFullscreenElement===p);}
 function label(b){return ((b.getAttribute('aria-label')||'')+' '+
  (b.getAttribute('data-a')||'')+' '+(b.getAttribute('title')||'')+' '+
  (b.className||'')).toLowerCase();}
 function ensureClose(p){
  if(!p)return;
  var c=p.querySelector(':scope > .pf-df-close');
  if(isFs(p)){
   if(!c){c=document.createElement('button');c.type='button';
    c.className='pf-df-close';c.textContent='\u00d7 Close';
    c.setAttribute('aria-label','Close fullscreen');p.appendChild(c);}
   c.style.removeProperty('display');p.querySelectorAll(':scope > .pf-df-close').forEach(function(x,i){if(i>0)x.remove();});p.querySelectorAll('button').forEach(function(x){if(x!==c&&/close/i.test((x.getAttribute('aria-label')||'')+' '+(x.getAttribute('data-a')||'')))x.style.setProperty('display','none','important');});
   p.querySelectorAll('.studio-scene-vis svg').forEach(function(s){
    if(s.getAttribute('preserveAspectRatio')!=='xMidYMid meet')
     s.setAttribute('preserveAspectRatio','xMidYMid meet');});
  }else if(c)c.remove();
 }
 function sync(){document.querySelectorAll('.player,.pf-free-player').forEach(ensureClose);}
 function openFs(p){
  p.classList.remove('pf-fs-land');p.classList.add('pf-pseudo-fullscreen','pf-fs-centre');
  document.body.classList.add('pf-fs-open');ensureClose(p);
 }
 function closeFs(p){
  if(!p)return;
  var c=p.querySelector(':scope > .pf-df-close');if(c)c.remove();
  p.classList.remove('pf-pseudo-fullscreen','pf-fs-land','pf-fs-centre');
  document.body.classList.remove('pf-fs-open');
  try{
   if(document.fullscreenElement&&document.exitFullscreen){
    var r=document.exitFullscreen();if(r&&r.catch)r.catch(function(){});}
   else if(document.webkitFullscreenElement&&document.webkitExitFullscreen)
    document.webkitExitFullscreen();
  }catch(e){}
 }
 function togglePlay(p){
  var m=media(p);if(!m)return;
  try{if(m.preload==='none')m.preload='metadata';}catch(e){}
  if(m.paused||m.ended){var r=m.play();if(r&&r.catch)r.catch(function(){});}
  else m.pause();
  var next=m.paused?'Play':'Pause';
  if(p)p.querySelectorAll('button').forEach(function(b){
   var l=label(b);
   if(/^(play|pause)( lesson| narration)?\b/.test((b.getAttribute('aria-label')||'').toLowerCase())||
      b.getAttribute('data-a')==='play')
    b.setAttribute('aria-label',next);});
 }
 /* One capture owner, before all older layered handlers. */
 window.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('.player button,.pf-free-player button');
  if(!b)return;
  var p=playerOf(b),l=label(b);
  var isClose=b.classList.contains('pf-df-close')||
   (isFs(p)&&/\bclose\b|data-a[^a-z]*close/.test(l));
  var isFull=/fullscreen|cf-full|data-a[^a-z]*full/.test(l)&&
   !/close/.test(l);
  var isPlay=b.getAttribute('data-a')==='play'||
   /^(play|pause)( lesson| narration)?$/.test((b.getAttribute('aria-label')||'').trim().toLowerCase())||
   (b.closest('.pf-ios-centre')&&!/back|forward|close|full/.test(l));
  if(!isClose&&!isFull&&!isPlay)return;
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  if(isClose)closeFs(p);
  else if(isFull){if(isFs(p))closeFs(p);else openFs(p);}
  else togglePlay(p);
 },true);
 document.addEventListener('fullscreenchange',sync);
 document.addEventListener('webkitfullscreenchange',sync);
 sync();setInterval(sync,300);
})();

/* FINAL20261218DG checkpoint controls no blink jump scroll aligned sides */
(function(){if(window.__pfDG)return;window.__pfDG=1;
 /* Blink root cause: layered intervals rewrite identical icon innerHTML.
    No-op identical writes inside player/tabs; real changes still apply. */
 try{
  var desc=Object.getOwnPropertyDescriptor(Element.prototype,'innerHTML');
  if(desc&&desc.set&&desc.get&&!Element.prototype.__pfDG){
   Object.defineProperty(Element.prototype,'innerHTML',{
    configurable:true,enumerable:desc.enumerable,get:desc.get,
    set:function(v){
     if(this.closest&&this.closest('.player,.pf-free-player,.pfu-tabs')&&
        desc.get.call(this)===String(v))return;
     desc.set.call(this,v);}});
   Element.prototype.__pfDG=1;}
 }catch(e){}
 function media(p){return (p&&p.querySelector('audio,video'))||
  document.querySelector('audio[id^="studio-audio"],audio,video');}
 function label(b){return ((b.getAttribute('aria-label')||'')+' '+
  (b.getAttribute('data-a')||'')+' '+(b.title||'')+' '+(b.className||'')).toLowerCase();}
 var RATES=[0.75,1,1.25,1.5,2];
 /* Single owner for back/forward/speed (play/fullscreen/close: DF, seek: DC).
    Capture + stop, so older layered handlers cannot double-fire/jump. */
 window.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('.player button,.pf-free-player button');
  if(!b)return;
  var p=b.closest('.player,.pf-free-player'),l=label(b),m=media(p);
  var back=/back 10|rewind|data-a[^a-z]*back|skip-back|circle-chevron-left/.test(l);
  var fwd=/forward 10|data-a[^a-z]*forward|skip-forward|circle-chevron-right/.test(l);
  var speed=/speed|playback rate|data-a[^a-z]*speed/.test(l)||
   /^\d+(\.\d+)?x$/.test((b.textContent||'').trim());
  if(!back&&!fwd&&!speed)return;
  e.preventDefault();e.stopPropagation();e.stopImmediatePropagation();
  if(!m)return;
  if(back||fwd){
   var d=isFinite(m.duration)&&m.duration>0?m.duration:1e9;
   m.currentTime=Math.max(0,Math.min(d,(m.currentTime||0)+(fwd?10:-10)));
  }else{
   var i=RATES.indexOf(m.playbackRate||1);
   m.playbackRate=RATES[(i+1)%RATES.length];
   b.textContent=m.playbackRate+'x';
   b.setAttribute('aria-label','Playback speed '+m.playbackRate+'x');
  }
 },true);
 /* Tab clicks must not move page/video: restore scroll once, no interval. */
 window.addEventListener('click',function(e){
  if(!(e.target.closest&&e.target.closest('.pfu-tabs button')))return;
  /* DH: no scroll restore, tabs never move page/video */
 },true);
})();

/* FINAL20261218DH tab freeze no blink */
(function(){if(window.__pfDH)return;window.__pfDH=1;
 /* Freeze player visuals briefly on tab press so interval repaints and
    layout shifts cannot blink the video twice. */
 window.addEventListener('pointerdown',function(e){
  if(!(e.target.closest&&e.target.closest('.pfu-tabs button')))return;
  var y=window.scrollY;
  setTimeout(function(){if(Math.abs(window.scrollY-y)>2)window.scrollTo(0,y);},60);
  document.querySelectorAll('.player,.pf-free-player').forEach(function(p){
   p.querySelectorAll('.pf-ios-ov,.studio-scene-vis,.studio-canvas').forEach(function(el){
    if(el.__pfDHFreeze)return;el.__pfDHFreeze=1;
    var cs=getComputedStyle(el);
    var keep={opacity:cs.opacity,visibility:cs.visibility,transform:cs.transform};
    el.style.setProperty('opacity',keep.opacity,'important');
    el.style.setProperty('visibility',keep.visibility,'important');
    if(keep.transform&&keep.transform!=='none')
     el.style.setProperty('transform',keep.transform,'important');
    setTimeout(function(){
     el.style.removeProperty('opacity');el.style.removeProperty('visibility');
     el.style.removeProperty('transform');el.__pfDHFreeze=0;},900);
   });});
 },true);
})();

/* FINAL20261218DI breakage checkout prices copy access */
(function(){if(window.__pfDI)return;window.__pfDI=1;
 var PRODUCTS={'integrated':['Integrated Course','\u20B92,999 / $35.99',2999,4999],
  'career-vault':['Career Vault','\u20B91,299 / $15.99',1299,1999],
  'all-in-one':['All-in-One','\u20B93,799 / $45.99',3799,6998]};
 var ALIAS={'vault':'career-vault','career_vault':'career-vault','allinone':'all-in-one',
  'all_in_one':'all-in-one','flagship':'integrated'};
 function param(){var m=/[?&]bundle=([^&#]*)/.exec(location.search||'');
  var b=m?decodeURIComponent(m[1]):'';return ALIAS[b]||b;}
 /* Inject missing main products into checkout data before it renders. */
 try{var el=document.getElementById('pa-bundle-data');
  if(el){var data=JSON.parse(el.textContent||'[]');var ids={};
   data.forEach(function(d){ids[d.id]=d;});
   Object.keys(PRODUCTS).forEach(function(id){var p=PRODUCTS[id];
    if(!ids[id])data.push({id:id,name:p[0],price_inr:p[2],list_price_inr:p[3],
     validity_label:'1 year of access',price_placeholder:false,meta:'1 year of access'});
    else{ids[id].price_inr=p[2];ids[id].list_price_inr=p[3];}});
   el.textContent=JSON.stringify(data);}
  var raw=/[?&]bundle=([^&#]*)/.exec(location.search||'');
  if(raw&&ALIAS[decodeURIComponent(raw[1])]&&history.replaceState)
   history.replaceState(null,'',location.pathname+'?bundle='+param()+location.hash);
 }catch(e){}
 function signedIn(){try{for(var i=0;i<localStorage.length;i++){
   var v=localStorage.getItem(localStorage.key(i))||'';
   if(v.indexOf('access_token')>-1)return true;}}catch(e){}return false;}
 var REPL=[
  [/Sign in to see price/g,'Sign in to buy'],
  [/Limited offer for a few hours only\.?/g,'One payment, one year of access.'],
  [/FIRSTLAUNCH25/g,'an issued discount code'],
  [/It never applies to any other product\.?/g,''],
  [/never applies to any other product\.?/g,''],
  [/The first lesson of every module is an? included preview\.?/g,
   '8 free video lessons are available after free sign-in. All other lessons need access.'],
  [/first lesson of every module[^.]*\./gi,
   '8 free video lessons are available after free sign-in.'],
  [/\u20B98,389/g,'\u20B97,890'],[/Rs\.?\s*8,389/g,'Rs. 7,890'],
  [/\u20B96,798/g,'\u20B96,998'],[/Rs\.?\s*6,798/g,'Rs. 6,998'],
  [/64%\s*saving/gi,'62% saving'],
  [/about 31 minutes/g,'about 32 minutes'],
  [/20 modules\s*\u00B7\s*167 lessons/g,'19 modules \u00B7 155 lessons'],
  [/Last reviewed[^<]*?(?:\d{1,2}\s+\w+\s+\d{4})/g,'Last reviewed 18 December 2026'],
  [/PGood/g,'Good'],[/SRHonestly/g,'Honestly'],
  [/\u2728/g,'']
 ];
 function fixText(){
  var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);var n;
  while(n=w.nextNode()){var p=n.parentElement;if(!p)continue;
   if(p.closest('script,style,.player,.pf-free-player,.pfu-tabs,textarea,input'))continue;
   var t=n.nodeValue,o=t;
   REPL.forEach(function(r){t=t.replace(r[0],r[1]);});
   if(t!==o)n.nodeValue=t;}
 }
 function hideJunk(){
  document.querySelectorAll('p,li,div,span,dt,dd').forEach(function(el){
   if(el.children.length>2)return;var t=(el.textContent||'').trim();
   if(/^(Product Variants|Options:\s*All levels)/.test(t)||
      /^(About|Narration|Reading time)\b/.test(t)&&t.length<120)
    el.classList.add('pf-di-hide');});
  document.querySelectorAll('details,summary,button,a').forEach(function(el){
   if(/^\s*Full lesson text\s*$/.test(el.textContent||''))
    (el.closest('details')||el).classList.add('pf-di-hide');});
 }
 function checkout(){
  var bid=param(),prod=PRODUCTS[bid];
  document.querySelectorAll('h2,h3,h4').forEach(function(h){
   var t=(h.textContent||'').trim();
   Object.keys(PRODUCTS).forEach(function(id){var p=PRODUCTS[id];
    if(t===p[0]||(id==='integrated'&&t==='Integrated Course')){
     var card=h.parentElement;
     if(card&&card.textContent.indexOf('\u20B9')<0&&!card.querySelector('.pf-di-price')){
      var d=document.createElement('div');d.className='pf-di-price';
      d.textContent=p[1]+' \u00B7 1 year';h.after(d);}
     if(card&&id===bid)card.classList.add('pf-di-selected');}});});
  if(prod){document.querySelectorAll('p,div,span,strong,b').forEach(function(el){
    if(el.children.length)return;var t=(el.textContent||'').trim();
    if(t==='choose your plan below')el.textContent=prod[0]+' \u00B7 '+prod[1];
    if(/^No course selected\./.test(t))
     el.textContent='Selected: '+prod[0]+' \u00B7 '+prod[1]+' \u00B7 1 year of access.';});}
  if(!bid)document.querySelectorAll('label,p,div').forEach(function(el){
   if(el.children.length<3&&/Use my referral credit/.test(el.textContent||''))
    el.classList.add('pf-di-hide');});
  if(!signedIn())document.querySelectorAll('p,div,span').forEach(function(el){
   if(!el.children.length&&/^\s*Checking payment setup\.?\s*$/.test(el.textContent||''))
    el.textContent='Sign in to pay securely.';});
 }
 function access(){
  if(signedIn()||!/\/lessons\//.test(location.pathname))return;
  document.querySelectorAll('.pfu-panel,.pf-cr-panel').forEach(function(el){
   if(/transcript/i.test(el.className+' '+(el.getAttribute('aria-label')||'')))
    el.classList.add('pf-di-hide');});
 }
 function run(){try{fixText();hideJunk();checkout();access();}catch(e){}}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run);else run();
 setTimeout(run,900);setTimeout(run,2800);
})();
