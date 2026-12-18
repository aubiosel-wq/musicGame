// Optional Chromium boot; PULSE_STATIC_QA=1 supports the unregistered HTML entry.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4284),base='http://127.0.0.1:'+port,url=base+'/pulse-chamber.html';
const server=process.env.PULSE_STATIC_QA?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'}):
 spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
(async()=>{
 let browser;
 try{
  let ready=false;for(let i=0;i<60;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}assert.ok(ready,'Pulse Chamber route did not serve');
  const {MODES,pulsePlan}=await import(pathToFileURL(resolve(root,'src/pulse-chamber-model.js')));
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await browser.newPage({viewport:{width:1440,height:970},reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+': '+r.url());});
  await p.addInitScript(()=>{
   window.pcAudio=[];window.pcMic=0;
   if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{pcMic++;return Promise.reject(new Error('no capture expected'));};
   const freqs=new WeakMap(),ramps=new WeakMap(),wires=new WeakMap(),records=new WeakMap();
   const connect=AudioNode.prototype.connect,start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop,set=AudioParam.prototype.setValueAtTime,linear=AudioParam.prototype.linearRampToValueAtTime;
   AudioNode.prototype.connect=function(destination,...args){if(this instanceof OscillatorNode&&destination instanceof GainNode)wires.set(this,destination.gain);return connect.call(this,destination,...args);};
   AudioParam.prototype.setValueAtTime=function(v,t){freqs.set(this,v);return set.call(this,v,t);};
   AudioParam.prototype.linearRampToValueAtTime=function(v,t){if(v>0)ramps.set(this,v);return linear.call(this,v,t);};
   OscillatorNode.prototype.start=function(at){const record={at,hz:freqs.get(this.frequency),amp:ramps.get(wires.get(this)),type:this.type};records.set(this,record);pcAudio.push(record);return start.call(this,at);};
   OscillatorNode.prototype.stop=function(at){const r=records.get(this);if(r&&r.until===undefined)r.until=at;return stop.call(this,at);};
  });
  if(process.env.PULSE_STATIC_QA)await p.goto(url);
  else{await p.goto(base);await p.locator('a[href$="pulse-chamber.html"]').first().click();}
  const canvas=p.locator('#pc-canvas[data-pc-renderer=perspective]');await canvas.waitFor();
  assert.equal(await canvas.getAttribute('data-pc-motion'),'reduced');
  const widths=[];
  for(const width of [1440,950,720,390,320]){
   await p.setViewportSize({width,height:960});await p.waitForTimeout(40);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   assert.ok((await canvas.boundingBox()).width>230);widths.push(width);
  }
  await p.setViewportSize({width:1440,height:960});await canvas.scrollIntoViewIfNeeded();await p.waitForTimeout(70);
  const select=(page,b)=>page.locator('#pc-beat-'+(b+1));
  const transfer=p.locator('#pc-transfer'),check=p.locator('#pc-check'),verdict=p.locator('#pc-verdict');
  assert.ok(await transfer.isDisabled());
  async function point(page,kind,b,j,n){
   return page.evaluate(async({kind,b,j,n})=>{
    const {pulseProject,pulseSizePoint,pulseStrikePoint}=await import('./src/pulse-chamber-scene.js');
    const rect=document.querySelector('#pc-canvas').getBoundingClientRect(),P=pulseProject(Math.round(rect.width),Math.round(rect.height));
    const [x,y]=kind==='size'?pulseSizePoint(P,b,n):pulseStrikePoint(P,b,j,n);return{x:rect.left+x,y:rect.top+y};
   },{kind,b,j,n});
  }
  for(const [b,n]of MODES.guide.groups.entries()){
   const q=await point(p,'size',b,0,n);await p.mouse.click(q.x,q.y);
   assert.equal(await select(p,b).inputValue(),String(n));
  }
  const chosen=await point(p,'accent',2,1,3);await p.mouse.click(chosen.x,chosen.y);
  assert.equal(await p.locator('#pc-accent').inputValue(),'2:1');
  assert.match(await p.locator('#pc-ledger article').nth(2).textContent(),/1\/3 拍（重）/);
  await check.click();assert.equal(await verdict.getAttribute('data-state'),'pass');assert.ok(await transfer.isEnabled());
  async function sound(k,id,extras={}){
   const m=MODES[k],want=pulsePlan(m,m.tempo,extras);
   await p.evaluate(()=>pcAudio=[]);await p.locator('#pc-'+id).click();
   await p.waitForFunction(n=>pcAudio.length===n,want.events.length);
   const actual=await p.evaluate(()=>pcAudio),t=actual[0].at;
   for(const [i,e]of want.events.entries()){
    const got=actual[i];assert.equal(got.type,e.kind==='grid'?'sine':'triangle');near(got.hz,e.hz);near(got.amp,e.amp);
    near(got.at-t,e.at);near(got.until-got.at,e.kind==='grid'?.083:.059);
   }
   await p.locator('#pc-stop').click();return actual;
  }
  const frame=await canvas.evaluate(c=>c.toDataURL());
  const a=await sound('guide','reference',{line:false}),g=await sound('guide','layered');
  assert.equal(a.length,8);assert.equal(g.length,28);assert.equal(await canvas.evaluate(c=>c.toDataURL()),frame);
  if(process.env.PULSE_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-pulse-desktop.png',fullPage:true});
  await transfer.click();
  assert.match(await p.locator('#pc-clock').textContent(),/96 BPM/);
  for(let b=0;b<4;b++)assert.equal(await select(p,b).inputValue(),'1');
  for(const [b,n]of MODES.guide.groups.entries())await select(p,b).selectOption(String(n));
  await p.locator('#pc-accent').selectOption('2:1');await check.click();
  assert.equal(await verdict.getAttribute('data-state'),'retry');assert.match(await verdict.textContent(),/0\/4.*重音位置不符合/);
  for(const [b,n]of MODES.transfer.groups.entries())await select(p,b).selectOption(String(n));
  await p.locator('#pc-accent').selectOption('');await check.click();
  assert.equal(await verdict.getAttribute('data-state'),'retry');assert.match(await verdict.textContent(),/4\/4.*重音位置不符合/);
  await p.locator('#pc-accent').selectOption('0:3');await check.click();assert.equal(await verdict.getAttribute('data-state'),'pass');
  const t=await sound('transfer','layered'),solo=await sound('transfer','line',{grid:false});
  assert.equal(t.length,28);assert.equal(solo.length,20);assert.equal(t.filter(e=>e.amp===.22).length,2);
  const transferBeats=t.filter(e=>e.hz===190);
  near(transferBeats[4].at-transferBeats[3].at,.625);
  assert.equal(await p.evaluate(()=>pcMic),0);
  const mobile=await browser.newPage({viewport:{width:390,height:864},isMobile:true,hasTouch:true,reducedMotion:'reduce'});await mobile.goto(url);
  await mobile.locator('#pc-canvas[data-pc-renderer=perspective]').scrollIntoViewIfNeeded();await mobile.waitForTimeout(65);
  const touch=await point(mobile,'size',0,0,3);await mobile.touchscreen.tap(touch.x,touch.y);
  assert.equal(await select(mobile,0).inputValue(),'3');
  if(process.env.PULSE_SCREENSHOTS)await mobile.screenshot({path:'/tmp/musicgame-pulse-mobile.png',fullPage:true});
  const f=await browser.newPage({viewport:{width:390,height:864},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await f.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});await f.goto(url);assert.ok(await f.locator('#pc-fallback').isVisible());
  await select(f,0).focus();await f.keyboard.press('ArrowDown');assert.equal(await select(f,0).inputValue(),'2');
  for(const [b,n]of MODES.guide.groups.entries())await select(f,b).selectOption(String(n));
  await f.locator('#pc-accent').selectOption('2:1');await f.locator('#pc-check').tap();
  assert.equal(await f.locator('#pc-verdict').getAttribute('data-state'),'pass');assert.deepEqual(errors,[]);
  console.log(JSON.stringify({widths,projectedFourModulePatching:true,projectedAccent:true,realSchedule:{grid:a.length,guide:g.length,transfer:t.length,solo:solo.length,seamSeconds:.625},oldRouteRejected:true,accentIndependent:true,reducedMotionStatic:true,projectedTouch:true,nativeKeyboardTouchNoCanvas:true,micRequests:0,errors}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
