// Use CONSENT_STATIC_QA=1 before the route has been registered.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4287),base='http://127.0.0.1:'+port,url=base+'/consent-switchboard.html';
const server=process.env.CONSENT_STATIC_QA?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'}):
 spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let b;
 try{
  let ready=false;for(let i=0;i<55;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}assert.ok(ready,'department route is not served');
  const {CASES,ROUTES,assessable}=await import(pathToFileURL(resolve(root,'src/consent-switchboard-model.js'))),keys=Object.keys(ROUTES);
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await b.newPage({viewport:{width:1440,height:959},reducedMotion:'reduce'});
  await p.addInitScript(()=>{
   window.csMic=0;window.csMedia=0;
   if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{csMic++;return Promise.reject(new Error('unexpected microphone'));};
   const NativeAudio=window.AudioContext;window.AudioContext=function(...x){csMedia++;return new NativeAudio(...x);};
  });
  const errors=[],requests=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});p.on('request',r=>requests.push({url:r.url(),method:r.method()}));
  if(process.env.CONSENT_STATIC_QA)await p.goto(url);else{await p.goto(base);await p.locator('a[href$="consent-switchboard.html"]').first().click();}
  const canvas=p.locator('#cs-canvas[data-cs-renderer=perspective]');await canvas.waitFor();
  assert.equal(await canvas.getAttribute('aria-hidden'),'true');assert.equal(await p.locator('#cs-transfer').isDisabled(),true);
  const widths=[];
  for(const w of [1440,950,720,390,320]){await p.setViewportSize({width:w,height:959});await p.waitForTimeout(45);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);widths.push(w);}
  await p.setViewportSize({width:1440,height:959});
  const point=(page,k,i)=>page.evaluate(async({k,i})=>{
   const {consentProject,consentReelPoint,consentDockPoint}=await import('./src/consent-switchboard-scene.js');
   const r=document.querySelector('#cs-canvas').getBoundingClientRect(),P=consentProject(Math.round(r.width),Math.round(r.height));
   const [x,y]=(k==='reel'?consentReelPoint:consentDockPoint)(P,i);return{x:r.left+x,y:r.top+y};
  },{k,i});
  async function physical(page,k,i){await page.locator('#cs-canvas').scrollIntoViewIfNeeded();await page.waitForTimeout(51);const o=await point(page,k,i);await page.mouse.click(o.x,o.y);}
  const field=(page,k)=>page.locator('#cs-'+k);
  const doc=(page,id)=>page.locator('#cs-proof input[value="'+id+'"]');
  async function put(page,piece,x,physicalRoute=false){
   await field(page,'part').selectOption(piece);
   if(physicalRoute)await physical(page,'dock',keys.indexOf(x.route));else await field(page,'route').selectOption(x.route);
   await field(page,'finding').selectOption(x.finding);
   for(const input of await page.locator('#cs-proof input').all())await input.setChecked(x.proof.includes(await input.getAttribute('value')));
  }
  await physical(p,'reel',1);assert.equal(await field(p,'part').inputValue(),'G2');assert.match(await field(p,'log').textContent(),/13–16/);
  const baseline=await canvas.evaluate(c=>c.toDataURL());await physical(p,'dock',1);
  assert.equal(await field(p,'route').inputValue(),'restricted');assert.notEqual(await canvas.evaluate(c=>c.toDataURL()),baseline);
  assert.equal(await p.locator('#cs-receipts [data-state]').count(),0);
  for(const part of CASES.guide.parts)await put(p,part.id,assessable(CASES.guide,part.id));
  await field(p,'check').click();assert.match(await field(p,'result').textContent(),/6\/6/);
  if(process.env.CONSENT_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-consent-desktop.png',fullPage:true});
  await field(p,'transfer').click();assert.equal(await p.locator('#cs-receipts [data-state]').count(),0);assert.equal(await field(p,'route').inputValue(),'');
  for(const part of CASES.transfer.parts)await put(p,part.id,assessable(CASES.transfer,part.id),part.id==='T5');
  await put(p,'T1',{route:'public',finding:'limited',proof:['T-01','T-02','T-04','T-12']});
  await put(p,'T2',{route:'hold',finding:'embargo',proof:['T-05']});
  await put(p,'T3',{route:'hold',finding:'conflict',proof:['T-08']});
  await field(p,'check').click();assert.match(await field(p,'result').textContent(),/3\/6/);
  const receipt=id=>p.locator('#cs-ledger-'+id).locator('..');
  assert.match(await receipt('T1').textContent(),/复核出口.*复核版本/);
  assert.match(await receipt('T2').textContent(),/出口一致.*复核依据/);
  assert.match(await receipt('T3').textContent(),/出口一致.*复核版本/);
  for(const id of ['T1','T2','T3'])await put(p,id,assessable(CASES.transfer,id));
  await field(p,'check').click();assert.match(await field(p,'result').textContent(),/6\/6/);
  assert.ok(await doc(p,'T-07').isChecked());assert.ok(await doc(p,'T-08').isChecked());
  assert.equal(await p.evaluate(()=>csMic+csMedia),0);
  assert.ok(requests.every(r=>r.url.startsWith(base)&&r.method==='GET'));assert.deepEqual(errors,[]);
  const touch=await b.newPage({viewport:{width:390,height:860},isMobile:true,hasTouch:true,reducedMotion:'reduce'});await touch.goto(url);
  await touch.locator('#cs-canvas').scrollIntoViewIfNeeded();await touch.waitForTimeout(55);
  for(const [k,i]of [['reel',4],['dock',4]]){const o=await point(touch,k,i);await touch.touchscreen.tap(o.x,o.y);}
  assert.equal(await field(touch,'part').inputValue(),'G5');assert.equal(await field(touch,'route').inputValue(),'withdraw');
  if(process.env.CONSENT_SCREENSHOTS)await touch.screenshot({path:'/tmp/musicgame-consent-mobile.png',fullPage:true});
  const f=await b.newPage({viewport:{width:390,height:860},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await f.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});await f.goto(url);assert.ok(await field(f,'fallback').isVisible());
  await field(f,'part').focus();await f.keyboard.press('ArrowDown');assert.equal(await field(f,'part').inputValue(),'G2');
  for(const part of CASES.guide.parts)await put(f,part.id,assessable(CASES.guide,part.id));
  await field(f,'check').tap();assert.match(await field(f,'result').textContent(),/6\/6/);
  console.log(JSON.stringify({widths,projectedRoutingChangedRecordAndPixels:true,bothSetsComplete:'6/6',oldOrFutureOrOrganizerNotConsent:true,identityNotEmbargo:true,coequalConflictNeedsBoth:true,afterNegative:'3/6',projectedTouch:true,nativeKeyboardTouchNoCanvas:true,localGetOnly:true,mediaRequests:0,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
