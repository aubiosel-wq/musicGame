'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||7132),origin='http://127.0.0.1:'+port,root=resolve(__dirname,'..');
const key='overtone-showcase-journey-v1',fixed='3bd777a1085bb1f321aacd84',ids=['contour-relay','tie-engraving','arrangement-atelier'];
const f=(p,n)=>p.locator('#sj-'+n);
const waitStage=(p,want)=>p.waitForFunction(w=>((document.querySelector('#sj-stage').dataset.depth??'classic')===w),want,{timeout:10000});
const observation=p=>p.evaluate(()=>{
 const h=window.__depthQA;
 return {requests:h.requests,writes:h.writes,audio:h.audio,events:h.events.slice(),contexts:h.ctx.map(x=>({draw:x.draw,uploads:x.uploads,width:x.canvas.width,height:x.canvas.height,samples:x.samples}))};
});
async function open(b,options={}){
 const p=await b.newPage({viewport:{width:options.compact?320:1440,height:options.compact?640:900},
  deviceScaleFactor:3.25,hasTouch:Boolean(options.compact),reducedMotion:options.reduce?'reduce':'no-preference',
  forcedColors:options.forced?'active':'none'});
 p.setDefaultTimeout(9000);const outside=[],errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
 await p.addInitScript(opts=>{
  const h=window.__depthQA={requests:0,ctx:[],audio:0,writes:0,events:[]},original=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(type,...args){
   if(opts.noCanvas&&this.id==='sj-canvas')return null;
   // Pick one native 2D readback backing for byte comparisons. Otherwise
   // Chromium/WebKit may switch after getImageData and dither gradients
   // differently. The separate WebGL sibling keeps its unmodified context.
   if(type==='2d'&&this.id==='sj-canvas')return original.call(this,type,{...args[0],willReadFrequently:true});
   if(type!=='webgl2'||this.id!=='sj-depth-canvas')return original.call(this,type,...args);
   h.requests++;if(opts.noGl)return null;
   const gl=original.call(this,type,...args);
   if(!gl||h.ctx.some(q=>q.gl===gl))return gl;
   const item={gl,canvas:this,draw:0,uploads:0,samples:gl.getParameter(gl.SAMPLES)};h.ctx.push(item);
   for(const [method,metric] of [['drawArrays','draw'],['bufferData','uploads']]){
    const fn=gl[method];gl[method]=function(...rest){item[metric]++;return fn.apply(gl,rest);};
   }
   for(const kind of ['webglcontextlost','webglcontextrestored']){
    this.addEventListener(kind,e=>{const d=document.querySelector('#sj-canvas').dataset;
     h.events.push({kind,trusted:e.isTrusted,walk:d.walkState,distance:+d.walkDistance});});
   }
   return gl;
  };
  for(const method of ['setItem','removeItem','clear']){
   const fn=Storage.prototype[method];Storage.prototype[method]=function(...args){h.writes++;return fn.apply(this,args);};
  }
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(Audio){class Instrumented extends Audio{constructor(...xs){super(...xs);h.audio++;}}
   if(window.AudioContext)window.AudioContext=Instrumented;else window.webkitAudioContext=Instrumented;}
 },options);
 await p.goto(origin+'/showcase-journey.html');
 await p.waitForFunction(()=>document.querySelectorAll('#sj-steps [data-stop]').length===3);
 return {p,clean(){A.deepEqual(errors,[]);A.deepEqual(outside,[]);}};
}
async function foreground(p){
 return p.evaluate(async()=>{
  const c=document.querySelector('#sj-canvas'),cr=c.getBoundingClientRect(),ctx=c.getContext('2d');
  const {showcaseTargets}=await import('/src/showcase-journey-scene.js');
  const data=ctx.getImageData(0,0,c.width,c.height).data;
  let h=2166136261,transparent=0,opaque=0;
  for(let i=0;i<data.length;i+=4){
   for(let j=0;j<4;j++)h=Math.imul(h^data[i+j],16777619)>>>0;
   if(data[i+3]===0)transparent++;if(data[i+3]===255)opaque++;
  }
  return {box:[cr.x,cr.y,cr.width,cr.height],pixel:h,transparent,opaque,targets:showcaseTargets(c.clientWidth,c.clientHeight).map(t=>[t.px,t.py,t.w,t.h]),renderer:c.dataset.sjRenderer};
 });
}
async function actualGpu(p){
 return p.evaluate(()=>{
  const {gl}=__depthQA.ctx.at(-1),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,pix=new Uint8Array(w*h*4);
  gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pix);
  const colors=new Set();let hsh=2166136261;
  for(let i=0;i<pix.length;i+=4){const rgb=pix[i]*65536+pix[i+1]*256+pix[i+2];colors.add(rgb);hsh=Math.imul(hsh^rgb,16777619)>>>0;}
  return {w,h,digest:hsh,colors:colors.size,error:gl.getError()};
 });
}
(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<125;i++){if(await fetch(origin).then(r=>r.ok).catch(()=>false))break;if(i===124)throw Error('server not ready');await new Promise(r=>setTimeout(r,50));}
  b=await P[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']}:{})});
  const result={engine,version:b.version(),nativeWebgl:false,optionalFallbacks:[],physicalVerified:false};
  for(const option of [{reduce:true},{forced:true},{noCanvas:true},{noGl:true}]){
   const {p,clean}=await open(b,{compact:true,...option});
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
   const toggle=f(p,'depth-toggle');
   if(option.forced)A.ok(await toggle.isHidden());
   else if(option.reduce||option.noCanvas)A.ok(await toggle.isDisabled());
   else{
    await toggle.press('Enter');await p.waitForFunction(()=>document.querySelector('#sj-depth-status').textContent.includes('未能开启'));
    A.equal(await toggle.getAttribute('aria-pressed'),'false');
   }
   const v=await observation(p);A.equal(v.requests,option.noGl?1:0);A.equal(v.audio,0);A.equal(v.writes,0);
   A.ok(await f(p,'start').isVisible());await waitStage(p,'classic');
   result.optionalFallbacks.push(Object.keys(option)[0]);clean();await p.close();
  }
  const {p,clean}=await open(b);
  await p.locator('#sj-steps [data-stop="0"]').press('Enter');
  const defaultState=await foreground(p);
  A.ok(defaultState.opaque>10000&&defaultState.transparent===0);A.equal((await observation(p)).requests,0);
  await f(p,'depth-toggle').press('Enter');
  const enabled=await p.waitForFunction(()=>document.querySelector('#sj-stage').dataset.depth==='ready'?'ready':
    document.querySelector('#sj-depth-status').textContent.includes('未能开启')?'unsupported':false).then(h=>h.jsonValue());
  if(enabled==='unsupported'){
   A.deepEqual(await foreground(p),defaultState);A.equal((await observation(p)).writes,0);
   A.ok(await f(p,'start').isVisible());result.unavailableButClassicIdentical=true;clean();await p.close();
  }else{
   const gpu=await actualGpu(p),after=await foreground(p);
   A.equal(gpu.error,0);A.ok(gpu.colors>40,JSON.stringify(gpu));A.ok(gpu.w<=1536&&gpu.h<=1536&&gpu.w*gpu.h<=1048576);
   A.deepEqual(after.box,defaultState.box);A.deepEqual(after.targets,defaultState.targets);A.equal(after.renderer,'perspective');
   A.ok(after.transparent>10000);
   const first=await observation(p);A.equal(first.contexts[0].draw,2);A.equal(first.contexts[0].uploads,1);
   await p.locator('#sj-steps [data-stop="2"]').press('Enter');
   A.equal((await observation(p)).contexts[0].draw,2);A.equal((await actualGpu(p)).digest,gpu.digest);
   await p.locator('#sj-steps [data-stop="0"]').press('Enter');
   await f(p,'depth-toggle').press('Enter');await waitStage(p,'classic');
   A.deepEqual(await foreground(p),defaultState);
   await f(p,'depth-toggle').press('Enter');await waitStage(p,'ready');
   A.equal((await actualGpu(p)).digest,gpu.digest);
   await p.setViewportSize({width:390,height:640});
   await p.waitForFunction(()=>window.__depthQA.ctx.at(-1).draw>=4);
   const compact=await actualGpu(p);A.ok(compact.w<gpu.w);
   A.equal((await observation(p)).contexts.at(-1).uploads,1);
   A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
   await p.setViewportSize({width:1440,height:900});
   await p.waitForFunction(()=>window.__depthQA.ctx.at(-1).draw>=6);
   let sampled;
   const canLose=await p.evaluate(()=>Boolean(__depthQA.loss=__depthQA.ctx.at(-1).gl.getExtension('WEBGL_lose_context')));
   if(canLose){
    // Seed the existing rightmost route. Explicit pageshow only refreshes
    // existing route state, not the opt-in view.
    await p.evaluate(({key,fixed,ids})=>{
     sessionStorage.setItem(key,JSON.stringify({token:fixed,done:ids.slice(0,2)}));
     window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
    },{key,fixed,ids});
    const counts=await observation(p),receipt=await p.evaluate(key=>sessionStorage.getItem(key),key);
    await f(p,'walk').press('Enter');
    await p.waitForFunction(()=>+document.querySelector('#sj-canvas').dataset.walkDistance>.1);
    await p.evaluate(()=>__depthQA.loss.loseContext());
    await p.waitForFunction(()=>__depthQA.events.some(e=>e.kind==='webglcontextlost'&&e.trusted));
    await waitStage(p,'classic');
    const event=(await observation(p)).events.find(e=>e.kind==='webglcontextlost');
    A.equal(event.walk,'moving');
    await p.waitForFunction(d=>+document.querySelector('#sj-canvas').dataset.walkDistance>d+.08,event.distance);
    A.equal(new URL(p.url()).pathname,'/showcase-journey.html');A.match(await f(p,'enter').getAttribute('href'),/arrangement-atelier/);
    await p.evaluate(()=>__depthQA.loss.restoreContext());
    await p.waitForFunction(()=>__depthQA.events.some(e=>e.kind==='webglcontextrestored'&&e.trusted));
    await waitStage(p,'ready');
    const restored=await observation(p);
    A.equal(restored.contexts.length,counts.contexts.length);
    A.equal(restored.contexts.at(-1).uploads,counts.contexts.at(-1).uploads+1);
    A.equal(restored.contexts.at(-1).draw,counts.contexts.at(-1).draw+2);
    A.equal((await actualGpu(p)).digest,gpu.digest);
    await p.waitForFunction(()=>document.querySelector('#sj-canvas').dataset.walkState==='arrived');
    A.equal(await p.evaluate(key=>sessionStorage.getItem(key),key),receipt);
    A.equal(new URL(p.url()).pathname,'/showcase-journey.html');
    sampled=event.distance;
   }
   const clicks=await observation(p);A.equal(clicks.audio,0);A.equal(clicks.writes,canLose?1:0);
   await p.emulateMedia({reducedMotion:'reduce'});await waitStage(p,'classic');A.ok(await f(p,'depth-toggle').isDisabled());
   const off=await observation(p);await p.waitForTimeout(100);
   A.deepEqual(await observation(p),off);
   result.nativeWebgl=true;result.bounds=[gpu.w,gpu.h,compact.w,compact.h];
   result.unchangedCssTargets=true;result.classicPixelsRecovered=true;result.paletteSamples=gpu.colors;result.cacheAcrossPreviews=true;
   result.lossExtensionAvailable=canLose;if(canLose)result.lostDuringWalkAt=sampled;
   clean();await p.close();
  }
  if(process.env.QA_REQUIRE_WEBGL==='1')A.equal(result.nativeWebgl,true);
  console.log(JSON.stringify(result));
 }finally{await b?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
