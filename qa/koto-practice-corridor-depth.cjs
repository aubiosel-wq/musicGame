// Real WebGL2/Canvas state and interaction smoke; software Chromium is not a physical GPU claim.
'use strict';
const assert=require('node:assert/strict'),{chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),
 {once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6544);
const root=process.env.QA_TREE||resolve(__dirname,'..'),origin='http://127.0.0.1:'+port;
const q=p=>id=>p.locator('#kpc-'+id),room='/koto-practice-corridor.html';
async function pageFor(browser,{width=1440,height=900,dpr=1,forced=false,reduced=false,deny='',tap=false}={}){
 const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:tap,
  reducedMotion:reduced?'reduce':'no-preference',forcedColors:forced?'active':'none'});
 p.setDefaultTimeout(12000);
 const errors=[],net=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?
  r.continue():(net.push(r.request().url()),r.abort()));
 await p.addInitScript(({deny})=>{
  const Q=window.__kpcDepthQA={asks:0,contexts:[],draws:0,copies:0,canvasCopies:0,viewports:[],audio:0,frames:0,activeOsc:0,audioStops:0,posted:[],losses:0,restore:0};
  const originalGet=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(type,...rest){
   if(deny==='canvas'&&type==='2d')return null;
   if(/webgl/i.test(type)){
    Q.asks++;
    if(deny==='gl')return null;
    const gl=originalGet.call(this,type,...rest);
    if(gl&&!Q.contexts.includes(gl)){
     Q.contexts.push(gl);
     gl.canvas.addEventListener('webglcontextlost',e=>{if(e.isTrusted)Q.losses++;});
     gl.canvas.addEventListener('webglcontextrestored',e=>{if(e.isTrusted)Q.restore++;});
    }
    return gl;
   }
   return originalGet.call(this,type,...rest);
  };
  for(const ctor of [globalThis.WebGLRenderingContext,globalThis.WebGL2RenderingContext]){
   if(!ctor)continue;
   for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
    if(!Object.hasOwn(ctor.prototype,name))continue;
    const original=ctor.prototype[name];ctor.prototype[name]=function(...a){Q.draws++;return original.apply(this,a);};
   }
   const name='viewport';
   if(Object.hasOwn(ctor.prototype,name)){
    const original=ctor.prototype[name];ctor.prototype[name]=function(a,b,w,h){Q.viewports.push([w,h]);return original.call(this,a,b,w,h);};
   }
  }
  const nativeCopy=CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage=function(source,...a){
   if(source instanceof HTMLCanvasElement)Q.canvasCopies++;
   if(Q.contexts.some(gl=>gl.canvas===source))Q.copies++;
   return nativeCopy.call(this,source,...a);
  };
  const C=window.AudioContext||window.webkitAudioContext;
  if(C){
   class Probe extends C {
    constructor(...a){super(...a);Q.audio++;}
    createOscillator(){
     const n=super.createOscillator(),start=n.start.bind(n),stop=n.stop.bind(n), ctx=this, trace={ctx};
     Q.posted.push(trace);
     n.start=(...a)=>{Q.activeOsc++;trace.start=Number(a[0]||0);return start(...a);};
     n.stop=(...a)=>{Q.audioStops++;trace.stop=Number(a[0]||0);return stop(...a);};return n;
    }
   }
   if(window.AudioContext)window.AudioContext=Probe;
   if(window.webkitAudioContext)window.webkitAudioContext=Probe;
  }
  const raf=requestAnimationFrame.bind(window);
  window.requestAnimationFrame=fn=>raf(t=>{Q.frames++;fn(t);});
 },{deny});
 await p.goto(origin+room);
 await q(p)('destination').waitFor({state:'visible'});
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 return {p,errors,net};
}
const read=p=>p.evaluate(()=>{
 const v=window.__kpcDepthQA;
 return {asks:v.asks,real:v.contexts.length,draws:v.draws,copies:v.copies,canvasCopies:v.canvasCopies,viewports:v.viewports,frames:v.frames,audio:v.audio,osc:v.activeOsc,audioStops:v.audioStops,losses:v.losses,restore:v.restore};
});
const mode=(p,value)=>p.waitForFunction(v=>document.querySelector('#kpc-canvas').dataset.stageRenderer===v,value);
const spot=p=>q(p)('position').evaluate(e=>({state:e.dataset.state,x:Number(e.dataset.x),z:Number(e.dataset.z),target:e.dataset.destination,at:e.dataset.at}));
async function pixels(p){
 return q(p)('canvas').evaluate(el=>{
  const g=el.getContext('2d'),w=el.width,h=el.height,a=[];
  for(let row=1;row<17;row++)for(let col=1;col<21;col++){
   const v=g.getImageData(Math.floor(w*col/21),Math.floor(h*row/17),1,1).data;
   a.push([...v].slice(0,3));
  }
  return a;
 });
}
const colorDelta=(a,b)=>a.reduce((n,x,i)=>n+Number(x.some((v,j)=>Math.abs(v-b[i][j])>=10)),0);
async function fallback(browser,options,want){
 const {p,errors,net}=await pageFor(browser,options),r=q(p);
 try{
  await mode(p,want);
  const quiet=await read(p);
  if(options.deny==='gl')assert.ok(quiet.asks>=1&&quiet.real===0);
  else assert.equal(quiet.asks,0,'do not allocate real GPU in accessible mode');
  assert.equal(quiet.audio,0);
  if(want==='native')assert.equal(await r('canvas').isVisible(),false);
  await r('destination').selectOption('press');
  assert.equal((await spot(p)).state,'requested');assert.equal(await r('enter').isDisabled(),true);
  assert.equal((await read(p)).audio,0,'selection is not music');
  assert.deepEqual(errors,[]);assert.deepEqual(net,[]);
  return {want,allocations:quiet.asks};
 }finally{await p.close();}
}
async function waitMove(p,from){
 await p.waitForFunction(z=>{const a=document.querySelector('#kpc-position').dataset;return a.state==='walking'&&Number(a.z)<z-.04;},from,{polling:20,timeout:6000});
}
async function go(p,which){
 const r=q(p);await r('destination').selectOption(which);
 assert.equal(await r('enter').isDisabled(),true);
 await r('walk').press('Enter');
 await p.waitForFunction(st=>{const n=document.querySelector('#kpc-position').dataset;return n.state==='arrived'&&n.at===st;},which,{polling:20,timeout:12000});
}
async function lost(p,overlap=false){
 if(overlap)await p.waitForFunction(()=>window.__kpcDepthQA.posted.some(q=>q.ctx.currentTime>=q.start&&q.ctx.currentTime<q.stop),null,{polling:15,timeout:6000});
 return p.evaluate(overlap=>{
  const q=window.__kpcDepthQA,a=q.contexts[0],ext=a?.getExtension('WEBGL_lose_context');
  if(!ext)return null;
  const sound=q.posted.filter(t=>t.ctx.currentTime>=t.start&&t.ctx.currentTime<t.stop).map(t=>[t.ctx.currentTime,t.start,t.stop]);
  if(overlap&&(!sound.length||document.querySelector('#kpc-audio').dataset.active!=='true'))return null;
  ext.loseContext();return {sound};
 },overlap);
}
async function real(browser,moving){
 const {p,errors,net}=await pageFor(browser,{width:moving?1440:390,height:850,dpr:2.5,tap:!moving}),r=q(p);
 try{
  await p.bringToFront();await mode(p,'webgl2');const stage=r('stage-quality');
  const cold=await read(p),initial=await spot(p),high=await pixels(p);
  assert.equal(cold.real,1);assert.ok(cold.draws>0&&cold.copies>0,'actual GPU backing and its native snapshot are visible');
  assert.ok(cold.viewports.length>=1);
  for(const [w,h]of cold.viewports)assert.ok(w<=1536&&h<=1536&&w*h<=1048576,'bounded framebuffer');
  assert.ok(new Set(high.map(x=>x.join(','))).size>48,'genuine detailed material paint');
  await p.waitForTimeout(160);
  assert.equal((await read(p)).draws,cold.draws,'idle GPU must not redraw per time frame');
  let before,after,overlapReceipt=null;
  if(moving){
   await r('destination').selectOption('lineage');await r('walk').press('Enter');await waitMove(p,initial.z);
   before=await read(p);
   const s=await spot(p);assert.equal(s.state,'walking');
   assert.ok(await lost(p),'real GPU context-loss extension must exist in normal supported QA');
   await mode(p,'canvas2d');await waitMove(p,s.z);
   after=await read(p);
   assert.equal(after.audio,0);assert.equal(after.osc,0);
   assert.equal((await spot(p)).target,'lineage');
  }else{
   await go(p,'press');
   await r('play-reference').press('Enter');
   await p.waitForFunction(()=>document.querySelector('#kpc-audio').dataset.active==='true',null,{timeout:6000});
   before=await read(p);assert.equal(before.osc,5);
   overlapReceipt=await lost(p,true);
   assert.ok(overlapReceipt?.sound.length,'genuine loss requested while native scheduled oscillator was actually sounding');
   await mode(p,'canvas2d');
   after=await read(p);
   assert.equal(after.osc,before.osc);assert.equal(after.audio,before.audio);
   assert.equal(after.audioStops,before.audioStops,'graphics loss cannot stop the bench voice');
   assert.equal((await spot(p)).at,'press');
   await p.waitForFunction(()=>document.querySelector('#kpc-evidence').dataset.referenceComplete==='true',null,{timeout:6500});
  }
  await p.waitForFunction(()=>window.__kpcDepthQA.losses===1&&window.__kpcDepthQA.contexts[0].isContextLost(),null,{timeout:5000});
  assert.equal(after.draws,before.draws,'no stale GPU rendering');
  const fallbackPixels=await pixels(p);assert.ok(colorDelta(high,fallbackPixels)>16);
  await stage.and(p.locator('[data-action=retry]')).waitFor();
  const awaiting=await read(p);
  assert.equal(awaiting.restore,0,'the retired context was not resurrected');
  assert.equal(awaiting.real,cold.real,'retry did not run autonomously');
  assert.equal(awaiting.draws,after.draws,'retired context remains unused');
  await stage.press('Enter');await mode(p,'webgl2');
  const retried=await read(p);
  assert.equal(retried.real,awaiting.real+1,'trusted retry creates a distinct native context');
  assert.ok(retried.draws>awaiting.draws&&retried.copies>awaiting.copies);
  assert.equal(retried.audio,before.audio);assert.equal(retried.osc,before.osc);
  if(moving)await p.waitForFunction(()=>document.querySelector('#kpc-position').dataset.at==='lineage',null,{timeout:12000});
  assert.deepEqual(errors,[]);assert.deepEqual(net,[]);
  return {realLoss:true,explicitRetry:true,audioOverlap:overlapReceipt?.sound??null,motionContinuity:moving,sameOscillatorCount:before.osc,initialGpuFrames:cold.draws,retries:retried.draws-after.draws,differingSamples:colorDelta(high,fallbackPixels)};
 }finally{await p.close();}
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});
 let b;
 try{
  for(let i=0;i<150;i++){if(await fetch(origin+room).then(r=>r.ok).catch(()=>false))break;if(i===149)throw Error('local server unavailable');await new Promise(r=>setTimeout(r,55));}
  const launch=engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined;
  b=await ({chromium,webkit})[engine].launch(launch);
  const basic=[await fallback(b,{width:390,deny:'gl'},'canvas2d'),await fallback(b,{width:390,reduced:true},'canvas2d'),await fallback(b,{width:320,deny:'canvas'},'native')];
  if(engine==='chromium')basic.push(await fallback(b,{width:320,forced:true},'native'));
  const realCases=process.env.QA_REQUIRE_KPC_GL==='1'?[await real(b,true),await real(b,false)]:[];
  console.log(JSON.stringify({engine,version:b.version(),basic,realCases,hardwarePerformanceMeasured:false}));
 }finally{if(b)await b.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
