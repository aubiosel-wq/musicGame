// Optional Chromium proof; QA_STATIC=1 uses direct temporary HTTP before registry wiring.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
function project(w,h,a){
  const eye=[3.15,6.8,-14.8],dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),unit=a=>a.map(n=>n/Math.hypot(...a));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const f=unit(eye.map(x=>-x)),r=unit(cross([0,1,0],f)),u=cross(f,r),v=a.map((n,i)=>n-eye[i]);
  const z=Math.min(w/15.05,h/8.8)*Math.hypot(...eye)/dot(v,f);
  return {x:w*.5+z*dot(v,r),y:h*.51-z*dot(v,u)};
}
(async()=>{
  const root=resolve(__dirname,'..'),M=await import(root+'/src/teaching-studio-model.js');
  const port=Number(process.env.QA_PORT||4296),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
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
        (window.teachSources||=[]).push({when,hz:this.frequency.value});return start.call(this,when);
      };
    });
    await p.goto(origin+'/');
    if(direct)await p.goto(origin+'/teaching-studio.html');
    else{
      await p.getByRole('button',{name:'Open navigation'}).tap();
      await p.locator('a[href="./teaching-studio.html"]').click();
      await p.waitForURL(origin+'/teaching-studio.html');
    }
    const canvas=p.locator('#teach-canvas');await canvas.waitFor();
    assert.ok(await p.locator('#teach-practice').isDisabled());
    assert.ok(await p.locator('#teach-retest').isDisabled());
    async function play(kind,work,opts={}){
      await p.evaluate(()=>window.teachSources=[]);
      await p.locator('#teach-'+kind).tap();
      await p.waitForFunction(()=>window.teachSources.length>=8);
      const rec=await p.evaluate(()=>window.teachSources);
      const plan=M.makePlayback(work,opts,kind);
      const at=Math.min(...rec.map(({when})=>when));
      const marker={clock:560,teacher:795,learner:355};
      assert.equal(rec.length,plan.events.reduce((n,{seat})=>n+(seat==='clock'?1:2),0));
      for(const e of plan.events)assert.ok(rec.some(n=>n.hz===marker[e.seat]&&Math.abs(n.when-at-e.time)<1e-6));
      await p.getByText('播放完成。',{exact:true}).waitFor({timeout:12000});
      return rec;
    }
    const baseline=await play('baseline',M.GUIDE);
    assert.match(await p.locator('#teach-baseline-report').textContent(),/漏 2，多击 2/);
    await p.locator('#teach-observe').fill('第 4 格多敲，第 5 格漏敲。');
    // Bring canvas back on-screen; pointer uses Three-D world coordinates.
    await canvas.scrollIntoViewIfNeeded();
    const {width,height}=await canvas.boundingBox();
    await canvas.tap({position:project(width,height,[-5.7+(2+.5)*11.4/7,-.36,-2.35])});
    assert.equal(await p.locator('#teach-cuts [data-at="2"]').getAttribute('aria-pressed'),'true');
    await canvas.focus();await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowRight');await p.keyboard.press('Enter');
    assert.equal(await p.locator('#teach-cuts [data-at="4"]').getAttribute('aria-pressed'),'true');
    await p.locator('#teach-feedback').fill('先数两组短拍，第三组开头再敲。');
    const tempo=async(value)=>p.locator('#teach-tempo').evaluate((input,n)=>{
      input.value=String(n);input.dispatchEvent(new Event('input',{bubbles:true}));
    },value);
    await tempo(80);
    await play('practice',M.GUIDE,{tempo:80,cuts:[2,4]});
    assert.match(await p.locator('#teach-practice-report').textContent(),/不计为复测/);
    const after=await play('retest',M.GUIDE,{tempo:80,cuts:[2,4]});
    assert.equal(after.some(({hz})=>hz===795),false);
    const clockPattern=(r)=>{const steps=r.filter(({hz})=>hz===560);return steps.map(({when})=>Math.round((when-steps[0].when)*1000));};
    assert.deepEqual(clockPattern(after),clockPattern(baseline));
    assert.equal(await p.locator('#teach-verify-report').getAttribute('data-improved'),'true');
    await p.locator('#teach-transfer').tap();
    assert.match(await p.locator('#teach-case').textContent(),/Mei/);
    assert.ok(await p.locator('#teach-retest').isDisabled());
    await play('baseline',M.TRANSFERS[0]);
    assert.match(await p.locator('#teach-baseline-report').textContent(),/命中 4\/4.*多击 2/);
    await p.locator('#teach-feedback').fill('先放慢，听第二个大拍再敲。');
    await tempo(85);
    await play('practice',M.TRANSFERS[0],{tempo:85});
    assert.match(await p.locator('#teach-practice-report').textContent(),/多击 0/);
    await play('retest',M.TRANSFERS[0],{tempo:85});
    assert.equal(await p.locator('#teach-verify-report').getAttribute('data-improved'),'false');
    assert.match(await p.locator('#teach-verify-report').textContent(),/第二次 4\/4 命中，多击 2/);
    await p.locator('#teach-next').tap();
    assert.match(await p.locator('#teach-case').textContent(),/Rui/);
    await p.setViewportSize({width:320,height:750});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=1));
    assert.deepEqual(errors,[]);
    const fallback=await browser.newPage();
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await fallback.goto(origin+'/teaching-studio.html');
    assert.ok(await fallback.locator('#teach-fallback').isVisible());
    assert.ok(await fallback.locator('#teach-baseline').isEnabled());
    console.log(JSON.stringify({registeredEntry:!direct,canvasTouchAndKeyboardGrouping:true,webAudioSchedule:true,
      originalTempoAndNoCuesVerified:true,guidedImprovement:true,easierPracticeCounterexample:true,
      changedCaseAndNext:true,mobile320NoOverflow:true,fallback:true,pageErrors:errors}));
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
