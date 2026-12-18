// Optional Chromium acoustics playthrough; see smoke-field-studies.cjs for dependencies.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {chromium}=require('playwright');
const root=require('node:path').resolve(__dirname,'..');
const port=Number(process.env.QA_PORT||4222);
const url='http://127.0.0.1:'+port+'/acoustics-lab.html';
const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let b;
 try {
  for(let i=0;i<30;i++){try{if((await fetch(url)).ok)break}catch{} await wait(50);}
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await b.newPage({viewport:{width:1440,height:980},reducedMotion:'reduce',deviceScaleFactor:1});
  const errors=[]; p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await p.addInitScript(()=>{
   const Native=window.AudioContext, osc=AudioContext.prototype.createOscillator, target=AudioParam.prototype.setTargetAtTime;
   window.acAudit={frequency:[],gain:[]};
   window.AudioContext=class extends Native{createOscillator(){
     const node=osc.call(this),start=node.start;
     node.start=function(...args){acAudit.frequency.push(this.frequency.value);return start.apply(this,args)};
     return node;
   }};
   AudioParam.prototype.setTargetAtTime=function(v,...rest){acAudit.gain.push(v);return target.call(this,v,...rest)};
  });
  await p.goto(url);
  assert.equal(await p.locator('#ac-canvas').getAttribute('data-ac-renderer'),'perspective');
  assert.ok(await p.locator('#ac-trial-mode').isDisabled());
  const ranges=[];
  for(const w of [1440,1100,900,700,390,320]){
   await p.setViewportSize({width:w,height:980}); await p.waitForTimeout(55);
   const size=await p.evaluate(()=>({viewport:innerWidth,body:document.documentElement.scrollWidth,canvas:document.querySelector('canvas').width}));
   assert.equal(size.viewport,size.body);
   assert.ok(size.canvas>200);
   ranges.push(size);
  }
  const range=p.locator('#ac-pickup');
  async function move(k){
   await range.fill(String(k));
   assert.equal(await p.locator('#ac-position').textContent(),(k/10).toFixed(1)+'% L');
  }
  await p.setViewportSize({width:1440,height:980});
  await p.locator('#ac-record').click(); assert.match(await p.locator('#ac-status').textContent(),/先激振/);
  await p.locator('#ac-excite').click();
  await p.locator('#ac-audio').click();
  await p.waitForFunction(()=>acAudit.frequency.includes(220));
  await p.waitForTimeout(60);
  const canvas=p.locator('#ac-canvas');
  const before=Number(await range.inputValue());
  await canvas.click({position:{x:Math.floor((await canvas.boundingBox()).width*.53),y:Math.floor((await canvas.boundingBox()).height*.64)}});
  const after=Number(await range.inputValue());
  assert.notEqual(before,after);
  await move(500);assert.equal(await p.locator('#ac-amplitude').textContent(),'0.0%');
  assert.equal(await p.evaluate(()=>acAudit.gain.at(-1)),0);
  await p.locator('#ac-record').click();assert.match(await p.locator('#ac-title').textContent(),/回来/);
  await move(250);assert.equal(await p.locator('#ac-amplitude').textContent(),'100.0%');
  assert.equal(await p.evaluate(()=>acAudit.gain.at(-1)),.17);
  await p.locator('#ac-record').click();
  await p.locator('#ac-harmonic').selectOption('1'); await move(500);
  assert.match(await p.locator('#ac-frequency').textContent(),/110 Hz/);
  assert.equal(await p.evaluate(()=>acAudit.frequency.at(-1)),110);
  await p.locator('#ac-record').click();
  assert.ok(await p.locator('#ac-trial-mode').isEnabled());
  await p.locator('#ac-trial-mode').click();
  assert.ok(await p.locator('#ac-telemetry').isHidden());
  assert.ok(await p.locator('#ac-notes').isHidden());
  assert.ok(await p.locator('#ac-excite').isHidden());
  assert.ok(await p.locator('#ac-audio').isHidden());
  assert.ok(await p.locator('#ac-mode-legend').isHidden());
  assert.equal(await p.locator('#ac-harmonic').inputValue(),'');
  const beforeBrief=await p.locator('#ac-brief').textContent();
  await p.locator('#ac-harmonic').selectOption('1'); await move(500);
  await p.locator('#ac-record').click();
  assert.equal(await p.locator('#ac-result').getAttribute('data-result'),'retry');
  await p.locator('#ac-next').click();
  const brief=await p.locator('#ac-brief').textContent();
  assert.notEqual(beforeBrief,brief);
  const [,f1,fn]=brief.match(/基频为 (\d+) Hz，故障信号测得 (\d+) Hz/);
  const [,k]=(await p.locator('#ac-title').textContent()).match(/第 (\d+) 个/);
  await p.locator('#ac-harmonic').selectOption(String(fn/f1));
  await move(Math.round(k/(fn/f1)*200)*5);
  await p.locator('#ac-record').click();
  assert.equal(await p.locator('#ac-result').getAttribute('data-result'),'pass');
  await p.setViewportSize({width:320,height:850});await p.waitForTimeout(65);
  const mobile=await b.newPage({viewport:{width:390,height:820},hasTouch:true,isMobile:true});
  await mobile.goto(url);
  const mobCanvas=mobile.locator('#ac-canvas');
  const m=await mobCanvas.boundingBox();
  await mobile.touchscreen.tap(m.x+m.width*.55,m.y+m.height*.62);
  assert.notEqual(await mobile.locator('#ac-pickup').inputValue(),'320');
  const mobileRange=mobile.locator('#ac-pickup');
  await mobileRange.focus();const selected=Number(await mobileRange.inputValue());await mobile.keyboard.press('ArrowRight');
  assert.equal(Number(await mobileRange.inputValue()),selected+5);
  const fallback=await b.newPage();
  await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null});
  await fallback.goto(url);
  assert.ok(await fallback.locator('#ac-no-canvas').isVisible());
  await fallback.locator('#ac-excite').click();
  await fallback.locator('#ac-pickup').fill('500');
  await fallback.locator('#ac-record').click();
  assert.match(await fallback.locator('#ac-title').textContent(),/回来/);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({ranges,realWebAudio:[220,110],pickupAmplitude:[0,.17],visualPointer:true,touchAndKeyboard:true,passingAndFailingBlindTrials:true,fallback:true,pageErrors:errors},null,2));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
