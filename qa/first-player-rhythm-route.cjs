'use strict';
// Native end-to-end correctness, not latency/hardware/learner evaluation.
// Run directly and serially in a quiet test environment.
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process');
const PT=require('node:path'),net=require('node:net'),{readSchedule,signedActions}=require('./first-player-clock-ledger.cjs');
const {performance:hostClock}=require('node:perf_hooks'),{traceAudioClock}=require('./first-player-clock-trace.cjs');
const {BUDGET_MS,TIMING_MARKER,TimingUnavailable,neutralLeadMs,waitForDispatch,observedErrorMs,timingWithinBudget}=require('./first-player-native-driver.cjs');
const root=PT.resolve(process.env.QA_APP_ROOT||PT.join(__dirname,'..')),engine=process.env.QA_BROWSER||'chromium';
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
const free=()=>new Promise((ok,no)=>{const p=net.createServer();p.once('error',no);p.listen(0,'127.0.0.1',()=>{const port=p.address().port;p.close(()=>ok(port));});});
const wireKey={KeyF:'f',KeyJ:'j',Space:'Space'};
const traceRows=[],tracePrefix='FIRST_PLAYER_CLOCK_TRACE_V1 ',traceMaxBytes=24*1024;
let actionsObserved=0,browserVersion,latestNeutral;
// The opt-in continuation can run against a frozen dist. Keep the original
// source-server route unchanged when this fixture is invoked on its own.
async function serveStatic(directory,port,origin){
 const {createServer}=require('node:http'),{readFile,realpath}=require('node:fs/promises');
 const dir=await realpath(directory);
 const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2','.json':'application/json'};
 const server=createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const path=decodeURIComponent(new URL(req.url,origin).pathname);
   const file=await realpath(PT.resolve(dir,path==='/'?'index.html':'.'+path));
   if(!file.startsWith(dir+PT.sep))return res.writeHead(404).end();
   const bytes=await readFile(file);
   res.writeHead(200,{'Content-Type':mime[PT.extname(file)]||'application/octet-stream',
    'Content-Length':bytes.length,'Cache-Control':'no-store'}).end(req.method==='HEAD'?undefined:bytes);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise((ok,no)=>server.once('error',no).listen(port,'127.0.0.1',ok));
 return ()=>new Promise((ok,no)=>server.close(err=>err?no(err):ok()));
}
function emitClockTrace(outcome){
 const data={engine,version:browserVersion??null,outcome,budgetMs:BUDGET_MS,actionsObserved,
  scope:'QA-only; observed resume promise, not application mark or physical output latency',rows:[]};
 try{
  const reading=raw=>raw===null||raw===undefined?null:{
   sampledSource:raw.source,sampledSeconds:raw.seconds,sampledStampMs:raw.stampMs,
   ...traceAudioClock({state:raw.state,currentSeconds:raw.currentSeconds,nowMs:raw.nowMs,stampMs:raw.rawStampMs,
    pair:raw.pair,resumedAtMs:raw.resumedAtMs,pairRead:raw.pairRead}),
  };
  const ordered=latestNeutral&&!traceRows.includes(latestNeutral)?[...traceRows,latestNeutral].sort((a,b)=>a.ordinal-b.ordinal):traceRows;
  data.rows=ordered.map(({page,...action})=>({
   ...action,browserReadCount:page?.driverReads??null,firstDriverRead:reading(page?.first),
   recentDriverReads:(page?.recent??[]).map(reading),keyRead:reading(page?.key),
  }));
  const byteCount=()=>Buffer.byteLength(tracePrefix+JSON.stringify(data)+'\n');
  // Keep the opening calibration, most recent neutral action and terminal action.
  while(byteCount()>traceMaxBytes){
   const i=data.rows.findIndex((row,i)=>i>0&&i<data.rows.length-1&&row.ordinal!==latestNeutral?.ordinal);
   if(i<0)break;
   data.rows.splice(i,1);
  }
  if(byteCount()>traceMaxBytes)for(const row of data.rows)row.recentDriverReads=[];
  if(byteCount()>traceMaxBytes)data.rows=data.rows.slice(-1).map(({firstDriverRead,recentDriverReads,keyRead,...action})=>action);
  if(byteCount()>traceMaxBytes)data.rows=[];
 }catch{data.rows=[];data.traceUnavailable=true;} // diagnostics must not determine the fixture verdict
 console.error(tracePrefix+JSON.stringify(data));
}
function instrument(){
 const q=window.__firstRouteProbe={starts:[],created:0,keys:[],probes:[],renders:[],endAt:null,arm:false,ctx:null};
 const resumeObserved=new WeakMap();
 let driverReads=0,first=null,recent=[],key=null;
 q.takeClockTrace=()=>{
  const row={driverReads,first,recent,key};
  driverReads=0;first=null;recent=[];key=null;
  return row;
 };
 function capture(stage,source,seconds,c,state,currentSeconds,nowMs,rawStampMs,stampMs,pair,pairRead){
  const sample={source,seconds,state:state??null,currentSeconds:currentSeconds??null,nowMs,rawStampMs,stampMs,
   pair:pair?{contextTime:pair.contextTime,performanceTime:pair.performanceTime}:null,pairRead,
   resumedAtMs:c?resumeObserved.get(c)??null:null};
  if(stage==='driver'){
   if(driverReads++===0)first=sample;
   else{if(recent.length===4)recent.shift();recent.push(sample);}
  }else key=sample;
 }
 const AC=window.AudioContext??window.webkitAudioContext;
 if(AC)window.AudioContext=class extends AC{
  constructor(...a){super(...a);q.created++;}
  resume(...a){
   const wasRunning=this.state==='running',promise=super.resume(...a);
   if(!wasRunning)void promise.then(()=>{
    if(this.state==='running')resumeObserved.set(this,performance.now());
   },()=>{});
   return promise;
  }
 };
 const u=OscillatorNode.prototype.start;
 OscillatorNode.prototype.start=function(when=0,...args){
  const r=u.call(this,when,...args);q.ctx=this.context;q.starts.push({when,hz:this.frequency.value});return r;
 };
 // Read the same clock domains; never set a timestamp or clock, never
 // synthesize a DOM event or pass a cue into the application.
 q.coordinate=(stamp=performance.now(),traceStage)=>{
  const c=q.ctx,now=performance.now(),current=c?.currentTime,state=c?.state,rawStampMs=stamp;
  if(state!=='running'||!Number.isFinite(current)){
   if(traceStage)capture(traceStage,'unavailable',null,c,state,current,now,rawStampMs,stamp);
   return null;
  }
  if(!Number.isFinite(stamp)||stamp<=0||Math.abs(stamp-now)>=1000)stamp=now;
  let pair,pairRead;try{pair=c.getOutputTimestamp?.();}catch{pairRead='threw';}
  if(pair?.contextTime>0&&pair.performanceTime>0&&Math.abs(now-pair.performanceTime)<1000&&pair.contextTime<=current+.125){
   const seconds=pair.contextTime+(stamp-pair.performanceTime)/1000;
   if(traceStage)capture(traceStage,'output',seconds,c,state,current,now,rawStampMs,stamp,pair,pairRead);
   return seconds;
  }
  const seconds=current+(stamp-now)/1000;
  if(traceStage)capture(traceStage,'fallback',seconds,c,state,current,now,rawStampMs,stamp,pair,pairRead);
  return seconds;
 };
 document.addEventListener('keydown',e=>{
  if(q.arm&&e.code==='KeyZ'&&e.isTrusted&&!e.repeat)q.probes.push(q.coordinate(e.timeStamp,'neutral-key'));
  if(q.arm&&['KeyF','KeyJ','Space'].includes(e.code)){
   q.keys.push({code:e.code,time:q.coordinate(e.timeStamp,'target-key'),trusted:e.isTrusted,repeat:e.repeat,
    owner:e.target===document.body||!!e.target?.closest?.('[data-pad]')});
  }
 },true);
 new MutationObserver(()=>{
  const result=document.getElementById('hall-feedback');if(q.arm&&q.endAt===null&&result&&!result.hidden)q.endAt=q.coordinate();
 }).observe(document,{subtree:true,attributes:true,attributeFilter:['hidden']});
}
async function run({continuation}={}){
 let browser,server,closeStatic;
 const staticDir=continuation&&process.env.QA_STATIC_DIR;
 const report=stage=>{if(continuation)console.log('FIRST_PLAYER_CONTINUOUS_CHECKPOINT_V1 '+JSON.stringify({engine,stage}));};
 try{
  const port=Number(process.env.QA_PORT||await free()),origin='http://127.0.0.1:'+port;
  A.ok(Number.isInteger(port)&&port>0&&port<=65535,'invalid local first-session port');
  if(staticDir){
   closeStatic=await serveStatic(staticDir,port,origin);
   A.ok(await fetch(origin+'/').then(r=>r.ok),'built first-session Academy not ready');
  }else{
   let banner='',serverError;
   server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','ignore']});
   server.stdout.on('data',part=>{banner=(banner+part).slice(-1024);});
   server.on('error',error=>{serverError=error;});
   for(let i=0;!banner.split('\n').includes('Overtone is ready at '+origin);i++){
    if(serverError)throw serverError;
    if(server.exitCode!==null||server.signalCode!==null||i===100)throw Error('local first-session app did not announce its own port');
    await sleep(45);
   }
   A.ok(server.exitCode===null&&server.signalCode===null&&await fetch(origin+'/').then(r=>r.ok),'local first-session app not ready');
  }
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});
  browserVersion=browser.version();
  const p=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,serviceWorkers:'block'}),network=[],errors=[],tideReferrers=[];
  p.on('pageerror',e=>errors.push(e.message));
  const originalContext=p.context(),documents=[],additionalPages=[];
  if(continuation){
   originalContext.on('page',page=>additionalPages.push(page));
   p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname);});
  }
  await p.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==origin||req.method()!=='GET'){network.push('outside-or-non-GET');return route.abort();}
   if(continuation&&req.isNavigationRequest())documents.push(url.pathname+url.search);
   if(req.isNavigationRequest()&&url.pathname==='/compound-tide.html')tideReferrers.push(req.headers()['referer']??null);
   if(url.pathname!=='/src/concert-hall-scene.js')return route.continue();
   // Same technique as existing blind-demo QA: observe actual scene render
   // arguments and call through to the exact source implementation.
   const res=await route.fetch(),raw=await res.text();
   A.equal(raw.split('export function mountConcertHall').length,2);
   const code=raw.replace('export function mountConcertHall','function original')+`
    export function mountConcertHall(c){const a=original(c);return {...a,render(s){
     const r=window.__firstRouteProbe;if(r?.arm&&r.renders.length<900)r.renders.push({at:r.coordinate(),groupA:s.groupA,groupB:s.groupB,running:s.running,viewpoint:s.viewpoint});
     return a.render(s);}};}
   `;
   return route.fulfill({contentType:'text/javascript; charset=utf-8',body:code});
  });
  await p.addInitScript(instrument);
  const hall=k=>p.locator('#hall-'+k),mode=k=>p.locator('[data-mode="'+k+'"]'),ct=k=>p.locator('#ct-'+k);
  const count=()=>p.evaluate(()=>[__firstRouteProbe.created,__firstRouteProbe.starts.length]);
  const next=hall('poly-continue'),feedback=hall('feedback'),retry=hall('poly-recovery-action'),play=hall('poly-start');
  async function fullTarget(loc,{cold=false}={}){
   const box=await loc.evaluate(k=>{
    const e=k.getBoundingClientRect(),x=e.left+e.width/2,y=e.top+e.height/2,hit=document.elementFromPoint(x,y);
    return {x,y,w:e.width,h:e.height,ok:e.left>=0&&e.right<=innerWidth&&e.top>=0&&e.bottom<=innerHeight&&k.contains(hit),
     noOverflow:document.documentElement.scrollWidth===innerWidth,scroll:scrollY};
   });
   A.ok(box.ok&&box.noOverflow&&box.w>=44&&box.h>=44&&(!cold||box.scroll===0),JSON.stringify(box));
   return box;
  }
  const settle=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  async function prepared(expectedMode){
   A.equal(await mode(expectedMode).getAttribute('aria-pressed'),'true');
   A.equal(await play.textContent(),'开始演奏');A.equal(await feedback.isHidden(),true);A.equal(await next.isHidden(),true);
   A.ok(await p.locator('[data-pad=a]').isDisabled());
   A.ok(await play.evaluate(e=>document.activeElement===e));
   await fullTarget(play);
  }
  async function enableNoAutoplay(action,expectedMode){
   const before=await count();await action();await settle();await sleep(240);await prepared(expectedMode);A.deepEqual(await count(),before,'preparation created AudioContext/voices');
  }
  async function centerTap(loc){const q=await fullTarget(loc,{cold:true});await p.touchscreen.tap(q.x,q.y);}
  await p.goto(origin+'/');
  const ticket=p.locator('#campaign-rehearsal-ticket');
  await ticket.waitFor();A.deepEqual(await count(),[0,0]);await centerTap(ticket);
  await p.waitForURL(origin+'/concert-hall.html');
  const prepare=hall('prepare-poly'),listen=hall('listen');
  await prepare.waitFor({state:'visible'});await fullTarget(prepare,{cold:true});await fullTarget(listen,{cold:true});
  A.deepEqual(await count(),[0,0]);A.equal(await next.isHidden(),true);
  await listen.press('Enter');
  await p.waitForFunction(()=>{const q=__firstRouteProbe;return q.starts.length===60&&q.coordinate()>=q.starts[0].when+.04;},null,{timeout:6500});
  const oldListen=await count();A.deepEqual(oldListen,[1,60]);
  for(const lane of ['a','b','mix']){await hall('voice-'+lane).check();A.deepEqual(await count(),oldListen);}
  await enableNoAutoplay(()=>prepare.press('Enter'),'poly-guided');
  let rounds=0;
  async function arm(kind){
   const offset=await p.evaluate(()=>{
    const r=__firstRouteProbe;r.arm=true;r.keys=[];r.probes=[];r.renders=[];r.endAt=null;r.takeClockTrace();return r.starts.length;
   });
   await play.press('Enter');
   const expected=kind==='guide'?64:44;
   await p.waitForFunction(({off,n})=>__firstRouteProbe.starts.length>=off+n,
     {off:offset,n:expected},{timeout:6500});
   const fresh=await p.evaluate(off=>__firstRouteProbe.starts.slice(off),offset);
   const round=readSchedule(fresh,kind);rounds++;
   A.equal(await next.isHidden(),true);A.equal(await feedback.isHidden(),true);
   A.equal(await p.evaluate(()=>!!document.activeElement?.closest?.('[data-pad]')),true);
   return round;
  }
  const driverEvidence=[];
  const unavailable=(message,evidence)=>{
   const error=new TimingUnavailable(message);error.evidence={engine,...evidence};return error;
  };
  function observeAction(phase,meta,targetSeconds){
   let count=0,minMs=null,lastMs=null;
   return {
    async readAudio(){
     const start=hostClock.now(),seconds=await p.evaluate(()=>__firstRouteProbe.coordinate(undefined,'driver'));
     lastMs=hostClock.now()-start;minMs=minMs===null?lastMs:Math.min(lastMs,minMs);count++;
     return seconds;
    },
    save(page,estimate,{keyRpcMs=null,nativeKey=null,errorMs=null,reason=null}={}){
     if(traceRows.length===5)traceRows.splice(1,1);
     const row={ordinal:++actionsObserved,phase,...meta,targetSeconds,errorMs,reason,nativeKey,
      host:{clockReads:count,minReadRttMs:minMs,lastReadRttMs:lastMs,estimate:estimate??null,keyRpcMs},page};
     if(phase==='neutral')latestNeutral=row;
     traceRows.push(row);
    },
   };
  }
  const captureAfterBracketFailure=()=>Promise.race([
   p.evaluate(()=>__firstRouteProbe.takeClockTrace()).catch(()=>null),sleep(250).then(()=>null),
  ]);
  async function pressWithTiming(key){
   const start=hostClock.now();
   await p.keyboard.press(key);
   return hostClock.now()-start;
  }
  async function scored(r,type,kind){
   const actions=signedActions(r,type);
   // Continuous QA opts in to a bounded cooperative final host wake. The
   // app, trusted-event witness, lead calibration and 22 ms verdict stay alike.
   const dispatchOptions=continuation?{cooperativeFinalWake:true}:undefined;
   // KeyZ has no production binding. During the intro, measure latency of
   // real trusted browser keys on the same AudioContext clock, before any
   // scored key or result is observed.
   const delay=[];
   for(let i=0;i<5;i++){
    const expect=r.origin+.46+.28*i;
    const probe={kind,type,slot:i,driverLeadMs:null,errorMs:null};
    const action=observeAction('neutral',probe,expect);
    let estimate;
    try{estimate=await waitForDispatch(action.readAudio,expect,0,dispatchOptions);}
    catch(error){
     if(!(error instanceof TimingUnavailable))throw error;
     action.save(await captureAfterBracketFailure(),null,{reason:'neutral-clock-unavailable'});
     throw unavailable(error.message,{reason:'neutral-clock-unavailable',...probe});
    }
    const keyRpcMs=await pressWithTiming('z');
    const got=await p.evaluate(i=>{
     const q=__firstRouteProbe;return {count:q.probes.length,time:q.probes[i],clock:q.takeClockTrace()};
    },i);
    const errorMs=observedErrorMs(expect,got.time),reason=got.count===i+1&&Number.isFinite(got.time)?null:'neutral-key-unavailable';
    const nativeKey=got.count===i+1&&got.clock.key?{code:'KeyZ',trusted:true,repeat:false,time:got.time}:null;
    action.save(got.clock,estimate,{keyRpcMs,errorMs,reason,nativeKey});
    if(got.count!==i+1||!Number.isFinite(got.time))throw unavailable('missing trusted neutral key probe',{reason:'neutral-key-unavailable',...probe});
    delay.push(errorMs);
   }
   const leadMs=neutralLeadMs(delay),errors=[];
   for(const [i,want] of actions.entries()){
    let estimate;
    const target={kind,type,slot:i,driverLeadMs:leadMs,errorMs:null};
    const action=observeAction('target',target,want.at);
    try{estimate=await waitForDispatch(action.readAudio,want.at,leadMs,dispatchOptions);}
    catch(error){
     if(!(error instanceof TimingUnavailable))throw error;
     action.save(await captureAfterBracketFailure(),null,{reason:'target-clock-unavailable'});
     throw unavailable(error.message,{reason:'target-clock-unavailable',...target});
    }
    const keyRpcMs=await pressWithTiming(wireKey[want.key]);
    const {key:got,count,clock}=await p.evaluate(i=>{
     const q=__firstRouteProbe;return {count:q.keys.length,key:q.keys[i],clock:q.takeClockTrace()};
    },i);
    const witness=count===i+1&&got?.trusted&&got.owner&&!got.repeat&&got.code===want.key;
    if(!witness)action.save(clock,estimate,{keyRpcMs,nativeKey:got??null,reason:'untrusted-lost-misdirected'});
    A.ok(witness,'untrusted/lost/misdirected user input');
    const errorMs=observedErrorMs(want.at,got.time),inBudget=timingWithinBudget(want.at,got.time);
    action.save(clock,estimate,{keyRpcMs,nativeKey:got,errorMs,reason:inBudget?null:'native-input-budget'});
    if(!inBudget)throw unavailable(
     'native key scheduling missed the '+BUDGET_MS+'ms audit budget: '+JSON.stringify(estimate),
     {reason:'native-input-budget',...target,errorMs});
    errors.push(Math.abs(errorMs));
   }
   driverEvidence.push({kind,type,driverLeadMs:leadMs,maxObservedErrorMs:Math.max(...errors)});
   await feedback.waitFor({state:'visible',timeout:6000});
   const result=await p.evaluate(()=>{
    const q=__firstRouteProbe;q.arm=false;return {keys:q.keys,endAt:q.endAt,renders:q.renders};
   });
   A.equal(result.keys.length,actions.length);
   A.ok(Number.isFinite(result.endAt)&&result.endAt>=r.origin+r.duration-.035,'round produced feedback before native duration');
   await hall('results-title').waitFor({state:'visible'});
   A.ok(await hall('results-title').evaluate(e=>document.activeElement===e),'owned completion must land on actual result');
   if(kind==='blind'){
    const prior=result.renders.filter(v=>Number.isFinite(v.at)&&v.at<result.keys[0].time);
    for(const tick of [1,3,4,5,7,9,10,11,12]){
     const r0=r.origin+tick*r.step;
     A.ok(prior.some(v=>v.at>=r0+.018&&v.at<=r0+r.step-.018),'blind safety trace did not actually sample slot '+tick);
    }
    A.ok(prior.every(v=>v.groupA===0&&v.groupB===0&&v.viewpoint==='audience'),'scripted voice guidance or coached viewpoint leaked into the first blind answer');
    A.ok(prior.filter(v=>v.at>=r.origin+12*r.step+.018).every(v=>v.running===false));
   }
   return result;
  }
  // Natural wrong round, no mocked score or hidden reducer/state setter.
  let r=await arm('guide');await scored(r,'late-together','guide');
  A.match(await hall('summary').textContent(),/A 命中 6\/6.*B 命中 4\/4.*合拍 0\/2/);
  A.equal(await retry.getAttribute('data-action'),'practice-joint');A.equal(await mode('poly-transfer').isDisabled(),true);A.equal(await next.isHidden(),true);
  await enableNoAutoplay(()=>retry.press('Enter'),'poly-guided');
  r=await arm('guide');await scored(r,'correct','guide');
  A.match(await hall('summary').textContent(),/A 命中 6\/6.*B 命中 4\/4.*合拍 2\/2/);
  A.equal(await retry.getAttribute('data-action'),'open-transfer');A.equal(await next.isHidden(),true);
  await enableNoAutoplay(()=>retry.press('Enter'),'poly-transfer');
  r=await arm('blind');const transfer=await scored(r,'correct','blind');
  A.match(await hall('summary').textContent(),/A 命中 6\/6.*B 命中 4\/4.*合拍 2\/2/);
  A.equal(await retry.getAttribute('data-action'),'retry-transfer');
  A.equal(await next.count(),1);A.equal(await next.getAttribute('href'),'./compound-tide.html');
  A.equal(await next.getAttribute('target'),null);
  A.ok(await hall('results-title').evaluate(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}),'natural owned result needs to be visible before focus-driven scrolling');
  const resultBox=await next.evaluate(e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,viewport:innerHeight};});
  const continuationFullyVisibleOnResult=resultBox.top>=0&&resultBox.bottom<=resultBox.viewport;
  A.ok(continuationFullyVisibleOnResult,'320px continuation must be visible before focus-driven scroll: '+JSON.stringify(resultBox));
  // The old retry remains reachable first; native Tab reveals the new anchor
  // without test-driver forced scrolling or programmatic focus.
  await p.keyboard.press('Tab');A.ok(await retry.evaluate(e=>document.activeElement===e));
  await p.keyboard.press('Tab');A.ok(await next.evaluate(e=>document.activeElement===e));
  await fullTarget(next);
  // Navigation is a new deliberate action, not auto continuation after scoring.
  const afterTransfer=await count();await settle();await sleep(240);A.deepEqual(await count(),afterTransfer);
  A.equal(new URL(p.url()).pathname,'/concert-hall.html');
  if(continuation){
   report('hall-native-transfer-validated');
   await continuation.installRhythmContinuationProbe(p,origin);
  }
  await p.keyboard.press('Enter');await p.waitForURL(origin+'/compound-tide.html');
  await ct('case').waitFor();await settle();await sleep(240);
  A.deepEqual(await count(),[0,0]);A.equal(await ct('coach').getAttribute('aria-pressed'),'true');
  A.match(await ct('case').textContent(),/引导听拍.*76/);
  for(const key of ['transfer','submit','stop'])A.equal(await ct(key).isDisabled(),true,key+' is unexpectedly enabled after Hall result');
  A.equal(await p.locator('#ct-grids [data-tick]').count(),12);
  A.equal(await p.locator('#ct-grids [aria-pressed=true]').count(),0);
  A.equal(await ct('feedback').isHidden(),true);
  A.equal(await p.evaluate(()=>localStorage.getItem('overtone-atlas-v1')),null);
  A.deepEqual(tideReferrers,[null]);
  A.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth),'Tide 320 must not scroll horizontally');
  const marksFit=await p.locator('#ct-grids [data-tick]').evaluateAll(es=>es.every(e=>{const r=e.getBoundingClientRect();return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth;}));
  A.ok(marksFit,'both six-cell rows must offer independent 44px targets without col grouping');
  const skip=p.locator('.ct-skip');
  await p.keyboard.press('Tab');A.ok(await skip.evaluate(e=>document.activeElement===e));
  await p.keyboard.press('Enter');A.ok(await ct('transport').evaluate(e=>document.activeElement===e));
  await p.keyboard.press('Tab');A.ok(await ct('phrase').evaluate(e=>document.activeElement===e));
  await p.keyboard.press('Enter');
  await p.waitForFunction(()=>{const q=__firstRouteProbe;return q.starts.length===28&&q.ctx?.state==='running'&&q.ctx.currentTime>=q.starts[0].when+.04;},null,{timeout:9000});
  A.equal(await ct('submit').isDisabled(),true);
  await p.waitForFunction(()=>document.getElementById('ct-progress')?.textContent.includes('已完整听过'),null,{timeout:7500});
  const tideStarts=await p.evaluate(()=>__firstRouteProbe.starts);
  const positive=tideStarts.filter(s=>Math.abs(s.hz-1480)<.001);
  A.equal(positive.length,12);
  const step=20/76;
  A.ok(positive.every((s,i)=>Math.abs(s.when-positive[0].when-i*step)<1e-6));
  const marks=async(ids)=>{for(const n of ids)await p.locator('#ct-grids [data-tick="'+n+'"]').press('Enter');};
  await marks([0,2,4,6,8,10]);await ct('submit').press('Enter');A.match(await ct('proof').textContent(),/2\+2\+2/);
  A.equal(await ct('transfer').isDisabled(),true);
  await ct('clear').press('Enter');await marks([0,3,6,9]);await ct('submit').press('Enter');
  A.match(await ct('result').textContent(),/两小节都找到 3\+3/);A.equal(await ct('transfer').isDisabled(),false);
  A.deepEqual(errors,[]);A.deepEqual(network,[]);
  let extension;
  if(continuation){
   report('tide-guided-correction-validated');
   const tail=await continuation.continueRhythmRooms({p,origin});
   A.deepEqual(documents,['/','/concert-hall.html','/compound-tide.html','/hemiola-bridge.html','/compound-tide.html']);
   A.deepEqual(originalContext.pages(),[p]);A.deepEqual(additionalPages,[]);
   A.deepEqual(browser.contexts(),[originalContext]);
   A.deepEqual(errors,[]);A.deepEqual(network,[]);
   extension={continuousRoute:{package:staticDir?'static':'source',samePageAndContext:true,documentRequests:documents,tail}};
  }
  emitClockTrace('passed');
  console.log(JSON.stringify({engine,version:browser.version(),initialSameMixDifferentRoutings:true,rounds,firstBlindStep:r.step,
   beatInput:'trusted real browser keys, real AudioContext only; driver derives held-out pattern from native source schedule',
   driverBudgetMs:BUDGET_MS,driverEvidence,firstBlindActionCount:transfer.keys.length,continuationFullyVisibleOnResult,resultBox,continuationExplicitNoAutoplay:true,tideStartedCold:true,tideWrongThenPassed:true,
   physicalOrHumanLearningVerified:false,...extension}));
 }catch(e){if(e instanceof TimingUnavailable&&e.evidence){
  emitClockTrace('incomplete');
  console.error(e.message);
  console.error('First-player timing evidence: '+JSON.stringify(e.evidence));
  console.error(TIMING_MARKER);process.exitCode=2;
 }
 else{emitClockTrace('failed');console.error(e);process.exitCode=1;}}
 finally{try{await browser?.close();}finally{if(closeStatic)await closeStatic();else server?.kill();}}
}
if(require.main===module)void run();
module.exports={run};
