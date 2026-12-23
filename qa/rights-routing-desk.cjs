// Native Chromium and WebKit acceptance for the original single-slot desk.
const pw=require('playwright');
const engine=process.env.QA_BROWSER||'chromium';
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
(async()=>{
 assert.ok(['chromium','webkit'].includes(engine),'QA_BROWSER must be chromium or webkit');
 const root=resolve(__dirname,'..'),M=await import(root+'/src/rights-routing-desk-model.js'),R=await import(root+'/src/rights-routing-desk-scene.js');
 const port=Number(process.env.QA_PORT||4368),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
 const server=direct?spawn('python3',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root}):spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 let browser;
 try{
  let ready=false;for(let i=0;i<60;i++){try{if((await fetch(origin+'/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}
  assert.ok(ready);
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
  assert.equal(browser.browserType().name(),engine);
  const page=await browser.newPage({viewport:{width:390,height:920},hasTouch:true,reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>{
   const fn=OscillatorNode.prototype.start;
   OscillatorNode.prototype.start=function(t=0){(window.rrStarts||=[]).push([t,this.frequency.value,this.type]);return fn.call(this,t);};
  });
  await page.goto(origin+'/');
  if(direct)await page.goto(origin+'/rights-routing-desk.html');
  else{await page.getByRole('button',{name:'Open navigation'}).tap();await page.locator('a[href="./rights-routing-desk.html"]').click();await page.waitForURL(origin+'/rights-routing-desk.html');}
  const q=id=>page.locator('#rr-'+id),canvas=q('canvas'),radio=val=>q('route').locator('[value="'+val+'"]');
  async function touch(point){
   await canvas.scrollIntoViewIfNeeded();const rect=await canvas.boundingBox();
   const [x,y]=R.project(rect.width,rect.height,point);
   await page.touchscreen.tap(rect.x+x,rect.y+y);
  }
  async function forceLayer(layer,doc,reason){
   await q(layer+'-doc').selectOption(doc);await q(layer+'-reason').selectOption(reason);
  }
  async function audio(index,take){
   await page.evaluate(()=>window.rrStarts=[]);await q('take-'+take.toLowerCase()).tap();
   const want=M.sample(M.CASES[index],take);
   await page.waitForFunction(n=>window.rrStarts.length===n,want.length);
   const got=await page.evaluate(()=>window.rrStarts),origin=got[0][0];
   for(const [i,n] of want.entries()){
    assert.ok(Math.abs(got[i][0]-origin-n.time)<1e-6);assert.ok(Math.abs(got[i][1]-n.hz)<.003);assert.equal(got[i][2],n.type);
   }
   await q('stop').tap();
  }
  await audio(0,'A');await audio(0,'B');
  await touch(R.docPoint('work',0));assert.match(await q('doc-id').textContent(),/W07-1/);
  await q('file').tap();assert.equal(await q('work-doc').inputValue(),'W07-1');
  await page.keyboard.press('ArrowDown');assert.equal(await q('work-reason').inputValue(),'covered');
  await touch(R.docPoint('master',0));assert.match(await q('doc-meta').textContent(),/R07-A/);
  await q('file').tap();await q('master-reason').selectOption('covered');
  await touch(R.routePoint('advance'));assert.ok(await radio('advance').isChecked());
  await q('check').tap();assert.match(await q('proof').textContent(),/不能判断申请对象/);assert.ok(await q('transfer').isDisabled());
  await touch(R.docPoint('master',1));assert.match(await q('doc-meta').textContent(),/R07-B/);
  await q('file').tap();await q('master-reason').selectOption('use');
  await touch(R.routePoint('hold'));assert.ok(await radio('hold').isChecked());
  await q('check').tap();assert.match(await q('result').textContent(),/通过.*暂缓/);
  await q('transfer').tap();assert.match(await q('title').textContent(),/铜铃走廊/);assert.ok(await q('open').isHidden());
  await forceLayer('work','W18-2','covered');await forceLayer('master','R18-1','date');await radio('hold').check();
  await q('check').tap();assert.match(await q('proof').textContent(),/日期不在范围内/);
  await q('next').tap();
  await forceLayer('work','W29-1','region');await forceLayer('master','R29-2','covered');await radio('hold').check();
  await q('check').tap();assert.match(await q('proof').textContent(),/作品层：W29-1 · 地点不在范围内/);
  await q('next').tap();
  await forceLayer('work','W41-2','covered');await forceLayer('master','R41-1','covered');await radio('advance').check();
  await q('check').tap();assert.match(await q('result').textContent(),/通过.*两层均齐/);assert.match(await q('proof').textContent(),/没有发布内容/);
  assert.deepEqual(errors,[]);
  if(process.env.QA_SCREEN)await page.screenshot({path:process.env.QA_SCREEN,fullPage:true});
  const fb=await browser.newPage({viewport:{width:320,height:820},hasTouch:true,reducedMotion:'reduce'});
  await fb.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;localStorage.setItem('overtone-academy-v1','{"muted":true}');});
  await fb.goto(origin+'/rights-routing-desk.html');assert.ok(await fb.locator('#rr-fallback').isVisible());
  assert.equal(await fb.evaluate(()=>document.documentElement.scrollWidth),320);
  await fb.locator('#rr-drawer-work-0').focus();await fb.keyboard.press('Enter');assert.match(await fb.locator('#rr-doc-id').textContent(),/W07-1/);
  await fb.locator('#rr-file').tap();assert.equal(await fb.locator('#rr-work-doc').inputValue(),'W07-1');
  await fb.locator('#rr-take-a').tap();assert.match(await fb.locator('#rr-audio').textContent(),/已静音/);
  console.log(JSON.stringify({suite:'M68 original rights routing',engine,version:browser.version(),browserType:browser.browserType().name(),
   projectedTouch:true,sourceSchedules:2,transferRequests:3,nativeKeyboard:true,noCanvas320:true}));
  console.log('M68 QA passed: projected archive touch, selected and routed exact sources, native keyboard, two real synthesized take schedules, three independent scope transfers, 320px no-Canvas fallback.');
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
