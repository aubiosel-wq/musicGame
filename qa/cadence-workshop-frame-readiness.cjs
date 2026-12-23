// Fast browser regression for the first-paint race; the full room acceptance
// still tests A/B, playback, draft, score-assisted and navigation paths.
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const pw=require('playwright'),{paintedCadenceFrame,freshCadenceFrame}=require('./cadence-workshop-frame.cjs');
const root=path.resolve(process.env.QA_TREE||path.join(__dirname,'..')),engine=process.env.QA_BROWSER||'chromium';
const port=+(process.env.QA_PORT||5494),origin='http://127.0.0.1:'+port;
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','inherit']});let b;
 try{
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Fixture server exited');})]);
  b=await pw[engine].launch({...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{}),...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{} )});
  const valid=[];
  for(const [size,dpr] of [[{width:320,height:568},1],[{width:390,height:480},2]]){
   const p=await b.newPage({viewport:size,deviceScaleFactor:dpr,reducedMotion:'reduce'});
   const errors=[],outside=[];
   p.on('pageerror',e=>errors.push(String(e)));
   await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
   await p.addInitScript(()=>{
    // Hold only observer callbacks, not the rendering/event loop. This
    // deterministically exposes the timing window in the old read policy.
    let hold=true;
    const pending=[];
    for(const key of ['IntersectionObserver','ResizeObserver']){
     const Original=window[key];
     if(typeof Original==='function')window[key]=class extends Original{
      constructor(cb,...args){super((...xs)=>hold?pending.push(()=>cb(...xs)):cb(...xs),...args);}
     };
    }
    window.__cadenceBufferedObservers=()=>pending.length;
    window.__resumeCadenceObservers=()=>{
     const n=pending.length;hold=false;
     for(const callback of pending.splice(0))callback();
     return n;
    };
   });
   await p.goto(origin+'/cadence-workshop.html');
   const q=k=>p.locator('#cad-'+k),canvas=q('canvas');
   await q('tick').locator('option[value="16"]').waitFor({state:'attached'});
   await p.waitForFunction(()=>window.__cadenceBufferedObservers()>0,null,{polling:25,timeout:4000});
   await canvas.scrollIntoViewIfNeeded();
   const old=await canvas.evaluate(el=>[el.width,el.height,el.getContext('2d').getImageData(0,0,1,1).data[3]]);
   assert.deepEqual(old,[300,150,0],'old width>=250 check accepted the transparent default backing canvas');
   const ready=paintedCadenceFrame(p);
   const beforeRelease=await Promise.race([ready,new Promise(resolve=>setTimeout(()=>resolve(null),120))]);
   assert.equal(beforeRelease,null,'real painted-frame helper must not accept a transparent default frame');
   assert.ok(await p.evaluate(()=>window.__resumeCadenceObservers())>0);
   const a=await ready;
   assert.ok(a.width!==300||a.height!==150);
   await q('take').selectOption('b');
   assert.deepEqual(await freshCadenceFrame(p),a,'different originals remain byte-identical before reveal');
   await q('notation-toggle').press('Enter');
   const shown=await freshCadenceFrame(p);
   assert.deepEqual([shown.width,shown.height],[a.width,a.height]);
   assert.notEqual(shown.png,a.png,'explicitly revealed recorded notes must change exact pixels');
   await q('notation-toggle').press('Enter');
   assert.deepEqual(await freshCadenceFrame(p),a,'hiding notation returns to original sealed pixels');
   assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
   await p.close();
   valid.push({viewport:size,dpr,oldBacking:old.slice(0,2),paintedBacking:[a.width,a.height],deferredReady:true,strictIdenticalSealed:true,revealIsPixelNegative:true});
  }
  console.log(JSON.stringify({engine,version:b.version(),valid,softwareOnly:true}));
 }finally{await b?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
