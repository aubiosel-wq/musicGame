// Optional Chromium integration. Set RESONANCE_STATIC_QA=1 prior to route registration.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4280);
const base='http://127.0.0.1:'+port,url=base+'/resonance-forge.html';
const server=process.env.RESONANCE_STATIC_QA?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'}):
 spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let b;
 try{
  let ready=false;for(let i=0;i<55;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}
  assert.ok(ready,'Resonance Forge route not served');
  const {QUALITIES,newTrialSet,hertz}=await import(pathToFileURL(resolve(root,'src/resonance-forge-model.js')));
  const deck=newTrialSet(125);
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await b.newPage({viewport:{width:1440,height:965},reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await p.addInitScript(()=>{
   crypto.getRandomValues=a=>{a.fill(125);return a;};
   window.rfOsc=[];window.rfMic=0;
   if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{rfMic++;return Promise.reject(new Error('unexpected capture'));};
   const frequency=new WeakMap(),osc=new WeakMap(),waves=new WeakMap(),shape=new WeakMap();
   const set=AudioParam.prototype.setValueAtTime,start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop,assign=OscillatorNode.prototype.setPeriodicWave,wave=BaseAudioContext.prototype.createPeriodicWave;
   BaseAudioContext.prototype.createPeriodicWave=function(a,b,...args){const w=wave.call(this,a,b,...args);waves.set(w,[...b]);return w;};
   OscillatorNode.prototype.setPeriodicWave=function(w){shape.set(this,waves.get(w));return assign.call(this,w);};
   AudioParam.prototype.setValueAtTime=function(v,t){frequency.set(this,v);return set.call(this,v,t);};
   OscillatorNode.prototype.start=function(t){const data={at:t,hz:frequency.get(this.frequency),shape:shape.get(this),end:null};osc.set(this,data);rfOsc.push(data);return start.call(this,t);};
   OscillatorNode.prototype.stop=function(t){const n=osc.get(this);if(n&&n.end===null)n.end=t;return stop.call(this,t);};
  });
  if(process.env.RESONANCE_STATIC_QA)await p.goto(url);else{await p.goto(base);await p.locator('a[href$="resonance-forge.html"]').first().click();}
  const canvas=p.locator('#rf-canvas[data-rf-renderer=perspective]');await canvas.waitFor({timeout:5000});
  assert.equal(await canvas.getAttribute('data-rf-motion'),'reduced');
  const widths=[];
  for(const w of [1440,950,720,390,320]){
   await p.setViewportSize({width:w,height:965});await p.waitForTimeout(40);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);widths.push(w);
  }
  await p.setViewportSize({width:1440,height:965});await p.waitForTimeout(45);
  const point=async(i,k)=>p.evaluate(async({i,k})=>{
   const {forgeProject,forgeHandlePoint}=await import('./src/resonance-forge-scene.js');
   const q=document.querySelector('#rf-canvas').getBoundingClientRect(),P=forgeProject(Math.round(q.width),Math.round(q.height));
   const [x,y]=forgeHandlePoint(P,i,k);return {x:q.left+x,y:q.top+y};
  },{i,k});
  async function drag(i,start,end){
   const from=await point(i,start),to=await point(i,end);
   await p.mouse.move(from.x,from.y);await p.mouse.down();await p.mouse.move(to.x,to.y,{steps:14});await p.mouse.up();
  }
  await p.locator('#rf-goal').selectOption('augmented');
  await drag(1,3,4);assert.equal(await p.locator('#rf-middle').inputValue(),'4');
  await drag(2,7,8);assert.equal(await p.locator('#rf-high').inputValue(),'8');
  await p.locator('#rf-check-build').click();assert.equal(await p.locator('#rf-build-status').getAttribute('data-state'),'pass');
  await p.locator('#rf-single').click();await p.waitForFunction(()=>rfOsc.length===1);
  assert.ok(Math.abs(await p.evaluate(()=>rfOsc[0].hz)-hertz(56))<1e-5);await p.locator('#rf-stop').click();
  if(process.env.RESONANCE_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-resonance-desktop.png',fullPage:true});
  await p.locator('#rf-test').click();assert.equal(await canvas.getAttribute('data-rf-phase'),'blind');
  assert.ok(await p.locator('#rf-construction').isHidden());assert.ok(await p.locator('#rf-review').isHidden());
  assert.ok(await p.locator('[data-quality=major]').isDisabled());assert.equal(await canvas.getAttribute('aria-hidden'),'true');
  const neutral=await canvas.evaluate(c=>c.toDataURL()),chosen=[];
  for(const [i,t] of deck.entries()){
   await p.evaluate(()=>rfOsc=[]);await p.locator('#rf-blind-play').click();await p.waitForFunction(()=>rfOsc.length===3);
   const raw=await p.evaluate(()=>rfOsc);
   for(const [j,n]of raw.entries()){
    assert.ok(Math.abs(n.hz-hertz(t.pitches[j]))<1e-4);
    assert.ok(Math.abs(n.at-raw[0].at)<1e-6);assert.ok(Math.abs(n.end-n.at-1.19)<1e-6);
   }
   assert.equal(await canvas.evaluate(c=>c.toDataURL()),neutral);
   assert.equal(await p.locator('#rf-explain').textContent(),'');
   await p.waitForFunction(()=>!document.querySelector('[data-quality=major]').disabled,{},{timeout:2600});
   const response=i===0?QUALITIES.find(q=>q!==t.quality):t.quality;chosen.push(response);
   await p.locator('[data-quality='+response+']').click();
   if(i<11)assert.ok(await p.locator('#rf-review').isHidden());
  }
  assert.match(await p.locator('#rf-result').textContent(),/11\/12/);
  assert.equal(await p.locator('#rf-subtotals li').count(),4);
  const aug=deck.findIndex(n=>n.quality==='augmented');
  await p.locator('#rf-review-trial').selectOption(String(aug));assert.match(await p.locator('#rf-explain').textContent(),/对称.*不把它当唯一根音/);
  await p.evaluate(()=>rfOsc=[]);await p.locator('#rf-review-b').click();await p.waitForFunction(()=>rfOsc.length===3);
  assert.ok(Math.abs(await p.evaluate(()=>rfOsc[2].at-rfOsc[0].at)-.492)<1e-6);
  await p.locator('#rf-review-stop').click();
  assert.equal(await p.evaluate(()=>rfMic),0);
  await p.setViewportSize({width:320,height:890});
  if(process.env.RESONANCE_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-resonance-mobile.png',fullPage:true});
  const f=await b.newPage({viewport:{width:390,height:850},isMobile:true,hasTouch:true});
  await f.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await f.goto(url);assert.ok(await f.locator('#rf-fallback').isVisible());
  await f.locator('#rf-middle').focus();await f.keyboard.press('ArrowDown');assert.equal(await f.locator('#rf-middle').inputValue(),'4');
  await f.locator('#rf-check-build').tap();assert.equal(await f.locator('#rf-build-status').getAttribute('data-state'),'pass');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({widths,projectedTwoVoiceTransform:true,actualIsolatedVoice:true,balancedBlindTriadsInWebAudio:12,neutralPixelSnapshot:true,noFeedbackBeforeSealedSet:true,scorePreserved:'11/12',audibleReviewArpeggio:true,augmentedRootNotInferred:true,keyboardTouchFallback:true,micRequests:0,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
