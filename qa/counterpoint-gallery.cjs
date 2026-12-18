// Optional Chromium counterpoint playthrough. See smoke-field-studies.cjs for Playwright setup.
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {chromium}=require('playwright');
const {resolve}=require('node:path');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4227);
const base='http://127.0.0.1:'+port;
const url=base+'/counterpoint-gallery.html';
const server=process.env.CP_STATIC_QA
  ? spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'})
  : spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:'ignore'});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const valid={
 iris:[57,54,57,57,59,57,55,61,62], glass:[50,47,50,50,54,55,57,57,55],
 jade:[60,57,58,58,60,62,64,64,65], cinder:[58,55,58,58,60,58,56,62,63],
};
(async()=>{
 let b;
 try {
  let ready=false;
  for(let i=0;i<50;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{} await wait(65);}
  assert.equal(ready,true,'Counterpoint route not served');
  b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
  const p=await b.newPage({viewport:{width:1440,height:980},reducedMotion:'reduce'});
  const errors=[]; p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  await p.addInitScript(()=>{
   const orig=OscillatorNode.prototype.start;
   window.cpVoices=[];
   OscillatorNode.prototype.start=function(t){cpVoices.push([t,this.frequency.value]);return orig.call(this,t);};
  });
  if(!process.env.CP_STATIC_QA){
    await p.goto(base);
    const link=p.locator('a[href$="counterpoint-gallery.html"]').first();
    await link.click();
  }else await p.goto(url);
  const stage=p.locator('#cp-canvas');
  await p.locator('#cp-canvas[data-cp-renderer=perspective]').waitFor({timeout:5000});
  assert.equal(await stage.getAttribute('data-cp-renderer'),'perspective');
  assert.equal(await p.locator('#cp-transfer').isDisabled(),true);
  const widths=[];
  for(const width of [1440,960,720,390,320]){
   await p.setViewportSize({width,height:980}); await p.waitForTimeout(50);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   widths.push(width);
  }
  await p.setViewportSize({width:1440,height:980});
  await p.locator('[data-play=cantus]').click();
  await p.waitForFunction(()=>cpVoices.length===10);
  await p.locator('#cp-stop').click();
  await p.locator('[data-play=upper]').click();
  await p.waitForFunction(()=>cpVoices.length===26);
  await p.locator('#cp-stop').click();
  const positions=await stage.boundingBox();
  const at=p.locator('#cp-note-5');
  // Coordinate of note A3 at slot 5 in this view, projected independently.
  const dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0);
  const sub=(a,b)=>a.map((n,i)=>n-b[i]);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=(v)=>v.map(n=>n/Math.hypot(...v));
  const eye=[3.15,7.8,-14.8],forward=unit(sub([0,2.6,4.2],eye));
  const right=unit(cross([0,1,0],forward)),up=cross(forward,right);
  const delta=sub([1.44,.42+(57-48+1)*.177,3.65],eye);
  const f=Math.min(Math.round(positions.width)*1.43,Math.round(positions.height)*3.1),z=dot(delta,forward);
  await stage.click({position:{x:positions.width*.5+f*dot(delta,right)/z,y:positions.height*.49-f*dot(delta,up)/z}});
  assert.equal(await at.inputValue(),'57');
  await p.locator('[data-play=both]').click();
  await p.waitForFunction(()=>cpVoices.length===54);
  await p.locator('#cp-stop').click();
  await p.locator('#cp-grade').click();
  assert.equal(await p.locator('#cp-result').getAttribute('data-state'),'pass');
  assert.equal(await p.locator('#cp-transfer').isEnabled(),true);
  if(process.env.CP_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-counterpoint-desktop.png',fullPage:true});
  await p.locator('#cp-transfer').click();
  assert.ok(await p.locator('#cp-hint').isHidden());
  assert.ok(await p.locator('#cp-result').isHidden());
  const key=(await p.locator('#cp-job').textContent()).split(' / ')[1].toLowerCase();
  const solution=valid[key];
  assert.ok(solution);
  for(const [i,n] of solution.entries())await p.locator('#cp-note-'+i).selectOption(String(n));
  assert.match(await p.locator('#cp-inspect-text').textContent(),/不在提交前提示/);
  assert.equal(await p.locator('[data-error=true]').count(),0);
  await p.locator('#cp-grade').click();
  assert.equal(await p.locator('#cp-result').getAttribute('data-state'),'pass');
  await p.setViewportSize({width:320,height:950});
  if(process.env.CP_SCREENSHOTS)await p.screenshot({path:'/tmp/musicgame-counterpoint-mobile.png',fullPage:true});
  await p.locator('#cp-next').click();
  assert.ok(!(await p.locator('#cp-job').textContent()).endsWith(key.toUpperCase()));
  assert.equal(await p.locator('#cp-note-0').inputValue(),'');
  await p.locator('#cp-note-0').focus();await p.keyboard.press('ArrowDown');
  assert.notEqual(await p.locator('#cp-note-0').inputValue(),'');
  await p.locator('#cp-grade').click();
  assert.equal(await p.locator('#cp-result').getAttribute('data-state'),'retry');
  assert.deepEqual(errors,[]);
  const fallback=await b.newPage();
  await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
  await fallback.goto(url);
  assert.ok(await fallback.locator('#cp-fallback').isVisible());
  await fallback.locator('#cp-note-5').selectOption('57');
  await fallback.locator('#cp-grade').click();
  assert.equal(await fallback.locator('#cp-result').getAttribute('data-state'),'pass');
  console.log(JSON.stringify({widths,pointerCreatesNote:true,keyboardEdit:true,voiceOscillators:[10,16,28],practicePass:true,blindNewCantusPass:true,retryAndFallback:true,pageErrors:errors}));
 }finally{await b?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
