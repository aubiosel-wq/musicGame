// QA_STATIC_DIR runs the built room; LISTENING_STATIC_QA=1 keeps direct source mode.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),{pathToFileURL}=require('node:url'),{chromium,webkit}=require('playwright');
const root=resolve(process.env.QA_APP_ROOT||resolve(__dirname,'..'));
const staticDir=process.env.QA_STATIC_DIR||(process.env.LISTENING_STATIC_QA?root:null);
const engine=process.env.QA_ENGINE||process.env.QA_BROWSER||'chromium';
assert.ok(['chromium','webkit'].includes(engine),'unsupported browser');
const port=Number(process.env.QA_PORT||4296),base='http://127.0.0.1:'+port,url=base+'/listening-experiment.html';
const server=staticDir?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1','--directory',resolve(staticDir)],{cwd:root,stdio:'ignore'}):spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function hash(x){let s=2166136261;for(const n of new Uint32Array(x.buffer,x.byteOffset,x.length))s=Math.imul(s^n,16777619);return s>>>0;}
(async()=>{
 let b;
 try{
  let ready=false;for(let i=0;i<60;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}assert.ok(ready,'Listening Experiment route missing');
  const {RATE,GAP,CASES,orderedPair,orderedPreview}=await import(pathToFileURL(resolve(staticDir||root,'src/listening-experiment-model.js')));
  b=await ({chromium,webkit})[engine].launch({
   executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})
  });
  const p=await b.newPage({viewport:{width:1440,height:955},reducedMotion:'reduce'});
  const errors=[],requests=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});p.on('request',r=>requests.push(r.url()));
  await p.addInitScript(()=>{
   window.leAudio=[];window.leMic=0;
   if(navigator.mediaDevices)navigator.mediaDevices.getUserMedia=()=>{leMic++;return Promise.reject(new Error('no microphone expected'));};
   const start=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(at){
    const buf=this.buffer,x=buf.getChannelData(0);let s=2166136261;
    for(const n of new Uint32Array(x.buffer,x.byteOffset,x.length))s=Math.imul(s^n,16777619);
    leAudio.push({at,hash:s>>>0,rate:buf.sampleRate,length:buf.length});return start.call(this,at);
   };
  });
  if(staticDir)assert.equal((await p.goto(url)).status(),200);else{await p.goto(base);await p.locator('a[href$="listening-experiment.html"]').first().click();}
  const el=(page,k)=>page.locator('#le-'+k),canvas=p.locator('#le-canvas[data-le-renderer=perspective]');
  await canvas.waitFor();assert.equal(await canvas.getAttribute('data-le-motion'),'reduced');assert.ok(await el(p,'transfer').isDisabled());
  const widths=[];for(const w of [1440,950,720,390,320]){await p.setViewportSize({width:w,height:955});await p.waitForTimeout(45);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);widths.push(w);}
  await p.setViewportSize({width:1440,height:955});
  async function point(page,k,i){
   const a=page.locator('#le-canvas');await a.scrollIntoViewIfNeeded();await page.waitForTimeout(60);
   return page.evaluate(async({k,i})=>{
    const {listeningProject,listeningPatchPoint,listeningSeatPoint}=await import('./src/listening-experiment-scene.js');
    const q=document.querySelector('#le-canvas').getBoundingClientRect(),P=listeningProject(Math.round(q.width),Math.round(q.height));
    const [x,y]=(k==='patch'?listeningPatchPoint:listeningSeatPoint)(P,i);return{x:q.left+x,y:q.top+y};
   },{k,i});
  }
  async function tap(page,k,i){const a=await point(page,k,i);await page.mouse.click(a.x,a.y);}
  await tap(p,'patch',0);assert.ok(await el(p,'flag-spacing').isChecked());await tap(p,'patch',3);assert.ok(await el(p,'flag-level').isChecked());
  await tap(p,'seat',0);assert.equal(await el(p,'seat-1').inputValue(),'AB');
  await tap(p,'seat',0);assert.equal(await el(p,'seat-1').inputValue(),'BA');
  const result=el(p,'result'),metric=k=>p.locator('[data-metric="'+k+'"]');
  async function labels(page,values){for(const [i,v]of values.entries())await el(page,'label-'+i).selectOption(v);}
  async function schedule(k,flags,order,button){
   const wanted=orderedPreview(orderedPair(CASES[k],flags),order);
   await p.evaluate(()=>leAudio=[]);await el(p,button).click();await p.waitForFunction(()=>leAudio.length===2);
   const actual=await p.evaluate(()=>leAudio);
   for(const [i,n]of actual.entries()){
    assert.equal(n.hash,hash(wanted[i].clip.samples));assert.equal(n.rate,RATE);assert.equal(n.length,wanted[i].clip.samples.length);
    assert.ok(Math.abs(n.at-actual[0].at-wanted[i].at)<1e-7);
   }
   const gap=actual[1].at-actual[0].at-actual[0].length/RATE;assert.ok(Math.abs(gap-GAP)<1e-7);
   await el(p,'stop').click();return order;
  }
  const old=['confounded','absent','isolated'],fresh=['isolated','confounded','absent'];
  await labels(p,old);for(let i=1;i<=4;i++)await el(p,'seat-'+i).selectOption(i===1?'BA':'AB');
  await el(p,'check').click();assert.equal(await result.getAttribute('data-state'),'retry');
  assert.equal(await metric('stimulus').getAttribute('data-pass'),'false');assert.equal(await metric('balance').getAttribute('data-pass'),'false');
  await el(p,'flag-level').uncheck();await el(p,'seat-3').selectOption('BA');
  await el(p,'check').click();assert.equal(await result.getAttribute('data-state'),'pass');
  const img=await canvas.evaluate(x=>x.toDataURL());await schedule('guide',['spacing'],'BA','preview-seat');
  assert.equal(await canvas.evaluate(x=>x.toDataURL()),img);
  if(process.env.LISTENING_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-listening-desktop.png',fullPage:true});
  await el(p,'transfer').click();assert.equal(await el(p,'flag-spacing').isChecked(),false);
  await el(p,'flag-spacing').check();await labels(p,fresh);for(let i=1;i<=4;i++)await el(p,'seat-'+i).selectOption(i<=2?'AB':'BA');
  await el(p,'check').click();assert.equal(await metric('stimulus').getAttribute('data-pass'),'false');assert.equal(await metric('balance').getAttribute('data-pass'),'true');
  await el(p,'flag-spacing').uncheck();await el(p,'flag-pitch').check();
  await el(p,'label-1').selectOption('isolated');await el(p,'check').click();assert.equal(await metric('R2').getAttribute('data-pass'),'false');
  await el(p,'meter').selectOption('R2');const probe=p.locator('[data-clip=B]');
  assert.match(await probe.textContent(),/3\.110 s/);
  await el(p,'label-1').selectOption('confounded');await el(p,'check').click();assert.equal(await result.getAttribute('data-state'),'pass');
  await schedule('transfer',['pitch'],'AB','ab');
  assert.equal(await p.evaluate(()=>leMic),0);
  assert.ok(requests.every(x=>x.startsWith(base)));
  const touch=await b.newPage({viewport:{width:390,height:850},isMobile:true,hasTouch:true,reducedMotion:'reduce'});await touch.goto(url);
  const click=await point(touch,'patch',2);await touch.touchscreen.tap(click.x,click.y);assert.ok(await el(touch,'flag-timbre').isChecked());
  if(process.env.LISTENING_SCREENSHOTS)await touch.screenshot({path:'/tmp/musicgame-listening-mobile.png',fullPage:true});
  const f=await b.newPage({viewport:{width:390,height:850},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await f.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});await f.goto(url);assert.ok(await el(f,'fallback').isVisible());
  await el(f,'flag-spacing').focus();await f.keyboard.press('Space');assert.ok(await el(f,'flag-spacing').isChecked());
  for(let i=1;i<=4;i++)await el(f,'seat-'+i).selectOption(i%2?'AB':'BA');
  await labels(f,old);await el(f,'check').tap();assert.equal(await el(f,'result').getAttribute('data-state'),'pass');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({engine,version:b.version(),serve:staticDir?'static':'source',widths,projectedPatchAndSeat:true,realPcmHashesAndScheduledOrders:['BA','AB'],nuisanceAndImbalanceRejected:true,oldTargetAndConfoundedArchiveRejected:true,twoValidCounterbalances:true,reducedMotionStatic:true,projectedTouch:true,nativeKeyboardTouchNoCanvas:true,micRequests:0,externalRequests:0,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
