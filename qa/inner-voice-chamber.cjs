// Optional Chromium two-part playthrough; see smoke-field-studies.cjs for setup.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),{chromium}=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4242);
const base='http://127.0.0.1:'+port,url=base+'/inner-voice-chamber.html';
const server=process.env.INNER_STATIC_QA?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'}):
 spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let b;
 try{
  let ready=false;for(let i=0;i<55;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}
  assert.ok(ready,'Two-part dictation route not served');
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await b.newPage({viewport:{width:1440,height:970},reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await p.addInitScript(()=>{
   window.ivAudit=[];const orig=OscillatorNode.prototype.start;
   OscillatorNode.prototype.start=function(t){ivAudit.push({t,f:this.frequency.value,type:this.type});return orig.call(this,t);};
  });
  if(process.env.INNER_STATIC_QA)await p.goto(url);else{await p.goto(base);await p.locator('a[href$="inner-voice-chamber.html"]').first().click();}
  const canvas=p.locator('#iv-canvas[data-iv-renderer=perspective]');await canvas.waitFor({timeout:5000});assert.ok(await p.locator('#iv-transfer').isDisabled());
  const widths=[];
  for(const w of [1440,940,720,390,320]){
   await p.setViewportSize({width:w,height:970});await p.waitForTimeout(45);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);widths.push(w);
  }
  await p.setViewportSize({width:1440,height:975});
  await p.locator('[data-source=lower]').click();await p.waitForFunction(()=>ivAudit.length===10);await p.locator('#iv-stop').click();
  const [x,y]=await p.evaluate(async()=>{
   const {chamberProject,chamberNotePoint}=await import('./src/inner-voice-chamber-scene.js');
   const r=document.querySelector('#iv-canvas').getBoundingClientRect();
   return chamberNotePoint(chamberProject(Math.round(r.width),Math.round(r.height)),'lower',3,55);
  });
  await canvas.click({position:{x,y}});
  assert.equal(await p.locator('[data-voice=lower]').getAttribute('aria-pressed'),'true');
  assert.equal(await p.locator('#iv-note-3').inputValue(),'55');
  const id=()=>p.locator('#iv-ticket').textContent().then(x=>x.split(' / ')[1].toLowerCase());
  const spec=async()=>await p.evaluate(async(id)=>{
   const {STUDY,TRANSFERS}=await import('./src/inner-voice-chamber-model.js');return [STUDY,...TRANSFERS].find(t=>t.id===id);
  },await id());
  async function enter(item){
   for(const v of ['upper','lower']){
    await p.locator('[data-voice='+v+']').click();
    for(const n of item[v]){
     await p.locator('#iv-note-'+n.at).selectOption(String(n.pitch));
     await p.locator('#iv-length-'+n.at).selectOption(String(n.length));
    }
   }
  }
  await enter(await spec());await p.locator('#iv-grade').click();
  assert.equal(await p.locator('#iv-result').getAttribute('data-state'),'pass');
  if(process.env.INNER_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-inner-desktop.png',fullPage:true});
  await p.locator('#iv-transfer').click();
  assert.ok(await p.locator('[data-source=upper]').isHidden());assert.ok(await p.locator('[data-source=lower]').isHidden());
  assert.equal(await canvas.getAttribute('data-iv-hints'),'none');
  await p.locator('#iv-grade').click();assert.match(await p.locator('#iv-status').textContent(),/先完整听/);
  await p.evaluate(()=>ivAudit.length=0);
  await p.locator('[data-source=both]').click();
  await p.waitForFunction(()=>ivAudit.length===18);
  assert.equal(await canvas.getAttribute('data-iv-playback'),'neutral');
  const observed=await p.evaluate(()=>ivAudit);
  assert.equal(observed.filter(n=>n.type==='triangle').length,8);
  await p.waitForFunction(()=>document.querySelector('#iv-audio-status').textContent.includes('完毕'));
  const challenge=await spec();const bad={...challenge,lower:challenge.lower.map((n,i)=>i===0?{...n,pitch:n.pitch+1}:n)};
  await enter(bad);await p.locator('#iv-grade').click();assert.equal(await p.locator('#iv-result').getAttribute('data-state'),'retry');
  assert.match(await p.locator('#iv-status').textContent(),/首次盲听/);
  await enter(challenge);await p.locator('#iv-grade').click();assert.equal(await p.locator('#iv-result').getAttribute('data-state'),'pass');
  assert.match(await p.locator('#iv-status').textContent(),/复盘/);
  await p.setViewportSize({width:320,height:900});
  if(process.env.INNER_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-inner-mobile.png',fullPage:true});
  await p.locator('#iv-next').click();assert.notEqual(await id(),challenge.id);
  const fallback=await b.newPage();
  await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await fallback.goto(url);assert.ok(await fallback.locator('#iv-fallback').isVisible());
  const select=fallback.locator('#iv-note-0');await select.focus();await fallback.keyboard.press('ArrowDown');assert.notEqual(await select.inputValue(),'');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({widths,safeGuideSoloOscillators:10,scoredFullMixOscillators:observed.length,matchedTimbreFundamentals:8,visualNeutral:true,twoSpatialEditableStrata:true,practicePass:true,transferFirstAttemptAndReview:true,nextDistinct:true,keyboardAndCanvasFallback:true,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
