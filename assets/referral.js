/* Referral card: code, progress, balance for every signed-in user. */
(function(){
  function el(id){return document.getElementById(id);}
  function render(html){var c=el('pa-referral-card'); if(c) c.innerHTML=html;}
  function start(){
    var card=el('pa-referral-card'); if(!card) return;
    if(typeof paAuthAccessToken!=='function'){render('<h2>Refer and earn ₹300 PTH credit</h2><p>Sign in to see your referral code.</p>');return;}
    paAuthAccessToken().then(function(token){
      if(!token){render('<h2>Refer and earn ₹300 PTH credit</h2><p>Sign in to see your referral code. <a href="signin?next=%2Fdashboard">Sign in</a></p>');return;}
      var base=PA_AUTH_CONFIG.supabaseUrl+'/rest/v1/';
      var h={'apikey':PA_AUTH_CONFIG.supabaseAnonKey,'Authorization':'Bearer '+token};
      Promise.all([
        fetch(base+'referral_codes?select=code',{headers:h}).then(function(r){return r.json();}),
        fetch(base+'referral_credits?select=amount_minor,currency,status,expires_at',{headers:h}).then(function(r){return r.json();}),
        fetch(base+'referral_uses?select=status&status=eq.completed',{headers:h}).then(function(r){return r.json();}),
        fetch(base+"user_purchases?select=product_id,status,expires_at&status=eq.active",{headers:h}).then(function(r){return r.json();})
      ]).then(function(res){
        var code=(res[0]&&res[0][0]&&res[0][0].code)||'';
        var bal=0, now=Date.now();
        (res[1]||[]).forEach(function(c){ if(c.currency==='INR'&&c.status==='available'&&(!c.expires_at||Date.parse(c.expires_at)>now)) bal+=c.amount_minor; });
        var done=Array.isArray(res[2])?res[2].length:0;
        var eligible=(res[3]||[]).some(function(p){return /app\.(integrated|all-in-one)/.test(p.product_id||'')&&(!p.expires_at||Date.parse(p.expires_at)>now);});
        if(!eligible){render('<h2>Refer and earn ₹300 PTH credit</h2><p>Referral is open to Integrated Course and Pro Pack buyers. Buy Integrated or Pro Pack to get your referral code. Codes work only on Integrated and Pro Pack, first purchase only.</p>'+(bal?'<p>PTH credit balance: <b>₹'+(bal/100).toLocaleString('en-IN')+'</b></p>':''));return;}
        if(!code){render('<h2>Refer and earn ₹300 PTH credit</h2><p>Your referral code is being set up. Please refresh in a minute.</p>');return;}
        var link='https://www.paymentstraininghub.com/payment?bundle=all-in-one&ref='+code;
        render('<h2>Refer and earn ₹300 PTH credit</h2>'+
          '<p>Share your code. When your friend makes a first purchase of Integrated Course or Pro Pack, you get <b>₹300 PTH credit</b>. Maximum 5 referrals, ₹1,500 PTH credit. PTH credit works on Pro Pack and its upgrade.</p>'+
          '<p>Your code: <b style="font-size:1.3em;letter-spacing:2px">'+code+'</b> '+
          '<button type="button" class="studio-btn" id="pa-ref-copy">Copy link</button></p>'+
          '<p>Referrals completed: <b>'+done+' / 5</b> &middot; PTH credit balance: <b>₹'+(bal/100).toLocaleString('en-IN')+'</b></p>'+
          '<p id="pa-ref-status" role="status"></p>');
        var b=el('pa-ref-copy');
        if(b) b.onclick=function(){
          function doneMsg(){var s=el('pa-ref-status'); if(s)s.textContent='Referral link copied: '+link;}
          if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(link).then(doneMsg,doneMsg);}else{doneMsg();}
        };
      }).catch(function(){render('<h2>Refer and earn ₹300 PTH credit</h2><p>Could not load your referral code. Please refresh.</p>');});
    });
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){setTimeout(start,800);});
  else setTimeout(start,800);
})();
