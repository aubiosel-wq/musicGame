// Optional movement on the real loopback journey; route receipts remain untouched.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),
 {once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5924),
 origin='http://127.0.0.1:'+port,root=process.env.QA_TREE||resolve(__dirname,'..');
const key='overtone-showcase-journey-v1',fixed='3bd777a1085bb1f321aacd84';
const ids=['contour-relay','tie-engraving','arrangement-atelier'];
const q=p=>name=>p.locator('#sj-'+name);
const read=p=>p.evaluate(k=>sessionStorage.getItem(k),key);
async function page(b,{compact=false,reduce=false,deny=false,forced=false}={}){
 const p=await b.newPage({viewport:{width:compact?320:1440,height:compact?568:900},
  hasTouch:compact,reducedMotion:reduce?'reduce':'no-preference',forcedColors:forced?'active':'none'});
 p.setDefaultTimeout(8000);
 const errors=[],outside=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
 await p.addInitScript(deny=>{
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  const qa=window.__sjWalkQA={queued:0,did:0,audio:0,writes:0};
  const schedule=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=fn=>{qa.queued++;return schedule(t=>{qa.did++;fn(t);});};
  for(const fn of ['setItem','removeItem','clear']){
   const before=Storage.prototype[fn];Storage.prototype[fn]=function(...args){qa.writes++;return before.apply(this,args);};
  }
  const C=window.AudioContext||window.webkitAudioContext;
  if(C){
   class Probe extends C{constructor(...xs){super(...xs);qa.audio++;}}
   if(window.AudioContext)window.AudioContext=Probe;else window.webkitAudioContext=Probe;
  }
 },deny);
 return {p,clean:()=>{A.deepEqual(errors,[]);A.deepEqual(outside,[]);}};
}
async function seed(p,n){
 await p.goto(origin+'/showcase-journey.html');
 await p.evaluate(({key,ids,n,fixed})=>sessionStorage.setItem(key,JSON.stringify({token:fixed,done:ids.slice(0,n)})),{key,ids,n,fixed});
 await p.reload();await q(p)('progress').waitFor();
}
const snapshot=p=>p.evaluate(()=>window.__sjWalkQA);
function state(p){
 return q(p)('canvas').evaluate(n=>[n.dataset.walkState,n.dataset.walkDestination,+n.dataset.walkX,+n.dataset.walkZ]);
}
async function at(p,n){
 await p.waitForFunction(t=>document.getElementById('sj-canvas').dataset.walkState===t,n,{timeout:7500});
 return state(p);
}
const nearPoint=(a,b)=>Math.hypot(a[2]-b[2],a[3]-b[3])<1e-5;
async function normal(b){
 const {p,clean}=await page(b);
 try{
  await p.goto(origin+'/showcase-journey.html');
  const r=q(p);
  A.ok(await r('walk').isHidden()||await r('walk').isDisabled(),'no walk without a signed live route');
  await r('start').press('Enter');
  await r('enter').waitFor();A.match(await r('enter').getAttribute('href'),/contour-relay/);
  const receipt=await read(p),before=await snapshot(p),home=await state(p);
  A.equal(home[0],'idle');A.ok(Number.isFinite(home[2])&&Number.isFinite(home[3]));
  await p.locator('#sj-steps [data-stop="2"]').press('Enter');
  A.match(await r('title').textContent(),/合奏席/);A.match(await r('enter').getAttribute('href'),/contour-relay/);
  await r('walk').press('Enter');await at(p,'moving');
  await p.waitForFunction(([x,z])=>{
   const d=document.getElementById('sj-canvas').dataset;
   return d.walkState==='moving'&&Math.hypot(+d.walkX-x,+d.walkZ-z)>.12;
  },home.slice(2),{timeout:2500});
  await r('walk-stop').press('Enter');const paused=await at(p,'stopped');
  A.ok(!nearPoint(paused,home),'stopping freezes updated world position, not an idle flag');
  const pauseFrames=(await snapshot(p)).did;
  await p.waitForTimeout(175);
  A.ok(nearPoint(await state(p),paused));A.equal((await snapshot(p)).did,pauseFrames);
  await r('walk').press('Enter');await at(p,'moving');
  await p.locator('#sj-steps [data-stop="1"]').press('Enter');
  const arrived=await at(p,'arrived');
  A.ok(!nearPoint(arrived,home)&&!nearPoint(arrived,paused));
  A.deepEqual(arrived[1],paused[1]);A.equal(arrived[1],ids[0]);
  A.ok(Math.abs(arrived[2]+3.2)<.08,'the arrived position is at the left listening-seat door');
  A.match(await r('enter').getAttribute('href'),/contour-relay/);
  A.equal(await p.evaluate(()=>document.activeElement.dataset.stop),'1','arrival must preserve a subsequent preview focus');
  A.equal(new URL(p.url()).pathname,'/showcase-journey.html','arrival cannot auto-enter');
  A.equal(await read(p),receipt);
  const end=await snapshot(p);
  A.ok(end.did>before.did);A.equal(end.audio,0);A.equal(end.writes,before.writes);
  await p.waitForTimeout(175);A.equal((await snapshot(p)).did,end.did);
  await r('enter').press('Enter');await p.waitForURL('**/contour-relay.html?showcase=*');
  A.equal(await read(p),receipt);
  clean();return {movedThroughWorld:true,previewDidNotSteer:true,stopFreezesAndStopsFrames:true,arrivalExplicitEntry:true,noAudioOrStorage:true};
 }finally{await p.close();}
}
async function alternate(b,options,n){
 const {p,clean}=await page(b,{compact:true,...options});
 try{
  await seed(p,n);
  const r=q(p),receipt=await read(p),before=await snapshot(p);
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  A.match(await r('enter').getAttribute('href'),new RegExp(ids[n]));
  if(options.deny||options.forced){
   A.ok(await r('fallback').isVisible());
   if(await r('walk').isVisible()&&!await r('walk').isDisabled()){
    await r('walk').press('Enter');
    const x=await at(p,'arrived');A.ok(x.every((e,i)=>i<2||Number.isFinite(e)));
   }
  }else{
   await r('walk').press('Enter');const x=await at(p,'arrived');
   A.equal(x[1],ids[n]);A.ok(Math.abs(x[2])<.08&&Number.isFinite(x[3]));
   A.equal(await p.evaluate(()=>document.activeElement.id),'sj-enter');
  }
  await p.waitForTimeout(125);const end=await snapshot(p);
  A.equal(end.did,before.did,'reduced/native navigation must not start an animation loop');
  A.equal(end.audio,0);A.equal(end.writes,before.writes);A.equal(await read(p),receipt);
  await r('enter').press('Enter');await p.waitForURL(new RegExp('/'+ids[n]+'\\.html'));
  clean();return {nativeDirectEntry:true,noMotionFrames:true,n,...options};
 }finally{await p.close();}
}
async function compactMotion(b){
 const {p,clean}=await page(b,{compact:true});
 try{
  await seed(p,2);const r=q(p),receipt=await read(p);
  await p.evaluate(()=>{
   window.__walkTouches=[];
   document.addEventListener('pointerup',e=>{
    if(e.isTrusted&&e.pointerType==='touch')window.__walkTouches.push(e.target.closest('button')?.id);
   },true);
  });
  await r('walk').tap();await at(p,'moving');
  const proof=await p.evaluate(()=>{
   const canvas=document.getElementById('sj-canvas').getBoundingClientRect(),stop=document.getElementById('sj-walk-stop'),
    bounds=stop.getBoundingClientRect(),x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2;
   return {worldVisible:Math.min(innerHeight,canvas.bottom)-Math.max(0,canvas.top),
    x,y,w:bounds.width,h:bounds.height,reachable:document.elementFromPoint(x,y)?.closest('button')===stop};
  });
  A.ok(proof.worldVisible>130&&proof.w>=44&&proof.h>=44&&proof.reachable,JSON.stringify(proof));
  await p.touchscreen.tap(proof.x,proof.y);await at(p,'stopped');
  A.deepEqual(await p.evaluate(()=>window.__walkTouches),['sj-walk','sj-walk-stop']);
  A.equal(await read(p),receipt);A.equal((await snapshot(p)).audio,0);
  clean();return {trustedCompactWalkStop:true,mapVisibleWhileWalking:true};
 }finally{await p.close();}
}
async function changedRoute(b){
 const {p,clean}=await page(b);
 try{
  await seed(p,0);const r=q(p);await r('walk').press('Enter');await at(p,'moving');
  await p.evaluate(({key,ids,fixed})=>{
   sessionStorage.setItem(key,JSON.stringify({token:fixed,done:[ids[0]]}));
   window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
  },{key,ids,fixed});
  A.match(await r('enter').getAttribute('href'),/tie-engraving/);
  const ended=await state(p);A.notEqual(ended[0],'moving');A.notEqual(ended[0],'arrived');
  const before=await snapshot(p);await p.waitForTimeout(160);A.equal((await snapshot(p)).did,before.did);
  A.deepEqual(JSON.parse(await read(p)).done,[ids[0]]);
  await p.evaluate(({key,ids,fixed})=>sessionStorage.setItem(key,JSON.stringify({token:fixed,done:ids.slice(0,2)})),{key,ids,fixed});
  await r('enter').press('Enter');
  A.equal(new URL(p.url()).pathname,'/showcase-journey.html','stale idle entry is caught before navigation');
  A.match(await r('enter').getAttribute('href'),/arrangement-atelier/);
  await r('enter').press('Enter');await p.waitForURL('**/arrangement-atelier.html?showcase=*');
  clean();return {changedRouteStopsOldWalk:true,absoluteLinkMatchesNewStop:true,staleIdleEntryRequiresNewActivation:true};
 }finally{await p.close();}
}
(async()=>{
 const s=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','inherit']});let b;
 try{
  await Promise.race([once(s.stdout,'data'),once(s,'exit').then(()=>{throw Error('Local QA server exited');})]);
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  const results=[await normal(b),await alternate(b,{reduce:true},1),await alternate(b,{deny:true},2),await compactMotion(b),await changedRoute(b)];
  if(engine==='chromium')results.push(await alternate(b,{forced:true},2));
  console.log(JSON.stringify({engine,version:b.version(),results}));
 }finally{await b?.close();s.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
