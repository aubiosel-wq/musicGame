// Optional Chromium acceptance; use QA_STATIC=1 before Academy registration.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
function project(w,h,a){
  const e=[2.9,5.8,-16.1],dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),unit=a=>a.map(v=>v/Math.hypot(...a));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const f=unit(e.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r),v=a.map((x,i)=>x-e[i]);
  const z=Math.min(w/16.1,h/8.8)*Math.hypot(...e)/dot(v,f);
  return {x:w*.5+z*dot(v,r),y:h*.515-z*dot(v,u)};
}
(async()=>{
  const root=resolve(__dirname,'..'),M=await import(root+'/src/improv-session-model.js');
  const port=Number(process.env.QA_PORT||4286),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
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
      const set=AudioParam.prototype.setValueAtTime,start=OscillatorNode.prototype.start;
      const frequencies=new WeakMap();
      AudioParam.prototype.setValueAtTime=function(value,time){frequencies.set(this,value);return set.call(this,value,time);};
      OscillatorNode.prototype.start=function(when=0){
        (window.improvSources||=[]).push({when,hz:frequencies.get(this.frequency)??this.frequency.value});
        return start.call(this,when);
      };
    });
    await p.goto(origin+'/');
    if(direct)await p.goto(origin+'/improv-session.html');
    else{
      await p.getByRole('button',{name:'Open navigation'}).tap();
      await p.locator('a[href="./improv-session.html"]').click();
      await p.waitForURL(origin+'/improv-session.html');
    }
    const canvas=p.locator('#improv-canvas');await canvas.waitFor();
    const {width,height}=await canvas.boundingBox();
    await canvas.tap({position:project(width,height,[(13.18-16)*.72,(71-M.LOW)*.115-.72,-2.35])});
    assert.equal(await p.locator('[data-at="13"]').getAttribute('aria-pressed'),'true');
    assert.equal(await p.locator('#improv-pitch').inputValue(),'B4');
    await canvas.focus();await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowUp');await p.keyboard.press('Enter');
    assert.equal(await p.locator('#improv-grid [data-note=start]').count(),1);
    await p.keyboard.press('Backspace');
    assert.equal(await p.locator('#improv-grid [data-note=start]').count(),0);
    assert.ok(await p.locator('#improv-transfer').isDisabled());
    await p.locator('#improv-guide').tap();
    async function write(notes){
      for(const e of notes){
        await p.locator('[data-at="'+e.at+'"]').tap();
        await p.locator('#improv-pitch').fill(M.noteName(e.pitch));
        await p.locator('#improv-duration').selectOption(String(e.length));
        await p.locator('#improv-put').tap();
      }
    }
    const guide=M.exampleResponse(M.COACH,'seventh');
    await write(guide);
    await p.locator('#improv-submit').tap();
    assert.match(await p.locator('#improv-result-title').textContent(),/满足/);
    assert.match(await p.locator('#improv-result').innerText(),/属七音向下半音/);
    await p.locator('#improv-transfer').tap();
    assert.equal(await p.locator('#improv-guide').isVisible(),false);
    assert.match(await p.locator('#improv-chords').textContent(),/Am7 → D7 → Gmaj7/);
    const independent=M.TRANSFERS[0],response=M.exampleResponse(independent,'leading');
    await write(response);
    assert.ok(await p.locator('#improv-submit').isDisabled());
    await p.evaluate(()=>window.improvSources=[]);
    await p.locator('#improv-call').tap();
    await p.waitForFunction(()=>window.improvSources.length>10);
    const actualCall=await p.evaluate(()=>window.improvSources);
    const plan=M.musicPlan(independent,response,'call');
    const t0=Math.min(...actualCall.map(({when})=>when));
    for(const note of plan.events.filter(({seat})=>seat==='call')){
      assert.ok(actualCall.some((n)=>Math.abs(n.hz-M.hz(note.pitch))<.001&&Math.abs(n.when-t0-note.when)<1e-6));
    }
    const hats=actualCall.filter(({hz})=>hz===3260);
    assert.equal(hats.length,M.END);
    assert.ok(hats.every(({when},i)=>Math.abs(when-t0-i*plan.step)<1e-6));
    await p.getByText('播放完成。',{exact:true}).waitFor({timeout:12000});
    assert.ok(await p.locator('#improv-submit').isEnabled());
    await p.evaluate(()=>window.improvSources=[]);
    await p.locator('#improv-solo').tap();
    await p.waitForFunction(()=>window.improvSources.length>6);
    const actualSolo=await p.evaluate(()=>window.improvSources);
    const expectedSolo=M.musicPlan(independent,response,'solo');
    const soloStart=Math.min(...actualSolo.map(({when})=>when));
    assert.equal(actualSolo.length,expectedSolo.events.length*2);
    for(const e of expectedSolo.events)assert.ok(actualSolo.some(n=>Math.abs(n.hz-M.hz(e.pitch))<.001&&Math.abs(n.when-soloStart-e.when)<1e-6));
    await p.evaluate(()=>window.improvSources=[]);
    await p.locator('#improv-compare').tap();
    await p.waitForFunction(()=>window.improvSources.length>20);
    const ab=await p.evaluate(()=>window.improvSources);
    const abStart=Math.min(...ab.map(({when})=>when)),bStart=abStart+plan.duration+.4;
    for(const e of M.musicPlan(independent,response,'join').events.filter(({seat})=>seat==='lead')){
      assert.ok(ab.some(n=>Math.abs(n.hz-M.hz(e.pitch))<.001&&Math.abs(n.when-bStart-e.when)<1e-6));
      assert.ok(!ab.some(n=>Math.abs(n.hz-M.hz(e.pitch))<.001&&Math.abs(n.when-abStart-e.when)<1e-6&&
        !plan.events.some(k=>Math.abs(k.when-e.when)<1e-6&&['bass','keys'].includes(k.seat)&&
          (Math.abs(M.hz(k.pitch)-M.hz(e.pitch))<.001||Math.abs(M.hz(k.pitch)*2-M.hz(e.pitch))<.001||Math.abs(M.hz(k.pitch)*3-M.hz(e.pitch))<.001))));
    }
    await p.locator('#improv-submit').tap();
    assert.match(await p.locator('#improv-result-title').textContent(),/满足/);
    assert.match(await p.locator('#improv-result').innerText(),/属三音向上半音/);
    assert.ok(await p.locator('#improv-put').isDisabled());
    await p.locator('#improv-next').tap();
    assert.match(await p.locator('#improv-task').textContent(),/E♭ 大调/);
    const shifted=M.exampleResponse(M.TRANSFERS[1]).map((n,i)=>i<3?{...n,at:n.at+1}:n);
    await write(shifted);
    await p.locator('#improv-call').tap();
    await p.getByText('播放完成。',{exact:true}).waitFor({timeout:12000});
    await p.locator('#improv-submit').tap();
    assert.match(await p.locator('#improv-result').innerText(),/起始动机没有踩回应第 1 拍/);
    assert.deepEqual(await p.locator('#improv-result li').evaluateAll(rows=>rows.map(x=>x.dataset.pass)),['true','false','true']);
    await p.setViewportSize({width:320,height:750});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=1));
    assert.deepEqual(errors,[]);
    const fallback=await browser.newPage();
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await fallback.goto(origin+'/improv-session.html');
    assert.ok(await fallback.locator('#improv-fallback').isVisible());
    assert.ok(await fallback.locator('#improv-put').isEnabled());
    console.log(JSON.stringify({registeredEntry:!direct,canvasTouchAndKeyboard:true,guideSeventhAndTransferLeadingPaths:true,shiftedMotifEntranceRejected:true,
      evenEighthBacking:true,realCallAndSoloSchedule:true,abHasWrittenResponse:true,mobile320NoOverflow:true,fallback:true,pageErrors:errors}));
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
