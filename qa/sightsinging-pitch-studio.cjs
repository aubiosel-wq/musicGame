// A synthetic native MediaStream only. These tests never request a device microphone.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),
 {once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5996),
 origin='http://127.0.0.1:'+port,root=process.env.QA_TREE||resolve(__dirname,'..');
const q=p=>k=>p.locator('#sps-'+k);
const homePath=u=>u.pathname==='/'||u.pathname==='/index.html';
async function boot(b,{compact=false,denyCanvas=false,forced=false}={}){
 const viewport=compact?{width:320,height:568}:{width:1440,height:900};
 const p=await b.newPage({viewport,reducedMotion:'reduce',forcedColors:forced?'active':'none',hasTouch:compact});
 p.setDefaultTimeout(9000);
 const errors=[],outside=[];p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
  await p.addInitScript(({denyCanvas})=>{
   if(denyCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
   const F=window.__spsFixture={mode:'sine',midi:60,requests:[],tracks:[],stops:0,pending:null,inputErrors:[],monitor:[],analyserOutput:[],record:0,touch:0,refStarts:0,refCuts:0,writes:[]};
   document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='sps-canvas')F.touch++;},true);
   for(const m of ['setItem','removeItem','clear']){
    const before=Storage.prototype[m];
    Storage.prototype[m]=function(...a){F.writes.push([m,String(a[0]??'')]);return before.apply(this,a);};
   }
   if(typeof MediaRecorder==='function')window.MediaRecorder=class{constructor(){F.record++;throw Error('Recording is not allowed in this fixture');}};
   const C=window.AudioContext||window.webkitAudioContext;
   if(!navigator.mediaDevices||!C)throw Error('Fixture unavailable, no real microphone allowed');
   const trackOwners=new Map(),nativeStop=MediaStreamTrack.prototype.stop;
   async function synth(mode,midi){
    const context=new C();context.__qaSyntheticInput=true;
    const destination=context.createMediaStreamDestination();
    const partials=mode==='rich'?[[1,.07],[2,.23],[3,.16],[4,.10]]:[[1,mode==='silent'?0:.18]];
    for(const [ratio,amount] of partials){
     const tone=context.createOscillator(),v=context.createGain();
     tone.frequency.value=ratio*440*2**((midi-69)/12);v.gain.value=amount;
     tone.connect(v).connect(destination);tone.start();
    }
    const tracks=destination.stream.getAudioTracks();if(tracks.length!==1)throw Error('Expected one synthetic track');
    for(const track of tracks){F.tracks.push(track);trackOwners.set(track,context);}
    await context.resume();return destination.stream;
   }
   function mediaFixture(constraints){
    F.requests.push({audio:!!constraints?.audio,video:!!constraints?.video});
    if(F.mode==='denied')return Promise.reject(new DOMException('synthetic fixture permission denied','NotAllowedError'));
    const task=synth(F.mode==='pending'?'sine':F.mode,F.midi).catch(e=>{
     F.inputErrors.push({name:e?.name,message:e?.message});throw e;
    });
    if(F.mode==='pending')return new Promise((ok,error)=>{F.pending=()=>task.then(ok,error);});
    return task;
   }
   F.mediaFixture=mediaFixture;
   Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:Object.freeze({getUserMedia:mediaFixture})});
   MediaStreamTrack.prototype.stop=function(...a){
    if(trackOwners.has(this)&&this.readyState!=='ended'){
     F.stops++;const c=trackOwners.get(this);trackOwners.delete(this);void c.close().catch(()=>{});
     // Test-only counter is separate from all production persistence.
     sessionStorage.setItem('qa-sps-fixture-stops',String(1+Number(sessionStorage.getItem('qa-sps-fixture-stops')||0)));
    }
    return nativeStop.apply(this,a);
   };
   const proto=C.prototype,source=proto.createMediaStreamSource,anal=proto.createAnalyser,osc=proto.createOscillator;
   proto.createOscillator=function(...a){
    const n=osc.apply(this,a);
    if(!this.__qaSyntheticInput){
     const start=n.start.bind(n),stop=n.stop.bind(n);
     n.start=(...v)=>{F.refStarts++;return start(...v);};
     n.stop=(...v)=>{if(!v.length)F.refCuts++;return stop(...v);};
    }
    return n;
   };
   proto.createAnalyser=function(...a){
    const n=anal.apply(this,a),connect=n.connect.bind(n);
    n.connect=(dest,...args)=>{if(n.__qaMicCapture)F.analyserOutput.push(dest?.constructor?.name);return connect(dest,...args);};
    return n;
   };
   proto.createMediaStreamSource=function(stream){
    const n=source.call(this,stream),connect=n.connect.bind(n);
    n.connect=(dest,...args)=>{F.monitor.push({direct:dest===this.destination,kind:dest?.constructor?.name});
     if(dest?.constructor?.name==='AnalyserNode')dest.__qaMicCapture=true;
     return connect(dest,...args);
    };
    return n;
   };
  },{denyCanvas});
  await p.goto(origin+'/sightsinging-pitch-studio.html',{waitUntil:'domcontentloaded',timeout:16000});
  A.equal(await p.evaluate(()=>navigator.mediaDevices?.getUserMedia===window.__spsFixture?.mediaFixture),true,'native-device API fully replaced before any capture');
  await q(p)('note').locator('option').nth(2).waitFor({state:'attached'});
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),viewport.width);
  return {p,clean:()=>{A.deepEqual(errors,[]);A.deepEqual(outside,[]);}};
 }catch(e){await p.close();throw e;}
}
const status=(p)=>q(p)('input-status').getAttribute('data-input-state');
const terminal=async p=>{
 await p.waitForFunction(()=>!['requesting','capturing','idle'].includes(document.getElementById('sps-input-status').dataset.inputState),
  null,{timeout:8500});
 return status(p);
};
const setMode=(p,mode,midi=60)=>p.evaluate(({mode,midi})=>Object.assign(window.__spsFixture,{mode,midi}),{mode,midi});
async function micPress(p){
 A.equal(await p.evaluate(()=>{
  const f=window.__spsFixture?.mediaFixture;
  if(typeof f!=='function')return false;
  Object.defineProperty(window.navigator,'mediaDevices',{configurable:true,value:Object.freeze({getUserMedia:f})});
  return window.navigator.mediaDevices.getUserMedia===f;
 }),true,'never activate capture without the synthetic replacement');
 await q(p)('capture').press('Enter');
}
const snap=p=>p.evaluate(()=>{const f=window.__spsFixture;return {
 requests:f.requests.slice(),inputErrors:f.inputErrors.slice(),stops:f.stops,ended:f.tracks.map(t=>t.readyState),monitor:f.monitor.slice(),analyserOutput:f.analyserOutput.slice(),record:f.record,refStarts:f.refStarts,refCuts:f.refCuts,
 writes:f.writes.filter(a=>a[1]!=='qa-sps-fixture-stops')};});
async function capture(p,n,midi,mode='sine'){
 const r=q(p);await r('note').selectOption(String(n));await setMode(p,mode,midi);
 await micPress(p);const state=await terminal(p);
 const row=r('results').locator('[data-note="'+n+'"]');
 return {state,source:await row.getAttribute('data-source'),passed:await row.getAttribute('data-pass')};
}
async function local(b){
 const {p,clean}=await boot(b);
 try{
  const r=q(p);
  A.equal((await snap(p)).requests.length,0);
  await r('reference-note').press('Enter');A.equal((await snap(p)).requests.length,0);
  await r('mic-mode').press('Enter');A.equal((await snap(p)).requests.length,0,'mode choice is not consent to request');
  for(const [i,midi] of [60,62,64].entries()){
   const done=await capture(p,i,midi);
   A.equal(done.state,'complete',JSON.stringify({i,done,witness:await snap(p)}));
   A.match(done.source??'',/mic/i);A.equal(done.passed,'true');
  }
  await r('check').press('Enter');A.equal(await r('result').getAttribute('data-pass'),'true');
  const wrong=await capture(p,2,76,'rich');
  A.equal(wrong.state,'complete');A.notEqual(wrong.passed,'true','wrong octave cannot inherit correct measurement');
  await r('check').press('Enter');A.notEqual(await r('result').getAttribute('data-pass'),'true');
  await setMode(p,'silent',64);
  const referenceBefore=await snap(p);await r('reference-note').press('Enter');
  await p.waitForFunction(n=>window.__spsFixture.refStarts>n,referenceBefore.refStarts);
  await micPress(p);A.equal(await terminal(p),'complete');
  A.ok((await snap(p)).refCuts>referenceBefore.refCuts,'starting the microphone check must cut the still-active guide');
  A.notEqual(await r('results').locator('[data-note="2"]').getAttribute('data-pass'),'true');
  await r('check').press('Enter');A.notEqual(await r('result').getAttribute('data-pass'),'true');
  await r('transfer').press('Enter');
  A.equal((await snap(p)).requests.length,5,'switching scores cannot request a microphone');
  for(const [i,midi] of [55,63,58].entries()){
   const done=await capture(p,i,midi);
   A.equal(done.state,'complete',JSON.stringify({i,done,witness:await snap(p)}));
   A.match(done.source??'',/mic/i);A.equal(done.passed,'true');
  }
  await r('check').press('Enter');A.equal(await r('result').getAttribute('data-pass'),'true');
  const witness=await snap(p);
  A.deepEqual(witness.requests,Array(8).fill({audio:true,video:false}));
  A.equal(witness.stops,8);A.ok(witness.ended.every(x=>x==='ended'));A.equal(witness.record,0);A.deepEqual(witness.writes,[]);
  A.ok(witness.monitor.length>0&&witness.monitor.every(t=>!t.direct&&t.kind==='AnalyserNode'),JSON.stringify(witness.monitor));
  A.deepEqual(witness.analyserOutput,[],'mic analyser must not connect to output graph');
  const stops=await p.evaluate(()=>Number(sessionStorage.getItem('qa-sps-fixture-stops')||0));
  await setMode(p,'sine',60);await micPress(p);
  await p.waitForFunction(()=>document.getElementById('sps-input-status').dataset.inputState==='capturing');
  const home=p.locator('header a[href="./index.html"],header a[href="/"]').first();
  const requested=(await snap(p)).requests.length;
  await Promise.all([p.waitForURL(homePath),home.press('Enter')]);
  A.ok(await p.evaluate(n=>Number(sessionStorage.getItem('qa-sps-fixture-stops')||0)>n,stops));
  await p.goBack();await r('capture').waitFor({state:'attached'});
  const returned=(await snap(p)).requests.length;
  A.ok(returned===0||returned===requested,'Back must not re-request permission; BFCache may keep prior counters');
  A.ok(!['requesting','capturing'].includes(await status(p)));
  clean();return {nativeSyntheticStream:true,allThreeCorrect:true,heldoutSyntheticCapture:true,wrongOctaveAndSilenceNotCredited:true,referenceOnlyNeverCredited:true,noMonitoringNoPersistence:true,homeStopsAndBackQuiet:true};
 }finally{await p.close();}
}
async function deniedAndPending(b,opt={}){
 const {p,clean}=await boot(b,opt);
 try{
  const r=q(p);A.ok(await r('canvas').isHidden()===!!(opt.denyCanvas||opt.forced));
  await r('demo-mode').press('Enter');
  const dp=r('demo-pitch');
  if(await dp.isVisible()){
   await dp.selectOption('60');await r('demo-submit').press('Enter');
   A.equal(await r('demo-result').getAttribute('data-source'),'demo');
   A.notEqual(await r('result').getAttribute('data-pass'),'true');
  }
  A.equal((await snap(p)).requests.length,0);
  await r('mic-mode').press('Enter');await setMode(p,'denied');await micPress(p);
  A.equal(await terminal(p),'denied');A.equal((await snap(p)).requests.length,1);
  await r('check').press('Enter');A.notEqual(await r('result').getAttribute('data-pass'),'true');
  await r('mic-mode').press('Enter');await setMode(p,'pending');await micPress(p);
  await p.waitForFunction(()=>typeof window.__spsFixture.pending==='function');
  await r('stop').press('Enter');await p.evaluate(()=>{void window.__spsFixture.pending();});
  await p.waitForFunction(()=>window.__spsFixture.stops===1);
  A.notEqual(await status(p),'capturing');A.notEqual(await r('result').getAttribute('data-pass'),'true');
  const w=await snap(p);
  A.equal(w.requests.length,2);A.deepEqual(w.ended,['ended']);A.equal(w.record,0);
  A.deepEqual(w.monitor,[]);A.deepEqual(w.writes,[]);
  clean();return {compact:!!opt.compact,noCanvas:!!opt.denyCanvas,forced:!!opt.forced,deniedNotCredited:true,pendingCancelStopsLateGrant:true,demoNoMic:true};
 }finally{await p.close();}
}
async function projected(b){
 const {p,clean}=await boot(b,{compact:true});
 try{
  const r=q(p),canvas=r('canvas');await canvas.scrollIntoViewIfNeeded();
  const point=()=>p.evaluate(async()=>{
   const {getStudy}=await import('/src/sightsinging-pitch-studio-model.js');
   const {projectSightsingingSeats}=await import('/src/sightsinging-pitch-studio-scene.js');
   const n=document.getElementById('sps-canvas'),rect=n.getBoundingClientRect();
   const t=projectSightsingingSeats(n.clientWidth,n.clientHeight,getStudy('guide')).targets.find(x=>x.index===1);
   const x=rect.left+n.clientLeft+t.x,y=rect.top+n.clientTop+t.y;
   return {x,y,w:t.w,h:t.h,hit:document.elementFromPoint(x,y)===n};
  });
  let t=await point();if(!t.hit){await p.evaluate(y=>scrollBy(0,y-innerHeight*.64),t.y);t=await point();}
  A.ok(t.hit&&t.w>=44&&t.h>=44,JSON.stringify(t));await p.touchscreen.tap(t.x,t.y);
  A.equal(await p.evaluate(()=>window.__spsFixture.touch),1);
  A.equal(await r('note').inputValue(),'1');A.equal((await snap(p)).requests.length,0);
  clean();return {trustedProjectedTouch320:true,selectionNeverRequestsMic:true};
 }finally{await p.close();}
}
(async()=>{
 const s=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','inherit']});let b;
 try{
  await Promise.race([once(s.stdout,'data'),once(s,'exit').then(()=>{throw Error('Local QA server exited');})]);
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  const results=[await local(b),await projected(b),await deniedAndPending(b,{compact:true,denyCanvas:true})];
  if(engine==='chromium')results.push(await deniedAndPending(b,{compact:true,forced:true}));
  console.log(JSON.stringify({engine,version:b.version(),results,physicalMicrophoneAccess:false}));
 }finally{await b?.close();s.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
