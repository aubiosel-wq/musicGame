// Chromium integration. Set INTERPRETATION_STATIC_QA=1 before route registration.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),{readFile}=require('node:fs/promises'),{chromium}=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4256);
const base='http://127.0.0.1:'+port,url=base+'/interpretation-studio.html';
const server=process.env.INTERPRETATION_STATIC_QA?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'}):
 spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let b;
 try{
  let ready=false;for(let i=0;i<55;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}
  assert.ok(ready,'Interpretation route not served');
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await b.newPage({viewport:{width:1440,height:980},reducedMotion:'reduce',acceptDownloads:true});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await p.addInitScript(()=>{
   window.isProbe={notes:[],gain:[]};const f=new WeakMap(),records=new WeakMap();
   const set=AudioParam.prototype.setValueAtTime,start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
   AudioParam.prototype.setValueAtTime=function(v,t){f.set(this,v);return set.call(this,v,t);};
   OscillatorNode.prototype.start=function(t){
    const rec={at:t,hz:f.get(this.frequency),end:null};records.set(this,rec);isProbe.notes.push(rec);return start.call(this,t);
   };
   OscillatorNode.prototype.stop=function(t){const rec=records.get(this);if(rec&&rec.end===null)rec.end=t;return stop.call(this,t);};
   for(const k of ['linearRampToValueAtTime','exponentialRampToValueAtTime']){
    const raw=AudioParam.prototype[k];AudioParam.prototype[k]=function(v,t){isProbe.gain.push({k,v,t});return raw.call(this,v,t);};
   }
  });
  if(process.env.INTERPRETATION_STATIC_QA)await p.goto(url);else{await p.goto(base);await p.locator('a[href$="interpretation-studio.html"]').first().click();}
  const canvas=p.locator('#is-canvas[data-is-renderer=perspective]');await canvas.waitFor({timeout:5000});
  assert.equal(await canvas.getAttribute('data-is-motion'),'reduced');
  const widths=[];
  for(const w of [1440,950,720,390,320]){
   await p.setViewportSize({width:w,height:980});await p.waitForTimeout(44);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);widths.push(w);
  }
  await p.setViewportSize({width:1440,height:980});await p.waitForTimeout(50);
  const point=async i=>p.evaluate(async i=>{
   const {interpretationProject,regionPoint}=await import('./src/interpretation-studio-scene.js');
   const r=document.querySelector('#is-canvas').getBoundingClientRect(),P=interpretationProject(Math.round(r.width),Math.round(r.height));
   const [x,y]=regionPoint(P,i);return{x,y};
  },i);
  await canvas.click({position:await point(1)});assert.equal(await p.locator('[data-region="1"]').getAttribute('aria-pressed'),'true');
  const clearProbe=()=>p.evaluate(()=>{isProbe.notes=[];isProbe.gain=[];});
  const take=async side=>{
   await clearProbe();await p.locator('#is-play-'+side).click();await p.waitForFunction(()=>isProbe.notes.length===24);
   const trace=await p.evaluate(()=>isProbe);await p.locator('#is-stop').click();return trace;
  };
  const a=await take('a'),bb=await take('b');
  assert.equal(a.gain.length,72);assert.equal(bb.gain.length,72);
  const round=x=>Math.round(x*1e7)/1e7;
  const acoustic=tr=>tr.notes.map((n,i)=>[n.hz,round(n.end-n.at),...tr.gain.slice(i*3,i*3+3).flatMap(g=>[g.k,g.v,round(g.t-n.at)])]);
  assert.deepEqual(acoustic(a),acoustic(bb));
  const moved=a.notes.map((n,i)=>round((bb.notes[i].at-bb.notes[0].at)-(n.at-a.notes[0].at)));
  assert.ok(moved.some(n=>Math.abs(n)>.1));assert.equal(moved.at(-1),0);
  const enter=async(labels,total)=>{
   for(const [i,ans]of labels.entries())await p.locator('#is-region-'+i).selectOption(ans);
   await p.locator('#is-total').selectOption(total);
  };
  await enter(['compress','expand','compress','same'],'same');await p.locator('#is-grade').click();
  assert.equal(await p.locator('#is-status').getAttribute('data-state'),'pass');
  if(process.env.INTERPRETATION_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-interpretation-desktop.png',fullPage:true});
  await p.locator('#is-transfer').click();assert.equal(await canvas.getAttribute('data-is-phase'),'neutral');
  assert.ok(await p.locator('#is-audit').isHidden());assert.equal(await p.locator('#is-audit-rows').textContent(),'');
  await p.locator('#is-play-a').click();await p.locator('#is-stop').click();await p.locator('#is-grade').click();
  assert.match(await p.locator('#is-status').textContent(),/先完整听完/);
  await canvas.click({position:await point(1)});await clearProbe();await p.locator('#is-zoom').click();
  await p.waitForFunction(()=>isProbe.notes.filter(x=>x.hz>950).length===4);
  const boundaries=await p.evaluate(()=>isProbe.notes.filter(x=>x.hz>950).map(x=>x.at));
  assert.equal(round(boundaries[1]-boundaries[0]),1.60);assert.equal(round(boundaries[3]-boundaries[2]),1.85);
  await p.locator('#is-stop').click();await p.locator('#is-play-a').click();
  assert.equal(await canvas.getAttribute('data-is-phase'),'neutral');
  await enter(['expand','expand','compress','compress'],'same');
  await p.waitForFunction(()=>document.querySelector('#is-audio-status').textContent==='完整 A · 已听完。',{},{timeout:10000});
  await p.locator('#is-play-b').click();await p.waitForFunction(()=>document.querySelector('#is-audio-status').textContent==='完整 B · 已听完。',{},{timeout:10000});
  await p.locator('#is-grade').click();assert.match(await p.locator('#is-report').textContent(),/3\/4.*首答/);assert.ok(await p.locator('#is-audit').isHidden());
  await p.locator('#is-reveal').click();assert.ok(await p.locator('#is-audit').isVisible());
  assert.match(await p.locator('#is-audit-rows').textContent(),/Δ \+250 ms/);
  await p.locator('#is-region-0').selectOption('same');await p.locator('#is-grade').click();
  assert.equal(await p.locator('#is-status').getAttribute('data-state'),'pass');assert.match(await p.locator('#is-report').textContent(),/首答：3\/4/);
  for(const [id,kind] of [['csv','csv'],['midi-a','mid'],['midi-b','mid']]){
   const pending=p.waitForEvent('download');await p.locator('#is-'+id).click();const d=await pending;
   assert.ok(d.suggestedFilename().endsWith('.'+kind));const buf=await readFile(await d.path());
   if(kind==='csv')assert.match(buf.toString(),/fixed_web_gate_ms/);else assert.equal(buf.toString('ascii',0,4),'MThd');
  }
  await p.setViewportSize({width:320,height:900});
  if(process.env.INTERPRETATION_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-interpretation-mobile.png',fullPage:true});
  const f=await b.newPage({viewport:{width:390,height:850},isMobile:true,hasTouch:true});
  await f.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await f.goto(url);assert.ok(await f.locator('#is-fallback').isVisible());
  await f.locator('[data-region="2"]').tap();assert.match(await f.locator('#is-view').textContent(),/第 3 小节/);
  await f.locator('#is-region-2').focus();await f.keyboard.press('ArrowDown');assert.notEqual(await f.locator('#is-region-2').inputValue(),'');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({widths,actualProjectedClick:true,fixedEnvelopeOscillators:a.notes.length,peakAndGateMatched:true,actualRegionSeconds:[1.60,1.85],neutralTransferAndFullPlaybackGate:true,preservedWrongFirst:true,csvAndBothMidiDownloaded:true,reducedMotion:true,touchAndKeyboardNoCanvas:true,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
