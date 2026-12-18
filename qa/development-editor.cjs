const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {readFile}=require('node:fs/promises');
const {chromium}=require('playwright');
const root=require('node:path').resolve(__dirname,'..');
const port=Number(process.env.QA_PORT||4585),url='http://127.0.0.1:'+port+'/development-editor.html';
const server=process.env.QA_STATIC==='1'
 ? spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'})
 : spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let browser;
 try{
  for(let i=0;i<40;i++){try{if(!(await fetch(url)).ok)throw Error('not ready');break;}catch{} await wait(50);}
  browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await browser.newPage({viewport:{width:390,height:884},hasTouch:true,isMobile:true,reducedMotion:'reduce',acceptDownloads:true});
  const failures=[];p.on('pageerror',x=>failures.push(String(x)));p.on('response',x=>{if(x.status()>=400)failures.push(x.status()+' '+x.url());});
  await p.addInitScript(()=>{
   window.scheduled=[];
   const start=OscillatorNode.prototype.start;
   OscillatorNode.prototype.start=function(t){scheduled.push([t,this.frequency.value]);return start.call(this,t);};
  });
  await p.goto(url);
  assert.equal(await p.locator('#de-canvas').getAttribute('data-renderer'),'perspective');
  const m=await import('../src/development-editor-model.js');
  const axes=await import('../src/development-editor-scene.js');
  const view=p.locator('#de-canvas');await view.scrollIntoViewIfNeeded();
  const box=await view.boundingBox();const [x,y]=axes.barPoint(Math.round(box.width),Math.round(box.height),4);
  await view.tap({position:{x,y}});assert.match(await p.locator('#de-selected').textContent(),/第 5 小节/);
  await p.getByRole('link',{name:/编辑第 5 小节/}).click();
  assert.equal(await p.evaluate(()=>document.activeElement.id),'de-editor');
  assert.equal(await p.getByRole('group',{name:'八个小节'}).count(),1);
  await p.getByLabel('当前小节').selectOption('3');
  assert.match(await p.locator('#de-selected').textContent(),/第 4 小节.*固定伴奏/);
  for(const w of [320,390,720,1440]){
   await p.setViewportSize({width:w,height:884});
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  // A fixed motif audio check uses actual scheduled browser oscillators.
  await p.locator('#de-play-source').click();
  await p.waitForFunction(()=>scheduled.length===20);
  await p.keyboard.press('Escape');assert.match(await p.locator('#de-audio').textContent(),/已停止/);
  await p.locator('#de-example').click();await p.waitForFunction(()=>scheduled.length>30);await p.locator('#de-stop').click();
  await p.locator('#de-transfer').click();assert.equal(await p.locator('#de-example').isHidden(),true);
  await p.locator('#de-order').selectOption('stretch-first');
  const draft=m.demoDraft(m.BRIEFS.transfer,'stretch-first',true);
  // Do not use the model's prepared answer for the bridge or closing cadence.
  draft[5]=[{at:3,length:2,pitch:77}];
  draft[7]=[{at:0,length:1,pitch:69},{at:2,length:2,pitch:65},{at:4,length:4,pitch:62}];
  const bar=i=>p.locator('[data-bar="'+i+'"]');
  const tick=i=>p.locator('[data-tick="'+i+'"]');
  const pitch=p.locator('#de-pitch'),length=p.locator('#de-length'),write=p.locator('#de-write'),grade=p.locator('#de-grade');
  for(let i=2;i<draft.length;i++){
   await bar(i).click();
   for(const note of draft[i]){
    await tick(note.at).click();
    await pitch.selectOption(String(note.pitch));await length.selectOption(String(note.length));await write.click();
   }
  }
  await grade.click();assert.equal(await p.locator('#de-checks').getAttribute('data-passed'),'true');
  await p.locator('#de-save').click();
  await p.evaluate(()=>scheduled.length=0);await p.locator('#de-play-before').click();
  const expected=m.audioPlan(m.BRIEFS.transfer,draft).events;
  await p.waitForFunction(n=>scheduled.length===n,expected.length*2);
  const audio=await p.evaluate(()=>scheduled);
  const t0=audio[0][0];assert.equal(audio.length,expected.length*2);
  for(const [i,e] of expected.entries()){
   assert.ok(Math.abs(audio[i*2][0]-t0-e.at)<.00001);
   assert.ok(Math.abs(audio[i*2][1]-440*2**((e.pitch-69)/12))<.001);
  }
  await p.locator('#de-stop').click();
  await bar(6).click();await tick(draft[6][0].at).click();
  await pitch.selectOption(String(draft[6][0].pitch+1));await length.selectOption(String(draft[6][0].length));await write.click();
  await grade.click();assert.equal(await p.locator('#de-checks').getAttribute('data-passed'),'false');
  const [download]=await Promise.all([p.waitForEvent('download'),p.locator('#de-export').click()]);
  const receipt=JSON.parse(await readFile(await download.path(),'utf8'));
  assert.deepEqual(receipt.draftBefore,draft);assert.equal(receipt.draftAfter[6][0].pitch,draft[6][0].pitch+1);
  assert.equal(receipt.checks.return,false);
  const fallback=await browser.newPage({viewport:{width:320,height:700},reducedMotion:'reduce'});
  await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await fallback.goto(url);assert.ok(await fallback.locator('#de-fallback').isVisible());
  await fallback.locator('#de-transfer').focus();await fallback.keyboard.press('Enter');
  await fallback.locator('[data-bar="2"]').focus();await fallback.keyboard.press('Enter');
  await fallback.locator('#de-write').focus();await fallback.keyboard.press('Enter');
  assert.match(await fallback.locator('#de-selected').textContent(),/D4/);
  assert.deepEqual(failures,[]);
  console.log(JSON.stringify({guidedAudio:true,spatialTap:true,transferNewTempoAndTheme:true,transferWrittenWithNativeControls:true,
    actualOscillators:audio.length,revisionPreserved:true,wrongRecapRejected:true,noCanvasKeyboard:true,errors:failures}));
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
