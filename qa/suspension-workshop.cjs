// Chromium acceptance. QA_STATIC=1 before hallway registration.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
(async()=>{
 const root=resolve(__dirname,'..'),M=await import(root+'/src/suspension-workshop-model.js'),R=await import(root+'/src/suspension-workshop-scene.js');
 const port=Number(process.env.QA_PORT||4370),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
 const server=direct?spawn('python3',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root}):spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
 let browser;
 try{
  let ready=false;for(let i=0;i<60;i++){try{if((await fetch(origin+'/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}
  assert.ok(ready);
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const page=await browser.newPage({viewport:{width:390,height:925},hasTouch:true,reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>{
   const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
   OscillatorNode.prototype.start=function(t=0){
    const e={t,hz:this.frequency.value,type:this.type};(window.suEvents||=[]).push(e);
    this.probe=e;return start.call(this,t);
   };
   OscillatorNode.prototype.stop=function(t=0){if(this.probe&&this.probe.end==null)this.probe.end=t;return stop.call(this,t);};
  });
  await page.goto(origin+'/');
  if(direct)await page.goto(origin+'/suspension-workshop.html');
  else{await page.getByRole('button',{name:'Open navigation'}).tap();await page.locator('a[href="./suspension-workshop.html"]').click();await page.waitForURL(origin+'/suspension-workshop.html');}
  const q=id=>page.locator('#su-'+id),canvas=q('canvas');
  async function hit(point){
   await canvas.scrollIntoViewIfNeeded();const rect=await canvas.boundingBox(),[x,y]=R.project(rect.width,rect.height,point);
   await page.touchscreen.tap(rect.x+x,rect.y+y);
  }
  async function tone(i,m,study){
   await hit(R.notePoint(i,M.pool(M.CASES[study]).indexOf(m)));
   assert.equal(await q('note-'+i).inputValue(),String(m));
  }
  async function trace(study,notes,mode){
   const c=M.CASES[study],beat=60/c.bpm,want=M.take(c,{notes,tie:true},mode);
   await page.evaluate(()=>window.suEvents=[]);await q(mode).tap();
   await page.waitForFunction(n=>window.suEvents.length===n&&window.suEvents.every(e=>e.end>0),want.length);
   const e=await page.evaluate(()=>window.suEvents),t0=e[0].t;
   for(const [i,n] of want.entries()){
    assert.ok(Math.abs(e[i].t-t0-n.beat*beat)<1e-6);assert.ok(Math.abs(e[i].end-t0-n.until*beat)<1e-6);
    assert.ok(Math.abs(e[i].hz-n.hz)<.003);assert.equal(e[i].type,n.type);
   }
   await q('stop').tap();return e;
  }
  assert.ok(await q('tied').isDisabled());assert.ok(await q('transfer').isDisabled());
  await trace(0,[],'bass');
  await tone(0,65,0);await tone(1,65,0);await tone(2,64,0);
  await q('grade').tap();assert.match(await q('proof').textContent(),/待改：过线/);
  await hit(R.tiePoint);assert.ok(await q('tie').isChecked());
  await q('grade').tap();assert.match(await q('result').textContent(),/4–3/);
  const draft=[65,65,64],tied=await trace(0,draft,'tied'),attack=await trace(0,draft,'attack');
  assert.equal(attack.length-tied.length,1);
  await trace(0,draft,'draft');
  await q('transfer').tap();assert.match(await q('title').textContent(),/G 大调，3\/4/);
  assert.equal(await q('note-0').inputValue(),'');assert.ok(await q('tied').isDisabled());
  await q('note-0').selectOption('72');await q('note-1').selectOption('72');await tone(2,71,1);
  await q('tie').focus();await page.keyboard.press('Space');
  await q('grade').tap();assert.match(await q('result').textContent(),/7–6/);
  await trace(1,[72,72,71],'tied');
  await q('next').tap();assert.match(await q('title').textContent(),/F 大调，2\/2/);
  assert.deepEqual(errors,[]);
  if(process.env.QA_SCREEN)await page.screenshot({path:process.env.QA_SCREEN,fullPage:true});
  const fb=await browser.newPage({viewport:{width:320,height:820},hasTouch:true,reducedMotion:'reduce'});
  await fb.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;localStorage.setItem('overtone-academy-v1','{"muted":true}');});
  await fb.goto(origin+'/suspension-workshop.html');assert.ok(await fb.locator('#su-fallback').isVisible());
  assert.equal(await fb.evaluate(()=>document.documentElement.scrollWidth),320);
  await fb.locator('#su-note-0').selectOption('71');await fb.locator('#su-note-1').selectOption('71');await fb.locator('#su-note-2').selectOption('69');
  await fb.locator('#su-tie').check();await fb.locator('#su-grade').tap();assert.match(await fb.locator('#su-result').textContent(),/7–6/);
  await fb.locator('#su-draft').tap();assert.match(await fb.locator('#su-audio').textContent(),/已静音/);
  console.log('M70 QA passed: three projected voice positions, actual tie toggle, native keyboard, continuous versus reattacked oscillator timing, new meter/key/cantus, 320px canvas fallback.');
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
