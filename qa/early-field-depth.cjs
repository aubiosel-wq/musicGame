const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {chromium}=require('playwright');
const root=require('node:path').resolve(__dirname,'..');
const port=Number(process.env.QA_PORT||4614),url='http://127.0.0.1:'+port+'/early-field.html',wait=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
(async()=>{
 let b;
 try{
  for(let i=0;i<40;i++){try{if((await fetch(url)).ok)break}catch{}await wait(50);}
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const errors=[],results=[];
  for(const [width,height,dpr] of [[1440,900,2],[390,650,2],[320,568,3]]){
   const p=await b.newPage({viewport:{width,height},deviceScaleFactor:dpr,reducedMotion:'reduce',hasTouch:width<400});
   p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
   await p.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    window.depthTest={gpu:null,draws:0};
    HTMLCanvasElement.prototype.getContext=function(kind,...args){
     const ctx=original.apply(this,[kind,...args]);
     if(kind==='webgl2'&&ctx){depthTest.gpu=ctx;const draw=ctx.drawArrays.bind(ctx);ctx.drawArrays=(...args)=>{++depthTest.draws;return draw(...args);};}
     return ctx;
    };
   });
   await p.goto(url);const overlay=p.locator('#ef-canvas'),gpu=p.locator('#ef-depth');
   await p.waitForFunction(()=>document.querySelector('#ef-canvas').dataset.depth==='webgl2');
   assert.ok(await gpu.isVisible());
   const baseline=await p.locator('.ef-render').screenshot(),size=await gpu.evaluate(c=>c.width*c.height);
   assert.ok(size<=983000);
   const max=await p.evaluate(()=>Math.max(window.innerWidth,document.documentElement.scrollWidth));
   assert.equal(max,width);
   const change=p.locator('select[data-wall="near"]');
   const measure=async()=>p.locator('#ef-paths').innerText();
   const beforeStats=await measure(),before=await p.evaluate(()=>depthTest.draws);
   let next=await change.evaluate(el=>Array.from(el.options).find(option=>option.value!==el.value).value);
   await change.selectOption(next);await p.waitForFunction(before=>depthTest.draws>before,before);
   const after=await p.locator('.ef-render').screenshot();
   assert.notDeepEqual(baseline,after);assert.notEqual(await measure(),beforeStats);
   const count=await p.evaluate(()=>depthTest.draws);
   await p.waitForTimeout(220);assert.equal(await p.evaluate(()=>depthTest.draws),count,'idle WebGL does not keep rendering');
   if(width===390){
    await p.evaluate(()=>{depthTest.lose=depthTest.gpu.getExtension('WEBGL_lose_context');depthTest.lose.loseContext();});
    await p.waitForFunction(()=>document.querySelector('#ef-canvas').dataset.depth==='canvas');
    assert.equal(await gpu.isVisible(),false);
    const afterLoss=await measure();assert.notEqual(afterLoss,beforeStats);
    const resume=p.evaluate(async()=>{await new Promise(r=>setTimeout(r,115));depthTest.lose.restoreContext();});await resume;
    await p.waitForFunction(()=>document.querySelector('#ef-canvas').dataset.depth==='webgl2');
    assert.equal(await measure(),afterLoss);
    await p.emulateMedia({forcedColors:'active'});
    await p.waitForFunction(()=>document.querySelector('#ef-canvas').dataset.depth==='canvas');
    assert.equal(await gpu.isVisible(),false);
    await p.emulateMedia({forcedColors:'none'});
    await p.waitForFunction(()=>document.querySelector('#ef-canvas').dataset.depth==='webgl2');
   }
   assert.equal(await overlay.getAttribute('data-renderer'),'perspective');
   assert.equal(await p.evaluate(()=>depthTest.gpu.getError()),0);
   if(process.env.RENDER_CAPTURE_DIR) await p.locator('.ef-render').screenshot({path:process.env.RENDER_CAPTURE_DIR+'/early-field-gpu-'+width+'.png'});
   results.push({width,height,dpr,pixels:size,visibleChange:true,pathTableUnchangedByLoss:width===390?true:null,noIdleRedraw:true});
   await p.close();
  }
  const forced=await b.newPage({viewport:{width:390,height:650},forcedColors:'active'});
  await forced.goto(url);await forced.waitForFunction(()=>document.querySelector('#ef-canvas').dataset.depth==='canvas');
  await forced.emulateMedia({forcedColors:'none'});
  await forced.waitForFunction(()=>document.querySelector('#ef-canvas').dataset.depth==='webgl2');
  const fallback=await b.newPage({viewport:{width:320,height:568},forcedColors:'active',reducedMotion:'reduce'});
  await fallback.addInitScript(()=>{
   const original=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(kind,...args){if(kind==='webgl2')return null;return original.apply(this,[kind,...args]);};
  });
  await fallback.goto(url);await fallback.waitForFunction(()=>document.querySelector('#ef-canvas').dataset.depth==='canvas');
  assert.ok(await fallback.locator('#ef-canvas').isVisible());assert.equal(await fallback.locator('#ef-depth').isVisible(),false);
  await fallback.locator('button[data-seat]').nth(1).focus();await fallback.keyboard.press('Enter');
  assert.equal(await fallback.locator('button[data-seat]').nth(1).getAttribute('aria-pressed'),'true');
  if(process.env.RENDER_CAPTURE_DIR) await fallback.locator('.ef-render').screenshot({path:process.env.RENDER_CAPTURE_DIR+'/early-field-fallback-320.png'});
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({diagnostic:'WebGL2 mesh + same pedagogical overlay',syntheticSoftwareGPU:true,results,forcedCanvasKeyboard:true,contextLossAndRestore:true,runtimeForcedColorsSwitch:true,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
