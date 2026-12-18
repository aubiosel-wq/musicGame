// Optional Chromium acceptance; set BROWSER_EXECUTABLE if needed. QA_STATIC=1
// tests the direct entry before its Academy menu registration.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
function project(w,h,a){
  const e=[3.1,5.9,-16.5],dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),norm=a=>a.map(v=>v/Math.hypot(...a));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const f=norm(e.map(x=>-x)),r=norm(cross([0,1,0],f)),u=cross(f,r),v=a.map((x,i)=>x-e[i]);
  const z=Math.min(w/15.4,h/9.5)*Math.hypot(...e)/dot(v,f);
  return {x:w*.5+z*dot(v,r),y:h*.5-z*dot(v,u)};
}
(async()=>{
  const root=resolve(__dirname,'..');
  const M=await import(root+'/src/transposition-theatre-model.js');
  const port=Number(process.env.QA_PORT||4274),origin='http://127.0.0.1:'+port;
  const direct=process.env.QA_STATIC==='1';
  const server=direct?spawn('python3',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root}):
    spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    let ready=false;
    for(let i=0;i<60;i++){
      try{if((await fetch(origin+'/')).ok){ready=true;break;}}catch{/* wait */}
      await new Promise(r=>setTimeout(r,100));
    }
    assert.ok(ready);
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce',hasTouch:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(String(e)));
    p.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400&&!r.url().endsWith('/favicon.ico'))errors.push(r.status()+' '+r.url());});
    await p.addInitScript(()=>{
      const start=OscillatorNode.prototype.start;
      OscillatorNode.prototype.start=function(when=0){
        (window.transAudio||=[]).push({when,hz:this.frequency.value});
        return start.call(this,when);
      };
    });
    await p.goto(origin+'/');
    if(direct)await p.goto(origin+'/transposition-theatre.html');
    else{
      await p.getByRole('button',{name:'Open navigation'}).tap();
      await p.locator('a[href="./transposition-theatre.html"]').click();
      await p.waitForURL(origin+'/transposition-theatre.html');
    }
    const canvas=p.locator('#trans-canvas');
    await canvas.waitFor();
    const {width,height}=await canvas.boundingBox();
    await canvas.tap({position:project(width,height,[4.35,1.84,3.1])});
    assert.equal(await p.locator('[data-part=horn]').getAttribute('aria-pressed'),'true');
    await canvas.focus();await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowUp');await p.keyboard.press('Enter');
    assert.equal(await p.locator('#trans-grid [data-note=start]').count(),1);
    await p.keyboard.press('Backspace');
    assert.equal(await p.locator('#trans-grid [data-note=start]').count(),0);
    await canvas.tap({position:project(width,height,[(7.19-8)*.62,(68-M.LOW)*.09-.8,-2.35])});
    assert.equal(await p.locator('#trans-grid button[aria-pressed=true]').getAttribute('data-at'),'7');
    assert.equal(await p.locator('#trans-pitch').inputValue(),'A♭4');
    async function input(work){
      for(const part of M.PART_IDS){
        await p.locator('[data-part='+part+']').tap();
        for(const n of M.correctPart(work,part)){
          await p.locator('#trans-grid [data-at="'+n.at+'"]').tap();
          await p.locator('#trans-pitch').fill(work===M.COACH&&part==='clarinet'&&n.pitch===66?'Gb4':M.pitchName(n.pitch));
          await p.locator('#trans-duration').selectOption(String(n.length));
          await p.locator('#trans-put').tap();
        }
      }
    }
    await p.locator('#trans-guide').tap();
    await input(M.COACH);
    await p.locator('#trans-submit').tap();
    assert.match(await p.locator('#trans-result-title').textContent(),/全部匹配/);
    assert.ok(await p.locator('#trans-transfer').isEnabled());
    await p.locator('#trans-transfer').tap();
    assert.equal(await p.locator('#trans-guide').isVisible(),false);
    assert.equal(await p.locator('#trans-grid [data-note=start]').count(),0);
    const neutral=await canvas.evaluate(c=>c.toDataURL());
    await p.evaluate(()=>window.transAudio=[]);
    await p.locator('#trans-focus').selectOption('horn');
    await p.locator('#trans-reference').tap();
    await p.waitForFunction(()=>window.transAudio.length>6);
    const schedule=await p.evaluate(()=>window.transAudio);
    const test=M.audioScore(M.TRANSFERS[0],null,'horn');
    const start=Math.min(...schedule.map(({when})=>when));
    assert.equal(schedule.length,test.events.length*3);
    for(const e of test.events)assert.ok(schedule.some(v=>Math.abs(v.hz-e.frequency)<.001&&Math.abs(v.when-start-e.when)<1e-6));
    assert.equal(await canvas.evaluate(c=>c.toDataURL()),neutral);
    await p.locator('#trans-reference').tap();
    await input(M.TRANSFERS[0]);
    await p.locator('#trans-focus').selectOption('both');
    await p.evaluate(()=>window.transAudio=[]);
    await p.locator('#trans-compare').tap();
    await p.waitForFunction(()=>window.transAudio.length>20);
    const ab=await p.evaluate(()=>window.transAudio);
    const concert=M.audioScore(M.TRANSFERS[0]);
    assert.equal(ab.length,concert.events.length*6);
    const initial=Math.min(...ab.map(({when})=>when));
    const shift=concert.duration+.44;
    for(const e of concert.events){
      assert.ok(ab.some(v=>Math.abs(v.hz-e.frequency)<.001&&Math.abs(v.when-initial-e.when)<1e-6));
      assert.ok(ab.some(v=>Math.abs(v.hz-e.frequency)<.001&&Math.abs(v.when-initial-e.when-shift)<1e-6));
    }
    await p.locator('#trans-submit').tap();
    assert.match(await p.locator('#trans-result-title').textContent(),/全部匹配/);
    assert.match(await p.locator('#trans-result').innerText(),/实际音高 6\/6.*时值 6\/6/);
    assert.ok(await p.locator('#trans-put').isDisabled());
    await p.locator('#trans-next').tap();
    assert.match(await p.locator('#trans-task').textContent(),/D 大调/);
    assert.equal(await p.locator('#trans-grid [data-note=start]').count(),0);
    await p.setViewportSize({width:320,height:750});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=1));
    assert.deepEqual(errors,[]);
    const fallback=await browser.newPage();
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await fallback.goto(origin+'/transposition-theatre.html');
    assert.ok(await fallback.locator('#trans-fallback').isVisible());
    assert.ok(await fallback.locator('#trans-put').isEnabled());
    console.log(JSON.stringify({registeredEntry:!direct,canvasSeatAndPitchTouch:true,canvasKeyboard:true,enharmonicGuidePass:true,
      actualHornSoloFrequencies:true,ensembleABWrittenToConcert:true,transferCanvasDoesNotReveal:true,
      correctTransferAndNext:true,mobile320NoOverflow:true,fallback:true,pageErrors:errors}));
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
