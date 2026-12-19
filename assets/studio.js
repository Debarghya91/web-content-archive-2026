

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
  var pfLessonPlayer = !!(root.closest && root.closest('.lesson-main')); /* PLAYER23: lesson controls sole owner is pfu showControls */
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
  if(root21){root21.classList.remove('pa-studio-rest');root21.setAttribute('data-pa-played','1');root21.querySelectorAll('.studio-scene-vis.active svg').forEach(function(svg){svg.setAttribute('preserveAspectRatio','xMidYMid meet');});}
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
/* PLAYER23: fullscreen sole owner is window.studioFullscreen in the lesson player module below. */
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

  /* Seek: single gated owner studioSeekAudio above. No override. */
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
    /* PLAYER23 Udemy method: native MP4 sole visual where deployed; scene isolated to no-MP4. */
    var PF_MP4=new Set('camt053-statement-v1 camt056-cancel-v1 card-e2e-v1 card-four-corner-v1 ch100s1 ch100s2 ch100s3 ch100s5 ch100s6 ch10s1 ch10s10 ch10s11 ch10s12 ch10s2 ch10s4 ch10s5 ch10s6 ch10s7 ch10s9 ch11s1 ch11s10 ch11s12 ch11s2 ch11s3 ch11s4 ch11s5 ch11s6 ch11s7 ch11s8 ch11s9 ch12s1 ch12s2 ch12s3 ch12s4 ch12s5 ch12s6 ch12s7 ch12s8 ch13s10 ch13s13 ch13s2 ch13s4 ch13s5 ch13s7 ch13s8 ch13s9 ch15s2 ch15s3 ch15s4 ch15s5 ch15s6 ch15s9 ch16s1 ch16s3 ch16s5 ch16s6 ch17s1 ch17s10 ch17s11 ch17s2 ch17s3 ch17s4 ch17s5 ch17s6 ch17s7 ch18s1 ch18s2 ch18s4 ch18s5 ch18s6 ch18s7 ch19s1 ch19s10 ch19s2 ch19s3 ch19s4 ch19s5 ch19s6 ch19s7 ch19s8 ch19s9 ch20s2 ch20s3 ch20s4 ch20s6 ch20s7 ch20s8 ch20s9 ch21s1 ch21s3 ch21s4 ch21s6 ch21s8 ch22s1 ch22s2 ch22s4 ch22s5 ch22s6 ch22s7 ch23s1 ch23s2 ch23s3 ch23s4 ch23s5 ch23s6 ch24s2 ch24s3 ch24s4 ch24s6 ch24s7 ch25s2 ch25s3 ch25s8 ch26s8 ch27s11 ch27s2 ch27s4 ch27s6 ch27s7 ch27s8 ch28s5 ch28s7 ch29s3 ch29s7 ch29s9 ch30s4 ch30s7 ch31s1 ch31s2 ch31s3 ch31s4 ch31s5 ch31s6 ch32s1 ch32s2 ch32s3 ch32s4 ch32s5 ch32s6 ch32s7 ch33s1 ch33s10 ch33s11 ch33s12 ch33s2 ch33s3 ch33s4 ch33s5 ch33s6 ch33s7 ch34s1 ch34s4 ch34s5 ch34s6 ch34s8 ch35s1 ch35s2 ch35s3 ch35s4 ch35s5 ch35s6 ch35s7 ch36s1 ch36s2 ch36s3 ch36s5 ch36s6 ch36s7 ch37s1 ch37s2 ch37s3 ch37s4 ch37s5 ch37s6 ch37s7 ch38s1 ch38s3 ch38s6 ch38s7 ch39s1 ch39s10 ch39s11 ch39s13 ch39s2 ch39s4 ch39s5 ch39s6 ch39s8 ch39s9 ch40s1 ch40s2 ch40s3 ch40s4 ch40s5 ch40s6 ch40s7 ch41s1 ch41s2 ch41s3 ch41s4 ch41s5 ch41s6 ch41s8 ch41s9 ch42s1 ch42s3 ch42s4 ch42s5 ch42s6 ch42s7 ch43s1 ch43s3 ch43s5 ch43s6 ch43s7 ch44s1 ch44s2 ch44s3 ch44s4 ch44s5 ch44s6 ch44s7 ch44s8 ch45s1 ch45s2 ch45s3 ch45s4 ch45s5 ch45s7 ch46s1 ch46s2 ch46s3 ch46s4 ch46s6 ch46s7 ch46s8 ch46s9 ch47s1 ch47s10 ch47s11 ch47s2 ch47s3 ch47s6 ch47s7 ch47s8 ch47s9 ch48s1 ch48s10 ch48s2 ch48s3 ch48s4 ch48s5 ch48s6 ch48s7 ch48s8 ch48s9 ch49s1 ch49s2 ch49s3 ch49s4 ch49s5 ch49s6 ch4s9 ch50s1 ch50s2 ch50s3 ch50s4 ch50s5 ch50s6 ch51s1 ch51s2 ch51s3 ch51s4 ch51s5 ch52s1 ch52s10 ch52s4 ch52s6 ch52s8 ch52s9 ch53s1 ch53s2 ch53s3 ch53s4 ch53s5 ch53s6 ch53s8 ch54s1 ch54s10 ch54s11 ch54s12 ch54s13 ch54s14 ch54s15 ch54s16 ch54s17 ch54s18 ch54s2 ch54s3 ch54s5 ch54s6 ch54s8 ch54s9 ch55s1 ch55s2 ch55s3 ch55s4 ch55s5 ch55s6 ch55s7 ch56s1 ch56s2 ch56s3 ch56s4 ch56s5 ch56s6 ch56s7 ch56s8 ch57s2 ch57s3 ch57s4 ch57s5 ch57s6 ch57s7 ch58s1 ch58s2 ch58s3 ch58s5 ch58s6 ch58s7 ch58s8 ch59s1 ch59s2 ch59s3 ch59s4 ch59s5 ch59s6 ch59s7 ch59s8 ch5s1 ch5s11 ch5s12 ch5s13 ch5s14 ch5s15 ch5s16 ch5s17 ch5s18 ch5s19 ch5s2 ch5s3 ch5s4 ch5s5 ch5s6 ch5s7 ch5s8 ch5s9 ch60s1 ch60s10 ch60s2 ch60s3 ch60s4 ch60s5 ch60s6 ch60s7 ch60s8 ch60s9 ch61s1 ch61s2 ch61s3 ch61s4 ch61s5 ch61s6 ch61s7 ch62s1 ch62s3 ch62s4 ch62s5 ch62s6 ch62s7 ch62s8 ch62s9 ch63s1 ch63s2 ch63s3 ch63s4 ch63s7 ch64s1 ch64s3 ch64s4 ch64s5 ch64s6 ch64s7 ch64s8 ch65s1 ch65s2 ch65s3 ch65s4 ch65s5 ch65s6 ch65s7 ch66s1 ch66s2 ch66s3 ch66s4 ch66s5 ch66s7 ch67s1 ch67s2 ch67s4 ch67s5 ch67s6 ch67s7 ch68s10 ch68s3 ch68s5 ch68s6 ch68s7 ch68s8 ch69s1 ch69s2 ch69s3 ch69s4 ch69s5 ch69s6 ch6s1 ch6s10 ch6s11 ch6s12 ch6s2 ch6s5 ch6s6 ch6s7 ch70s1 ch70s2 ch70s3 ch70s4 ch71s1 ch71s3 ch71s4 ch71s5 ch71s7 ch72s1 ch72s3 ch72s6 ch72s7 ch73s1 ch73s10 ch73s11 ch73s12 ch73s13 ch73s14 ch73s15 ch73s16 ch73s17 ch73s18 ch73s2 ch73s4 ch73s5 ch73s7 ch73s8 ch73s9 ch74s10 ch74s11 ch74s12 ch74s13 ch74s14 ch74s15 ch74s16 ch74s17 ch74s18 ch74s2 ch74s4 ch74s5 ch74s6 ch74s7 ch74s8 ch74s9 ch75s1 ch75s2 ch75s3 ch75s5 ch75s6 ch75s7 ch75s8 ch75s9 ch76s1 ch76s2 ch76s3 ch76s4 ch76s7 ch76s8 ch76s9 ch77s1 ch77s10 ch77s2 ch77s3 ch77s4 ch77s5 ch77s6 ch77s7 ch77s8 ch77s9 ch78s1 ch78s2 ch78s3 ch78s4 ch79s1 ch79s3 ch79s4 ch79s5 ch79s7 ch79s8 ch79s9 ch7s1 ch7s2 ch7s3 ch7s4 ch7s5 ch7s6 ch7s7 ch7s8 ch80s1 ch80s2 ch80s3 ch80s5 ch80s6 ch80s7 ch81s1 ch81s2 ch81s4 ch81s6 ch82s1 ch82s3 ch82s4 ch82s5 ch82s6 ch83s1 ch83s2 ch83s3 ch83s4 ch83s6 ch83s7 ch84s1 ch84s2 ch84s4 ch85s1 ch85s3 ch85s6 ch86s1 ch86s4 ch86s8 ch87s1 ch88s1 ch88s2 ch88s3 ch88s4 ch88s6 ch88s8 ch89s1 ch89s2 ch89s3 ch89s4 ch89s6 ch8s1 ch8s11 ch8s12 ch8s13 ch8s14 ch8s2 ch8s3 ch8s6 ch8s7 ch8s8 ch8s9 ch90s1 ch90s5 ch90s6 ch90s7 ch90s8 ch90s9 ch91s1 ch91s4 ch91s5 ch91s6 ch91s8 ch91s9 ch92s1 ch92s10 ch92s2 ch92s6 ch92s8 ch92s9 ch93s1 ch93s4 ch93s6 ch93s8 ch94s1 ch94s10 ch94s2 ch94s3 ch94s4 ch94s5 ch94s6 ch94s7 ch94s8 ch94s9 ch95s1 ch95s2 ch95s3 ch95s4 ch95s5 ch95s7 ch95s9 ch96s1 ch96s2 ch96s3 ch96s4 ch96s5 ch96s6 ch96s7 ch96s8 ch96s9 ch97s1 ch97s2 ch97s3 ch97s4 ch97s5 ch97s6 ch97s7 ch97s8 ch98s1 ch98s2 ch98s3 ch98s4 ch98s5 ch98s6 ch98s7 ch98s8 ch99s1 ch99s2 ch99s3 ch99s4 ch99s5 ch99s6 ch99s7 ch99s8 ch9s1 ch9s2 ch9s3 ch9s4 ch9s5 ch9s6 ch9s7 ch9s8 ch9s9 chargeback-v1 e2e-payment-flow-v4 fx-quotes-v1 mt101-corporate-v1 mt103-pacs008-map-v1 mt103-serial-cover-v1 mt940-statement-v1 nostro-vostro-v1 pacs002-status-v1 pacs004-return-v1 pacs008-transfer-v1 pacs009-cover-v1 pain001-initiation-v1 pain008-debit-v1 recall-return-v1 sct-inst-v1 sdd-core-flow-v1 sepa-sct-v1'.split(' '));
    if(audio&&PF_MP4.has(id)){
      var vid=document.createElement('video');
      vid.className='pf-native-video';vid.muted=true;vid.playsInline=true;
      vid.preload='auto';vid.setAttribute('playsinline','');
      vid.setAttribute('disablepictureinpicture','');
      var mp4Url='https://paymentforge-videos.pages.dev/'+id+'.mp4';
      vid.src=mp4Url;
      canvas.insertBefore(vid,canvas.firstChild);
      /* PLAYER23: scene stays visible until MP4 can actually paint;
         hiding it on insert made slow/failed MP4 a blank navy stage. */
      root.classList.add('pf-no-native-video');
      var vsync=function(){try{
        if(Math.abs((vid.currentTime||0)-(audio.currentTime||0))>0.35)vid.currentTime=audio.currentTime||0;
        vid.playbackRate=audio.playbackRate||1;
        if(audio.paused){if(!vid.paused)vid.pause();}
        else if(vid.paused){var p=vid.play();if(p&&p.catch)p.catch(function(){});}
      }catch(e){}};
      ['play','pause','seeking','seeked','ratechange','loadedmetadata'].forEach(function(ev){audio.addEventListener(ev,vsync);});
      audio.addEventListener('timeupdate',vsync);
      var vidReady=false,vidBlobTried=false;
      function vidShow(){if(vidReady)return;vidReady=true;root.classList.add('pf-has-native-video');root.classList.remove('pf-no-native-video');vsync();}
      function vidBlob(){if(vidReady||vidBlobTried)return;vidBlobTried=true;
        /* Range-ignoring host can stall Safari/Air: blob is seekable. */
        fetch(mp4Url).then(function(r){if(!r.ok)throw new Error(r.status);return r.blob();})
        .then(function(b){vid.src=URL.createObjectURL(b);vid.load();})
        .catch(function(){root.classList.remove('pf-has-native-video');root.classList.add('pf-no-native-video');});}
      vid.addEventListener('loadeddata',vidShow);
      vid.addEventListener('canplay',vidShow);
      vid.addEventListener('error',vidBlob);
      setTimeout(function(){if(!vidReady&&vid.readyState<2)vidBlob();},8000);
    }
    if(!root.classList.contains('pf-has-native-video'))root.classList.add('pf-no-native-video');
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
    ['studio-loading-','studio-error-'].forEach(function(p){
      var n=document.getElementById(p+id);if(n)player.appendChild(n);
    });

    function curBeat(){var t=audio?audio.currentTime:0,c=0;beats.forEach(function(b,i){if(t>=b.t)c=i;});return c;}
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
      var fsB=pick(function(k){return k.getAttribute('aria-label')==='Fullscreen';});
      var spacer=pick(function(k){return k.classList&&k.classList.contains('playerbar-spacer');});
      [playB,backB,speedB,fwdB,timeS,spacer,muteB,fsB].forEach(function(k){if(k)row.appendChild(k);});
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
    menuItem('Playback speed',function(){if(typeof studioCycleSpeed==='function')studioCycleSpeed(id);});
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
      playItem.querySelector('span').textContent=(audio&&!audio.paused)?'Pause':'Play';
      
    }
    if(audio){
      audio.addEventListener('timeupdate',function(){window.__pfWatched=window.__pfWatched||{};beats.forEach(function(b,i){var lt=audio.__pfLastT||0;if(audio.currentTime>=b.t1-1&&audio.currentTime-lt<2&&lt>=b.t)window.__pfWatched[i]=true;});audio.__pfLastT=audio.currentTime;sync();});
      audio.addEventListener('play',function(){sync();showControls();});
      audio.addEventListener('pause',function(){sync();player.classList.remove('pfu-hide-controls');});
      audio.addEventListener('seeked',sync);
      audio.addEventListener('loadedmetadata',function(){rescaleBeats(id);beats=beatsOf(id);sync();});
    }
    sync();
    if(!location.hash){window.scrollTo(0,0);setTimeout(function(){window.scrollTo(0,0);},350);}
    setInterval(function(){canvas.querySelectorAll('.pf-sync-card,.pf-udemy-top,.pf-udemy-menu').forEach(function(n){n.remove();});document.body.classList.remove('pf-player-pilot10');},4000);
    [300,1000,2500].forEach(function(ms){setTimeout(function(){sync();},ms);});
  }
  function initAll(){
    document.querySelectorAll('.lesson-main .studio[id^="studio-"]').forEach(build);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initAll);
  else initAll();
  [500,1500,3500].forEach(function(ms){setTimeout(initAll,ms);});
})();




/* FINAL20261218DJ generic lesson player: single owner, stale FINAL layers deleted */
(function(){
'use strict';

/* NEW Lucide icons only (lucide.dev): sole icon owner for player/tabs/drawer */
var LUCIDE={
 play:'<path d="M6 4l14 8-14 8z"/>',pause:'<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
 'rotate-ccw':'<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
 'rotate-cw':'<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
 'volume-2':'<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
 'volume-x':'<path d="M11 5 6 9H2v6h4l5 4z"/><line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/>',
 maximize:'<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
 search:'<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
 'file-text':'<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
 captions:'<rect width="18" height="14" x="3" y="5" rx="2"/><path d="M7 15h4M15 15h2M7 11h2M13 11h4"/>',
 'notebook-pen':'<path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"/><path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><path d="M18.4 2.6a2.17 2.17 0 0 1 3 3L17 10l-4 1 1-4Z"/>',
 'chevron-left':'<path d="m15 18-6-6 6-6"/>','chevron-right':'<path d="m9 18 6-6-6-6"/>',
 x:'<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
 house:'<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
 'book-open':'<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
 'chart-no-axes-column':'<path d="M5 21v-6"/><path d="M12 21V3"/><path d="M19 21V9"/>',
 briefcase:'<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
 'circle-question-mark':'<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
 'log-out':'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
 'message-square':'<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
 minus:'<path d="M5 12h14"/>',plus:'<path d="M5 12h14"/><path d="M12 5v14"/>',
 'arrow-right':'<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
 'arrow-left':'<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
 'share-2':'<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/>'};
function lucide(name){return '<svg class="lucide lucide-'+name+'" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+LUCIDE[name]+'</svg>';}
function setIcon(el,name){if(el&&LUCIDE[name]){el.innerHTML=lucide(name);el.dataset.lucide=name;}}
function btn(cls,label,html){var b=document.createElement('button');b.type='button';b.className=cls;b.setAttribute('aria-label',label);b.title=label;b.innerHTML=html;return b;}
function splitSents(txt){var p=(txt||'').replace(/(\d)\.\s+(\d)/g,'$1.$2').replace(/(\d)\.(\d)/g,'$1\u0001$2');
 var m=p.match(/[^.!?]+[.!?]+["']?\s*/g)||[p];
 return m.map(function(x){return x.replace(/\u0001/g,'.');});}
function repairAmounts(scope){
 if(!scope)return;
 var walker=document.createTreeWalker(scope,NodeFilter.SHOW_TEXT);var nodes=[];
 while(walker.nextNode())nodes.push(walker.currentNode);
 nodes.forEach(function(n){
  var t=n.nodeValue;
  var t2=t.replace(/\b(EUR|USD|GBP|INR)\s*(\d+)\.\s+(\d)/g,'$1 $2.$3')
          .replace(/\b(pain|pacs|camt)\.\s+(\d)/gi,'$1.$2');
  if(t2!==t)n.nodeValue=t2;});}
function build(root){
 if(root.dataset.pfDj)return;
 var id=(root.id||'').replace(/^studio-/,'');
 var player=root.querySelector('.player');if(!player)return;
 /* sole player owner: lesson-body blocks never live inside player (ch72 variant) */
 Array.prototype.slice.call(player.children).forEach(function(el){
  if(el.classList.contains('studio-canvas')||el.classList.contains('playerbar')||
el.classList.contains('studio-loading')||
     el.classList.contains('studio-error')||el.tagName==='AUDIO')return;
  root.appendChild(el);});
 var barEl=player.querySelector('.playerbar');
 if(barEl&&barEl.parentElement!==player)player.appendChild(barEl);
 var audio=document.getElementById('studio-audio-'+id);
 if(audio)audio.preload='auto';
 /* single Close, fullscreen only */
 player.querySelectorAll('.pfu-close-fs,.pf-fs-close,.pf-dj-close').forEach(function(n){n.remove();});
 var close=btn('pf-dj-close','Close fullscreen',lucide('x')+'<span>Close</span>');
 close.addEventListener('click',function(ev){ev.stopPropagation();if(window.studioFullscreen)window.studioFullscreen(id);});
 player.appendChild(close);
 if(!player.parentElement.querySelector('.pf-fallback-link')){var fl=document.createElement('a');fl.className='pf-fallback-link';fl.href='/watch?lesson='+encodeURIComponent(id);fl.textContent='Fallback player';fl.style.cssText='display:inline-block;margin:8px 0;font-size:13px;color:#2563EB';player.insertAdjacentElement('afterend',fl);}
 /* control order like screenshot */
 var row=player.querySelector('.ctrl-row');if(!row)return;root.dataset.pfDj='1';
 var kids=Array.prototype.slice.call(row.children);
 function pick(pred){for(var i=0;i<kids.length;i++){if(pred(kids[i]))return kids[i];}return null;}
 var playB=pick(function(k){return k.id==='studio-play-'+id;});
 if(playB){var fresh=playB.cloneNode(true);fresh.removeAttribute('onclick');playB.replaceWith(fresh);playB=fresh;
  playB.addEventListener('click',function(ev){ev.stopPropagation();if(window.studioTogglePlay)window.studioTogglePlay(id);});}
 var muteB=pick(function(k){return k.id==='studio-mute-'+id;});
 var backB=pick(function(k){return (k.getAttribute('aria-label')||'').indexOf('Back 10')===0;});
 var fwdB=pick(function(k){return (k.getAttribute('aria-label')||'').indexOf('Forward 10')===0;});
 var timeS=pick(function(k){return k.classList&&k.classList.contains('ctrl-time');});
 var speedB=pick(function(k){return k.id==='studio-speedbtn-'+id;});
 var setW=pick(function(k){return k.classList&&k.classList.contains('ctrl-settings-wrap');});if(setW)setW.remove();
 player.querySelectorAll('.ctrl-popover,[id^="studio-settings-"]').forEach(function(n){n.remove();});
 var fsB=pick(function(k){return k.getAttribute('aria-label')==='Fullscreen';});
 var spacer=pick(function(k){return k.classList&&k.classList.contains('playerbar-spacer');});
 var trB=pick(function(k){return k.getAttribute('aria-label')==='Transcript';});if(trB)trB.remove();
 var ccB=pick(function(k){return k.getAttribute('aria-label')==='Course content';});if(ccB)ccB.remove();
 var capB=btn('ctrl-btn','Captions',lucide('captions'));
 capB.setAttribute('aria-pressed','false');
 capB.addEventListener('click',function(){var on=player.classList.toggle('pf-dj-cap-on');capB.setAttribute('aria-pressed',on?'true':'false');syncCaption();});
 player.querySelectorAll('.studio-caption').forEach(function(n){n.remove();});
 var djCap=document.createElement('div');djCap.className='pf-dj-caption';djCap.setAttribute('aria-live','polite');
 var djCapText=document.createElement('span');djCapText.className='pf-dj-caption-text';djCap.appendChild(djCapText);
 var capSize=11;try{capSize=Math.max(10,Math.min(14,parseInt(localStorage.getItem('pf-cap-size')||'11',10)||11));}catch(e){}
 djCap.style.fontSize=capSize+'px';
 [['minus','Decrease caption font size',-1],['plus','Increase caption font size',1]].forEach(function(cfg){
  var fb=btn('pf-dj-cap-size',cfg[1],lucide(cfg[0]));
  fb.addEventListener('click',function(ev){ev.stopPropagation();
   capSize=Math.max(10,Math.min(14,capSize+cfg[2]));djCap.style.fontSize=capSize+'px';
   try{localStorage.setItem('pf-cap-size',String(capSize));}catch(e){}});
  djCap.appendChild(fb);});
 player.appendChild(djCap);
 var trParas=[],ensureTranscript=null,djCapManual=false;
 function djTotal(){var st=window.PA_STUDIOS&&PA_STUDIOS[id];return st&&st.total?st.total:0;}
 ['wheel','touchmove'].forEach(function(e){djCap.addEventListener(e,function(){djCapManual=true;},{passive:true});});
 djCap.addEventListener('click',function(ev){ev.stopPropagation();}); /* sole paragraph timing map: caption + transcript share it.
    ensureTranscript is assigned in the tabs block and builds lazily:
    lock-first gating can delay core studioInit (PA_STUDIOS) past this
    build, which previously left transcript/captions permanently empty. */
 function syncCaption(){
  if(!player.classList.contains('pf-dj-cap-on')){if(djCapText.textContent)djCapText.textContent='';return;}
  if(!trParas.length&&ensureTranscript)ensureTranscript();
  var st=window.PA_STUDIOS&&PA_STUDIOS[id];if(!st||!audio)return;
  var v=(st.starts[st.scene]||0)+(audio.currentTime||0);
  var text='';
  /* current paragraph in full, same timing map as transcript highlight,
     driven only by audio.currentTime: play/pause/seek/speed stay in sync */
  if(trParas.length){
   var lastT1=parseFloat(trParas[trParas.length-1].dataset.t1)||0;
   var vv=(st.total&&lastT1)?v*lastT1/st.total:v;
   var idx=0;trParas.forEach(function(el,i){if(vv>=parseFloat(el.dataset.t0))idx=i;});
   text=(trParas[idx].textContent||'').replace(/^\s*\d+:\d{2}\s*/,'').replace(/\s+/g,' ').trim();
   var p0=parseFloat(trParas[idx].dataset.t0)||0,p1=parseFloat(trParas[idx].dataset.t1)||p0;
   djCap.dataset.pfParaFrac=(p1>p0)?Math.max(0,Math.min(1,(vv-p0)/(p1-p0))):0;
   djCap.dataset.pfParaIdx=idx;
  }else{
   var beats=(st.data&&st.data.scenes&&st.data.scenes[0]&&st.data.scenes[0].beats)||[];
   var beat=beats[0];beats.forEach(function(b){if(v>=(b.t0||0))beat=b;});
   if(beat)text=(beat.note||beat.title||'').replace(/\s+/g,' ').trim();
  }
  if(djCapText.textContent!==text){djCapText.textContent=text;djCapManual=false;}
  /* caption paragraph small + user-scrollable: auto-scroll inside the
     paragraph only until the learner scrolls it manually */
  var fr=parseFloat(djCap.dataset.pfParaFrac)||0;
  if(!djCapManual&&djCap.scrollHeight>djCap.clientHeight)djCap.scrollTop=(djCap.scrollHeight-djCap.clientHeight)*fr;
 }
 window.studioToggleCaptions=function(){capB.click();};
 if(audio)['timeupdate','seeked','seeking','play','pause','ended'].forEach(function(e){audio.addEventListener(e,syncCaption);});
 if(audio)audio.addEventListener('ratechange',syncCaption);
 /* PLAYER23: captions event-driven only, no interval owner. */
 [playB,backB,speedB,fwdB,timeS,spacer,muteB,capB,fsB].forEach(function(k){if(k)row.appendChild(k);});
 setIcon(backB,'rotate-ccw');setIcon(fwdB,'rotate-cw');setIcon(muteB,'volume-2');
 setIcon(fsB,'maximize');
 if(playB){var syncPlayIcon=function(){setIcon(playB,audio&&!audio.paused?'pause':'play');};
  if(audio)['play','pause','ended'].forEach(function(e){audio.addEventListener(e,syncPlayIcon);});syncPlayIcon();}
 if(muteB&&audio)audio.addEventListener('volumechange',function(){setIcon(muteB,audio.muted||audio.volume===0?'volume-x':'volume-2');});
 player.querySelectorAll('.pfu-side-arrow,.pfu-prev,.pfu-next').forEach(function(el){el.remove();});
 /* remove leftover duplicate/extra controls */
 Array.prototype.slice.call(row.children).forEach(function(k){
   if([playB,backB,speedB,fwdB,timeS,spacer,muteB,capB,fsB].indexOf(k)<0)k.remove();});
 /* note panel, local save */
 var tabs=root.querySelector('.pfu-tabs');
 var note=document.createElement('div');note.className='pf-dj-note';note.hidden=true;
 note.innerHTML='<label style="font-weight:700;display:block;margin-bottom:6px">Add a note</label><textarea aria-label="Lesson note" placeholder="Write a note for this lesson"></textarea>';
 if(tabs)tabs.insertAdjacentElement('afterend',note);
 var ta=note.querySelector('textarea'),key='pf-note-'+id;
 try{ta.value=localStorage.getItem(key)||'';}catch(e){}
 ta.addEventListener('input',function(){try{localStorage.setItem(key,ta.value);}catch(e){}});
 /* search button + panel over beats/transcript */
 if(tabs&&!tabs.querySelector('.pf-dj-search-btn')){
  var sb=btn('pf-dj-search-btn','Search lesson',lucide('search'));
  var panel=document.createElement('div');panel.className='pf-dj-search';panel.hidden=true;
  panel.innerHTML='<div class="pf-dj-search-head"><input type="search" aria-label="Search course content" placeholder="Search course content"><button type="button" class="pf-dj-search-go" aria-label="Search">'+lucide('search')+'</button><button type="button" class="pf-dj-search-close" aria-label="Close search">&times;</button></div><div class="pf-dj-search-start"><h2>Start a new search</h2><p>To find captions, lectures or resources</p></div><div class="pf-dj-search-results"></div>';
  tabs.insertBefore(sb,tabs.firstChild);tabs.insertAdjacentElement('afterend',panel);
  var inp=panel.querySelector('input'),out=panel.querySelector('.pf-dj-search-results');
  panel.querySelector('.pf-dj-search-close').addEventListener('click',function(){panel.hidden=true;var pn=root.querySelector('.pf-dj-panels');if(pn)pn.hidden=false;sb.classList.remove('pfu-tab-on');sb.focus();});
  panel.querySelector('.pf-dj-search-go').addEventListener('click',function(){inp.dispatchEvent(new Event('input',{bubbles:true}));inp.focus();});
  sb.addEventListener('click',function(ev){ev.stopPropagation();
   panel.hidden=false;var pn=root.querySelector('.pf-dj-panels');if(pn)pn.hidden=true;
   tabs.querySelectorAll('button').forEach(function(b){b.classList.remove('pfu-tab-on');});
   sb.classList.add('pfu-tab-on');
   var ty=tabs.getBoundingClientRect().top+window.scrollY-56;
   window.scrollTo({top:Math.max(0,ty),behavior:'smooth'});
   setTimeout(function(){inp.focus({preventScroll:true});},80);});
  inp.addEventListener('click',function(ev){ev.stopPropagation();});inp.addEventListener('keydown',function(ev){ev.stopPropagation();});
  inp.addEventListener('input',function(){
   var q=inp.value.trim().toLowerCase();out.innerHTML='';var startEl=panel.querySelector('.pf-dj-search-start');if(startEl)startEl.hidden=q.length>0;if(q.length<1)return;
   var st=window.PA_STUDIOS&&PA_STUDIOS[id],beats=(st&&st.data&&st.data.scenes&&st.data.scenes[0]&&st.data.scenes[0].beats)||[];
   var bare2=id.replace(/^studio-/,'');
   var tr=document.getElementById('studio-transcript-details-'+id);
   var full=tr?(tr.textContent||'').replace(/\s+/g,' ').replace(/^\s*Show transcript\s*/,'').trim():'';
   var items=[];
   beats.forEach(function(b){items.push({txt:((b.title||'')+' '+(b.note||'')).trim(),t:b.t0||0});});
   if(full){var sents=splitSents(full);
    sents.forEach(function(sent,i){items.push({txt:sent.trim(),t:st&&st.total?st.total*i/sents.length:0});});}
   var seen={};
   items.forEach(function(it){
    var low=it.txt.toLowerCase(),at=low.indexOf(q);
    if(at<0||seen[low.slice(0,80)])return;seen[low.slice(0,80)]=1;
    var r=document.createElement('button');r.type='button';r.className='pf-dj-search-result';
    var start=Math.max(0,at-45),snippet=it.txt.slice(start,start+150);
    var sat=snippet.toLowerCase().indexOf(q);
    r.appendChild(document.createTextNode(snippet.slice(0,sat)));
    var mk=document.createElement('mark');mk.textContent=snippet.slice(sat,sat+q.length);r.appendChild(mk);
    r.appendChild(document.createTextNode(snippet.slice(sat+q.length)));
    r.addEventListener('click',function(){panel.hidden=true;sb.classList.remove('pfu-tab-on');var pn=root.querySelector('.pf-dj-panels');if(pn)pn.hidden=false;
     if(window.studioSeekVirtual&&st&&st.total)window.studioSeekVirtual(id,Math.max(0,Math.min(999,it.t/st.total*1000)));
     var tb=[].slice.call(document.querySelectorAll('.pfu-tabs button')).filter(function(b){return b.textContent.trim()==='Transcript';})[0];if(tb)tb.click();});
    out.appendChild(r);});
   if(!out.children.length)out.innerHTML='<p class="pf-dj-search-none">No matches in this lesson</p>';
  });
 }
 /* tap canvas toggles play */
 var canvas=root.querySelector('.studio-canvas');
 if(canvas)canvas.addEventListener('click',function(ev){
  if(ev.target.closest('.playerbar,.pf-dj-close'))return;
  if(window.studioTogglePlay)window.studioTogglePlay(id);});
 /* NEW generic seek: sole owner. Modern Udemy bar, click/drag exact,
    hover never seeks, paused state preserved, timestamp from virtual time. */
 var prog=player.querySelector('.studio-progress');
 var slider=prog?prog.querySelector('input[type=range]'):null;
 if(prog&&slider){
  var freshS=slider.cloneNode(true);slider.replaceWith(freshS);slider=freshS;
  slider.removeAttribute('oninput');slider.removeAttribute('onchange');
  var dragging=false;
  function total(){var st=window.PA_STUDIOS&&PA_STUDIOS[id];return st&&st.total?st.total:0;}
  function virt(){var st=window.PA_STUDIOS&&PA_STUDIOS[id];
   if(!st||!audio)return 0;return (st.starts[st.scene]||0)+(audio.currentTime||0);}
  function paint(frac){
   frac=Math.max(0,Math.min(1,frac));
   slider.value=Math.round(frac*1000);
   slider.style.setProperty('--pfu-seek',(frac*100)+'%');
   prog.style.setProperty('--pfu-seek',(frac*100)+'%');}
  function fmtT(x){x=Math.max(0,Math.floor(x||0));return Math.floor(x/60)+':'+('0'+(x%60)).slice(-2);}
  function fmtTotal(x){x=Math.max(0,Math.round(x||0));return Math.floor(x/60)+':'+('0'+(x%60)).slice(-2);}
  function syncSeek(){if(!dragging&&total())paint(virt()/total());
   if(timeS&&total()){var label=fmtT(virt())+' / '+fmtTotal(total());
    if(timeS.textContent!==label)timeS.textContent=label;}}
  function fracAt(ev){var r=prog.getBoundingClientRect();
   return r.width?Math.max(0,Math.min(1,(ev.clientX-r.left)/r.width)):0;}
  var blobUrl=null,blobPromise=null;
  function ensureBlob(){
   if(blobUrl)return Promise.resolve(blobUrl);
   if(blobPromise)return blobPromise;
   var url=audio.currentSrc||audio.src;
   blobPromise=fetch(url).then(function(r){if(!r.ok)throw new Error(r.status);return r.blob();})
    .then(function(b){blobUrl=URL.createObjectURL(b);return blobUrl;});
   return blobPromise;}
  function commit(frac){
   var wasPaused=audio?audio.paused:true;
   paint(frac);
   function land(){
    if(window.studioSeekVirtual)window.studioSeekVirtual(id,Math.round(frac*1000));
    if(wasPaused&&audio){setTimeout(function(){if(!audio.paused)audio.pause();syncSeek();},400);
     setTimeout(function(){if(!audio.paused)audio.pause();syncSeek();},1000);}
    setTimeout(syncSeek,700);}
   if(!audio||/^blob:/.test(audio.currentSrc||'')){land();return;}
   /* audio host ignores Range: swap once to seekable blob, then land exact */
   ensureBlob().then(function(u){
    var rate=audio.playbackRate,muted=audio.muted;
    audio.src=u;audio.load();
    audio.addEventListener('loadedmetadata',function(){
     audio.playbackRate=rate;audio.muted=muted;land();},{once:true});
   }).catch(function(){land();});}
  prog.addEventListener('pointerdown',function(ev){
   ev.preventDefault();ev.stopPropagation();dragging=true;
   try{prog.setPointerCapture(ev.pointerId);}catch(e){}
   commit(fracAt(ev));});
  prog.addEventListener('pointermove',function(ev){
   if(!dragging||!(ev.buttons&1))return; /* hover never seeks */
   ev.preventDefault();paint(fracAt(ev));});
  function endDrag(ev){if(!dragging)return;dragging=false;
   if(ev&&typeof ev.clientX==='number')commit(fracAt(ev));}
  prog.addEventListener('pointerup',endDrag);
  prog.addEventListener('pointercancel',function(){dragging=false;syncSeek();});
  slider.addEventListener('keydown',function(ev){
   var step=ev.key==='ArrowRight'?0.01:ev.key==='ArrowLeft'?-0.01:0;
   if(step){ev.preventDefault();commit(Math.max(0,Math.min(1,(total()?virt()/total():0)+step)));}});
  if(audio)['timeupdate','seeked','loadedmetadata','play','pause'].forEach(function(e){
   audio.addEventListener(e,syncSeek);});
  syncSeek(); /* PLAYER23: seek event-driven only. */
 }
 /* PLAYER23: CSS is sole visual owner. No JS scene sizing/transform;
    table row window only, driven by audio events. */
 function rowWindow(){
  if(root.classList.contains('pf-has-native-video'))return;
  var vis=root.querySelector('.studio-scene-vis.active')||root.querySelector('.studio-scene-vis');if(!vis)return;
  var rows=[].slice.call(vis.querySelectorAll('table.explorer-table tbody tr'));if(rows.length<=5)return;
  var cur=rows.findIndex(function(r){return r.classList.contains('beat-current')||r.classList.contains('field-active')});
  if(cur<0)cur=0;
  var start=Math.max(0,Math.min(cur-2,rows.length-5));
  rows.forEach(function(r,i){r.classList.toggle('pf-row-window-hide',i<start||i>=start+5)});
 }
 if(audio)['timeupdate','seeked','loadedmetadata'].forEach(function(e){audio.addEventListener(e,rowWindow);});
 rowWindow();
 /* fullscreen button: sole owner, centred stage, one Close */
 if(fsB){var freshF=fsB.cloneNode(true);freshF.removeAttribute('onclick');
  fsB.replaceWith(freshF);fsB=freshF;
  fsB.addEventListener('click',function(ev){ev.stopPropagation();
   if(window.studioFullscreen)window.studioFullscreen(id);});}
 /* NEW centre back/play/forward: visible paused/tap/hover, hide 2s playing */
 var centre=document.createElement('div');centre.className='pf-dj-centre';
 function cbtn(label,html){var b=btn('pf-dj-cbtn',label,html);centre.appendChild(b);return b;}
 var cBack=cbtn('Back 10 seconds',lucide('rotate-ccw'));
 var cPlay=cbtn('Play lesson','<span class="pf-dj-ic-play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg></span><span class="pf-dj-ic-pause" style="display:none"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" fill="currentColor"/><rect x="14" y="5" width="4" height="14" fill="currentColor"/></svg></span>');
 var cFwd=cbtn('Forward 10 seconds',lucide('rotate-cw'));
 setIcon(cBack,'rotate-ccw');setIcon(cFwd,'rotate-cw');
 cPlay.querySelector('.pf-dj-ic-play').innerHTML=lucide('play');
 cPlay.querySelector('.pf-dj-ic-pause').innerHTML=lucide('pause');
 player.appendChild(centre);
 var centreTimer=null;
 function showCentre(){
  centre.classList.add('pf-dj-show');
  if(centreTimer)clearTimeout(centreTimer);
  if(audio&&!audio.paused)centreTimer=setTimeout(function(){
   if(audio&&!audio.paused)centre.classList.remove('pf-dj-show');},2000);}
 function syncCentre(){
  var playing=audio&&!audio.paused;
  cPlay.querySelector('.pf-dj-ic-play').style.display=playing?'none':'';
  cPlay.querySelector('.pf-dj-ic-pause').style.display=playing?'':'none';
  cPlay.setAttribute('aria-label',playing?'Pause lesson':'Play lesson');
  if(!playing)centre.classList.add('pf-dj-show');}
 cPlay.addEventListener('click',function(ev){ev.stopPropagation();
  if(window.studioTogglePlay)window.studioTogglePlay(id);showCentre();setTimeout(syncCentre,120);});
 cBack.addEventListener('click',function(ev){ev.stopPropagation();
  if(window.studioSkip)window.studioSkip(id,-10);showCentre();});
 cFwd.addEventListener('click',function(ev){ev.stopPropagation();
  if(window.studioSkip)window.studioSkip(id,10);showCentre();});
 player.addEventListener('mousemove',showCentre);
 player.addEventListener('touchstart',showCentre,{passive:true});
 if(audio)['play','pause','ended'].forEach(function(e){
  audio.addEventListener(e,function(){syncCentre();showCentre();});});
 syncCentre();showCentre();
 /* Full lesson text (all scenes) removed everywhere: duplicate block deleted, Transcript tab remains */
 root.querySelectorAll('details.studio-transcript:not([id^="studio-transcript-details-"]),[id^="studio-transcript-full-"]').forEach(function(el){
  var d=el.closest('details')||el;d.remove();});
 root.querySelectorAll('summary').forEach(function(el){
  if(/^\s*Full lesson text\s*\(all scenes\)\s*$/.test(el.textContent||'')){
   var d=el.closest('details');if(d)d.remove();}});
 /* NEW tab panels: one panel only, correct content replaces below tabs */
 if(tabs){
  var panels=document.createElement('div');panels.className='pf-dj-panels';
  tabs.insertAdjacentElement('afterend',panels);var sp=root.querySelector('.pf-dj-search');if(sp)panels.insertAdjacentElement('beforebegin',sp);
  var bare=id.replace(/^studio-/,'');
  var sources=document.getElementById('pf-sources-'+bare)||document.getElementById('pf-sources-'+id);
  var transcript=document.getElementById('studio-transcript-details-'+id);
  var overview=root.querySelector('.pfu-overview');
  note.hidden=false;
  /* Course content: tab after Overview on mobile and desktop, AND
     right pane kept on desktop. Tab list is a clone with seek clicks;
     sidebar original stays untouched. */
  var course=document.createElement('div');course.className='pf-dj-course';
  var side0=document.querySelector('.pfu-sidebar');
  var coursePairs=[];
  if(side0){
   side0.querySelectorAll('.pfu-beat').forEach(function(b){
    var c=b.cloneNode(true);
    c.addEventListener('click',function(){
     var t=parseFloat(b.dataset.t)||0;
     if(window.studioSeekVirtual&&djTotal())window.studioSeekVirtual(id,Math.max(0,Math.min(999,t/djTotal()*1000)));
     if(audio&&audio.paused){var pp=audio.play();if(pp&&pp.catch)pp.catch(function(){});}});
    course.appendChild(c);coursePairs.push([b,c]);});}
  /* Tab clones mirror right pane live: completed checkboxes and the
     current-point highlight. Core sync() only updates sidebar beats,
     so without this the tab stayed unchecked/unhighlighted. */
  function syncCourse(){
   coursePairs.forEach(function(p){
    var on=p[0].classList.contains('pfu-active');
    if(p[1].classList.contains('pfu-active')!==on)p[1].classList.toggle('pfu-active',on);
    var sc=p[0].querySelector('input'),cc=p[1].querySelector('input');
    if(sc&&cc&&cc.checked!==sc.checked)cc.checked=sc.checked;});}
  syncCourse();setInterval(syncCourse,250);
  if(audio)['timeupdate','seeked','play','pause','ended'].forEach(function(e){audio.addEventListener(e,syncCourse);});
  document.querySelectorAll('.pfu-menu button').forEach(function(b){
   if((b.textContent||'').trim()==='Course content')b.remove();});
  var ccTab=btn('','','Course content');ccTab.removeAttribute('aria-label');ccTab.removeAttribute('title');
  var ovTab=[].slice.call(tabs.querySelectorAll('button')).filter(function(b){return b.textContent.trim()==='Overview';})[0];
  if(ovTab)ovTab.insertAdjacentElement('afterend',ccTab);else tabs.appendChild(ccTab);
  var panelMap={Overview:overview,'Course content':course,Transcript:transcript,Notes:note,Resources:sources};
  Object.keys(panelMap).forEach(function(k){
   var el=panelMap[k];if(!el)return;
   el.classList.add('pf-dj-panel');el.dataset.pfPanel=k;
   if(k==='Transcript'&&el.tagName==='DETAILS')el.open=true;
   panels.appendChild(el);});
  /* NEW: every other lesson-body section moves into exactly one panel,
     so tabs truly replace content and nothing duplicates below. */
  var main=root.closest('.lesson-main');
  /* Lesson text cards: right column section after course content only.
     Resources keeps resources + Continue only. */
  var sidebar=document.querySelector('.pfu-sidebar');
  var rightText=null;
  if(sidebar){
   rightText=sidebar.querySelector('.pf-dj-lesson-text');
   if(!rightText){rightText=document.createElement('section');
    rightText.className='pf-dj-lesson-text';
    rightText.setAttribute('aria-label','Lesson text');
    sidebar.appendChild(rightText);}}
  if(main&&overview){
   var extras=[];
   main.querySelectorAll('.learn-card,.transcript-card,.flow-embed,.pf-section-header,.lesson-feedback,.chips').forEach(function(el){
    if(!panels.contains(el)&&!player.contains(el))extras.push(el);});
   extras.forEach(function(el){
    if(rightText&&rightText.contains(el))return;
    var head=(el.textContent||'').trim().slice(0,40);
    var target=overview;
    if(el.classList.contains('transcript-card'))target=transcript||overview;
    else if(/^(Sources|Next lesson|Resources)/.test(head))target=sources||overview;
    if(el.classList.contains('pf-section-header')){
     var nxt=el.nextElementSibling;
     if(/^(Sources|Next lesson)/.test(head)&&sources){sources.appendChild(el);if(nxt&&nxt.classList.contains('pf-card'))sources.appendChild(nxt);return;}
     if(/^(Real-World Example|What you have learnt)/.test(head)&&rightText){
      if(rightText.contains(el))return;
      rightText.appendChild(el);
      if(nxt&&nxt.classList.contains('pf-card'))rightText.appendChild(nxt);
      return;}
    }
    if(target&&!target.contains(el))target.appendChild(el);
   });
   /* transcript card wrapper: keep only transcript + completion inside */
   if(transcript&&transcript.parentElement&&transcript.parentElement.classList.contains('transcript-card')){
    var card=transcript.parentElement;
    if(!panels.contains(card))transcript.appendChild(card);
   }
  }
  /* NEW leftover sweep: nothing lesson-body remains outside panels,
     so no block repeats in every tab. Save note lives in Notes only. */
  Array.prototype.slice.call(root.children).forEach(function(el){
   if(el===player||el===tabs||el===panels||el.tagName==='SCRIPT')return;
   if(el.classList.contains('pf-dj-search'))return;
   if(el.classList.contains('fw-card')&&overview){overview.appendChild(el);return;}
   if(el.classList.contains('dive-deeper')&&rightText){rightText.appendChild(el);return;}
   if(el.classList.contains('upnext')&&sources){sources.appendChild(el);return;}
   el.remove();});
  /* Stale sweep deleted: it sent every remaining lesson pf-card to
     Resources. Remaining lesson text goes right column; the duplicate
     Listen pf-player-card is stale and removed. */
  if(main)main.querySelectorAll('.pf-card').forEach(function(el){
   if(panels.contains(el)||player.contains(el))return;
   if(rightText&&rightText.contains(el))return;
   if(el.classList.contains('pf-player-card')){el.remove();return;}
   if(rightText)rightText.appendChild(el);});
  if(rightText&&overview)overview.querySelectorAll('.lesson-feedback').forEach(function(el){
   if(!rightText.contains(el))rightText.appendChild(el);});
  if(sources)sources.querySelectorAll(':scope > .pf-player-card').forEach(function(el){el.remove();});
  var saveBtn=btn('pf-dj-save-note','Save note','Save note');
  var savedMsg=document.createElement('span');savedMsg.className='pf-dj-note-saved';
  saveBtn.addEventListener('click',function(){
   try{localStorage.setItem(key,ta.value);}catch(e){}
   savedMsg.textContent='Saved';setTimeout(function(){savedMsg.textContent='';},2500);});
  note.appendChild(saveBtn);note.appendChild(savedMsg);
  /* search only in tabs search place: remove other search entries */
  document.querySelectorAll('#pfDrawer a,.pf-tabbar a').forEach(function(el){
   if((el.textContent||'').trim()==='Search')el.remove();});
  document.querySelectorAll('.pfu-sidebar a').forEach(function(el){
   if((el.textContent||'').trim()==='Resources')el.remove();});
  function showPanel(name){
   var sp2=root.querySelector('.pf-dj-search');if(sp2)sp2.hidden=true;
   panels.hidden=false;
   var sb2=tabs.querySelector('.pf-dj-search-btn');if(sb2)sb2.classList.remove('pfu-tab-on');
   panels.querySelectorAll('.pf-dj-panel').forEach(function(el){
    el.hidden=el.dataset.pfPanel!==name;});
   tabs.querySelectorAll('button').forEach(function(b){
    if(panelMap[b.textContent.trim()])b.classList.toggle('pfu-tab-on',b.textContent.trim()===name);});
  }
  Array.prototype.slice.call(tabs.querySelectorAll('button')).forEach(function(b){
   var name=b.textContent.trim();if(!panelMap[name])return;
   var fresh=b.cloneNode(true);b.replaceWith(fresh);
   fresh.addEventListener('click',function(){showPanel(name);});});
  /* Transcript sync: current paragraph highlighted and scrolled to the
     top of the panel (just below player/tabs) on every control change. */
  var trLines=[],trOpen=false,lastLine=-1,lastPara=-1;
  var trFollow=true,trProgrammatic=false,trReturn=null;
  if(transcript){
   var trBar=document.createElement('div');trBar.className='pf-dj-tr-bar';
   trBar.innerHTML='<span class="pf-dj-tr-handle" aria-hidden="true"></span><span class="pf-dj-tr-title">Transcript</span>';
   var trExpand=btn('pf-dj-tr-expand','Expand transcript','Expand');
   trExpand.setAttribute('aria-expanded','false');
   trExpand.addEventListener('click',function(){
    var on=transcript.classList.toggle('pf-dj-tr-expanded');
    trExpand.textContent=on?'Collapse':'Expand';
    trExpand.setAttribute('aria-expanded',on?'true':'false');
    if(trFollow)syncTranscript(true);});
   trBar.appendChild(trExpand);
   transcript.insertBefore(trBar,transcript.firstChild);
   trReturn=btn('pf-dj-tr-return','Return to current line','Return to current line');
   trReturn.hidden=true;
   trReturn.addEventListener('click',function(){trFollow=true;trReturn.hidden=true;syncTranscript(true);});
   transcript.appendChild(trReturn);
   ['wheel','touchmove'].forEach(function(e){
    transcript.addEventListener(e,function(){if(trOpen&&!trProgrammatic){trFollow=false;if(trReturn)trReturn.hidden=false;}},{passive:true});});
   /* swipe down on the sheet handle closes transcript (bottom sheet) */
   var swipeY=null;
   trBar.addEventListener('touchstart',function(ev){swipeY=ev.touches[0].clientY;},{passive:true});
   trBar.addEventListener('touchend',function(ev){
    if(swipeY===null)return;
    var dy=ev.changedTouches[0].clientY-swipeY;swipeY=null;
    if(dy>60)showPanel('Overview');},{passive:true});
  }
  ensureTranscript=function(){
   if(!transcript||trParas.length)return;
   var st=window.PA_STUDIOS&&PA_STUDIOS[id];
   var beats=(st&&st.data&&st.data.scenes&&st.data.scenes[0]&&st.data.scenes[0].beats)||[];
   if(!beats.length)return;
   var host=transcript.querySelector('.transcript')||transcript;
   host.classList.add('pf-dj-tr-host');
   var scene=(st.data&&st.data.scenes&&st.data.scenes[0])||{};
   var full=((scene.transcript||host.textContent||'')+'').replace(/\s+/g,' ').trim();
   host.innerHTML='';
   /* anchor each beat in full transcript, sentences timed within beat.
      Normalised anchor (case/punct/currency) so notes that differ in
      symbols still anchor; census 881 lessons/5113 beats. */
   function normMap(txt){var n='',map=[];for(var i=0;i<txt.length;i++){var c=txt[i].toLowerCase();
     if(/[a-z0-9]/.test(c)){n+=c;map.push(i);}else if(n&&n[n.length-1]!==' '){n+=' ';map.push(i);}}
    return{n:n,map:map};}
   var nm=normMap(full);
   var starts=[],searchFrom=0,normFrom=0;
   beats.forEach(function(b){
    var probe=(b.note||'').trim().slice(0,40);
    var at=probe?full.indexOf(probe,searchFrom):-1;
    if(at<0&&probe){var np=normMap(probe).n.trim();var na=np?nm.n.indexOf(np,normFrom):-1;
     if(na>=0)at=nm.map[na];}
    if(at<searchFrom)at=-1;
    starts.push(at>=0?at:searchFrom);
    if(at>=0){searchFrom=at+probe.length;
     while(normFrom<nm.map.length&&nm.map[normFrom]<searchFrom)normFrom++;}});
   beats.forEach(function(b,bi){
    var seg=full.slice(starts[bi],bi+1<beats.length?starts[bi+1]:full.length).trim();
    if(!seg)seg=(b.note||'').trim();
    if(!seg)return;
    var sents=splitSents(seg);
    var totalChars=sents.reduce(function(a,x){return a+x.length;},0)||1;
    var cursor=b.t0||0,span=(b.t1||b.t0||0)-(b.t0||0);
    if(!(span>0))span=1; /* bad-span last beats census: 2 */
    var para=document.createElement('p');
    para.className='pf-dj-tr-para';
    para.dataset.t0=cursor;para.dataset.t1=cursor+span;
    var ts=document.createElement('button');ts.type='button';ts.className='pf-dj-tr-ts';
    var tsec=Math.max(0,Math.round(cursor));
    ts.textContent=Math.floor(tsec/60)+':'+('0'+(tsec%60)).slice(-2);
    ts.setAttribute('aria-label','Seek to '+ts.textContent);
    (function(at){ts.addEventListener('click',function(){
      trFollow=true;if(trReturn)trReturn.hidden=true;
      if(window.studioSeekVirtual&&djTotal())window.studioSeekVirtual(id,Math.round(at/djTotal()*1000));
      setTimeout(function(){syncTranscript(true);},350);});})(cursor);
    para.appendChild(ts);
    host.appendChild(para);trParas.push(para);
    sents.forEach(function(sent){
     var dur=span*sent.length/totalChars;
     var el=document.createElement('span');
     el.className='pf-dj-tr-line';
     /* word timing map: each word timed by char share of its sentence,
        driven only by audio.currentTime in syncTranscript */
     var words=sent.trim().split(/\s+/),wTotal=words.join(' ').length||1,wCur=cursor;
     words.forEach(function(w,wi){
      var wDur=dur*(w.length+(wi<words.length-1?1:0))/wTotal;
      var we=document.createElement('span');we.className='pf-dj-tr-word';
      we.textContent=w;we.dataset.t0=wCur;we.dataset.t1=wCur+wDur;
      el.appendChild(we);el.appendChild(document.createTextNode(' '));wCur+=wDur;});
     el.dataset.t0=cursor;el.dataset.t1=cursor+dur;
     (function(at){el.addEventListener('click',function(){
      trFollow=true;if(trReturn)trReturn.hidden=true;
      if(window.studioSeekVirtual&&djTotal())window.studioSeekVirtual(id,Math.round(at/djTotal()*1000));
      setTimeout(function(){syncTranscript(true);},350);});})(cursor);
     para.appendChild(el);trLines.push(el);cursor+=dur;});
   });
   if(trParas.length){lastPara=-1;lastLine=-1;syncCaption();}
  };
  ensureTranscript();
  function syncTranscript(force){
   if(!trLines.length&&ensureTranscript)ensureTranscript();
   if(!trLines.length)return;
   var st=window.PA_STUDIOS&&PA_STUDIOS[id];if(!st||!audio)return;
   var v=(st.starts[st.scene]||0)+(audio.currentTime||0);
   var lastT1=parseFloat(trLines[trLines.length-1].dataset.t1)||0;
   if(st.total&&lastT1)v=v*lastT1/st.total; /* beat clock -> audio clock */
   var idx=0;
   trLines.forEach(function(el,i){if(v>=parseFloat(el.dataset.t0))idx=i;});
   if(idx!==lastLine){
    trLines.forEach(function(el,i){el.classList.toggle('pf-dj-tr-on',i===idx);});
    lastLine=idx;
    transcript.dataset.pfTrIdx=idx;
   }
   var pIdx=0;
   trParas.forEach(function(el,i){if(v>=parseFloat(el.dataset.t0))pIdx=i;});
   var paraChanged=pIdx!==lastPara;
   if(paraChanged){
    trParas.forEach(function(el,i){el.classList.toggle('pf-dj-tr-para-on',i===pIdx);});
    lastPara=pIdx;
    transcript.dataset.pfParaIdx=pIdx;
   }
   var words=trLines[idx]?trLines[idx].querySelectorAll('.pf-dj-tr-word'):[];
   var wIdx=-1;words.forEach(function(w,i){if(v>=parseFloat(w.dataset.t0))wIdx=i;});
   if(wIdx!==syncTranscript._w||idx!==syncTranscript._l){
    root.querySelectorAll('.pf-dj-word-on').forEach(function(w){w.classList.remove('pf-dj-word-on');});
    if(words[wIdx])words[wIdx].classList.add('pf-dj-word-on');
    syncTranscript._w=wIdx;syncTranscript._l=idx;
    transcript.dataset.pfWordIdx=wIdx;
   }
   if(!trOpen)return;
   var para=trParas[pIdx];if(!para)return;
   /* Hybrid follow (ChatGPT learning-platform pattern): auto-scroll
      current paragraph to panel top only while following. Manual
      scroll pauses follow and shows Return to current line; playback
      and reading positions may differ. Seek/click-seek/Return resume. */
   if(force)trFollow=true;
   if(trReturn)trReturn.hidden=trFollow;
   if(!trFollow)return;
   var off0=para.getBoundingClientRect().top-transcript.getBoundingClientRect().top;
   if(force||paraChanged||off0<0||off0>70){
    var off=off0;
    var target=transcript.scrollTop+off-46;
    trProgrammatic=true;
    transcript.scrollTop=Math.max(0,target);
    setTimeout(function(){trProgrammatic=false;},120);}
  }
  var origShow=showPanel;
  showPanel=function(name){origShow(name);trOpen=(name==='Transcript');
   if(trOpen){lastPara=-1;requestAnimationFrame(function(){syncTranscript(true);});
    setTimeout(function(){syncTranscript(true);},80);
    setTimeout(function(){syncTranscript(true);},350);}};
  if(audio)['timeupdate','play','pause','ratechange','ended'].forEach(function(e){
   audio.addEventListener(e,function(){syncTranscript(false);});});
  if(audio)['seeked','seeking'].forEach(function(e){
   audio.addEventListener(e,function(){syncTranscript(true);});});
  setInterval(function(){syncTranscript(false);},100);
  /* amount repair: decimal splits + truncated scene table cells */
  repairAmounts(root);
  (function(){
   var st=window.PA_STUDIOS&&PA_STUDIOS[id];
   var beats=(st&&st.data&&st.data.scenes&&st.data.scenes[0]&&st.data.scenes[0].beats)||[];
   root.querySelectorAll('.studio-scene-vis tr[data-beat]').forEach(function(tr){
    var b=beats[parseInt(tr.dataset.beat,10)];if(!b||!b.note)return;
    var cells=tr.querySelectorAll('td');if(cells.length<2)return;
    var cell=cells[1],txt=(cell.textContent||'').trim();
    if(/(EUR|USD|GBP)\s*\d+\.$/.test(txt)||txt.length<40){
     var first=splitSents(b.note.trim())[0];
     if(first&&first.length>txt.length)cell.textContent=first.trim();}});
   /* truncated amount in beat note itself: restore full amount named
      elsewhere in the same lesson (e.g. EUR 1. -> EUR 1.2 million) */
   var full=((main||root).textContent||'').match(/\b(EUR|USD|GBP)\s+(\d+)\.(\d+)\s+million\b/);
   if(full){
    var walker=document.createTreeWalker(main||root,NodeFilter.SHOW_TEXT);var n;
    var re=new RegExp('\\b'+full[1]+'\\s+'+full[2]+'(?:\\.(?!\\d)|(?![\\d.,]))','g');
    while((n=walker.nextNode())){
     var v=n.nodeValue.replace(re,full[1]+' '+full[2]+'.'+full[3]+' million');
     if(v!==n.nodeValue)n.nodeValue=v;}}
   repairAmounts(root);
  })();
  /* narration length: meta always matches actual player total */
  function syncMeta(){
   var st=window.PA_STUDIOS&&PA_STUDIOS[id];if(!st||!st.total)return;
   var t=Math.round(st.total),label=Math.floor(t/60)+':'+('0'+(t%60)).slice(-2);
   document.querySelectorAll('.pfu-overview,.lesson-meta-line').forEach(function(el){
    var walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);var n,prev='';
    while((n=walker.nextNode())){
     var v=n.nodeValue.replace(/About \d+:\d+/,'About '+label)
       .replace(/Narration: \d+:\d+/,'Narration: '+label);
     if(/Narration:\s*$/.test(prev))v=v.replace(/\d+:\d+/,label);
     if(v!==n.nodeValue)n.nodeValue=v;
     prev=n.nodeValue;}});
  }
  syncMeta();setInterval(syncMeta,1500);
  /* Continue button in tab area + right sidebar; remove Go to next item */
  (function(){
   var nextHref=null;
   document.querySelectorAll('a,button').forEach(function(el){
    if(/go to next item/i.test(el.textContent||'')){
     if(el.tagName==='A'&&el.getAttribute('href'))nextHref=el.getAttribute('href');
     var oc=el.getAttribute('onclick')||'';
     var m=oc.match(/goLesson(?:Auto)?\('([^']+)'\)/);
     if(m)nextHref=m[1];
     el.remove();}});
   if(!nextHref&&sources){
    var links=[].slice.call(sources.querySelectorAll('a[href*="/lessons/"],a[href*="lessons/"]'));
    var cur=location.pathname.replace(/\/$/,'');
    var cand=links.filter(function(a){return a.pathname.replace(/\/$/,'')!==cur;});
    if(cand.length)nextHref=cand[cand.length-1].getAttribute('href');}
   if(!nextHref){
    var side=document.querySelector('.pfu-sidebar');
    if(side){var sl=[].slice.call(side.querySelectorAll('a[href*="lessons/"]'));
     var idx=sl.findIndex(function(a){return a.pathname.replace(/\.html$/,'').replace(/\/$/,'')===location.pathname.replace(/\.html$/,'').replace(/\/$/,'');});
     if(idx>=0&&sl[idx+1])nextHref=sl[idx+1].getAttribute('href');}}
   var prevHref=null;
   document.querySelectorAll('a,button').forEach(function(el){
    if(/previous lesson/i.test(el.textContent||'')){
     var oc=el.getAttribute('onclick')||'';
     var m=oc.match(/goLesson(?:Auto)?\('([^']+)'\)/);
     if(m)prevHref=m[1];
     else if(el.tagName==='A'&&el.getAttribute('href'))prevHref=el.getAttribute('href');
     el.remove();}});
   if(!nextHref&&!prevHref)return;
   function nextBtn(cls){var b=btn(cls,'Continue to next lesson','<span>Continue</span>'+lucide('arrow-right'));
    b.addEventListener('click',function(){location.href=nextHref;});return b;}
   function backBtn(cls){var b=btn(cls,'Back to previous lesson',lucide('arrow-left')+'<span>Back</span>');
    b.addEventListener('click',function(){location.href=prevHref;});return b;}
   if(sources)sources.querySelectorAll('h2,h3,h4,p,span,a').forEach(function(el){
    if(el.children.length===0&&/^Next lesson$/i.test((el.textContent||'').trim()))el.textContent='Continue';});
   var ctrlRow=player.querySelector('.ctrl-row');
   if(ctrlRow){
    if(prevHref){var bb=btn('ctrl-btn pf-dj-back','Back to previous lesson',lucide('arrow-left'));
     bb.addEventListener('click',function(ev){ev.stopPropagation();location.href=prevHref;});ctrlRow.appendChild(bb);}
    if(nextHref){var nb=btn('ctrl-btn pf-dj-next','Continue to next lesson',lucide('arrow-right'));
     nb.addEventListener('click',function(ev){ev.stopPropagation();location.href=nextHref;});ctrlRow.appendChild(nb);}}
   var sidebar=document.querySelector('.pfu-sidebar');
   if(sidebar&&!sidebar.querySelector('.pf-dj-next-side')){
    var nav=document.createElement('div');nav.className='pf-dj-nav-row';
    if(prevHref)nav.appendChild(backBtn('pf-dj-back-side'));
    if(nextHref)nav.appendChild(nextBtn('pf-dj-next-side'));
    sidebar.insertBefore(nav,sidebar.firstChild);}
  })();
  /* Module position: short small pill, Inter, dark on light */
  document.querySelectorAll('.pf-book-position').forEach(function(el){
   var t=(el.textContent||'').replace(/\s+/g,' ');
   var m=t.match(/Module\s+(\d+)\s+of\s+(\d+)/),l=t.match(/Lesson\s+(\d+)\s+of\s+(\d+)/),pos=t.match(/Position\s+(\d+)\s+of\s+(\d+)/);
   if(!m)return;
   el.className='pf-dj-module-pill';
   el.textContent='Module '+m[1]+'/'+m[2]+(l?' \u00b7 Lesson '+l[1]+'/'+l[2]:'')+(pos?' \u00b7 '+pos[1]+'/'+pos[2]:'');
   el.setAttribute('aria-label',t.trim());});
  /* Unified PTH logo in lesson header (sole owner) */
  document.querySelectorAll('.pfu-brand').forEach(function(b){
   b.querySelectorAll('.pfu-premium-pill').forEach(function(x){x.remove();});
   b.innerHTML='<span class="pf-logo-mark" aria-label="Payments Training Hub"><svg viewBox="0 0 1024 1024" aria-hidden="true"><circle cx="512" cy="512" r="504" fill="#0B1B30"/><polygon points="512,360 350,300 190,330 190,700 350,665 512,720" fill="#E8C66A"/><polygon points="512,360 674,300 834,330 834,700 674,665 512,720" fill="#F5D682"/><path d="M512 360v360" stroke="#0B1B30" stroke-width="18"/><path d="M250 420l200-35M250 500l200-35M250 580l200-35M574 385l200 35M574 465l200 35M574 545l200 35" stroke="#0B1B30" stroke-width="16"/><polygon points="512,150 585,260 540,260 540,390 484,390 484,260 439,260" fill="#E8C66A"/></svg></span>';
   b.setAttribute('aria-label','Payments Training Hub home');b.title='Home';if(!b.getAttribute('href'))b.setAttribute('href','../');});
  /* Lesson header: chapter number + name, then lesson title (ch1s5 style) */
  (function(){
   var tt=document.querySelector('.pfu-top-title');if(!tt)return;
   var mod=null;
   document.querySelectorAll('.lesson-main a[href*="chapters/"]').forEach(function(a){
    var t=(a.textContent||'').replace(/\s+/g,' ').trim();
    if(/^Module\s+\d+\s*:/.test(t)&&!mod)mod=t;});
   var h1=document.querySelector('.lesson-main h1');
   var title=h1?(h1.textContent||'').trim():'';
   if(mod)tt.textContent=mod+(title?' \u00b7 '+title:'');
   tt.title=tt.textContent;})();
  showPanel('Overview');
  window.studioOpenTranscript=function(){showPanel('Transcript');};
 }
 /* speed label sync */
 if(audio&&speedB)audio.addEventListener('ratechange',function(){speedB.textContent=(audio.playbackRate||1)+'x';});
 /* fullscreen exit: seek bar stays bottom, scene/time preserved */
 function syncFsClass(){
  var on=document.fullscreenElement===player||player.classList.contains('pf-pseudo-fullscreen');
  document.body.classList.toggle('pf-dj-fs',!!on);}
 document.addEventListener('fullscreenchange',function(){syncFsClass();
  setTimeout(function(){window.dispatchEvent(new Event('resize'));},60);});
 new MutationObserver(syncFsClass).observe(player,{attributes:true,attributeFilter:['class']});
 syncFsClass();
}
function init(){document.querySelectorAll('.lesson-main .studio[id^="studio-"]').forEach(build);if(!document.body.classList.contains('pf-player-ready')){document.body.classList.add('pf-player-ready');if(!window.location.hash){try{window.scrollTo(0,0);}catch(e){}}}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(init,50);});
else setTimeout(init,50);
[600,1600].forEach(function(ms){setTimeout(init,ms);});

/* NEW drawer cleanup: one Sign out, no Hide, full-height panel, no overlaps */
(function(){
 function clean(){
  var d=document.getElementById('pfDrawer');if(!d)return;
  d.querySelectorAll('button,a').forEach(function(el){
   if((el.textContent||'').trim()==='Hide')el.remove();});
  var outs=[];
  d.querySelectorAll('button,a').forEach(function(el){
   if((el.textContent||'').trim()==='Sign out')outs.push(el);});
  outs.slice(1).forEach(function(el){
   var row=el.closest('.pf-drawer-row')||el;row.remove();});
  d.querySelectorAll('a,button').forEach(function(el){if((el.textContent||'').trim()==='Search')el.remove();});
  var map={'Home':'house','Learn':'book-open','Reference Library':'book-open','My Progress':'chart-no-axes-column','Progress':'chart-no-axes-column','My Purchases':'briefcase','Payment Cases':'briefcase','Help & Support':'circle-question-mark','Sign out':'log-out','Search':'search','Need help?':'message-square'};
  d.querySelectorAll('button,a').forEach(function(el){
   var t=(el.textContent||'').trim();var name=map[t];if(!name)return;
   var slot=el.querySelector('svg,span,i');if(slot&&slot.tagName!=='SPAN')slot.outerHTML=lucide(name);
   else if(!el.querySelector('svg'))el.insertAdjacentHTML('afterbegin',lucide(name));});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',clean);
 else clean();
 [600,1600,3000].forEach(function(ms){setTimeout(clean,ms);});
})();
})();
