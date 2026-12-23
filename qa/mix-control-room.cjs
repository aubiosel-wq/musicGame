// Native Chromium / WebKit audio and interaction fixture.
const assert=require('node:assert/strict'),{openRoom}=require('./legacy-room-native.cjs');
(async()=>{
 const run=await openRoom('mix-control-room.html',{legacyStatic:Boolean(process.env.MIX_STATIC_QA)});
 const {browser:b,origin,url,errors}=run;
 try{
  const p=await b.newPage({viewport:{width:1440,height:980},reducedMotion:'reduce'});
  await run.watch(p);
  await p.addInitScript(()=>{
   window.mixAudit={};
   const ctor=window.AudioContext;
   window.AudioContext=class extends ctor{
    createBiquadFilter(){return mixAudit.filter=super.createBiquadFilter();}
    createStereoPanner(){return mixAudit.pan=super.createStereoPanner();}
    createDelay(n){return mixAudit.delay=super.createDelay(n);}
   };
  });
  let response,academyEntry=false;
  if(run.static)response=await p.goto(url);
  else{
   assert.equal((await p.goto(origin+'/'))?.status(),200,'Academy root did not load');
   [response]=await Promise.all([
    p.waitForResponse(r=>r.request().isNavigationRequest()&&r.url()===url),
    p.locator('a[href$="mix-control-room.html"]').first().click()
   ]);academyEntry=true;
  }
  const proof=await run.prove(p,response);
  const canvas=p.locator('#mx-canvas[data-mx-renderer=perspective]');await canvas.waitFor({timeout:5000});
  assert.ok(await p.locator('#mx-transfer').isDisabled());
  const widths=[];
  for(const w of [1440,950,720,390,320]){
   await p.setViewportSize({width:w,height:970});await p.waitForTimeout(45);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);
   widths.push(w);
  }
  await p.setViewportSize({width:1440,height:980});
  const position=await canvas.boundingBox();
  const nativeTarget=await p.evaluate(async()=>{
   const {roomCamera}=await import('./src/mix-control-room-scene.js');
   const {ROOMS}=await import('./src/mix-control-room-model.js');
   const r=document.querySelector('#mx-canvas').getBoundingClientRect();
   return roomCamera(ROOMS.practice,Math.round(r.width),Math.round(r.height)).point([5,.16,3.5]);
  });
  const xBefore=await p.locator('#mx-mx').inputValue();
  await p.mouse.click(position.x+nativeTarget[0],position.y+nativeTarget[1]);
  assert.notEqual(await p.locator('#mx-mx').inputValue(),xBefore);
  async function settings({source,mic,gain,cutoff,pan}){
   for(const [name,v] of Object.entries({sx:source[0],sz:source[1],mx:mic[0],mz:mic[1],gain,cutoff,pan}))await p.locator('#mx-'+name).fill(String(v));
  }
  const practice={source:[2,3],mic:[3,3],gain:3,cutoff:113,pan:0};
  await settings(practice);
  await p.locator('#mx-play').click();
  await p.waitForFunction(()=>document.querySelector('#mx-eq-label').textContent.includes('数字'));
  await p.waitForFunction(()=>document.querySelector('#mx-meter').value>.001);
  const graph=await p.evaluate(()=>({q:mixAudit.filter.Q.value,delay:mixAudit.delay.delayTime.value,type:mixAudit.filter.type,pan:mixAudit.pan.pan.value}));
  assert.ok(Math.abs(graph.q+3.0103)<.001);assert.equal(graph.type,'highpass');assert.ok(graph.delay>.014&&graph.delay<.016);assert.equal(graph.pan,0);
  const realLow=parseFloat((await p.locator('#mx-low').textContent()).replace('−','-'));
  assert.ok(Math.abs(realLow-(-12.746))<.2);
  await p.locator('#mx-gain').fill('15');await p.locator('#mx-pan').fill('0.4');
  await p.waitForFunction(()=>mixAudit.pan.pan.value>.38);
  const bSample=await p.waitForFunction(()=>{const m=document.querySelector('#mx-meter'),v=m.value;
   return m.dataset.meterState==='ready'&&m.dataset.meterChain==='B'&&v>.69?v:false;
  },null,{timeout:9000});
  const B=await bSample.jsonValue();await bSample.dispose();
  await p.locator('[data-chain=A]').click();
  const aSample=await p.waitForFunction(()=>{const m=document.querySelector('#mx-meter'),v=m.value;
   return m.dataset.meterState==='ready'&&m.dataset.meterChain==='A'&&v>.025?v:false;
  },null,{timeout:9000});
  const A=await aSample.jsonValue();await aSample.dispose();
  // A (unity audition) cannot exceed the normalized source times the sum of
  // the modeled direct and reflected gains, plus a small settling tolerance.
  assert.ok(A<.1751&&B>A*1.7,JSON.stringify({A,B}));
  await settings(practice);await p.locator('[data-chain=B]').click();await p.locator('#mx-grade').click();
  assert.equal(await p.locator('#mx-result').getAttribute('data-state'),'pass');
  if(process.env.MIX_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-mix-desktop.png',fullPage:true});
  await p.locator('#mx-transfer').click();
  assert.ok(await p.locator('#mx-hint').isHidden());assert.equal(await p.locator('#mx-play').getAttribute('aria-pressed'),'false');
  await p.locator('#mx-grade').click();assert.equal(await p.locator('#mx-result').getAttribute('data-state'),'retry');
  await settings({source:[2,4],mic:[3,4],gain:1,cutoff:124,pan:.4});
  await p.locator('#mx-grade').click();assert.equal(await p.locator('#mx-result').getAttribute('data-state'),'pass');
  await p.setViewportSize({width:320,height:900});
  if(process.env.MIX_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-mix-mobile.png',fullPage:true});
  const fallback=await b.newPage();
  await run.watch(fallback);await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await run.prove(fallback,await fallback.goto(url));assert.ok(await fallback.locator('#mx-fallback').isVisible());
  const gain=fallback.locator('#mx-gain');await gain.focus();const prior=Number(await gain.inputValue());await fallback.keyboard.press('ArrowRight');
  assert.equal(Number(await gain.inputValue()),prior+.5);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({...proof,academyEntry,widths,sceneMovesAudioPosition:true,A,B,digitalFilterAndDelay:graph,realLow,practiceAndNewRoomPass:true,transferNoCoach:true,keyboardAndCanvasFallback:true,errors}));
 }finally{await run.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
