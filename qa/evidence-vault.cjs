// Optional Chromium evidence playthrough. See smoke-field-studies.cjs for setup.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process'),{resolve}=require('node:path'),{chromium}=require('playwright');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4236);
const base='http://127.0.0.1:'+port,url=base+'/evidence-vault.html';
const server=process.env.EVIDENCE_STATIC_QA?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'}):
 spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let b;
 try{
  let ready=false;
  for(let i=0;i<55;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await wait(55);}
  assert.ok(ready,'Evidence route not served');
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await b.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce'});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await p.addInitScript(()=>{
   const start=AudioBufferSourceNode.prototype.start;window.evAudit=[];
   AudioBufferSourceNode.prototype.start=function(t,offset){evAudit.push({offset,duration:this.buffer.duration,peak:Math.max(...this.buffer.getChannelData(0).slice(0,1900))});return start.call(this,t,offset);};
  });
  if(process.env.EVIDENCE_STATIC_QA)await p.goto(url);else{await p.goto(base);await p.locator('a[href$="evidence-vault.html"]').first().click();}
  const canvas=p.locator('#ev-canvas[data-ev-renderer=perspective]');await canvas.waitFor({timeout:5000});
  assert.ok(await p.locator('#ev-transfer').isDisabled());
  const widths=[];
  for(const w of [1440,930,720,390,320]){
   await p.setViewportSize({width:w,height:970});await p.waitForTimeout(45);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),w);widths.push(w);
  }
  await p.setViewportSize({width:1440,height:960});
  const [x,y]=await p.evaluate(async()=>{
   const {vaultCamera,cardPoint}=await import('./src/evidence-vault-scene.js');
   const r=document.querySelector('#ev-canvas').getBoundingClientRect();
   return cardPoint(vaultCamera(Math.round(r.width),Math.round(r.height)),4);
  });
  await canvas.click({position:{x,y}});
  assert.match(await p.locator('#ev-object-title').textContent(),/便笺/);
  await p.locator('#ev-cite-text').click();assert.equal(await p.locator('#ev-support').inputValue(),'h-letter');
  await p.locator('[data-card=h-reel]').click();
  await p.locator('#ev-transcript summary').click();assert.equal(await p.locator('#ev-transcript-list li').count(),8);
  await p.locator('#ev-cursor').fill('1.7');
  await p.locator('#ev-start').click();
  await p.waitForFunction(()=>window.evAudit.length===1&&Number(document.querySelector('#ev-cursor').value)>1.75);
  await p.locator('#ev-mark').click();
  await p.locator('#ev-start').click();
  const audio=await p.evaluate(()=>evAudit[0]);assert.equal(audio.offset,1.7);assert.ok(audio.peak>.25);
  assert.equal(await p.locator('#ev-audio').inputValue(),'h-reel');
  await p.locator('#ev-detail').selectOption('slower');
  await p.locator('#ev-role').selectOption('witness');await p.locator('#ev-limit').selectOption('medium');
  await p.locator('#ev-reflection').fill('这种开阔的收句让我觉得有停顿感；不能证明作曲者一直这样要求。');
  await p.locator('#ev-grade').click();
  assert.equal(await p.locator('#ev-result').getAttribute('data-state'),'pass');
  assert.match(await p.locator('#ev-results').textContent(),/不参与客观评分/);
  if(process.env.EVIDENCE_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-evidence-desktop.png',fullPage:true});
  await p.locator('#ev-transfer').click();assert.ok(await p.locator('#ev-coach').isHidden());
  await p.locator('[data-card=g-demo]').click();
  await p.locator('#ev-cursor').fill('2.4');await p.locator('#ev-mark').click();
  await p.locator('#ev-detail').selectOption('gaps');
  await p.locator('#ev-support').selectOption('g-report');await p.locator('#ev-role').selectOption('witness');
  await p.locator('#ev-limit').selectOption('cause');
  await p.locator('#ev-grade').click();assert.equal(await p.locator('#ev-result').getAttribute('data-state'),'retry');
  await p.locator('[data-card=g-cylinder]').click();
  await p.locator('#ev-cursor').fill('2.45');await p.locator('#ev-mark').click();await p.locator('#ev-grade').click();
  assert.equal(await p.locator('#ev-result').getAttribute('data-state'),'pass');
  await p.setViewportSize({width:320,height:930});
  if(process.env.EVIDENCE_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-evidence-mobile.png',fullPage:true});
  const fallback=await b.newPage();
  await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await fallback.goto(url);assert.ok(await fallback.locator('#ev-fallback').isVisible());
  const cursor=fallback.locator('#ev-cursor');await cursor.focus();await fallback.keyboard.press('ArrowRight');
  assert.equal(await cursor.inputValue(),'0.05');
  const button=fallback.locator('[data-card=h-log]');await button.focus();await fallback.keyboard.press('Enter');
  assert.match(await fallback.locator('#ev-object-title').textContent(),/舞监/);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({widths,perspectiveSelect:true,actualAudioCapture:audio,openReflectionUnscored:true,originalTimestampBound:true,retroAudioFails:true,newPacketPass:true,keyboardAndCanvasFallback:true,errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
