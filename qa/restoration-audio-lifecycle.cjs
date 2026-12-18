// Verify stop requests after browser events, not real device background audio policy.
// Optional QA_ENGINE=webkit and PLAYWRIGHT_BROWSERS_PATH for a second engine.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {chromium,webkit}=require('playwright');
const port=Number(process.env.QA_PORT||4589),root=require('node:path').resolve(__dirname,'..');
const url='http://127.0.0.1:'+port+'/restoration-bench.html';
const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let browser;
 try{
  for(let i=0;i<40;i++){try{if((await fetch(url)).ok)break}catch{}await wait(50);}
  const engine=process.env.QA_ENGINE==='webkit'?'webkit':'chromium';
  browser=engine==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await browser.newPage({viewport:{width:320,height:608},reducedMotion:'reduce',hasTouch:true});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('requestfailed',e=>errors.push(e.failure().errorText));
  await p.addInitScript(()=>{
   const Native=AudioContext,starts=AudioBufferSourceNode.prototype.start,stops=AudioBufferSourceNode.prototype.stop,nativeState=Object.getOwnPropertyDescriptor(BaseAudioContext.prototype,'state').get,nativeResume=Native.prototype.resume;
   let sequence=0;
   window.restoreAudit={starts:[],stops:[],delayed:false};
   window.AudioContext=class extends Native {
    get state(){return restoreAudit.delayed?'suspended':nativeState.call(this);}
    resume(){if(restoreAudit.delayed)return new Promise(resolve=>restoreAudit.resumeLater=()=>{restoreAudit.delayed=false;return nativeResume.call(this).then(resolve);});return nativeResume.call(this);}
   };
   const ids=new WeakMap();
   AudioBufferSourceNode.prototype.start=function(...args){
    ids.set(this,++sequence);restoreAudit.starts.push(sequence);return starts.apply(this,args);
   };
   AudioBufferSourceNode.prototype.stop=function(...args){restoreAudit.stops.push(ids.get(this)||null);return stops.apply(this,args);};
   window.addEventListener('load',()=>window.addEventListener('pagehide',e=>sessionStorage.setItem('restoration-audio-audit',JSON.stringify({actual:e.isTrusted,persisted:e.persisted,starts:restoreAudit.starts,stops:restoreAudit.stops}))),{once:true});
  });
  await p.goto(url);
  const playback=p.locator('[data-play="raw"]');
  // Defer resume to test that a hidden view cannot schedule a fresh buffer later.
  await p.evaluate(()=>restoreAudit.delayed=true);
  await playback.click();await p.waitForFunction(()=>restoreAudit.resumeLater);
  await p.evaluate(async()=>{
   Object.defineProperty(document,'hidden',{configurable:true,value:true});
   document.dispatchEvent(new Event('visibilitychange'));
   delete document.hidden;
   await restoreAudit.resumeLater();
  });
  assert.equal(await p.evaluate(()=>restoreAudit.starts.length),0);
  assert.equal(await playback.getAttribute('aria-pressed'),'false');
  await playback.click();await p.waitForFunction(()=>restoreAudit.starts.length===1);
  await p.evaluate(()=>{
   Object.defineProperty(document,'hidden',{configurable:true,value:true});
   document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;
  });
  assert.deepEqual(await p.evaluate(()=>restoreAudit.stops),[1]);assert.equal(await playback.getAttribute('aria-pressed'),'false');
  await playback.click();await p.waitForFunction(()=>restoreAudit.starts.length===2);
  // Navigate the real same-origin document rather than synthesizing pagehide.
  const nav=p.locator('a[href="/"]').first();
  assert.equal(await nav.count(),1);
  await Promise.all([p.waitForURL('http://127.0.0.1:'+port+'/'),nav.click()]);
  const record=await p.evaluate(()=>JSON.parse(sessionStorage.getItem('restoration-audio-audit')));
  assert.equal(record.actual,true);assert.deepEqual(record.starts,[1,2]);assert.deepEqual(record.stops,[1,2]);
  await p.goBack();await playback.click();assert.equal(await playback.getAttribute('aria-pressed'),'true');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,pendingResumeCancelled:true,visibilityEventIsSynthetic:true,actualNavigation:true,everySourceStopped:true,bfcachePersisted:record.persisted,manualReplay:true,errors}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
