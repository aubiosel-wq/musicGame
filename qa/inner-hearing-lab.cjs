// Optional Chromium integration. Set INNER_HEARING_STATIC_QA=1 before route registration.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),{chromium}=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4259);
const base='http://127.0.0.1:'+port,url=base+'/inner-hearing-lab.html';
const server=process.env.INNER_HEARING_STATIC_QA?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'}):
 spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let b;
 try{
  let ready=false;for(let i=0;i<55;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}
  assert.ok(ready,'Inner-hearing route not served');
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await b.newPage({viewport:{width:1440,height:980},reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await p.addInitScript(()=>{
   window.hearTrace=[];window.micProbe=0;window.hearClock=null;
   if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{micProbe++;return Promise.reject(new Error('no capture expected'));};
   const old=window.AudioContext;
   window.AudioContext=class extends old{constructor(...args){super(...args);window.hearClock=this;}};
   const f=new WeakMap(),events=new WeakMap();
   const set=AudioParam.prototype.setValueAtTime,start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
   AudioParam.prototype.setValueAtTime=function(v,t){f.set(this,v);return set.call(this,v,t);};
   OscillatorNode.prototype.start=function(t){const row={at:t,hz:f.get(this.frequency),end:null};hearTrace.push(row);events.set(this,row);return start.call(this,t);};
   OscillatorNode.prototype.stop=function(t){const row=events.get(this);if(row&&row.end===null)row.end=t;return stop.call(this,t);};
  });
  if(process.env.INNER_HEARING_STATIC_QA)await p.goto(url);else{await p.goto(base);await p.locator('a[href$="inner-hearing-lab.html"]').first().click();}
  const canvas=p.locator('#ih-canvas[data-ih-renderer=perspective]');await canvas.waitFor({timeout:5000});
  assert.equal(await canvas.getAttribute('data-ih-reduced'),'yes');
  const widths=[];
  for(const w of [1440,950,720,390,320]){
   await p.setViewportSize({width:w,height:980});await p.waitForTimeout(42);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);widths.push(w);
  }
  await p.setViewportSize({width:1440,height:980});await p.waitForTimeout(45);
  const point=async id=>p.evaluate(async id=>{
   const {hearingProject,hearingPodPoint}=await import('./src/inner-hearing-lab-scene.js');
   const rect=document.querySelector('#ih-canvas').getBoundingClientRect();
   const [x,y]=hearingPodPoint(hearingProject(Math.round(rect.width),Math.round(rect.height)),id);return{x,y};
  },id);
  await canvas.click({position:await point('tonic')});await p.waitForFunction(()=>hearTrace.length===1);
  assert.match(await p.locator('#ih-audio').textContent(),/正在试听：主音参考/);
  await p.locator('#ih-stop').click();await p.evaluate(()=>hearTrace=[]);
  await p.locator('#ih-motif').click();await p.waitForFunction(()=>hearTrace.length===4);
  await p.locator('#ih-stop').click();await p.evaluate(()=>hearTrace=[]);
  await p.locator('#ih-grade').click();assert.match(await p.locator('#ih-status').textContent(),/先完整听完/);
  await p.locator('#ih-cue').click();await p.waitForFunction(()=>hearTrace.length===26);
  const enter=async pitches=>{for(const [i,pitch]of pitches.entries())await p.locator('#ih-note-'+(i+1)).selectOption(String(pitch));};
  const traceA=await p.evaluate(()=>hearTrace);
  function verifyGap(trace,bpm,targets){
   const at=trace[0].at,from=at+9*60/bpm,to=at+12*60/bpm;
   assert.ok(trace.every(e=>e.at>=to-1e-6||e.end<=from+1e-6));
   assert.ok(trace.every(e=>targets.every(n=>Math.abs(440*2**((n-69)/12)-e.hz)>.0001)));
   return [from,to];
  }
  verifyGap(traceA,90,[76,78,81]);
  await enter([76,78,81]);
  await p.waitForFunction(()=>document.querySelector('#ih-audio').textContent.includes('已听完'),{},{timeout:13000});
  await p.locator('#ih-grade').click();assert.equal(await p.locator('#ih-status').getAttribute('data-state'),'pass');
  if(process.env.INNER_HEARING_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-inner-hearing-desktop.png',fullPage:true});
  await p.locator('#ih-transfer').click();
  assert.match(await p.locator('#ih-code').textContent(),/F 大调/);assert.match(await p.locator('#ih-rule').textContent(),/第四、第三、第二、第一/);
  assert.ok(await p.locator('#ih-motif').isDisabled());assert.ok(await p.locator('#ih-review').isHidden());
  await p.locator('#ih-cue').click();await p.locator('#ih-stop').click();
  await p.locator('#ih-grade').click();assert.match(await p.locator('#ih-status').textContent(),/完整听完/);
  await p.evaluate(()=>hearTrace=[]);
  await p.locator('#ih-cue').click();await p.waitForFunction(()=>hearTrace.length===32);
  const traceB=await p.evaluate(()=>hearTrace);
  const [inGap]=verifyGap(traceB,106,[74,77,72]);
  const before=await canvas.evaluate(c=>c.toDataURL());
  const beforeText=await p.locator('#ih-audio').textContent();
  await enter([62,77,72]);
  await p.waitForFunction(from=>hearClock.currentTime>from+.28,inGap,{timeout:10000});
  assert.equal(await canvas.evaluate(c=>c.toDataURL()),before);assert.equal(await p.locator('#ih-audio').textContent(),beforeText);
  await p.waitForFunction(()=>document.querySelector('#ih-audio').textContent.includes('已听完'),{},{timeout:10000});
  assert.ok(await p.locator('#ih-cue').isDisabled());
  await p.locator('#ih-grade').click();assert.match(await p.locator('#ih-result').textContent(),/2\/3.*首次/);
  assert.ok(await p.locator('#ih-review').isHidden());assert.equal(await p.locator('#ih-attested').textContent(),'');
  assert.ok(await p.locator('#ih-cue').isEnabled());assert.ok(await p.locator('#ih-motif').isEnabled());
  await p.locator('#ih-unlock').click();assert.match(await p.locator('#ih-attested').textContent(),/D5、F5、C5/);
  await p.evaluate(()=>hearTrace=[]);await p.locator('#ih-model').click();await p.waitForFunction(()=>hearTrace.length===35);
  const current=await p.evaluate(()=>hearTrace),offset=current[0].at;
  const filled=current.filter(x=>x.at>=offset+9*60/106-1e-6&&x.at<offset+12*60/106-1e-6);
  const pitches=filled.map(x=>Math.round(69+12*Math.log2(x.hz/440)));
  assert.deepEqual(pitches,[74,77,72]);await p.locator('#ih-stop').click();
  await enter(pitches);await p.locator('#ih-grade').click();
  assert.equal(await p.locator('#ih-status').getAttribute('data-state'),'pass');assert.match(await p.locator('#ih-result').textContent(),/首答 2\/3/);
  assert.equal(await p.evaluate(()=>micProbe),0);
  await p.setViewportSize({width:320,height:900});
  if(process.env.INNER_HEARING_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-inner-hearing-mobile.png',fullPage:true});
  const f=await b.newPage({viewport:{width:390,height:850},isMobile:true,hasTouch:true});
  await f.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await f.goto(url);assert.ok(await f.locator('#ih-fallback').isVisible());
  await f.locator('#ih-tonic').tap();assert.match(await f.locator('#ih-audio').textContent(),/主音参考/);
  await f.locator('#ih-note-1').focus();await f.keyboard.press('ArrowDown');assert.notEqual(await f.locator('#ih-note-1').inputValue(),'');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({widths,projectedReference:true,guideCueOscillators:26,transferCueOscillators:32,trueSilentGap:true,identicalCanvasAndLiveTextDuringSilence:true,reviewInsertedPitches:pitches,firstWrongOctavePreserved:true,interactiveFallback:true,micRequests:0,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
