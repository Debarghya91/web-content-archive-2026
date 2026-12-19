
/* ===== Courses, bundles and access (browser demo only) ===== */
/* ACCESS ENFORCEMENT IS OFF by owner decision (5 Nov 2026). Everything is
   open to signed-in learners: no locks, no payment needed. The lock code
   below stays parked behind PA_ENFORCE_ACCESS. Flip that one flag to true
   later to lock modules behind their bundles. Real payment enforcement
   needs the Razorpay account plus a backend or licence check.
   Lesson gating (17 Nov 2026) is separate and lives in the paGate
   section at the end of this file: it is Supabase-backed and does not
   use this flag. */
var PA_ENFORCE_ACCESS = false;
var PA_OWNED_KEY = 'pa-owned-learning paths-v1';
var PA_PREVIEW_KEY = 'pa-owner-preview-v1';
var PA_BUNDLE_MAP = window.PA_BUNDLE_MAP || {};
var PA_SELECTED_BUNDLE = null;
function paOwned(){
  try { var v = JSON.parse(localStorage.getItem(PA_OWNED_KEY)); if(Array.isArray(v)) return v; } catch(e){}
  return [];
}
function paSaveOwned(list){
  try { localStorage.setItem(PA_OWNED_KEY, JSON.stringify(list)); } catch(e){}
}
function paOwnerPreview(){
  try { return localStorage.getItem(PA_PREVIEW_KEY) === '1'; } catch(e){ return false; }
}
function paHasAccess(chid){
  if(!PA_ENFORCE_ACCESS) return true;
  if(paOwnerPreview()) return true;
  var b = PA_BUNDLE_MAP[chid];
  if(b && paBundleOwned(b)) return true;
  return paBundleOwned('integrated');
}
/* ===== Payment Situations gate (9 Nov 2026; Supabase-backed 17 Nov 2026) ===== */
/* Practice Experiences holds the Payment Situations. It is gated
   independently of PA_ENFORCE_ACCESS, which stays false so the
   flagship course lessons stay governed by the lesson gate below.
   Ownership is read from the same Supabase entitlement state as the
   lesson gate (paGateState): an admin (app_metadata.is_admin), or an
   active unexpired user_purchases row for 'practice' or 'integrated'.
   The 9 Nov 2026 temporary unlock (PA_SITUATIONS_GATED = false) and
   the localStorage demo list are gone: the temporary flag is what
   left every situation open to every signed-in visitor, and the demo
   list cannot express per-course Supabase ownership.
   These checks are synchronous over the resolved state, because the
   situations renderer and the investigation experience call them
   during render. Until paGateState() resolves, every check fails
   closed (false); callers re-render when the promise resolves.
   Honest limit: this is a browser-side gate. It stops casual access;
   it does not stop a determined user who inspects network requests
   or takes screenshots. Real server-side enforcement is a later
   step. */
var PA_SITUATIONS_BUNDLE = 'practice';
var PA_GATE_RESOLVED_STATE = null;
function paHasSituationsAccess(){
  var st = PA_GATE_RESOLVED_STATE;
  if(st) return st.isAdmin || !!(st.owned && (st.owned[PA_SITUATIONS_BUNDLE] || st.owned.integrated));
  if(typeof paGateState === 'function'){ try { paGateState(); } catch(e){} }
  return false;
}
/* ===== Investigation Lab gate (17 Nov 2026) ===== */
/* The 7-case lab on investigation-lab.html unlocks with the
   Investigation Lab product, with Practice Experiences (whose own
   website copy says it includes labs, matching the apps'
   EntryAccessRules lab mapping), or with the Integrated Course.
   Admins see everything. Same fail-closed-until-resolved rule as
   the situations gate above. */
function paHasInvestigationLabAccess(){
  var st = PA_GATE_RESOLVED_STATE;
  if(st) return st.isAdmin || !!(st.owned && (st.owned['investigation-lab'] || st.owned[PA_SITUATIONS_BUNDLE] || st.owned.integrated));
  if(typeof paGateState === 'function'){ try { paGateState(); } catch(e){} }
  return false;
}

/* ===== Owned state everywhere (6 Dec 2026, owner order) =====
   Real ownership lives in Supabase user_purchases via paGateState();
   the old localStorage demo list alone left paying buyers seeing Buy
   buttons and no Owned state. Merge both: admin owns everything,
   Integrated owns every bundle except the separate MBA products. */
var PA_OWNED_GATE_REQUESTED = false;
function paSignedInStored(){
  try{return !!localStorage.getItem('sb-eofsotgclhwsdwvbbtib-auth-token')||!!sessionStorage.getItem('sb-eofsotgclhwsdwvbbtib-auth-token');}catch(e){return false;}
}
function paOwnedCache(){
  /* Signed-out visitors get signed-out privileges only: a stale
     owned/admin cache from a previous sign-in must never apply. */
  if(!paSignedInStored()) return null;
  try{return JSON.parse(localStorage.getItem('pa-owned-cache-v1')||'null');}catch(e){return null;}
}
function paOwnedSet(){
  var set = {};
  try{var c=paOwnedCache();if(c&&c.owned)Object.keys(c.owned).forEach(function(id){if(c.owned[id])set[id]=true;});}catch(e){}
  if(paSignedInStored()) paOwned().forEach(function(id){ if(id) set[id] = true; });
  var st = PA_GATE_RESOLVED_STATE;
  if(st && st.owned) Object.keys(st.owned).forEach(function(id){ if(st.owned[id]) set[id] = true; });
  return set;
}
function paBundleOwned(bid){
  if(!bid) return false;
  var st = PA_GATE_RESOLVED_STATE;
  if(st && st.isAdmin) return true;
  try{var c=paOwnedCache();if(c&&c.isAdmin)return true;}catch(e){}
  var set = paOwnedSet();
  if(set[bid]) return true;
  if((set['all-in-one'] || set['all-in-one-upgrade']) && (bid === 'career-vault' || bid === 'all-in-one' || bid === 'all-in-one-upgrade' || bid === 'all-in-one-from-vault')) return true;
  /* No double-pay: Career Vault owners already have what the upgrade
     adds; Integrated + Career Vault together already is All-in-One. */
  if(set['career-vault'] && (bid === 'career-vault' || bid === 'all-in-one-upgrade')) return true;
  if(set.integrated && set['career-vault'] && bid === 'all-in-one') return true;
  if(set['all-in-one'] && bid !== 'career-vault' && String(bid).indexOf('mba-') !== 0) return true;
  if(set.integrated && String(bid).indexOf('mba-') !== 0 && ['career-vault','all-in-one','all-in-one-upgrade'].indexOf(bid) === -1) return true;
  return false;
}
function paBundleOpenUrl(bid){
  var map = (typeof PA_BUNDLE_URL !== 'undefined' && PA_BUNDLE_URL) || {};
  var extra = {'test-series':'courses/bundle-test-series','capstone':'capstone-case-studies','career-vault':'career-vault','all-in-one':'career-vault','all-in-one-upgrade':'career-vault'};
  var u = map[bid] || extra[bid] || 'courses';
  return u.charAt(0) === '/' ? u : '/' + u;
}
function paIsBuyer(){
  var st=PA_GATE_RESOLVED_STATE; if(st&&st.isAdmin)return true;
  try{var c=paOwnedCache();if(c&&c.isAdmin)return true;}catch(e){}
  var set=paOwnedSet(); return Object.keys(set).some(function(id){return !!set[id];});
}
function paHideCostsForBuyers(){
  /* Clear prices for signed-out and non-owners. Premium/buyers hide
     prices only on cards they already own; unowned courses still show
     full price and Buy Now. Admin sees all for checking. Checkout
     always shows prices. */
  document.querySelectorAll('.pa-owned-card').forEach(function(card){card.classList.remove('pa-owned-card');});
  if(/^\/payment(\/|$|\.html$)/.test(location.pathname))return;
  var st=PA_GATE_RESOLVED_STATE; if(st&&st.isAdmin)return;
  try{var c=paOwnedCache();if(c&&c.isAdmin)return;}catch(e){}
  if(!paIsBuyer()){document.documentElement.classList.remove('pa-buyer');return;}
  document.documentElement.classList.add('pa-buyer');
  document.querySelectorAll('a[href*="payment?bundle="], a[data-pa-owned-bid]').forEach(function(a){
    var bid=a.dataset.paOwnedBid||'';
    if(!bid){var m=/[?&]bundle=([^&#]*)/.exec(a.getAttribute('href')||'');try{bid=m?decodeURIComponent(m[1]):'';}catch(e){bid=m?m[1]:'';}}
    if(!bid||!paBundleOwned(bid))return;
    /* Hide prices only inside this product's own card/box. Never the
       whole section: pricing.html keeps every product in one section,
       so section-level hiding blanked all prices for any owner. */
    var card=a.closest('article,.pth-card,.bundle-card,.lesson-box,.pf-stripe-card');
    if(!card){var sec=a.closest('section');if(sec&&sec.querySelectorAll('.price,.bundle-price').length<=1)card=sec;}
    if(card)card.classList.add('pa-owned-card');
  });
}

function paPremiumFeeling(){
  var signedIn=false;try{signedIn=!!localStorage.getItem('sb-eofsotgclhwsdwvbbtib-auth-token')||!!sessionStorage.getItem('sb-eofsotgclhwsdwvbbtib-auth-token');}catch(e){}
  if(!signedIn||!paIsBuyer()){document.querySelectorAll('.pa-premium-badge,.pf-acct-crown').forEach(function(x){x.remove();});document.documentElement.classList.remove('pa-premium-member');var bx0=document.getElementById('authBox');if(bx0)bx0.classList.remove('pf-is-premium');return;}
  /* Premium crown for paid users (13 Dec 2026): gold crown badge
     overlapping the account-card avatar. Paid/owned only, never
     signed-out or free accounts. */
  var acctBox=document.getElementById('authBox');
  if(acctBox&&!acctBox.querySelector('.pf-acct-crown')){acctBox.classList.add('pf-is-premium');var crown=document.createElement('span');crown.className='pf-acct-crown';crown.title='Premium member';crown.setAttribute('aria-label','Premium member');crown.textContent='\u265B';acctBox.appendChild(crown);}
  document.documentElement.classList.add('pa-premium-member');
  if(!document.getElementById('pa-premium-style')){
    var st=document.createElement('style');st.id='pa-premium-style';
    st.textContent='.pa-premium-member body{background-image:radial-gradient(circle at top right,rgba(201,163,38,.14),transparent 34rem)}'
    +'.pa-premium-badge{display:inline-flex;align-items:center;gap:6px;margin-left:10px;padding:5px 11px;border-radius:999px;background:linear-gradient(135deg,#3A2B05,#8A6D1F 55%,#D4AF37);color:#FFF7D6!important;border:1px solid #E7C65B;box-shadow:0 4px 16px rgba(138,109,31,.35);font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;vertical-align:middle}'
    +'.pa-premium-banner{background:linear-gradient(120deg,#071426,#102A4C 58%,#3A2B05)!important;color:#FFF7D6!important;border:1px solid #C9A326!important;border-left:5px solid #D4AF37!important;box-shadow:0 14px 36px rgba(7,20,38,.28)!important}'
    +'.pa-premium-banner :is(b,strong,span){color:#FFF7D6!important}.pa-premium-banner a{color:#F6D365!important}.pa-premium-crown{color:#F6D365;font-size:18px;margin-right:8px}'
    +'.pa-premium-member .pa-owned-link{background:linear-gradient(135deg,#8A6D1F,#D4AF37)!important;color:#071426!important;border-color:#E7C65B!important;box-shadow:0 8px 22px rgba(138,109,31,.28)}';
    document.head.appendChild(st);
  }
  document.querySelectorAll('#pa-welcome,#pa-owned-banner').forEach(function(b){
    b.classList.add('pa-premium-banner');
    if(!b.querySelector('.pa-premium-crown'))b.insertAdjacentHTML('afterbegin','<span class="pa-premium-crown" aria-hidden="true">♛</span><b>Premium Member</b> · ');
  });
  if(!document.querySelector('.pa-premium-badge')){
    var target=null;
    document.querySelectorAll('header a:not(#pfDrawer a),nav a:not(#pfDrawer a)').forEach(function(a){var t=(a.textContent||'').trim();if(!target&&/^(Dashboard|My purchases|Account|Profile)$/i.test(t))target=a;});
    if(target){var badge=document.createElement('span');badge.className='pa-premium-badge';badge.innerHTML='♛ Premium';target.parentNode.insertBefore(badge,target.nextSibling);}
  }
}
function paRefreshOwnedUI(){
  paHideCostsForBuyers();
  paPremiumFeeling();
  document.querySelectorAll('a[href*="payment?bundle="], a[data-pa-owned-bid]').forEach(function(a){
    var bid = a.dataset.paOwnedBid || '';
    if(!bid){
      var m = /[?&]bundle=([^&#]*)/.exec(a.getAttribute('href') || '');
      try { bid = m ? decodeURIComponent(m[1]) : ''; } catch(e){ bid = m ? m[1] : ''; }
    }
    if(!bid) return;
    if(paBundleOwned(bid)){
      if(!a.dataset.paOwnedBid){
        a.dataset.paOwnedBid = bid;
        a.dataset.paOrigHref = a.getAttribute('href') || '';
        a.dataset.paOrigText = a.textContent;
      }
      a.href = paBundleOpenUrl(bid);
      var names={'integrated':'Integrated Course','interview':'Interview Ready','test-series':'Test Series','mba-test-series':'MBA Test Series','mba-integrated':'MBA Integrated','studio':'BA/PO Studio','simulator':'Payment Simulator','investigation-lab':'Investigation Lab','practice':'Practice Experiences','capstone':'Capstone Case Studies','group-1':'Group 1','group-2':'Group 2','group-3':'Group 3','group-4':'Group 4','group-5':'Group 5','career-vault':'Career Vault','all-in-one':'All-in-One','all-in-one-upgrade':'All-in-One','all-in-one-from-vault':'All-in-One'};
      var label='Open '+(names[bid]||'course');
      a.textContent = label;
      a.classList.add('pa-owned-link');
      a.setAttribute('aria-label', label);
    } else if(a.dataset.paOwnedBid){
      a.href = a.dataset.paOrigHref;
      a.textContent = a.dataset.paOrigText;
      a.classList.remove('pa-owned-link');
      a.removeAttribute('aria-label');
      delete a.dataset.paOwnedBid;
    }
  });
  if(typeof paCartRefreshButtons === 'function') paCartRefreshButtons();
  if(paBundleOwned('integrated')){
    var fe=document.getElementById('flagshipEyebrow'); if(fe) fe.textContent='Your programme \u00b7 All-in-one access';
    var fh=document.getElementById('flagshipHeading'); if(fh) fh.textContent='Your Integrated Course';
    var fo=document.getElementById('flagshipOfferLabel'); if(fo) fo.textContent='Included in your access';
    var fp=document.getElementById('flagshipPrice'); if(fp) fp.style.display='none';
    var fs=document.getElementById('flagshipSeats'); if(fs) fs.style.display='none';
    var fa=document.getElementById('flagshipAccess'); if(fa) fa.textContent='Your Integrated Course is ready whenever you are.';
    var fc=document.getElementById('flagshipCta'); if(fc) fc.textContent='Continue learning \u2192';
  }
  if(paBundleOwned('integrated') && !document.getElementById('pa-owned-banner')){
    var welcome=document.getElementById('pa-welcome');
    var link='<a href="/courses/bundle-the-integrated-course" style="color:#8A6D1F;font-weight:700;text-decoration:underline;text-underline-offset:3px">Continue learning</a>';
    if(welcome){
      var m=(welcome.textContent||'').match(/Welcome back, ([^.]+)\./);
      welcome.innerHTML='Welcome back'+(m?', '+m[1]:'')+'. Your Integrated Course is ready. '+link;
    } else {
      var b=document.createElement('div'); b.id='pa-owned-banner';
      b.style.cssText='background:#F7F9FC;color:#172337;border:1px solid #DCE3EC;border-left:3px solid #C9A326;border-radius:10px;padding:12px 18px;margin:0 auto 14px;font-size:13px;font-weight:550;box-shadow:0 1px 2px rgba(11,23,42,.04)';
      b.innerHTML='Your Integrated Course is ready. '+link;
      var main=document.querySelector('main')||document.body; main.insertBefore(b,main.firstChild);
    }
  }
}
function paRequestOwnedState(){
  if(PA_GATE_RESOLVED_STATE || PA_OWNED_GATE_REQUESTED) return;
  if(typeof paGateState !== 'function') return;
  /* Signed-out visitors have no purchases; do not load Supabase for them. */
  try {
    var raw = localStorage.getItem('sb-eofsotgclhwsdwvbbtib-auth-token');
    if(!raw && document.cookie.indexOf('pth_auth_sb_eofsotgclhwsdwvbbtib_auth_token_n=') === -1) return;
  } catch(e){}
  PA_OWNED_GATE_REQUESTED = true;
  paGateState().then(function(){
    paApplyLocks();
    if(document.getElementById('pa-cart') && typeof paCartRender === 'function') paCartRender();
    if(document.getElementById('pa-order-summary') && typeof paRenderCheckoutSummary === 'function') paRenderCheckoutSummary();
  }).catch(function(){});
}
function paApplyLocks(){
  paRequestOwnedState();
  document.querySelectorAll('.chapter-card').forEach(function(card){
    var chid = card.getAttribute('data-module');
    var locked = chid && !paHasAccess(chid);
    card.classList.toggle('locked', !!locked);
    var badge = card.querySelector('.lock-badge');
    if(locked && !badge){
      var s = document.createElement('span');
      s.className = 'lock-badge'; s.textContent = 'Locked';
      card.appendChild(s);
    }
    if(!locked && badge) badge.remove();
  });
  document.querySelectorAll('.bundle-owned').forEach(function(el){
    var bid = el.id.replace('owned-', '');
    el.style.display = paBundleOwned(bid) ? 'inline-block' : 'none';
  });
  paRefreshOwnedUI();
  var pb = document.getElementById('ownerPreviewBtn');
  if(pb){
    pb.textContent = !PA_ENFORCE_ACCESS
      ? 'Access enforcement: Off (everything open for now)'
      : (paOwnerPreview() ? 'Owner preview: On (everything unlocked for review)' : 'Owner preview: Off (modules locked until bought)');
  }
}
function toggleOwnerPreview(){
  try { localStorage.setItem(PA_PREVIEW_KEY, paOwnerPreview() ? '0' : '1'); } catch(e){}
  paApplyLocks();
}
function showCourses(){
  if(typeof pauseAllAudio === 'function') pauseAllAudio();
  document.querySelectorAll('.bundle-detail').forEach(function(d){ d.style.display = 'none'; });
  var el = document.getElementById('courses');
  if(el){
    if(document.getElementById('homePage')) document.getElementById('homePage').style.display = 'block';
    el.scrollIntoView({behavior: 'smooth'});
  }
  paApplyLocks();
}
function showBundle(bid){
  if(typeof pauseAllAudio === 'function') pauseAllAudio();
  document.querySelectorAll('.bundle-detail').forEach(function(d){ d.style.display = 'none'; });
  var el = document.getElementById('bundle-' + bid);
  if(el){
    el.style.display = 'block';
    el.scrollIntoView({behavior: 'smooth'});
  }
  PA_SELECTED_BUNDLE = bid;
}
function showBundleForChapter(chid){
  var b = PA_BUNDLE_MAP[chid] || 'integrated';
  showBundle(b);
}
/* ===== Chapter-coverage matrix filters (P2#7) ===== */
/* Narrows the matrix by domain (hides other columns) and by bundle
   (hides other rows). Both filters combine. */
function paFilterCoverage(){
  var dt = document.getElementById('cov-domain-filter');
  var bt = document.getElementById('cov-bundle-filter');
  var d = dt ? dt.value : '';
  var b = bt ? bt.value : '';
  var tbl = document.getElementById('cov-matrix');
  if(!tbl) return;
  var rows = tbl.getElementsByTagName('tr');
  for(var i = 0; i < rows.length; i++){
    var r = rows[i];
    var rb = r.getAttribute('data-learning path');
    if(rb){ r.style.display = (!b || rb === b) ? '' : 'none'; }
    var cells = r.children;
    for(var j = 0; j < cells.length; j++){
      var cd = cells[j].getAttribute('data-domain');
      if(cd){ cells[j].style.display = (!d || cd === d) ? '' : 'none'; }
    }
  }
}
function paResetCoverage(){
  var dt = document.getElementById('cov-domain-filter');
  var bt = document.getElementById('cov-bundle-filter');
  if(dt) dt.value = '';
  if(bt) bt.value = '';
  paFilterCoverage();
}
/* Website checkout lives on payment.html. enrolBundle takes the
   learner there with the bundle id. The multipage build overrides
   this with navigation to payment.html?bundle=<id>. */
function enrolBundle(bid){
  PA_SELECTED_BUNDLE = bid;
  var el = document.getElementById('payment');
  if(el) el.scrollIntoView({behavior: 'smooth'});
}
/* ===== Razorpay checkout (PREPARED, NOT LIVE) ===== */
/* Live buying needs the owner to fill in content/bundles.json payment
   config first: razorpay_key_id, create_order_function_url, and one
   razorpay_payment_link per bundle. Until then every value below is
   empty, the Pay button stays disabled, and no money can move.
   Flow: sign in -> create-order Edge Function mints a Razorpay order
   with notes {supabase_user_id, bundle_id} (price checked server-side
   against bundles.json, never trusted from the client) -> Razorpay
   Checkout opens -> on capture the webhook grants bundle_access.
   UPI is a required method: Checkout shows UPI first (intent opens the
   UPI app on mobile, QR on desktop). UPI Collect (typing a UPI ID) was
   deprecated by NPCI on 28 Feb 2026, so only intent and QR are offered.
   No separate UPI gateway is needed; the merchant account must have
   UPI enabled (on by default for Indian merchants). */
var PA_RAZORPAY_CONFIG = (function(){
  try {
    var el = document.getElementById('payment-config');
    if(el) return JSON.parse(el.textContent);
  } catch(e){}
  return {provider: 'razorpay', keyId: '', createOrderUrl: '',
          upiRequired: true, methods: ['upi', 'card', 'netbanking', 'wallet'], links: {}};
})();
function paRazorpayReady(){
  var c = PA_RAZORPAY_CONFIG;
  return !!(c && (c.keyId || (c.links && Object.keys(c.links).some(function(k){ return !!c.links[k]; }))));
}
function paLoadRazorpayScript(callback){
  if(window.Razorpay){ callback(); return; }
  var s = document.createElement('script');
  s.src = 'https://checkout.razorpay.com/v1/checkout.js';
  s.onload = callback;
  s.onerror = function(){
    var st = document.getElementById('pay-status');
    if(st) st.textContent = 'Could not load the payment window. Check your connection and try again.';
  };
  document.head.appendChild(s);
}
function paStartRazorpayCheckout(bid){
  var st = document.getElementById('pay-status');
  function fail(msg){ if(st) st.textContent = msg; }
  if(!bid){ fail('Pick a course first.'); return; }
  var cfg = PA_RAZORPAY_CONFIG;
  if(!cfg || (!cfg.keyId && !(cfg.links && cfg.links[bid]))){
    fail('Payments are not configured yet. The owner is setting up the Razorpay merchant account.');
    return;
  }
  if(typeof paAuthCurrentUserId !== 'function'){
    fail('Sign-in is not available yet. Auth is still dormant.');
    return;
  }
  paAuthCurrentUserId().then(function(uid){
    if(!uid){
      fail('Sign in first (email code or Google, top of the page) so the payment is linked to your account.');
      return;
    }
    if(cfg.links && cfg.links[bid]){
      window.location.href = cfg.links[bid];
      return;
    }
    if(!cfg.createOrderUrl){
      fail('Payments are not configured yet: no order service. The owner is setting it up.');
      return;
    }
    paAuthAccessToken().then(function(token){
      fetch(cfg.createOrderUrl, {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'Authorization': 'Bearer ' + (token || '')},
        body: JSON.stringify({bundle_id: bid, referral_code: paReferralCode() || undefined, use_credit: paUseCredit() || undefined})
      }).then(function(r){ return r.json(); }).then(function(data){
        if(!data || !data.order_id || !data.key_id){
          fail('Could not start the payment. Please try again.');
          return;
        }
        paAuthCurrentUserEmail().then(function(email){
          paLoadRazorpayScript(function(){
            var bname = bid;
            var options = {
              key: data.key_id,
              order_id: data.order_id,
              amount: data.amount,
              currency: data.currency || 'INR',
              name: 'Payments Training Hub',
              description: bname,
              prefill: { email: email || '' },
              config: { display: {
                blocks: {
                  upi: { name: 'Pay using UPI', instruments: [
                    { method: 'upi', flows: ['intent', 'qr'], apps: ['google_pay', 'phonepe', 'paytm', 'bhim'] }
                  ] },
                  card: { name: 'Pay using Card', instruments: [ { method: 'card' } ] },
                  netbanking: { name: 'Pay using NetBanking', instruments: [ { method: 'netbanking' } ] },
                  wallet: { name: 'Pay using Wallet', instruments: [ { method: 'wallet' } ] }
                },
                sequence: ['block.upi', 'block.card', 'block.netbanking', 'block.wallet'],
                preferences: { show_default_blocks: false }
              } },
              handler: function(resp){
                var conf = document.getElementById('pay-confirm');
                if(conf){
                  conf.style.display = 'block';
                  conf.innerHTML = '<b>Payment received.</b> Your access unlocks automatically once the payment is confirmed. ' +
                    'Refresh the page in a few seconds, then start learning. Payment id: ' + (resp.razorpay_payment_id || '');
                }
                if(st) st.textContent = '';
              },
              modal: { ondismiss: function(){ if(st) st.textContent = 'Payment window closed. Nothing was charged.'; } }
            };
            new Razorpay(options).open();
          });
        });
      }).catch(function(){ fail('Could not start the payment. Please try again.'); });
    });
  });
}
/* ===== Website checkout: PayU and PayPal (PayPal live 17 Nov 2026; PayU still in test setup) ===== */
/* Website checkout with PayU (Indian buyers, INR, still in test
   setup) and PayPal (international buyers, USD, live since 17 Nov
   2026: the live functions paypal-create-order and
   paypal-capture-order are deployed and the live secrets are set).
   The PayPal buttons render only when the page config carries
   paypal_enabled plus a client id: with an empty client id the
   section says PayPal is not available. Payment requires sign-in:
   the server needs the Supabase JWT. Prices are never trusted from
   the client: the server reads them from its own price table. UPI is offered inside Cashfree and PayU hosted checkout. No purchase is ever marked in
   localStorage and no access is granted from this page: access is
   granted only after the server verifies the payment. */
var PA_CHECKOUT_CONFIG = (function(){
  try {
    var el = document.getElementById('payment-config');
    if(el) return JSON.parse(el.textContent);
  } catch(e){}
  return {payu_create_payment_url: '', cashfree_create_order_url: '', paypal_client_id: '',
          paypal_create_order_url: '', paypal_capture_order_url: ''};
})();
function paCheckoutBundleData(){
  try {
    var el = document.getElementById('pa-bundle-data');
    if(el) return JSON.parse(el.textContent);
  } catch(e){}
  return [];
}
function paCheckoutBundle(bid){
  var data = paCheckoutBundleData();
  for(var i = 0; i < data.length; i++){ if(data[i].id === bid) return data[i]; }
  return null;
}
function paCheckoutBundleId(){
  var m = /[?&]bundle=([^&#]*)/.exec(window.location.search || '');
  var bid = '';
  try { bid = m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : ''; } catch(e){ bid = m ? m[1] : ''; }
  return paCheckoutBundle(bid) ? bid : '';
}
function paPayuReady(){
  var c = PA_CHECKOUT_CONFIG;
  return !!(c && c.payu_create_payment_url);
}
function paCashfreeReady(){
  var c = PA_CHECKOUT_CONFIG;
  return !!(c && c.cashfree_create_order_url);
}
function paPaypalReady(){
  var c = PA_CHECKOUT_CONFIG;
  /* PayPal hidden (15 Nov 2026, fix 10): the flag defaults to off when
     the config block is absent, so the buttons can never render
     without an explicit re-enable. */
  return !!(c && c.paypal_enabled && c.paypal_client_id && c.paypal_create_order_url && c.paypal_capture_order_url);
}
/* USD display prices (17 Nov 2026, owner-decided, $25 cap). DISPLAY
   ONLY: the line in the PayPal section shows the USD price. No INR
   mention belongs in the PayPal section (owner order, 17 Nov 2026). The amount
   actually charged always comes from the server response in
   paRenderPaypalButtons. Never change these without the owner's
   approval, and keep them in step with the server price table. */
var PA_USD_PRICES = {'integrated': '35.99', 'career-vault': '15.99', 'all-in-one': '45.99', 'all-in-one-upgrade': '10.00', 'all-in-one-from-vault': '30.00', 'group-1': '8.99', 'group-2': '8.99', 'group-3': '8.99', 'group-4': '8.99', 'group-5': '8.99', 'studio': '9.99', 'simulator': '5.99', 'investigation-lab': '5.99', 'practice': '11.99', 'interview': '18.99'};
function paRenderPaypalAmount(bid){
  var amt = document.getElementById('pa-paypal-amount');
  if(!amt) return;
  var b = bid ? paCheckoutBundle(bid) : null;
  if(!b || b.price_placeholder || !PA_USD_PRICES[bid]){
    amt.textContent = '';
    return;
  }
  amt.textContent = '$' + PA_USD_PRICES[bid];
}
function paCheckoutFail(msg){
  var st = document.getElementById('pay-status');
  var er = document.getElementById('pa-checkout-error');
  if(st) st.textContent = '';
  if(er){ er.style.display = 'block'; er.textContent = msg; }
}
function paCheckoutStatus(msg){
  var st = document.getElementById('pay-status');
  var er = document.getElementById('pa-checkout-error');
  if(er){ er.style.display = 'none'; er.textContent = ''; }
  if(st) st.textContent = msg;
}
function paRenderCheckoutSummary(){
  var box = document.getElementById('pa-order-summary');
  if(!box) return '';
  var bid = paCheckoutBundleId();
  var picker = document.getElementById('pa-bundle-picker');
  PA_SELECTED_BUNDLE = bid || null;
  box.innerHTML = '';
  var h = document.createElement('h3');
  h.textContent = 'Order summary';
  box.appendChild(h);
  if(!bid){
    /* No bundle in the URL. The cart (localStorage) may still hold
       courses, so say so instead of contradicting it: the old text
       claimed nothing was selected while the cart showed an item. */
    var cartIds = (typeof paCartGet === 'function') ? paCartGet() : [];
    var p0 = document.createElement('p');
    if(cartIds.length){
      var names = [];
      cartIds.forEach(function(id){
        var cb = paCheckoutBundle(id);
        if(cb) names.push(cb.name + ' (₹' + Number(cb.price_inr).toLocaleString('en-IN') + ')');
      });
      p0.textContent = 'No course selected for checkout yet. Your cart has ' + names.join(', ') + '. Use the Pay button in your cart to pay for one, or pick a course from the catalogue below.';
    } else {
      p0.textContent = 'No course selected. Pick a course from the catalogue below to see its price and pay.';
    }
    box.appendChild(p0);
    if(picker) picker.style.display = 'block';
    return '';
  }
  var b = paCheckoutBundle(bid);
  if(!b) return '';
  if(picker) picker.style.display = 'none';
  if(paBundleOwned(bid)){
    var po = document.createElement('p');
    po.appendChild(document.createTextNode('You already own ' + b.name + '. No payment is needed. '));
    var oa = document.createElement('a');
    oa.href = paBundleOpenUrl(bid);
    oa.textContent = 'Open course';
    po.appendChild(oa);
    box.appendChild(po);
    return bid;
  }
  var BENEFITS = {
    'integrated': ['Understand banking and master payments, step by step','Real payment journeys, cases, tests and interview preparation','BA, product, SWIFT and ISO 20022 in one structured course'],
    'career-vault': ['Company interview questions with clear answers','What to say in the interview, in simple words','Official company career-page links'],
    'all-in-one': ['Integrated Course plus Career Vault together','Includes every smaller course: Groups 1–5, BA/PO Studio, Payment Simulator, Investigation Lab, Practice Experiences and Interview Ready','Do not buy Integrated, Career Vault or any smaller course separately'],
    'all-in-one-upgrade': ['Add Career Vault to your Integrated Course','Company interview questions with clear answers','Official company career-page links']
  };
  var what = document.getElementById('pth-co-what');
  if(what){
    var items = BENEFITS[bid] || ['Structured learning you can follow at your pace','Practical examples, not just theory','Access unlocks on your account after payment'];
    what.innerHTML = '';
    var kick = document.createElement('div'); kick.className='pth-co-kicker'; kick.textContent='What you get'; what.appendChild(kick);
    var wh = document.createElement('h2'); wh.textContent = b.name; what.appendChild(wh);
    var ul = document.createElement('ul');
    items.concat(['Instant access after payment, for a full year','No subscription. One payment only.']).forEach(function(t){
      var li=document.createElement('li'); li.textContent=t; ul.appendChild(li);
    });
    what.appendChild(ul);
    var selfNote=document.createElement('p'); selfNote.className='pth-co-self';
    var selfTitle=document.createElement('b'); selfTitle.textContent='Self-learning platform. ';
    selfNote.appendChild(selfTitle);
    selfNote.appendChild(document.createTextNode('Learn at your own pace and revisit anytime during your access period.'));
    what.appendChild(selfNote);
  }
  var p1 = document.createElement('p'); p1.className='pth-co-name'; p1.textContent = b.name; box.appendChild(p1);
  if(b.meta){ var pm=document.createElement('p'); pm.className='pth-co-meta'; pm.textContent=b.meta; box.appendChild(pm); }
  var p2 = document.createElement('p'); p2.className='pth-co-price';
  if(b.price_placeholder){
    var na=document.createElement('b'); na.textContent='Pricing to be announced'; p2.appendChild(na);
  } else {
    if(b.list_price_inr && Number(b.list_price_inr) > Number(b.price_inr)){
      var struck=document.createElement('s'); struck.textContent='₹'+Number(b.list_price_inr).toLocaleString('en-IN'); p2.appendChild(struck);
    }
    var strong=document.createElement('span'); strong.className='now';
    strong.textContent='₹'+Number(b.price_inr).toLocaleString('en-IN'); p2.appendChild(strong);
    if(b.list_price_inr && Number(b.list_price_inr) > Number(b.price_inr)){
      var save=document.createElement('span'); save.className='pth-co-save';
      save.textContent='Save ₹'+(Number(b.list_price_inr)-Number(b.price_inr)).toLocaleString('en-IN'); p2.appendChild(save);
    }
  }
  box.appendChild(p2);
  if(!b.price_placeholder){
    var p2b=document.createElement('p'); p2b.className='pth-co-terms';
    p2b.textContent=(b.validity_label||'1 year of access')+' · One payment, no subscription · Instant access after payment';
    box.appendChild(p2b);
  }
  /* Itemised total, Goibibo style: every rupee explained */
  if(!b.price_placeholder){
    var lines=document.createElement('div'); lines.className='pth-co-lines';
    function line(label,amt,cls){var r=document.createElement('div');r.className='pth-co-line'+(cls?' '+cls:'');var l=document.createElement('span');l.textContent=label;var v=document.createElement('span');v.className='amt';v.textContent=amt;r.appendChild(l);r.appendChild(v);lines.appendChild(r);}
    var listP=Number(b.list_price_inr||b.price_inr), nowP=Number(b.price_inr);
    line(b.name+' (1 year access)','₹'+listP.toLocaleString('en-IN'));
    if(listP>nowP) line('Your saving today','- ₹'+(listP-nowP).toLocaleString('en-IN'),'disc');
    line('Taxes and payment fees','Included');
    line('Total to pay','₹'+nowP.toLocaleString('en-IN'),'total');
    box.appendChild(lines);
    var pn=document.createElement('p'); pn.className='pth-co-terms';
    pn.textContent='No extra charges at payment. A discount code, if you apply one, is confirmed before the payment page opens.';
    box.appendChild(pn);
  }
  var p3=document.createElement('p');
  var a=document.createElement('a'); a.href='payment'; a.textContent='Choose a different plan'; p3.appendChild(a); box.appendChild(p3);
  /* 5-second clarity: hero selected line + sticky mobile bar */
  var sel=document.getElementById('pth-co-selected');
  if(sel) sel.innerHTML='You are buying: <b></b> \u00b7 1 year access \u00b7 instant unlock after payment';
  if(sel) sel.querySelector('b').textContent=b.name;
  var sn=document.getElementById('pth-co-sticky-name'); if(sn) sn.textContent=b.name;
  var stot=document.getElementById('pth-co-sticky-total');
  var signedIn=document.documentElement.classList.contains('pth-signed-in');
  if(stot) stot.textContent=!b.price_placeholder?('₹'+Number(b.price_inr).toLocaleString('en-IN')):'';
  var sm=document.getElementById('pth-co-sticky-meta');
  if(sm) sm.textContent='1 year \u00b7 instant access';
  var sb=document.getElementById('pth-co-sticky-btn');
  if(sb){ sb.textContent=signedIn?'Pay securely':'Sign in';
    sb.onclick=function(){
      if(!document.documentElement.classList.contains('pth-signed-in')){location.href='signin';return;}
      var cf=document.getElementById('pa-cashfree-pay');
      if(cf&&!cf.disabled){cf.click();}
      else{var sec=document.getElementById('pa-cashfree-section'); if(sec) sec.scrollIntoView({behavior:'smooth',block:'center'});}
    };
  }
  /* Remove distractions once a product is selected */
  ['pth-co-plans','pth-co-plans-head','pth-co-notsure'].forEach(function(id){var el=document.getElementById(id); if(el) el.style.display='none';});
  return bid;
}
/* ===== Cart (19 Nov 2026, owner order: "Add to cart") ===== */
/* A buyer adds courses to a cart instead of paying for one course and
   then hunting for the next one. The cart lives in localStorage, so it
   survives the trip to sign-in and back: after signing in, the buyer
   lands on the payment page with the same cart waiting. Checkout stays
   one course at a time, because each gateway order is a single
   product, so the cart is a holding place: pick a cart item to pay
   for it, then come back for the next one. */
var PA_CART_KEY = 'pth_cart';
function paCartValidId(bid){
  return typeof bid === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(bid);
}
function paCartGet(){
  var ids = [];
  try {
    var raw = window.localStorage.getItem(PA_CART_KEY);
    var arr = raw ? JSON.parse(raw) : [];
    if(Array.isArray(arr)) ids = arr.filter(function(id){ return paCartValidId(id); });
  } catch(e){ ids = []; }
  /* On the payment page the bundle table is the authority: drop any
     id it does not know, so a stale cart never shows a dead course. */
  try {
    var data = paCheckoutBundleData();
    if(data && data.length){
      var known = {};
      data.forEach(function(b){ known[b.id] = true; });
      ids = ids.filter(function(id){ return known[id]; });
    }
  } catch(e){}
  return ids;
}
function paCartSave(ids){
  try { window.localStorage.setItem(PA_CART_KEY, JSON.stringify(ids)); } catch(e){}
  paCartRender();
  paCartRefreshButtons();
}
function paCartAdd(bid){
  if(!paCartValidId(bid)) return false;
  if(paBundleOwned(bid)) return false;
  var ids = paCartGet();
  if(ids.indexOf(bid) === -1){ ids.push(bid); paCartSave(ids); }
  return true;
}
function paCartRemove(bid){
  var ids = paCartGet();
  var i = ids.indexOf(bid);
  if(i !== -1){ ids.splice(i, 1); paCartSave(ids); }
}
function paCartTotal(){
  var total = 0;
  paCartGet().forEach(function(id){
    if(paBundleOwned(id)) return;
    var b = paCheckoutBundle(id);
    if(b && !b.price_placeholder) total += Number(b.price_inr) || 0;
  });
  return total;
}
function paCartRefreshButtons(){
  /* Keep every "Add to cart" button in step with the cart, so a
     Remove (or an add from another spot) does not leave a stale
     "Added to cart" button on the page until a reload. */
  var btns = document.querySelectorAll('.pa-cart-btn');
  for(var i = 0; i < btns.length; i++){
    var bid = btns[i].dataset.paCartBid;
    if(!bid) continue;
    var inCart = paCartGet().indexOf(bid) !== -1;
    var ownedBtn = paBundleOwned(bid);
    btns[i].textContent = ownedBtn ? 'Included' : (inCart ? 'Added to cart' : 'Add to cart');
    btns[i].disabled = ownedBtn || inCart;
  }
}
function paCartRender(){
  var host = document.getElementById('pa-cart');
  if(!host) return;
  var ids = paCartGet();
  host.innerHTML = '';
  host.style.display = ids.length ? '' : 'none';
  var h = document.createElement('h3');
  h.textContent = ids.length ? 'Your cart (' + ids.length + ')' : 'Your cart';
  host.appendChild(h);
  if(!ids.length){
    var p0 = document.createElement('p');
    p0.textContent = 'Your cart is empty. Add a course below and it stays here, even if you sign in and come back.';
    host.appendChild(p0);
    return;
  }
  var ul = document.createElement('ul');
  ul.className = 'pa-cart-list';
  ids.forEach(function(id){
    var b = paCheckoutBundle(id);
    if(!b) return;
    var li = document.createElement('li');
    li.className = 'pa-cart-item';
    var name = document.createElement('span');
    var ownedItem = paBundleOwned(id);
    name.textContent = ownedItem ? (b.name + ' - Owned') : (b.name + ' — ₹' + Number(b.price_inr).toLocaleString('en-IN'));
    li.appendChild(name);
    var pay = document.createElement('a');
    pay.href = ownedItem ? paBundleOpenUrl(id) : ('payment?bundle=' + encodeURIComponent(id));
    pay.className = 'studio-btn pa-cart-pay';
    pay.textContent = ownedItem ? 'Open course' : 'Pay for this';
    li.appendChild(pay);
    var rm = document.createElement('button');
    rm.type = 'button';
    rm.className = 'studio-btn pa-cart-remove';
    rm.textContent = 'Remove';
    rm.addEventListener('click', function(){ paCartRemove(id); });
    li.appendChild(rm);
    ul.appendChild(li);
  });
  host.appendChild(ul);
  var total = document.createElement('p');
  var tb = document.createElement('b');
  tb.textContent = 'Total: ₹' + Number(paCartTotal()).toLocaleString('en-IN');
  total.appendChild(tb);
  total.appendChild(document.createTextNode(' — pay for one course at a time, starting with any item above.'));
  host.appendChild(total);
}
function paCartAddButtons(){
  /* "Add to cart" beside every Buy link that names a bundle: the
     payment page picker, the course cards, and the pricing page.
     The button carries the bundle id from the link it sits beside. */
  var links = document.querySelectorAll('a[href^="payment?bundle="]');
  for(var i = 0; i < links.length; i++){
    (function(link){
      if(link.dataset.paCartBound || link.dataset.paNoCart) return;
      link.dataset.paCartBound = '1';
      var m = /[?&]bundle=([^&#]*)/.exec(link.getAttribute('href') || '');
      var bid = '';
      try { bid = m ? decodeURIComponent(m[1]) : ''; } catch(e){ bid = m ? m[1] : ''; }
      if(!paCartValidId(bid)) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'studio-btn pa-cart-btn';
      btn.dataset.paCartBid = bid;
      var inCart = paCartGet().indexOf(bid) !== -1;
      var ownedBtn = paBundleOwned(bid);
      btn.textContent = ownedBtn ? 'Included' : (inCart ? 'Added to cart' : 'Add to cart');
      if(inCart || ownedBtn) btn.disabled = true;
      btn.addEventListener('click', function(){
        if(paCartAdd(bid)){ btn.textContent = 'Added to cart'; btn.disabled = true; }
      });
      if(link.parentNode) link.parentNode.insertBefore(btn, link.nextSibling);
    })(links[i]);
  }
}
document.addEventListener('DOMContentLoaded', paCartAddButtons);
function paStartPayuCheckout(bid){
  bid = bid || paCheckoutBundleId();
  if(!bid){ paCheckoutFail('Pick a course first.'); return; }
  if(paBundleOwned(bid)){ paCheckoutFail('You already own this course. No payment is needed.'); return; }
  if(!paPayuReady()){
    paCheckoutFail('PayU checkout is not set up yet. Website checkout is in test setup.');
    return;
  }
  if(typeof paAuthAccessToken !== 'function'){
    paCheckoutFail('Sign-in is not available. Please try again later.');
    return;
  }
  var btn = document.getElementById('pa-payu-pay');
  if(btn) btn.disabled = true;
  paCheckoutStatus('Starting PayU checkout. You will be taken to the PayU payment page.');
  var payuTimedOut = false;
  var payuTimer = setTimeout(function(){
    payuTimedOut = true;
    paCheckoutFail('Could not start the PayU payment. Check your connection and try again.');
    if(btn) btn.disabled = false;
  }, 20000);
  paAuthAccessToken().then(function(token){
    if(payuTimedOut){ return; }
    if(!token){
      clearTimeout(payuTimer);
      paCheckoutFail('Sign in first so the payment is linked to your account.');
      if(btn) btn.disabled = false;
      return;
    }
    paCheckoutStatus('Contacting the payment server...');
    fetch(PA_CHECKOUT_CONFIG.payu_create_payment_url, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'apikey': PA_AUTH_CONFIG.supabaseAnonKey, 'Authorization': 'Bearer ' + token},
      body: JSON.stringify({bundle_id: bid, referral_code: paReferralCode() || undefined, use_credit: paUseCredit() || undefined})
    }).then(function(r){
      return r.json().then(function(data){ return {ok: r.ok, data: data}; });
    }).then(function(res){
      clearTimeout(payuTimer);
      if(payuTimedOut){ return; }
      var data = res.data || {};
      if(!res.ok || !data.action_url || !data.fields || typeof data.fields !== 'object'){
        var msg = (data.code === 'amount_zero') ? 'The discount covers the full price of this course. Please choose another course or contact support.' : '';
        paCheckoutFail(msg || 'Could not start the PayU payment. Please try again.');
        if(btn) btn.disabled = false;
        return;
      }
      /* PayU hosted checkout: build the hidden form from the server
         fields and auto-submit it to the server action URL. */
      var payuHost = '';
      try { payuHost = String(data.action_url).split('/')[2] || ''; } catch(e){ payuHost = ''; }
      paCheckoutStatus('Payment started. Taking you to PayU' + (payuHost ? ' (' + payuHost + ')' : '') + '.');
      var form = document.createElement('form');
      form.method = 'POST';
      form.action = data.action_url;
      Object.keys(data.fields).forEach(function(k){
        var input = document.createElement('input');
        input.type = 'hidden';
        input.name = k;
        input.value = String(data.fields[k]);
        form.appendChild(input);
      });
      document.body.appendChild(form);
      form.submit();
    }).catch(function(){
      clearTimeout(payuTimer);
      if(payuTimedOut){ return; }
      paCheckoutFail('Could not start the PayU payment. Check your connection and try again.');
      if(btn) btn.disabled = false;
    });
  });
}
/* Cashfree checkout (19 Nov 2026): mirrors paStartPayuCheckout. The
   server creates the order and returns a payment_session_id plus the
   mode (sandbox or production); the browser opens the Cashfree
   Checkout JS drop-in with that session id. Cards, wallets, UPI,
   netbanking and EMI are all offered inside Cashfree checkout, so
   no method is built separately here. The buyer leaves this page
   for Cashfree's hosted checkout (redirectTarget _self) and returns
   to payment.html?cashfree_return=1, which is UX only: access is
   granted by the cashfree-webhook function after it verifies the
   payment server side. The section stays pa-pay-disabled until the
   live keys are set, so this code is inert until then. */
var paCashfreeSdkState = 'idle';
var paCashfreeSdkQueue = [];
function paLoadCashfreeSdk(callback){
  if(window.Cashfree){ if(callback) callback(true); return; }
  if(paCashfreeSdkState === 'ready'){ if(callback) callback(true); return; }
  if(paCashfreeSdkState === 'failed'){ if(callback) callback(false); return; }
  if(callback) paCashfreeSdkQueue.push(callback);
  if(paCashfreeSdkState === 'loading') return;
  paCashfreeSdkState = 'loading';
  var s = document.createElement('script');
  s.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
  s.async = true;
  s.onload = function(){
    paCashfreeSdkState = 'ready';
    var q = paCashfreeSdkQueue; paCashfreeSdkQueue = [];
    q.forEach(function(cb){ cb(true); });
  };
  s.onerror = function(){
    paCashfreeSdkState = 'failed';
    var q = paCashfreeSdkQueue; paCashfreeSdkQueue = [];
    q.forEach(function(cb){ cb(false); });
  };
  document.head.appendChild(s);
}
function paReferralCode(){var el=document.getElementById('pa-referral-code');return el?String(el.value||'').trim().toUpperCase():'';}
function paUseCredit(){var el=document.getElementById('pa-use-credit');return !!(el&&el.checked);}
(function(){try{var m=/[?&]ref=([A-Za-z0-9]{8})/.exec(window.location.search||'');if(m){var iv=setInterval(function(){var el=document.getElementById('pa-referral-code');if(el){el.value=m[1].toUpperCase();clearInterval(iv);}},300);setTimeout(function(){clearInterval(iv);},5000);}}catch(e){}})();
function paPromoCode(){
  var el = document.getElementById('pa-promo-code');
  if(!el) return '';
  return String(el.value || '').trim().toUpperCase();
}
function paApplyPromoCode(){
  var st = document.getElementById('pa-promo-status');
  var code = paPromoCode();
  if(!code){
    if(st) st.textContent = 'Enter a discount code first.';
    return;
  }
  if(st) st.textContent = 'The code will be checked when your order is created. The price shown is the sale price.';
}
function paStartCashfreeCheckout(bid){
  bid = bid || paCheckoutBundleId();
  if(!bid){ paCheckoutFail('Pick a course first.'); return; }
  if(paBundleOwned(bid)){ paCheckoutFail('You already own this course. No payment is needed.'); return; }
  if(!paCashfreeReady()){
    paCheckoutFail('Cashfree checkout is not set up yet. Website checkout is in test setup.');
    return;
  }
  if(typeof paAuthAccessToken !== 'function'){
    paCheckoutFail('Sign-in is not available. Please try again later.');
    return;
  }
  var btn = document.getElementById('pa-cashfree-pay');
  if(btn) btn.disabled = true;
  paCheckoutStatus('Starting Cashfree checkout. You will be taken to the Cashfree payment page.');
  var cfTimedOut = false;
  var cfTimer = setTimeout(function(){
    cfTimedOut = true;
    paCheckoutFail('Could not start the Cashfree payment. Check your connection and try again.');
    if(btn) btn.disabled = false;
  }, 20000);
  paAuthAccessToken().then(function(token){
    if(cfTimedOut){ return; }
    if(!token){
      clearTimeout(cfTimer);
      paCheckoutFail('Sign in first so the payment is linked to your account.');
      if(btn) btn.disabled = false;
      return;
    }
    paCheckoutStatus('Contacting the payment server...');
    fetch(PA_CHECKOUT_CONFIG.cashfree_create_order_url, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'apikey': PA_AUTH_CONFIG.supabaseAnonKey, 'Authorization': 'Bearer ' + token},
      body: JSON.stringify({product_id: paUpiProductId(bid), promo_code: paPromoCode() || undefined, referral_code: paReferralCode() || undefined, use_credit: paUseCredit() || undefined})
    }).then(function(r){
      return r.json().then(function(data){ return {ok: r.ok, data: data}; });
    }).then(function(res){
      clearTimeout(cfTimer);
      if(cfTimedOut){ return; }
      var data = res.data || {};
      if(!res.ok || !data.payment_session_id){
        var pmsg = '';
        if(data && typeof data.code === 'string' && (data.code.indexOf('promo_') === 0 || data.code.indexOf('REFERRAL') === 0 || data.code.indexOf('CREDIT') === 0)){
          pmsg = data.error || 'That discount code could not be applied.';
        }
        paCheckoutFail(pmsg || 'Could not start the Cashfree payment. Please try again.');
        if(btn) btn.disabled = false;
        return;
      }
      /* The amount shown is the server-returned amount only: it is
         the price actually charged, including any applied discount. */
      if(data.amount != null){
        paCheckoutStatus('Total: ₹' + Number(data.amount).toLocaleString('en-IN') + (data.promo_code ? ' with code ' + String(data.promo_code) : '') + '. Opening Cashfree checkout.');
      } else {
        paCheckoutStatus('Payment started. Opening Cashfree checkout.');
      }
      paLoadCashfreeSdk(function(loaded){
        if(!loaded){
          paCheckoutFail('Could not load the Cashfree payment page. Check your connection and try again.');
          if(btn) btn.disabled = false;
          return;
        }
        try{
          var cf = window.Cashfree({mode: (data.mode === 'sandbox' ? 'sandbox' : 'production')});
          cf.checkout({paymentSessionId: data.payment_session_id, redirectTarget: '_self'});
        }catch(e){
          paCheckoutFail('Could not open the Cashfree payment page. Please try again.');
          if(btn) btn.disabled = false;
        }
      });
    }).catch(function(){
      clearTimeout(cfTimer);
      if(cfTimedOut){ return; }
      paCheckoutFail('Could not start the Cashfree payment. Check your connection and try again.');
      if(btn) btn.disabled = false;
    });
  });
}
/* Cashfree return (19 Nov 2026): the buyer lands back here after
   Cashfree checkout. UX only: access is granted by the webhook
   after server-side verification, never by this page. */
function paCashfreeReturnNotice(){
  try{
    var m = /[?&]cashfree_return=1/.exec(window.location.search || '');
    if(!m) return;
    paCheckoutStatus('Payment received by Cashfree. Access is granted after the payment is verified, usually within a few minutes. Check My Purchases or your dashboard.');
  }catch(e){}
}
var paPaypalSdkLoading = false;
function paLoadPaypalSdk(callback){
  if(window.paypal && window.paypal.Buttons){ callback(); return; }
  if(paPaypalSdkLoading) return;
  paPaypalSdkLoading = true;
  var s = document.createElement('script');
  s.src = 'https://www.paypal.com/sdk/js?client-id='
    + encodeURIComponent(PA_CHECKOUT_CONFIG.paypal_client_id)
    + '&currency=USD&intent=capture';
  s.onload = function(){ paPaypalSdkLoading = false; callback(); };
  s.onerror = function(){
    paPaypalSdkLoading = false;
    paCheckoutFail('Could not load the PayPal buttons. Check your connection and try again.');
  };
  document.head.appendChild(s);
}
function paRenderPaypalButtons(bid){
  var host = document.getElementById('pa-paypal-buttons');
  if(!host || !window.paypal || !window.paypal.Buttons) return;
  host.innerHTML = '';
  window.paypal.Buttons({
    createOrder: function(){
      return paAuthAccessToken().then(function(token){
        if(!token){
          paCheckoutFail('Sign in first so the payment is linked to your account.');
          throw new Error('not signed in');
        }
        return fetch(PA_CHECKOUT_CONFIG.paypal_create_order_url, {
          method: 'POST',
          headers: {'Content-Type': 'application/json', 'apikey': PA_AUTH_CONFIG.supabaseAnonKey, 'Authorization': 'Bearer ' + token},
          body: JSON.stringify({bundle_id: bid, referral_code: paReferralCode() || undefined, use_credit: paUseCredit() || undefined})
        });
      }).then(function(r){
        return r.json().then(function(data){ return {ok: r.ok, data: data}; });
      }).then(function(res){
        var data = res.data || {};
        if(!res.ok || !data.order_id){
          var msg = (data.code === 'amount_zero') ? 'The discount covers the full price of this course. Please choose another course or message the Payments Training Hub LinkedIn Page.' : ((data.code&&String(data.code).indexOf('REFERRAL')===0)?(data.error||'Referral code rejected.'):'');
          paCheckoutFail(msg || 'Could not start the PayPal payment. Please try again.');
          throw new Error('order failed');
        }
        /* The amount shown is the server-returned amount only. No USD
           amount is hardcoded anywhere on this page. */
        var amt = document.getElementById('pa-paypal-amount');
        if(amt && data.amount != null){
          amt.textContent = 'Total: ' + String(data.amount) + ' ' + (data.currency || 'USD');
        }
        return data.order_id;
      });
    },
    onApprove: function(data){
      return paAuthAccessToken().then(function(token){
        return fetch(PA_CHECKOUT_CONFIG.paypal_capture_order_url, {
          method: 'POST',
          headers: {'Content-Type': 'application/json', 'apikey': PA_AUTH_CONFIG.supabaseAnonKey, 'Authorization': 'Bearer ' + token},
          body: JSON.stringify({order_id: data.orderID, bundle_id: bid})
        });
      }).then(function(r){
        return r.json().then(function(d){ return {ok: r.ok, data: d}; });
      }).then(function(res){
        if(!res.ok){
          paCheckoutFail('The PayPal payment could not be confirmed. Please message the Payments Training Hub LinkedIn Page with the PayPal order id.');
          return;
        }
        var txn = (res.data && (res.data.capture_id || res.data.id)) || data.orderID;
        window.location.href = 'payment-result?status=success&txnid=' + encodeURIComponent(txn);
      }).catch(function(){
        paCheckoutFail('The PayPal payment could not be confirmed. Please message the Payments Training Hub LinkedIn Page with the PayPal order id.');
      });
    },
    onCancel: function(){ paCheckoutStatus('PayPal checkout cancelled. Nothing was charged.'); },
    onError: function(){ paCheckoutFail('The PayPal payment failed. Please try again.'); }
  }).render(host);
}
var PA_UPI_PRODUCT_PREFIX = 'com.paymentstraininghub.app.';
function paUpiProductId(bid){ return PA_UPI_PRODUCT_PREFIX + bid; }
function paInitCheckout(){
  /* P0 fix 13 Nov 2026: the gate must name the id payment_html
     actually puts on the checkout section (id="payment"). It
     used to check for id="pa-checkout", which exists nowhere,
     so this function returned early on every page and checkout
     never initialised. id="payment" stays: enrolBundle scrolls
     to it and the homepage stylesheet styles it. */
  if(!document.getElementById('payment')) return;
  paCashfreeReturnNotice();
  /* Cart (19 Nov 2026): the cart section lives on this page, and the
     "Add to cart" buttons are wired here too, so a reload always
     shows the current cart. */
  paCartRender();
  paCartAddButtons();
  /* Sign-in lands back on this checkout page (19 Nov 2026, owner
     order): the sign-in link carries ?next= with this exact page, so
     after signing in the buyer returns here with the cart intact
     instead of landing on the dashboard and searching again. */
  var signinNote = document.getElementById('pa-checkout-signin');
  if(signinNote){
    var signinLink = signinNote.querySelector('a');
    if(signinLink){
      var here = window.location.pathname + window.location.search;
      signinLink.href = '/signin?next=' + encodeURIComponent(here);
    }
  }
  var bid = paRenderCheckoutSummary();
  paRenderPaypalAmount(bid);
  var payuBtn = document.getElementById('pa-payu-pay');
  var payuNote = document.getElementById('pa-payu-note');
  var cfBtn = document.getElementById('pa-cashfree-pay');
  var cfNote = document.getElementById('pa-cashfree-note');
  var paypalNote = document.getElementById('pa-paypal-note');
  if(!bid){
    if(payuBtn) payuBtn.disabled = true;
    if(payuNote) payuNote.textContent = 'Pick a course first.';
    if(cfBtn) cfBtn.disabled = true;
    if(cfNote) cfNote.textContent = 'Pick a course first.';
    if(paypalNote) paypalNote.textContent = 'Pick a course first.';
    return;
  }
  var b = paCheckoutBundle(bid);
  if(b && b.price_placeholder){
    if(payuBtn) payuBtn.disabled = true;
    if(payuNote) payuNote.textContent = 'This course is not on sale yet, so there is no payment step.';
    if(cfBtn) cfBtn.disabled = true;
    if(cfNote) cfNote.textContent = 'This course is not on sale yet, so there is no payment step.';
    if(paypalNote) paypalNote.textContent = 'This course is not on sale yet, so there is no payment step.';
    return;
  }
  if(typeof paAuthCurrentUserId !== 'function'){
    if(payuBtn) payuBtn.disabled = true;
    if(payuNote) payuNote.textContent = 'Sign-in is not available. Please try again later.';
    if(cfBtn) cfBtn.disabled = true;
    if(cfNote) cfNote.textContent = 'Sign-in is not available. Please try again later.';
    if(paypalNote) paypalNote.textContent = 'Sign-in is not available. Please try again later.';
    return;
  }
  paAuthCurrentUserId().then(function(uid){
    var signin = document.getElementById('pa-checkout-signin');
    if(!uid){
      if(signin) signin.style.display = 'block';
      if(payuBtn) payuBtn.disabled = true;
      if(payuNote) payuNote.textContent = 'Sign in to pay. The payment is linked to your account.';
      if(cfBtn) cfBtn.disabled = true;
      if(cfNote) cfNote.textContent = 'Sign in to pay. The payment is linked to your account.';
      if(paypalNote) paypalNote.textContent = 'Sign in to pay with PayPal.';
        return;
    }
    if(signin) signin.style.display = 'none';
    var gateWait = (typeof paGateState === 'function') ? paGateState() : Promise.resolve(null);
    gateWait.then(function(){
      paRenderCheckoutSummary();
      paCartRender();
      if(paBundleOwned(bid)){
        if(payuBtn) payuBtn.disabled = true;
        if(cfBtn) cfBtn.disabled = true;
        var ownedMsg = 'You already own this course. No payment is needed.';
        if(payuNote) payuNote.textContent = ownedMsg;
        if(cfNote) cfNote.textContent = ownedMsg;
        if(paypalNote) paypalNote.textContent = ownedMsg;
        var ppBox = document.getElementById('pa-paypal-buttons');
        if(ppBox) ppBox.innerHTML = '';
        return;
      }
      enablePayButtons();
    }).catch(function(){ enablePayButtons(); });
    return;
    function enablePayButtons(){
    if(paPayuReady()){
      if(payuBtn) payuBtn.disabled = false;
      if(payuNote) payuNote.textContent = 'You will be taken to the PayU payment page to complete the payment.';
    } else {
      if(payuBtn) payuBtn.disabled = true;
      if(payuNote) payuNote.textContent = 'PayU checkout is not set up yet. Website checkout is in test setup.';
    }
    if(paCashfreeReady()){
      if(cfBtn) cfBtn.disabled = false;
      if(cfNote) cfNote.textContent = 'You will be taken to the Cashfree payment page to complete the payment.';
    } else {
      if(cfBtn) cfBtn.disabled = true;
      if(cfNote) cfNote.textContent = 'Cashfree checkout is not set up yet. Website checkout is in test setup.';
    }
    if(paPaypalReady()){
      if(paypalNote) paypalNote.textContent = '';
      paLoadPaypalSdk(function(){ paRenderPaypalButtons(bid); });
    } else {
      if(paypalNote) paypalNote.textContent = 'PayPal checkout is not available right now. Please try again later.';
    }
    }
  });
}
document.addEventListener('DOMContentLoaded', paInitCheckout);
/* Guard module opening: locked modules open their bundle instead. */
if(typeof openChapter === 'function'){
  var __paOpenChapterOrig = openChapter;
  openChapter = function(id){
    if(!paHasAccess(id)){ showBundleForChapter(id); return; }
    __paOpenChapterOrig(id);
  };
}
document.addEventListener('DOMContentLoaded', function(){
  paApplyLocks();
  if(!PA_ENFORCE_ACCESS) return;
  var mute = document.getElementById('muteToggle');
  if(mute && !document.getElementById('ownerPreviewHeaderBtn')){
    var b = document.createElement('button');
    b.className = 'mute-btn'; b.id = 'ownerPreviewHeaderBtn';
    b.textContent = 'Owner preview: Off';
    b.onclick = function(){
      toggleOwnerPreview();
      b.textContent = paOwnerPreview() ? 'Owner preview: On' : 'Owner preview: Off';
    };
    b.textContent = paOwnerPreview() ? 'Owner preview: On' : 'Owner preview: Off';
    mute.parentNode.insertBefore(b, mute.nextSibling);
  }
});
paApplyLocks();

/* ===== Buy-only sign-in prompt (17 Nov 2026) ===== */
/* No page redirects to sign-in and no content is hidden. Only a tap
   on a Buy or purchase link while signed out shows this prompt: a
   blurred overlay asking the visitor to sign in or create an
   account, returning to the tapped purchase after sign-in through
   the existing ?next= flow (paAuthNextTarget validates the target
   on the sign-in page). Signed-in visitors, including the admin
   account, go straight to checkout as before, so no admin check is
   needed here: the prompt only fires when there is no stored
   session at all. Links inside payment.html itself are left alone:
   they switch bundles, and the checkout wiring above already
   disables the pay controls while signed out. */
var PA_BUY_PROMPT_LAST_FOCUS = null;
var PA_BUY_PROMPT_NO_DISMISS = false;
function paBuyPromptHasSession(){
  try{
    if(typeof paAuthHasStoredSession === 'function') return paAuthHasStoredSession();
    var raw = localStorage.getItem('sb-eofsotgclhwsdwvbbtib-auth-token');
    if(!raw && document.cookie.indexOf('pth_auth_sb_eofsotgclhwsdwvbbtib_auth_token_n=') > -1) return true;
    if(!raw) return false;
    var data = JSON.parse(raw);
    return !!(data && data.access_token);
  }catch(e){ return false; }
}
function paBuyPromptResolve(href){
  try{
    var url = new URL(href, window.location.href);
    if(url.origin !== window.location.origin) return null;
    var path = url.pathname + url.search;
    if(path.charAt(0) !== '/' || path.length > 500) return null;
    return path;
  }catch(e){ return null; }
}
function paBuyPromptStyles(){
  if(document.getElementById('pa-buy-prompt-styles')) return;
  var css = [
    '.pa-buy-prompt-overlay{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(5,16,36,0.55);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);}',
    '.pa-buy-prompt-card{background:#ffffff;color:#0b1b30;border-radius:14px;padding:24px;max-width:420px;width:100%;box-shadow:0 18px 48px rgba(0,0,0,0.35);text-align:center;}',
    '.pa-buy-prompt-card h2{margin:0 0 10px;font-size:22px;line-height:1.3;color:#0b1b30;}',
    '.pa-buy-prompt-card p{margin:0 0 18px;font-size:15px;line-height:1.55;color:#334155;}',
    '.pa-buy-prompt-btn{display:block;width:100%;box-sizing:border-box;margin:0 0 10px;padding:12px 16px;border-radius:10px;font-size:16px;font-weight:700;text-decoration:none;text-align:center;cursor:pointer;}',
    '.pa-buy-prompt-btn-primary{background:#0b1b30;color:#ffffff;border:2px solid #0b1b30;}',
    '.pa-buy-prompt-btn-secondary{background:#ffffff;color:#0b1b30;border:2px solid #0b1b30;}',
    '.pa-buy-prompt-dismiss{margin:6px 0 0;padding:8px 12px;border:0;background:transparent;color:#475569;font-size:14px;cursor:pointer;text-decoration:underline;}'
  ].join('\n');
  var st = document.createElement('style');
  st.id = 'pa-buy-prompt-styles';
  st.type = 'text/css';
  if(st.styleSheet){ st.styleSheet.cssText = css; } else { st.appendChild(document.createTextNode(css)); }
  document.head.appendChild(st);
}
function paBuyPromptHide(){
  PA_BUY_PROMPT_NO_DISMISS = false;
  var ov = document.getElementById('pa-buy-prompt-overlay');
  if(ov && ov.parentNode) ov.parentNode.removeChild(ov);
  try{ document.body.style.overflow = ''; }catch(e){}
  if(PA_BUY_PROMPT_LAST_FOCUS && PA_BUY_PROMPT_LAST_FOCUS.focus){
    try{ PA_BUY_PROMPT_LAST_FOCUS.focus(); }catch(e){}
  }
  PA_BUY_PROMPT_LAST_FOCUS = null;
  document.removeEventListener('keydown', paBuyPromptOnKey);
}
function paBuyPromptOnKey(ev){
  if(PA_BUY_PROMPT_NO_DISMISS) return;
  if(ev && (ev.key === 'Escape' || ev.keyCode === 27)) paBuyPromptHide();
}
function paBuyPromptShow(href, opts){
  opts = opts || {};
  try{ document.querySelectorAll('audio,video').forEach(function(m){ try{m.pause();}catch(e){} }); }catch(e){}
  try{ if(window.PA_STUDIOS && typeof studioCancelAutoplay==='function') Object.keys(window.PA_STUDIOS).forEach(function(id){ studioCancelAutoplay(id); }); }catch(e){}
  var returnPath = paBuyPromptResolve(href) || opts.fallback || '/payment';
  try{
    paBuyPromptStyles();
    paBuyPromptHide();
    PA_BUY_PROMPT_NO_DISMISS = !!opts.noDismiss;
    PA_BUY_PROMPT_LAST_FOCUS = document.activeElement;
    var signinBase = '/signin?next=' + encodeURIComponent(returnPath);
    var ov = document.createElement('div');
    ov.id = 'pa-buy-prompt-overlay';
    ov.className = 'pa-buy-prompt-overlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-labelledby', 'pa-buy-prompt-title');
    var card = document.createElement('div');
    card.className = 'pa-buy-prompt-card';
    var h = document.createElement('h2');
    h.id = 'pa-buy-prompt-title';
    h.textContent = opts.title || 'Sign in to buy';
    card.appendChild(h);
    var p = document.createElement('p');
    p.textContent = opts.body || 'Create a free account or sign in to buy this course. Your purchase is linked to your account, and you return straight to checkout.';
    card.appendChild(p);
    var signin = document.createElement('a');
    signin.className = 'pa-buy-prompt-btn pa-buy-prompt-btn-primary';
    signin.href = signinBase;
    signin.textContent = 'Sign in';
    card.appendChild(signin);
    var signup = document.createElement('a');
    signup.className = 'pa-buy-prompt-btn pa-buy-prompt-btn-secondary';
    signup.href = signinBase + '#signupCard';
    signup.textContent = opts.signupLabel || 'Create an account';
    card.appendChild(signup);
    if(!opts.noDismiss){
      var dismiss = document.createElement('button');
      dismiss.type = 'button';
      dismiss.className = 'pa-buy-prompt-dismiss';
      dismiss.textContent = 'Keep browsing';
      dismiss.addEventListener('click', paBuyPromptHide);
      card.appendChild(dismiss);
    }
    ov.appendChild(card);
    ov.addEventListener('click', function(ev){ if(!opts.noDismiss && ev.target === ov) paBuyPromptHide(); });
    document.body.appendChild(ov);
    try{ document.body.style.overflow = 'hidden'; }catch(e){}
    document.addEventListener('keydown', paBuyPromptOnKey);
    try{ signin.focus(); }catch(e){}
    return true;
  }catch(e){ return false; }
}
function paBuyPromptGuard(href){
  if(paBuyPromptHasSession()) return true;
  return !paBuyPromptShow(href);
}
/* ===== Smaller-course pricing first, once per session (19 Dec 2026) =====
   Sole owner of smaller-course buy routing. First smaller-course buy in a
   browser session goes clearly to Pricing with that course selected, so the
   buyer can compare it with Integrated and All-in-One before checkout.
   Pricing itself marks the session as seen; later smaller buys go direct.
   Integrated and All-in-One are unchanged. Owned links become Open and are
   never intercepted. */
var PA_PRICING_SEEN_KEY = 'pth-pricing-seen-v1';
var PA_SMALLER_BUNDLES = {
  'career-vault':'Career Vault','group-1':'Group 1','group-2':'Group 2',
  'group-3':'Group 3','group-4':'Group 4','group-5':'Group 5',
  'studio':'BA/PO Studio','simulator':'Payment Simulator',
  'investigation-lab':'Investigation Lab','practice':'Practice Experiences',
  'interview':'Interview Ready'
};
function paPricingSeen(){
  try{ return window.sessionStorage.getItem(PA_PRICING_SEEN_KEY) === '1'; }catch(e){ return true; }
}
function paMarkPricingSeen(){
  try{ window.sessionStorage.setItem(PA_PRICING_SEEN_KEY,'1'); return true; }catch(e){ return false; }
}
function paIsPricingPage(){ return /(^|\/)pricing(\.html)?$/.test(window.location.pathname); }
function paIsPaymentPage(){ return /(^|\/)payment(\.html)?$/.test(window.location.pathname); }
function paSmallerBundleId(url){
  var bid = url && url.searchParams ? url.searchParams.get('bundle') : '';
  return Object.prototype.hasOwnProperty.call(PA_SMALLER_BUNDLES,bid) ? bid : '';
}
function paPricingFirstUrl(bid){
  return '/pricing?selected=' + encodeURIComponent(bid) + '#selected-course';
}
function paOwnedForPricingFirst(bid){
  try{ return typeof paBundleOwned === 'function' && paBundleOwned(bid); }catch(e){ return false; }
}
function paShowSelectedPricingCourse(){
  if(!paIsPricingPage()) return;
  paMarkPricingSeen();
  var bid = '';
  try{ bid = new URL(window.location.href).searchParams.get('selected') || ''; }catch(e){}
  if(!Object.prototype.hasOwnProperty.call(PA_SMALLER_BUNDLES,bid)) return;
  if(paOwnedForPricingFirst(bid)) return;
  if(document.getElementById('pa-selected-course')) return;
  var main = document.querySelector('main') || document.body;
  var box = document.createElement('section');
  box.id = 'pa-selected-course';
  box.setAttribute('role','status');
  box.style.cssText = 'background:#FFF7D6;color:#172337;border:2px solid #C9A326;border-radius:14px;padding:18px 20px;margin:18px auto;max-width:980px;box-shadow:0 8px 24px rgba(11,23,42,.12)';
  var h = document.createElement('h2');
  h.textContent = 'Before checkout: compare ' + PA_SMALLER_BUNDLES[bid] + ' with the full programme';
  h.style.cssText = 'margin:0 0 8px;color:#172337;font-size:22px;line-height:1.3';
  var p = document.createElement('p');
  p.textContent = 'You selected a smaller course. Please check exactly what it includes against the Integrated Course and All-in-One on this pricing page. When you are sure, use the highlighted Buy button for ' + PA_SMALLER_BUNDLES[bid] + ' below and checkout will open next. You will not be sent back here again in this session.';
  p.style.cssText = 'margin:0;color:#334155;font-size:15px;line-height:1.6';
  box.appendChild(h); box.appendChild(p);
  main.insertBefore(box,main.firstChild);
  var links = document.querySelectorAll('a[href*="payment?bundle=' + bid + '"]');
  links.forEach(function(a){
    a.style.outline = '3px solid #C9A326';
    a.style.outlineOffset = '3px';
    a.setAttribute('aria-describedby','pa-selected-course');
  });
  window.setTimeout(function(){
    if(paOwnedForPricingFirst(bid)){
      box.remove();
      links.forEach(function(a){ a.style.outline=''; a.style.outlineOffset=''; a.removeAttribute('aria-describedby'); });
      return;
    }
    box.scrollIntoView({behavior:'smooth',block:'start'});
  },350);
}
function paBuyPromptOnClick(ev){
  if(!ev || ev.defaultPrevented) return;
  if(ev.type === 'click' && typeof ev.button === 'number' && ev.button !== 0) return;
  if(ev.type === 'auxclick' && ev.button !== 1) return;
  var t = ev.target;
  var a = null;
  while(t && t !== document){
    if(t.tagName === 'A'){ a = t; break; }
    t = t.parentNode;
  }
  if(!a) return;
  var href = a.getAttribute ? a.getAttribute('href') : null;
  if(!href || (a.hasAttribute && a.hasAttribute('download'))) return;
  var url;
  try{ url = new URL(href, window.location.href); }catch(e){ return; }
  if(url.origin !== window.location.origin) return;
  if(!/(^|\/)payment(\.html)?$/.test(url.pathname)) return;
  var bid = paSmallerBundleId(url);
  if(bid && !paIsPricingPage() && !paIsPaymentPage() && !paOwnedForPricingFirst(bid) && !paPricingSeen()){
    if(paMarkPricingSeen()){
      ev.preventDefault();
      if(ev.stopPropagation) ev.stopPropagation();
      var target = paPricingFirstUrl(bid);
      if(ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button === 1 || String(a.getAttribute('target') || '').toLowerCase() === '_blank'){
        window.open(target,'_blank','noopener');
      }else{
        window.location.href = target;
      }
      return;
    }
  }
  if(ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
  if(a.getAttribute && String(a.getAttribute('target') || '').toLowerCase() === '_blank') return;
  if(paIsPaymentPage()) return;
  if(!paBuyPromptGuard(href)) ev.preventDefault();
}
document.addEventListener('click', paBuyPromptOnClick, true);
document.addEventListener('auxclick', paBuyPromptOnClick, true);
if(document.readyState === 'loading'){
  document.addEventListener('DOMContentLoaded', paShowSelectedPricingCourse);
}else{
  paShowSelectedPricingCourse();
}
/* Direct checkout/cart links for a smaller course also visit Pricing once. */
(function(){
  if(!paIsPaymentPage() || paPricingSeen()) return;
  var bid = '';
  try{ bid = paSmallerBundleId(new URL(window.location.href)); }catch(e){}
  if(bid && !paOwnedForPricingFirst(bid) && paMarkPricingSeen()){
    window.location.replace(paPricingFirstUrl(bid));
  }
})();

/* ===== Lesson gating: first lesson free, the rest paywall view + buy (17 Nov 2026) ===== */
/* The first lesson of every module is free to read in full. Every other
   lesson shows only what to expect from the lesson (the lesson outline
   and objectives) and then a lock panel with the owning course price and
   a Buy button. No transcript words, no player, no audio. Signed-in
   owners of the owning course, owners of the Integrated Course, and
   admins see the full lesson.
   Lock-first: the lock decision that needs no sign-in state is made at
   bundles.js execution time (this file runs before studio.js), so a
   lesson that starts locked is hidden and its player never initialises
   before the async entitlement check resolves. There is no flash of
   content and no audio path before the check. See PA_GATE_EARLY below
   and studioInit in studio.js.
   This is PRESENTATIONAL gating only: the full lesson stays in the
   served HTML, so search engines keep indexing it, and no page
   redirects to sign-in. It stops casual reading past what to expect; it
   does not stop a determined visitor who reads page source or fetches
   the audio file directly. Real server-side enforcement is a later
   step. This system is separate from PA_ENFORCE_ACCESS above, which
   stays false: that flag drives a localStorage demo list that cannot
   express per-course Supabase ownership, so ownership here is read
   from user_purchases, the same table the My Purchases page reads,
   and the admin check matches claims.js (app_metadata.is_admin).
   PA_LESSON_GATE below is generated from assets/reading-order.json
   (first lesson per module, module to course map) and the
   pa-bundle-data prices on payment.html. Regenerate it if the book
   order or prices change; never hand-edit the mapping. Held-out
   module ch37 has no course and no entry here, so its lessons stay
   fully open: no purchase could unlock them. */
var PA_LESSON_GATE = {"first":{"ch1":"ch1s1","ch2":"ch2s1","ch3":"ch3s1","ch4":"ch4s1","ch64":"ch64s1","ch69":"ch69s1","ch70":"ch70s1","ch9":"ch9s1","ch10":"ch10s1","ch11":"ch11s1","ch12":"ch12s1","ch33":"ch33s1","ch56":"ch56s1","ch57":"ch57s1","ch59":"ch59s1","ch61":"ch61s1","ch62":"ch62s1","ch74":"ch74s1","ch91":"ch91s1","ch92":"ch92s1","ch93":"ch93s1","ch5":"ch5s1","ch6":"ch6s1","ch7":"ch7s1","ch8":"ch8s1","ch38":"ch38s1","ch54":"ch54s1","ch39":"ch39s1","ch50":"ch50s1","ch51":"ch51s1","ch52":"ch52s1","ch53":"ch53s1","ch58":"ch58s1","ch60":"ch60s1","ch67":"ch67s1","ch13":"ch13s1","ch14":"ch14s1","ch15":"ch15s1","ch16":"ch16s1","ch94":"ch94s1","ch49":"ch49s1","ch66":"ch66s1","ch75":"ch75s1","ch17":"ch17s1","ch18":"ch18s1","ch21":"ch21s1","ch71":"ch71s1","ch90":"ch90s1","ch19":"ch19s1","ch20":"ch20s1","ch40":"ch40s1","ch44":"ch44s1","ch76":"ch76s1","ch77":"ch77s1","ch88":"ch88s1","ch89":"ch89s1","ch72":"ch72s1","ch23":"ch23s1","ch24":"ch24s1","ch41":"ch41s1","ch86":"ch86s1","ch87":"ch87s1","ch95":"ch95s1","ch73":"ch73s1","ch78":"ch78s1","ch81":"ch81s1","ch99":"ch99s1","ch22":"ch22s1","ch31":"ch31s1","ch32":"ch32s1","ch34":"ch34s1","ch63":"ch63s1","ch25":"ch25s1","ch26":"ch26s1","ch30":"ch30s1","ch35":"ch35s1","ch36":"ch36s1","ch42":"ch42s1","ch43":"ch43s1","ch46":"ch46s1","ch47":"ch47s1","ch48":"ch48s1","ch65":"ch65s1","ch80":"ch80s1","ch68":"ch68s1","ch79":"ch79s1","ch28":"ch28s1","ch45":"ch45s1","ch82":"ch82s1","ch83":"ch83s1","ch84":"ch84s1","ch29":"ch29s1","ch96":"ch96s1","ch97":"ch97s1","ch98":"ch98s1","ch100":"ch100s1","ch55":"ch55s1","ch27":"ch27s1","ch85":"ch85s1","ch101":"ch101s1","ch102":"ch102s1","ch103":"ch103s1","ch104":"ch104s1"},"part":{"ch1":"group-1","ch2":"group-1","ch3":"group-1","ch4":"group-1","ch64":"group-1","ch69":"group-1","ch70":"group-1","ch9":"group-1","ch10":"group-1","ch11":"group-1","ch12":"group-1","ch33":"group-1","ch56":"group-1","ch57":"group-1","ch59":"group-1","ch61":"group-1","ch62":"group-1","ch74":"group-1","ch91":"group-1","ch92":"group-1","ch93":"group-1","ch5":"group-2","ch6":"group-2","ch7":"group-2","ch8":"group-2","ch38":"group-2","ch54":"group-2","ch39":"group-2","ch50":"group-2","ch51":"group-2","ch52":"group-2","ch53":"group-2","ch58":"group-2","ch60":"group-2","ch67":"group-2","ch13":"group-2","ch14":"group-2","ch15":"group-2","ch16":"group-2","ch94":"group-2","ch49":"group-2","ch66":"group-2","ch75":"group-2","ch17":"group-3","ch18":"group-3","ch21":"group-3","ch71":"group-3","ch90":"group-3","ch19":"group-3","ch20":"group-3","ch40":"group-3","ch44":"group-3","ch76":"group-3","ch77":"group-3","ch88":"group-3","ch89":"group-3","ch72":"group-3","ch23":"group-3","ch24":"group-3","ch41":"group-3","ch86":"group-3","ch87":"group-3","ch95":"group-3","ch73":"group-3","ch78":"group-3","ch81":"group-3","ch99":"group-3","ch22":"group-4","ch31":"group-4","ch32":"group-4","ch34":"group-4","ch63":"group-4","ch25":"group-4","ch26":"group-4","ch30":"group-4","ch35":"group-4","ch36":"group-4","ch42":"group-4","ch43":"group-4","ch46":"group-4","ch47":"group-4","ch48":"group-4","ch65":"group-4","ch80":"group-4","ch68":"group-4","ch79":"group-4","ch28":"group-5","ch45":"group-5","ch82":"group-5","ch83":"group-5","ch84":"group-5","ch29":"group-5","ch96":"group-5","ch97":"group-5","ch98":"group-5","ch100":"group-5","ch55":"group-5","ch27":"group-5","ch85":"group-5","ch101":"group-1","ch102":"group-1","ch103":"group-5","ch104":"group-4"},"parts":{"group-1":{"name":"Group 1: Payments Foundations","sale":699,"list":999,"modules":23,"lessons":206},"group-2":{"name":"Group 2: Messages and Cross-Border Payments","sale":699,"list":999,"modules":22,"lessons":220},"group-3":{"name":"Group 3: Clearing, Settlement and Exceptions","sale":699,"list":999,"modules":24,"lessons":208},"group-4":{"name":"Group 4: Cards, Architecture and Engineering","sale":699,"list":999,"modules":20,"lessons":167},"group-5":{"name":"Group 5: The BA at Work and Emerging Payments","sale":699,"list":999,"modules":14,"lessons":117}},"integrated":{"name":"The Integrated Course","sale":2999,"list":4759,"modules":103,"lessons":918},"capstone":{"name":"Capstone Case Studies","sale":399,"list":799}};
var PA_GATE_STATE_PROMISE = null;
/* Lock-first (17 Nov 2026): this block runs synchronously at bundles.js
   execution time, before studio.js runs. From PA_LESSON_GATE alone it
   decides whether the page's lesson starts locked: any lesson that is
   not its module's first and belongs to a course. A locked lesson
   gets its sample marked in PA_GATE_EARLY_LOCKED (studioInit refuses
   to run for it: no state, no listeners, no autoplay, no background
   fetch, no audio source) and an injected style hiding the studio
   block, player card, tab card, tool rail, floating audio button and
   now-playing bar before anything can paint or play. The async
   entitlement check in paGateInit then either unlocks (flag cleared,
   style removed, pending studio started) or keeps the page locked.
   First lessons and held-out ch37 never lock. */
window.PA_GATE_EARLY_LOCKED = {};
var PA_GATE_EARLY = (function(){
  var lessonId = null;
  try {
    var m = /\/lessons\/(ch\d+s\d+)/.exec(window.location.pathname || '');
    if(m) lessonId = m[1];
  } catch(e){}
  if(!lessonId) return null;
  if(!paBuyPromptHasSession()) return lessonId;
  var ch = paGateChapterOf(lessonId);
  if(!ch) return null;
  return lessonId;
})();
if(PA_GATE_EARLY){
  window.PA_GATE_EARLY_LOCKED['studio-' + PA_GATE_EARLY] = true;
  (function(){
    var css = '#studio-studio-' + PA_GATE_EARLY + ',.studio,.pf-player-card,.pf-tab-card,nav.tool-rail,.tool-rail,.pf-float-audio,.pa-ui-now-playing{display:none !important;}';
    var st = document.createElement('style');
    st.id = 'pa-gate-early-styles';
    st.type = 'text/css';
    if(st.styleSheet){ st.styleSheet.cssText = css; } else { st.appendChild(document.createTextNode(css)); }
    document.head.appendChild(st);
  })();
}

function paGateLockedPageKind(){
  /* Sitewide paid-page gate (18 Dec 2026): payment cases and every
     other paid surface were visible to everyone because only lessons,
     short units, kits and weekly-case were listed here. One map, one
     owner. Free surfaces stay open: homepage, courses, pricing,
     guides, landing pages, chapters index, free lessons (free
     sign-in), diagnostic placement test, MBA test series (own gate). */
  var p = (window.location.pathname || '').replace(/\.html$/, '');
  if(/\/courses\/short-(ai-agents-in-payments|iso-20022-in-practice|ba-for-payments)-(unit|bonus)-\d+$/.test(p)) return 'short';
  if(/^\/(free-kits|free-kit-[a-z0-9-]+)$/.test(p)) return 'kit';
  if(/^\/(weekly-case|situations|situation|payment-case-studies|scenarios|exceptions)(\/|$)/.test(p)) return 'practice';
  if(/^\/(investigation-lab|tools\/investigation-lab|tools\/reconciliation-lab|reconciliation-war-room)$/.test(p)) return 'investigation';
  if(/^\/(capstone-case-studies|projects)(\/|$)/.test(p)) return 'capstone';
  if(/^\/career-vault$/.test(p)) return 'vault';
  if(/^\/(tests|master-tests|certificate|certificates)(\/|$)/.test(p)) return 'tests';
  if(/^\/(practice|labs|labs-simulators|simulators|ba-studio|artifacts|mission-control|iso-lab|mapping-workbench|explorer|interview-prep|tools)(\/|$)/.test(p)) return 'tools';
  return null;
}
function paGatePageUnlocked(kind, state){
  if(!state) return false;
  if(state.isAdmin) return true;
  var o = state.owned || {};
  if(kind === 'vault') return !!(o['career-vault'] || o['all-in-one'] || o['all-in-one-upgrade'] || o['all-in-one-from-vault']);
  if(kind === 'practice') return !!(o.practice || o.integrated || o['all-in-one']);
  if(kind === 'investigation') return !!(o['investigation-lab'] || o.practice || o.integrated || o['all-in-one']);
  if(kind === 'capstone') return !!(o.capstone || o.integrated || o['all-in-one']);
  if(kind === 'short' || kind === 'kit') return !!(o.integrated || o['all-in-one']);
  /* tests and tools: any payments purchase unlocks, MBA does not. */
  return Object.keys(o).some(function(k){ return o[k] && k.indexOf('mba-') !== 0; });
}
function paGateIsShortUnit(){ return !!paGateLockedPageKind(); }
var PA_SHORT_EARLY = paGateIsShortUnit();
if(PA_SHORT_EARLY){
  (function(){
    var st = document.createElement('style');
    st.id = 'pa-short-gate-early-styles';
    st.type = 'text/css';
    var css = 'main > *:not(#pa-short-gate-panel){display:none !important;}';
    if(st.styleSheet){ st.styleSheet.cssText = css; } else { st.appendChild(document.createTextNode(css)); }
    document.head.appendChild(st);
  })();
}
function paGateApplyShortUnit(state){
  if(!paGateIsShortUnit()) return;
  var kind = paGateLockedPageKind();
  var unlocked = paGatePageUnlocked(kind, state);
  var early = document.getElementById('pa-short-gate-early-styles');
  if(unlocked){
    if(early && early.parentNode) early.parentNode.removeChild(early);
    var old = document.getElementById('pa-short-gate-panel');
    if(old && old.parentNode) old.parentNode.removeChild(old);
    return;
  }
  paGateStyles();
  var main = document.querySelector('main');
  if(!main) return;
  var kids = [];
  for(var i = 0; i < main.children.length; i++) kids.push(main.children[i]);
  for(var k = 0; k < kids.length; k++){
    if(kids[k].id !== 'pa-short-gate-panel') paGateHide(kids[k]);
  }
  if(document.getElementById('pa-short-gate-panel')) return;
  var panel = document.createElement('div');
  panel.id = 'pa-short-gate-panel';
  panel.className = 'pa-gate-panel';
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', 'Included in the Integrated Course');
  var h = document.createElement('h2');
  var gateCopy = {
    practice: ['Included in Practice Experiences', 'Payment cases are included with Practice Experiences and the Integrated Course. Owners can sign in to continue. The free video lessons are open after free sign-in.', '/payment?bundle=integrated', 'Get the Integrated Course'],
    investigation: ['Included in the Investigation Lab', 'Investigation cases are included with the Investigation Lab, Practice Experiences and the Integrated Course. Owners can sign in to continue. The free video lessons are open after free sign-in.', '/payment?bundle=integrated', 'Get the Integrated Course'],
    capstone: ['Included in Capstone Case Studies', 'These case studies are included with Capstone Case Studies and the Integrated Course. Owners can sign in to continue. The free video lessons are open after free sign-in.', '/payment?bundle=integrated', 'Get the Integrated Course'],
    vault: ['Included in Career Vault', 'Career Vault is included with Career Vault and All-in-One. Owners can sign in to continue. The free video lessons are open after free sign-in.', '/payment?bundle=career-vault', 'Get Career Vault'],
    tests: ['Included for course owners', 'Tests and certificates are included for course owners. Owners can sign in to continue. The free video lessons are open after free sign-in.', '/payment?bundle=integrated', 'Get the Integrated Course'],
    tools: ['Included for course owners', 'Practice tools, labs and simulators are included for course owners. Owners can sign in to continue. The free video lessons are open after free sign-in.', '/payment?bundle=integrated', 'Get the Integrated Course']
  };
  var copy = gateCopy[kind] || ['Included in the Integrated Course', 'This is included with the Integrated Course and is not sold separately. Integrated Course owners can sign in to continue. The free video lessons are open after free sign-in.', '/payment?bundle=integrated', 'Get the Integrated Course'];
  h.textContent = copy[0];
  panel.appendChild(h);
  var p = document.createElement('p');
  p.textContent = copy[1];
  panel.appendChild(p);
  var buy = document.createElement('a');
  buy.className = 'pa-gate-buy';
  buy.href = copy[2];
  buy.textContent = copy[3];
  panel.appendChild(buy);
  var foot = document.createElement('p');
  foot.className = 'pa-gate-foot';
  var view = document.createElement('a');
  view.href = '/courses/bundle-the-integrated-course';
  view.textContent = 'View the Integrated Course';
  foot.appendChild(view);
  if(!state.signedIn){
    foot.appendChild(document.createTextNode(' · '));
    var signin = document.createElement('a');
    signin.href = '/signin?next=' + encodeURIComponent(window.location.pathname + window.location.search);
    signin.textContent = 'Sign in';
    foot.appendChild(signin);
  }
  panel.appendChild(foot);
  main.appendChild(panel);
}
function paGateEarlyUnlock(){
  if(!PA_GATE_EARLY) return;
  try { delete window.PA_GATE_EARLY_LOCKED['studio-' + PA_GATE_EARLY]; } catch(e){}
  var st = document.getElementById('pa-gate-early-styles');
  if(st && st.parentNode) st.parentNode.removeChild(st);
  try { if(typeof studioStartPending === 'function') studioStartPending(); } catch(e){}
}
function paGateEarlyDiscard(){
  /* Locked outcome: the gate's own hides and markers take over, so the
     early style is removed to leave one source of truth. Called only
     after paGateHide has marked the studio block. */
  var st = document.getElementById('pa-gate-early-styles');
  if(st && st.parentNode) st.parentNode.removeChild(st);
}
function paGateChapterOf(lessonId){
  var m = /^(ch\d+)s\d+$/.exec(String(lessonId || ''));
  return m ? m[1] : null;
}
function paGateCanRead(lessonId, state){
  var ch = paGateChapterOf(lessonId);
  if(!ch) return true;
  if(state && state.isAdmin) return true;
  if(state && state.owned && (state.owned.integrated || state.owned['all-in-one'])) return true;
  if(!PA_LESSON_GATE.part[ch]) return false;
  if(state && state.owned && state.owned[PA_LESSON_GATE.part[ch]]) return true;
  return false;
}
function paGateState(){
  if(PA_GATE_STATE_PROMISE) return PA_GATE_STATE_PROMISE;
  PA_GATE_STATE_PROMISE = new Promise(function(resolve){
    var sawUser = false;
    var finished = false;
    function done(isAdmin, owned, signedIn){
      if(finished) return;
      finished = true;
      var st = {isAdmin: !!isAdmin, owned: owned || {}, signedIn: !!signedIn};
      PA_GATE_RESOLVED_STATE = st;
      try{if(st.signedIn)localStorage.setItem('pa-owned-cache-v1',JSON.stringify({isAdmin:st.isAdmin,owned:st.owned}));else localStorage.removeItem('pa-owned-cache-v1');}catch(e){}
      resolve(st);
    }
    /* bundles.js runs before auth.js, and paApplyLocks() calls this
       during bundles execution. Resolving signed-out then deleted
       the owned cache on every page load and left the lesson Paused
       until the real check ran (8 Dec 2026). Wait for auth.js. */
    /* Safari blank-player root (20 Dec 2026): the early gate hides
       .studio until this promise resolves, but the Supabase CDN load,
       getSession (navigator.locks) and purchases query had NO timeout,
       so a hang in Safari left the studio display:none forever while
       the player controller built the sidebar/topbar around it:
       white main column, Course content right, audio state stuck.
       Fix: direct REST entitlement check with the stored token first
       (no CDN, no auth lock), hard timeouts everywhere, and an
       owned-cache fallback so apply() always runs and the page is
       never blank. */
    setTimeout(function(){
      if(finished) return;
      var c = null;
      try { c = paOwnedCache(); } catch(e){}
      done(!!(c && c.isAdmin), (c && c.owned) || {}, sawUser || paSignedInStored());
    }, 8000);
    var directTried = false;
    function directCheck(next){
      if(directTried || finished){ next(); return; }
      directTried = true;
      var sess = null;
      try { sess = JSON.parse(localStorage.getItem('sb-eofsotgclhwsdwvbbtib-auth-token') || 'null'); } catch(e){}
      if(!sess || !sess.access_token || !sess.user || !sess.user.id || typeof fetch !== 'function'){ next(); return; }
      sawUser = true;
      var meta = sess.user.app_metadata || {};
      if(meta.is_admin === true){ done(true, {}, true); return; }
      var cfg = (typeof PA_AUTH_CONFIG !== 'undefined' && PA_AUTH_CONFIG) || {};
      var base = cfg.supabaseUrl || 'https://eofsotgclhwsdwvbbtib.supabase.co';
      var key = cfg.supabaseAnonKey || 'sb_publishable_4d5gOEpkTOMp7NadcV9ErA_Ujcc2ahU';
      var ctrl = null, timer = null;
      try {
        if(typeof AbortController !== 'undefined'){
          ctrl = new AbortController();
          timer = setTimeout(function(){ try { ctrl.abort(); } catch(e){} }, 6000);
        }
      } catch(e){ ctrl = null; }
      var opts = {headers: {'apikey': key, 'Authorization': 'Bearer ' + sess.access_token}};
      if(ctrl) opts.signal = ctrl.signal;
      fetch(base + '/rest/v1/user_purchases?select=product_id,expires_at,status&user_id=eq.' + encodeURIComponent(sess.user.id), opts)
        .then(function(r){
          if(timer) clearTimeout(timer);
          if(!r.ok) throw new Error('rest ' + r.status);
          return r.json();
        })
        .then(function(rows){
          var owned = {}, now = Date.now();
          (rows || []).forEach(function(row){
            if(String(row.status) !== 'active') return;
            if(row.expires_at && Date.parse(row.expires_at) <= now) return;
            var pid = String(row.product_id || '')
              .replace(/^com\.paymentstraininghub\.app\./, '')
              .replace(/\.renewal$/, '');
            if(pid) owned[pid] = true;
          });
          done(false, owned, true);
        })
        .catch(function(){ if(timer) clearTimeout(timer); if(!finished) next(); });
    }
    var authWaits = 0;
    directCheck(function(){ (function start(){
    if(typeof paAuthLoadClient !== 'function'){
      if(++authWaits > 100){ done(false, {}, false); return; }
      setTimeout(start, 50);
      return;
    }
    try {
      paAuthLoadClient(function(client){
        if(!client){ done(false, {}, false); return; }
        client.auth.getSession().then(function(res){
          var user = res && res.data && res.data.session && res.data.session.user;
          if(!user){ try{ var raw=paAuthStorage.getItem(PA_AUTH_TOKEN_KEY); var parsed=raw?JSON.parse(raw):null; user=parsed&&parsed.user; }catch(e){} }
          if(!user){ done(false, {}, false); return; }
          sawUser = true;
          var meta = user.app_metadata || {};
          if(meta.is_admin === true){ done(true, {}, true); return; }
          return client.from('user_purchases')
            .select('product_id, expires_at, status')
            .eq('user_id', user.id)
            .then(function(resp){
              var owned = {};
              var rows = (resp && !resp.error && resp.data) || [];
              var now = Date.now();
              for(var i = 0; i < rows.length; i++){
                var row = rows[i] || {};
                if(String(row.status) !== 'active') continue;
                if(row.expires_at && Date.parse(row.expires_at) <= now) continue;
                var pid = String(row.product_id || '')
                  .replace(/^com\.paymentstraininghub\.app\./, '')
                  .replace(/\.renewal$/, '');
                if(pid) owned[pid] = true;
              }
              done(false, owned, true);
            });
        }).catch(function(){ done(false, {}, sawUser); });
      });
    } catch(e){ done(false, {}, sawUser); }
    })(); });
  });
  return PA_GATE_STATE_PROMISE;
}
function paGateStyles(){
  if(document.getElementById('pa-gate-styles')) return;
  var css = [
    '.pa-gate-badge{display:inline-block;flex:0 0 auto;font-size:12px;font-weight:700;line-height:1.4;padding:2px 8px;border-radius:999px;margin-left:8px;vertical-align:middle;white-space:nowrap;}',
    '.li-text .pa-gate-badge{margin:6px 0 0 0;}',
    '.pa-gate-free{background:#DCFCE7;color:#166534;border:1px solid #86EFAC;}',
    '.pa-gate-locked{background:#FEF3C7;color:#92400E;border:1px solid #FCD34D;}',
    '.pa-gate-panel{background:#0B1B30;color:#E2E8F0;border:1px solid #1E3A5F;border-radius:12px;padding:20px 24px;margin:20px 0;}',
    '.pa-gate-panel h2{color:#5EEAD4;margin:0 0 10px;font-size:20px;}',
    '.pa-gate-panel p{color:#E2E8F0;line-height:1.6;margin:0 0 12px;}',
    '.pa-gate-panel a{color:#5EEAD4;}',
    '.pa-gate-panel s{color:#94A3B8;}',
    '.pa-gate-panel .pa-gate-price b{color:#FFFFFF;font-size:19px;}',
    '.pa-gate-panel .pa-gate-buy{display:inline-block;background:#FBBF24;color:#0B1B30;border-radius:10px;padding:12px 20px;font-size:16px;font-weight:700;text-decoration:none;margin:4px 0 14px;}',
    '.pa-gate-panel .pa-gate-foot{font-size:14px;color:#CBD5E1;margin:0;}',
    '.pa-gate-panel .pa-gate-foot a{color:#5EEAD4;}'
  ].join('\n');
  var st = document.createElement('style');
  st.id = 'pa-gate-styles';
  st.type = 'text/css';
  if(st.styleSheet){ st.styleSheet.cssText = css; } else { st.appendChild(document.createTextNode(css)); }
  document.head.appendChild(st);
}
function paGateHide(el){
  try { el.style.display = 'none'; } catch(e){}
  try { el.setAttribute('data-pa-gate-hidden', '1'); } catch(e){}
}
function paGateInsertPanelAfterVisible(container, panel){
  var anchor = null;
  for(var j = container.children.length - 1; j >= 0; j--){
    var c = container.children[j];
    if(c.tagName === 'SCRIPT' || c.tagName === 'STYLE') continue;
    if(!c.getAttribute('data-pa-gate-hidden')){ anchor = c; break; }
  }
  if(anchor && anchor.nextSibling) container.insertBefore(panel, anchor.nextSibling);
  else container.appendChild(panel);
}
function paGateSilence(sampleId){
  try { if(typeof pauseAllAudio === 'function') pauseAllAudio(); } catch(e){}
  /* studioCancelAutoplay clears wantAutoplay and audioPlayWanted as
     well as disarming the retry: pausing alone lets the async setSrc
     callback and the failover path restart playback. */
  try { if(typeof studioCancelAutoplay === 'function') studioCancelAutoplay(sampleId); } catch(e){}
  try { if(typeof studioDisarmAutoplayRetry === 'function') studioDisarmAutoplayRetry(sampleId); } catch(e){}
  try {
    var a = document.getElementById('studio-audio-' + sampleId);
    if(a && a.pause) a.pause();
  } catch(e){}
}
function paGateLockPanel(lessonId, chapterId, partId, state, main){
  var part = (partId && PA_LESSON_GATE.parts[partId]) || null;
  var integ = PA_LESSON_GATE.integrated;
  var isBuyer = !!(state && state.owned && Object.keys(state.owned).some(function(k){ return state.owned[k]; }));
  var panel = document.createElement('div');
  panel.id = 'pa-gate-panel';
  panel.className = 'pa-gate-panel';
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', 'Unlock the full lesson');
  var h = document.createElement('h2');
  h.textContent = 'Unlock the full lesson';
  panel.appendChild(h);
  var p1 = document.createElement('p');
  if(part){
    p1.textContent = 'This lesson is part of ' + part.name + '. Buying the course unlocks all ' + part.lessons + ' lessons in ' + part.chapters + ' modules, with full text and audio narration, for 1 year.';
  } else {
    p1.textContent = 'This lesson is part of a course. Buying the course unlocks the full lesson, with full text and audio narration, for 1 year.';
  }
  panel.appendChild(p1);
  if(part && !isBuyer){
    var price = document.createElement('p');
    price.className = 'pa-gate-price';
    var struck = document.createElement('s');
    struck.textContent = '₹' + Number(part.list).toLocaleString('en-IN');
    price.appendChild(struck);
    price.appendChild(document.createTextNode(' '));
    var sale = document.createElement('b');
    sale.textContent = '₹' + Number(part.sale).toLocaleString('en-IN');
    price.appendChild(sale);
    price.appendChild(document.createTextNode(' for 1 year of access.'));
    panel.appendChild(price);
  }
  var p2 = document.createElement('p');
  p2.appendChild(document.createTextNode('Want the whole library? ' + integ.name + ' unlocks all ' + integ.chapters + ' modules and ' + integ.lessons + ' lessons' + (isBuyer ? '. ' : ' for ')));
  if(!isBuyer){
    var struck2 = document.createElement('s');
    struck2.textContent = '₹' + Number(integ.list).toLocaleString('en-IN');
    p2.appendChild(struck2);
    p2.appendChild(document.createTextNode(' '));
    var sale2 = document.createElement('b');
    sale2.textContent = '₹' + Number(integ.sale).toLocaleString('en-IN');
    p2.appendChild(sale2);
    p2.appendChild(document.createTextNode('. '));
  }
  var integLink = document.createElement('a');
  integLink.href = '/payment?bundle=integrated';
  integLink.textContent = 'See the Integrated Course';
  p2.appendChild(integLink);
  panel.appendChild(p2);
  if(part){
    var buy = document.createElement('a');
    buy.className = 'pa-gate-buy';
    buy.href = '/payment?bundle=all-in-one';
    buy.textContent = 'Get All-in-One';
    panel.appendChild(buy);
  }
  var foot = document.createElement('p');
  foot.className = 'pa-gate-foot';
  var fv=document.createElement('a'); fv.href='/free-lessons'; fv.textContent='Watch the free video lessons'; foot.appendChild(fv); foot.appendChild(document.createTextNode('. '));
  var chLink = null;
  if(main){
    var anchors = main.querySelectorAll('a[href*="/chapters/"]');
    if(anchors && anchors.length) chLink = anchors[0].getAttribute('href');
  }
  if(chLink){
    var back = document.createElement('a');
    back.href = chLink;
    back.textContent = 'Back to the module';
    foot.appendChild(back);
    foot.appendChild(document.createTextNode('. '));
  }
  if(!state.signedIn){
    foot.appendChild(document.createTextNode('Already bought this course? '));
    var signin = document.createElement('a');
    var ret = '/payment';
    try {
      if(typeof paBuyPromptResolve === 'function'){ ret = paBuyPromptResolve(window.location.href) || ret; }
      else { ret = window.location.pathname + window.location.search; }
    } catch(e){}
    signin.href = '/signin?next=' + encodeURIComponent(ret);
    signin.textContent = 'Sign in to unlock it';
    foot.appendChild(signin);
    foot.appendChild(document.createTextNode('.'));
  }
  panel.appendChild(foot);
  return panel;
}
function paGateApplyToLessonPage(lessonId, state){
  var main = document.querySelector('.lesson-main');
  if(!main) return;
  if(document.getElementById('pa-gate-panel')) return;
  var chapterId = paGateChapterOf(lessonId);
  var partId = chapterId ? PA_LESSON_GATE.part[chapterId] : null;
  var contentEl = document.getElementById('pf-content-' + lessonId);
  if(!contentEl) contentEl = main.querySelector('[id^="pf-content-"]');
  var studioEl = document.getElementById('studio-studio-' + lessonId);
  if(!studioEl) studioEl = main.querySelector('.studio');
  var beatsEl = main.querySelector('ol.pf-beats');
  var beatsCard = null;
  if(beatsEl){
    beatsCard = beatsEl.parentNode;
    while(beatsCard && beatsCard !== main && !(beatsCard.classList && beatsCard.classList.contains('pf-card'))) beatsCard = beatsCard.parentNode;
    if(beatsCard === main) beatsCard = beatsEl.parentNode;
  }
  var kids = [];
  for(var i = 0; i < main.children.length; i++) kids.push(main.children[i]);
  var seenH2 = false;
  var navKeep = false;
  for(var k = 0; k < kids.length; k++){
    var el = kids[k];
    var tag = el.tagName;
    if(tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEMPLATE' || tag === 'NOSCRIPT') continue;
    if(el === contentEl) continue;
    if(el === beatsCard) continue;
    if(el === studioEl) continue;
    var cls = el.classList;
    if(cls && (cls.contains('pf-player-card') || cls.contains('pf-tab-card') || cls.contains('flow-embed') || cls.contains('rail-tool'))){
      paGateHide(el);
      continue;
    }
    if(tag === 'H2'){
      seenH2 = true;
      var next = kids[k + 1];
      var txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if(next === contentEl || next === beatsCard){ navKeep = false; continue; }
      if(txt === 'More in this module' || txt === 'Next lesson'){ navKeep = true; continue; }
      navKeep = false;
      paGateHide(el);
      continue;
    }
    if(!seenH2) continue;
    if(navKeep) continue;
    paGateHide(el);
  }
  paGateSilence('studio-' + lessonId);
  /* The tool rail sits outside .lesson-main and holds the Open
     transcript button, so hide it explicitly for locked lessons. */
  var rails = document.querySelectorAll('nav.tool-rail, .tool-rail');
  for(var r = 0; r < rails.length; r++) paGateHide(rails[r]);
  /* No transcript preview: the whole studio block (transcript, player,
     scenes, exercises, quiz, notes) stays hidden. Only the agenda
     card (which now carries the pf-content-<lesson> id) and the beats
     outline above remain visible. */
  if(studioEl) paGateHide(studioEl);
  /* The beats outline stays as what to expect, but its items must not
     act as audio jump controls: strip the seek affordance the inline
     page script binds to, so a click or keypress on a beat does
     nothing. The outline text stays visible. */
  if(beatsCard){
    var seekables = beatsCard.querySelectorAll('[data-pf-seek]');
    for(var s = 0; s < seekables.length; s++){
      var b = seekables[s];
      b.removeAttribute('data-pf-seek');
      b.removeAttribute('role');
      b.removeAttribute('tabindex');
      b.removeAttribute('aria-label');
    }
    /* Titles only: each beat description is the opening sentence of
       the narration, so remove it on locked lessons. The beat title
       stays as the outline. Hidden marker spans are left alone. */
    var beatItems = beatsCard.querySelectorAll('.pf-beat');
    for(var bi = 0; bi < beatItems.length; bi++){
      var titleEl = beatItems[bi].querySelector('.pf-beat-title');
      if(!titleEl || !titleEl.parentNode) continue;
      var beatParent = titleEl.parentNode;
      var beatKids = [];
      for(var ci = 0; ci < beatParent.childNodes.length; ci++) beatKids.push(beatParent.childNodes[ci]);
      var pastTitle = false;
      for(var cj = 0; cj < beatKids.length; cj++){
        var n = beatKids[cj];
        if(n === titleEl){ pastTitle = true; continue; }
        if(!pastTitle) continue;
        if(n.nodeType === 1 && n.tagName === 'BR'){ beatParent.removeChild(n); continue; }
        if(n.nodeType === 1 && n.tagName === 'SPAN' && !n.hasAttribute('hidden')){ beatParent.removeChild(n); }
        break;
      }
    }
  }
  paGateEarlyDiscard();
  var panel = paGateLockPanel(lessonId, chapterId, partId, state, main);
  if(studioEl && studioEl.parentNode) studioEl.parentNode.insertBefore(panel, studioEl);
  else if(contentEl) paGateInsertPanelAfterVisible(contentEl, panel);
  else main.appendChild(panel);
}
function paGateBadgeLessonLinks(state){
  paGateStyles();
  var links = document.querySelectorAll('a[href]');
  for(var i = 0; i < links.length; i++){
    var a = links[i];
    if(a.getAttribute('data-pa-gate')) continue;
    var href = a.getAttribute('href') || '';
    if(!href || href.charAt(0) === '#') continue;
    var lessonId = null;
    var dl = a.getAttribute('data-lesson');
    if(dl && /^ch\d+s\d+$/.test(dl)) lessonId = dl;
    if(!lessonId){
      try {
        var u = new URL(href, window.location.href);
        if(u.protocol !== 'http:' && u.protocol !== 'https:') continue;
        var m = /\/lessons\/(ch\d+s\d+)(?:\.html)?$/.exec(u.pathname);
        if(m) lessonId = m[1];
      } catch(e){ continue; }
    }
    if(!lessonId) continue;
    var ch = paGateChapterOf(lessonId);
    if(!ch || !PA_LESSON_GATE.first[ch]) continue;
    var locked = !paGateCanRead(lessonId, state);
    var badge = null, cls = null;
    if(locked){ badge = 'Locked'; cls = 'pa-gate-locked'; }
    else continue;
    a.setAttribute('data-pa-gate', locked ? 'locked' : 'free');
    var s = document.createElement('span');
    s.className = 'pa-gate-badge ' + cls;
    s.textContent = badge;
    /* Badge placement (17 Nov 2026, badge layout fix): the badge must
       never be a flex item competing with the lesson title. In the
       side panel and sidebar rows the link is display:flex and the
       title block shrinks to min-width 0 with overflow-wrap anywhere,
       so a nowrap badge appended to the link starved the title to one
       letter per line. The badge goes inside the title block instead
       (.li-text in the side panel, .t in the sidebar), where it flows
       under or after the title without taking row width. Links with
       no title block (module rows, search results, More in this
       module) are not flex rows, so the link itself stays the host. */
    var host = a.querySelector('.li-text') || a.querySelector('.t') || a;
    host.appendChild(s);
  }
}
function paGateInit(){
  var lessonId = null;
  try {
    var m = /\/lessons\/(ch\d+s\d+)/.exec(window.location.pathname || '');
    if(m) lessonId = m[1];
  } catch(e){}
  function apply(state){
    paGateStyles();
    var unlocked = !lessonId || paGateCanRead(lessonId, state);
    paGateApplyShortUnit(state);
    if(lessonId && state && !state.signedIn) paGateSilence('studio-' + lessonId);
    if(lessonId && !unlocked) paGateApplyToLessonPage(lessonId, state);
    else if(lessonId && state && state.signedIn) paGateEarlyUnlock();
    paGateBadgeLessonLinks(state);
    setTimeout(function(){ try { paGateBadgeLessonLinks(state); } catch(e){} }, 1500);
    try { paStyleAfterGate(lessonId, unlocked); } catch(e){}
  }
  var signedOut = false;
  try {
    if(typeof paBuyPromptHasSession === 'function') signedOut = !paBuyPromptHasSession();
    else {
      var raw = null;
      try { raw = localStorage.getItem('sb-eofsotgclhwsdwvbbtib-auth-token'); } catch(e2){}
      signedOut = !raw && document.cookie.indexOf('pth_auth_sb_eofsotgclhwsdwvbbtib_auth_token_n=') === -1;
    }
  } catch(e){ signedOut = false; }
  if(signedOut){ apply({isAdmin: false, owned: {}, signedIn: false}); return; }
  paGateState().then(apply);
}
document.addEventListener('DOMContentLoaded', paGateInit);

/* ===== Free-content sign-in prompt (2 Dec 2026) ===== */
/* Free lessons ask for a free account
   when a signed-out visitor tries to start one. The prompt fires
   only on the start/open click: no prompt on page load, scroll, or
   viewing a landing page, so pages stay visible and indexable.
   Signed-in visitors, including the admin account, are never
   prompted. Paid lesson behaviour is unchanged, and free kits
   already ask for sign-in on their own pages. Direct arrival by
   URL on any lesson page or free unit page is gated too
   (widened 2 Dec 2026 to every /lessons/* page):
   the same prompt shows on load with no dismiss, so the lesson
   stays behind the blurred overlay until sign-in. The content
   remains in the HTML, so pages stay indexable. */
function paFreePromptIsFreeTarget(url){
  if(/\/lessons\/[^\/]+$/.test(url.pathname)) return true;
  return false;
}
function paFreePromptOnClick(ev){
  if(!ev || ev.defaultPrevented) return;
  if(typeof ev.button === 'number' && ev.button !== 0) return;
  if(ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
  var t = ev.target;
  var a = null;
  while(t && t !== document){
    if(t.tagName === 'A'){ a = t; break; }
    t = t.parentNode;
  }
  if(!a) return;
  var href = a.getAttribute ? a.getAttribute('href') : null;
  if(!href || href.charAt(0) === '#') return;
  if(a.hasAttribute && a.hasAttribute('download')) return;
  if(a.getAttribute && String(a.getAttribute('target') || '').toLowerCase() === '_blank') return;
  var url;
  try{ url = new URL(href, window.location.href); }catch(e){ return; }
  if(url.origin !== window.location.origin) return;
  if(!paFreePromptIsFreeTarget(url)) return;
  if(paBuyPromptHasSession()) return;
  var shown = paBuyPromptShow(href, {
    title: 'Sign in to continue',
    body: 'Course lessons need an account and course access. Sign in, or watch the free video lessons first.',
    signupLabel: 'Create free account',
    fallback: '/courses'
  });
  if(shown) ev.preventDefault();
}
document.addEventListener('click', paFreePromptOnClick);
function paFreePromptGateDirectArrival(){
  if(paBuyPromptHasSession()) return;
  var url;
  try{ url = new URL(window.location.href); }catch(e){ return; }
  if(!paFreePromptIsFreeTarget(url)) return;
  paBuyPromptShow(url.pathname + url.search, {
    title: 'Sign in to continue',
    body: 'Course lessons need an account and course access. Sign in, or watch the free video lessons first.',
    signupLabel: 'Create free account',
    fallback: url.pathname,
    noDismiss: true
  });
}
if(document.body){ paFreePromptGateDirectArrival(); }
else{ document.addEventListener('DOMContentLoaded', paFreePromptGateDirectArrival); }

/* ===== Learner-chosen lesson style (17 Nov 2026) ===== */
/* The learner picks List or Canvas once, with an example preview of each
   style, at the start of a chapter. The choice is kept in localStorage
   (no server change) and the toggle at the top of every lesson page
   switches styles at any time. Only visibility classes change: the
   audio element is never touched, so playback and position survive a
   style switch. Locked lessons never see this UI: the style class and
   the toggle/picker appear only after the gate resolves to unlocked
   (see paStyleAfterGate, called from paGateInit). Before the gate
   resolves, lesson pages provisionally show the safe default (list),
   which matches the locked outline; a saved canvas preference applies
   only after access is confirmed. No lesson content is changed here.
   The side panel option shares the playback-hide contract with
   assets/pf-enhance.js: the key pa-ui-hide-panel-while-playing and the
   body marker class pa-ui-rail-playback-hidden. */
var PA_STYLE_KEY = 'pa-ui-lesson-style';
var PA_STYLE_PANEL_KEY = 'pa-ui-hide-panel-while-playing';
function paStyleLsGet(k){ try { return window.localStorage.getItem(k); } catch(e){ return null; } }
function paStyleLsSet(k, v){ try { window.localStorage.setItem(k, v); } catch(e){} }
function paStyleGet(){ var v = paStyleLsGet(PA_STYLE_KEY); return (v === 'canvas' || v === 'list') ? v : null; }
function paStylePath(){ try { return window.location.pathname || ''; } catch(e){ return ''; } }
function paStyleIsLesson(){ return paStylePath().indexOf('/lessons/') !== -1; }
function paStyleIsChapter(){ return paStylePath().indexOf('/chapters/') !== -1; }
function paStyleEl(tag, cls, text){ var el = document.createElement(tag); if(cls) el.className = cls; if(text) el.textContent = text; return el; }
function paStyleMarkFlows(){
  try {
    var main = document.querySelector('.lesson-main');
    if(!main) return;
    var beats = main.querySelector('ol.pf-beats');
    if(beats){
      var card = beats.parentNode;
      while(card && card !== main && !(card.classList && card.classList.contains('pf-card'))) card = card.parentNode;
      if(card && card !== main) card.classList.add('pf-flows-card');
    }
    var heads = main.querySelectorAll('h2');
    for(var i = 0; i < heads.length; i++){
      if(heads[i].textContent === 'How it flows') heads[i].classList.add('pf-flows-header');
    }
  } catch(e){}
}
function paStyleRefreshStudio(){
  try {
    if(typeof studioRefresh !== 'function') return;
    var el = document.querySelector('.lesson-main .studio');
    if(!el || !el.id) return;
    var id = el.id;
    if(id.indexOf('studio-') === 0) id = id.substring(7);
    studioRefresh(id);
  } catch(e){}
}
function paStyleApply(style){
  try {
    document.body.classList.remove('pf-style-list', 'pf-style-canvas');
    document.body.classList.add(style === 'canvas' ? 'pf-style-canvas' : 'pf-style-list');
    var btns = document.querySelectorAll('.pf-style-toggle button');
    for(var i = 0; i < btns.length; i++){
      btns[i].setAttribute('aria-pressed', btns[i].getAttribute('data-pf-style') === style ? 'true' : 'false');
    }
    if(style === 'canvas') paStyleRefreshStudio();
  } catch(e){}
}
function paStyleChoose(style){
  paStyleLsSet(PA_STYLE_KEY, style);
  paStyleApply(style);
  try {
    var picker = document.querySelector('.pf-style-picker');
    if(picker && picker.parentNode) picker.parentNode.removeChild(picker);
  } catch(e){}
}
function paStyleAnyMediaPlaying(){
  try {
    var m = document.querySelectorAll('audio, video');
    for(var i = 0; i < m.length; i++){ if(!m[i].paused && !m[i].ended) return true; }
  } catch(e){}
  return false;
}
function paStylePanelOptChanged(on){
  paStyleLsSet(PA_STYLE_PANEL_KEY, on ? '1' : '0');
  try {
    if(!on){
      if(document.body.classList.contains('pa-ui-rail-playback-hidden')){
        document.body.classList.remove('pa-ui-rail-playback-hidden');
        document.body.classList.remove('pa-ui-rail-hidden');
      }
    } else if(paStyleAnyMediaPlaying() && paStyleLsGet('pa-ui-rail-hidden') !== '1'){
      document.body.classList.add('pa-ui-rail-hidden');
      document.body.classList.add('pa-ui-rail-playback-hidden');
    }
  } catch(e){}
}
function paStyleBuildBar(){
  try {
    if(document.querySelector('.pf-style-bar')) return;
    var main = document.querySelector('.lesson-main');
    if(!main) return;
    var bar = paStyleEl('div', 'pf-style-bar');
    var toggle = paStyleEl('div', 'pf-style-toggle');
    toggle.setAttribute('role', 'group');
    toggle.setAttribute('aria-label', 'Lesson style');
    var cur = paStyleGet() || 'list';
    var listBtn = paStyleEl('button', null, 'List');
    listBtn.type = 'button';
    listBtn.setAttribute('data-pf-style', 'list');
    listBtn.setAttribute('aria-pressed', cur === 'list' ? 'true' : 'false');
    listBtn.addEventListener('click', function(){ paStyleChoose('list'); });
    var canvasBtn = paStyleEl('button', null, 'Canvas');
    canvasBtn.type = 'button';
    canvasBtn.setAttribute('data-pf-style', 'canvas');
    canvasBtn.setAttribute('aria-pressed', cur === 'canvas' ? 'true' : 'false');
    canvasBtn.addEventListener('click', function(){ paStyleChoose('canvas'); });
    toggle.appendChild(listBtn);
    toggle.appendChild(canvasBtn);
    bar.appendChild(toggle);
    main.insertBefore(bar, main.firstChild);
  } catch(e){}
}
function paStyleBuildOption(style, name, desc){
  var btn = paStyleEl('button', 'pf-style-option');
  btn.type = 'button';
  var prev;
  var i;
  if(style === 'list'){
    prev = paStyleEl('div', 'pf-style-preview-list');
    for(i = 0; i < 4; i++) prev.appendChild(paStyleEl('span', i === 1 ? 'pf-on' : null));
  } else {
    prev = paStyleEl('div', 'pf-style-preview-canvas');
    for(i = 0; i < 3; i++) prev.appendChild(paStyleEl('span', i === 0 ? 'pf-on' : null));
  }
  prev.setAttribute('aria-hidden', 'true');
  btn.appendChild(prev);
  btn.appendChild(paStyleEl('div', 'pf-style-option-name', name));
  btn.appendChild(paStyleEl('div', 'pf-style-option-desc', desc));
  btn.addEventListener('click', function(){ paStyleChoose(style); });
  return btn;
}
function paStyleBuildPicker(host, beforeNode){
  try {
    if(document.querySelector('.pf-style-picker')) return;
    if(paStyleGet()) return;
    var picker = paStyleEl('div', 'pf-style-picker');
    picker.appendChild(paStyleEl('h2', 'pf-style-picker-title', 'How would you like to view lessons?'));
    picker.appendChild(paStyleEl('p', 'pf-style-picker-sub', 'Pick a style. You can switch any time with the List and Canvas toggle at the top of a lesson.'));
    var opts = paStyleEl('div', 'pf-style-options');
    opts.appendChild(paStyleBuildOption('list', 'List', 'The lesson steps in a list, with the player card and the full text below.'));
    opts.appendChild(paStyleBuildOption('canvas', 'Canvas', 'Visual scenes that follow the narration, in the Studio player.'));
    picker.appendChild(opts);
    if(beforeNode) host.insertBefore(picker, beforeNode);
    else host.appendChild(picker);
  } catch(e){}
}
function paStyleChapterPicker(){
  try {
    if(!paStyleIsChapter()) return;
    if(paStyleGet()) return;
    var main = document.querySelector('main');
    if(!main) return;
    var before = main.firstChild;
    var h1 = main.querySelector('h1');
    if(h1){
      var card = h1.parentNode;
      while(card && card !== main && !(card.classList && card.classList.contains('pf-card'))) card = card.parentNode;
      if(card && card !== main && card.nextSibling) before = card.nextSibling;
    }
    paStyleBuildPicker(main, before);
  } catch(e){}
}
function paStyleLessonPicker(){
  try {
    if(paStyleGet()) return;
    var main = document.querySelector('.lesson-main');
    if(!main) return;
    var bar = main.querySelector('.pf-style-bar');
    paStyleBuildPicker(main, bar ? bar.nextSibling : main.firstChild);
  } catch(e){}
}
function paStyleAfterGate(lessonId, unlocked){
  if(!lessonId) return;
  paStyleMarkFlows();
  if(!unlocked){
    try { document.body.classList.remove('pf-style-list', 'pf-style-canvas'); } catch(e){}
    return;
  }
  paStyleApply(paStyleGet() || 'list');
  paStyleBuildBar();
  paStyleLessonPicker();
}
(function paStyleProvisional(){
  try {
    if(paStyleIsLesson()){
      paStyleMarkFlows();
      if(paStyleGet() !== 'canvas') document.body.classList.add('pf-style-list');
    } else if(paStyleIsChapter()){
      paStyleChapterPicker();
    }
  } catch(e){}
})();
document.addEventListener('DOMContentLoaded',function(){ paRequestOwnedState(); paRefreshOwnedUI(); setTimeout(function(){paRefreshOwnedUI();},2000); setTimeout(function(){paRefreshOwnedUI();},5000); });
