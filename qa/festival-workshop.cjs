// Optional Chromium festival playthrough; see smoke-field-studies.cjs for setup.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),{chromium}=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4245);
const base='http://127.0.0.1:'+port,url=base+'/festival-workshop.html';
const server=process.env.FESTIVAL_STATIC_QA?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'}):
 spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let b;
 try{
  let ready=false;for(let i=0;i<55;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}
  assert.ok(ready,'Festival route not served');
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await b.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  if(process.env.FESTIVAL_STATIC_QA)await p.goto(url);else{await p.goto(base);await p.locator('a[href$="festival-workshop.html"]').first().click();}
  const canvas=p.locator('#fw-canvas[data-fw-renderer=perspective]');await canvas.waitFor({timeout:5000});
  const widths=[];
  for(const w of [1440,950,720,390,320]){
   await p.setViewportSize({width:w,height:970});await p.waitForTimeout(43);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);widths.push(w);
  }
  await p.setViewportSize({width:1440,height:970});
  await p.locator('#fw-example').click();
  await p.locator('#fw-check').click();assert.match(await p.locator('#fw-issues').textContent(),/时格.*重叠.*技术员冲突/);
  await p.locator('#fw-run').click();
  const bad=await p.locator('#fw-issues').textContent();
  assert.match(bad,/尚未通过排练/);assert.match(bad,/不包含公开现场/);assert.match(bad,/不包含直播/);
  assert.equal(await p.locator('#fw-events li:not([data-held=true])').count(),0);
  await p.locator('#fw-reset').click();
  const target=async(room,i)=>p.evaluate(async({room,i})=>{
   const {deckCamera,cellPosition}=await import('./src/festival-workshop-scene.js');
   const r=document.querySelector('#fw-canvas').getBoundingClientRect();
   const [x,y]=cellPosition(deckCamera(Math.round(r.width),Math.round(r.height)),room,i);
   return{x,y};
  },{room,i});
  await canvas.click({position:await target('lane',5)});
  assert.equal(await p.locator('#fw-room').inputValue(),'lane');assert.equal(await p.locator('#fw-time').inputValue(),'5');
  await p.locator('[data-program=screen]').dragTo(canvas,{targetPosition:await target('river',1)});
  assert.equal(await p.locator('#fw-title').textContent(),'无声影像 × 配乐');
  assert.equal(await p.locator('#fw-room').inputValue(),'river');assert.equal(await p.locator('#fw-time').inputValue(),'1');
  await p.locator('#fw-test').check();
  await p.locator('[data-program=forum]').click();await p.locator('#fw-room').selectOption('lane');await p.locator('#fw-time').selectOption('2');
  await p.locator('#fw-run').click();assert.match(await p.locator('#fw-issues').textContent(),/尚未通过排练/);
  await p.locator('#fw-check').click();assert.match(await p.locator('#fw-summary').textContent(),/排练走台通过/);
  await p.locator('#fw-run').click();assert.match(await p.locator('#fw-summary').textContent(),/公开运行模拟通过/);
  assert.match(await p.locator('#fw-costs').textContent(),/940 点/);
  assert.equal(await p.locator('#fw-events li').count(),6);
  if(process.env.FESTIVAL_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-festival-desktop.png',fullPage:true});
  await p.locator('#fw-media').selectOption('roommusic');await p.locator('#fw-run').click();
  assert.match(await p.locator('#fw-issues').textContent(),/此版本尚未通过/);
  await p.setViewportSize({width:320,height:900});
  if(process.env.FESTIVAL_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-festival-mobile.png',fullPage:true});
  const f=await b.newPage();await f.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await f.goto(url);assert.ok(await f.locator('#fw-fallback').isVisible());
  const room=f.locator('#fw-room');await room.focus();await f.keyboard.press('ArrowDown');
  assert.notEqual(await room.inputValue(),'');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({widths,projectionPointer:true,browserDragDrop:true,nativeAssign:true,failedConflictRightsAndHold:true,staleRehearsalBlocks:true,withinBudget940:true,successfulPureSimulation:true,keyboardAndCanvasFallback:true,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
