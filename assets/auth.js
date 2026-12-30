
/* ===== Supabase Auth (sign-in is the first step) ===== */
/* Sign-in is mandatory before any content page: each content page
   carries a gate script in its head that sends a visit with no
   stored session to the sign-in page first, then returns it to the
   requested page. Signing in also saves progress to the learner's
   account so it syncs across devices. No paywall: purchases are not
   currently available. */
var PA_AUTH_CONFIG = {
  enabled: true,
  supabaseUrl: 'https://eofsotgclhwsdwvbbtib.supabase.co',
  supabaseAnonKey: 'sb_publishable_4d5gOEpkTOMp7NadcV9ErA_Ujcc2ahU'
};
var paSupabase = null;
/* Resilient session storage (6 Dec 2026): some iOS in-app browsers
   drop or partition localStorage between pages, so a signed-in
   learner landed on the dashboard as Guest. The session is
   dual-written to first-party cookies (chunked, SameSite=Lax,
   Secure, 30 days) and restored into localStorage on load when
   localStorage has lost it. Cookies are only a fallback copy of
   the same session the browser already held. */
var PA_AUTH_TOKEN_KEY = 'sb-eofsotgclhwsdwvbbtib-auth-token';
var PA_AUTH_COOKIE_CHUNK = 1000;
var PA_AUTH_COOKIE_MAX_AGE = 2592000;
function paAuthCookieBase(key){
  return 'pth_auth_' + String(key).replace(/[^A-Za-z0-9]/g, '_');
}
function paAuthSetCookie(name, value, maxAge){
  try {
    document.cookie = name + '=' + value + '; path=/; max-age=' + maxAge +
      '; SameSite=Lax' + (window.location.protocol === 'https:' ? '; Secure' : '');
  } catch(e){}
}
function paAuthCookieValue(name){
  try {
    var parts = document.cookie ? document.cookie.split(';') : [];
    for(var i = 0; i < parts.length; i++){
      var p = parts[i].replace(/^\s+/, '');
      if(p.indexOf(name + '=') === 0) return p.slice(name.length + 1);
    }
  } catch(e){}
  return null;
}
function paAuthClearCookies(key){
  var base = paAuthCookieBase(key);
  var count = parseInt(paAuthCookieValue(base + '_n') || '0', 10);
  if(isNaN(count) || count < 0) count = 0;
  paAuthSetCookie(base + '_n', '', 0);
  var limit = Math.max(count, 16);
  for(var i = 0; i < limit; i++) paAuthSetCookie(base + '_' + i, '', 0);
}
function paAuthWriteCookies(key, value){
  try {
    var encoded = encodeURIComponent(String(value));
    var chunks = [];
    for(var i = 0; i < encoded.length; i += PA_AUTH_COOKIE_CHUNK){
      chunks.push(encoded.slice(i, i + PA_AUTH_COOKIE_CHUNK));
    }
    if(!chunks.length) chunks.push('');
    var base = paAuthCookieBase(key);
    var oldCount = parseInt(paAuthCookieValue(base + '_n') || '0', 10);
    paAuthSetCookie(base + '_n', String(chunks.length), PA_AUTH_COOKIE_MAX_AGE);
    for(var j = 0; j < chunks.length; j++){
      paAuthSetCookie(base + '_' + j, chunks[j], PA_AUTH_COOKIE_MAX_AGE);
    }
    if(!isNaN(oldCount)){
      for(var k = chunks.length; k < oldCount; k++) paAuthSetCookie(base + '_' + k, '', 0);
    }
  } catch(e){}
}
function paAuthReadCookies(key){
  try {
    var base = paAuthCookieBase(key);
    var count = parseInt(paAuthCookieValue(base + '_n') || '0', 10);
    if(isNaN(count) || count < 1 || count > 32) return null;
    var encoded = '';
    for(var i = 0; i < count; i++){
      var part = paAuthCookieValue(base + '_' + i);
      if(part === null) return null;
      encoded += part;
    }
    return decodeURIComponent(encoded);
  } catch(e){ return null; }
}
function paAuthSessionStamp(raw){
  try {
    var d = JSON.parse(raw);
    if(!d || !d.access_token) return -1;
    return Number(d.expires_at || 0) || 0;
  } catch(e){ return -1; }
}
function paAuthNewerSessionCopy(a, b){
  if(!a) return b || null;
  if(!b) return a;
  if(a === b) return a;
  /* Refresh-token rotation (14 Dec 2026 sudden sign-out): another tab
     may have rotated the session into one copy while the other copy
     still holds the spent refresh token. Always use the copy with
     the later expiry, never the stale one, or the next refresh fails
     with refresh_token_already_used and wipes a valid sign-in. */
  return paAuthSessionStamp(b) > paAuthSessionStamp(a) ? b : a;
}
var paAuthStorage = {
  getItem: function(key){
    var local = null;
    try { local = localStorage.getItem(key); } catch(e){}
    var cookie = paAuthReadCookies(key);
    var value = paAuthNewerSessionCopy(local, cookie);
    if(value && value !== local){
      try { localStorage.setItem(key, value); } catch(e){}
    }
    if(value && value !== cookie) paAuthWriteCookies(key, value);
    return value;
  },
  setItem: function(key, value){
    try { localStorage.setItem(key, value); } catch(e){}
    paAuthWriteCookies(key, value);
  },
  removeItem: function(key){
    try { localStorage.removeItem(key); } catch(e){}
    paAuthClearCookies(key);
  }
};
/* Explicitly persist a just-returned session before navigating
   (6 Dec 2026): in iOS in-app browsers the redirect could race
   the auth client's own storage write, landing the learner on
   the dashboard as Guest. Writing through paAuthStorage puts
   the cookie copy down synchronously first. */
function paAuthPersistSession(session){
  if(!session) return;
  try { paAuthStorage.setItem(PA_AUTH_TOKEN_KEY, JSON.stringify(session)); } catch(e){}
}
/* Restore (or migrate) the session copy before any gate or header
   check on this page runs: auth.js is deferred ahead of
   DOMContentLoaded handlers in bundles.js, so the lesson gate and
   buy prompt see the restored session. */
(function(){
  try {
    var raw = null;
    try { raw = localStorage.getItem(PA_AUTH_TOKEN_KEY); } catch(e){}
    var fromCookie = paAuthReadCookies(PA_AUTH_TOKEN_KEY);
    var newest = paAuthNewerSessionCopy(raw, fromCookie);
    if(newest){
      if(newest !== raw){ try { localStorage.setItem(PA_AUTH_TOKEN_KEY, newest); } catch(e){} }
      if(newest !== fromCookie) paAuthWriteCookies(PA_AUTH_TOKEN_KEY, newest);
    }
  } catch(e){}
})();
function paAuthClientOptions(){
  return { auth: { storage: paAuthStorage, persistSession: true,
    autoRefreshToken: true, detectSessionInUrl: true } };
}
/* One Supabase script load, shared by every caller. Callers that arrive
   while the script is loading queue up instead of appending a second
   script tag (the old code appended one per caller, creating several
   clients on the post-login dashboard load). On any failure the queued
   callbacks get null, so no caller waits forever: the dashboard falls
   back to its sign-in prompt instead of hanging on "Checking your
   sign-in status." */
var paAuthLoadQueue = null;
function paAuthLoadClient(callback){
  if(!PA_AUTH_CONFIG.enabled || !PA_AUTH_CONFIG.supabaseUrl || !PA_AUTH_CONFIG.supabaseAnonKey){ if(callback) callback(null); return; }
  if(paSupabase){ if(callback) callback(paSupabase); return; }
  if(window.supabase && window.supabase.createClient){
    try { paSupabase = window.supabase.createClient(PA_AUTH_CONFIG.supabaseUrl, PA_AUTH_CONFIG.supabaseAnonKey, paAuthClientOptions()); }
    catch(e){ if(callback) callback(null); return; }
    if(callback) callback(paSupabase); return;
  }
  if(paAuthLoadQueue){ if(callback) paAuthLoadQueue.push(callback); return; }
  paAuthLoadQueue = callback ? [callback] : [];
  var s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
  var paAuthLoadDone = false;
  function paAuthLoadFinish(client){
    if(paAuthLoadDone) return;
    paAuthLoadDone = true;
    var q = paAuthLoadQueue; paAuthLoadQueue = null;
    if(client) paAuthRefreshState();
    q.forEach(function(cb){ try { cb(client); } catch(e){} });
  }
  s.onload = function(){
    if(!window.supabase || !window.supabase.createClient){ paAuthLoadFinish(null); return; }
    try { paSupabase = window.supabase.createClient(PA_AUTH_CONFIG.supabaseUrl, PA_AUTH_CONFIG.supabaseAnonKey, paAuthClientOptions()); }
    catch(e){ paSupabase = null; paAuthLoadFinish(null); return; }
    paAuthLoadFinish(paSupabase);
  };
  s.onerror = function(){ paAuthLoadFinish(null); };
  /* A hanging CDN script never fires onload/onerror; without this
     timeout every queued caller (lesson gate included) waits forever
     and Safari shows a blank player. */
  setTimeout(function(){ paAuthLoadFinish(paSupabase || null); }, 6000);
  document.head.appendChild(s);
}
function paAuthHasStoredSession(){
  try {
    var raw = paAuthStorage.getItem(PA_AUTH_TOKEN_KEY);
    if(!raw) return false;
    var data = JSON.parse(raw);
    return !!(data && data.access_token);
  } catch(e){ return false; }
}
/* Where a fresh sign-in lands: the page the gate recorded in ?next=,
   or the dashboard. Only same-site paths are accepted, so a crafted
   link cannot bounce a fresh sign-in to another site. Auth pages are
   never a target: landing back on sign-in after signing in would
   strand the learner. */
function paAuthNextTarget(){
  var fallback = '/dashboard.html';
  try{
    var m = /[?&]next=([^&]*)/.exec(window.location.search || '');
    if(!m) return fallback;
    var target = decodeURIComponent(m[1].replace(/\+/g, ' '));
    if(!target || target.length > 500) return fallback;
    if(target.charAt(0) !== '/' || target.charAt(1) === '/') return fallback;
    if(target.indexOf('\\') !== -1) return fallback;
    if(/[\s\x00-\x1f\x7f]/.test(target)) return fallback;
    var path = target.split(/[?#]/)[0];
    if(path === '/signin.html' || path === '/signin' ||
       path === '/reset-password.html' || path === '/reset-password') return fallback;
    return target;
  }catch(e){ return fallback; }
}
function paAuthShowUI(){
  if(!PA_AUTH_CONFIG.enabled) return;
  var box = document.getElementById('authBox');
  if(box) box.style.display = 'inline-block';
}
function paAuthSyncSignInLinks(signedIn){
  document.querySelectorAll('a[href$="signin"],a[href$="signin.html"],a[href$="/signin"]').forEach(function(a){
    if(a.id==='authSignInLink') return;
    if(signedIn){ if(!a.dataset.paOrigText) a.dataset.paOrigText=a.textContent; a.textContent='Dashboard'; a.href='/dashboard'; }
    else if(a.dataset.paOrigText){ a.textContent=a.dataset.paOrigText; a.href='/signin'; }
  });
}
/* Sign out row at the bottom of the side panel (13 Dec 2026): the
   header button alone was too small to find, and it stayed hidden
   until the async session check finished. One clear row, shown
   only while signed in, on mobile and desktop. */
function paAuthSyncSignOutRow(signedIn){
  try{
    var list = document.querySelector('#pfDrawer .pf-drawer-list');
    if(!list) return;
    var row = document.getElementById('pfDrawerSignOut');
    if(!row){
      row = document.createElement('button');
      row.type = 'button';
      row.id = 'pfDrawerSignOut';
      row.className = 'pf-drawer-row pf-drawer-signout';
      row.innerHTML = '<span class="pf-drawer-icon"><svg class="pf-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg></span><span class="pf-drawer-row-text"><span class="pf-drawer-title">Sign out</span></span>';
      row.addEventListener('click', function(){ paAuthSignOut(); });
      list.appendChild(row);
    }
    row.style.display = signedIn ? 'flex' : 'none';
  }catch(e){}
}
function paAuthStoredUser(){
  try{
    var raw = paAuthStorage.getItem(PA_AUTH_TOKEN_KEY);
    if(!raw) return null;
    var data = JSON.parse(raw);
    if(data && data.access_token && data.user) return data.user;
    if(data && data.access_token) return { email: '' };
  }catch(e){}
  return null;
}
function paAuthShowSignedOut(){ paAuthSyncSignInLinks(false); paAuthSyncSignOutRow(false);
  var st = document.getElementById('authState');
  var inLink = document.getElementById('authSignInLink');
  var dash = document.getElementById('authDashLink');
  var out = document.getElementById('authSignOutBtn');
  if(st){ st.innerHTML = '<span class="pf-acct-label">Welcome</span><span class="pf-acct-main">Not signed in</span>'; st.removeAttribute('title'); }
  var ic0=document.querySelector('#authBox .pf-drawer-profile-icon'); if(ic0&&ic0.dataset.initial){delete ic0.dataset.initial;ic0.innerHTML='<svg class="pf-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="8" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg>';}
  if(inLink) inLink.style.display = 'inline-flex';
  if(dash) dash.style.display = 'none';
  if(out) out.style.display = 'none';
  var cr0=document.querySelector('#authBox .pf-acct-crown'); if(cr0) cr0.remove();
  var box0=document.getElementById('authBox'); if(box0) box0.classList.remove('pf-is-premium');
}
function paAuthShowSignedIn(user){ paAuthSyncSignInLinks(true); paAuthSyncSignOutRow(true);
  var st = document.getElementById('authState');
  var inLink = document.getElementById('authSignInLink');
  var dash = document.getElementById('authDashLink');
  var out = document.getElementById('authSignOutBtn');
  if(st){ var em=user.email||''; st.innerHTML='<span class="pf-acct-label">Signed in</span><span class="pf-acct-main"></span>'; st.querySelector('.pf-acct-main').textContent=em; st.title=em; var ic=document.querySelector('#authBox .pf-drawer-profile-icon'); if(ic&&em){ic.dataset.initial='1';ic.textContent=em.charAt(0).toUpperCase();} }
  if(inLink) inLink.style.display = 'none';
  /* No Dashboard button in the account card once signed in
     (13 Dec 2026): it squeezed the label/email column and wrapped
     "SIGNED IN". My Progress still leads to the dashboard. */
  if(dash) dash.style.display = 'none';
  if(out) out.style.display = 'inline-flex';
}
function paAuthRefreshState(){
  if(!PA_AUTH_CONFIG.enabled) return;
  /* Optimistic signed-in UI from the stored session (14 Dec 2026):
     a slow CDN or validation round-trip must not flash "Not signed
     in" at a signed-in learner. Only a definitive server rejection
     (handled in paAuthValidatedSession) switches the UI out. */
  var stored = paAuthStoredUser();
  if(stored) paAuthShowSignedIn(stored);
  paAuthValidatedSession().then(function(session){
    var user = session && session.user;
    if(user){ paAuthShowSignedIn(user); }
    else if(!paAuthHasStoredSession()) { paAuthShowSignedOut(); }
  }).catch(function(){ if(!paAuthHasStoredSession()) paAuthShowSignedOut(); });
}
/* One OTP request at a time: a double tap used to send two codes, and
   only the newest code worked, so the first code the learner typed
   failed. The flag clears on every outcome, success or failure. */
var paAuthOtpBusy = false;
function paAuthSendOtp(){
  if(!PA_AUTH_CONFIG.enabled || paAuthOtpBusy) return;
  var email = ((document.getElementById('authEmail') || {}).value || '').trim();
  if(!email || email.indexOf('@') === -1){ alert('Enter a valid email first.'); return; }
  var cd = paResendStatus('emailcode', email);
  if(cd.limitReached){ alert('Too many codes sent to this email address. Try again later.'); return; }
  if(!cd.canSend){ return; }
  paAuthOtpBusy = true;
  paAuthLoadClient(function(client){
    if(!client){ paAuthOtpBusy = false; alert('The sign-in service could not be reached. Check your connection and try again.'); return; }
    /* The emailed link must land on a page that loads the Supabase
       client, or the session in the link is never stored: the landing
       page never loads the client for a guest, so a link landing
       there signs nobody in. Dashboard is the proven target (the
       signup and resume flows already use it). */
    client.auth.signInWithOtp({ email: email, options: { emailRedirectTo: window.location.origin + '/dashboard.html', shouldCreateUser: true } }).then(function(res){
      paAuthOtpBusy = false;
      paResendRecord('emailcode', email);
      if(res.error){ alert('Could not send the code: ' + res.error.message); return; }
      var code = document.getElementById('authCode');
      var vb = document.getElementById('authVerifyBtn');
      if(code) code.style.display = 'inline-block';
      if(vb) vb.style.display = 'inline-block';
      alert('Code sent to ' + email + '. Enter the code here, or tap the sign-in link in the email.');
    }).catch(function(err){
      paAuthOtpBusy = false;
      paResendRecord('emailcode', email);
      alert('Could not send the code: ' + (err && err.message ? err.message : 'check your connection and try again.'));
    });
  });
}
function paAuthVerifyOtp(){
  if(!PA_AUTH_CONFIG.enabled || paAuthOtpBusy) return;
  var email = ((document.getElementById('authEmail') || {}).value || '').trim();
  /* Pasted codes often carry spaces or dashes; strip them before
     checking, or a correct code fails. The project issues 8-digit
     codes (Email OTP length 8, 3600 second expiry); 6 to 8 digits
     are accepted as a tolerance. */
  var token = ((document.getElementById('authCode') || {}).value || '').replace(/[\s-]+/g, '');
  if(!email || email.indexOf('@') === -1){ alert('Enter the email address the code was sent to.'); return; }
  if(!token){ alert('Enter the 8-digit code first.'); return; }
  if(!/^\d{6,8}$/.test(token)){ alert('Enter the 8-digit code from your email.'); return; }
  paAuthOtpBusy = true;
  paAuthLoadClient(function(client){
    if(!client){ paAuthOtpBusy = false; alert('The sign-in service could not be reached. Check your connection and try again.'); return; }
    /* A code mailed for a new address comes from the confirm-signup
       template and is a signup token; a code mailed for an existing
       confirmed address is an email token. The code alone does not
       say which, so try email first, then signup. */
    client.auth.verifyOtp({ email: email, token: token, type: 'email' }).then(function(res){
      if(!res.error && res.data && res.data.session){ paAuthVerifyOtpDone(res.data.session); return; }
      client.auth.verifyOtp({ email: email, token: token, type: 'signup' }).then(function(res2){
        paAuthOtpBusy = false;
        if(res2.error){ alert('Code did not work: ' + res2.error.message); return; }
        /* Redirect only once a session really exists. Redirecting on a
           success response with no session would land the learner on a
           dashboard showing the sign-in prompt, looking like the
           post-login breakage the app hit. */
        if(!res2.data || !res2.data.session){ alert('The code was accepted but no sign-in session was created. Please try again.'); return; }
        paAuthVerifyOtpDone(res2.data.session);
      }).catch(function(err){
        paAuthOtpBusy = false;
        alert('The code could not be checked: ' + (err && err.message ? err.message : 'check your connection and try again.'));
      });
    }).catch(function(err){
      /* A network failure on the first attempt is not a wrong code;
         do not spend the fallback attempt on it. */
      paAuthOtpBusy = false;
      alert('The code could not be checked: ' + (err && err.message ? err.message : 'check your connection and try again.'));
    });
  });
}
function paAuthVerifyOtpDone(session){
  paAuthOtpBusy = false;
  paAuthPersistSession(session);
  paAuthRefreshState();
  if(/signin(\.html)?$/.test(window.location.pathname || '')){
    window.location.href = paAuthNextTarget();
  }
}
/* Email and password sign-in (13 Nov 2026, live-test defect): the
   sign-in page offered only an emailed code, so a password set at
   signup or through a reset could never be used. This is the
   password path, alongside the code path. Wrong credentials show
   the generic catalog message, which never says whether the email
   address has an account. */
function paAuthSignInPassword(){
  if(!PA_AUTH_CONFIG.enabled || paSignupState.busy) return;
  paSignupClearError('passwordError');
  var email = ((document.getElementById('passwordEmail') || {}).value || '').trim();
  var pw = (document.getElementById('passwordPassword') || {}).value || '';
  if(!email || email.indexOf('@') === -1){ paSignupShowError('passwordError', 'EMAIL_INVALID'); return; }
  if(!pw){ paSignupShowError('passwordError', 'CREDENTIALS_INVALID'); return; }
  paSignupState.busy = true;
  paAuthLoadClient(function(client){
    if(!client){
      paSignupState.busy = false;
      paSignupShowError('passwordError', 'UNKNOWN_ERROR');
      return;
    }
    client.auth.signInWithPassword({ email: email, password: pw }).then(function(res){
      paSignupState.busy = false;
      if(res.error){
        paSignupShowError('passwordError', paSignupMapSupabaseError(res.error.message));
        return;
      }
      if(!res.data || !res.data.session){
        paSignupShowError('passwordError', 'CREDENTIALS_INVALID');
        return;
      }
      paAuthPersistSession(res.data.session);
      paAuthRefreshState();
      window.location.href = paAuthNextTarget();
    }).catch(function(err){
      paSignupState.busy = false;
      paSignupShowError('passwordError', paSignupMapSupabaseError(err && err.message));
    });
  });
}
function paAuthGoogle(){
  if(!PA_AUTH_CONFIG.enabled) return;
  paAuthLoadClient(function(client){
    if(!client){ alert('The sign-in service could not be reached. Check your connection and try again.'); return; }
    var p = client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + '/dashboard.html' }
    });
    if(p && p.catch){ p.catch(function(err){ alert('Google sign-in could not start: ' + (err && err.message ? err.message : 'please try again.')); }); }
  });
}
/* Sign-out (13 Nov 2026, live-test defect): the old version gated
   on confirm() and reported with alert(). Both dialogs auto-dismiss
   in automated browsers and on some mobile web views, so the button
   looked dead while the session survived reloads. There are no
   dialogs now: sign-out always clears the local session, even if
   the sign-in service cannot be reached, and every page reloads onto
   its signed-out view with signed-out privileges only. The learner's
   progress in this browser stays here, and synced progress stays
   in the account; signing out changes neither. */
function paAuthClearLocalSession(){
  /* Signed-out privileges only (owner rule 15 Dec 2026): clear the
     session AND every cached entitlement copy, or the refreshed
     page still shows premium/owned/admin state from cache. */
  try {
    var keys = [];
    for(var i = 0; i < localStorage.length; i++){ keys.push(localStorage.key(i)); }
    for(var j = 0; j < keys.length; j++){
      if(keys[j] && keys[j].indexOf('sb-eofsotgclhwsdwvbbtib-') === 0){ localStorage.removeItem(keys[j]); }
    }
    localStorage.removeItem('pa-owned-cache-v1');
    localStorage.removeItem('pa-owned-learning paths-v1');
    localStorage.removeItem('pa-owner-preview-v1');
  } catch(e){}
  try {
    var skeys = [];
    for(var m = 0; m < sessionStorage.length; m++){ skeys.push(sessionStorage.key(m)); }
    for(var n = 0; n < skeys.length; n++){
      if(skeys[n] && skeys[n].indexOf('sb-eofsotgclhwsdwvbbtib-') === 0){ sessionStorage.removeItem(skeys[n]); }
    }
  } catch(e){}
  paAuthClearCookies(PA_AUTH_TOKEN_KEY);
  paSupabase = null;
}
function paAuthSignOut(){
  if(!PA_AUTH_CONFIG.enabled) return;
  function finish(){
    paAuthClearLocalSession();
    paAuthShowSignedOut();
    /* Owner rule 15 Dec 2026: sign-out always refreshes the current
       page, on every page, so it re-renders with signed-out
       privileges only (prices and Buy Now back, premium/owned/admin
       state gone, gated lessons locked again). Updating only the
       header left premium content and hidden prices in the DOM. */
    window.location.reload();
  }
  paAuthLoadClient(function(client){
    if(!client){ finish(); return; }
    try {
      var p = client.auth.signOut();
      if(p && p.then){ p.then(function(){ finish(); }).catch(function(){ finish(); }); }
      else { finish(); }
    } catch(e){ finish(); }
  });
}
/* Identity helpers for the dashboard sync (learner-sync.js uses the
   shared client through paAuthLoadClient). They resolve to null while
   signed out, so callers fall back to browser-only data. */
function paAuthCurrentSession(){
  return new Promise(function(resolve){
    if(!PA_AUTH_CONFIG.enabled){ resolve(null); return; }
    paAuthLoadClient(function(client){
      if(!client){ resolve(null); return; }
      client.auth.getSession().then(function(res){
        var sess=res.data && res.data.session ? res.data.session : null;
        if(sess){resolve(sess);return;}
        try{var raw=paAuthStorage.getItem(PA_AUTH_TOKEN_KEY);if(raw){var stored=JSON.parse(raw);if(stored&&stored.user&&(stored.access_token||stored.refresh_token)){resolve(stored);return;}}}catch(e){}
        resolve(null);
      }).catch(function(){
        try{var raw=paAuthStorage.getItem(PA_AUTH_TOKEN_KEY);if(raw){var stored=JSON.parse(raw);if(stored&&stored.user){resolve(stored);return;}}}catch(e){}
        resolve(null);
      });
    });
  });
}
/* A session the server still accepts (13 Nov 2026, live-test
   defect): getSession alone trusts the stored token, so a token
   left over after the account was deleted server-side still
   looked signed in. This resolves to the session only when
   getUser confirms it with the server; a token the server
   rejects is dropped and the result is null. A network failure
   resolves to the stored session, so a lost connection does not
   sign the learner out of the UI. */
/* Only a definitive server rejection drops the stored session
   (6 Dec 2026): a transient network, CORS or 5xx failure in an
   iOS in-app browser used to wipe a just-stored session on page
   load, showing Guest right after a successful sign-in. */
function paAuthIsDefinitiveAuthRejection(error){
  if(!error) return false;
  var status = Number(error.status || error.statusCode || 0);
  if(status === 401 || status === 403) return true;
  var code = String(error.code || '').toLowerCase();
  if(code === 'bad_jwt' || code === 'session_not_found' ||
     code === 'user_not_found' || code === 'refresh_token_not_found' ||
     code === 'refresh_token_already_used' || code === 'invalid_grant'){
    return true;
  }
  var message = String(error.message || error.msg || '').toLowerCase();
  return /invalid (jwt|token|session|claim)|jwt expired|token (has )?expired|session (not found|expired|invalid)|user not found|refresh token.*(not found|already used|invalid)/.test(message);
}
function paAuthValidatedSession(){
  return paAuthCurrentSession().then(function(session){
    if(!session){
      /* getSession can return null after a refresh race in another
         tab rotated the token. If a stored session still exists,
         trust it for UI/access checks instead of signing out. */
      var storedRaw = null;
      try { storedRaw = paAuthStorage.getItem(PA_AUTH_TOKEN_KEY); } catch(e){}
      if(storedRaw && paAuthSessionStamp(storedRaw) >= 0){
        try { return JSON.parse(storedRaw); } catch(e){}
      }
      return null;
    }
    return new Promise(function(resolve){
      paAuthLoadClient(function(client){
        if(!client){ resolve(session); return; }
        client.auth.getUser().then(function(res){
          if(!res.error && res.data && res.data.user){ resolve(session); return; }
          if(res.error && !paAuthIsDefinitiveAuthRejection(res.error)){
            resolve(session); return;
          }
          /* Definitive-looking rejection (14 Dec 2026 sudden
             sign-out): an expired access token or a refresh-token
             rotation race must NOT wipe both stored copies. Try one
             refresh first; only clear when refresh also definitively
             fails AND storage has not been updated by another tab. */
          var beforeRaw = null;
          try { beforeRaw = paAuthStorage.getItem(PA_AUTH_TOKEN_KEY); } catch(e){}
          function afterRefresh(refreshSession, refreshError){
            if(refreshSession){ resolve(refreshSession); return; }
            var nowRaw = null;
            try { nowRaw = paAuthStorage.getItem(PA_AUTH_TOKEN_KEY); } catch(e){}
            if(nowRaw && nowRaw !== beforeRaw &&
               paAuthSessionStamp(nowRaw) > paAuthSessionStamp(beforeRaw)){
              try { resolve(JSON.parse(nowRaw)); return; } catch(e){}
            }
            if(refreshError && paAuthIsDefinitiveAuthRejection(refreshError)){
              paAuthClearLocalSession();
              resolve(null);
            } else {
              resolve(session);
            }
          }
          try {
            client.auth.refreshSession().then(function(rres){
              afterRefresh(rres && rres.data ? rres.data.session : null,
                           rres ? rres.error : null);
            }).catch(function(err){ afterRefresh(null, err); });
          } catch(e){ afterRefresh(null, e); }
        }).catch(function(){ resolve(session); });
      });
    });
  });
}
function paAuthCurrentUserId(){
  return paAuthCurrentSession().then(function(s){
    return (s && s.user) ? s.user.id : null;
  });
}
function paAuthCurrentUserEmail(){
  return paAuthCurrentSession().then(function(s){
    return (s && s.user) ? (s.user.email || '') : '';
  });
}
function paAuthAccessToken(){
  return paAuthCurrentSession().then(function(s){
    return s ? (s.access_token || '') : '';
  });
}
/* Audio URL: public path only. The audio-url Edge Function is not
   deployed with CORS for this origin, so invoking it produced a
   CORS preflight console error on every lesson scene while always
   falling back here anyway (a failed preflight cannot be caught).
   Do not re-add an invoke/fetch to audio-url until that function is
   deployed, answers OPTIONS with Access-Control-Allow-Origin for
   the site origin (and apikey/authorization headers), and is
   verified live; then replace this function in one change. */
function paAudioUrl(publicPath, callback){
  callback(publicPath);
}
/* Copy deterrents on paid lesson content (dormant). They apply only when
   access enforcement is on AND the lesson is paid content. Enforcement is
   off, so they never apply today. */
function paApplyDeterrents(){
  if(typeof PA_ENFORCE_ACCESS === 'undefined' || !PA_ENFORCE_ACCESS) return;
  document.querySelectorAll('.studio').forEach(function(el){
    el.addEventListener('contextmenu', function(e){ e.preventDefault(); });
    el.style.userSelect = 'none';
    el.style.webkitUserSelect = 'none';
  });
}
/* ===== Resend cooldown (bot protection, Phase 1, 13 Nov 2026) ===== */
/* Client-side throttle on every control that sends an auth email:
   the email-code send, the confirmation-link resend, and the
   password-reset send. After each send the control stays disabled
   for 60 seconds with a countdown, and no more than 5 sends per
   hour go to one email address. The send record lives in
   localStorage, keyed by a hash of the email address, never the
   raw address, so the cooldown survives a reload. This is a first
   line of defence only: Supabase Auth enforces its own
   server-side email rate limits behind it. The generic
   no-enumeration replies are unchanged: the cap message describes
   local send attempts only and never says whether an account
   exists. No CAPTCHA: that is Phase 2, after a settings check. */
var PA_RESEND_COOLDOWN_MS = 60 * 1000;
var PA_RESEND_HOURLY_LIMIT = 5;
var PA_RESEND_HOUR_MS = 3600 * 1000;
var PA_RESEND_CAP_MESSAGE = 'Too many emails sent to this address. Try again later.';
/* FNV-1a 32-bit hash, hex. The key must not hold the raw email
   address; a short hash is enough for a local throttle key, and a
   rare collision only shares a cooldown between two addresses. */
function paResendEmailHash(email){
  var h = 0x811c9dc5;
  var s = String(email || '').trim().toLowerCase();
  for(var i = 0; i < s.length; i++){
    h ^= s.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;
  }
  return ('0000000' + h.toString(16)).slice(-8);
}
function paResendKey(kind, email){
  return 'pth.resend.' + kind + '.' + paResendEmailHash(email);
}
function paResendLoad(kind, email){
  try {
    var raw = localStorage.getItem(paResendKey(kind, email));
    if(!raw) return [];
    var stamps = JSON.parse(raw);
    if(!stamps || stamps.length === undefined) return [];
    var out = [];
    for(var i = 0; i < stamps.length; i++){
      var t = Number(stamps[i]);
      if(isFinite(t) && t > 0) out.push(t);
    }
    return out;
  } catch(e){ return []; }
}
function paResendSave(kind, email, stamps){
  try { localStorage.setItem(paResendKey(kind, email), JSON.stringify(stamps)); } catch(e){}
}
/* Send status for one address: canSend, seconds left on the 60
   second cooldown, whether the hourly cap is hit, and minutes
   until the oldest send ages out. Sends older than one hour are
   ignored, so the cap slides instead of resetting on the hour. */
function paResendStatus(kind, email){
  var now = Date.now();
  var stamps = [];
  var loaded = paResendLoad(kind, email);
  for(var i = 0; i < loaded.length; i++){
    if(now - loaded[i] < PA_RESEND_HOUR_MS) stamps.push(loaded[i]);
  }
  if(stamps.length >= PA_RESEND_HOURLY_LIMIT){
    var oldest = stamps[0];
    for(var j = 1; j < stamps.length; j++){ if(stamps[j] < oldest) oldest = stamps[j]; }
    var retryMs = oldest + PA_RESEND_HOUR_MS - now;
    return { canSend: false, cooldownSeconds: 0, limitReached: true,
             limitRetryMinutes: Math.max(1, Math.ceil(retryMs / 60000)) };
  }
  var last = 0;
  for(var k = 0; k < stamps.length; k++){ if(stamps[k] > last) last = stamps[k]; }
  if(last > 0){
    var left = Math.ceil((last + PA_RESEND_COOLDOWN_MS - now) / 1000);
    if(left > 0){
      return { canSend: false, cooldownSeconds: left, limitReached: false, limitRetryMinutes: 0 };
    }
  }
  return { canSend: true, cooldownSeconds: 0, limitReached: false, limitRetryMinutes: 0 };
}
/* Record one send attempt, pruning sends older than one hour first
   so the stored list never grows past the hourly cap plus one.
   Attempts count, not just successes: the point is that rapid
   repeat taps cannot queue email after email. */
function paResendRecord(kind, email){
  var now = Date.now();
  var stamps = [];
  var loaded = paResendLoad(kind, email);
  for(var i = 0; i < loaded.length; i++){
    if(now - loaded[i] < PA_RESEND_HOUR_MS) stamps.push(loaded[i]);
  }
  stamps.push(now);
  paResendSave(kind, email, stamps);
  paResendRefreshControls();
}
/* Show the hourly-cap message in a signup-form error slot. It is a
   plain string, not a catalog code: it describes local send
   attempts only and is shared by every resend control. */
function paResendShowCap(elId){
  var el = document.getElementById(elId);
  if(!el) return;
  el.textContent = PA_RESEND_CAP_MESSAGE;
  el.style.display = 'block';
}
/* Controls that send an auth email. The label must match the button
   text in build-multipage.py: refresh rewrites the label with the
   countdown, then restores it from here. */
var paResendControls = [
  { btnId: 'authSendCodeBtn', inputId: 'authEmail', kind: 'emailcode', label: 'Send code' },
  { btnId: 'authResendCodeBtn', inputId: 'authEmail', kind: 'emailcode', label: 'Send a new code' },
  { btnId: 'resumeResendBtn', inputId: 'resumeEmail', kind: 'confirmation', label: 'Resend confirmation link' },
  { btnId: 'forgotSendBtn', inputId: 'forgotEmail', kind: 'reset', label: 'Send reset link' }
];
function paResendRefreshControls(){
  for(var i = 0; i < paResendControls.length; i++){
    var c = paResendControls[i];
    var btn = document.getElementById(c.btnId);
    if(!btn) continue;
    var input = document.getElementById(c.inputId);
    var email = input ? (input.value || '').trim() : '';
    if(!email || email.indexOf('@') === -1){
      btn.disabled = false;
      btn.textContent = c.label;
      continue;
    }
    var st = paResendStatus(c.kind, email);
    if(st.limitReached){
      btn.disabled = true;
      btn.textContent = c.label + ' (try again in ' + st.limitRetryMinutes + 'm)';
    } else if(st.cooldownSeconds > 0){
      btn.disabled = true;
      btn.textContent = c.label + ' (' + st.cooldownSeconds + 's)';
    } else {
      btn.disabled = false;
      btn.textContent = c.label;
    }
  }
}
/* Start the one-second refresh only on pages that carry a resend
   control (the sign-in page). The email inputs refresh the labels
   as the learner types, so a typed address picks up its own
   stored cooldown at once. */
function paResendInitControls(){
  var present = false;
  for(var i = 0; i < paResendControls.length; i++){
    if(document.getElementById(paResendControls[i].btnId)){ present = true; break; }
  }
  if(!present) return;
  var bound = {};
  for(var j = 0; j < paResendControls.length; j++){
    var inputId = paResendControls[j].inputId;
    if(bound[inputId]) continue;
    bound[inputId] = true;
    var input = document.getElementById(inputId);
    if(input) input.addEventListener('input', paResendRefreshControls);
  }
  paResendRefreshControls();
  setInterval(paResendRefreshControls, 1000);
}
if(document.readyState === 'loading'){
  document.addEventListener('DOMContentLoaded', paResendInitControls);
} else {
  paResendInitControls();
}
/* ===== Email and password signup (13 Nov 2026, OTP removal) ===== */
/* Signup order: email, password, terms acceptance, account creation.
   Supabase sends an email confirmation link; that link is the only
   verification. No phone number is collected, no text message code is sent,
   and no second factor is needed. The case ID is generated here, in
   the browser, at account creation, stored in the account metadata
   (signup_case_id), and shown on the done step, in the welcome
   popup, and in the profile. It is an identifier, not a credential:
   an unfinished signup resumes through the email confirmation link,
   never through the case ID on its own. Error text comes from
   PA_ERROR_MESSAGES, a copy of the canonical catalog in
   audit/ERROR-CODE-CATALOG.md. The email code sign-in above is
   untouched, and paAuthGoogle() stays dormant and uncalled. */
var PA_ERROR_MESSAGES = {
  EMAIL_ALREADY_REGISTERED: 'This email already has an account. Sign in instead.',
  EMAIL_NOT_VERIFIED: 'Verify your email address first. Check your inbox for the confirmation link, or use Resume signup to send it again.',
  EMAIL_INVALID: 'Enter a valid email address.',
  TERMS_NOT_ACCEPTED: 'Accept the terms and conditions to continue.',
  CREDENTIALS_INVALID: 'Email or password does not match our records. The same message appears when your email is not confirmed yet: use Resume signup to resend the confirmation, sign in with an emailed code, or reset your password.',
  SESSION_EXPIRED: 'Your session expired. Sign in again.',
  UNKNOWN_ERROR: 'Something went wrong. Try again, and contact support if it keeps happening.',
  REQUEST_INVALID: 'That request does not look right. Check the details and try again.',
  UNAUTHENTICATED: 'Your sign-in has expired. Sign in again and try once more.',
  SERVER_NOT_CONFIGURED: 'This service is not available right now. Please try again later.',
  DELETION_FAILED: 'Your account could not be deleted. Nothing was changed. Please try again.',
  CASCADE_FAILED: 'Your account could not be fully deleted, so nothing was changed. Please try again or contact support.',
  METHOD_NOT_ALLOWED: 'That request is not allowed.',
  PASSWORD_TOO_SHORT: 'Your password must be at least 8 characters.',
  PASSWORD_MISMATCH: 'The two passwords do not match. Type the same password twice.',
  EMAIL_CONFIRMATION_RESENT: 'If that email address has an unfinished signup, a confirmation link is on its way. Check your inbox.',
  PASSWORD_RESET_SENT: 'If an account exists for that email address, a password reset link is on its way. Check your inbox, Spam and Promotions folders. If it is in Spam or Promotions, mark it as Not spam, then open the reset link.',
  RESET_LINK_INVALID: 'This password reset link has expired or was already used. Request a new one.',
  PASSWORD_SAME_AS_OLD: 'Your new password is the same as your current password. Choose a different password.',
  PASSWORD_WEAK: 'That password is too weak. Choose a stronger password with at least 8 characters, using a mix of letters, numbers and symbols.',
  PASSWORD_RATE_LIMIT: 'Too many attempts. Wait a few minutes, then try again.',
  NETWORK_ERROR: 'Could not reach the server. Check your connection and try again.',
  LINK_INVALID: 'That sign-in link has expired or was already used. Request a new emailed code.'
};
var PA_SIGNUP_WELCOME_PENDING_KEY = 'pth.welcome.pending.v1';
var PA_SIGNUP_WELCOME_SHOWN_KEY = 'pth.welcome.shown.v1';
var paSignupState = { caseId: '', busy: false };
var PA_SIGNUP_CASE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/* Case IDs are generated in the browser at account creation: "PF-"
   plus 6 characters from the catalog alphabet, which drops I, L, O,
   0, and 1 so an ID read aloud cannot be confused. There is no
   server case store, so uniqueness is best effort; the ID is an
   identifier shown to the learner, never a credential. */
function paSignupGenerateCaseId(){
  var out = 'PF-';
  try {
    var bytes = new Uint8Array(6);
    if(window.crypto && window.crypto.getRandomValues){
      window.crypto.getRandomValues(bytes);
      for(var i = 0; i < 6; i++){ out += PA_SIGNUP_CASE_ALPHABET[bytes[i] % PA_SIGNUP_CASE_ALPHABET.length]; }
      return out;
    }
  } catch(e){}
  for(var j = 0; j < 6; j++){ out += PA_SIGNUP_CASE_ALPHABET[Math.floor(Math.random() * PA_SIGNUP_CASE_ALPHABET.length)]; }
  return out;
}
function paSignupErrorMessage(code, serverMessage){
  return PA_ERROR_MESSAGES[code] || serverMessage || PA_ERROR_MESSAGES.UNKNOWN_ERROR;
}
function paSignupShowError(elId, code, serverMessage){
  var el = document.getElementById(elId);
  if(!el) return;
  el.textContent = paSignupErrorMessage(code, serverMessage);
  el.style.display = 'block';
}
/* Show every failing check at once (15 Nov 2026, fix 13): the form
   used to stop at the first failure, so a learner fixed one problem
   only to be told about the next. Each message comes from
   PA_ERROR_MESSAGES, rendered as a list. */
function paSignupShowErrors(elId, codes){
  var el = document.getElementById(elId);
  if(!el) return;
  el.innerHTML = '';
  var ul = document.createElement('ul');
  codes.forEach(function(code){
    var li = document.createElement('li');
    li.textContent = paSignupErrorMessage(code);
    ul.appendChild(li);
  });
  el.appendChild(ul);
  el.style.display = 'block';
}
function paSignupClearError(elId){
  var el = document.getElementById(elId);
  if(el){ el.textContent = ''; el.style.display = 'none'; }
}
/* Generic status text for the resume and forgot-password forms. The
   message is the same whether or not the email has an account, so
   the response cannot be used to probe for accounts. */
function paSignupShowStatus(elId, code){
  var el = document.getElementById(elId);
  if(!el) return;
  var message = PA_ERROR_MESSAGES[code] || PA_ERROR_MESSAGES.UNKNOWN_ERROR;
  el.textContent = '';
  if(code === 'PASSWORD_RESET_SENT'){
    message.split(/(Spam|Promotions|Not spam)/g).forEach(function(part){
      if(!part) return;
      if(part === 'Spam' || part === 'Promotions' || part === 'Not spam'){
        var strong = document.createElement('strong');
        strong.className = 'pf-mail-folder';
        strong.textContent = part;
        el.appendChild(strong);
      } else {
        el.appendChild(document.createTextNode(part));
      }
    });
  } else {
    el.textContent = message;
  }
  el.style.display = 'block';
}
function paSignupHideStatus(elId){
  var el = document.getElementById(elId);
  if(el){ el.textContent = ''; el.style.display = 'none'; }
}
function paSignupShowStep(stepId){
  var steps = document.querySelectorAll('.pa-signup-step');
  for(var i = 0; i < steps.length; i++){ steps[i].style.display = 'none'; }
  var el = document.getElementById(stepId);
  if(el) el.style.display = 'block';
}
function paSignupShowCaseId(boxId, textId){
  var box = document.getElementById(boxId);
  var text = document.getElementById(textId);
  if(text) text.textContent = paSignupState.caseId;
  if(box) box.style.display = 'block';
}
function paSignupMapSupabaseError(message){
  var text = String(message || '');
  if(/already registered/i.test(text) || /already exists/i.test(text)) return 'EMAIL_ALREADY_REGISTERED';
  if(/invalid login credentials/i.test(text)) return 'CREDENTIALS_INVALID';
  if(/email not confirmed/i.test(text)) return 'EMAIL_NOT_VERIFIED';
  if(/expired/i.test(text)) return 'SESSION_EXPIRED';
  return 'UNKNOWN_ERROR';
}
function paSignupCreateAccount(){
  if(paSignupState.busy) return;
  paSignupClearError('signupError');
  var email = ((document.getElementById('signupEmail') || {}).value || '').trim();
  var pw1 = (document.getElementById('signupPassword') || {}).value || '';
  var pw2 = (document.getElementById('signupPassword2') || {}).value || '';
  var terms = document.getElementById('signupTerms');
  var problems = [];
  if(!email || email.indexOf('@') === -1) problems.push('EMAIL_INVALID');
  if(pw1.length < 8) problems.push('PASSWORD_TOO_SHORT');
  if(pw1 !== pw2) problems.push('PASSWORD_MISMATCH');
  if(!terms || !terms.checked) problems.push('TERMS_NOT_ACCEPTED');
  if(problems.length){ paSignupShowErrors('signupError', problems); return; }
  paSignupState.busy = true;
  paSignupState.caseId = paSignupGenerateCaseId();
  paAuthLoadClient(function(client){
    if(!client){
      paSignupState.busy = false;
      paSignupShowError('signupError', 'UNKNOWN_ERROR');
      return;
    }
    client.auth.signUp({
      email: email,
      password: pw1,
      options: {
        data: {
          signup_case_id: paSignupState.caseId,
          terms_accepted_at: new Date().toISOString()
        },
        emailRedirectTo: window.location.origin + '/dashboard.html'
      }
    }).then(function(res){
      paSignupState.busy = false;
      if(res.error){
        paSignupShowError('signupError', paSignupMapSupabaseError(res.error.message));
        return;
      }
      var newUser = res.data && res.data.user;
      /* GoTrue returns a bare user with no session when Confirm email
         is ON: that is a successful signup, and the done step below
         is the right state. If a session came back (confirmation
         off), the learner is already signed in, so go straight to
         the target instead of showing check-your-email. */
      if(res.data && res.data.session){
        paAuthPersistSession(res.data.session);
        paAuthRefreshState();
        if(/signin(\.html)?$/.test(window.location.pathname || '')){
          window.location.href = paAuthNextTarget();
        }
        return;
      }
      /* Duplicate detection from server timestamps. The empty
         identities signal is disproved: genuine new signups carry
         an empty identities list too. A confirmed address, or a
         confirmation sent more than 120 seconds after creation,
         proves the account already existed. Never show the done
         step for a duplicate: claiming the account was created
         and an email was sent, when neither happened, is wrong
         information. Show the already-registered message on the
         form instead, pointing at sign-in. */
      var isDuplicate = false;
      if(newUser){
        if(newUser.email_confirmed_at || newUser.confirmed_at){
          isDuplicate = true;
        } else {
          var createdMs = Date.parse(newUser.created_at || '');
          var sentMs = Date.parse(newUser.confirmation_sent_at || '');
          if(!isNaN(createdMs) && !isNaN(sentMs) && (sentMs - createdMs) > 120000){
            isDuplicate = true;
          }
        }
      }
      if(isDuplicate){
        paSignupShowError('signupError', 'EMAIL_ALREADY_REGISTERED');
        return;
      }
      paWelcomeArm(paSignupState.caseId);
      paResendRecord('confirmation', email);
      paSignupShowCaseId('signupDoneCaseBox', 'signupDoneCaseIdText');
      paSignupShowStep('signupDone');
      paAuthRefreshState();
    }).catch(function(err){
      paSignupState.busy = false;
      paSignupShowError('signupError', paSignupMapSupabaseError(err && err.message));
    });
  });
}
/* Resume: resend the email confirmation link. An unfinished signup
   is one whose email was never confirmed; the confirmation link in
   the learner's inbox is the resume path. The reply is the same
   generic message whether or not the email has an unfinished
   signup, so it cannot be used to probe for accounts. Only a
   sign-in service failure shows an error instead. */
function paResumeResendConfirmation(){
  if(paSignupState.busy) return;
  paSignupClearError('resumeError');
  paSignupHideStatus('resumeStatus');
  var email = ((document.getElementById('resumeEmail') || {}).value || '').trim();
  if(!email || email.indexOf('@') === -1){ paSignupShowError('resumeError', 'EMAIL_INVALID'); return; }
  var resumeCd = paResendStatus('confirmation', email);
  if(resumeCd.limitReached){ paResendShowCap('resumeError'); return; }
  if(!resumeCd.canSend){ return; }
  paSignupState.busy = true;
  paAuthLoadClient(function(client){
    if(!client){
      paSignupState.busy = false;
      paSignupShowError('resumeError', 'UNKNOWN_ERROR');
      return;
    }
    client.auth.resend({
      type: 'signup',
      email: email,
      options: { emailRedirectTo: window.location.origin + '/dashboard.html' }
    }).then(function(){
      paSignupState.busy = false;
      paResendRecord('confirmation', email);
      paSignupShowStatus('resumeStatus', 'EMAIL_CONFIRMATION_RESENT');
    }).catch(function(){
      paSignupState.busy = false;
      paResendRecord('confirmation', email);
      paSignupShowStatus('resumeStatus', 'EMAIL_CONFIRMATION_RESENT');
    });
  });
}
/* Forgot password: send a Supabase password-reset email with a reset
   link to the reset-password page. The reply is the same generic
   message for a valid email and an unknown one, so it cannot be
   used to probe for accounts. No text message, no code. Only a sign-in
   service failure shows an error instead. */
function paForgotSendReset(){
  if(paSignupState.busy) return;
  paSignupClearError('forgotError');
  paSignupHideStatus('forgotStatus');
  var email = ((document.getElementById('forgotEmail') || {}).value || '').trim();
  if(!email || email.indexOf('@') === -1){ paSignupShowError('forgotError', 'EMAIL_INVALID'); return; }
  var forgotCd = paResendStatus('reset', email);
  if(forgotCd.limitReached){ paResendShowCap('forgotError'); return; }
  if(!forgotCd.canSend){ return; }
  paSignupState.busy = true;
  paAuthLoadClient(function(client){
    if(!client){
      paSignupState.busy = false;
      paSignupShowError('forgotError', 'UNKNOWN_ERROR');
      return;
    }
    client.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + '/reset-password.html'
    }).then(function(){
      paSignupState.busy = false;
      paResendRecord('reset', email);
      paSignupShowStatus('forgotStatus', 'PASSWORD_RESET_SENT');
    }).catch(function(){
      paSignupState.busy = false;
      paResendRecord('reset', email);
      paSignupShowStatus('forgotStatus', 'PASSWORD_RESET_SENT');
    });
  });
}
/* Reset-password page: the reset link opens reset-password.html with
   a recovery session (URL hash tokens, or a ?code= PKCE code). The
   form shows only when a recovery session exists; otherwise the
   learner sees the expired-link message and a way back to request
   a new link. The new password follows the signup rules: at least
   8 characters, typed twice. */
function paResetMapError(error){
  /* Right error for the right problem: Supabase error code first,
     then the message text. Same-as-old must never read as a generic
     failure. Order matters: specific password problems before the
     broad expired/invalid link check. */
  var code = String((error && error.code) || '');
  var text = String((error && error.message) || error || '');
  if(code === 'same_password' || /different from the old password/i.test(text) ||
     /same as (your |the )?(current|old) password/i.test(text)) return 'PASSWORD_SAME_AS_OLD';
  if(code === 'weak_password' || /password.*(too weak|should contain|must contain)/i.test(text)) return 'PASSWORD_WEAK';
  if(/password should be at least/i.test(text) || /password.*too short/i.test(text)) return 'PASSWORD_TOO_SHORT';
  if(code.indexOf('rate_limit') !== -1 || /rate limit|too many (requests|attempts)/i.test(text)) return 'PASSWORD_RATE_LIMIT';
  if(/failed to fetch|network|load failed/i.test(text)) return 'NETWORK_ERROR';
  if(code === 'session_expired' || code === 'refresh_token_not_found' ||
     /expired|invalid|session.*(missing|not found)|auth session/i.test(text)) return 'RESET_LINK_INVALID';
  return 'UNKNOWN_ERROR';
}
/* Strict recovery gating (13 Nov 2026, live-test defect): the form
   shows ONLY when this page was opened through a password-reset
   link and a session was established for it. The old check trusted
   any stored session, so on an expired or already used link the
   form still opened (a session left over from an earlier sign-in)
   and a password change was claimed as a success. Now a recovery
   signal in the URL is required, a URL error always shows the
   invalid state, and the submit handler refuses to run without
   the flag set here. */
var paResetRecoveryValid = false;
function paResetPasswordInit(){
  paResetRecoveryValid = false;
  var checking = document.getElementById('resetChecking');
  var form = document.getElementById('resetForm');
  var invalid = document.getElementById('resetInvalid');
  var invalidText = document.getElementById('resetInvalidText');
  function showInvalid(code){
    if(checking) checking.style.display = 'none';
    if(form) form.style.display = 'none';
    if(invalidText) invalidText.textContent = PA_ERROR_MESSAGES[code] || PA_ERROR_MESSAGES.UNKNOWN_ERROR;
    if(invalid) invalid.style.display = 'block';
  }
  function showForm(){
    paResetRecoveryValid = true;
    if(checking) checking.style.display = 'none';
    if(invalid) invalid.style.display = 'none';
    if(form) form.style.display = 'block';
    var pw = document.getElementById('resetPassword');
    if(pw) pw.focus();
  }
  /* Read the recovery signal before touching the client: an error
     in the URL means Supabase already rejected the link, and a
     visit with no recovery signal at all (no type=recovery hash,
     no PKCE code) is not a reset, even for a signed-in learner. */
  var hashParams = null;
  var queryParams = null;
  try { hashParams = new URLSearchParams((window.location.hash || '').replace(/^#/, '')); } catch(e){ hashParams = null; }
  try { queryParams = new URLSearchParams(window.location.search || ''); } catch(e){ queryParams = null; }
  var urlError = (hashParams && (hashParams.get('error') || hashParams.get('error_code'))) ||
                 (queryParams && (queryParams.get('error') || queryParams.get('error_code')));
  if(urlError){ showInvalid('RESET_LINK_INVALID'); return; }
  var code = queryParams ? queryParams.get('code') : null;
  var isRecovery = (hashParams && hashParams.get('type') === 'recovery') || !!code;
  if(!isRecovery){ showInvalid('RESET_LINK_INVALID'); return; }
  paAuthLoadClient(function(client){
    if(!client){ showInvalid('UNKNOWN_ERROR'); return; }
    function checkSession(){
      client.auth.getSession().then(function(res){
        var session = res.data && res.data.session;
        if(session){ showForm(); }
        else { showInvalid('RESET_LINK_INVALID'); }
      }).catch(function(){ showInvalid('RESET_LINK_INVALID'); });
    }
    if(code){
      client.auth.exchangeCodeForSession(code).then(function(res){
        if(res.error){ showInvalid('RESET_LINK_INVALID'); return; }
        checkSession();
      }).catch(function(){ showInvalid('RESET_LINK_INVALID'); });
      return;
    }
    checkSession();
  });
}
function paResetPasswordSubmit(){
  if(paSignupState.busy) return;
  /* The gate: without a validated recovery session the submit is
     refused outright, so an invalid link can never claim success. */
  if(!paResetRecoveryValid){
    paSignupShowError('resetError', 'RESET_LINK_INVALID');
    return;
  }
  paSignupClearError('resetError');
  var pw1 = (document.getElementById('resetPassword') || {}).value || '';
  var pw2 = (document.getElementById('resetPassword2') || {}).value || '';
  if(pw1.length < 8){ paSignupShowError('resetError', 'PASSWORD_TOO_SHORT'); return; }
  if(pw1 !== pw2){ paSignupShowError('resetError', 'PASSWORD_MISMATCH'); return; }
  paSignupState.busy = true;
  paAuthLoadClient(function(client){
    if(!client){
      paSignupState.busy = false;
      paSignupShowError('resetError', 'UNKNOWN_ERROR');
      return;
    }
    /* Re-check the session at submit time: the flag alone is not
       trusted if the session went away since the form opened. */
    client.auth.getSession().then(function(sessRes){
      var session = sessRes.data && sessRes.data.session;
      if(!session){
        paSignupState.busy = false;
        paSignupShowError('resetError', 'RESET_LINK_INVALID');
        return null;
      }
      return client.auth.updateUser({ password: pw1 });
    }).then(function(res){
      if(!res) return;
      paSignupState.busy = false;
      if(res.error){
        paSignupShowError('resetError', paResetMapError(res.error));
        return;
      }
      var form = document.getElementById('resetForm');
      var done = document.getElementById('resetDone');
      if(form) form.style.display = 'none';
      if(done) done.style.display = 'block';
      paResetRecoveryValid = false;
      paAuthRefreshState();
    }).catch(function(err){
      paSignupState.busy = false;
      paSignupShowError('resetError', paResetMapError(err));
    });
  });
}
/* ===== My Purchases (13 Nov 2026, live-test defect) ===== */
/* The drawer "My Purchases" row used to link to pricing.html, the
   sales page, so a completed purchase never surfaced in the
   account UI. This page reads the signed-in learner's own
   user_purchases rows (product, store, purchase date, access-until date, status) and
   renders them, with an empty state and a signed-out prompt. The
   product names match content/bundles.json; an unknown product id
   is shown as stored, never dropped. */
var PA_PURCHASE_PRODUCT_NAMES = {
  'mt-mx-pack': 'ISO 20022 Transformation Pack',
  'com.paymentstraininghub.app.mt-mx-pack': 'ISO 20022 Transformation Pack',
  'com.paymentstraininghub.app.part-1': 'Part 1: Foundations of Money and Payments',
  'com.paymentstraininghub.app.part-2': 'Part 2: How Payments Move',
  'com.paymentstraininghub.app.part-3': 'Part 3: Messages: SWIFT MT, ISO 20022 and Standards',
  'com.paymentstraininghub.app.part-4': 'Part 4: Cross-Border Payments and Correspondent Banking',
  'com.paymentstraininghub.app.part-5': 'Part 5: Clearing, Settlement, Liquidity and Reconciliation',
  'com.paymentstraininghub.app.part-6': 'Part 6: Exceptions, Investigations, Returns and Claims',
  'com.paymentstraininghub.app.part-7': 'Part 7: Cards and Customer Payments',
  'com.paymentstraininghub.app.part-8': 'Part 8: Architecture, APIs, Hubs and Engineering',
  'com.paymentstraininghub.app.part-9': 'Part 9: The Business Analyst at Work',
  'com.paymentstraininghub.app.part-10': 'Part 10: Emerging Payments and the Future',
  'com.paymentstraininghub.app.group-1': 'Group 1: Payments Foundations',
  'com.paymentstraininghub.app.group-2': 'Group 2: Messages and Cross-Border Payments',
  'com.paymentstraininghub.app.group-3': 'Group 3: Clearing, Settlement and Exceptions',
  'com.paymentstraininghub.app.group-4': 'Group 4: Cards, Architecture and Engineering',
  'com.paymentstraininghub.app.group-5': 'Group 5: The BA at Work and Emerging Payments',
  'com.paymentstraininghub.app.studio': 'BA/PO Studio',
  'com.paymentstraininghub.app.simulator': 'Payment Simulator',
  'com.paymentstraininghub.app.investigation-lab': 'Investigation Lab',
  'com.paymentstraininghub.app.practice': 'Practice Experiences',
  'com.paymentstraininghub.app.interview': 'Interview Ready',
  'com.paymentstraininghub.app.integrated': 'The Integrated Course',
  'com.paymentstraininghub.app.capstone': 'Capstone Case Studies',
  'com.paymentstraininghub.app.part-1.renewal': 'Part 1: Foundations of Money and Payments (renewal)',
  'com.paymentstraininghub.app.part-2.renewal': 'Part 2: How Payments Move (renewal)',
  'com.paymentstraininghub.app.part-3.renewal': 'Part 3: Messages: SWIFT MT, ISO 20022 and Standards (renewal)',
  'com.paymentstraininghub.app.part-4.renewal': 'Part 4: Cross-Border Payments and Correspondent Banking (renewal)',
  'com.paymentstraininghub.app.part-5.renewal': 'Part 5: Clearing, Settlement, Liquidity and Reconciliation (renewal)',
  'com.paymentstraininghub.app.part-6.renewal': 'Part 6: Exceptions, Investigations, Returns and Claims (renewal)',
  'com.paymentstraininghub.app.part-7.renewal': 'Part 7: Cards and Customer Payments (renewal)',
  'com.paymentstraininghub.app.part-8.renewal': 'Part 8: Architecture, APIs, Hubs and Engineering (renewal)',
  'com.paymentstraininghub.app.part-9.renewal': 'Part 9: The Business Analyst at Work (renewal)',
  'com.paymentstraininghub.app.part-10.renewal': 'Part 10: Emerging Payments and the Future (renewal)',
  'com.paymentstraininghub.app.group-1.renewal': 'Group 1: Payments Foundations (renewal)',
  'com.paymentstraininghub.app.group-2.renewal': 'Group 2: Messages and Cross-Border Payments (renewal)',
  'com.paymentstraininghub.app.group-3.renewal': 'Group 3: Clearing, Settlement and Exceptions (renewal)',
  'com.paymentstraininghub.app.group-4.renewal': 'Group 4: Cards, Architecture and Engineering (renewal)',
  'com.paymentstraininghub.app.group-5.renewal': 'Group 5: The BA at Work and Emerging Payments (renewal)',
  'com.paymentstraininghub.app.studio.renewal': 'BA/PO Studio (renewal)',
  'com.paymentstraininghub.app.simulator.renewal': 'Payment Simulator (renewal)',
  'com.paymentstraininghub.app.investigation-lab.renewal': 'Investigation Lab (renewal)',
  'com.paymentstraininghub.app.practice.renewal': 'Practice Experiences (renewal)',
  'com.paymentstraininghub.app.interview.renewal': 'Interview Ready (renewal)',
  'com.paymentstraininghub.app.integrated.renewal': 'The Integrated Course (renewal)',
  'com.paymentstraininghub.app.capstone.renewal': 'Capstone Case Studies (renewal)'
};
var PA_PURCHASE_STORE_NAMES = {
  'payu': 'PayU',
  'cashfree': 'Cashfree',
  'owner': 'Owner access',
  'paypal': 'PayPal',
  'apple': 'Apple',
  'play': 'Google Play',
  'upi': 'UPI'
};
function paPurchasesProductName(productId){
  var id = String(productId || '');
  if(PA_PURCHASE_PRODUCT_NAMES[id]) return PA_PURCHASE_PRODUCT_NAMES[id];
  if(PA_PURCHASE_PRODUCT_NAMES['com.paymentstraininghub.app.' + id]) return PA_PURCHASE_PRODUCT_NAMES['com.paymentstraininghub.app.' + id];
  return id || 'Course learning path';
}
function paPurchasesEscape(text){
  return String(text == null ? '' : text)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function paPurchasesDate(iso){
  try {
    var d = new Date(iso);
    if(isNaN(d.getTime())) return String(iso || '');
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch(e){ return String(iso || ''); }
}
function paPurchasesInit(){
  var checking = document.getElementById('paPurchasesChecking');
  var signedOut = document.getElementById('paPurchasesSignedOut');
  var content = document.getElementById('paPurchasesContent');
  var empty = document.getElementById('paPurchasesEmpty');
  var table = document.getElementById('paPurchasesTable');
  var rows = document.getElementById('paPurchasesRows');
  function showSignedOut(){
    if(checking) checking.style.display = 'none';
    if(content) content.style.display = 'none';
    if(signedOut) signedOut.style.display = 'block';
  }
  function showError(){
    if(checking) checking.style.display = 'none';
    if(signedOut) signedOut.style.display = 'none';
    if(content) content.style.display = 'block';
    paSignupShowError('paPurchasesError', 'UNKNOWN_ERROR');
  }
  var purchasesUser = null;
  function purchasesViaClient(){
    return new Promise(function(resolve){
      paAuthLoadClient(function(client){
        if(!client){ resolve(null); return; }
        client.auth.getSession().then(function(res){
          var user = res.data && res.data.session && res.data.session.user;
          if(!user){ resolve({signedOut:true}); return null; }
          purchasesUser = user;
          return client.from('user_purchases')
            .select('product_id, store, purchased_at, expires_at, status')
            .eq('user_id', user.id)
            .order('purchased_at', { ascending: false });
        }).then(function(resp){ resolve(resp || null); }).catch(function(){ resolve(null); });
      });
    });
  }
  function purchasesDirect(){
    var sess = (typeof paStoredSession === 'function') ? paStoredSession() : null;
    if(!sess || !sess.access_token || !sess.user) return Promise.resolve(null);
    purchasesUser = sess.user;
    var cfg = (typeof PA_AUTH_CONFIG !== 'undefined' && PA_AUTH_CONFIG) || {};
    var base = cfg.supabaseUrl || 'https://eofsotgclhwsdwvbbtib.supabase.co';
    var key = cfg.supabaseAnonKey || 'sb_publishable_4d5gOEpkTOMp7NadcV9ErA_Ujcc2ahU';
    return fetch(base + '/rest/v1/user_purchases?select=product_id,store,purchased_at,expires_at,status&user_id=eq.' + encodeURIComponent(sess.user.id) + '&order=purchased_at.desc',
      {headers:{'apikey':key,'Authorization':'Bearer '+sess.access_token}})
      .then(function(r){ if(!r.ok) throw new Error('rest '+r.status); return r.json(); })
      .then(function(data){ return {data:data, error:null}; })
      .catch(function(){ return null; });
  }
  purchasesDirect().then(function(resp){ return resp || purchasesViaClient(); }).then(function(resp){
      if(resp && resp.signedOut){ showSignedOut(); return; }
      if(!resp) return;
      if(resp.error){ showError(); return; }
      var rawList = resp.data || [];
      if(purchasesUser && typeof paIsOwnerUser === 'function' && paIsOwnerUser(purchasesUser)
         && !rawList.some(function(r){ return /mt-mx-pack/.test(String(r && r.product_id || '')); })){
        rawList = rawList.concat([{product_id:'mt-mx-pack', store:'owner', purchased_at:'', expires_at:null, status:'active'}]);
      }
      var byProduct = {}, order = [];
      rawList.forEach(function(row){
        var key = paPurchasesProductName(row && row.product_id).toLowerCase().replace(/\(renewal\)/g,'').replace(/[^a-z0-9]+/g,' ').trim();
        var expiry = row && row.expires_at ? Date.parse(row.expires_at) : Infinity;
        if(isNaN(expiry)) expiry = -Infinity;
        if(!byProduct[key]){ byProduct[key] = row; order.push(key); }
        else {
          var cur = byProduct[key];
          var curExpiry = cur && cur.expires_at ? Date.parse(cur.expires_at) : Infinity;
          if(isNaN(curExpiry)) curExpiry = -Infinity;
          if(expiry > curExpiry || (expiry === curExpiry && Date.parse(row.purchased_at || 0) > Date.parse(cur.purchased_at || 0))) byProduct[key] = row;
        }
      });
      var list = order.map(function(key){ return byProduct[key]; });
      if(checking) checking.style.display = 'none';
      if(content) content.style.display = 'block';
      if(!list.length){
        if(table) table.style.display = 'none';
        if(empty) empty.style.display = 'block';
        return;
      }
      if(empty) empty.style.display = 'none';
      var h = '';
      for(var i = 0; i < list.length; i++){
        var row = list[i] || {};
        var status = String(row.status || '');
        var badge = status === 'active' ? 'pa-badge' : 'pa-badge pa-badge-muted';
        h += '<tr><td>' + paPurchasesEscape(paPurchasesProductName(row.product_id)) + '</td>'
          + '<td>' + paPurchasesEscape(PA_PURCHASE_STORE_NAMES[String(row.store || '').toLowerCase()] || row.store || '') + '</td>'
          + '<td>' + paPurchasesEscape(paPurchasesDate(row.purchased_at)) + '</td>'
          + '<td>' + paPurchasesEscape(row.expires_at ? paPurchasesDate(row.expires_at) : '') + '</td>'
          + '<td><span class="' + badge + '">' + paPurchasesEscape(status) + '</span></td></tr>';
      }
      if(rows) rows.innerHTML = h;
      if(table) table.style.display = 'table';
    }).catch(function(){ showError(); });
}
/* ===== Welcome popup (owner addition, 13 Nov 2026) ===== */
/* Armed at registration only, shown once on the first signed-in
   dashboard landing, auto-dismissing after about 3 seconds. The
   shown flag is set and the pending marker cleared BEFORE the
   popup renders, so it cannot show twice. Per-browser by design:
   localStorage does not follow the learner to another device. */
function paWelcomeArm(caseId){
  try {
    if(localStorage.getItem(PA_SIGNUP_WELCOME_SHOWN_KEY)) return;
    if(caseId) localStorage.setItem(PA_SIGNUP_WELCOME_PENDING_KEY, caseId);
  } catch(e){}
}
function paWelcomeMaybeShow(){
  var pending = null;
  try {
    if(localStorage.getItem(PA_SIGNUP_WELCOME_SHOWN_KEY)) return;
    pending = localStorage.getItem(PA_SIGNUP_WELCOME_PENDING_KEY);
    if(!pending) return;
    localStorage.setItem(PA_SIGNUP_WELCOME_SHOWN_KEY, '1');
    localStorage.removeItem(PA_SIGNUP_WELCOME_PENDING_KEY);
  } catch(e){ return; }
  if(document.getElementById('paWelcomeOverlay')) return;
  var overlay = document.createElement('div');
  overlay.id = 'paWelcomeOverlay';
  overlay.className = 'pa-welcome-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', 'Welcome to Payments Training Hub');
  var card = document.createElement('div');
  card.className = 'pa-welcome-card';
  var heading = document.createElement('div');
  heading.className = 'pa-welcome-heading';
  heading.textContent = 'Congratulations, and welcome to Payments Training Hub!';
  var caseLine = document.createElement('div');
  caseLine.className = 'pa-welcome-line';
  caseLine.textContent = 'Your case ID is ';
  var caseStrong = document.createElement('strong');
  caseStrong.textContent = pending;
  caseLine.appendChild(caseStrong);
  caseLine.appendChild(document.createTextNode(' Keep it for future reference.'));
  var next = document.createElement('div');
  next.className = 'pa-welcome-line';
  next.textContent = 'Next step: browse courses, or finish your profile from the dashboard.';
  var actions = document.createElement('div');
  actions.className = 'pa-welcome-actions';
  var browse = document.createElement('a');
  browse.className = 'pa-welcome-btn';
  browse.href = 'courses';
  browse.textContent = 'Browse courses';
  var cont = document.createElement('button');
  cont.type = 'button';
  cont.className = 'pa-welcome-btn pa-welcome-continue';
  cont.textContent = 'Continue';
  actions.appendChild(browse);
  actions.appendChild(cont);
  card.appendChild(heading);
  card.appendChild(caseLine);
  card.appendChild(next);
  card.appendChild(actions);
  overlay.appendChild(card);
  document.body.appendChild(overlay);
  var dismissed = false;
  function dismiss(){
    if(dismissed) return;
    dismissed = true;
    if(timer) clearTimeout(timer);
    if(overlay.parentNode) overlay.parentNode.removeChild(overlay);
  }
  var timer = setTimeout(dismiss, 3000);
  overlay.addEventListener('click', dismiss);
}
/* ===== Email confirmation dialog (13 Nov 2026, owner request) ===== */
/* After the learner clicks the email confirmation link, the landing
   must say so clearly. When dashboard.html loads with a fresh
   session from a confirmation link (the URL hash carries
   type=signup or type=invite with an access token), a one-time
   dialog shows a checkmark, "Your email is confirmed", one line
   saying the account is active, and a Continue button. The dialog
   carries no access: it only reports the landing, and the Supabase
   client still validates the token itself.
   Show-once: the hash is cleared with history.replaceState and a
   session flag is set, but ONLY after the client confirms a
   session was established. Clearing the hash first would stop the
   Supabase client reading it, so the session would never be
   established. The flag is the second guard, for a return through
   the back button with the hash intact. A reload never shows the
   dialog again: the hash is gone and the flag is set.
   Sequencing with the welcome popup: the dialog goes first and
   the welcome popup shows only after the dialog is dismissed, so
   the two never overlap. This function always calls afterDismiss
   exactly once: on dialog dismissal, or at once when no dialog
   will show. If the dialog is left open, the welcome popup stays
   pending for the next dashboard load, because its pending flag
   is cleared only when it actually shows. */
var PA_CONFIRM_DIALOG_FLAG_KEY = 'pth.confirmDialog.shown.v1';
/* Sign-in page callback recovery (16 Nov 2026): an emailed sign-in
   link can arrive at the sign-in page with its callback buried inside
   the ?next= target (the gate redirects a gated landing carrying
   ?code= or a hash into ?next=), where the Supabase client never
   looks. Recover it here: complete the callback on this page, then
   go to the target without the callback params. Direct hash and
   ?code= callbacks on this page are handled by the client itself and
   the signed-in check; only error callbacks and buried callbacks
   need this handler. Returns true when a callback was found and
   handled (the caller must skip its normal signed-in check). */
function paAuthCallbackTarget(raw){
  /* Same validation as paAuthNextTarget, applied to a decoded inner
     target: same-site path only, auth pages never targets. */
  try {
    if(!raw || raw.length > 500) return null;
    if(raw.charAt(0) !== '/' || raw.charAt(1) === '/' || raw.indexOf('\\') !== -1) return null;
    if(/^(https?:)?\/\//i.test(raw)) return null;
    var pathOnly = raw.split('#')[0].split('?')[0];
    if(/(^|\/)signin(\.html)?$/.test(pathOnly) || /(^|\/)reset-password(\.html)?$/.test(pathOnly) || /(^|\/)verify(\.html)?$/.test(pathOnly)) return null;
    return raw;
  } catch(e){ return null; }
}
function paAuthHandleSigninCallback(){
  var handled = false;
  var showLinkError = false;
  try {
    var hashParams = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
    if(hashParams.get('error')) showLinkError = true;
    var query = new URLSearchParams(window.location.search || '');
    if(query.get('error')) showLinkError = true;
    var nextRaw = query.get('next');
    var inner = null;
    var innerCode = null;
    var innerTokens = null;
    if(nextRaw){
      /* URLSearchParams already percent-decoded the value once, which
         undoes the gate's single encoding; do not decode again. */
      var decoded = nextRaw;
      var fragAt = decoded.indexOf('#');
      if(fragAt !== -1){
        var fragParams = new URLSearchParams(decoded.slice(fragAt + 1));
        if(fragParams.get('access_token')){
          innerTokens = { access_token: fragParams.get('access_token'), refresh_token: fragParams.get('refresh_token') || '' };
          inner = decoded.slice(0, fragAt) || '/';
        } else if(fragParams.get('error')){
          showLinkError = true;
          inner = decoded.slice(0, fragAt) || '/';
        }
      }
      if(!innerTokens && !inner){
        var qAt = decoded.indexOf('?');
        if(qAt !== -1){
          var innerQuery = new URLSearchParams(decoded.slice(qAt + 1));
          if(innerQuery.get('code')){
            innerCode = innerQuery.get('code');
            innerQuery.delete('code');
            var rest = innerQuery.toString();
            inner = decoded.slice(0, qAt) + (rest ? '?' + rest : '');
          } else if(innerQuery.get('error')){
            showLinkError = true;
            inner = decoded.slice(0, qAt) || '/';
          }
        }
      }
    }
    if(innerTokens || innerCode){
      handled = true;
      var target = paAuthCallbackTarget(inner) || '/dashboard.html';
      paAuthLoadClient(function(client){
        if(!client){ paSignupShowError('passwordError', 'LINK_INVALID'); return; }
        function finish(res){
          if(res && !res.error && res.data && res.data.session){
            paAuthRefreshState();
            window.location.href = target;
          } else {
            paSignupShowError('passwordError', 'LINK_INVALID');
          }
        }
        if(innerTokens){
          client.auth.setSession(innerTokens).then(finish).catch(function(){ paSignupShowError('passwordError', 'LINK_INVALID'); });
        } else {
          client.auth.exchangeCodeForSession(innerCode).then(finish).catch(function(){ paSignupShowError('passwordError', 'LINK_INVALID'); });
        }
      });
      return true;
    }
    if(showLinkError){
      paSignupShowError('passwordError', 'LINK_INVALID');
      handled = true;
    }
  } catch(e){}
  return handled;
}
function paConfirmDialogMaybeShow(afterDismiss){
  function done(){
    if(afterDismiss){ try { afterDismiss(); } catch(e){} }
  }
  try {
    if(sessionStorage.getItem(PA_CONFIRM_DIALOG_FLAG_KEY)){ done(); return; }
  } catch(e){}
  var hashParams = null;
  try { hashParams = new URLSearchParams((window.location.hash || '').replace(/^#/, '')); } catch(e){ hashParams = null; }
  var type = hashParams ? hashParams.get('type') : null;
  var hasToken = !!(hashParams && hashParams.get('access_token'));
  /* Signup and invite links show the confirmation dialog. Magiclink
     and email links (emailed-code sign-in) sign the learner in with
     no dialog, but the hash must still be cleared once the session
     is confirmed, or a refresh replays the link. Other hash types
     are left alone. */
  var isConfirm = (type === 'signup' || type === 'invite');
  var isSigninLink = (type === 'magiclink' || type === 'email');
  if(!hasToken || (!isConfirm && !isSigninLink)){ done(); return; }
  if(document.getElementById('paConfirmOverlay')){ done(); return; }
  paAuthLoadClient(function(client){
    if(!client){ done(); return; }
    client.auth.getSession().then(function(res){
      var session = res.data && res.data.session;
      if(!session){ done(); return; }
      try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch(e){}
      try { sessionStorage.setItem(PA_CONFIRM_DIALOG_FLAG_KEY, '1'); } catch(e){}
      if(!isConfirm){ done(); return; }
      var overlay = document.createElement('div');
      overlay.id = 'paConfirmOverlay';
      overlay.className = 'pa-confirm-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-label', 'Email confirmed');
      var card = document.createElement('div');
      card.className = 'pa-confirm-card';
      var check = document.createElement('div');
      check.className = 'pa-confirm-check';
      check.setAttribute('aria-hidden', 'true');
      check.textContent = '✓';
      var heading = document.createElement('div');
      heading.className = 'pa-confirm-heading';
      heading.textContent = 'Your email is confirmed';
      var line = document.createElement('div');
      line.className = 'pa-confirm-line';
      line.textContent = 'Your account is now active and ready to use.';
      var actions = document.createElement('div');
      actions.className = 'pa-confirm-actions';
      var cont = document.createElement('button');
      cont.type = 'button';
      cont.className = 'pa-confirm-btn';
      cont.textContent = 'Continue';
      actions.appendChild(cont);
      card.appendChild(check);
      card.appendChild(heading);
      card.appendChild(line);
      card.appendChild(actions);
      overlay.appendChild(card);
      document.body.appendChild(overlay);
      var dismissed = false;
      function dismiss(){
        if(dismissed) return;
        dismissed = true;
        if(overlay.parentNode) overlay.parentNode.removeChild(overlay);
        done();
      }
      cont.addEventListener('click', dismiss);
      overlay.addEventListener('click', function(e){ if(e.target === overlay) dismiss(); });
      try { cont.focus(); } catch(e){}
    }).catch(function(){ done(); });
  });
}
/* Load the Supabase client only when it is needed: on the sign-in and
   dashboard pages, or when a session is already stored. Visitors on
   public pages without a session never load it, so those pages stay
   as fast as before. */
(function(){
  if(!PA_AUTH_CONFIG.enabled) return;
  var path = window.location.pathname || '';
  var needsAuth = /signin\.html$/.test(path) || /dashboard\.html$/.test(path) || /reset-password\.html$/.test(path);
  if(needsAuth || paAuthHasStoredSession()){
    paAuthShowUI();
    /* Show Sign out at once from the stored session; the async
       server check below still corrects it if the session is dead. */
    var storedUser = paAuthStoredUser();
    if(storedUser) paAuthShowSignedIn(storedUser);
    paAuthRefreshState();
  }
  else { paAuthShowSignedOut(); }
})();

document.addEventListener('DOMContentLoaded',function(){ paAuthRefreshState(); setTimeout(paAuthRefreshState,1500); });
document.addEventListener('pth:main-loaded',function(){ paAuthRefreshState(); });
/* Floating support button: highlighted, bottom-right, for signed-in and signed-out users alike.
   The homepage Query/Support section is removed; this is the support entry point. */
document.addEventListener('DOMContentLoaded',function(){
  if(document.getElementById('pf-support-float')) return;
  if(/\/(support|contact)(\.html)?\/?$/.test(location.pathname)) return;
  var st=document.createElement('style');
  st.textContent='#pf-support-float{position:fixed;right:18px;bottom:calc(18px + env(safe-area-inset-bottom,0px));z-index:9998;display:inline-flex;align-items:center;gap:8px;padding:13px 20px;border-radius:999px;background:linear-gradient(135deg,#f6c453,#e8a020);color:#0a1f44;font:700 15px/1.1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;text-decoration:none;box-shadow:0 10px 28px rgba(232,160,32,.55),0 0 0 3px rgba(246,196,83,.35);border:2px solid #fff3d6;transition:transform .18s ease,box-shadow .18s ease}'
    +'#pf-support-float:hover,#pf-support-float:focus-visible{transform:translateY(-2px);box-shadow:0 14px 34px rgba(232,160,32,.65),0 0 0 5px rgba(246,196,83,.45);outline:none}'
    +'@media(max-width:760px){#pf-support-float{right:14px;bottom:calc(84px + env(safe-area-inset-bottom,0px));padding:12px 17px;font-size:14px}}'
    +'@media(prefers-reduced-motion:reduce){#pf-support-float{transition:none}}'
    +'body.pf-home #pf-support-float,body.pf-pricing #pf-support-float{padding:10px 14px;font-size:13px;right:14px;bottom:calc(14px + env(safe-area-inset-bottom,0px))}'
    +'body.pth-native-player #pf-support-float{padding:8px;font-size:0;gap:0;right:12px;bottom:calc(176px + env(safe-area-inset-bottom,0px));z-index:80}'
    +'@media(max-width:760px){body.pth-native-player #pf-support-float{bottom:calc(150px + env(safe-area-inset-bottom,0px));padding:8px 11px;font-size:12px}}';
  document.head.appendChild(st);
  var a=document.createElement('a');
  a.id='pf-support-float'; a.href='/support';
  a.setAttribute('aria-label','Need help? Open Help and Support');
  var compact=/^\/(pricing\/?)?$/.test(location.pathname);a.title='Need help?';a.innerHTML='<span aria-hidden="true" style="display:inline-flex;width:20px;height:20px;border-radius:50%;background:#0a1f44;color:#f6c453;align-items:center;justify-content:center;font-size:13px;font-weight:800">?</span>'+(compact?'':' Need help?');
  document.body.appendChild(a);
});

document.addEventListener('DOMContentLoaded',function(){
  paAuthValidatedSession().then(function(session){
    if(!session||!session.user||document.getElementById('pa-welcome')) return;
    var name=(session.user.user_metadata&&(session.user.user_metadata.full_name||session.user.user_metadata.name))||'';
    name=String(name).replace(/[<>&"']/g,function(c){return {'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c];});
    if(!name){ var e=session.user.email||''; name=e.split('@')[0].replace(/[._+].*$/,''); name=name?name.charAt(0).toUpperCase()+name.slice(1):'there'; }
    var owned=document.getElementById('pa-owned-banner');
    var last=null;try{last=JSON.parse(localStorage.getItem('pa-last-lesson')||'null')}catch(e){} var cont=last&&last.url?'<a href="'+last.url+'" style="color:#8A6D1F;font-weight:700;text-decoration:underline;text-underline-offset:3px">Continue lesson: '+(last.title||'last lesson')+'</a>':'<a href="/courses/bundle-the-integrated-course" style="color:#8A6D1F;font-weight:700">Continue learning</a>';
    if(owned){ owned.innerHTML='Welcome back, '+name+'. '+cont; return; } if(false){ owned.innerHTML='x <a href="/courses/bundle-the-integrated-course" style="color:#8A6D1F;font-weight:700;text-decoration:underline;text-underline-offset:3px">Continue learning</a>'; return; }
    var b=document.createElement('div'); b.id='pa-welcome';
    b.style.cssText='background:#F7F9FC;color:#172337;border:1px solid #DCE3EC;border-left:3px solid #C9A326;border-radius:10px;padding:12px 18px;margin:0 auto 14px;font-size:13px;font-weight:550;box-shadow:0 1px 2px rgba(11,23,42,.04)';
    var cachedOwned=false;try{var c=JSON.parse(localStorage.getItem('pa-owned-cache-v1')||'null');cachedOwned=!!(c&&(c.isAdmin||(c.owned&&c.owned.integrated)));}catch(e){}
    if(cachedOwned){b.innerHTML='Welcome back, '+name+'. '+cont;}
    else{b.innerHTML='Welcome back, '+name+'. '+cont;}
    var main=document.querySelector('main')||document.body; main.insertBefore(b,main.firstChild);
  }).catch(function(){});
});

document.addEventListener('DOMContentLoaded',function(){if(document.body&&document.body.classList.contains('pth-checkout-page'))return;var st=document.createElement('style');st.textContent='.pf-book-position{display:inline-block;background:#0B1B30;color:#F6D365!important;border:1px solid #C9A326;border-radius:999px;padding:7px 14px;font-size:15px!important;font-weight:800!important;margin:10px 0}.pf-agenda-label{font-size:15px!important;font-weight:800!important}html.pf-dark body{background:#0B1220!important;color:#F3F4F6!important}html.pf-dark #start-here>div,html.pf-dark .flagship,html.pf-dark .section,html.pf-dark .pf-stripe-card,html.pf-dark #pa-path,html.pf-dark #pa-welcome,html.pf-dark #pa-lesson-tracker,html.pf-dark #pa-owned-banner,html.pf-dark .card,html.pf-dark .pf-card,html.pf-dark .fw-card,html.pf-dark .course-card,html.pf-dark .bundle-card{background:#111827!important;color:#F3F4F6!important;border-color:#374151!important}html.pf-dark :is(#pa-path,#pa-welcome,#pa-lesson-tracker,#pa-owned-banner) :is(h1,h2,h3,p,li,span,b,strong,small){color:#F3F4F6!important}html.pf-dark #pa-path a,html.pf-dark #pa-welcome a{color:#F6D365!important}html.pf-dark .pf-book-position,html.pf-dark .pf-book-position *{color:#F6D365!important}html.pf-dark .pf-btn-primary,html.pf-dark .pf-btn-primary *{color:#fff!important}';document.head.appendChild(st);});
/* Lesson tracker: hierarchy position + resume last lesson */
document.addEventListener('DOMContentLoaded',function(){try{
 var m=location.pathname.match(/\/lessons\/(ch(\d+)s(\d+))/);var last=null;
 try{last=JSON.parse(localStorage.getItem('pa-last-lesson')||'null')}catch(e){}
 if(m){
  var crumbs=document.querySelector('.crumbs');var title=(document.querySelector('h1')||{}).textContent||document.title;
  var module='';if(crumbs){var links=crumbs.querySelectorAll('a');if(links.length)module=links[links.length-1].textContent.trim();}
  var ids={};document.querySelectorAll('a[href]').forEach(function(a){var h=a.getAttribute('href')||'';var mm=h.match(new RegExp('ch'+m[2]+'s(\\d+)'));if(mm)ids[parseInt(mm[1],10)]=1;});
  var nums=Object.keys(ids).map(Number).sort(function(a,b){return a-b});var cur=parseInt(m[3],10);
  if(nums.indexOf(cur)<0)nums.push(cur),nums.sort(function(a,b){return a-b});
  var pos=nums.indexOf(cur)+1,total=nums.length;
  try{localStorage.setItem('pa-last-lesson',JSON.stringify({url:location.pathname,title:title.trim(),module:module,pos:pos,total:total,ts:Date.now()}))}catch(e){}
  if(crumbs&&!document.getElementById('pa-lesson-tracker')){
   var d=document.createElement('div');d.id='pa-lesson-tracker';
   d.style.cssText='margin:10px 0 16px;padding:10px 14px;border:1px solid #DCE3EC;border-left:3px solid #C9A326;border-radius:10px;background:#F7F9FC;color:#172337;font-size:13px';
   var pct=total?Math.round(pos/total*100):0;
   d.innerHTML='<div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><span><b>'+(module||'Module')+'</b></span><span>Lesson '+pos+' of '+total+' in this module</span></div><div style="height:6px;background:#E3E9F2;border-radius:99px;margin-top:8px"><div style="height:6px;width:'+pct+'%;background:#C9A326;border-radius:99px"></div></div>';
   crumbs.parentNode.insertBefore(d,crumbs.nextSibling);
  }
 }else if(last&&last.url){
  var fix=function(){document.querySelectorAll('a').forEach(function(a){if(a.textContent.trim()==='Continue learning'){a.href=last.url;a.textContent='Continue: '+last.title;}});};
  fix();setTimeout(fix,1200);setTimeout(fix,3500);
 }
}catch(e){}});

/* Integrated path: 10 parts in order, resume first */
document.addEventListener('DOMContentLoaded',function(){try{
 if(!/bundle-the-integrated-course/.test(location.pathname))return;
 if(document.getElementById('pa-path'))return;
 var parts=[['Part 1','Foundations of Money and Payments','/courses/bundle-part-1-foundations-of-money-and-payments'],['Part 2','How Payments Move','/courses/bundle-part-2-how-payments-move'],['Part 3','Messages, SWIFT, MT, ISO 20022 and Standards','/courses/bundle-part-3-messages-swift-mt-iso-20022-and-standards'],['Part 4','Cross-Border Payments and Correspondent Banking','/courses/bundle-part-4-cross-border-payments-and-correspondent-banking'],['Part 5','Clearing, Settlement, Liquidity and Reconciliation','/courses/bundle-part-5-clearing-settlement-liquidity-and-reconciliation'],['Part 6','Exceptions, Investigations, Returns and Claims','/courses/bundle-part-6-exceptions-investigations-returns-and-claims'],['Part 7','Cards and Customer Payments','/courses/bundle-part-7-cards-and-customer-payments'],['Part 8','Architecture, APIs, Hubs and Engineering','/courses/bundle-part-8-architecture-apis-hubs-and-engineering'],['Part 9','The Business Analyst at Work','/courses/bundle-part-9-the-business-analyst-at-work'],['Part 10','Emerging Payments and the Future','/courses/bundle-part-10-emerging-payments-and-the-future']];
 var last=null;try{last=JSON.parse(localStorage.getItem('pa-last-lesson')||'null')}catch(e){}
 var d=document.createElement('section');d.id='pa-path';
 d.style.cssText='margin:18px 0;padding:18px;border:1px solid #DCE3EC;border-left:3px solid #C9A326;border-radius:12px;background:#F7F9FC;color:#172337';
 var h='<h2 style="margin:0 0 6px">Start learning here</h2><p style="margin:0 0 12px">This is one course, numbered <b>Part &gt; Module &gt; Lesson</b>. Start at <b>Part 1, Module 1, Lesson 1</b>, finish each module in order, then move to the next part, through Part 10. Full numbered contents are below under Course contents.</p><p style="margin:0 0 14px"><a href="/lessons/ch1s1" style="font-weight:800;color:#8A6D1F">Start Module 1, Lesson 1</a> &middot; <a href="#course-contents" style="font-weight:700">See Part 1 to Part 10 contents</a></p>';
 if(last&&last.url)h+='<p style="margin:0 0 14px"><a href="'+last.url+'" style="font-weight:700;color:#8A6D1F">Resume: '+last.title+'</a>'+(last.chapter?' <span>in '+last.chapter+'</span>':'')+'</p>';
 h+='<ol style="margin:0;padding-left:22px;line-height:1.9">'+parts.map(function(p){return '<li><a href="'+p[2]+'"><b>'+p[0]+':</b> '+p[1]+'</a></li>'}).join('')+'</ol>';
 d.innerHTML=h;
 var main=document.querySelector('main')||document.body;var h1=main.querySelector('h1');
 if(h1&&h1.parentNode)h1.parentNode.insertBefore(d,h1.nextSibling);else main.insertBefore(d,main.firstChild);
}catch(e){}});


/* Pro Pack popup + upgrade banner (11 Dec 2026, owner order).
   Popup: signed-in registered users and existing buyers only, at most
   once every 3 days per user per browser; dismissing (X, Later,
   backdrop, Escape) or clicking the CTA restarts the 3-day timer.
   Never on lesson pages, checkout/payment, sign-in or Career Vault.
   Never for Pro Pack owners. Career Vault owners get the Rs 2,500 / $30 upgrade.
   Full-price Integrated buyers (₹2,977, or previous full price
   ₹2,999, / $36.99 recorded) get the ₹800 / $10 upgrade; other
   Integrated buyers get Career Vault ₹1,277 / $15.99; registered
   non-buyers get Pro Pack ₹3,777 / $46.99. Fail-closed on price: no recorded full amount,
   no ₹800 offer. */
document.addEventListener('DOMContentLoaded',function(){
  var path=location.pathname||'';
  var popupAllowed=!/(\/lessons?\/|lesson|payment|checkout|signin|signup|career-vault)/i.test(path);
  paAuthLoadClient(function(client){
    if(!client) return;
    var currentUser=null;
    client.auth.getSession().then(function(res){
      var user=res.data&&res.data.session&&res.data.session.user;
      if(!user) return null;
      currentUser=user;
      return client.from('user_purchases').select('*').eq('user_id',user.id);
    }).then(function(resp){
      if(!currentUser||!resp||resp.error||!resp.data) return;
      var rows=resp.data.filter(function(r){
        var st=String(r.status||'').toLowerCase();
        if(/cancel|refund|revok|expired|failed/.test(st)) return false;
        if(r.expires_at&&Date.parse(r.expires_at)<=Date.now()) return false;
        return true;
      });
      var rowId=function(r){return String(r.product_id||r.bundle_id||r.product||r.sku||'').toLowerCase().replace(/_/g,'-');};
      var paidAllInOne=rows.some(function(r){
        var cur=String(r.currency||'').toUpperCase();
        var minor=Number(r.amount_minor);
        var amt=Number(r.amount_paid!=null?r.amount_paid:(r.amount!=null?r.amount:(r.price_paid!=null?r.price_paid:r.price)));
        return ((minor===377700||minor===369900||minor===379900||minor===3699||minor===359900)&&(!cur||cur==='INR'))||(minor===4699||minor===4599&&cur==='USD')||((amt===3777||amt===3699||amt===3799||amt===3599)&&(!cur||cur==='INR'))||(amt===46.99&&cur==='USD');
      });
      var cachedAllInOne=false;
      try{var oc=JSON.parse(localStorage.getItem('pa-owned-cache-v1')||'null');cachedAllInOne=!!(oc&&(oc.isAdmin||(oc.owned&&(oc.owned['all-in-one']||oc.owned['all-in-one-upgrade']||oc.owned['career-vault']))));}catch(e){}
      var hasVault=rows.some(function(r){return /career-vault/.test(rowId(r));});
      var alreadyVault=!!(currentUser.app_metadata&&currentUser.app_metadata.is_admin)||cachedAllInOne||paidAllInOne||rows.some(function(r){return /all-in-one/.test(rowId(r));})||(hasVault&&rows.some(function(r){return /integrated/.test(rowId(r));}));
      var hasIntegrated=rows.some(function(r){return /integrated/.test(rowId(r));});
      var fullPrice=rows.some(function(r){
        if(!/integrated/.test(rowId(r))) return false;
        var cur=String(r.currency||'').toUpperCase();
        var minor=Number(r.amount_minor);
        if(minor>0) return ((minor===297700||minor===289900||minor===299900)&&(!cur||cur==='INR'))||(minor===3699||minor===3599&&cur==='USD');
        var amt=Number(r.amount_paid!=null?r.amount_paid:(r.amount!=null?r.amount:(r.price_paid!=null?r.price_paid:r.price)));
        return ((amt===2977||amt===2899||amt===2999)&&(!cur||cur==='INR'))||(amt===36.99&&cur==='USD');
      });
      var el=document.getElementById('pth-upgrade');
      var upgradeOk=!alreadyVault&&fullPrice;
      window.__pthUpgradeEligible=upgradeOk;
      if(el){
        if(upgradeOk){ el.hidden=false; el.style.setProperty('display','flex','important'); el.removeAttribute('aria-hidden'); }
        else { el.hidden=true; el.style.setProperty('display','none','important'); }
      }
      var hasMT=rows.some(function(r){return /mt-mx-pack/.test(rowId(r));});var isAdminUser=(typeof paIsOwnerUser==='function')?paIsOwnerUser(currentUser):!!(currentUser.app_metadata&&currentUser.app_metadata.is_admin);if(!popupAllowed||hasMT||isAdminUser) return;if(alreadyVault&&hasMT) return;
      var key='pthAllInOnePopupAt:'+currentUser.id;
      var last=0; try{ last=+localStorage.getItem(key)||0; }catch(e){}
      if(Date.now()-last<3*864e5) return;
      var cur='INR';
      var paidCur=rows.map(function(r){return String(r.currency||'').toUpperCase();}).filter(Boolean)[0];
      if(paidCur) cur=paidCur==='USD'?'USD':'INR';
      else { try{ var tz=Intl.DateTimeFormat().resolvedOptions().timeZone||''; cur=(tz==='Asia/Kolkata'||tz==='Asia/Calcutta'||/-IN\b/i.test(navigator.language||''))?'INR':'USD'; }catch(e){} }
      var money=function(inr,usd){ return cur==='USD'?('$'+usd):('\u20B9'+inr); };
      var cert=' Verifiable certificate included: pass any of the 3 Certification Assessments (30 questions, 60 minutes, pass 24) and add your certificate to LinkedIn.';
      var offer;
      if(upgradeOk) offer={badge:'CERTIFICATE INCLUDED',title:'Complete your Pro Pack',body:'You already have the Integrated Course. Add Career Vault interview preparation for the extra amount below.'+cert,price:money('800','10'),was:money('1,277','15.99'),note:'Extra to upgrade \u00B7 1 year access',cta:'Upgrade to Pro Pack',href:'/payment?bundle=all-in-one-upgrade'};
      else if(hasIntegrated&&!hasVault) offer={badge:'CERTIFICATE INCLUDED',title:'Complete your Pro Pack',body:'You already have the Integrated Course. Add Career Vault interview preparation.'+cert,price:money('1,277','15.99'),was:money('1,999','15.99'),note:'Extra to add Career Vault \u00B7 1 year access',cta:'Add Career Vault',href:'/payment?bundle=career-vault'};
      else if(hasVault&&!hasIntegrated) offer={badge:'CERTIFICATE INCLUDED',title:'Complete your Pro Pack',body:'You already have Career Vault. Add the Integrated Course and every smaller course for the extra amount below.'+cert,price:money('2,500','30.00'),was:money('3,777','46.99'),note:'Extra to upgrade from Career Vault \u00B7 1 year access',cta:'Upgrade to Pro Pack',href:'/payment?bundle=all-in-one-from-vault'};
      else if(alreadyVault) offer={badge:'REFERENCE PACK \u00B7 PDF DOWNLOAD',title:'Add the ISO 20022 Transformation Pack',body:'A separate password-locked PDF reference pack for MT to MX field mapping. It is not course access and downloads after purchase.',price:money('1,377','16.99'),was:money('3,999','16.99'),note:'Separate download \u00B7 unique password after purchase',cta:'Buy Now',href:'/payment?bundle=mt-mx-pack'};
      else offer={badge:'CERTIFICATE INCLUDED',title:'Get Pro Pack (All-in-One Access)',body:'Integrated Course + Career Vault + every smaller course together: master payments, then win the interview.'+cert,price:money('3,777','46.99'),was:money('6,998','82.98'),note:'One payment \u00B7 1 year access',cta:'Get Pro Pack (All-in-One Access)',href:'/payment?bundle=all-in-one'};
      setTimeout(function(){
        try{
          if(document.getElementById('pth-aio-popup')) return;
          if(document.querySelector('[role="dialog"]:not([hidden])')) return;
          var stamp=function(){ try{ localStorage.setItem(key,String(Date.now())); }catch(e){} };
          stamp();
          
          var wrap=document.createElement('div');
          wrap.id='pth-aio-popup';
          wrap.setAttribute('role','dialog'); wrap.setAttribute('aria-modal','true'); wrap.setAttribute('aria-label',offer.title);
          wrap.style.cssText='position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(4,12,28,.72);backdrop-filter:blur(3px);font-family:Inter,system-ui,sans-serif';
          wrap.innerHTML='<div style="position:relative;width:100%;max-width:440px;background:#ffffff;color:#1f1f1f;border:2px solid #c8102e;border-radius:16px;padding:24px 28px 24px;box-shadow:0 24px 70px rgba(0,0,0,.35);text-align:center">'
            +'<button type="button" data-pth-close aria-label="Close" style="position:absolute;top:10px;right:14px;background:transparent;border:0;color:#334155;font-size:26px;line-height:1;cursor:pointer;padding:6px">&times;</button>'
            +'<img src="/assets/pth-logo.svg?v=20261228newlogo1" alt="Payments Training Hub logo" width="84" height="84" style="display:block;width:84px;height:84px;margin:0 auto 10px"><div style="display:inline-block;color:#ffffff;background:#c8102e;font-size:11px;font-weight:900;letter-spacing:.14em;padding:6px 14px;border-radius:999px">'+offer.badge+'</div>'
            +'<h2 style="margin:16px 0 10px;font-size:28px;line-height:1.15;color:#0f2a44!important">'+offer.title+'</h2>'
            +'<p style="margin:0 0 18px;font-size:15px;line-height:1.55;color:#334155!important">'+offer.body+'</p>'
            +'<div style="margin:0 0 4px"><s style="color:#64748b!important;font-size:15px">'+offer.was+'</s> <span style="color:#0f2a44!important;font-size:34px;font-weight:900">'+offer.price+'</span></div>'
            +'<p style="margin:0 0 20px;font-size:12.5px;color:#475569!important">'+offer.note+'</p>'
            +'<a data-pth-cta href="'+offer.href+'" style="display:block;background:linear-gradient(90deg,#c8102e,#e63950);color:#ffffff;font-weight:800;font-size:16px;text-decoration:none;padding:15px 20px;border-radius:8px">'+offer.cta+'</a>'
            +'<button type="button" data-pth-close style="margin-top:12px;background:transparent;border:0;color:#0056d2!important;font-size:14px;font-weight:700;cursor:pointer;padding:6px 12px">Maybe later</button>'
            +'</div>';
          var close=function(){ stamp(); wrap.remove(); document.removeEventListener('keydown',onKey); };
          var onKey=function(e){ if(e.key==='Escape') close(); };
          wrap.addEventListener('click',function(e){ if(e.target===wrap) close(); });
          wrap.querySelectorAll('[data-pth-close]').forEach(function(b){ b.addEventListener('click',close); });
          var cta=wrap.querySelector('[data-pth-cta]');
          if(cta) cta.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();stamp();wrap.remove();window.location.assign(offer.href);});
          document.addEventListener('keydown',onKey);
          document.body.appendChild(wrap);
        }catch(e){}
      },2500);
    }).catch(function(){});
  });
});

/* pth-price-gate: prices visible only after sign-in */
document.addEventListener('DOMContentLoaded',function(){try{paAuthLoadClient(function(client){if(!client)return;client.auth.getSession().then(function(r){var u=r.data&&r.data.session&&r.data.session.user;document.documentElement.classList.toggle('pth-signed-in',!!u);}).catch(function(){});});}catch(e){}});

/* Free courses first prompt (15 Dec 2026): once per browser, dismissible,
   for non-signed-in visitors and just-signed-in users. Owners/admin skip. */
document.addEventListener('DOMContentLoaded',function(){try{
  var KEY='pthFreePromptSeenV1';
  if(localStorage.getItem(KEY))return;
  if(/\/(free-lessons|signin|payment|checkout)(\.html)?$/.test(location.pathname))return;
  var c=null;try{c=JSON.parse(localStorage.getItem('pa-owned-cache-v1')||'null')}catch(e){}
  if(c&&(c.isAdmin||(c.owned&&Object.keys(c.owned).some(function(k){return !!c.owned[k]}))))return;
  var show=function(){
    if(localStorage.getItem(KEY)||document.getElementById('pth-free-prompt'))return;
    if(document.querySelector('[role="dialog"]:not([hidden])'))return;
    try{localStorage.setItem(KEY,'1')}catch(e){}
    var w=document.createElement('div');w.id='pth-free-prompt';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-label','Free video lessons');
    w.style.cssText='position:fixed;inset:0;z-index:100001;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(4,12,28,.72);font-family:Inter,system-ui,sans-serif';
    w.innerHTML='<div style="position:relative;width:100%;max-width:440px;background:linear-gradient(160deg,#142d55,#0b1b35 65%);color:#eef3fb;border:1px solid rgba(245,197,66,.65);border-radius:22px;padding:30px 28px 24px;box-shadow:0 24px 70px rgba(0,0,0,.55);text-align:center">'
    +'<button type="button" data-close aria-label="Close" style="position:absolute;top:10px;right:14px;background:transparent;border:0;color:#ffffff;font-size:26px;line-height:1;cursor:pointer;padding:6px">&times;</button>'
    +'<div style="display:inline-block;color:#0056d2;background:#e8f1fc;font-size:11px;font-weight:900;letter-spacing:.14em;padding:6px 14px;border-radius:999px">FREE TO START</div>'
    +'<h2 style="margin:16px 0 10px;font-size:28px;line-height:1.15;color:#ffffff!important">Watch the free video lessons</h2>'
    +'<p style="margin:0 0 20px;font-size:15px;line-height:1.55;color:#e2e8f0!important">Start with free lessons on SWIFT, ISO 20022, clearing and investigations. The first 4 lessons are open now; free sign-in unlocks the remaining 4.</p>'
    +'<a href="/free-lessons" style="display:block;background:linear-gradient(90deg,#f5c542,#ffe08a);color:#0b1b35;font-weight:900;font-size:16px;text-decoration:none;padding:15px 20px;border-radius:14px">Watch free lessons</a>'
    +'<button type="button" data-close style="margin-top:12px;background:transparent;border:0;color:#cbd5e1!important;font-size:14px;font-weight:600;cursor:pointer;padding:6px 12px">Later</button></div>';
    var close=function(){w.remove();document.removeEventListener('keydown',onKey)};
    var onKey=function(e){if(e.key==='Escape')close()};
    w.addEventListener('click',function(e){if(e.target===w)close()});
    w.querySelectorAll('[data-close]').forEach(function(b){b.addEventListener('click',close)});
    document.addEventListener('keydown',onKey);document.body.appendChild(w);
  };
  var schedule=function(){var wait=Math.max(0,4000-(Date.now()-(performance.timeOrigin||Date.now())));setTimeout(show,wait)};
  paAuthLoadClient(function(client){
    if(!client){schedule();return}
    client.auth.getSession().then(function(r){
      var u=r.data&&r.data.session&&r.data.session.user;
      if(!u){schedule();return}
      var t=Date.parse(u.last_sign_in_at||u.created_at||0),created=Date.parse(u.created_at||0);
      if(!(Date.now()-t<10*60*1000||Date.now()-created<7*864e5))return;
      client.from('user_purchases').select('id').eq('user_id',u.id).eq('status','active').limit(1).then(function(q){
        if(q&&q.data&&q.data.length){try{localStorage.setItem(KEY,'1')}catch(e){}return}
        schedule();
      }).catch(schedule);
    }).catch(schedule);
  });
}catch(e){}});

/* Pro Pack certificate popup, signed-out visitors: after 7s,
   dismissible, at most once in 3 days, full Pro Pack amount in
   visitor currency. Signed-in flow above handles account segments. */
document.addEventListener('DOMContentLoaded',function(){try{
  if(/(\/lessons?\/|lesson|payment|checkout|signin|signup|career-vault)/i.test(location.pathname))return;
  var key='pthAllInOnePopupAt:guest',last=0;
  try{last=+localStorage.getItem(key)||0;}catch(e){}
  if(Date.now()-last<3*864e5)return;
  var c=null;try{c=JSON.parse(localStorage.getItem('pa-owned-cache-v1')||'null');}catch(e){}
  if(c&&(c.isAdmin||(c.owned&&(c.owned['all-in-one']||c.owned['all-in-one-upgrade']||c.owned['all-in-one-from-vault']))))return;
  setTimeout(function(){
    paAuthLoadClient(function(client){
      var show=function(){
        if(document.getElementById('pth-aio-popup')||document.querySelector('[role="dialog"]:not([hidden])'))return;
        var cur='INR';try{var tz=Intl.DateTimeFormat().resolvedOptions().timeZone||'';cur=(tz==='Asia/Kolkata'||tz==='Asia/Calcutta'||/-IN\b/i.test(navigator.language||''))?'INR':'USD';}catch(e){}
        var price=cur==='USD'?'$46.99':'\u20B93,777',was=cur==='USD'?'$82.98':'\u20B96,998';
        var stamp=function(){try{localStorage.setItem(key,String(Date.now()));}catch(e){}};
        stamp();
        var w=document.createElement('div');w.id='pth-aio-popup';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-label','Get Pro Pack (All-in-One Access)');
        w.style.cssText='position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(4,12,28,.72);font-family:Inter,system-ui,sans-serif';
        w.innerHTML='<div style="position:relative;width:100%;max-width:440px;background:#ffffff;color:#1f1f1f;border:2px solid #c8102e;border-radius:16px;padding:24px 28px 24px;box-shadow:0 24px 70px rgba(0,0,0,.35);text-align:center">'
        +'<button type="button" data-pth-close aria-label="Close" style="position:absolute;top:10px;right:14px;background:transparent;border:0;color:#334155;font-size:26px;line-height:1;cursor:pointer;padding:6px">&times;</button>'
        +'<img src="/assets/pth-logo.svg?v=20261228newlogo1" alt="Payments Training Hub logo" width="84" height="84" style="display:block;width:84px;height:84px;margin:0 auto 10px"><div style="display:inline-block;color:#ffffff;background:#c8102e;font-size:11px;font-weight:900;letter-spacing:.14em;padding:6px 14px;border-radius:999px">CERTIFICATE INCLUDED</div>'
        +'<h2 style="margin:16px 0 10px;font-size:28px;line-height:1.15;color:#0f2a44!important">Get Pro Pack (All-in-One Access)</h2>'
        +'<p style="margin:0 0 18px;font-size:15px;line-height:1.55;color:#334155!important">Integrated Course + Career Vault + every smaller course together. Verifiable certificate included: pass any of the 3 Certification Assessments (30 questions, 60 minutes, pass 24) and add your certificate to LinkedIn.</p>'
        +'<div style="margin:0 0 4px"><s style="color:#64748b!important;font-size:15px">'+was+'</s> <span style="color:#0f2a44!important;font-size:34px;font-weight:900">'+price+'</span></div>'
        +'<p style="margin:0 0 20px;font-size:12.5px;color:#475569!important">One payment \u00B7 1 year access</p>'
        +'<a data-pth-cta href="/signin?next=%2Fpayment%3Fbundle%3Dall-in-one" style="display:block;background:linear-gradient(90deg,#c8102e,#e63950);color:#ffffff;font-weight:800;font-size:16px;text-decoration:none;padding:15px 20px;border-radius:8px">Get Pro Pack (All-in-One Access)</a>'
        +'<button type="button" data-pth-close style="margin-top:12px;background:transparent;border:0;color:#0056d2!important;font-size:14px;font-weight:700;cursor:pointer;padding:6px 12px">Maybe later</button></div>';
        var close=function(){stamp();w.remove();document.removeEventListener('keydown',onKey);};
        var onKey=function(e){if(e.key==='Escape')close();};
        w.addEventListener('click',function(e){if(e.target===w)close();});
        w.querySelectorAll('[data-pth-close]').forEach(function(b){b.addEventListener('click',close);});
        var cta=w.querySelector('[data-pth-cta]');if(cta)cta.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();stamp();w.remove();window.location.assign('/signin?next='+encodeURIComponent('/payment?bundle=all-in-one'));});
        document.addEventListener('keydown',onKey);document.body.appendChild(w);
      };
      if(!client){show();return;}
      client.auth.getSession().then(function(r){var u=r.data&&r.data.session&&r.data.session.user;if(!u)show();}).catch(show);
    });
  },7000);
}catch(e){}});

/* ONE header auth state + free-lesson unlock owner (30 Dec 2026).
   Premium/signed-in never sees Sign In or Get Started; Continue goes
   to the last lesson or dashboard. Free lessons 5-8 open for verified
   signed-in and Premium accounts after every shell main swap. */
(function(){
 function sessionUser(){
  try{
   var raw=localStorage.getItem('sb-eofsotgclhwsdwvbbtib-auth-token')||sessionStorage.getItem('sb-eofsotgclhwsdwvbbtib-auth-token');
   if(!raw)return null;
   var s=JSON.parse(raw);return (s&&s.user)||(s&&s.currentSession&&s.currentSession.user)||{id:'stored'};
  }catch(e){return null;}
 }
 function buyer(){
  try{if(typeof paIsBuyer==='function'&&paIsBuyer())return true;}catch(e){}
  try{var c=JSON.parse(localStorage.getItem('pa-owned-cache-v1')||'null');return !!(c&&(c.isAdmin||(c.owned&&Object.keys(c.owned).length)));}catch(e){return false;}
 }
 function continueUrl(){
  try{var last=JSON.parse(localStorage.getItem('pa-last-lesson')||'null');
   if(last&&typeof last.url==='string'&&/^\/lessons\/ch\d+s\d+$/.test(last.url))return last.url;
   if(last&&typeof last.id==='string'&&/^ch\d+s\d+$/.test(last.id))return '/lessons/'+last.id;}catch(e){}
  return '/dashboard';
 }
 function apply(){
  var user=sessionUser(),signed=!!user,isBuyer=signed&&buyer();
  document.querySelectorAll('.pth-main-header').forEach(function(hd){
   var nav=hd.querySelector('nav')||hd;
   function ensure(sel,html){var n=hd.querySelector(sel);if(!n){var t=document.createElement('template');t.innerHTML=html;n=t.content.firstChild;nav.appendChild(n);}return n;}
   var signin=ensure('.pth-signin-link','<a href="/signin" class="pth-signin-link">Sign In</a>');
   var started=ensure('.pth-getstarted','<a href="/free-lessons" class="pth-getstarted">Get Started</a>');
   var dash=ensure('.pth-hdr-btn','<a class="pth-hdr-btn" href="/dashboard">Dashboard</a>');
   var prem=ensure('.pth-hdr-premium','<span class="pth-hdr-premium">PREMIUM</span>');
   var cont=ensure('.pth-hdr-continue','<a class="pth-hdr-continue" href="/dashboard">Continue</a>');
   signin.hidden=signed;started.hidden=signed;
   dash.hidden=!signed;cont.hidden=!signed;prem.hidden=!isBuyer;
   if(signed)cont.href=continueUrl();
  });
  var verified=signed&&(isBuyer||!!(user&&(user.email_confirmed_at||user.confirmed_at))||!(user&&user.email));
  if(verified&&document.querySelector('video[data-fl-src][data-fl-open="0"]')&&!window.__pthFreeUnlocking){
   /* Root cause: src was set from localStorage state before the
      Supabase session was refreshed/cookie-mirrored, so /media
      returned 401 for Premium and the video stayed Unable to play;
      relative media/ also broke under a trailing-slash URL. Wait
      for a validated (refreshed) session, persist its cookie copy,
      then set an absolute src. One retry after refresh on error. */
   window.__pthFreeUnlocking=1;
   paAuthValidatedSession().then(function(session){
    window.__pthFreeUnlocking=0;
    if(!session||!session.user)return;
    var u=session.user;
    if(!(isBuyer||u.email_confirmed_at||u.confirmed_at))return;
    paAuthPersistSession(session);
    document.querySelectorAll('video[data-fl-src]').forEach(function(v){
     var src=v.getAttribute('data-fl-src');
     if(src&&src.charAt(0)!=='/')src='/'+src.replace(/^\.\//,'');
     if(v.getAttribute('src')!==src)v.src=src;
     v.setAttribute('controls','');v.setAttribute('preload','metadata');
     if(v.parentNode){v.parentNode.classList.remove('locked');var lk=v.parentNode.querySelector('.fl-lock');if(lk)lk.remove();}
     if(!v.__pthRetry){v.__pthRetry=1;v.addEventListener('error',function(){
       if(v.__pthRetried)return;v.__pthRetried=1;
       paAuthValidatedSession().then(function(s2){if(s2){paAuthPersistSession(s2);v.src=src+(src.indexOf('?')>-1?'&':'?')+'r='+Date.now();v.load();}});
     },true);}
    });
    var sub=document.getElementById('flLessonsSub');
    if(sub)sub.textContent='All 8 free lessons are open with your account. No card required.';
   }).catch(function(){window.__pthFreeUnlocking=0;});
  }
 }
 document.addEventListener('DOMContentLoaded',apply);
 document.addEventListener('pth:main-loaded',function(){apply();setTimeout(apply,600);setTimeout(apply,2000);});
 if(document.readyState!=='loading')apply();
 var n=0,t=setInterval(function(){apply();if(++n>20)clearInterval(t);},500);
})();
