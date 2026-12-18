// RELEASE_STATIC_QA=1 uses the unregistered page directly.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4299),base='http://127.0.0.1:'+port,url=base+'/release-handoff.html';
const server=process.env.RELEASE_STATIC_QA?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'}):spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let b;
 try{
  let ready=false;for(let i=0;i<60;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}assert.ok(ready,'release handoff route missing');
  const {CASES}=await import(pathToFileURL(resolve(root,'src/release-handoff-model.js')));
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await b.newPage({viewport:{width:1440,height:955},reducedMotion:'reduce',acceptDownloads:true});
  const errors=[],requests=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});p.on('request',r=>requests.push({url:r.url(),method:r.method()}));
  if(process.env.RELEASE_STATIC_QA)await p.goto(url);else{await p.goto(base);await p.locator('a[href$="release-handoff.html"]').first().click();}
  const el=(page,k)=>page.locator('#rh-'+k),canvas=p.locator('#rh-canvas[data-rh-renderer=perspective]');await canvas.waitFor();
  assert.ok(await el(p,'transfer').isDisabled());assert.ok(await el(p,'export').isDisabled());
  const widths=[];
  for(const w of [1440,950,720,390,320]){await p.setViewportSize({width:w,height:955});await p.waitForTimeout(40);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);widths.push(w);}
  await p.setViewportSize({width:1440,height:955});
  async function point(page,k,i,n){
   await page.locator('#rh-canvas').scrollIntoViewIfNeeded();await page.waitForTimeout(45);
   return page.evaluate(async({k,i,n})=>{
    const {releaseProject,releaseCratePoint,releaseSlotPoint}=await import('./src/release-handoff-scene.js');
    const q=document.querySelector('#rh-canvas').getBoundingClientRect(),P=releaseProject(Math.round(q.width),Math.round(q.height));
    const [x,y]=k==='task'?releaseCratePoint(P,i,n):releaseSlotPoint(P,i);return{x:q.left+x,y:q.top+y};
   },{k,i,n});
  }
  async function tap(page,k,i,n){const a=await point(page,k,i,n);await page.mouse.click(a.x,a.y);}
  await tap(p,'task',1,6);assert.equal(await el(p,'task').inputValue(),'credits');
  const before=await canvas.evaluate(x=>x.toDataURL());await tap(p,'slot',1,6);
  assert.equal(await el(p,'slot').inputValue(),'1');assert.notEqual(await canvas.evaluate(x=>x.toDataURL()),before);
  await el(p,'undo').click();assert.equal(await el(p,'slot').inputValue(),'');
  async function plan(page,where){
   for(const [id,at]of Object.entries(where)){
    await el(page,'task').selectOption(id);
    if(typeof at==='number')await el(page,'slot').selectOption(String(at));
    else {await el(page,'slot').selectOption(String(at.at));await el(page,'lane').selectOption(at.lane);}
   }
  }
  async function details(page,k,time,lane){
   const c=CASES[k];await el(page,'alt-slot').selectOption(String(time));await el(page,'alt-lane').selectOption(lane);
   await el(page,'master').selectOption(c.version);await el(page,'stems').selectOption(c.version);
   for(const x of c.contributors)await el(page,'credit-'+x.id).selectOption(x.role);
  }
  const report=k=>p.locator('[data-report='+k+']'),result=el(p,'result');
  await plan(p,{ingest:0,credits:1,mix:1,master:2,stems:3,pack:5});await details(p,'guide',4,'studio');
  await el(p,'check').click();assert.equal(await result.getAttribute('data-state'),'pass');
  assert.match(await report('stress').textContent(),/76 \/ 96.*剩余 1/);
  // Still valid when the master/stems baseline order is reversed.
  await plan(p,{master:4,stems:2});await details(p,'guide',2,'studio');await el(p,'check').click();
  assert.equal(await result.getAttribute('data-state'),'pass');assert.match(await report('stress').textContent(),/76 \/ 96/);
  if(process.env.RELEASE_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-handoff-desktop.png',fullPage:true});
  await el(p,'transfer').click();assert.equal(await el(p,'export').isDisabled(),true);
  assert.match(await el(p,'outage').textContent(),/主棚.*母带/);
  await plan(p,{ingest:0,credits:1,mix:1,master:2,stems:3,proof:3,pack:4});await details(p,'transfer',2,'studio');
  await el(p,'stems').selectOption('NA-C3');await el(p,'check').click();
  assert.equal(await result.getAttribute('data-state'),'retry');assert.equal(await report('base').getAttribute('data-pass'),'true');
  assert.equal(await report('stress').locator('[data-code=outage]').count(),1);assert.ok(await el(p,'export').isDisabled());
  await el(p,'stems').selectOption('NA-C4');await el(p,'alt-lane').selectOption('reserve');
  await plan(p,{stems:{at:3,lane:'reserve'}});await el(p,'check').click();
  assert.equal(await report('stress').locator('[data-code=budget]').count(),1);assert.ok(await el(p,'export').isDisabled());
  await el(p,'undo').click();await el(p,'check').click();assert.equal(await result.getAttribute('data-state'),'pass');
  assert.match(await report('stress').textContent(),/104 \/ 112.*剩余 3/);
  const [download]=await Promise.all([p.waitForEvent('download'),el(p,'export').click()]);
  assert.equal(download.suggestedFilename(),'overtone-transfer-practice-handoff.json');
  const read=await download.createReadStream(),pieces=[];for await(const x of read)pieces.push(x);
  const m=JSON.parse(Buffer.concat(pieces).toString('utf8'));assert.equal(m.simulation,true);assert.equal(m.releaseAuthorized,false);
  assert.deepEqual(m.timebase,{unit:'fictional-half-day',phaseOrigin:0,calendarAnchor:null,intervals:'start-inclusive/end-exclusive'});assert.equal(m.budgetUnit,'fictional-credit');
  assert.equal(m.contingency.rescheduled,'master');assert.equal(m.checks.contingencyCredits,104);assert.equal(m.roles.length,3);
  assert.ok(requests.every(x=>x.method==='GET'&&(x.url.startsWith(base)||x.url.startsWith('blob:'+base))));
  const touch=await b.newPage({viewport:{width:390,height:855},isMobile:true,hasTouch:true,reducedMotion:'reduce'});await touch.goto(url);
  const a=await point(touch,'slot',2,6);await touch.touchscreen.tap(a.x,a.y);assert.equal(await el(touch,'slot').inputValue(),'2');
  if(process.env.RELEASE_SCREENSHOTS)await touch.screenshot({path:'/tmp/musicgame-handoff-mobile.png',fullPage:true});
  const f=await b.newPage({viewport:{width:390,height:851},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await f.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});await f.goto(url);assert.ok(await el(f,'fallback').isVisible());
  await el(f,'task').focus();await f.keyboard.press('ArrowDown');assert.equal(await el(f,'task').inputValue(),'credits');
  await plan(f,{ingest:0,credits:1,mix:1,master:2,stems:3,pack:4});await details(f,'guide',3,'reserve');
  await el(f,'check').tap();assert.equal(await el(f,'result').getAttribute('data-state'),'pass');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({widths,projectedReversibleTaskRouting:true,twoValidGuideOrders:true,heldOutOutageAndStaleVersionRejected:true,heldOutReserveBudgetRejectedThenRepaired:true,localPracticeManifestVerified:true,projectedTouch:true,nativeKeyboardTouchNoCanvas:true,externalRequests:0,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
