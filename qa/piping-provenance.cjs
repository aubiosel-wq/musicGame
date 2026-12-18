// Optional Chromium integration. Set PIPING_STATIC_QA=1 prior to route registration.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),{chromium}=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4272);
const base='http://127.0.0.1:'+port,url=base+'/piping-provenance.html';
const server=process.env.PIPING_STATIC_QA?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'}):
 spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let b;
 try{
  let ready=false;for(let i=0;i<55;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}
  assert.ok(ready,'Piping archive route not served');
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await b.newPage({viewport:{width:1440,height:965},reducedMotion:'reduce'});
  const errors=[],leaks=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  p.on('request',r=>{if(!r.url().startsWith(base)||r.resourceType()==='media')leaks.push([r.url(),r.resourceType()]);});
  if(process.env.PIPING_STATIC_QA)await p.goto(url);else{await p.goto(base);await p.locator('a[href$="piping-provenance.html"]').first().click();}
  const canvas=p.locator('#pp-canvas[data-pp-renderer=perspective]');await canvas.waitFor({timeout:5000});assert.equal(await canvas.getAttribute('data-pp-motion'),'reduced');
  const widths=[];
  for(const w of [1440,950,720,390,320]){
   await p.setViewportSize({width:w,height:965});await p.waitForTimeout(41);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);widths.push(w);
  }
  await p.setViewportSize({width:1440,height:965});await p.waitForTimeout(45);
  const point=async (kind,i)=>p.evaluate(async({kind,i})=>{
   const {provenanceProject,provenanceBayPoint,provenanceCratePoint}=await import('./src/piping-provenance-scene.js');
   const r=document.querySelector('#pp-canvas').getBoundingClientRect(),P=provenanceProject(Math.round(r.width),Math.round(r.height));
   const [x,y]=kind==='bay'?provenanceBayPoint(P,i):provenanceCratePoint(P,i);return{x,y};
  },{kind,i});
  const attach=async (source,field)=>{
   await p.locator('#pp-source').selectOption(source);await p.locator('#pp-field').selectOption(field);
  };
  await p.locator('[data-crate=browne]').dragTo(canvas,{targetPosition:await point('bay',2)});
  assert.equal(await p.locator('#pp-venue').inputValue(),'studio');
  await attach('browne-source','1995-studio');
  await canvas.click({position:await point('crate',1)});
  assert.match(await p.locator('#pp-editor-title').textContent(),/档案箱 B/);
  await canvas.click({position:await point('bay',0)});assert.equal(await p.locator('#pp-venue').inputValue(),'festival');
  await attach('hannan-source','2006-theatre');
  await p.locator('#pp-submit').click();assert.match(await p.locator('#pp-result').textContent(),/4\/6/);
  await p.locator('[data-document=browne-source]').click();
  assert.match(await p.locator('#pp-source-notes').textContent(),/1995 年 6 月 20 日/);
  assert.match(await p.locator('#pp-catalogue').getAttribute('href'),/19593$/);
  assert.match(await p.locator('#pp-rights').textContent(),/In Copyright/);
  await p.locator('[data-document=hannan-source]').click();
  assert.match(await p.locator('#pp-catalogue').getAttribute('href'),/19754$/);
  assert.match(await p.locator('#pp-source-notes').textContent(),/Market Place Theatre/);
  await p.locator('#pp-submit').click();assert.equal(await p.locator('#pp-status').getAttribute('data-state'),'pass');
  if(process.env.PIPING_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-piping-desktop.png',fullPage:true});
  await p.locator('#pp-transfer').click();
  assert.ok(await p.locator('#pp-dossier').isHidden());assert.equal(await p.locator('[data-crate=browne]').count(),0);
  await p.locator('[data-document=keane-source]').click();
  assert.match(await p.locator('#pp-source-notes').textContent(),/2018 年 6 月 20 日.*2020/);
  assert.match(await p.locator('#pp-external').getAttribute('href'),/poetry-day-ireland-2020/);
  assert.ok(await p.locator('#pp-catalogue').isHidden());
  await p.locator('[data-document=moran-source]').click();
  assert.match(await p.locator('#pp-catalogue').getAttribute('href'),/21310$/);
  await p.locator('[data-crate=keane]').dragTo(canvas,{targetPosition:await point('bay',0)});
  assert.equal(await p.locator('#pp-venue').inputValue(),'release');
  await attach('keane-source','published-2020');
  await p.locator('[data-crate=moran]').click();await canvas.click({position:await point('bay',2)});
  await attach('moran-source','2011-hall');await p.locator('#pp-submit').click();
  assert.equal(await p.locator('#pp-status').getAttribute('data-state'),'retry');
  assert.match(await p.locator('#pp-result').textContent(),/4\/6.*首次/);
  await p.locator('[data-crate=keane]').click();await p.locator('#pp-venue').selectOption('poetry');await attach('keane-source','2018-event');
  await p.locator('#pp-submit').click();assert.equal(await p.locator('#pp-status').getAttribute('data-state'),'pass');
  assert.match(await p.locator('#pp-result').textContent(),/首答 4\/6/);
  await p.setViewportSize({width:320,height:890});
  if(process.env.PIPING_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-piping-mobile.png',fullPage:true});
  const f=await b.newPage({viewport:{width:390,height:850},isMobile:true,hasTouch:true});
  await f.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await f.goto(url);assert.ok(await f.locator('#pp-fallback').isVisible());
  await f.locator('[data-crate=hannan]').tap();await f.locator('#pp-venue').focus();await f.keyboard.press('ArrowDown');
  assert.equal(await f.locator('#pp-venue').inputValue(),'festival');
  await f.locator('[data-document=hannan-source]').tap();assert.match(await f.locator('#pp-source-notes').textContent(),/音乐会/);
  assert.equal(await p.locator('audio,video,iframe').count(),0);
  assert.deepEqual(leaks,[]);assert.deepEqual(errors,[]);
  console.log(JSON.stringify({widths,matchDocumentaryContextAndSource:true,liveProjectedMouseDragAndClick:true,consultingPrimarySourceRequired:true,nonconflatedReleaseDateAndEvent:true,correctedFirstResponsePreserved:true,noEmbeddedOrFetchedMedia:true,keyboardAndTouchWithoutCanvas:true,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
