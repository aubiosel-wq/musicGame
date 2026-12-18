// Optional Chromium integration. Set ORCHESTRATION_STATIC_QA=1 to use a temporary static server before route registration.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),{chromium}=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4247);
const base='http://127.0.0.1:'+port,url=base+'/orchestration-desk.html';
const server=process.env.ORCHESTRATION_STATIC_QA?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'}):
 spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let b;
 try{
  let ready=false;for(let i=0;i<55;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}
  assert.ok(ready,'Orchestration route not served');
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await b.newPage({viewport:{width:1440,height:980},reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await p.addInitScript(()=>{
   window.odAudit={voice:[],wave:[],ramp:[]};
   const set=AudioParam.prototype.setValueAtTime,known=new WeakMap();
   AudioParam.prototype.setValueAtTime=function(v,t){known.set(this,v);return set.call(this,v,t);};
   const nodeStart=OscillatorNode.prototype.start,nodeWave=OscillatorNode.prototype.setPeriodicWave;
   OscillatorNode.prototype.start=function(t){odAudit.voice.push({at:t,hz:known.get(this.frequency)});return nodeStart.call(this,t);};
   OscillatorNode.prototype.setPeriodicWave=function(w){odAudit.wave.push(this);return nodeWave.call(this,w);};
   const ramp=AudioParam.prototype.linearRampToValueAtTime;
   AudioParam.prototype.linearRampToValueAtTime=function(v,t){odAudit.ramp.push([v,t]);return ramp.call(this,v,t);};
  });
  if(process.env.ORCHESTRATION_STATIC_QA)await p.goto(url);else{await p.goto(base);await p.locator('a[href$="orchestration-desk.html"]').first().click();}
  const canvas=p.locator('#od-canvas[data-od-renderer=ready]');
  await canvas.waitFor({timeout:5000});assert.equal(await canvas.getAttribute('data-od-motion'),'reduced');
  const widths=[];
  for(const w of [1440,950,720,390,320]){
   await p.setViewportSize({width:w,height:980});await p.waitForTimeout(42);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);widths.push(w);
  }
  await p.setViewportSize({width:1440,height:980});await p.waitForTimeout(45);
  await p.locator('#od-submit').click();
  for(const code of ['range','connected','separation','clarity','written','hold'])assert.ok(await p.locator('#od-issues [data-code='+code+']').count(),code);
  const project=async id=>p.evaluate(async(id)=>{
   const {orchestrationProject,deskSeatPoint}=await import('./src/orchestration-desk-scene.js');
   const r=document.querySelector('#od-canvas').getBoundingClientRect();
   const [x,y]=deskSeatPoint(orchestrationProject(Math.round(r.width),Math.round(r.height)),id);return{x,y};
  },id);
  await canvas.click({position:await project('clarinet')});assert.equal(await p.locator('#od-instrument').inputValue(),'clarinet');
  assert.match(await p.locator('#od-guide-hint').textContent(),/向上移大二度/);
  const change=async(role,inst,art,dyn,written,oct='0')=>{
   await p.locator('[data-od-role='+role+']').click();await p.locator('#od-instrument').selectOption(inst);
   await p.locator('#od-register').selectOption(oct);await p.locator('#od-articulation').selectOption(art);
   await p.locator('#od-dynamic').selectOption(dyn);if(written!==null)await p.locator('#od-written').selectOption(String(written));
  };
  await change('lead','clarinet','legato','mf',71);
  await change('answer','viola','staccato','p',60);
  await change('floor','bassoon','tenuto','p',45);
  await p.locator('#od-submit').click();assert.equal(await p.locator('#od-status').getAttribute('data-state'),'pass');
  await p.locator('[data-od-role=lead]').click();
  assert.match(await p.locator('#od-ledger').textContent(),/A4 → B4/);
  await p.locator('#od-solo').selectOption('lead');await p.locator('#od-listen-b').click();
  await p.waitForFunction(()=>odAudit.voice.length===7);
  const trace=await p.evaluate(()=>({voice:odAudit.voice,waves:odAudit.wave.length,ramp:odAudit.ramp}));
  assert.equal(trace.voice[0].hz,440);assert.equal(trace.waves,7);assert.equal(trace.ramp.length,21);
  assert.ok(Math.abs(trace.voice[1].at-trace.voice[0].at-60/76)<1e-5);
  assert.ok(trace.ramp[1][1]-trace.voice[0].at>.8);
  await p.locator('#od-stop').click();await p.locator('#od-pin').click();
  await p.locator('#od-articulation').selectOption('staccato');
  await p.evaluate(()=>{odAudit.voice=[];odAudit.ramp=[];});
  await p.locator('#od-listen-a').click();await p.waitForFunction(()=>odAudit.ramp.length===21);
  const holdA=await p.evaluate(()=>odAudit.ramp[1][1]-odAudit.voice[0].at);
  await p.locator('#od-stop').click();
  await p.evaluate(()=>{odAudit.voice=[];odAudit.ramp=[];});
  await p.locator('#od-listen-b').click();await p.waitForFunction(()=>odAudit.ramp.length===21);
  const holdB=await p.evaluate(()=>odAudit.ramp[1][1]-odAudit.voice[0].at);
  assert.ok(holdA>.8&&holdB<.38&&holdA>2*holdB);
  await p.locator('#od-stop').click();
  if(process.env.ORCHESTRATION_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-orchestration-desktop.png',fullPage:true});
  await p.locator('#od-transfer').click();assert.ok(await p.locator('#od-guide-hint').isHidden());assert.match(await p.locator('#od-brief-code').textContent(),/104 BPM/);
  assert.doesNotMatch(await p.locator('#od-ledger').textContent(),/→/);
  await change('lead','viola','staccato','f',74);
  await change('answer','horn','tenuto','p',65);  // explicitly incorrect: F4 is sounding, not written
  await change('floor','bassoon','staccato','p',46);
  await p.locator('#od-submit').click();
  assert.equal(await p.locator('#od-issues li').count(),1);assert.equal(await p.locator('#od-issues li').getAttribute('data-code'),'written');
  await change('answer','horn','tenuto','p',72);await p.locator('#od-submit').click();assert.equal(await p.locator('#od-status').getAttribute('data-state'),'pass');
  assert.match(await p.locator('#od-ledger').textContent(),/F4 → C5/);
  await p.locator('#od-solo').selectOption('all');await p.evaluate(()=>{odAudit.voice=[];odAudit.ramp=[];});
  await p.locator('#od-listen-b').click();await p.waitForFunction(()=>odAudit.voice.length===20);
  const all=await p.evaluate(()=>odAudit.voice);
  assert.ok(Math.abs(all[1].at-all[0].at-.5*60/104)<1e-5);
  assert.match(await p.locator('#od-deck-live').textContent(),/B · 合奏/);
  await p.locator('#od-stop').click();
  await p.setViewportSize({width:320,height:900});
  if(process.env.ORCHESTRATION_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-orchestration-mobile.png',fullPage:true});
  const f=await b.newPage({viewport:{width:390,height:850},hasTouch:true,isMobile:true});
  await f.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await f.goto(url);assert.ok(await f.locator('#od-fallback').isVisible());assert.ok(await f.locator('#od-canvas').isHidden());
  await f.locator('#od-instrument').focus();await f.keyboard.press('ArrowDown');assert.notEqual(await f.locator('#od-instrument').inputValue(),'horn');
  await f.locator('#od-submit').tap();assert.equal(await f.locator('#od-status').getAttribute('data-state'),'fail');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({widths,projectionDraftAssignment:true,guidePass:true,differentTempo:104,transferWrittenErrorAndPass:true,audioScheduledSolo:7,audioScheduledTutti:20,concertA440:true,abHoldSeconds:[holdA,holdB],reducedMotion:true,keyboardTouchCanvasFallback:true,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
