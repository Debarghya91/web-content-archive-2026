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
     const innerScroll=scene?(scene.scrollHeight>scene.clientHeight+2||getComputedStyle(scene).overflowY==='auto'||getComputedStyle(scene).overflowY==='scroll')?1:0:1;
     const syncCard=document.querySelector('.pf-sync-card')?1:0;
     return{innerScroll,syncCard,aspect:+aspect.toFixed(3),player:[Math.round(pr.width),Math.round(pr.height)],barH:Math.round(br.height),outside,stepVisible,overlap,padB};
   });
   // fullscreen must truly fill the screen (native or iPhone pseudo fallback), then exit back to 16:9
   const fs=await page.evaluate(async()=>{
     const btn=document.querySelector('button[aria-label="Fullscreen"]');
     if(!btn)return{error:'fullscreen button missing'};
     btn.click();
     await new Promise(res=>setTimeout(res,1000));
     const player=document.querySelector('.lesson-main .player');
     const pr=player.getBoundingClientRect();
     const filled={w:Math.round(pr.width),h:Math.round(pr.height),vw:innerWidth,vh:innerHeight,
       native:!!document.fullscreenElement,pseudo:player.classList.contains('pf-pseudo-fullscreen')};
     btn.click();
     await new Promise(res=>setTimeout(res,500));
     const pr2=player.getBoundingClientRect();
     filled.exited=!document.fullscreenElement&&!player.classList.contains('pf-pseudo-fullscreen');
     filled.afterAspect=+(pr2.width/pr2.height).toFixed(3);
     return filled;
   });
   r.fullscreen=fs;
   const fsOk=!fs.error&&(fs.native||fs.pseudo)&&fs.w>=fs.vw-1&&fs.h>=fs.vh-1&&fs.exited&&Math.abs(fs.afterAspect-16/9)<0.03;
   const ok=!r.error&&Math.abs(r.aspect-16/9)<0.03&&r.outside===0&&!r.stepVisible&&r.overlap===0&&r.innerScroll===0&&fsOk;
   console.log(scheme,p,ok?'PASS':'FAIL',JSON.stringify(r)); if(!ok)fail++;
   await page.close();
  }
  await ctx.close();
 }
 await browser.close(); process.exit(fail?1:0);
})();
