'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process');
const {once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||6022),
 origin='http://127.0.0.1:'+port,root=process.env.QA_TREE||resolve(__dirname,'..');
const q=p=>k=>p.locator('#vuh-'+k);
const players=['p1','p2','p3','p4'];
async function boot(browser,{width=1440,deny=false,forced=false}={}){
 const compact=width<500;
 const p=await browser.newPage({viewport:{width,height:compact?570:900},
  reducedMotion:'reduce',forcedColors:forced?'active':'none',hasTouch:compact});
 p.setDefaultTimeout(10000);
 const errors=[],off=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?
  r.continue():(off.push(r.request().url()),r.abort()));
 await p.addInitScript(({deny})=>{
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  const qa=window.__vuh={ctx:0,osc:[],pan:[],touch:0};
  document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='vuh-canvas')qa.touch++;},true);
  const C=window.AudioContext||window.webkitAudioContext;
  if(!C)return;
  class Probe extends C{
   constructor(...a){super(...a);qa.ctx++;}
   createOscillator(){
    const n=super.createOscillator(),start=n.start.bind(n),stop=n.stop.bind(n);
    const set=n.frequency.setValueAtTime.bind(n.frequency);
    let f,record;
    n.frequency.setValueAtTime=(v,t)=>{f=v;return set(v,t);};
    n.start=(t,...rest)=>{record={f:f??n.frequency.value,t,stops:[]};qa.osc.push(record);return start(t,...rest);};
    n.stop=(t,...rest)=>{record?.stops.push(t??null);return stop(t,...rest);};
    return n;
   }
   createStereoPanner(){
    const n=super.createStereoPanner(),connect=n.connect.bind(n);
    n.connect=(...a)=>{qa.pan.push(n.pan.value);return connect(...a);};return n;
   }
  }
  if(window.AudioContext)window.AudioContext=Probe;
  if(window.webkitAudioContext)window.webkitAudioContext=Probe;
 },{deny});
 await p.goto(origin+'/violin-unison-handoff.html');
 await q(p)('guide').waitFor({state:'visible'});
 A.equal(await p.evaluate(()=>window.__vuh.ctx),0,'navigation starts silent');
 A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 const small=await p.locator('main button').evaluateAll(nodes=>nodes.filter(n=>!n.hidden).map(n=>[n.id,n.getBoundingClientRect().width,n.getBoundingClientRect().height]).filter(([,w,h])=>w&&h&&(w<44||h<44)));
 A.deepEqual(small,[],'every visible action is at least 44 CSS px');
 return {p,errors,off};
}
async function place(p,take,who,split,action,tick){
 const r=q(p);await r('take').selectOption(take);await r('player').selectOption(who);
 await r('split').selectOption(split);await r('action').selectOption(action);
 if(action==='fresh') await inputToken(r('tick'),tick);
 await r('commit').press('Enter');
}
async function inputToken(locator,value){
 const tag=await locator.evaluate(el=>el.tagName);
 if(tag==='SELECT') await locator.selectOption(String(value)); else await locator.fill(String(value));
}
async function cue(p,take,tick){
 const r=q(p);await r('take').selectOption(take);await inputToken(r('cue'),tick);await r('commit-cue').press('Enter');
}
async function exactSilence(p,action){
 const before=await p.evaluate(()=>window.__vuh.osc.length);
 await action();
 A.equal(await p.evaluate(()=>window.__vuh.osc.length),before,'editing does not trigger a hidden tone or click');
}
const tickets={
 guide:{carrier:'p2',seam:8,tick:.260,common:62,split:['high','low','low','high'],start:6,end:12},
 transfer:{carrier:'p3',seam:6,tick:.230,common:69,split:['high','low','high','low'],start:4,end:10},
};
async function writeTake(p,key,take,{wrong=null,late=false,lead=1}={}){
 const ticket=tickets[key];
 for(let i=0;i<players.length;i++){
  const id=players[i],isActualCarrier=id===ticket.carrier;
  const carried=wrong?id===wrong:isActualCarrier;
  await place(p,take,id,ticket.split[i],carried?'carry':'fresh',ticket.seam+(late&&i===0?1:0));
 }
 await cue(p,take,ticket.seam-lead);
}
const hz=m=>440*Math.pow(2,(m-69)/12);
function matchingAttack(osc,midi){
 return osc.filter(({f})=>Math.abs(f-hz(midi))<.09);
}
const np=x=>+x.toFixed(5);
function ledger(rows){
 const start=Math.min(...rows.map(n=>n.t));A.ok(Number.isFinite(start),'actual score carriers scheduled');
 return rows.map(n=>({f:np(n.f),at:np(n.t-start),s:np(n.stops[0]-start)}))
  .sort((a,b)=>a.at-b.at||a.f-b.f||a.s-b.s);
}
async function recordTake(p,button){
 const r=q(p);
 const {count,pans}=await p.evaluate(()=>({count:window.__vuh.osc.length,pans:window.__vuh.pan.length}));
 await r(button).press('Enter');
 await p.waitForFunction(n=>window.__vuh.osc.length>n,count);
 const {rows,newPans}=await p.evaluate(({count,pans})=>({rows:window.__vuh.osc.slice(count),newPans:window.__vuh.pan.slice(pans)}),{count,pans});
 A.deepEqual(newPans.sort((a,b)=>a-b).map(x=>+x.toFixed(2)),[-.52,-.19,.19,.52]);
 await r('stop').press('Enter');
 return rows;
}
function verifyCommon(rows,key){
 const t=tickets[key],clock=Math.min(...rows.map(x=>x.t));
 const fundamental=matchingAttack(rows,t.common);
 const at=x=>fundamental.filter(n=>Math.abs(n.t-clock-x*t.tick)<.009);
 A.equal(at(t.start).length,2,'exactly two same-pitch initial sources, only one tied');
 A.equal(at(t.seam).length,3,'exactly three fresh same-pitch chair attacks');
 const stopsAtEnd=at(t.start).filter(n=>n.stops.some(stop=>Math.abs(stop-clock-t.end*t.tick)<.060));
 A.equal(stopsAtEnd.length,1,'exactly one uninterrupted holder from pre-seam to written end');
 return {first:at(t.start).length,fresh:at(t.seam).length,continued:stopsAtEnd.length};
}
async function check(p,pass){
 const r=q(p);await r('check').press('Enter');
 const got=await r('result').getAttribute('data-pass');
 A.equal(got==='true'||got==='1',pass,'B result gate');
}
async function playToEnd(p){
 const r=q(p);
 await r('play-b').press('Enter');
 await p.waitForFunction(()=>['true','1'].includes(document.querySelector('#vuh-audio').dataset.active));
 await p.waitForFunction(()=>!['true','1'].includes(document.querySelector('#vuh-audio').dataset.active),{},{timeout:8000});
 A.equal(await r('play-proof').getAttribute('data-b-complete'),'true','genuine full owned B playback earned receipt');
}
async function staged(p,key){
 const r=q(p),ticket=tickets[key];
 if(key==='guide'){
  await exactSilence(p,()=>writeTake(p,key,'a',{wrong:'p3'}));
  const misplaced=await recordTake(p,'play-a');
  verifyCommon(misplaced,key); // mono attack inventory alone cannot identify the holder
  A.equal(await r('play-proof').getAttribute('data-b-complete'),'false');
 }
 await exactSilence(p,()=>writeTake(p,key,'b',{late:true}));
 await check(p,false);
 await playToEnd(p);
 await check(p,false);
 await exactSilence(p,()=>writeTake(p,key,'b'));
 await check(p,false);
 const original=await recordTake(p,'play-b');
 A.ok(original.length,'the repaired B sounds');
 const common=verifyCommon(original,key);
 await check(p,false);
 await exactSilence(p,()=>cue(p,'b',ticket.seam-2));
 const moved=await recordTake(p,'play-b');
 A.deepEqual(ledger(moved),ledger(original),'preparing sooner does not move any note or end');
 const offset=await p.evaluate(()=>window.__vuh.osc.length);
 await r('play-b').press('Enter');
 await p.waitForFunction(n=>window.__vuh.osc.length>n,offset);
 const snapshot=await p.evaluate(n=>window.__vuh.osc.slice(n),offset);
 A.deepEqual(ledger(snapshot),ledger(original),'live playback matches the same written note graph');
 await exactSilence(p,()=>cue(p,'b',ticket.seam-1));
 A.equal(await r('audio').getAttribute('data-active'),'true','moving the silent cue cannot abort audio');
 A.deepEqual(await p.evaluate(n=>window.__vuh.osc.slice(n),offset),snapshot,'moving cue does not stop or reschedule any native oscillator');
 await p.waitForFunction(()=>document.querySelector('#vuh-play-proof').dataset.bComplete==='true',null,{timeout:8000});
 await check(p,true);
 await exactSilence(p,()=>cue(p,'b',ticket.seam-2));
 A.equal(await r('play-proof').getAttribute('data-b-complete'),'true','cue-only change retains identical-audio receipt');
 await check(p,true);
 return {...common,carrier:ticket.carrier,clock:ticket.tick};
}
async function spatialTouch(browser){
 const {p,errors,off}=await boot(browser,{width:390});
 try{
  const r=q(p),cv=r('canvas');await cv.scrollIntoViewIfNeeded();
  A.equal(await cv.isVisible(),true);
  const box=await cv.boundingBox();
  const points=await p.evaluate(async size=>{
   const {getStudy}=await import('/src/violin-unison-handoff-model.js');
   const {projectViolinUnisonHandoff:project}=await import('/src/violin-unison-handoff-scene.js');
   const study=getStudy('guide');
   const byRail=rail=>project(size.width,size.height,{study,rail}).targets;
   const player=byRail('entry').find(t=>t.kind==='player'&&t.value==='p4');
   const cue=byRail('cue').find(t=>t.kind==='tick'&&t.value===study.seamTick-2);
   return {player,cue};
  },box);
  A.ok(points.player.w>=44&&points.player.h>=44);
  await p.touchscreen.tap(box.x+points.player.x,box.y+points.player.y);
  A.equal(await r('player').inputValue(),'p4');
  await r('rail').selectOption('cue');await cv.scrollIntoViewIfNeeded();
  const after=await cv.boundingBox();
  await p.touchscreen.tap(after.x+points.cue.x,after.y+points.cue.y);
  A.equal(await r('cue').inputValue(),'6');
  A.equal(await p.evaluate(()=>window.__vuh.touch),2);
  A.equal(await p.evaluate(()=>window.__vuh.ctx),0);
  A.deepEqual(errors,[]);A.deepEqual(off,[]);
 }finally{await p.close();}
}
(async()=>{
 const child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'});
 child.stdout.on('data',()=>{});
 let browser;
 try{
  for(let i=0;i<100;i++){
   const ready=await fetch(origin+'/violin-unison-handoff.html').then(x=>x.ok).catch(()=>false);
   if(ready)break;
   if(i===99)throw Error('local server not ready');
   await new Promise(r=>setTimeout(r,65));
  }
  const opts=engine==='chromium'&&process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined;
  browser=await P[engine].launch(opts);
  const observed=[];
  for(const opts of [{width:1440},{width:320,deny:true,forced:true}]){
   const {p,errors,off}=await boot(browser,opts);
   try{
    const r=q(p);
    if(opts.deny) A.equal(await p.evaluate(()=>!document.createElement('canvas').getContext('2d')),true);
    observed.push({width:opts.width,canvas:!opts.deny,guide:await staged(p,'guide')});
    await r('transfer').press('Enter');
    observed.at(-1).transfer=await staged(p,'transfer');
    A.deepEqual(errors,[]);A.deepEqual(off,[]);
    await r('play-b').press('Enter');
    await p.waitForFunction(()=>['true','1'].includes(document.querySelector('#vuh-audio').dataset.active));
    await p.evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide')));
    await p.waitForFunction(()=>!['true','1'].includes(document.querySelector('#vuh-audio').dataset.active));
    A.equal(await p.evaluate(()=>window.__vuh.osc.some(n=>n.stops.length>1)),true);
   }finally{await p.close();}
  }
  if(engine==='chromium')await spatialTouch(browser);
  console.log(JSON.stringify({engine,version:browser.version(),observed,cueAudioInvariant:true,earlyStopIsNotReceipt:true,pagehideStoppedActualNodes:true}));
 }finally{if(browser)await browser.close();if(child.exitCode===null){child.kill();await once(child,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
