// Optional Chromium; use SONATA_STATIC_QA=1 before route registration.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),{chromium}=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4251);
const base='http://127.0.0.1:'+port,url=base+'/sonata-gallery.html';
const server=process.env.SONATA_STATIC_QA?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'}):
 spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let b;
 try{
  let ready=false;for(let i=0;i<55;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}
  assert.ok(ready,'Sonata route not served');
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await b.newPage({viewport:{width:1440,height:970},reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await p.addInitScript(()=>{
   Math.random=()=>.25;window.sgProbe=[];
   const f=new WeakMap(),set=AudioParam.prototype.setValueAtTime,start=OscillatorNode.prototype.start;
   AudioParam.prototype.setValueAtTime=function(v,t){f.set(this,v);return set.call(this,v,t);};
   OscillatorNode.prototype.start=function(t){sgProbe.push({at:t,hz:f.get(this.frequency)});return start.call(this,t);};
  });
  if(process.env.SONATA_STATIC_QA)await p.goto(url);else{await p.goto(base);await p.locator('a[href$="sonata-gallery.html"]').first().click();}
  const canvas=p.locator('#sg-canvas[data-sg-renderer=perspective]');await canvas.waitFor({timeout:5000});assert.equal(await canvas.getAttribute('data-sg-motion'),'reduced');
  const widths=[];
  for(const w of [1440,950,720,390,320]){
   await p.setViewportSize({width:w,height:970});await p.waitForTimeout(42);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);widths.push(w);
  }
  await p.setViewportSize({width:1440,height:970});await p.waitForTimeout(42);
  const target=async i=>p.evaluate(async i=>{
   const {sonataProject,sonataSlotPoint}=await import('./src/sonata-gallery-scene.js');
   const r=document.querySelector('#sg-canvas').getBoundingClientRect();
   const [x,y]=sonataSlotPoint(sonataProject(Math.round(r.width),Math.round(r.height)),i);return{x,y};
  },i);
  const sourceDeck=async k=>p.evaluate(async k=>{
   const {STUDIES,SOURCE,createDeck,compile}=await import('./src/sonata-gallery-model.js');
   const s=STUDIES[k],d=createDeck(s,()=>.25);
   return {labels:SOURCE.map(n=>d.find(x=>x.clip.id===n).label),decoy:d.find(x=>x.clip.id==='sIV').label,scheduled:compile(s,SOURCE).notes.length};
  },k);
  const guide=await sourceDeck('guide');
  await canvas.click({position:await target(3)});assert.equal(await p.locator('#sg-native-slot').inputValue(),'3');
  await p.locator('[data-card='+guide.labels[3]+']').dragTo(canvas,{targetPosition:await target(3)});
  assert.equal(await p.locator('#sg-native-card').inputValue(),guide.labels[3]);
  await p.locator('#sg-melody-only').check();await p.locator('#sg-guide-away').click();await p.waitForFunction(()=>sgProbe.length===7);
  const away=await p.evaluate(()=>sgProbe[0].hz);
  await p.locator('#sg-stop').click();await p.evaluate(()=>sgProbe.length=0);
  await p.locator('#sg-guide-home').click();await p.waitForFunction(()=>sgProbe.length===7);
  const home=await p.evaluate(()=>sgProbe[0].hz);
  assert.ok(Math.abs(away/home-2**(7/12))<1e-7);await p.locator('#sg-stop').click();
  const place=async(i,x)=>{await p.locator('[data-cell="'+i+'"]').click();await p.locator('#sg-native-card').selectOption(x);};
  const enter=async a=>{for(let i=0;i<a.length;i++)await place(i,a[i]);await p.locator('#sg-first-label').selectOption('V');await p.locator('#sg-last-label').selectOption('I');};
  await enter(guide.labels);await p.locator('#sg-grade').click();assert.equal(await p.locator('#sg-status').getAttribute('data-state'),'pass');
  if(process.env.SONATA_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-sonata-desktop.png',fullPage:true});
  await p.locator('#sg-transfer').click();const t=await sourceDeck('transfer');
  assert.ok(await p.locator('#sg-guide-panel').isHidden());assert.ok(await p.locator('#sg-example-model').isHidden());
  assert.match(await p.locator('#sg-source-code').textContent(),/144 BPM/);
  const names=await p.locator('#sg-clips button').evaluateAll(bs=>bs.map(x=>x.getAttribute('aria-label')));
  assert.deepEqual(names,['A','B','C','D','E','F','G','H'].map(x=>'片段 '+x));
  await p.locator('#sg-grade').click();assert.match(await p.locator('#sg-status').textContent(),/先完整听完/);
  await p.evaluate(()=>sgProbe.length=0);await p.locator('#sg-source').click();
  await p.waitForFunction(n=>sgProbe.length===n,t.scheduled);
  assert.equal(await canvas.getAttribute('data-sg-playback'),'neutral');
  const count=await p.evaluate(()=>sgProbe.length);
  await p.locator('#sg-stop').click();await p.locator('#sg-grade').click();assert.match(await p.locator('#sg-status').textContent(),/中途停止不算完成/);
  await p.locator('#sg-source').click();await canvas.waitFor({state:'visible'});
  assert.equal(await canvas.getAttribute('data-sg-playback'),'neutral');
  const bad=[...t.labels];bad[2]=t.decoy;await enter(bad);
  await p.waitForFunction(()=>document.querySelector('#sg-audio-status').textContent.startsWith('完整原稿已听完'),{},{timeout:32000});
  await p.locator('#sg-grade').click();assert.match(await p.locator('#sg-result').textContent(),/主题 7\/7；调性版本 6\/7/);
  assert.match(await p.locator('#sg-result').textContent(),/首次迁移/);
  await place(2,t.labels[2]);await p.locator('#sg-grade').click();assert.equal(await p.locator('#sg-status').getAttribute('data-state'),'pass');
  assert.match(await p.locator('#sg-result').textContent(),/复盘回执.*调性 6\/7/);
  await p.setViewportSize({width:320,height:900});
  if(process.env.SONATA_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-sonata-mobile.png',fullPage:true});
  const f=await b.newPage({viewport:{width:390,height:850},isMobile:true,hasTouch:true});
  await f.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await f.goto(url);assert.ok(await f.locator('#sg-fallback').isVisible());
  await f.locator('#sg-native-slot').focus();await f.keyboard.press('ArrowDown');
  assert.equal(await f.locator('#sg-native-slot').inputValue(),'1');
  await f.locator('[data-card=B]').tap();await f.locator('#sg-place').tap();assert.equal(await f.locator('#sg-native-card').inputValue(),'B');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({widths,projectedClickAndDrag:true,soloMelodyComparisonOscillators:7,sameSActualKeyRatio:away/home,fullTransferOscillators:count,transferReadNoLeak:true,stoppedReferenceNotCounted:true,firstScorePreserved:true,independentThemeVsKey:true,keyboardAndTouchWithoutCanvas:true,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
