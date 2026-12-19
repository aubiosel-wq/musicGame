// Real WebGL2/Canvas state and interaction smoke; software Chromium is not a physical GPU claim.
'use strict';
const assert=require('node:assert/strict'),{chromium,webkit}=require('playwright'),{spawn}=require('node:child_process'),
 {once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6244);
const root=process.env.QA_TREE||resolve(__dirname,'..'),origin='http://127.0.0.1:'+port;
const q=p=>id=>p.locator('#vdi-'+id),room='/violin-divisi-studio.html';
async function pageFor(browser,{width=1440,height=900,dpr=1,forced=false,reduced=false,deny='',tap=false}={}){
 const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:tap,
  reducedMotion:reduced?'reduce':'no-preference',forcedColors:forced?'active':'none'});
 p.setDefaultTimeout(12000);
 const errors=[],net=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?
  r.continue():(net.push(r.request().url()),r.abort()));
 await p.addInitScript(({deny})=>{
  const Q=window.__vdiDepthQA={asks:0,contexts:[],draws:0,copies:0,canvasCopies:0,viewports:[],audio:0,frames:0,activeOsc:0,audioStops:0};
  const originalGet=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(type,...rest){
   if(deny==='canvas'&&type==='2d')return null;
   if(/webgl/i.test(type)){
    Q.asks++;
    if(deny==='gl')return null;
    const gl=originalGet.call(this,type,...rest);
    if(gl&&!Q.contexts.includes(gl))Q.contexts.push(gl);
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
     const n=super.createOscillator(),start=n.start.bind(n),stop=n.stop.bind(n);
     n.start=(...a)=>{Q.activeOsc++;return start(...a);};
     n.stop=(...a)=>{Q.audioStops++;return stop(...a);};return n;
    }
   }
   if(window.AudioContext)window.AudioContext=Probe;
   if(window.webkitAudioContext)window.webkitAudioContext=Probe;
  }
  const raf=requestAnimationFrame.bind(window);
  window.requestAnimationFrame=fn=>raf(t=>{Q.frames++;fn(t);});
 },{deny});
 await p.goto(origin+room);
 await q(p)('guide').waitFor({state:'visible'});
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 return {p,errors,net};
}
const read=p=>p.evaluate(()=>{
 const v=window.__vdiDepthQA;
 return {asks:v.asks,real:v.contexts.length,draws:v.draws,copies:v.copies,canvasCopies:v.canvasCopies,viewports:v.viewports,frames:v.frames,audio:v.audio,osc:v.activeOsc,audioStops:v.audioStops};
});
const mode=(p,value)=>p.waitForFunction(v=>document.querySelector('#vdi-canvas').dataset.stageRenderer===v,value);
async function touchPortal(p){
 const r=q(p),c=r('canvas');await c.scrollIntoViewIfNeeded();
 const t=await c.evaluate(async cv=>{
  const {projectViolinDivisi}=await import('/src/violin-divisi-studio-scene.js');
  const box=cv.getBoundingClientRect(),target=projectViolinDivisi(cv.clientWidth,cv.clientHeight).portal;
  return {x:box.left+cv.clientLeft+target.x,y:box.top+cv.clientTop+target.y,w:target.w,h:target.h};
 });
 assert.ok(t.w>=44&&t.h>=44);
 await p.touchscreen.tap(t.x,t.y);
 await p.waitForFunction(()=>document.activeElement?.id==='vdi-passage-status');
 assert.equal(await p.evaluate(()=>location.pathname),room);
 assert.equal((await read(p)).audio,0,'touch doorway never falls through to an audio button');
}
async function fallback(browser,opts,want){
 const {p,errors,net}=await pageFor(browser,opts),r=q(p);
 try{
  await mode(p,want);
  const receipt=await read(p);
  if(opts.deny==='gl')assert.ok(receipt.asks>=1&&receipt.real===0,'real fallback on denied GL allocation');
  else assert.equal(receipt.asks,0,'accessible and reduced defaults never request WebGL');
  assert.equal(receipt.audio,0);
  if(want==='native')assert.equal(await r('canvas').isVisible(),false);
  await r('take').selectOption('b');await r('method').selectOption('divisi');await r('commit-method').press('Enter');
  assert.equal(await r('written-method').getAttribute('data-value'),'divisi','native inputs are always functional');
  assert.deepEqual(errors,[]);assert.deepEqual(net,[]);
  return {opts,want,receipt};
 }finally{await p.close();}
}
async function pixels(c){
 return c.evaluate(el=>{
  const g=el.getContext('2d'),w=el.width,h=el.height,colors=[];
  for(let row=1;row<=12;row++)for(let col=1;col<=16;col++){
   const v=g.getImageData(Math.floor(w*col/17),Math.floor(h*row/13),1,1).data;
   colors.push([...v.slice(0,3)]);
  }
  return colors;
 });
}
const distinct=(a,b)=>a.filter((x,i)=>x.some((v,j)=>Math.abs(v-b[i][j])>=10)).length;
async function realDepth(browser){
 const {p,errors,net}=await pageFor(browser,{width:390,height:805,dpr:2.5,tap:true});
 const r=q(p),c=r('canvas');
 try{
  await mode(p,'webgl2');
  const first=await read(p),quality=r('stage-quality');
  assert.equal(first.real,1);assert.ok(first.draws>0&&first.copies>0&&first.viewports.length>0);
  for(const [w,h] of first.viewports)assert.ok(w<=1536&&h<=1536&&w*h<=1048576,'renderer memory budget');
  assert.equal(await quality.getAttribute('data-action'),'simplify');
  await touchPortal(p);
  assert.equal((await read(p)).draws,first.draws,'door preview must only update 2D interaction overlay');

  // Editing the same score on the same size must not redraw or allocate the architectural mesh.
  await r('take').selectOption('b');await r('method').selectOption('divisi');await r('commit-method').press('Enter');
  await r('player').selectOption('p2');await r('assignment').selectOption('high');await r('commit-player').press('Enter');
  const written=await r('written-method').getAttribute('data-value');
  const interactive=await read(p);
  assert.equal(written,'divisi');assert.equal(interactive.draws,first.draws);assert.equal(interactive.copies,first.copies);assert.ok(interactive.canvasCopies>first.canvasCopies);assert.equal(interactive.audio,0);
  const gpu=await pixels(c);
  await quality.press('Enter');
  await mode(p,'canvas2d');
  assert.equal(await quality.getAttribute('data-action'),'retry');
  assert.equal(await r('written-method').getAttribute('data-value'),written);
  const soft=await pixels(c);
  assert.ok(distinct(gpu,soft)>48,'GPU-backed paint materially differs at fixed viewport');
  const afterSimple=await read(p);
  await r('player').selectOption('p1');
  assert.equal((await read(p)).draws,afterSimple.draws,'software-only mode has no surprise GL work');
  await quality.press('Enter');await mode(p,'webgl2');
  assert.equal(await r('written-method').getAttribute('data-value'),written);

  const beforeResize=await read(p);
  await p.setViewportSize({width:466,height:805});
  await p.waitForFunction(n=>window.__vdiDepthQA.draws>n,beforeResize.draws);
  const resized=await read(p);
  assert.ok(resized.viewports.every(([w,h])=>w<=1536&&h<=1536&&w*h<=1048576));
  assert.equal(await r('written-method').getAttribute('data-value'),written);
  await r('play-fixed').count().then(async n=>{if(n)await r('play-fixed').press('Enter');else await r('reference').press('Enter');});
  await p.waitForFunction(()=>window.__vdiDepthQA.activeOsc>0);
  const audible=await read(p);
  const lost=await p.evaluate(()=>{
   const gl=window.__vdiDepthQA.contexts.at(-1);
   const ext=gl.getExtension('WEBGL_lose_context');if(!ext)return false;ext.loseContext();return gl.isContextLost();
  });
  assert.equal(lost,true,'actual browser native WebGL loss requested');
  await mode(p,'canvas2d');
  const loss=await read(p);
  assert.equal(loss.draws,audible.draws,'lost context does not schedule another graphics frame');
  assert.equal(loss.copies,audible.copies,'lost context is not copied as though still live');
  assert.equal(loss.osc,audible.osc,'context loss neither starts again nor synthesizes a note');
  assert.equal(loss.audioStops,audible.audioStops,'context loss does not cut audio nodes');
  assert.equal(await r('audio').getAttribute('data-active'),'true','graphics fallback preserves live audio session');
  assert.equal(await r('written-method').getAttribute('data-value'),written);
  await r('stop').press('Enter');
  assert.deepEqual(errors,[]);assert.deepEqual(net,[]);
  return {first,interactive,afterSimple,resized,loss,pixelCellsDifferent:distinct(gpu,soft),actualNativeLoss:lost};
 }finally{await p.close();}
}
async function desktopDepth(browser){
 const {p,errors,net}=await pageFor(browser),r=q(p),c=r('canvas');
 try{
  await mode(p,'webgl2');
  const first=await read(p);
  assert.ok(first.draws>0&&first.real===1);
  const chrome=await pixels(c);
  assert.ok(new Set(chrome.map(x=>x.join(','))).size>64,'paint has a non-uniform actual architectural palette');
  await c.press('Home');await c.press('Enter');
  assert.equal(await p.evaluate(()=>document.activeElement?.id),'vdi-passage-status');
  const second=await read(p);
  assert.equal(second.draws,first.draws);
  const nativeCap=await p.evaluate(async()=>{
   const {createViolinDivisiStageDepth:make}=await import('/src/violin-divisi-stage-depth.js');
   const o=make(),q=window.__vdiDepthQA,initial=q.asks;
   const invalid=o.frame(4097,4000,3)===null;
   const invalidCold=o.status==='cold'&&q.asks===initial;
   const frame=o.frame(4096,3900,3),size=frame&&[frame.width,frame.height],repeat=o.frame(4096,3900,3)===frame;
   const draws=q.draws;o.dispose();
   const disposed=o.status==='disposed'&&o.frame(4096,3900,3)===null&&q.draws===draws;
   return {invalid,invalidCold,size,repeat,disposed};
  });
  const [gw,gh]=nativeCap.size||[];
  assert.ok(gw>0&&gh>0&&gw<=1536&&gh<=1536&&gw*gh<=1048576,JSON.stringify(nativeCap));
  assert.ok(nativeCap.invalid&&nativeCap.invalidCold&&nativeCap.repeat&&nativeCap.disposed,JSON.stringify(nativeCap));
  assert.deepEqual(errors,[]);assert.deepEqual(net,[]);
  return {first,second,visualColors:new Set(chrome.map(x=>x.join(','))).size,nativeCap};
 }finally{await p.close();}
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});
 let browser;
 try{
  for(let i=0;i<150;i++){if(await fetch(origin+room).then(r=>r.ok).catch(()=>false))break;if(i===149)throw Error('local test server not available');await new Promise(r=>setTimeout(r,55));}
  const launch=engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']}:undefined;
  browser=await ({chromium,webkit})[engine].launch(launch);
  const noGpu=await fallback(browser,{width:390,deny:'gl'},'canvas2d');
  const reduced=await fallback(browser,{width:390,reduced:true},'canvas2d');
  const noCanvas=await fallback(browser,{width:320,deny:'canvas'},'native');
  const evidence={engine,browser:browser.version(),noGpu,reduced,noCanvas};
  if(engine==='chromium'){
   evidence.forced=await fallback(browser,{width:320,forced:true},'native');
   evidence.desktop=await desktopDepth(browser);
   evidence.native=await realDepth(browser);
  }
  console.log(JSON.stringify(evidence));
 }finally{if(browser)await browser.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
