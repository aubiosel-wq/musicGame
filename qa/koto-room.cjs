// Optional Chromium acceptance; QA_STATIC=1 tests direct entry before registry.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
function project(w,h,a){
  const e=[2.8,7.5,-14.9],dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),unit=a=>a.map(v=>v/Math.hypot(...a));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const f=unit(e.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r),v=a.map((x,i)=>x-e[i]);
  const z=Math.min(w/16.1,h/8.9)*Math.hypot(...e)/dot(v,f);
  return {x:w*.5+z*dot(v,r),y:h*.495-z*dot(v,u)};
}
(async()=>{
  const root=resolve(__dirname,'..'),M=await import(root+'/src/koto-room-model.js');
  const port=Number(process.env.QA_PORT||4304),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
  const server=direct?spawn('python3',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root}):
    spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    let ready=false;for(let i=0;i<60;i++){
      try{if((await fetch(origin+'/')).ok){ready=true;break;}}catch{/* starting */}
      await new Promise(r=>setTimeout(r,100));
    }
    assert.ok(ready);
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce',hasTouch:true});
    const errors=[];p.on('pageerror',e=>errors.push(String(e)));
    p.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400&&!r.url().endsWith('/favicon.ico'))errors.push(r.status()+' '+r.url());});
    await p.addInitScript(()=>{
      const start=OscillatorNode.prototype.start;
      OscillatorNode.prototype.start=function(when=0){
        (window.kotoAudio||=[]).push({when,hz:this.frequency.value});return start.call(this,when);
      };
    });
    await p.goto(origin+'/');
    if(direct)await p.goto(origin+'/koto-room.html');
    else{
      await p.getByRole('button',{name:'Open navigation'}).tap();
      await p.locator('a[href="./koto-room.html"]').click();
      await p.waitForURL(origin+'/koto-room.html');
    }
    const canvas=p.locator('#koto-canvas');await canvas.waitFor();
    assert.equal(await p.locator('[data-string]').count(),13);
    assert.match(await p.locator('#koto-reading').textContent(),/目标 D3/);
    const rect=await canvas.boundingBox();
    const first=project(rect.width,rect.height,[M.bridgeX(M.COACH.start[0]),.34,2.65]);
    const destination=project(rect.width,rect.height,[M.bridgeX(M.COACH.target[0]),.34,2.65]);
    await p.mouse.move(rect.x+first.x,rect.y+first.y);await p.mouse.down();
    await p.mouse.move(rect.x+destination.x,rect.y+destination.y,{steps:5});await p.mouse.up();
    assert.ok(Math.abs(Number(await p.locator('#koto-offset').inputValue())+70)<=5);
    const afterDrag=Number(await p.locator('#koto-offset').inputValue());
    await canvas.focus();await p.keyboard.press('ArrowUp');
    assert.equal(Number(await p.locator('#koto-offset').inputValue()),afterDrag+5);
    await p.keyboard.press('ArrowRight');
    assert.equal(await p.locator('[data-string="1"]').getAttribute('aria-pressed'),'true');
    assert.ok(await p.locator('#koto-offset').isDisabled());
    const tune=async(s,i)=>{
      await p.locator('[data-string="'+i+'"]').tap();
      await p.locator('#koto-offset').evaluate((slider,v)=>{
        slider.value=String(v);slider.dispatchEvent(new Event('input',{bubbles:true}));
      },M.cents(s.target[i],s.start[i]));
    };
    for(const i of M.COACH.adjustable)await tune(M.COACH,i);
    await p.locator('#koto-submit').tap();
    assert.match(await p.locator('#koto-result-title').textContent(),/全部进入容差/);
    await p.locator('#koto-transfer').tap();
    assert.match(await p.locator('#koto-title').textContent(),/E♭3/);
    assert.ok(await p.locator('#koto-submit').isDisabled());
    const trial=M.TRANSFERS[0];
    for(const i of trial.adjustable){
      await p.locator('[data-string="'+i+'"]').tap();
      assert.match(await p.locator('#koto-reading').textContent(),/误差已隐藏/);
      const neutral=await canvas.evaluate(c=>c.toDataURL());
      await p.evaluate(()=>window.kotoAudio=[]);
      await p.locator('#koto-compare').tap();
      await p.waitForFunction(()=>window.kotoAudio.length===10);
      const scheduled=await p.evaluate(()=>window.kotoAudio);
      const t0=Math.min(...scheduled.map(({when})=>when));
      assert.ok(scheduled.some(({hz,when})=>Math.abs(hz-M.frequency(trial.target[i]))<.001&&Math.abs(when-t0)<1e-6));
      assert.ok(scheduled.some(({hz,when})=>Math.abs(hz-M.frequency(trial.start[i]))<.001&&Math.abs(when-t0-.83)<1e-6));
      assert.equal(await canvas.evaluate(c=>c.toDataURL()),neutral,'comparison should not repaint target bridge in blind mode');
      await p.getByText('目标已听完。',{exact:true}).waitFor({timeout:6000});
      await tune(trial,i);
    }
    await p.evaluate(()=>window.kotoAudio=[]);
    await p.locator('#koto-phrase').tap();
    await p.waitForFunction(()=>window.kotoAudio.length===60);
    const notes=await p.evaluate(()=>window.kotoAudio);
    const start=Math.min(...notes.map(({when})=>when));
    for(const event of M.makePlan(trial,trial.target.map((m,i)=>M.cents(m,trial.start[i])),0,'phrase').events){
      assert.ok(notes.some(({hz,when})=>Math.abs(hz-event.frequency)<.001&&Math.abs(when-start-event.when)<1e-6));
    }
    await p.locator('#koto-submit').tap();
    assert.match(await p.locator('#koto-result-title').textContent(),/全部进入容差/);
    assert.ok(await p.locator('#koto-offset').isDisabled());
    await p.locator('#koto-next').tap();
    assert.match(await p.locator('#koto-title').textContent(),/C3/);
    await p.setViewportSize({width:320,height:750});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=1));
    assert.deepEqual(errors,[]);
    const fallback=await browser.newPage();
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await fallback.goto(origin+'/koto-room.html');
    assert.ok(await fallback.locator('#koto-fallback').isVisible());
    assert.ok(await fallback.locator('#koto-offset').isEnabled());
    console.log(JSON.stringify({registeredEntry:!direct,perspectiveBridgeDrag:true,nativeKeyboardAndTouch:true,
      exactGuidedTuning:true,realBlindABPlucks:true,blindBridgeNotRevealed:true,originalPhraseReplaysTunedStrings:true,
      retunedAndNext:true,mobile320NoOverflow:true,fallback:true,pageErrors:errors}));
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
