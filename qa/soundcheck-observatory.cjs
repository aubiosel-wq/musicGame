// Native Chromium / WebKit integration. Set SOUNDCHECK_STATIC_QA=1 prior to root route registration.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),playwright=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4267);
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
if(!['chromium','webkit'].includes(engine))throw new Error('Unsupported QA engine '+engine);
const base='http://127.0.0.1:'+port,url=base+'/soundcheck-observatory.html';
const server=process.env.SOUNDCHECK_STATIC_QA?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'}):
 spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let b;
 try{
  let ready=false;for(let i=0;i<55;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}
  assert.ok(ready,'Soundcheck room route not served');
  b=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,args:engine==='chromium'?['--disable-dev-shm-usage']:[]});
  const p=await b.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await p.addInitScript(()=>{
   window.audioFixture={stems:[],ramps:[],mics:0};const gain=new WeakMap(),scheduled=new WeakMap();
   const connect=AudioNode.prototype.connect,start=AudioBufferSourceNode.prototype.start,change=AudioParam.prototype.setTargetAtTime,set=AudioParam.prototype.setValueAtTime;
   AudioNode.prototype.connect=function(other,...args){gain.set(this,other);return connect.call(this,other,...args);};
   AudioParam.prototype.setValueAtTime=function(v,t){scheduled.set(this,{v,t});return set.call(this,v,t);};
   AudioParam.prototype.setTargetAtTime=function(v,t,c){audioFixture.ramps.push({v,t,c});return change.call(this,v,t,c);};
   AudioBufferSourceNode.prototype.start=function(t,...args){
    let peak=0;for(const v of this.buffer.getChannelData(0))peak=Math.max(peak,Math.abs(v));
    const first=gain.get(this),second=gain.get(first);
    audioFixture.stems.push({t,peak,trim:scheduled.get(first.gain)?.v??first.gain.value,trimAt:scheduled.get(first.gain)?.t,monitor:second.gain.value,seconds:this.buffer.duration});
    return start.call(this,t,...args);
   };
   if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{audioFixture.mics++;return Promise.reject(new Error('Not expected'));};
  });
  if(process.env.SOUNDCHECK_STATIC_QA)await p.goto(url);else{await p.goto(base);await p.locator('a[href$="soundcheck-observatory.html"]').first().click();}
  const canvas=p.locator('#sc-canvas[data-sc-renderer=perspective]');await canvas.waitFor({timeout:5000});assert.equal(await canvas.getAttribute('data-sc-motion'),'reduced');
  const widths=[];
  for(const w of [1440,950,720,390,320]){
   await p.setViewportSize({width:w,height:960});await p.waitForTimeout(44);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);widths.push(w);
  }
  await p.setViewportSize({width:1440,height:960});await p.waitForTimeout(45);
  assert.deepEqual(await p.evaluate(()=>audioFixture),{stems:[],ramps:[],mics:0});
  await p.locator('#sc-record').click();assert.match(await p.locator('#sc-file-status').textContent(),/物理|声压未知/);
  assert.doesNotMatch(await p.locator('#sc-records').textContent(),/62.4|67.8/);
  const pos=async (mode,kind,v)=>p.evaluate(async ({mode,kind,v})=>{
   const {BRIEFS}=await import('./src/soundcheck-observatory-model.js');
   const {soundcheckProject,soundcheckFaderPoint,soundcheckBayPoint}=await import('./src/soundcheck-observatory-scene.js');
   const r=document.querySelector('#sc-canvas').getBoundingClientRect(),project=soundcheckProject(Math.round(r.width),Math.round(r.height));
   const [x,y]=kind==='fader'?soundcheckFaderPoint(project,v):soundcheckBayPoint(project,v,BRIEFS[mode]);return {x,y};
  },{mode,kind,v});
  const xy=async args=>{const a=await pos(...args),b=await canvas.boundingBox();return{x:b.x+a.x,y:b.y+a.y};};
  const origin=await xy(['guide','fader',-18]),target=await xy(['guide','fader',-8]);
  await p.mouse.move(origin.x,origin.y);await p.mouse.down();await p.mouse.move(target.x,target.y,{steps:12});await p.mouse.up();
  assert.equal(await p.locator('#sc-trim').inputValue(),'-8');assert.match(await p.locator('#sc-digital').textContent(),/−20.0 dBFS/);
  await p.locator('#sc-record').click();assert.match(await p.locator('#sc-records').textContent(),/62.4 dB SPL/);
  await canvas.click({position:await pos('guide','bay','B')});assert.equal(await p.locator('#sc-bay-b').getAttribute('aria-pressed'),'true');
  await p.locator('#sc-record').click();assert.match(await p.locator('#sc-records').textContent(),/67.8 dB SPL/);
  assert.match(await p.locator('#sc-station').textContent(),/3.2 m/);
  await p.locator('#sc-play').click();await p.waitForFunction(()=>audioFixture.stems.length===1);
  const s1=await p.evaluate(()=>audioFixture.stems[0]);
  assert.equal(s1.peak,.25);assert.equal(s1.seconds,.94);
  assert.ok(Math.abs(s1.trim-10**(-8/20))<1e-6);assert.ok(Math.abs(s1.monitor-.070)<1e-6);
  await p.locator('#sc-stop').click();
  await p.locator('#sc-bay-a').click();await p.locator('#sc-play').click();await p.waitForFunction(()=>audioFixture.stems.length===2);
  const s2=await p.evaluate(()=>audioFixture.stems[1]);assert.deepEqual([s1.peak,s1.trim,s1.monitor],[s2.peak,s2.trim,s2.monitor]);
  await p.locator('#sc-trim').focus();await p.keyboard.press('ArrowRight');await p.waitForFunction(()=>audioFixture.ramps.length>0);
  assert.equal(await p.locator('#sc-trim').inputValue(),'-7');assert.match(await p.locator('#sc-file-status').textContent(),/不计算新声压/);
  await p.locator('#sc-stop').click();await p.keyboard.press('ArrowLeft');
  if(await p.locator('#sc-trim').inputValue()!=='-8'){await p.locator('#sc-trim').focus();await p.keyboard.press('ArrowLeft');}
  const answer=async values=>{for(const[k,v]of Object.entries(values))await p.locator('#sc-select-'+k).selectOption(v);};
  await answer({digital:'dbfs',physical:'spl',comparison:'B',missing:'not-known',verdict:'insufficient'});
  await p.locator('#sc-submit').click();assert.equal(await p.locator('#sc-status').getAttribute('data-state'),'pass');
  if(process.env.SOUNDCHECK_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-soundcheck-desktop.png',fullPage:true});
  await p.locator('#sc-transfer').click();assert.match(await p.locator('#sc-brief').textContent(),/−24 dBFS/);
  await canvas.click({position:await pos('transfer','fader',-16)});assert.equal(await p.locator('#sc-trim').inputValue(),'-16');
  await p.locator('#sc-record').click();assert.match(await p.locator('#sc-records').textContent(),/64.3 dB SPL/);
  await p.locator('#sc-bay-b').click();await p.locator('#sc-record').click();assert.match(await p.locator('#sc-records').textContent(),/59.6 dB SPL/);
  await answer({digital:'spl',physical:'dbfs',comparison:'B',missing:'convert',verdict:'fromdigital'});
  await p.locator('#sc-submit').click();assert.equal(await p.locator('#sc-status').getAttribute('data-state'),'retry');
  for(const k of ['units','comparison','missing','verdict'])assert.equal(await p.locator('[data-check='+k+']').getAttribute('data-pass'),'false');
  await answer({digital:'dbfs',physical:'spl',comparison:'A',missing:'not-known',verdict:'insufficient'});
  await p.locator('#sc-submit').click();assert.equal(await p.locator('#sc-status').getAttribute('data-state'),'pass');
  assert.match(await p.locator('#sc-result').textContent(),/首答的 2\/6/);
  await p.locator('#sc-trim').focus();await p.keyboard.press('End');
  await p.locator('#sc-play').click();await p.waitForFunction(()=>audioFixture.stems.length===3);
  const max=await p.evaluate(()=>audioFixture.stems[2]);assert.equal(max.trim,1);assert.ok(max.trimAt<=max.t);assert.ok(Math.abs(max.peak*max.trim*max.monitor-.028)<1e-6);
  assert.equal(await p.evaluate(()=>audioFixture.mics),0);
  await p.locator('#sc-stop').click();await p.setViewportSize({width:320,height:900});
  if(process.env.SOUNDCHECK_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-soundcheck-mobile.png',fullPage:true});
  const f=await b.newPage({viewport:{width:390,height:850},isMobile:true,hasTouch:true});
  await f.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await f.goto(url);assert.ok(await f.locator('#sc-fallback').isVisible());
  await f.locator('#sc-trim').focus();for(let i=0;i<10;i++)await f.keyboard.press('ArrowRight');
  assert.equal(await f.locator('#sc-trim').inputValue(),'-8');
  await f.locator('#sc-bay-b').tap();await f.locator('#sc-record').tap();
  assert.match(await f.locator('#sc-records').textContent(),/67.8 dB SPL/);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,version:b.version(),widths,projectedSliderDragAndBayChoice:true,actualPcmPeak:s1.peak,actualTrimFactor:s1.trim,monitorPad:s1.monitor,maximumScheduledMonitorPcmPeak:max.peak*max.trim*max.monitor,roomChoiceDoesNotAffectAudition:true,independentlyArchivedReversedReadings:true,unsafeInferenceRejected:true,firstTransferPreserved:true,shortSoundSeconds:s1.seconds,requestedMic:0,keyboardAndTouchWithoutCanvas:true,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
