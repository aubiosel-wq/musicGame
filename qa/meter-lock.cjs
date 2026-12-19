// Chromium timing integration: audio runs on its real Web Audio clock; exact grading events use injected browser timestamp pairs.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4262);
const base='http://127.0.0.1:'+port,url=base+'/meter-lock.html';
const server=process.env.METER_LOCK_STATIC_QA?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'}):
 spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let b;
 try{
  let ready=false;for(let i=0;i<55;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}
  assert.ok(ready,'Meter lock route not served');
  const {SCENARIOS,regroup,scoredAudio}=await import(pathToFileURL(resolve(root,'src/meter-lock-model.js')));
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await b.newPage({viewport:{width:1440,height:980},hasTouch:true,reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  const probe=()=>{
   window.mlOsc=[];window.mlClock=null;window.mlSample=null;
   const original=window.AudioContext;
   window.AudioContext=class extends original {constructor(...args){super(...args);window.mlClock=this;}};
   const f=new WeakMap(),live=new WeakMap(),set=AudioParam.prototype.setValueAtTime,start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
   AudioParam.prototype.setValueAtTime=function(v,t){f.set(this,v);return set.call(this,v,t);};
   OscillatorNode.prototype.start=function(t){const rec={at:t,pitch:f.get(this.frequency),end:null};live.set(this,rec);mlOsc.push(rec);return start.call(this,t);};
   OscillatorNode.prototype.stop=function(t){const rec=live.get(this);if(rec&&rec.end===null)rec.end=t;return stop.call(this,t);};
   const stamp=original.prototype.getOutputTimestamp;
   original.prototype.getOutputTimestamp=function(){return window.mlSample!==null?{contextTime:window.mlSample,performanceTime:performance.now()}:stamp.call(this);};
  };
  await p.addInitScript(probe);
  if(process.env.METER_LOCK_STATIC_QA)await p.goto(url);else{await p.goto(base);await p.locator('a[href$="meter-lock.html"]').first().click();}
  const canvas=p.locator('#ml-canvas[data-ml-renderer=perspective]');await canvas.waitFor({timeout:5000});assert.equal(await canvas.getAttribute('data-ml-motion'),'reduced');
  const widths=[];
  for(const w of [1440,950,720,390,320]){
   await p.setViewportSize({width:w,height:980});await p.waitForTimeout(40);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);widths.push(w);
  }
  await p.setViewportSize({width:1440,height:980});await p.waitForTimeout(42);
  const point=async split=>p.evaluate(async split=>{
   const {meterLockProject,meterSocketPoint,meterHandlePoint}=await import('./src/meter-lock-scene.js');
   const b=document.querySelector('#ml-canvas').getBoundingClientRect(),P=meterLockProject(Math.round(b.width),Math.round(b.height));
   const [x,y]=split?meterSocketPoint(P,split):meterHandlePoint(P);return{x,y};
  },split);
  await p.locator('#ml-start').click();assert.match(await p.locator('#ml-status').textContent(),/须先装好/);
  await canvas.click({position:await point(3)});assert.equal(await p.locator('#ml-split-3').getAttribute('aria-pressed'),'true');
  const start=async mode=>{
   const s=SCENARIOS[mode],m=regroup(s,s.after),expected=scoredAudio(s).events;
   await p.evaluate(()=>mlOsc=[]);await p.locator('#ml-start').click();
   await p.waitForFunction(()=>document.querySelector('#ml-hit').getAttribute('aria-disabled')==='false');
   const started=await p.evaluate(()=>mlOsc),t0=started[0].at;
   assert.equal(started.length,35);assert.equal(expected.length,started.length);
   for(const [i,e]of started.entries()){
    assert.ok(Math.abs(e.at-t0-expected[i].at)<1e-7);assert.equal(e.pitch,expected[i].pitch);
   }
   for(const t of m.targets)assert.ok(started.every(e=>e.end<t0+t.seconds-s.window||e.at>t0+t.seconds+s.window));
   assert.equal(started.some(e=>e.pitch===938),false);
   return {t0,s,m};
  };
  const inject=async(t,{xy=null,repeat=false}={})=>{
   await p.waitForFunction(x=>mlClock.currentTime>=x+.018,t,{timeout:13000});
   await p.evaluate(({t,xy,repeat})=>{
    mlSample=t;
    if(xy){
     const c=document.querySelector('#ml-canvas'),r=c.getBoundingClientRect();
     c.dispatchEvent(new PointerEvent('pointerdown',{button:0,isPrimary:true,pointerType:'touch',clientX:r.left+xy.x,clientY:r.top+xy.y,bubbles:true,cancelable:true}));
    }else document.querySelector('#ml-hit').dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true,cancelable:true,repeat}));
    mlSample=null;
   },{t,xy,repeat});
  };
  const a=await start('guide'),snap=await canvas.evaluate(e=>e.toDataURL());
  await p.waitForFunction(t=>mlClock.currentTime>=t,a.t0+2.1);
  assert.equal(await canvas.evaluate(e=>e.toDataURL()),snap);
  const xy=await point(null);
  for(const [i,t]of a.m.targets.entries())await inject(a.t0+t.seconds,i===3?{xy}:{});
  await p.waitForFunction(()=>document.querySelector('#ml-report').dataset.state==='pass',{},{timeout:4000});
  assert.match(await p.locator('#ml-report').textContent(),/到位 7\/7.*多入 0/);
  assert.match(await p.locator('#ml-reference').textContent(),/浏览器输出时钟/);
  assert.equal(await p.evaluate(()=>mlOsc.length),35);
  if(process.env.METER_LOCK_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-meter-lock-desktop.png',fullPage:true});
  await p.locator('#ml-transfer').click();
  assert.ok(await p.locator('#ml-preview-new').isHidden());assert.ok(await p.locator('#ml-review').isHidden());
  await p.locator('#ml-split-2').click();const wrong=await start('transfer');
  await inject(wrong.t0+wrong.s.step);
  for(const [i,t]of wrong.m.targets.entries()){
   await inject(wrong.t0+t.seconds);
   if(i===0){await inject(wrong.t0+t.seconds+.034);await inject(wrong.t0+t.seconds+.092,{repeat:true});}
   if(i===1)await inject(wrong.t0+t.seconds+wrong.s.step*.5); // following the audible metronome is outside the legal window
  }
  await p.waitForFunction(()=>document.querySelector('#ml-report').dataset.state==='retry',{},{timeout:4000});
  assert.match(await p.locator('#ml-report').textContent(),/到位 5\/6.*重复窗口 1.*多入 3.*首轮/);
  assert.equal(await p.locator('#ml-events [data-mark=repeated]').count(),1);
  assert.match(await p.locator('#ml-reference').textContent(),/过早 1.*同窗重复 1.*窗外 1/);
  const t=await start('transfer');
  for(const f of t.m.targets)await inject(t.t0+f.seconds);
  await p.waitForFunction(()=>document.querySelector('#ml-report').dataset.state==='pass',{},{timeout:4000});
  assert.match(await p.locator('#ml-report').textContent(),/到位 6\/6.*多入 0.*首轮 5\/6/);
  await p.setViewportSize({width:320,height:900});
  if(process.env.METER_LOCK_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-meter-lock-mobile.png',fullPage:true});
  const f=await b.newPage({viewport:{width:390,height:850},isMobile:true,hasTouch:true});
  await f.addInitScript(()=>{
   HTMLCanvasElement.prototype.getContext=()=>null;
   window.mlStrikeReleaseCanceled=false;
   document.addEventListener('keyup',e=>{
    if(e.isTrusted&&e.target.id==='ml-hit'&&e.key===' ')window.mlStrikeReleaseCanceled=e.defaultPrevented;
   });
  });
  await f.goto(url);assert.ok(await f.locator('#ml-fallback').isVisible());
  await f.locator('#ml-split-3').tap();await f.locator('#ml-start').tap();await f.waitForFunction(()=>document.querySelector('#ml-hit').getAttribute('aria-disabled')==='false');
  await f.locator('#ml-hit').tap();assert.match(await f.locator('#ml-count').textContent(),/已记录 1 次/);
  await f.locator('#ml-hit').focus();await f.keyboard.press('Space');assert.match(await f.locator('#ml-count').textContent(),/已记录 2 次/);
  assert.equal(await f.evaluate(()=>window.mlStrikeReleaseCanceled),true,'Space release must not synthesize a second strike');
  await f.locator('#ml-stop').tap();
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({widths,projectedSplitAndStrike:true,guideMatched:7,independentTransferMatched:6,firstTransferDuplicateAndStraysRejected:true,realGuideAndTransferOscillators:35,silentAroundAllTargets:true,staticCueCanvas:true,injectedGradingClock:true,realNativeTouchAndKeyboardFallback:true,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
