// Rendered mobile readability audit (390x844, light+dark): contrast,
// invisible/tiny/clipped/offscreen text, fixed overlap. Usage:
// BASE=http://127.0.0.1:8899 node scripts/check_mobile_readability.mjs [pages]
// Exit 1 if any issue. Requires playwright-core + local chromium.
const {chromium}=require('/home/hatch/workspace/node_modules/playwright-core');
const PAGES=process.argv[2]?process.argv[2].split(','):['/','/free-lessons','/courses','/chapters/ch1-what-is-a-payment','/dashboard','/support'];
const BASE=process.env.BASE||'https://www.paymentstraininghub.com';
const AUDIT=`() => {
 const issues=[]; const seen=new Set();
 const parse=c=>{const m=c&&c.match(/rgba?\\(([^)]+)\\)/);if(!m)return null;const p=m[1].split(',').map(Number);return{r:p[0],g:p[1],b:p[2],a:p.length>3?p[3]:1}};
 const lum=({r,g,b})=>{const f=v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)};return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b)};
 const blend=(fg,bg)=>({r:fg.r*fg.a+bg.r*(1-fg.a),g:fg.g*fg.a+bg.g*(1-fg.a),b:fg.b*fg.a+bg.b*(1-fg.a),a:1});
 function effBgs(el){let layers=[];for(let e=el;e;e=e.parentElement){const cs=getComputedStyle(e);const c=parse(cs.backgroundColor);
   const grad=cs.backgroundImage&&cs.backgroundImage.includes('gradient')?[...cs.backgroundImage.matchAll(/rgba?\(([^)]+)\)/g)].map(m=>{const p=m[1].split(',').map(Number);return{r:p[0],g:p[1],b:p[2],a:p.length>3?p[3]:1}}):[];
   if(grad.length){let base={r:245,g:247,b:250,a:1};for(let x=e.parentElement;x;x=x.parentElement){const cc=parse(getComputedStyle(x).backgroundColor);if(cc&&cc.a>=0.99){base=cc;break}}return grad.map(g=>blend(g,base))}
   if(c&&c.a>0){layers.push(c);if(c.a>=0.99)break}}
   let bg={r:255,g:255,b:255,a:1};for(let i=layers.length-1;i>=0;i--)bg=blend(layers[i],bg);return [bg]}
 const de=document.documentElement;
 if(de.scrollWidth>innerWidth+1)issues.push({t:'h-overflow',d:'doc '+de.scrollWidth+'>'+innerWidth});
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
 let node; const checked=new Set();
 while(node=walker.nextNode()){
  const txt=node.textContent.trim(); if(txt.length<2)continue;
  const el=node.parentElement; if(!el||checked.has(el))continue; checked.add(el);
  const cs=getComputedStyle(el); const r=el.getBoundingClientRect();
  if(cs.display==='none'||cs.visibility==='hidden'||+cs.opacity===0||r.width===0||r.height===0)continue;
  if(r.bottom<0)continue;
  const fs=parseFloat(cs.fontSize);
  const key=el.tagName+'.'+(el.className&&el.className.baseVal!==undefined?'':String(el.className).split(' ')[0]);
  const add=(t,d)=>{const k=t+key+d;if(!seen.has(k)){seen.add(k);issues.push({t,el:key,d,txt:txt.slice(0,60)})}};
  if(fs<11)add('tiny',fs+'px');
  const fg0=parse(el.namespaceURI&&el.namespaceURI.includes('svg')?cs.fill:cs.color);
  if(fg0){let ratio=99,bg=effBgs(el)[0];for(const b of effBgs(el)){const fg=blend(fg0,b);const L1=lum(fg),L2=lum(b);const rr=(Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05);if(rr<ratio){ratio=rr;bg=b}}
    const large=fs>=24||(fs>=18.66&&+cs.fontWeight>=700);
    if(ratio<(large?3:4.5))add('contrast',ratio.toFixed(2)+' fg='+cs.color+' bg=rgb('+Math.round(bg.r)+','+Math.round(bg.g)+','+Math.round(bg.b)+') fs='+fs)}
  let clipped=false;for(let e=el.parentElement;e;e=e.parentElement){const o=getComputedStyle(e).overflowX;if(['hidden','auto','scroll','clip'].includes(o)){clipped=true;break}} if(r.right>innerWidth+2&&cs.position!=='fixed'&&!clipped)add('offscreen-right','right='+Math.round(r.right));
  if(el.scrollWidth>el.clientWidth+2&&['hidden','clip'].includes(cs.overflowX)&&cs.textOverflow!=='ellipsis')add('clipped-x',el.scrollWidth+'>'+el.clientWidth);
 }
 // fixed elements overlapping each other
 const fixed=[...document.querySelectorAll('body *')].filter(e=>{const cs=getComputedStyle(e);const r=e.getBoundingClientRect();return cs.position==='fixed'&&e.getAttribute('role')!=='dialog'&&r.width>30&&r.height>20&&cs.visibility!=='hidden'&&+cs.opacity>0&&r.bottom>0&&r.top<innerHeight});
 for(let i=0;i<fixed.length;i++)for(let j=i+1;j<fixed.length;j++){const a=fixed[i].getBoundingClientRect(),b=fixed[j].getBoundingClientRect();
   const ox=Math.min(a.right,b.right)-Math.max(a.left,b.left),oy=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
   if(ox>20&&oy>20&&!fixed[i].contains(fixed[j])&&!fixed[j].contains(fixed[i]))
     issues.push({t:'fixed-overlap',el:fixed[i].id||fixed[i].className,d:'vs '+(fixed[j].id||fixed[j].className)+' '+Math.round(ox)+'x'+Math.round(oy)})}
 return {issues:issues.slice(0,120),total:issues.length,scrollH:de.scrollHeight};
}`;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.HOME+'/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',args:['--no-sandbox']});
 for(const scheme of ['light','dark']){
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,colorScheme:scheme,deviceScaleFactor:2});
  for(const p of PAGES){
   const page=await ctx.newPage();
   try{
     await page.goto(BASE+p,{waitUntil:'domcontentloaded',timeout:45000});
     await page.waitForTimeout(1200);
     if(scheme==='dark')await page.evaluate(()=>{document.documentElement.classList.add('pf-dark');try{localStorage.setItem('pf-theme','dark')}catch(e){}});
     await page.waitForTimeout(600);
     // scroll through to trigger lazy/reveal, then top
     await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));await page.waitForTimeout(400);await page.evaluate(()=>scrollTo(0,0));
     await page.waitForTimeout(800);
     const res=await page.evaluate('('+AUDIT+')()');
     console.log('=== '+scheme+' '+p+' total='+res.total+' scrollH='+res.scrollH);
     for(const i of res.issues)console.log(' ',i.t,i.el||'',i.d,'|',i.txt||'');if(res.total)process.exitCode=1;
   }catch(e){console.log('=== '+scheme+' '+p+' ERROR '+e.message.slice(0,120))}
   await page.close();
  }
  await ctx.close();
 }
 await browser.close();
})();
