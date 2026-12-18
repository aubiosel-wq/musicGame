const assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const {chromium,webkit}=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4810),base='http://127.0.0.1:'+port,url=base+'/early-field.html',channel='early-field-local-teardown-v1';
const end=(p)=>p.evaluate(()=>window.efLife.sample());
function observe(){
 const p=AudioBufferSourceNode.prototype,nativeStart=p.start,nativeStop=p.stop,live=new Set();
 const C=window.AudioContext||window.webkitAudioContext,resume=C.prototype.resume,
  state=Object.getOwnPropertyDescriptor(BaseAudioContext.prototype,'state');
 Object.defineProperty(BaseAudioContext.prototype,'state',{...state,get(){return defer?'suspended':state.get.call(this);}});let started=0,defer=false,hold;
 p.start=function(at){const result=nativeStart.call(this,at);live.add(this);started++;this.addEventListener('ended',()=>live.delete(this),{once:true});return result;};
 p.stop=function(...args){const result=nativeStop.apply(this,args);if(!args.length||args[0]<=this.context.currentTime)live.delete(this);return result;};
 C.prototype.resume=function(){
  if(!defer)return resume.call(this);
  return new Promise(resolve=>{hold=()=>resume.call(this).then(resolve);});
 };
 const sample=()=>({scheduled:live.size,started,uiQuiet:[...document.querySelectorAll('[data-play]')].every(el=>el.getAttribute('aria-pressed')!=='true'),hasPendingResume:Boolean(hold)});
 window.efLife={sample,holdResume(){defer=true;},releaseResume(){defer=false;const fn=hold;hold=undefined;return fn?.();},
  watch(ch){const link=new BroadcastChannel(ch);addEventListener('pagehide',e=>{if(e.isTrusted)link.postMessage({phase:'pagehide',persisted:e.persisted,...sample()});},{once:true});}
 };
}
(async()=>{
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 let browser;
 try{
  await once(server.stdout,'data');
  browser=process.env.QA_ENGINE==='webkit'?await webkit.launch():await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage'],ignoreDefaultArgs:['--disable-back-forward-cache']});
  const session=await browser.newContext({viewport:{width:390,height:810},hasTouch:true});
  const witness=await session.newPage();
  await witness.goto(base+'/');await witness.evaluate(ch=>{
   window.notes=[];window.holdChannel=new BroadcastChannel(ch);holdChannel.onmessage=e=>notes.push(e.data);
  },channel);
  const p=await session.newPage();const err=[];p.on('pageerror',e=>err.push(e.message));
  await p.addInitScript(observe);await p.goto(url);
  const mix=p.locator('[data-play=mix]');
  async function play(){
   await mix.click();await p.waitForFunction(()=>efLife.sample().scheduled>0&&document.querySelector('[data-play=mix]').getAttribute('aria-pressed')==='true');
   return end(p);
  }
  const manual=await play();
  await p.locator('#ef-stop').click();
  const stopped=await end(p);
  assert.ok(manual.scheduled>0&&manual.started>=15);
  assert.equal(stopped.scheduled,0);assert.equal(stopped.uiQuiet,true);
  const leaving=await play();assert.ok(leaving.scheduled>0);
  const oldOrigin=await p.evaluate(()=>performance.timeOrigin);
  await p.evaluate(ch=>efLife.watch(ch),channel);
  await Promise.all([p.waitForURL(base+'/'),p.locator('.ef-top a').click()]);
  await witness.waitForFunction(()=>notes.some(e=>e.phase==='pagehide'));
  const observed=await witness.evaluate(()=>notes.find(e=>e.phase==='pagehide'));
  assert.equal(observed.scheduled,0);assert.equal(observed.uiQuiet,true);
  await p.goBack({waitUntil:'domcontentloaded'});assert.equal(p.url(),url);await p.locator('#ef-seats button').first().waitFor();
  const newOrigin=await p.evaluate(()=>performance.timeOrigin),quiet=await end(p);
  assert.equal(quiet.scheduled,0);assert.equal(quiet.uiQuiet,true);
  const restarted=await play();assert.ok(restarted.scheduled>0);
  await p.locator('#ef-stop').click();
  // Separate controlled race: a pending resume may complete after visibility
  // changes. Synthetic hidden event is not physical-device or BFCache evidence.
  const cold=await session.newPage();
  await cold.addInitScript(observe);
  await cold.goto(url);
  await cold.evaluate(()=>efLife.holdResume());
  await cold.locator('[data-play=mix]').press('Enter');
  await cold.waitForFunction(()=>efLife.sample().hasPendingResume);
  const pendingBefore=await end(cold);assert.equal(pendingBefore.started,0);
  await cold.evaluate(async()=>{
   Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
   document.dispatchEvent(new Event('visibilitychange'));await efLife.releaseResume();
   await new Promise(r=>setTimeout(r,80));delete document.hidden;
  });
  const pendingAfter=await end(cold);
  assert.equal(pendingAfter.started,0,'a previously pending resume must not start sound after hidden');
  assert.equal(pendingAfter.uiQuiet,true);
  await cold.locator('[data-play=mix]').press('Enter');
  await cold.waitForFunction(()=>efLife.sample().scheduled>0);
  assert.deepEqual(err,[]);
  console.log(JSON.stringify({manual:{playing:manual.scheduled,stopped:stopped.scheduled},trustedNavigation:{before:leaving.scheduled,pagehide:observed,backQuiet:quiet.scheduled,sameDocument:oldOrigin===newOrigin,restart:restarted.scheduled},controlledPendingResume:{before:pendingBefore.started,after:pendingAfter.started,reopened:true},errors:err.length}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
