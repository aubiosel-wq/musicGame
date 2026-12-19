// Fully completed scoped playback is the only source of a replay panel.
'use strict';
const A=require('node:assert/strict'),{chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6331);
const root=process.env.QA_TREE||resolve(__dirname,'..'),origin='http://127.0.0.1:'+port,room='/violin-unison-handoff.html';
const q=p=>id=>p.locator('#vuh-'+id);
const ids=['p1','p2','p3','p4'];
async function boot(browser,{denied=false,noCanvas=false}={}){
 const p=await browser.newPage({viewport:{width:320,height:600},hasTouch:true,reducedMotion:'reduce'});
 p.setDefaultTimeout(10000);
 const errors=[],outside=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
 await p.addInitScript(({denied,noCanvas})=>{
  if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
  const proof=window.__replayQA={ctx:null,starts:[],stops:0,attempts:0,touches:0};
  document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.closest?.('#vuh-replay-toggle'))proof.touches++;},true);
  if(denied){
   class NoSound{constructor(){proof.attempts++;throw new Error('Fixture denies audio');}}
   if(window.AudioContext)window.AudioContext=NoSound;
   if(window.webkitAudioContext)window.webkitAudioContext=NoSound;
  }
  const ctor=window.OscillatorNode;
  if(ctor){
   const on=ctor.prototype.start,off=ctor.prototype.stop;
   ctor.prototype.start=function(t,...a){proof.ctx=this.context;proof.starts.push(t);return on.call(this,t,...a);};
   ctor.prototype.stop=function(...a){if(!a.length)proof.stops++;return off.apply(this,a);};
  }
 },{denied,noCanvas});
 await p.goto(origin+room);
 await q(p)('player').locator('option').nth(3).waitFor({state:'attached'});
 return {p,errors,outside};
}
const see=(p,id,val)=>p.waitForFunction(([id,val])=>document.getElementById('vuh-'+id)?.dataset.state===val,[id,val],{timeout:9300,polling:25});
const summary=p=>q(p)('replay');
async function authored(p,take,variant){
 const r=q(p);
 await r('take').selectOption(take);
 for(const [i,id] of ids.entries()){
  await r('player').selectOption(id);
  await r('split').selectOption(i<2?'low':'high');
  const mode=variant==='good'&&id==='p2'?'carry':variant==='varied'&&id==='p4'?'':'fresh';
  await r('action').selectOption(mode);
  if(mode==='fresh')await r('tick').selectOption(String(variant==='varied'&&id==='p1'?7:variant==='varied'&&id==='p3'?9:8));
  await r('commit').click();
 }
 await r('cue').selectOption('7');await r('commit-cue').click();
}
async function start(p,id){
 const r=q(p),n=await p.evaluate(()=>window.__replayQA.starts.length);
 await r(id).click();
 await p.waitForFunction(i=>window.__replayQA.starts.length>i,n,{polling:20,timeout:9500});
 A.equal(await summary(p).isVisible(),false,'no retained or early report during the new run');
 return n;
}
async function read(p,scope,mode,expected){
 const r=q(p),panel=summary(p);
 await see(p,'replay','complete');A.equal(await panel.getAttribute('data-scope'),scope);
 A.equal(await panel.getAttribute('data-mode'),mode);A.equal(await panel.getAttribute('data-seam-ms'),'2080');
 if(!(await panel.evaluate(n=>n.open))){
  const toggle=r('replay-toggle'),box=await toggle.boundingBox();A.ok(box&&box.height>=44,'44px native disclosure target');
  const before=await p.evaluate(()=>window.__replayQA.touches);
  await toggle.tap();A.equal(await p.evaluate(()=>window.__replayQA.touches),before+1);
  A.equal(await panel.evaluate(n=>n.open),true);
 }
 const rows=await r('replay-rows').locator('[data-player]').evaluateAll(ns=>ns.map(e=>{
  const d=e.dataset,raw=d.relativeMs??d.offsetMs??'';
  return {player:d.player,kind:d.kind,delta:raw===''?null:Number(raw)};
 }));
 A.deepEqual(rows,expected);A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 return rows;
}
const rows=(kinds,offsets,chairs=ids)=>chairs.map((player,i)=>({player,kind:kinds[i],delta:offsets[i]}));
async function goodAndWrong(b){
 const {p,errors,outside}=await boot(b),r=q(p);
 try{
  A.equal(await summary(p).isVisible(),false);
  const score=await r('score').innerHTML();
  await authored(p,'b','good');
  const failed=await start(p,'play-b');
  await p.waitForFunction(n=>{const x=window.__replayQA;return x.ctx.currentTime>=Math.min(...x.starts.slice(n))+.14;},failed,{polling:22,timeout:9000});
  await r('stop').click();
  A.equal(await summary(p).isVisible(),false,'stopping does not mint a completed record');
  A.equal(await r('play-proof').getAttribute('data-b-complete'),'false');
  await start(p,'play-b');
  const original=await read(p,'all','b',rows(['exact','held','exact','exact'],[0,-520,0,0]));
  A.equal(await r('play-proof').getAttribute('data-b-complete'),'true');
  await r('check').click();A.equal(await r('result').getAttribute('data-pass'),'true');
  const priorStarts=await p.evaluate(()=>window.__replayQA.starts.length);
  await r('take').selectOption('a');await r('play-a').click(); // this A has no authored roles yet
  A.equal(await p.evaluate(()=>window.__replayQA.starts.length),priorStarts);
  A.deepEqual(await read(p,'all','b',rows(['exact','held','exact','exact'],[0,-520,0,0])),original);
  await r('take').selectOption('b');await r('cue').selectOption('6');await r('commit-cue').click();
  A.deepEqual(await read(p,'all','b',rows(['exact','held','exact','exact'],[0,-520,0,0])),original);
  await authored(p,'a','varied');
  A.equal(await summary(p).isVisible(),false,'an audio-affecting edit clears the prior playback view');
  await start(p,'play-a');
  const actual=await read(p,'all','a',rows(['early','exact','late','omitted'],[-260,0,260,null]));
  A.equal(await r('play-proof').getAttribute('data-b-complete'),'true','reviewing A must not invalidate B');
  A.equal(await r('score').innerHTML(),score,'the original score is separate from the last completed replay');
  await r('take').selectOption('b');await r('player').selectOption('p2');
  await start(p,'play-player');
  const solo=await read(p,'player','b',rows(['held'],[-520],['p2']));
  A.equal(await summary(p).getAttribute('data-player'),'p2');
  A.equal(await r('play-proof').getAttribute('data-b-complete'),'true');
  await r('replay-toggle').press('Enter');A.equal(await summary(p).evaluate(n=>n.open),false);
  await r('reset').click();A.equal(await summary(p).isVisible(),false);
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  return {original,actual,solo};
 }finally{await p.close();}
}
async function accessibleDesk(b){
 const {p,errors,outside}=await boot(b,{noCanvas:true}),r=q(p);
 try{
  A.equal(await r('canvas').isVisible(),false);
  await authored(p,'b','good');await r('player').selectOption('p3');
  await start(p,'play-desk');
  const record=await read(p,'desk','b',rows(['exact','exact'],[0,0],['p3','p4']));
  A.equal(await summary(p).getAttribute('data-desk'),'2');
  A.equal(await r('play-proof').getAttribute('data-b-complete'),'false','a valid desk receipt never unlocks the B assessment');
  await start(p,'play-desk');await r('mute').check();
  A.equal(await summary(p).isVisible(),false,'muting a real running audition leaves no new completed receipt');
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  return record;
 }finally{await p.close();}
}
async function blocked(b){
 const {p,errors,outside}=await boot(b,{denied:true}),r=q(p);
 try{
  await r('reference').click();
  await p.waitForFunction(()=>window.__replayQA.attempts>=1,null,{polling:20,timeout:10000});
  A.equal(await summary(p).isVisible(),false);
  A.equal(await r('play-proof').getAttribute('data-b-complete'),'false');
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
 }finally{await p.close();}
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'});
 let b;
 try{
  const up=await Promise.race([once(server.stdout,'data').then(([x])=>String(x).includes(origin)),once(server,'exit').then(()=>false)]);
  A.ok(up);
  b=await ({chromium,webkit})[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined);
  const all=await goodAndWrong(b),desk=await accessibleDesk(b);await blocked(b);
  console.log(JSON.stringify({engine,browser:b.version(),all,desk,requiresCompleteRealScheduling:true,denialAndStoppedKeepEmpty:true,emptyAttemptKeepsLastComplete:true,cueOnlyNoRewrite:true,gradeSeparate:true,trustedDisclosureAndKeyboard:true}));
 }finally{if(b)await b.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
