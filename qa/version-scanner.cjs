// Chromium acceptance; QA_STATIC=1 checks direct entry before registry.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
function project(w,h,a){
  const E=[1.6,7.1,-12.9],dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),unit=a=>a.map(v=>v/Math.hypot(...a));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const f=unit(E.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r),v=a.map((x,i)=>x-E[i]);
  const z=Math.min(w/14.6,h/8)*Math.hypot(...E)/dot(v,f);return {x:w*.5+z*dot(v,r),y:h*.53-z*dot(v,u)};
}
(async()=>{
  const root=resolve(__dirname,'..'),M=await import(root+'/src/version-scanner-model.js');
  const port=Number(process.env.QA_PORT||4346),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
  const server=direct?spawn('python3',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root}):spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    let ready=false;
    for(let i=0;i<60;i++){try{if((await fetch(origin+'/')).ok){ready=true;break;}}catch{} await new Promise(r=>setTimeout(r,100));}
    assert.ok(ready);
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',hasTouch:true});
    const errors=[];p.on('pageerror',e=>errors.push(String(e)));
    p.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400&&!r.url().endsWith('/favicon.ico'))errors.push(r.status()+' '+r.url());});
    await p.addInitScript(()=>{
      const old=OscillatorNode.prototype.start;
      OscillatorNode.prototype.start=function(when=0){(window.vsAudio||=[]).push({when,hz:this.frequency.value});return old.call(this,when);};
    });
    await p.goto(origin+'/');
    if(direct)await p.goto(origin+'/version-scanner.html');
    else{
      await p.getByRole('button',{name:'Open navigation'}).tap();
      await p.locator('a[href="./version-scanner.html"]').click();
      await p.waitForURL(origin+'/version-scanner.html');
    }
    const b=id=>p.locator('#vs-'+id),canvas=b('canvas');await canvas.waitFor();
    const r=await canvas.boundingBox(),at=project(r.width,r.height,[-4.57+2*2.22,.29,-1.84]);
    await p.touchscreen.tap(r.x+at.x,r.y+at.y);assert.equal(await b('slot').inputValue(),'2');
    assert.match(await b('sources').innerHTML(),/813072077-0005.*9823136/);
    const two=await b('reduction').innerHTML();await b('overlay').check();
    assert.notEqual(await b('reduction').innerHTML(),two);
    const first=M.CASES[0];
    for(const [j,id] of first.sources.entries()){
      await p.evaluate(()=>window.vsAudio=[]);await b(j===0?'a':'b').tap();
      const events=M.sonify(first,id);
      await p.waitForFunction(k=>window.vsAudio.length===k,events.length);
      const audio=await p.evaluate(()=>window.vsAudio),t=audio[0].when;
      events.forEach((e,i)=>{assert.ok(Math.abs(audio[i].hz-e.hz)<.001);assert.ok(Math.abs(audio[i].when-t-e.at)<1e-6);});
      await b('stop').tap();
    }
    await b('work').selectOption('847');await b('source').selectOption('berlin');await b('slot').selectOption('0');
    await b('observation').selectOption('insertion');await b('submit').tap();
    assert.match(await b('result-title').textContent(),/作品、证本、位置/);assert.ok(await b('transfer').isDisabled());
    await b('work').selectOption('846');await b('source').selectOption('zurich');
    await p.locator('[data-slot="2"]').focus();await p.keyboard.press('Enter');
    await b('submit').tap();assert.match(await b('result-title').textContent(),/证据链完整/);
    await b('transfer').tap();
    assert.match(await b('sources').innerHTML(),/10991109.*813072077-0004/);
    assert.ok(await b('a').isDisabled()&&await b('b').isDisabled());
    await b('work').selectOption('846');await b('source').selectOption('yale');await b('slot').selectOption('2');
    await b('observation').selectOption('shorthand');await b('submit').tap();
    assert.match(await b('result-title').textContent(),/更正：位置/);
    await p.locator('[data-slot="3"]').tap();await b('submit').tap();
    assert.match(await b('result-title').textContent(),/证据链完整/);
    assert.match(await b('proof').textContent(),/第 7 小节.*不代表/);
    assert.equal(await p.locator('img').count(),0);assert.deepEqual(errors,[]);
    if(process.env.QA_SCREEN)await p.screenshot({path:process.env.QA_SCREEN,fullPage:true});
    const fb=await browser.newPage({viewport:{width:320,height:800},hasTouch:true});
    await fb.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await fb.goto(origin+'/version-scanner.html');assert.ok(await fb.locator('#vs-fallback').isVisible());
    assert.ok(await fb.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
    await fb.locator('[data-slot="2"]').tap();assert.equal(await fb.locator('#vs-slot').inputValue(),'2');
    console.log('M46 QA passed: 3D scan target, SVG overlay, exact bass-only A/B, work/witness/location rejection, changed source and notation question, provenance links and 320px no-Canvas.');
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
