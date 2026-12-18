// Optional end-to-end Chromium test. See smoke-field-studies.cjs for dependencies.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {spawn}=require('node:child_process');
const {chromium}=require('playwright');
const {resolve}=require('node:path');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4230);
const base='http://127.0.0.1:'+port,url=base+'/motif-studio.html';
const server=process.env.MOTIF_STATIC_QA
 ? spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'})
 : spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let b;
 try {
  let ready=false;
  for(let i=0;i<55;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(50);}
  assert.ok(ready,'Motif Studio route not served');
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await b.newPage({viewport:{width:1440,height:990},reducedMotion:'reduce',acceptDownloads:true});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await p.addInitScript(()=>{
   const orig=OscillatorNode.prototype.start;window.motifOsc=[];
   OscillatorNode.prototype.start=function(t){motifOsc.push([t,this.frequency.value]);return orig.call(this,t);};
  });
  if(!process.env.MOTIF_STATIC_QA){await p.goto(base);await p.locator('a[href$="motif-studio.html"]').first().click();}else await p.goto(url);
  const canvas=p.locator('#ms-canvas[data-ms-renderer=perspective]');await canvas.waitFor({timeout:5000});
  const widths=[];
  for(const w of [1440,960,720,390,320]){
   await p.setViewportSize({width:w,height:970});await p.waitForTimeout(45);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);
   widths.push(w);
  }
  await p.setViewportSize({width:1440,height:990});
  await p.locator('#ms-demo').click();
  assert.equal(await p.locator('#ms-note-0').inputValue(),'60');
  await p.locator('[data-track=B]').click();
  const [x,y]=await p.evaluate(async()=>{
   const scene=await import('./src/motif-studio-scene.js'),r=document.querySelector('#ms-canvas').getBoundingClientRect();
   return scene.noteTarget(scene.makeProject(Math.round(r.width),Math.round(r.height)),1,69);
  });
  await canvas.click({position:{x,y}});
  assert.equal(await p.locator('#ms-note-1').inputValue(),'69');
  const part=[{at:1,pitch:69,length:1},{at:3,pitch:65,length:1},{at:6,pitch:71,length:2}];
  async function enter(notes){
   for(const n of notes){
    await p.locator('#ms-note-'+n.at).selectOption(String(n.pitch));
    if(n.length===2)await p.locator('#ms-length-'+n.at).selectOption('2');
   }
  }
  await enter(part);
  await p.locator('#ms-intent').selectOption('contrast');
  await p.locator('#ms-grade').click();
  assert.match(await p.locator('#ms-results').textContent(),/形成对比/);
  assert.ok(await p.locator('#ms-practice').isEnabled());
  await p.locator('[data-play=both]').click();
  await p.waitForFunction(()=>motifOsc.length===14);
  const frequencies=await p.evaluate(()=>motifOsc.map(n=>Math.round(n[1])));
  assert.ok(frequencies.includes(262)&&frequencies.includes(440));
  await p.locator('#ms-stop').click();
  const promised=p.waitForEvent('download');
  await p.locator('#ms-export').click();const file=await promised;
  assert.match(file.suggestedFilename(),/\.mid$/);
  assert.equal((await fs.readFile(await file.path())).subarray(0,4).toString(),'MThd');
  if(process.env.MOTIF_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-motif-desktop.png',fullPage:true});
  await p.locator('#ms-practice').click();
  await enter([{at:0,pitch:63,length:1},{at:2,pitch:65,length:1},{at:3,pitch:70,length:2},{at:6,pitch:67,length:1}]);
  await p.locator('#ms-grade').click();
  assert.equal(await p.locator('#ms-result').getAttribute('data-state'),'pass');
  await p.locator('#ms-transfer').click();
  assert.ok(await p.locator('#ms-result').isHidden());
  assert.ok(await p.locator('#ms-hint').isHidden());
  const id=(await p.locator('#ms-ticket').textContent()).split(' / ')[1].toLowerCase();
  const transformed=await p.evaluate(async(id)=>{
   const mod=await import('./src/motif-studio-model.js');
   const caseData=mod.PROBLEMS.find(o=>o.id===id);
   return mod.transformPhrase(caseData.notes,caseData.rule);
  },id);
  await enter(transformed.map((q,i)=>({...q,pitch:i===0?q.pitch+1:q.pitch})));
  await p.locator('#ms-grade').click();
  assert.equal(await p.locator('#ms-result').getAttribute('data-state'),'needs-work');
  await enter(transformed);
  await p.locator('#ms-grade').click();assert.equal(await p.locator('#ms-result').getAttribute('data-state'),'pass');
  await p.locator('#ms-next').click();
  assert.ok(!(await p.locator('#ms-ticket').textContent()).endsWith(id.toUpperCase()));
  await p.setViewportSize({width:320,height:910});
  if(process.env.MOTIF_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-motif-mobile.png',fullPage:true});
  const fallback=await b.newPage();
  await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await fallback.goto(url);assert.ok(await fallback.locator('#ms-fallback').isVisible());
  const input=fallback.locator('#ms-note-0');
  await input.focus();await fallback.keyboard.press('ArrowDown');
  assert.notEqual(await input.inputValue(),'');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({widths,spatialPointer:true,keyboard:true,realAudioOscillators:14,midiHeader:'MThd',authoredAB:true,practicePass:true,transferIncorrectThenCorrect:true,nextDistinct:true,noCanvasFallback:true,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
