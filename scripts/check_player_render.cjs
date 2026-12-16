// PLAYER 16:9 LOCK render guard: mobile aspect + controls overlap test.
// Usage: BASE=http://127.0.0.1:8899 node scripts/check_player_render.cjs
const {chromium}=require('/home/hatch/workspace/node_modules/playwright-core');
const BASE=process.env.BASE||'https://www.paymentstraininghub.com';
const PAGES=(process.argv[2]?process.argv[2].split(','):['/lessons/ch6s3.html','/lessons/ch86s4.html','/lessons/ch1s1.html']);
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.HOME+'/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',args:['--no-sandbox']});
 let fail=0;
 for(const scheme of ['light','dark']){
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,colorScheme:scheme});
  for(const p of PAGES){
   const page=await ctx.newPage();
   await page.goto(BASE+p,{waitUntil:'domcontentloaded',timeout:45000});
   await page.waitForTimeout(1500);
   await page.evaluate(()=>{document.querySelectorAll('[data-pa-gate-hidden]').forEach(e=>e.removeAttribute('data-pa-gate-hidden'));document.querySelectorAll('.studio,.player,.lesson-main').forEach(e=>{e.style.display='block';e.style.visibility='visible';e.style.opacity='1'})});
   const r=await page.evaluate(()=>{
     const player=document.querySelector('.lesson-main .player'),canvas=document.querySelector('.studio-canvas'),bar=document.querySelector('.playerbar'),scene=document.querySelector('.studio-scene-vis.active');
     if(!player||!canvas||!bar)return{error:'player missing'};
     const pr=player.getBoundingClientRect(),cr=canvas.getBoundingClientRect(),br=bar.getBoundingClientRect();
     const aspect=pr.width/pr.height;
     const ctrls=[...bar.querySelectorAll('button')].filter(b=>b.getClientRects().length&&!b.closest('.ctrl-popover')).map(b=>b.getBoundingClientRect());
     const outside=ctrls.filter(b=>b.left<br.left-1||b.right>br.right+1||b.top<br.top-1||b.bottom>br.bottom+1).length;
     const stepVisible=[...document.querySelectorAll('.ctrl-step,.player-stage')].some(e=>getComputedStyle(e).display!=='none');
     // overlap: bar must be inside player bottom; scene scroll viewport padded so text ends above bar
     const padB=scene?parseFloat(getComputedStyle(scene).paddingBottom):0;
     const overlap=(br.top<pr.top||br.bottom>pr.bottom+1||padB<br.height)?1:0;
     return{aspect:+aspect.toFixed(3),player:[Math.round(pr.width),Math.round(pr.height)],barH:Math.round(br.height),outside,stepVisible,overlap,padB};
   });
   const ok=!r.error&&Math.abs(r.aspect-16/9)<0.03&&r.outside===0&&!r.stepVisible&&r.overlap===0;
   console.log(scheme,p,ok?'PASS':'FAIL',JSON.stringify(r)); if(!ok)fail++;
   await page.close();
  }
  await ctx.close();
 }
 await browser.close(); process.exit(fail?1:0);
})();
