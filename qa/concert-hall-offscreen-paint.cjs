'use strict';
// Exact visible and offscreen paint work. This is not FPS, real display timing,
// nor speaker/learner evidence. The game clock and native input are unmodified.
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const root=resolve(process.env.QA_APP_ROOT||resolve(__dirname,'..')),engine=process.env.QA_BROWSER||'chromium';
const port=Number(process.env.QA_PORT||44936),origin='http://127.0.0.1:'+port,old=process.env.QA_EXPECT_UNGATED==='1';
class Inconclusive extends Error{}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});let browser;
 try{
  for(let i=0;;i++){if((await fetch(origin).catch(()=>null))?.ok)break;if(i>=100)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'no-preference',serviceWorkers:'block'});
  const errors=[],external=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',async route=>{
   const q=route.request(),u=new URL(q.url());
   if(u.origin!==origin||q.method()!=='GET'){external.push(u.href);return route.abort();}
   if(u.pathname!=='/src/concert-hall-scene.js')return route.continue();
   const res=await route.fetch(),file=await res.text(),seam='export function mountConcertHall';
   A.equal(file.split(seam).length,2);
   return route.fulfill({contentType:'text/javascript',body:file.replace(seam,'function mountExact')+
    '\nexport function mountConcertHall(c){const s=mountExact(c);return {...s,render(v){const q=window.viewportProbe;q.states++;q.latest=v;return s.render(v);}}}'});
  });
  await p.addInitScript(()=>{
   const q=window.viewportProbe={states:0,draws:0,native:[],trusted:[],latest:null,observed:null,heartbeat:0,timers:0};
   const copy=CanvasRenderingContext2D.prototype.drawImage;
   CanvasRenderingContext2D.prototype.drawImage=function(...a){const r=copy.apply(this,a);if(this.canvas.classList.contains('hall-canvas'))q.draws++;return r;};
   const heartbeat=()=>{q.heartbeat++;requestAnimationFrame(heartbeat);};requestAnimationFrame(heartbeat);
   const o=OscillatorNode.prototype.start;
   OscillatorNode.prototype.start=function(t,...a){const r=o.call(this,t,...a);q.owner??=this.context;q.context=this.context;q.contextChanged ||= q.owner!==this.context;q.native.push({at:t,hz:this.frequency.value});return r;};
   q.clock=(stamp=performance.now())=>{
    const ctx=q.context,n=performance.now();
    if(ctx?.state!=='running')return null;
    let stampOut;try{stampOut=ctx.getOutputTimestamp?.();}catch{/* software fallback */}
    if(stampOut?.contextTime>0&&stampOut.performanceTime>0&&Math.abs(n-stampOut.performanceTime)<1000&&stampOut.contextTime<=ctx.currentTime+.125)
     return stampOut.contextTime+(stamp-stampOut.performanceTime)/1000;
    return ctx.currentTime+(stamp-n)/1000;
   };
   document.addEventListener('keydown',e=>{
    if(e.isTrusted&&!e.repeat&&['KeyZ','Space'].includes(e.code)&&e.target.closest('[data-pad]')){
     const r=document.querySelector('.hall-canvas').getBoundingClientRect();
     q.trusted.push([e.code,q.clock(e.timeStamp),q.observed?.inView===false&&r.bottom<q.observed.r.top,q.owner===q.context&&!q.contextChanged]);
    }
   },true);
  });
  await p.goto(origin+'/concert-hall.html');
  const hall=x=>p.locator('#hall-'+x),canvas=p.locator('.hall-canvas');
  await canvas.waitFor();await p.evaluate(()=>{
   const c=document.querySelector('.hall-canvas');
   const io=new IntersectionObserver(entries=>{
    const e=entries.at(-1),b=e.boundingClientRect,r=e.rootBounds;
    window.viewportProbe.observed={b:b.toJSON(),r:r?.toJSON()??null,t:performance.now(),inView:e.isIntersecting};
   },{rootMargin:'24px'});
   io.observe(c);window.viewportProbe.checker=io;
  });
  await hall('prepare-poly').press('Enter');await hall('poly-start').press('Enter');
  await p.waitForFunction(()=>viewportProbe.native.length===64&&viewportProbe.clock()!==null,null,{timeout:8000});
  const originTime=await p.evaluate(()=>viewportProbe.native[0].at);
  await p.evaluate(()=>{
   const c=document.querySelector('.hall-canvas'),r=c.getBoundingClientRect();
   window.scrollTo({top:scrollY+r.bottom+72,behavior:'instant'});
  });
  const pOutside=await p.waitForFunction(()=>{const x=viewportProbe.observed;return x?.r&&x.inView===false&&x.b.bottom<x.r.top?x:false;},null,{timeout:6000});
  const outside=await pOutside.jsonValue();
  A.ok(outside.b.bottom<outside.r.top);
  const counter=()=>p.evaluate(()=>[viewportProbe.states,viewportProbe.draws,viewportProbe.native.length]);
  // Use a positive measured interval before issuing the neutral timing inputs.
  // In the old probe, the driver could arrive after its own absolute end time.
  const snap=()=>p.evaluate(()=>{
   const q=viewportProbe,c=document.querySelector('.hall-canvas'),r=c.getBoundingClientRect();
   return {wall:performance.now(),native:q.context.currentTime,clock:q.clock(),states:q.states,draws:q.draws,
    heartbeat:q.heartbeat,timers:q.timers,count:q.native.length,sameContext:q.owner===q.context&&!q.contextChanged,
    visibility:document.visibilityState,outside:q.observed?.inView===false&&r.bottom<q.observed.r.top,active:q.latest?.running};
  });
  await p.evaluate(()=>{const q=viewportProbe;q.timerId=setInterval(()=>q.timers++,40);});
  const a=await snap();
  await p.waitForFunction(v=>performance.now()>=v.wall+600&&viewportProbe.context.currentTime>=v.native+.60,a,{polling:12,timeout:4200});
  const b=await snap(),stateDelta=b.states-a.states,copyDelta=b.draws-a.draws,heartDelta=b.heartbeat-a.heartbeat;
  await p.evaluate(()=>clearInterval(viewportProbe.timerId));
  A.ok(a.outside&&b.outside&&a.sameContext&&b.sameContext&&a.visibility==='visible'&&b.visibility==='visible',JSON.stringify({a,b}));
  A.equal(a.count,64);A.equal(b.count,64);
  A.ok(b.native-a.native>=.60&&(b.wall-a.wall)>=600,JSON.stringify({a,b}));
  const enoughFrames=heartDelta>=6&&stateDelta>=6;
  console.log(JSON.stringify({probe:'offscreenWindow',engine,old,a,b,stateDelta,copyDelta,heartDelta,enoughFrames}));
  if(heartDelta>=6&&b.active)A.ok(stateDelta>=6,'browser heartbeat continued but the active controller did not submit');
  if(!old)A.equal(copyDelta,0,'confirmed fully outside must not copy dynamic canvas');
  else if(enoughFrames)A.ok(copyDelta>=6,'ungated baseline did not make real offscreen copies');
  // Neutral, unbound native keys measure the driver, not player accuracy.
  const delays=[];
  for(let i=0;i<3;i++){
   const t=b.clock+.12+.18*i;
   if(!Number.isFinite(t)||t>originTime+3.22)throw new Inconclusive('No remaining signed neutral input window');
   const prior=await p.evaluate(()=>viewportProbe.trusted.length);
   await p.waitForFunction(at=>viewportProbe.clock()>=at,t,{polling:4,timeout:3900});
   await p.keyboard.press('z');
   const fresh=await p.evaluate(()=>[viewportProbe.trusted.length,viewportProbe.trusted.at(-1)]);
   if(fresh[0]!==prior+1||fresh[1]?.[0]!=='KeyZ'||!Number.isFinite(fresh[1][1]))throw new Inconclusive('No fresh signed neutral input');
   const delay=fresh[1][1]-t;if(delay<-.004||delay>.085)throw new Inconclusive('Neutral native input latency outside signature');
   delays.push(delay);
  }
  const lead=Math.max(0,Math.min(.05,delays.toSorted((a,b)=>a-b)[1]));
  const hit=originTime+3.72;
  await p.waitForFunction(at=>viewportProbe.clock()>=at,hit-lead,{polling:4,timeout:3900});
  await p.keyboard.press('Space');
  const signed=await p.evaluate(()=>viewportProbe.trusted.at(-1));
  if(signed?.[0]!=='Space'||!Number.isFinite(signed[1])||Math.abs(signed[1]-hit)>.025)throw new Inconclusive('Native offscreen pad driver missed signed first beat');
  A.ok(signed[2]&&signed[3],'real key must remain fully outside in the original context');
  A.equal((await counter())[2],68,'one trusted paired hit adds only four response oscillators, not a restarted score');
  const before=await counter();
  await canvas.evaluate(x=>x.scrollIntoView({block:'center',behavior:'instant'}));
  await p.waitForFunction(v=>{const q=viewportProbe;return q.observed?.inView&&q.draws>v&&q.latest?.running;},before[1],{timeout:4200});
  const revealed=await counter();A.ok(revealed[1]>before[1]);A.equal(revealed[2],68);
  await hall('feedback').waitFor({state:'visible',timeout:8000});
  A.match(await hall('summary').textContent(),/A 命中 1\/6.*B 命中 1\/4.*合拍 1\/2/);
  A.deepEqual(errors,[]);A.deepEqual(external,[]);
  if(!enoughFrames)throw new Inconclusive('Gameplay and reveal passed, but insufficient offscreen software cadence');
  console.log(JSON.stringify({engine,version:browser.version(),baselineUngated:old,offscreenRenderAttempts:stateDelta,offscreenNativeCopies:copyDelta,
   rootMarginClearance:outside.r.top-outside.b.bottom,revealedActive:true,realScheduledVoices:64,oneHitResponseVoices:4,offscreenTrustedSamePadScore:true,physicalFPS:false}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e.message);process.exitCode=e instanceof Inconclusive?2:1;});
