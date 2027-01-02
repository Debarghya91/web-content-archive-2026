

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
var AUDIO_FALLBACK_HOST = '';
var AUDIO_LOAD_TIMEOUT_MS = 8000;
/* Player79 cache burst (21 Dec 2026, after S2): one version appended
   to every player media URL so desktop Chrome cannot reuse stale
   MP4/MP3 files. Bump this together with the HTML ?v= cache. */
var MEDIA_CACHE_BUST = '20261227sanity1';
function studioCacheBust(url){
  if(!url || url.indexOf('?') !== -1) return url;
  return url + '?v=' + MEDIA_CACHE_BUST;
}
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
            total: 0, starts: [], doneScenes: {}, seenStages: {},
            wantAutoplay: true,
            audioProgressAt: 0, audioLoadKicked: false, pendingSeek: null,
            embedded: root.classList.contains('pth-embedded-voice')};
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
  audio.addEventListener('timeupdate', function(){ if(!audio.paused) st.audioAdvancedAt = Date.now(); studioRefresh(sampleId); });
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
  audio.addEventListener('pause', function(){ studioSetPlayLabel(sampleId); });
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
    if(st.userStarted && st.audioAdvancedAt) return; /* never interrupt user-started MP3 */
    studioAudioFailed(sampleId);
  });
  audio.addEventListener('loadeddata', function(){ st.ready=true; studioAudioLoaded(sampleId); });
  audio.addEventListener('canplay', function(){ st.ready=true; studioAudioLoaded(sampleId); });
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
  /* One seek owner (30 Dec 2026): seeked only re-syncs display.
     No handler re-applies a seek: re-applying in seeked/canplay/
     loadedmetadata kept re-seeking and stalled MP3 playback about
     a second after Play. loadedmetadata applies a stored target
     exactly once (metadata was not ready when seek was committed)
     and clears it before touching currentTime. */
  audio.addEventListener('seeked', function(){ studioRefresh(sampleId); });
  audio.addEventListener('loadedmetadata', function(){ studioApplyPendingSeek(sampleId); });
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
  if(player && !pfLessonPlayer){
    player.addEventListener('mousemove', showControls);
    player.addEventListener('mouseenter', showControls);
    player.addEventListener('click', showControls);
    player.addEventListener('mouseleave', function(){
      if(hideTimer){ clearTimeout(hideTimer); hideTimer = null; }
      if(!coarsePointer && audio && !audio.paused) player.classList.remove('show-controls');
    });
    player.addEventListener('touchstart', showControls, {passive: true});
  }
  if(!pfLessonPlayer){
    audio.addEventListener('play', showControls);
    audio.addEventListener('pause', function(){
      if(hideTimer){ clearTimeout(hideTimer); hideTimer = null; }
      if(player) player.classList.add('show-controls');
    });
  }
  showControls();
  studioRenderMarkers(sampleId);
  /* MP3 seek fix (30 Dec 2026): preload=none left duration unknown
     until Play, so a seek committed before metadata was discarded
     when playback loaded the file and restarted at 0:00. Metadata
     preload fetches only the header/range metadata up front, so
     duration is known and the seek lands natively. Embedded MP4
     lessons keep their lazy video load. */
  /* Embedded MP4 too (30 Dec 2026): preload=none left a black frame
     and unknown duration until Play; metadata is one small Range
     request and paints the first frame. */
  try { audio.preload = 'metadata'; } catch(e){}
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
  /* Play-after-seek (30 Dec 2026): deterministic and simple.
     Metadata is preloaded for MP3 lessons, so on Play set the
     committed target, clear pending, and call play() immediately
     in the same click handler. Never wait for seeked/canplay:
     that hold deadlocked when those events did not fire, and a
     second Play click then cancelled the intent. Play calls
     play() exactly once, no retry listeners. Centre, bar and
     spacebar all land here: one control. */
  if(st.seekTimer){ clearTimeout(st.seekTimer); st.seekTimer = null; }
  studioApplyPendingSeek(sampleId);
  if(st.audio.readyState === 0){ try { st.audio.load(); } catch(e){} }
  /* First-play buffering: show a loading state until the audio can
     actually play. It hides on the 'playing' event. */
  if(st.audio.readyState < 2) studioShowLoading(sampleId, true);
  /* One play attempt at a time (30 Dec 2026): autoplay on open plus a
     user Play click raced two play() calls; the loser rejected with
     AbortError and showed 'Playback could not start' over a black
     frame. A pending attempt owns playback; later calls record intent. */
  if(st.playPending){ if(fromUser) st.audioPlayWanted = true; return; }
  st.playPending = true;
  var p;
  try { p = st.audio.play(); } catch(e){ st.playPending = false; p = null; }
  if(p && p.then){
    p.then(function(){ st.playPending = false; }, function(err){
      st.playPending = false;
      /* AbortError: a pause, seek or load interrupted this attempt.
         Not a failure, never an error banner. Retry once if wanted. */
      if(err && err.name === 'AbortError'){
        if(st.audioPlayWanted && st.audio.paused && !st.audio.error){
          setTimeout(function(){
            if(st.audioPlayWanted && st.audio.paused) studioPlayAudio(sampleId, fromUser);
          }, 120);
        }
        return;
      }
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
function studioTryPlay(sampleId, fromUser){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
  if(typeof pauseAllAudio === 'function') pauseAllAudio(st.audio); /* never pause self */
  st.userStarted = true;
  /* Start the narration from the audio position (0 after a blocked
     autoplay). Never jump to a visual clock: the visuals no longer run
     ahead of the audio, so there is nothing to catch up to. */
  st.audio.muted = (typeof soundMuted !== 'undefined') ? soundMuted : st.audio.muted;
  /* A user-initiated play is a play the failover must resume after a
     host switch, so the mirror picks up where the primary stopped. */
  st.audioPlayWanted = true;
  studioPlayAudio(sampleId, fromUser);
}
function studioShowError(sampleId, msg){
  var st = PA_STUDIOS[sampleId];
  if(st && !st.ready && !st.userStarted) return; /* hide until ready, no initial text flash */
  var e = document.getElementById('studio-error-' + sampleId);
  if(e){ e.textContent = msg; e.style.display = 'block'; }
}
function studioShowLoading(sampleId, show){
  var st = PA_STUDIOS[sampleId];
  if(show && st && !st.ready && !st.userStarted) show = false;
  var l = document.getElementById('studio-loading-' + sampleId);
  if(l){ if(show && !l.textContent.trim()) l.textContent=''; l.style.display = show ? 'block' : 'none'; }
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
  var parts = src.split('/');
  return parts[parts.length - 1] || '';
}
function studioFallbackAudioUrl(sampleId){
  return studioCacheBust(AUDIO_FALLBACK_HOST + '/audio-voice/' + studioAudioFileName(sampleId).split('?')[0]);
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
    if(s2.userStarted && !s2.audio.paused) return; /* user-started: no failover pause */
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
    if(!s2.audioLoadKicked && s2.pendingSeek == null){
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
function studioAudioLoaded(sampleId){
  /* First playable data from either host: the load worked, so stop the
     failover timer, clear any earlier failure state, and hide the error
     box if a spurious failover showed it. Data arriving proves the
     error display stale; without this the box stays up until Play,
     even though the audio is ready (15 Nov 2026, polish round). */
  studioDisarmAudioLoadTimer(sampleId);
  var st = PA_STUDIOS[sampleId];
  if(st){ st.audioFailed = false; st.embeddedRetryCount = 0; }
  studioHideError(sampleId);
}
/* Embedded MP4 voice only (27 Dec 2026): the MP4 is the lesson.
   There is no external narration, no audio host and no mirror, so
   an embedded load failure must never reach the external-audio
   failover or its error box. Retry the MP4 itself, preserving
   position and play intent; only after repeated MP4 failures show
   a video error with a video retry. */
function studioEmbeddedVideoRetry(sampleId, manual){
  var st = PA_STUDIOS[sampleId];
  if(!st || !st.audio || !st.embedded) return;
  if(manual) st.embeddedRetryCount = 0;
  if((st.embeddedRetryCount || 0) >= 2){
    st.audioFailed = true;
    studioShowLoading(sampleId, false);
    studioShowEmbeddedVideoError(sampleId);
    return;
  }
  st.embeddedRetryCount = (st.embeddedRetryCount || 0) + 1;
  var wantPlay = st.wantAutoplay || !st.audio.paused || !!st.audioPlayWanted || !!manual;
  var pos = st.pendingSeek != null ? st.pendingSeek : (st.audio.currentTime || 0);
  var primary = st.primaryAudioUrl || ((st.data.scenes[st.scene] || {}).audio || '');
  if(!primary || primary.indexOf('.mp4') === -1){
    st.audioFailed = true;
    studioShowEmbeddedVideoError(sampleId);
    return;
  }
  st.audioFailed = false;
  st.audioFailedOver = false;
  st.audioLoadKicked = false;
  st.audioProgressAt = 0;
  studioHideError(sampleId);
  st.audio.src = studioCacheBust(primary.split('?')[0]);
  if(pos > 1){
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
  if(wantPlay){ st.audioPlayWanted = true; studioPlayAudio(sampleId, false); }
}
function studioShowEmbeddedVideoError(sampleId){
  var st0 = PA_STUDIOS[sampleId]; if(st0 && !st0.ready && !st0.userStarted && (st0.embeddedRetryCount||0)<2) return;
  var e = document.getElementById('studio-error-' + sampleId);
  if(!e) return;
  e.innerHTML = '';
  var t = document.createElement('span');
  t.className = 'studio-error-title';
  t.textContent = 'Video could not be loaded';
  e.appendChild(t);
  e.appendChild(document.createTextNode('The lesson video did not load. You can still read the full lesson below.'));
  var row = document.createElement('span');
  row.className = 'studio-error-actions';
  var retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'studio-btn';
  retry.textContent = 'Retry video';
  retry.setAttribute('onclick', "studioEmbeddedVideoRetry('" + sampleId + "', true)");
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
function studioAudioFailed(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st || !st.audio || st.audioFailed) return;
  if(!st.embedded && st.userStarted && st.audioAdvancedAt && !st.audio.paused) return;
  studioDisarmAudioLoadTimer(sampleId);
  studioShowLoading(sampleId, false);
  if(st.embedded){ studioEmbeddedVideoRetry(sampleId, false); return; }
  if(!st.audioFailedOver){
    /* First failure: switch silently to the mirror host and retry. The
       learner sees only a brief loading state. Resume from the same
       position when the failure happened mid-lesson. */
    st.audioFailedOver = true;
    var mirror = studioFallbackAudioUrl(sampleId);
    var wasPlaying = !st.audio.paused;
    var wantPlay = st.wantAutoplay || wasPlaying || !!st.audioPlayWanted;
    /* A committed seek is the position to restore on the mirror,
       even when the element clock still reads 0 before metadata:
       dropping it restarted the lesson at 0:00 (30 Dec 2026). */
    var pos = st.pendingSeek != null ? st.pendingSeek : (st.audio.currentTime || 0);
    st.audioLoadKicked = false;
    st.audioProgressAt = 0;
    st.pendingSeek = pos > 1 ? pos : null;
    st.audio.src = mirror;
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
  var st = PA_STUDIOS[sampleId];
  /* Embedded lessons have no external audio: this box is deleted
     for them, whatever stale signal arrives. */
  if(st && st.embedded){ studioShowEmbeddedVideoError(sampleId); return; }
  if(st && !st.ready && !st.userStarted) return;
  var e = document.getElementById('studio-error-' + sampleId);
  if(!e) return;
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
  if(st.embedded){ studioEmbeddedVideoRetry(sampleId, true); return; }
  /* Start over from the primary host: the failover chain runs again
     (primary, then mirror) if the problem is still there. */
  st.audioFailed = false;
  st.audioFailedOver = false;
  st.audioLoadKicked = false;
  st.audioProgressAt = 0;
  st.pendingSeek = null;
  if(st.seekTimer){ clearTimeout(st.seekTimer); st.seekTimer = null; }
  studioHideError(sampleId);
  var primary = st.primaryAudioUrl || ((st.data.scenes[0] || {}).audio || '');
  if(!primary) return;
  st.audio.src = primary;
  try { st.audio.load(); } catch(e){}
  studioArmAudioLoadTimer(sampleId);
  studioShowLoading(sampleId, true);
  studioPlayAudio(sampleId, true);
}
function studioOpenTranscript(sampleId){
  var d = document.getElementById('studio-transcript-details-' + sampleId);
  if(d){
    d.open = true;
  }
}
function studioHideUpNext(sampleId){
  var u = document.getElementById('studio-upnext-' + sampleId);
  if(u) u.style.display = 'none';
}
function studioShowUpNext(sampleId){
  var u = document.getElementById('studio-upnext-' + sampleId);
  if(u){
    u.style.display = 'block';
  }
}
function studioReplayLesson(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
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
  var scene = st.data.scenes[idx];
  st.scene = idx; st.beat = -1; st.seenStages = {};
  studioHideUpNext(sampleId);
  var audio = st.audio;
  var wasPlaying = !audio.paused;
  var pauseGenAtLoad = st.pauseGen || 0;
  var setSrc = function(url){
    url = studioCacheBust(url);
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
    /* Preserve a seek committed before this async callback: clearing
       it here reset first Forward-10 to 0 and autoplayed (30 Dec). */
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
    if(st.pendingSeek == null) audio.currentTime = 0; else studioApplyPendingSeek(sampleId);
    studioArmAudioLoadTimer(sampleId);
    /* The open-page autoplay attempt: studioInit sets wantAutoplay, and
       this runs once the source is set, whether paAudioUrl answered
       synchronously or not. A refusal here is expected on iOS Safari
       before the first tap, so it shows the big play overlay, not an error. */
    if(st.wantAutoplay){
      st.wantAutoplay = false;
      st.audioPlayWanted = true;
      studioPlayAudio(sampleId, false);
    } else if(autoplay || (wasPlaying && (st.pauseGen || 0) === pauseGenAtLoad)) {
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
  var t = (typeof tOverride === 'number') ? tOverride :
    (st.pendingSeek != null ? st.pendingSeek : (st.scrubPreview != null ? st.scrubPreview : st.audio.currentTime));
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
  var capEl = document.getElementById('studio-caption-' + sampleId);
  if(capEl && !st.embedded) capEl.textContent = (beat.title ? beat.title + ': ' : '') + (beat.note || '');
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
    /* Player42 tap fix: NO auto-advance. A tap that ends/pauses
       audio must never refresh into the next lesson; only the
       labelled Next button in the bottom bar navigates. */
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
  var gen = (st.virtualSeekGen = (st.virtualSeekGen || 0) + 1);
  var apply = function(){
    if(gen !== st.virtualSeekGen) return; /* rapid skip superseded this target */
    studioSeekAudio(sampleId, offset);
  };
  if(idx !== st.scene){
    var wasPlaying = !audio.paused;
    if(!wasPlaying){ st.wantAutoplay = false; st.audioPlayWanted = false; st.pauseGen = (st.pauseGen || 0) + 1; studioDisarmAutoplayRetry(sampleId); }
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
  /* Play always plays (30 Dec 2026): a Play press while paused
     starts playback from the committed seek target in the same
     handler, never cancels a held intent. Only a press while
     actually playing pauses. */
  if(a.paused){
    studioTryPlay(sampleId, true);
  } else {
    /* Pause is the single play intent (27 Dec 2026): clear every flag
       an async path could use to restart playback after this pause
       (failover wantPlay, autoplay retry, scene-load callback), then
       pause. Async handlers re-check intent at execution time. */
    st.wantAutoplay = false; st.audioPlayWanted = false;
    st.pauseGen = (st.pauseGen || 0) + 1;
    studioDisarmAutoplayRetry(sampleId);
    a.pause();
  }
}
function studioReplayScene(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st) return;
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
/* Single seek owner (27 Dec 2026, Coursera reference pattern):
   one drag handler, one seek path, native currentTime on the one
   media element. Lesson MP4s come from the www /media Range proxy
   and MP3s from www audio-voice, both proven 206, so Chrome seeks
   natively: paused frame/caption land on target, play advances
   from target, pause stays paused. The old blob fetch, native
   preview seek on a Range-less host, verify timers and play gate
   are deleted, not dormant. */
function studioApplyPendingSeek(sampleId){
  var st = PA_STUDIOS[sampleId];
  if(!st || !st.audio || st.pendingSeek == null) return false;
  if(st.audio.readyState < 1) return false; /* loadedmetadata applies it once */
  var target = st.pendingSeek;
  st.pendingSeek = null; /* clear first: nothing can re-apply it */
  if(st.seekTimer){ clearTimeout(st.seekTimer); st.seekTimer = null; }
  try { st.audio.currentTime = target; } catch(e){}
  return true;
}
function studioSeekAudio(sampleId, t){
  var st = PA_STUDIOS[sampleId];
  if(!st || !st.audio) return;
  var a = st.audio;
  if(!isFinite(t) || t < 0) t = 0;
  var dur = a.duration;
  if(isFinite(dur) && dur > 0 && t > dur) t = Math.max(0, dur - 0.05);
  /* UI state only until the single apply below. Rapid skip while
     paused accumulates here (studioSkip reads pendingSeek) and the
     debounce collapses the clicks into one currentTime set. */
  st.pendingSeek = t;
  if(a.paused){ st.audioPlayWanted = false; st.wantAutoplay = false; st.pauseGen = (st.pauseGen || 0) + 1; studioDisarmAutoplayRetry(sampleId); }
  studioRefresh(sampleId, t); /* scene/caption move to target now */
  if(st.seekTimer){ clearTimeout(st.seekTimer); st.seekTimer = null; }
  if(st.embedded || !a.paused){
    /* Embedded MP4 behaviour unchanged; seek while playing applies
       at once. Playback then continues with no handler touching
       currentTime again. */
    if(!studioApplyPendingSeek(sampleId) && a.networkState === 0){
      try { a.load(); } catch(e){}
    }
    return;
  }
  st.seekTimer = setTimeout(function(){
    st.seekTimer = null;
    if(!studioApplyPendingSeek(sampleId) && a.networkState === 0){
      try { a.load(); } catch(e){}
    }
  }, 300);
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
  var cur = (st.pendingSeek != null ? st.pendingSeek : a.currentTime);
  if(!isFinite(cur) || cur < 0) cur = 0;
  var t = cur + secs;
  if(t < 0) t = 0;
  /* Stop a fraction short of the end: seeking to exactly the duration
     fires 'ended' and auto-advances, which reads as a reset. */
  if(cap && t > cap - 0.05) t = Math.max(0, cap - 0.05);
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
   panels, search, captions, seek UI, centre/bottom controls,
   fullscreen and native MP4 sync. Core studio functions remain the
   sole owner of gating, audio loading/failover, seek, scene
   beats and alignment; every button routes through them. */
(function(){
'use strict';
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
 gear:'<circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5 5l2.1 2.1M16.9 16.9L19 19M19 5l-2.1 2.1M7.1 16.9L5 19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
 theatre:'<rect x="2" y="6" width="20" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2 10h20" stroke="currentColor" stroke-width="2"/>',
 x:'<path d="M18 6 6 18M6 6l12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'};
function icon(name){return '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">'+ICONS[name]+'</svg>';}
function splitSents(txt){
 var p=String(txt||'').replace(/\s+/g,' ').trim()
  .replace(/(\d)\.(\d)/g,'$1\u0001$2').replace(/\b([A-Za-z]{3,})\.(\d)/g,'$1\u0001$2')
  .replace(/\b(e|i)\.(g|e)\./gi,'$1\u0001$2\u0001').replace(/\b(etc|Mr|Mrs|Ms|Dr|Prof|Sr|Jr|vs|approx|No)\./gi,'$1\u0001')
  .replace(/\b([A-Z])\.(?=[A-Z]\b)/g,'$1\u0001');
 var m=p.match(/[^.!?]+(?:[.!?]+["'\u201d)]?|$)/g)||[p];
 return m.map(function(x){return x.replace(/\u0001/g,'.').trim();}).filter(Boolean);
}

/* ---- MCQs tab (27 Dec 2026): 2-3 questions per lesson,
   transcript-based, only inside the MCQs tab. Questions live in one
   lazy-loaded JSON, fetched on first open of the tab, never on page
   load. One renderer for player lessons and plain lessons. ---- */
var mcqDataPromise=null;
/* MCQs tab shows questions only: the lesson body below the panel is
   duplicate content there, so hide every lesson-main child except
   the kept tab/player nodes while MCQs is open, restore exactly
   (inline display preserved) on any other tab. */
function mcqHideBody(main,keep,hide){
 if(!main)return;
 Array.prototype.slice.call(main.children).forEach(function(n){
  if(keep.indexOf(n)>=0||n.tagName==='SCRIPT')return;
  if(hide){
   if(n.dataset.pthMcqPrevDisplay==null)n.dataset.pthMcqPrevDisplay=n.style.display||'';
   n.style.display='none';
  }else if(n.dataset.pthMcqPrevDisplay!=null){
   n.style.display=n.dataset.pthMcqPrevDisplay;
   delete n.dataset.pthMcqPrevDisplay;
  }
 });
}
function mcqData(){
 if(!mcqDataPromise){
  var src='';
  document.querySelectorAll('script[src*="studio.js"]').forEach(function(n){src=n.getAttribute('src')||src;});
  var url=src.replace(/studio\.js(\?.*)?$/,'lesson-mcqs.json?v=20261227sanity1');
  mcqDataPromise=fetch(url).then(function(r){
   if(!r.ok)throw new Error('mcqs '+r.status);
   return r.json();
  });
 }
 return mcqDataPromise;
}
function renderMcqs(panel,lid){
 if(panel.dataset.mcqBuilt)return;
 panel.dataset.mcqBuilt='1';
 panel.appendChild(el('h2','pth-mcq-title','MCQs'));
 panel.appendChild(el('p','pth-mcq-intro','Questions from this lesson. Pick an answer to see why.'));
 var host=el('div','pth-mcq-host');
 host.appendChild(el('p','pth-mcq-loading','Loading questions...'));
 panel.appendChild(host);
 mcqData().then(function(data){
  var qs=((data&&data[lid])||[]).filter(function(q,i,arr){
   var key=String(q.q||'').trim().toLowerCase();
   return key&&arr.findIndex(function(x){return String(x.q||'').trim().toLowerCase()===key;})===i;
  }).map(function(q){
   var seen={},opts=[],ans=0;
   (q.options||[]).forEach(function(opt,oi){
    var k=String(opt).trim().toLowerCase();
    if(seen[k])return; seen[k]=1;
    if(oi===q.answer)ans=opts.length;
    opts.push(String(opt).trim());
   });
   return{q:String(q.q).trim(),options:opts,answer:ans,why:q.why?String(q.why).trim():''};
  }).filter(function(q){return q.options.length>=2;});
  host.innerHTML='';
  if(!qs.length){host.appendChild(el('p',null,'No questions for this lesson yet.'));return;}
  var answered={},score=el('p','pth-mcq-score','');
  function updateScore(){
   var done=Object.keys(answered).length;
   if(!done){score.textContent='';return;}
   var right=Object.keys(answered).filter(function(k){return answered[k];}).length;
   score.textContent='Score: '+right+' of '+qs.length+(done===qs.length?(right===qs.length?'. All correct.':'. Review the explanations and try again.'):'');
   if(done===qs.length){
    try{
     var raw=localStorage.getItem('payments-academy-progress-v1');
     var prog=raw?JSON.parse(raw):{};
     if(!prog.quiz)prog.quiz={};
     prog.quiz[lid]=(right===qs.length);
     localStorage.setItem('payments-academy-progress-v1',JSON.stringify(prog));
    }catch(e){}
   }
  }
  qs.forEach(function(q,qi){
   var card=el('section','pth-mcq-card');
   card.appendChild(el('h3','pth-mcq-q',(qi+1)+'. '+q.q));
   var fb=el('div','pth-mcq-fb');fb.hidden=true;
   q.options.forEach(function(opt,oi){
    var b=btn('pth-mcq-opt','Option '+'ABCD'[oi],null);
    b.removeAttribute('title');
    b.appendChild(el('span','pth-mcq-letter','ABCD'[oi]));
    b.appendChild(el('span','pth-mcq-text',opt));
    var mark=el('span','pth-mcq-mark','');mark.setAttribute('aria-hidden','true');
    b.appendChild(mark);
    b.addEventListener('click',function(){
     if(answered.hasOwnProperty(qi))return;
     var right=oi===q.answer;
     answered[qi]=right;
     card.querySelectorAll('.pth-mcq-opt').forEach(function(n,ni){
      n.disabled=true;
      var m=n.querySelector('.pth-mcq-mark');
      if(ni===q.answer){n.classList.add('pth-mcq-right');if(m)m.textContent='\u2705';}
      else if(ni===oi){n.classList.add('pth-mcq-wrong');if(m)m.textContent='\u274c';}
     });
     fb.hidden=false;
     fb.innerHTML='';
     fb.appendChild(el('p','pth-mcq-verdict',right?'\u2705 Correct.':'\u274c Not quite. The correct answer is '+'ABCD'[q.answer]+'.'));
     if(q.why)fb.appendChild(el('p','pth-mcq-why',q.why));
     updateScore();
    });
    card.appendChild(b);
   });
   card.appendChild(fb);
   host.appendChild(card);
  });
  host.appendChild(score);
  var again=btn('pth-save-note pth-mcq-again','Try again','Try again');
  again.addEventListener('click',function(){
   delete panel.dataset.mcqBuilt;
   panel.innerHTML='';
   renderMcqs(panel,lid);
  });
  host.appendChild(again);
 }).catch(function(){
  host.innerHTML='';
  host.appendChild(el('p',null,'Questions could not be loaded. Check your connection and reopen this tab.'));
  delete panel.dataset.mcqBuilt;
 });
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
 var embedded=root.classList.contains('pth-embedded-voice');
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
   var clone=li.cloneNode(true);
   clone.querySelectorAll('.pf-beat-title,button,small,time,[aria-hidden="true"]').forEach(function(n){n.remove();});
   out.push({t:parseFloat(li.getAttribute('data-t0')||li.getAttribute('data-pf-seek'))||0,
    t1:parseFloat(li.getAttribute('data-t1'))||0,
    title:t?t.textContent.trim():'Lesson point',note:clone.textContent.replace(/\s+/g,' ').trim()});
  });
  return out;
 }
 var beatList=beats();
 function total(){
  var s=st();
  /* Real media duration wins on single-scene lessons (30 Dec 2026):
     scene data went stale after media replacement and the bar kept
     showing the previous lesson's 5:35 after Next. */
  if(audio&&isFinite(audio.duration)&&audio.duration>0&&(!s||!s.data||s.data.scenes.length===1))return audio.duration;
  if(s&&s.total)return s.total;
  if(beatList.length&&beatList[beatList.length-1].t1)return beatList[beatList.length-1].t1;
  return audio&&isFinite(audio.duration)?audio.duration:0;
 }
 function virt(){
  var s=st();
  if(s&&audio)return (s.starts[s.scene]||0)+(s.pendingSeek!=null?s.pendingSeek:(audio.currentTime||0));
  return audio?audio.currentTime||0:0;
 }
 var videoSeekHook=null,pthVideoFailed=false,pthCaptionEl=null;
 var playToggleGen=0; /* every user toggle cancels pending seek-play timers */
 function seekTo(t,play){
  if(gated())return;
  var tot=total();
  t=Math.max(0,tot?Math.min(t,tot-0.1):t);
  if(st()&&typeof studioSeekVirtual==='function'&&tot){
   studioSeekVirtual(id,Math.max(0,Math.min(999,Math.round(t/tot*1000))));
  }else if(audio){
   try{audio.currentTime=t;}catch(e){}
  }
  if(play&&audio&&audio.paused){
   var genAtSeek=playToggleGen;
   setTimeout(function(){
    if(genAtSeek!==playToggleGen)return; /* user toggled since: pause wins */
    if(audio.paused&&!gated()){
     if(st()&&typeof studioTryPlay==='function')studioTryPlay(id,true);
     else{var p=audio.play();if(p&&p.catch)p.catch(function(){});}
    }
   },350);
  }
  if(videoSeekHook)videoSeekHook(t);
  syncCaption();/* caption lands on the seek target now, not on tick */
  setTimeout(function(){syncAll();syncCaption();},120);
 }
 function togglePlay(){
  if(gated())return;
  playToggleGen++;
  var wasPlaying=!!(audio&&!audio.paused);
  if(st()&&typeof studioTogglePlay==='function')studioTogglePlay(id);
  else if(audio){
   if(audio.paused){var p=audio.play();if(p&&p.catch)p.catch(function(){});}
   else audio.pause();
  }
  if(wasPlaying&&video&&video!==audio&&!video.paused)video.pause();
  lastPlaying=null;syncAll();setTimeout(syncAll,120);
 }
 /* ---- CURRENT VIDEO ONLY (20 Dec 2026, owner order): the MP4 with
    its embedded captions is the single visual layer. Every old DOM
    scene, table, beat frame and caption overlay is deleted from the
    page, never hidden underneath. Player76: single progressive
    media path only, no full-file background download of MP4 or MP3
    (that duplicated about 12 MB and a second decode per lesson tab
    and slowed Chrome). One video and one audio element, native
    progressive seek, sync on play/pause/seek and drift checks only
    while playing, visible and on screen. ---- */
 var video=null;
 if(embedded&&audio){
  /* MP4 embedded voice only (27 Dec 2026): the video element IS the
     media clock. No external MP3, no second element, no sync loop.
     Same one toggle/seek/syncAll owner as every other lesson; only
     the media source differs during transition. */
  video=audio;
  canvas.insertBefore(video,canvas.firstChild);
  root.classList.add('pth-has-video');root.classList.remove('pth-no-video');
  player.classList.add('pth-video-ready');
  canvas.querySelectorAll('.studio-scene-vis,table.explorer-table,.beat-frames,.studio-caption').forEach(function(n){n.remove();});
  root.querySelectorAll('.studio-caption').forEach(function(n){n.remove();});
 }else if(audio){
  root.classList.add('pth-no-video');
  video=document.createElement('video');
  video.className='pth-native-video';
  /* Only current MP3 voice exists. The MP4 audio track is stripped
     from the file itself (21 Dec 2026), so there is no old voice
     to mute or hide. muted stays only for autoplay policy. */
  video.muted=true;video.defaultMuted=true;video.volume=0;
  video.setAttribute('muted','');
  /* Lazy load (27 Dec 2026): preload=none, no MP4 download on
     page load. First play starts progressive streaming from the
     www /media Range proxy, so seeks are native. Unconditional
     muted play() on audio play breaks the old Chrome metadata
     deadlock. */
  video.playsInline=true;video.preload='none';
  video.addEventListener('volumechange',function(){
   if(!video.muted||video.volume!==0){video.muted=true;video.volume=0;}
  });
  video.setAttribute('playsinline','');
  video.setAttribute('disablepictureinpicture','');
  video.setAttribute('aria-hidden','true');
  var mp4Url=studioCacheBust('/media/'+bare+'.mp4');
  /* Player69: lessons marked pth-current-video have a replacement
     MP4 and their old scene/table/caption HTML is deleted from the
     page itself, so nothing old can flash on refresh or Next.
     Remove any residual old layer at init, before the video loads,
     never after it. Unmarked lessons have no MP4 yet and keep
     their scene until the video first frame proves itself. */
  if(root.classList.contains('pth-current-video')){
   canvas.querySelectorAll('.studio-scene-vis,table.explorer-table,.beat-frames,.studio-caption').forEach(function(n){n.remove();});
   root.querySelectorAll('.studio-caption').forEach(function(n){n.remove();});
  }
  canvas.insertBefore(video,canvas.firstChild);
  video.src=mp4Url;
  var videoFailed=false;
  function revealVideo(){
   if(videoFailed)return;
   canvas.querySelectorAll('.studio-scene-vis,table.explorer-table,.beat-frames').forEach(function(n){n.remove();});
   root.querySelectorAll('.studio-caption').forEach(function(n){n.remove();});
   root.classList.add('pth-has-video');root.classList.remove('pth-no-video');
   player.classList.add('pth-video-ready');
  }
  /* Player76: progressive streaming only, first frame and play
     immediately, no background full-file download ever. */
  ['loadedmetadata','loadeddata','canplay','playing'].forEach(function(ev){
   video.addEventListener(ev,function(){revealVideo();});
  });
  video.addEventListener('loadeddata',function(){vseek(true);});
  video.addEventListener('error',function(){
   videoFailed=true;pthVideoFailed=true;
   if(video.parentNode)video.remove();
   root.classList.remove('pth-has-video');root.classList.add('pth-no-video');
  },true);
  /* Minor drift tweak: 206 lessons have MP3/MP4 duration gap
     0.5-2s, so captions drift progressively. Scale the video
     timeline by mp4/mp3 duration (rate and seek target) so
     embedded captions track the current voice end to end.
     Larger gaps are mismatched media, not scaled. */
  var vscale=1;
  function computeScale(){
   var s=st();
   if(s&&s.data&&s.data.scenes&&s.data.scenes.length>1){vscale=1;return vscale;}
   if(isFinite(video.duration)&&isFinite(audio.duration)&&video.duration>0&&audio.duration>0){
    var gap=Math.abs(audio.duration-video.duration);
    vscale=(gap>0.5)?video.duration/audio.duration:1;
   }
   return vscale;
  }
  function vtarget(){return virt()*computeScale();}
  /* Native seek only (27 Dec 2026): the MP4 comes from the www
     /media Range proxy (206), so currentTime seeks work in Chrome
     exactly as in Safari. The old progressive-host blob fetch is
     deleted. Small drift still uses rate lift in vsync. */
  var lastVideoSeekAt=0;
  function applyVideoSeek(t){
   if(isFinite(video.duration)&&video.duration>0)t=Math.min(t,Math.max(0,video.duration-0.05));
   var now=Date.now();
   if(Math.abs((video.currentTime||0)-t)>0.35&&!video.seeking&&now-lastVideoSeekAt>1000){
    lastVideoSeekAt=now;
    try{video.currentTime=t;}catch(e){}
   }
  }
  function vseek(force,at){
   if(!video||video.readyState<1)return;
   var t=(at!=null?at*computeScale():vtarget());
   if(force||Math.abs(t-(video.currentTime||0))>0.35)applyVideoSeek(t);
  }
  function vsync(force){
   if(!video||!audio)return;
   try{
    var drift=vtarget()-(video.currentTime||0);
    var lift=(audio.paused||Math.abs(drift)<=0.5)?1:(drift>0?1.08:0.94);
    var wantRate=(audio.playbackRate||1)*computeScale()*lift;
    if(Math.abs(video.playbackRate-wantRate)>0.0001)video.playbackRate=wantRate;
    if(audio.paused){if(Math.abs(drift)>0.35)vseek(true);if(!video.paused)video.pause();}
    else{
     if(Math.abs(drift)>2.5)vseek(false);
     /* Player80: never gate play() on readyState. Chrome sits at
        readyState 1 under metadata preload and only loads data
        once play() is called; gating on >=2 froze the first
        frame forever. Muted play is always allowed. */
     if(video.paused){var pr=video.play();if(pr&&pr.catch)pr.catch(function(){});}
     /* Stall watchdog: audio playing, visible, but video time not
        advancing for 2s means a stalled decode/download. Re-play;
        reload only when there is no source at all. */
     var now=Date.now();
     if(video.currentTime!==vsync._vt){vsync._vt=video.currentTime;vsync._vtAt=now;}
     else if(now-(vsync._vtAt||now)>2000&&!document.hidden){
      vsync._vtAt=now;
      if(video.networkState===3){try{video.load();}catch(e){}}
      var pr2=video.play();if(pr2&&pr2.catch)pr2.catch(function(){});
     }
    }
   }catch(e){}
  }
  videoSeekHook=function(t){vseek(true,t);};
  ['pause','ratechange'].forEach(function(ev){audio.addEventListener(ev,function(){vsync(true);});});
  ['seeking','seeked'].forEach(function(ev){audio.addEventListener(ev,function(){vsync(true);});});
  audio.addEventListener('play',function(){vsync(true);syncLoopGate();});
  audio.addEventListener('playing',function(){vsync(true);syncLoopGate();});
  audio.addEventListener('pause',function(){syncLoopGate();});
  audio.addEventListener('ended',function(){syncLoopGate();});
  /* Player76 CPU: 250ms sync runs only while audio is playing, the
     document is visible and the player is on screen. Offscreen or
     hidden tabs pause video decode; audio (user-pressed) keeps
     playing, and on return the video resyncs to the audio clock. */
  var syncTimer=null,playerOnScreen=true;
  function syncLoopGate(){
   var run=audio&&!audio.paused&&!document.hidden&&playerOnScreen&&!videoFailed;
   if(run&&!syncTimer){syncTimer=setInterval(function(){vsync(false);},250);}
   else if(!run&&syncTimer){clearInterval(syncTimer);syncTimer=null;}
  }
  function videoVisibility(){
   if(document.hidden||!playerOnScreen){
    if(video&&!video.paused)video.pause();
   }else if(audio&&!audio.paused){
    vseek(true);vsync(true);
   }
   syncLoopGate();
  }
  document.addEventListener('visibilitychange',videoVisibility);
  if(typeof IntersectionObserver==='function'){
   new IntersectionObserver(function(entries){
    playerOnScreen=entries.some(function(e){return e.isIntersecting;});
    videoVisibility();
   },{threshold:0.05}).observe(player);
  }
  video.addEventListener('loadedmetadata',vsync);
  video.addEventListener('canplay',vsync);
 }else{
  root.classList.add('pth-no-video');
 }
 /* ---- layout: main column + What you will learn right pane.
    Course lives only in the tabs below the player. ---- */
 var preNodes=[];
 for(var pn=main.firstChild;pn&&pn!==root;pn=pn.nextSibling){
  if(pn.nodeType===1)preNodes.push(pn);
 }
 var layout=el('div','pth-layout'),maincol=el('div','pth-maincol');layout.dataset.panel='Overview';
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
 /* Player35 (owner order): Previous then Next at right end of bottom
    control bar, after fullscreen. No below-player duplicate. */
 var backBtn=btn('pth-ctrl pth-nav-ctrl','Previous lesson',icon('left')+'<span>Previous</span>');
 var contBtn=btn('pth-ctrl pth-nav-ctrl pth-nav-primary','Next lesson','<span>Next</span>'+icon('right'));
 function validNav(h){return !!h&&h.indexOf(bare)<0;}
 if(!validNav(prevHref))prevHref=null;if(!validNav(nextHref)||nextHref===prevHref)nextHref=null;
 backBtn.disabled=!prevHref;contBtn.disabled=!nextHref;
 /* Media switching (30 Dec 2026): abort this lesson's download
    before navigating, or it keeps competing for connections and
    the next lesson's video times out as 'could not be loaded'.
    Prefetch the adjacent lesson page on hover/focus for speed. */
 function goAdjacent(href){
  if(!href)return;
  try{
   var s=st();if(s){s.wantAutoplay=false;s.audioPlayWanted=false;}
   if(audio){audio.pause();}
  }catch(e){}
  location.href=href;
 }
 function prefetchAdjacent(href){
  if(!href||document.querySelector('link[rel="prefetch"][href="'+href+'"]'))return;
  var l=document.createElement('link');l.rel='prefetch';l.href=href;l.as='document';
  document.head.appendChild(l);
 }
 backBtn.addEventListener('click',function(ev){ev.preventDefault();ev.stopPropagation();goAdjacent(prevHref);});
 contBtn.addEventListener('click',function(ev){ev.preventDefault();ev.stopPropagation();goAdjacent(nextHref);});
 [['pointerenter',backBtn,prevHref],['focus',backBtn,prevHref],
  ['pointerenter',contBtn,nextHref],['focus',contBtn,nextHref]].forEach(function(x){
  x[1].addEventListener(x[0],function(){prefetchAdjacent(x[2]);},{passive:true});
 });
 /* CULT15 arrows in video + one-line bottom next/previous. */
 var arrowPrev=btn('pth-video-arrow prev','Previous lesson','\u2039');
 var arrowNext=btn('pth-video-arrow next','Next lesson','\u203a');
 arrowPrev.disabled=!prevHref;arrowNext.disabled=!nextHref;
 arrowPrev.addEventListener('click',function(ev){ev.preventDefault();ev.stopPropagation();goAdjacent(prevHref);});
 arrowNext.addEventListener('click',function(ev){ev.preventDefault();ev.stopPropagation();goAdjacent(nextHref);});
 player.appendChild(arrowPrev);player.appendChild(arrowNext);
 var bottomNav=el('div','pth-bottom-nav');
 var bottomPrev=btn('pth-bottom-prev','Previous lesson','\u2039 Previous lesson');
 var bottomNext=btn('pth-bottom-next','Next lesson','Next lesson \u203a');
 bottomPrev.disabled=!prevHref;bottomNext.disabled=!nextHref;
 bottomPrev.addEventListener('click',function(){goAdjacent(prevHref);});
 bottomNext.addEventListener('click',function(){goAdjacent(nextHref);});
 bottomNav.appendChild(bottomPrev);bottomNav.appendChild(bottomNext);
 var sideText=el('div','pth-side-text');sidebar.appendChild(sideText);

 /* ---- tabs + panels ---- */
 var tabs=el('div','pth-ltabs');tabs.setAttribute('role','tablist');
 var panels=el('div','pth-panels');
 player.insertAdjacentElement('afterend',panels);
 player.insertAdjacentElement('afterend',tabs);
 panels.insertAdjacentElement('afterend',bottomNav);
 var panelMap={};
 ['Overview','Course','Transcript','Notes','MCQs'].forEach(function(name){
  var p=el('section','pth-panel');
  p.dataset.panel=name;p.hidden=name!=='Overview';
  panels.appendChild(p);panelMap[name]=p;
 });
 /* Search lives at the top of Overview, no Search tab. Overview
    content is appended after this, so search stays first. */
 var searchPanel=el('section','pth-search');
 panelMap.Overview.appendChild(searchPanel);
 var tabBtns={};
 ['Overview','Course','Transcript','Notes','MCQs'].forEach(function(name){
  var b=btn('pth-ltab'+(name==='Overview'?' pth-ltab-on':''),name,name);
  b.removeAttribute('title');
  b.setAttribute('role','tab');
  b.addEventListener('click',function(){showPanel(name);});
  tabs.appendChild(b);tabBtns[name]=b;
 });
 var activePanel='Overview';
 function showPanel(name){
  activePanel=name;layout.dataset.panel=name;
  mcqHideBody(main,[layout],name==='MCQs');
  Object.keys(panelMap).forEach(function(k){panelMap[k].hidden=k!==name;});
  Object.keys(tabBtns).forEach(function(k){
   tabBtns[k].classList.toggle('pth-ltab-on',k===name);
   tabBtns[k].setAttribute('aria-selected',k===name?'true':'false');
  });
  if(name==='Transcript')setTimeout(function(){syncTranscript(true);},60);
  if(name==='MCQs'){
   if(gated()){
    if(!panelMap.MCQs.dataset.mcqBuilt){
     panelMap.MCQs.dataset.mcqBuilt='1';
     panelMap.MCQs.appendChild(el('h2','pth-mcq-title','MCQs'));
     panelMap.MCQs.appendChild(el('p',null,'Sign in with access to this lesson to open its MCQs.'));
    }
   }else renderMcqs(panelMap.MCQs,bare);
  }
 }
 /* move existing lesson content into exactly one panel each */
 var overview=panelMap.Overview;
 /* CULT2: old pre-player lesson blocks (breadcrumb-era topbar,
    module line, title block, Practitioner, Why take, position,
    byline, In this lesson, How it flows) are deleted, not moved
    into Overview. Player + tabs are the only lesson surface. */
 document.querySelectorAll('main > .crumbs').forEach(function(n){n.remove();});
 preNodes.forEach(function(n){n.remove();});
 var transcript=document.getElementById('studio-transcript-details-'+id);
 var noteEditor=document.getElementById('studio-note-editor-'+id);
 Array.prototype.slice.call(root.children).forEach(function(n){
  if(n===player||n===tabs||n===panels||n.tagName==='SCRIPT')return;
  if(n===transcript||n.classList.contains('transcript-card')){
   /* Cosmetic after S2: delete Transcript and full text heading,
      Mark lesson complete card and Show transcript toggle. Only
      the transcript paragraphs live in the Transcript tab. */
   if(transcript&&n.contains(transcript))panelMap.Transcript.appendChild(transcript);
   if(n!==transcript)n.remove();
   return;
  }
  if(sources&&(n===sources||n.classList.contains('upnext'))){n.remove();return;}
  if(n===noteEditor)return;
  overview.appendChild(n);
 });
 if(transcript&&transcript.parentNode!==panelMap.Transcript)panelMap.Transcript.appendChild(transcript);
 if(transcript){
  var trSummary=transcript.querySelector('summary');
  if(trSummary)trSummary.remove();
  if(transcript.tagName==='DETAILS')transcript.open=true;
 }
 root.querySelectorAll('details.studio-transcript:not([id^="studio-transcript-details-"])').forEach(function(n){n.remove();});
 if(sources)sources.remove();
 /* Cosmetic after S2: Sources and Next lesson sections deleted
    entirely, heading and card. Next/Previous stay in the player
    control bar only. */
 main.querySelectorAll('h2.pf-section-header').forEach(function(h){
  var ht=(h.textContent||'').trim();
  if(ht!=='Sources'&&ht!=='Next lesson')return;
  var card=h.nextElementSibling;
  if(card&&card.classList.contains('pf-card'))card.remove();
  h.remove();
 });
 var upnext=document.getElementById('studio-upnext-'+id);
 if(upnext)upnext.remove();
 /* Right column only: What you will learn, aligned with player.
    Real-World Example and What you have learnt are deleted. */
 var sideIcons={
  learn:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg>',
  real:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.7 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.7-3.8-9S9.5 5.6 12 3z"/></svg>',
  learnt:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.7 2.7L16.5 9"/></svg>'};
 [/^Real[- ]World Example/i,/^What you have learnt/i].forEach(function(re){
  main.querySelectorAll('h2,h3').forEach(function(h){
   if(!re.test((h.textContent||'').trim()))return;
   var card=h.closest('.pf-card,.card');
   if(card){card.remove();return;}
   var nxt=h.nextElementSibling;h.remove();
   if(nxt&&(nxt.classList.contains('pf-card')||nxt.classList.contains('card')))nxt.remove();
  });
 });
 [['learn',/^What you will learn/i]].forEach(function(pair,idx){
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
 /* Watched progress (30 Dec 2026): 5-second buckets actually played,
    persisted per lesson. Seeking never inflates progress and seeking
    back never resets it. One owner for progress label + Course points. */
 var watchedBuckets={};
 try{(JSON.parse(localStorage.getItem('pth-watched-'+bare)||'[]')).forEach(function(b){watchedBuckets[b]=1;});}catch(e){}
 var lastBucketCount=Object.keys(watchedBuckets).length;
 var lastVirt=null;
 function markWatched(){
  var v=virt(),delta=lastVirt==null?0:v-lastVirt;lastVirt=v;
  if(!audio||audio.paused)return;
  if(!(delta>0&&delta<=2.5))return; /* seeks never count as watched */
  var b=Math.floor(v/5);
  if(!watchedBuckets[b]){watchedBuckets[b]=1;
   try{localStorage.setItem('pth-watched-'+bare,JSON.stringify(Object.keys(watchedBuckets).map(Number)));}catch(e){}}
 }
 function watchedPct(){
  var tot=total();if(!tot)return 0;
  return Math.min(100,Math.round(Object.keys(watchedBuckets).length*5/tot*100));
 }
 function beatWatched(b){
  if(!(b.t1>b.t))return false;
  var need=Math.max(1,Math.ceil((b.t1-b.t)/5*0.9)),got=0;
  for(var t=b.t;t<b.t1;t+=5)if(watchedBuckets[Math.floor(t/5)])got++;
  return got>=need;
 }
 /* Clean caption text: transcript wording, never spoken phonetics. */
 function cleanCaptionText(txt){
  txt=String(txt||'')
   .replace(/(Previous|Next|Play lesson|Pause lesson|Back 10 seconds|Forward 10 seconds|Overview|Course|Transcript|Notes|MCQs|What you will learn|Need help\??|Return to current line|Save note|Search course content|Your progress \d+%|Go to next item|Previous lesson|Next lesson|Continue to the next lesson)+/gi,' ')
   .replace(/\b(PreviousNext|NextPrevious|OverviewCourse|CourseTranscript|TranscriptNotes|NotesMCQs)\b/g,' ');
  return txt
   .replace(/see[- ]ess[- ]em/gi,'CSM')
   .replace(/bee[- ]eye[- ]see/gi,'BIC')
   .replace(/eye[- ]so\s*20022/gi,'ISO 20022')
   .replace(/ess[- ]ee[- ]pee[- ]ay/gi,'SEPA')
   .replace(/\bpacks\.(\d)/gi,'pacs.$1')
   .replace(/\bcamt\s*\./gi,'camt.')
   .replace(/([a-z])([A-Z])/g,'$1 $2')
   .replace(/\b(value|amount|date|name|code|type|status) ([A-Z])\b/g,'$1 $2')
   .replace(/\s+([,.;:!?%])/g,'$1')
   .replace(/([(\[])\s+/g,'$1')
   .replace(/\s+([)\]])/g,'$1')
   .replace(/\s+/g,' ').trim();
 }
 /* ---- course beats: Course tab only ---- */
 var beatBtns=[];
 function buildBeats(){
  var seenBeat={};
  beatList=beats().filter(function(b){
   var k=Math.round(b.t)+'|'+cleanCaptionText(b.title).toLowerCase();
   if(seenBeat[k])return false;seenBeat[k]=1;return true;
  });
  panelMap.Course.innerHTML='';beatBtns=[];
  beatList.forEach(function(b,i){
   [panelMap.Course].forEach(function(host){
    var btnEl=el('button','pth-beat');btnEl.type='button';
    btnEl.dataset.t=b.t;
    var cb=document.createElement('input');
    cb.type='checkbox';cb.disabled=true;
    cb.setAttribute('aria-label','Point '+(i+1)+' completed');
    var tx=el('span','pth-beat-text',(i+1)+'. '+cleanCaptionText(b.title));
    var dur=b.t1>b.t?Math.max(1,Math.round((b.t1-b.t)/60)):0;
    tx.appendChild(el('small',null,'\u25B6 '+(dur?dur+'min':fmt(b.t))));
    btnEl.appendChild(cb);btnEl.appendChild(tx);
    btnEl.addEventListener('click',function(){seekTo(b.t,true);});
    host.appendChild(btnEl);beatBtns.push({btn:btnEl,cb:cb,beat:b,index:i});
   });
  });
 }
 buildBeats();
 var watched={};
 function syncBeats(){
  var t=virt(),cur=0;
  beatList.forEach(function(b,i){if(t>=b.t)cur=i;});
  beatList.forEach(function(b,i){
   watched[i]=beatWatched(b);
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
 var searchHead=el('div','pth-search-head');
 var searchInput=document.createElement('input');
 searchInput.type='search';
 searchInput.setAttribute('aria-label','Search course content');
 searchInput.placeholder='Search course content';
 var searchGo=btn('pth-search-go','Search',icon('search'));
 var searchClose=btn('pth-search-close','Close search',icon('x'));
 searchHead.appendChild(searchInput);searchHead.appendChild(searchGo);searchHead.appendChild(searchClose);
 var searchOut=el('div','pth-search-results');
 searchPanel.appendChild(searchHead);searchPanel.appendChild(searchOut);
 function runSearch(){
  var q=searchInput.value.trim().toLowerCase();
  searchOut.innerHTML='';
  if(!q)return;
  var items=[];
  beatList.forEach(function(b){items.push({txt:(b.title+' '+(b.note||'')).trim(),t:b.t});});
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
 searchInput.addEventListener('keydown',function(ev){ev.stopPropagation();});
 searchGo.addEventListener('click',function(){runSearch();searchInput.focus();});
 searchClose.addEventListener('click',function(){
  searchInput.value='';runSearch();searchInput.focus();
 });
 /* ---- transcript + captions: one timing map ---- */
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
  /* Host is the container of ALL transcript paragraphs, never the
     first p.transcript alone. */
  trHost=transcript.querySelector('div')||transcript;
  var scene=s&&s.data&&s.data.scenes&&s.data.scenes[0];
  var full='';
  if(scene&&scene.transcript)full=String(scene.transcript);
  else{var clone=trHost.cloneNode(true);clone.querySelectorAll('button,summary,script,style,nav,.pth-tr-return,[aria-hidden="true"]').forEach(function(n){n.remove();});
   /* ALL transcript paragraphs: querySelector('.transcript') alone
      took only the first paragraph, stretching its 3 sentences over
      the whole lesson (captions lagged, never reached the end). */
   var blocks=clone.querySelectorAll('p.transcript');
   if(!blocks.length)blocks=clone.querySelectorAll('p,li');
   full=blocks.length?[].map.call(blocks,function(n){return n.textContent;}).join(' '):clone.textContent;}
  full=cleanCaptionText(full);
  if(!full)return;
  trBuilt=true;
  trHost.innerHTML='';trHost.classList.add('pth-tr-host');
  /* One timing map: the FULL transcript mapped word-weighted from
     0 to the lesson duration, sentence by sentence, in order. No
     beat-window assignment: beats only group transcript paragraphs. */
  var allSents=splitSents(full);
  var words=allSents.map(function(x){return Math.max(1,x.split(/\s+/).length);});
  var totalWords=words.reduce(function(a,x){return a+x;},0)||1;
  var beatEnd=bs[bs.length-1].t1||bs[bs.length-1].t||0;
  var dur=(scene&&scene.duration_sec)||beatEnd||total()||1;
  var cursor=0,para=null,paraBeat=-1;
  allSents.forEach(function(sent,i){
   var lineDur=dur*words[i]/totalWords;
   var bi=bs.length-1;
   for(var j=0;j<bs.length;j++){if(cursor<(bs[j].t1||dur)){bi=j;break;}}
   if(!para||bi!==paraBeat){
    paraBeat=bi;
    para=el('p','pth-tr-para');
    para.dataset.t0=cursor;para.dataset.t1=cursor+lineDur;
    var ts=btn('pth-tr-ts','Seek to '+fmt(cursor),fmt(cursor));
    (function(at){ts.addEventListener('click',function(){
     trFollow=true;if(trReturn)trReturn.hidden=true;
     seekTo(at,false);setTimeout(function(){syncTranscript(true);},350);
    });})(cursor);
    para.appendChild(ts);
    trHost.appendChild(para);trParas.push(para);
   }
   para.dataset.t1=cursor+lineDur;
   var line=el('span','pth-tr-line');
   line.dataset.t0=cursor;line.dataset.t1=cursor+lineDur;
   line.textContent=sent+' ';
   (function(at){line.addEventListener('click',function(){
    trFollow=true;if(trReturn)trReturn.hidden=true;
    seekTo(at,false);setTimeout(function(){syncTranscript(true);},350);
   });})(cursor);
   para.appendChild(line);trLines.push(line);cursor+=lineDur;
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
  if(!trFollow||activePanel!=='Transcript')return;
  var para=trParas[pi];if(!para)return;
  var off=para.getBoundingClientRect().top-transcript.getBoundingClientRect().top;
  if(force||paraChanged||off<0||off>70){
   trProgrammatic=true;
   var wy=window.scrollY;transcript.scrollTop=Math.max(0,transcript.scrollTop+off-46);if(window.scrollY!==wy)window.scrollTo(0,wy);
   setTimeout(function(){trProgrammatic=false;},120);
  }
 }
 window.studioOpenTranscript=function(){showPanel('Transcript');};
 /* Captions are embedded in the current MP4 only. The old
    autobuilt caption overlay code is deleted. */
 /* ---- controls: one fresh bar, every button wired here ---- */
 var loading=document.getElementById('studio-loading-'+id);
 var errorBox=document.getElementById('studio-error-'+id);
 if(loading)player.appendChild(loading);
 if(errorBox)player.appendChild(errorBox);
 /* Embedded: the video element is the media clock and stays in
    the canvas, so clicking the video toggles play/pause through
    the one canvas handler, exactly like external lessons. Moving
    it to the player took it out of the canvas and click-to-stop
    silently did nothing while playing (27 Dec 2026). */
 if(audio&&!embedded&&audio.parentNode!==player)player.appendChild(audio);
 /* Captions (30 Dec 2026): clean transcript text, white on solid
    black, CC toggle. Covers embedded phonetic/low-contrast captions
    when on; toggle off reveals the video as-is. Default on. */
 var ccOn=true;
 try{ccOn=localStorage.getItem('pth-cc')!=='0';}catch(e){}
 pthCaptionEl=el('div','pth-caption');
 pthCaptionEl.setAttribute('aria-live','off');
 player.appendChild(pthCaptionEl);
 var lastCaption='';
 function syncCaption(){
  if(!pthCaptionEl)return;
  if(gated()){pthCaptionEl.hidden=true;pthCaptionEl.style.display='none';lastCaption='';return;}
  if(!ccOn){/* CC off: opaque mask over burnt-in captions, one layer only */
   pthCaptionEl.textContent='';lastCaption='';pthCaptionEl.classList.add('pth-caption-mask');
   pthCaptionEl.hidden=false;pthCaptionEl.style.display='';return;}
  pthCaptionEl.classList.remove('pth-caption-mask');
  if(!trBuilt)buildTranscript();
  /* Beat timeline scaled to actual media duration so cues stay in
     step end to end even when media was re-rendered at new length. */
  var v=virt(),txt='',cueEnd=trLines.length?parseFloat(trLines[trLines.length-1].dataset.t1):0;
  var tot=total();
  if(cueEnd>0&&tot>0&&Math.abs(tot-cueEnd)/cueEnd>0.02)v=v*cueEnd/tot;
  for(var i=0;i<trLines.length;i++){
   if(v<parseFloat(trLines[i].dataset.t1)){txt=trLines[i].textContent;break;}
  }
  if(!txt&&trLines.length)txt=trLines[trLines.length-1].textContent;
  txt=cleanCaptionText(txt);
  if(txt!==lastCaption){lastCaption=txt;pthCaptionEl.textContent=txt;}
  /* One opaque layer always: empty CC-on state still masks burnt-in
     captions, never reveals a dim duplicate underneath. */
  pthCaptionEl.classList.toggle('pth-caption-mask',!txt);
  pthCaptionEl.hidden=false;pthCaptionEl.style.display='';
 }
 setInterval(function(){syncCaption();},100);/*pth-caption-tick*/ var bar=el('div','pth-bar');
 var progress=el('div','pth-progress');
 progress.setAttribute('data-testid','video-progress-bar');
 var rail=el('span','pth-progress-rail');
 var track=el('span','pth-progress-track');
 var thumb=el('span','pth-progress-thumb');
 thumb.id='studio-slider-'+id;thumb.tabIndex=0;
 thumb.setAttribute('role','slider');
 thumb.setAttribute('aria-label','Video Progress');
 thumb.setAttribute('aria-orientation','horizontal');
 thumb.setAttribute('aria-valuemin','0');
 thumb.setAttribute('aria-valuenow','0');
 progress.appendChild(rail);progress.appendChild(track);progress.appendChild(thumb);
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
 var ccBtn=btn('pth-ctrl pth-cc-btn','Captions','CC');
 ccBtn.removeAttribute('title');
 ccBtn.setAttribute('aria-pressed',ccOn?'true':'false');
 ccBtn.classList.toggle('pth-cc-on',ccOn);
 ccBtn.addEventListener('click',function(ev){
  ev.stopPropagation();ccOn=!ccOn;
  try{localStorage.setItem('pth-cc',ccOn?'1':'0');}catch(e){}
  ccBtn.setAttribute('aria-pressed',ccOn?'true':'false');
  ccBtn.classList.toggle('pth-cc-on',ccOn);
  syncCaption();showControls();
 });
 var settingsBtn=btn('pth-ctrl','Settings',icon('gear'));
 settingsBtn.setAttribute('aria-expanded','false');
 var theatreBtn=btn('pth-ctrl','Theatre mode',icon('theatre'));
 theatreBtn.setAttribute('aria-pressed','false');
 var fsBtn=btn('pth-ctrl','Fullscreen',icon('full'));
 /* Coursera reference order: play, volume, back 10, time, forward 10,
    speed, settings, captions, theatre, fullscreen, Previous, Next. */
 [playBtn,muteBtn,volWrap,backBtn2,timeEl,fwdBtn,speedBtn,spacer,ccBtn,settingsBtn,theatreBtn,fsBtn,backBtn,contBtn]
  .forEach(function(n){row.appendChild(n);});
 var settingsPop=el('div','pth-settings-pop');
 settingsPop.hidden=true;
 settingsPop.setAttribute('role','menu');
 settingsPop.setAttribute('aria-label','Player settings');
 player.appendChild(settingsPop);
 function settingsItem(label,fn){
  var b=el('button','pth-settings-item',label);b.type='button';
  b.addEventListener('click',function(ev){ev.stopPropagation();settingsPop.hidden=true;settingsBtn.setAttribute('aria-expanded','false');fn();});
  settingsPop.appendChild(b);return b;
 }
 settingsItem('Transcript',function(){showPanel('Transcript');});
 settingsItem('Notes',function(){showPanel('Notes');});
 settingsItem('Save note',function(){showPanel('Notes');saveBtn.click();});
 settingsBtn.addEventListener('click',function(ev){
  ev.stopPropagation();
  settingsPop.hidden=!settingsPop.hidden;
  settingsBtn.setAttribute('aria-expanded',settingsPop.hidden?'false':'true');
  showControls();
 });
 document.addEventListener('click',function(ev){
  if(!settingsPop.hidden&&!settingsPop.contains(ev.target)){settingsPop.hidden=true;settingsBtn.setAttribute('aria-expanded','false');}
 });
 theatreBtn.addEventListener('click',function(ev){
  ev.stopPropagation();
  var on=layout.classList.toggle('pth-theatre');
  theatreBtn.setAttribute('aria-pressed',on?'true':'false');
  theatreBtn.title=on?'Exit theatre mode':'Theatre mode';
  showControls();
 });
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
 /* Seek: ONE owner, Coursera model (27 Dec 2026). Dragging is
    preview only; release commits once through seekTo, and virt()
    (pendingSeek token in the single seek owner) paints the commit
    target until the media clock reaches it. No second
    state or timer owner. Paused stays paused: commit never plays. */
 var seekState='idle',dragPointerId=null;
 function paintSeek(frac){
  frac=Math.max(0,Math.min(1,frac));
  var pct=(frac*100)+'%';
  progress.style.setProperty('--pth-seek',pct);
  progress.style.setProperty('--progress-bar-hover-progress',pct);
  track.style.width=pct;thumb.style.left=pct;
  var tot=total();
  thumb.setAttribute('aria-valuemax',String(Math.round(tot||0)));
  thumb.setAttribute('aria-valuenow',String(Math.round(frac*(tot||0))));
 }
 function syncSeek(){
  var tot=total(),show=virt();
  if(seekState==='dragging')return;
  if(tot)paintSeek(show/tot);
  timeEl.textContent=fmt(show)+' / '+fmtTotal(tot);
 }
 function fracAt(ev){
  var r=progress.getBoundingClientRect();
  return r.width?Math.max(0,Math.min(1,(ev.clientX-r.left)/r.width)):0;
 }
 var lastScrubAt=0;
 function dragPaint(ev){
  var frac=fracAt(ev);paintSeek(frac);
  var tot=total();
  if(!tot)return;
  var target=frac*tot;
  timeEl.textContent=fmt(target)+' / '+fmtTotal(tot);
  /* Coursera live scrub: scene/caption/frame preview during drag,
     audio untouched until release commits this same target. */
  var s=st();
  if(s){s.scrubPreview=Math.max(0,target-(s.starts[s.scene]||0));studioRefresh(id,s.scrubPreview);}
  var now=Date.now();
  if(now-lastScrubAt>150){lastScrubAt=now;
   /* Coursera exact: drag live-scrubs the one media element frame;
      release commits the same target. Embedded MP4 is that element. */
   if(embedded&&audio&&audio.readyState>=1){try{audio.currentTime=target;}catch(e){}}
   if(videoSeekHook)videoSeekHook(target);}
 }
 progress.addEventListener('pointerdown',function(ev){
  if(ev.button!==undefined&&ev.button!==0)return;
  ev.preventDefault();ev.stopPropagation();
  seekState='dragging';dragPointerId=ev.pointerId;
  player.classList.remove('pth-hide-controls');
  try{progress.setPointerCapture(ev.pointerId);}catch(e){}
  dragPaint(ev);
 });
 function dragMove(ev){
  if(seekState!=='dragging'||ev.pointerId!==dragPointerId)return;
  ev.preventDefault();dragPaint(ev);
 }
 progress.addEventListener('pointermove',dragMove);
 window.addEventListener('pointermove',dragMove);
 function endSeek(ev){
  if(seekState!=='dragging'||ev.pointerId!==dragPointerId)return;
  dragPointerId=null;
  var tot=total();
  seekState='idle';
  var ss=st();if(ss)ss.scrubPreview=null;
  if(tot)seekTo(fracAt(ev)*tot,false);
  syncSeek();showControls();
 }
 progress.addEventListener('pointerup',endSeek);
 window.addEventListener('pointerup',endSeek);
 function cancelSeek(ev){
  if(ev.pointerId!==dragPointerId)return;
  seekState='idle';dragPointerId=null;
  var s=st();
  if(s){s.scrubPreview=null;studioRefresh(id);}
  if(videoSeekHook)videoSeekHook(virt());
  syncSeek();
 }
 progress.addEventListener('pointercancel',cancelSeek);
 window.addEventListener('pointercancel',cancelSeek);
 thumb.addEventListener('keydown',function(ev){
  var step=ev.key==='ArrowRight'?10:ev.key==='ArrowLeft'?-10:0;
  if(step){ev.preventDefault();
   seekTo(Math.max(0,virt()+step),false);syncSeek();}
 });
 canvas.addEventListener('click',function(ev){
  if(ev.target.closest&&ev.target.closest('button,a,input,select,textarea'))return;
  togglePlay();showControls();
 });
 /* Player42: taps on bar/caption/centre gaps do nothing. They must
    not fall through to canvas toggle or any navigation. Only real
    buttons/inputs inside those zones act. */
 player.addEventListener('click',function(ev){
  var t=ev.target;
  if(t.closest&&t.closest('.pth-bar')&&!t.closest('button,a,input,select,textarea')){
   ev.preventDefault();ev.stopPropagation();showControls();
  }
 },true);
 /* auto-hide */
 var hideTimer=null,pthHover=false;
 function showControls(){
  player.classList.remove('pth-hide-controls');
  if(hideTimer)clearTimeout(hideTimer);
  if(audio&&!audio.paused&&!pthHover){
   hideTimer=setTimeout(function(){
    if(audio&&!audio.paused&&!pthHover&&!menuOpen&&seekState==='idle'&&!player.contains(document.activeElement)){
     player.classList.add('pth-hide-controls');
    }
   },3000);
  }
 }
 player.addEventListener('mouseenter',function(){pthHover=true;showControls();});
 player.addEventListener('mouseleave',function(){
  pthHover=false;
  if(audio&&!audio.paused&&!menuOpen&&seekState==='idle')player.classList.add('pth-hide-controls');
 });
 player.addEventListener('focusin',showControls);
 ['mousemove','touchstart'].forEach(function(ev){
  player.addEventListener(ev,showControls,{passive:true});
 });
 /* fullscreen: native, pseudo fallback for iPhone Safari */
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
 fsBtn.addEventListener('click',function(ev){ev.stopPropagation();toggleFs();});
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
 brand.innerHTML='<span class="pth-brand-logo" aria-hidden="true"><svg viewBox="0 0 1024 1024"><circle cx="512" cy="512" r="504" fill="#0B1B30"/><polygon points="512,360 350,300 190,330 190,700 350,665 512,720" fill="#ff5c8a"/><polygon points="512,360 674,300 834,330 834,700 674,665 512,720" fill="#ff5c8a"/><path d="M512 360v360" stroke="#0B1B30" stroke-width="18"/><polygon points="512,150 585,260 540,260 540,390 484,390 484,260 439,260" fill="#ff5c8a"/></svg></span><span class="pth-brand-text">Payments Training Hub</span>';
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
  if(on)showControls();
 }
 function menuItem(label,fn){
  var b=el('button','pth-menu-item',label);b.type='button';
  b.addEventListener('click',function(){setMenu(false);fn(b);});
  menu.appendChild(b);return b;
 }
 var menuPlay=menuItem('Play',function(){togglePlay();});
 menuItem('Restart lesson',function(){seekTo(0,true);});
 menuItem('Course',function(){showPanel('Course');});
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
   if(!settingsPop.hidden){settingsPop.hidden=true;settingsBtn.setAttribute('aria-expanded','false');settingsBtn.focus();}
   setMenu(false);
   if(player.classList.contains('pth-pseudo-fs'))exitFs();
   return;
  }
  var tag=(ev.target&&ev.target.tagName)||'';
  if(/INPUT|TEXTAREA|SELECT/.test(tag)||ev.target.isContentEditable)return;
  var onButton=ev.target&&ev.target.closest&&ev.target.closest('button');
  var onThumb=ev.target&&ev.target.closest&&ev.target.closest('.pth-progress');
  if(ev.key===' '&&onButton)return; /* native button activation, no double toggle */
  if(ev.key===' '||ev.key==='k'){ev.preventDefault();togglePlay();}
  else if(ev.key==='ArrowRight'&&!onThumb)seekTo(virt()+10,false);
  else if(ev.key==='ArrowLeft'&&!onThumb)seekTo(virt()-10,false);
  else if(ev.key==='f')toggleFs();
  else if(ev.key==='m')muteBtn.click();
 });
 /* ---- sync ---- */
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
   menuPlay.textContent=playing?'Pause':'Play';
  }
  var muted=!!(audio&&(audio.muted||audio.volume===0));
  if(muted!==lastMuted){lastMuted=muted;muteBtn.innerHTML=icon(muted?'mute':'vol');}
  muteBtn.setAttribute('aria-label',muted?'Unmute narration':'Mute narration');
  if(audio&&document.activeElement!==vol)vol.value=audio.muted?0:audio.volume;
  speedBtn.textContent=((audio&&audio.playbackRate)||1)+'x';
  markWatched();
  try{var rv=virt(),rt=total();if(rv>10&&(!rt||rv<rt-10))localStorage.setItem('pth-resume-'+bare,String(Math.floor(rv)));}catch(e){}
  progressEl.textContent='Your progress '+watchedPct()+'%';
  syncBeats();syncSeek();syncTranscript(false);syncCaption();
  if(!playing)player.classList.remove('pth-hide-controls');
 }
 if(audio){
  ['timeupdate','seeked','seeking','loadedmetadata','durationchange','ratechange','volumechange','waiting','stalled','canplay','emptied']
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
 try{var savedPos=parseFloat(localStorage.getItem('pth-resume-'+bare)||'0');if(savedPos>10)seekTo(savedPos,false);else try{localStorage.removeItem('pth-resume-'+bare);}catch(e){}}catch(e){}
 window.addEventListener('pagehide',function(){try{var rv=virt();if(rv>10)localStorage.setItem('pth-resume-'+bare,String(Math.floor(rv)));}catch(e){}});
 window.addEventListener('pageshow',function(ev){if(ev.persisted)location.reload();});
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
 /* Plain lessons (ch101-104, no player): same MCQs tab after Notes. */
 document.querySelectorAll('.lesson-main').forEach(function(main){
  if(main.querySelector('.studio[id^="studio-"]')||main.dataset.pthMcq)return;
  var noteEditor=main.querySelector('.note-editor[id^="studio-note-editor-"]');
  if(!noteEditor)return;
  main.dataset.pthMcq='1';
  var lid=noteEditor.id.replace('studio-note-editor-studio-','');
  var tabs=el('div','pth-ltabs');tabs.setAttribute('role','tablist');
  var mcqPanel=el('section','pth-panel pth-mcq-plain');mcqPanel.hidden=true;
  var notesBtn=btn('pth-ltab pth-ltab-on','Notes','Notes');notesBtn.removeAttribute('title');
  var mcqBtn=btn('pth-ltab','MCQs','MCQs');mcqBtn.removeAttribute('title');
  notesBtn.setAttribute('role','tab');mcqBtn.setAttribute('role','tab');
  function plainShow(name){
   notesBtn.classList.toggle('pth-ltab-on',name==='Notes');
   mcqBtn.classList.toggle('pth-ltab-on',name==='MCQs');
   notesBtn.setAttribute('aria-selected',name==='Notes'?'true':'false');
   mcqBtn.setAttribute('aria-selected',name==='MCQs'?'true':'false');
   noteEditor.style.display=name==='Notes'?'':'none';
   mcqPanel.hidden=name!=='MCQs';
   mcqHideBody(main,[tabs,mcqPanel,noteEditor,main.querySelector('.pf-topbar-card')],name==='MCQs');
   if(name==='MCQs')renderMcqs(mcqPanel,lid);
  }
  notesBtn.addEventListener('click',function(){plainShow('Notes');});
  mcqBtn.addEventListener('click',function(){plainShow('MCQs');});
  tabs.appendChild(notesBtn);tabs.appendChild(mcqBtn);
  noteEditor.parentNode.insertBefore(tabs,noteEditor);
  noteEditor.parentNode.insertBefore(mcqPanel,noteEditor.nextSibling);
  window.pfToggleNote=function(){plainShow('Notes');};
 });
 /* zero-flash shell deleted: main paints immediately */
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
else init();
[600,1600].forEach(function(ms){setTimeout(init,ms);});
})();

/* Lesson load speed (30 Dec 2026): non-critical lesson scripts
   (insights, code highlight, enhance, search) are marked
   data-lazy-src in lesson HTML and load on idle after the player,
   never blocking first paint or Play. Transcript is in the page,
   MCQs already fetch on tab open, media is metadata preload. */
(function(){
  var lazy = document.querySelectorAll('script[data-lazy-src]');
  if(!lazy.length) return;
  function loadAll(){
    var chain = Promise.resolve();
    Array.prototype.forEach.call(lazy, function(tag){
      chain = chain.then(function(){ return new Promise(function(resolve){
        var s = document.createElement('script');
        s.src = tag.getAttribute('data-lazy-src');
        s.onload = s.onerror = resolve;
        document.body.appendChild(s);
      });});
    });
    chain.then(function(){
      if(window.PFInsight && PFInsight.init){ try { PFInsight.init(); } catch(e){} }
    });
  }
  if('requestIdleCallback' in window) requestIdleCallback(loadAll, {timeout: 2500});
  else setTimeout(loadAll, 800);
})();
