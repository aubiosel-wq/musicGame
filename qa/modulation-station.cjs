// Chromium acceptance. Set QA_STATIC=1 for the direct entry before registry.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
function project(w,h,a){
  const e=[-.8,9.6,-14.2],dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),unit=a=>a.map(v=>v/Math.hypot(...a));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const f=unit(e.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r),v=a.map((x,i)=>x-e[i]);
  const z=Math.min(w/18.1,h/10.2)*Math.hypot(...e)/dot(v,f);
  return {x:w*.5+z*dot(v,r),y:h*.51-z*dot(v,u)};
}
(async()=>{
  const root=resolve(__dirname,'..'),M=await import(root+'/src/modulation-station-model.js');
  const port=Number(process.env.QA_PORT||4326),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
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
        (window.modAudio||=[]).push({when,hz:this.frequency.value});return start.call(this,when);
      };
    });
    await p.goto(origin+'/');
    if(direct)await p.goto(origin+'/modulation-station.html');
    else{
      await p.getByRole('button',{name:'Open navigation'}).tap();
      await p.locator('a[href="./modulation-station.html"]').click();
      await p.waitForURL(origin+'/modulation-station.html');
    }
    const canvas=p.locator('#mod-canvas');await canvas.waitFor();
    const button=id=>p.locator('#mod-'+id);
    const run=async(ids)=>{
      for(const [i,id] of ids.entries()){await p.locator('[data-slot="'+i+'"]').tap();await button('chord').selectOption(id);}
    };
    const img=()=>canvas.evaluate(c=>c.toDataURL());
    const rect=await canvas.boundingBox(),pos=project(rect.width,rect.height,[2.91,.61,1.97]);
    await p.touchscreen.tap(rect.x+pos.x,rect.y+pos.y);
    assert.match(await button('pick-label').textContent(),/3 · 属七/);
    await p.locator('[data-slot="0"]').focus();await p.keyboard.press('Enter');
    assert.match(await button('pick-label').textContent(),/1 · 共同/);
    // Coach accepts an unhighlighted, not merely demonstrated pivot, followed by a different predominant.
    await run(['Em','C','D7','G']);
    await button('structure').tap();
    assert.match(await button('feedback-title').textContent(),/线路结构通过 · 听觉未核对/);
    assert.ok(await button('transfer').isDisabled());
    await p.evaluate(()=>window.modAudio=[]);
    await button('play').tap();
    await p.waitForFunction(()=>window.modAudio.length===32);
    let actual=await p.evaluate(()=>window.modAudio);let t0=actual[0].when;
    const draft=M.buildDraft(M.CASES[0],['Em','C','D7','G']);
    for(const [i,event] of draft.entries())for(const [j,midi] of event.pitches.entries()) {
      const note=actual[i*4+j];assert.ok(Math.abs(note.hz-M.hz(midi))<.001);
      assert.ok(Math.abs(note.when-t0-event.at-j*.006)<1e-6);
    }
    await button('stop').tap();
    await button('pick-side').selectOption('B');await button('pick-tonic').selectOption('G');
    const neutral=await img();
    await button('hear-a').tap();await button('stop').tap();
    assert.match(await button('progress').textContent(),/完整盲听 0\/2/);
    assert.ok(await button('submit').isDisabled());
    await p.evaluate(()=>window.modAudio=[]);
    await button('hear-both').tap();
    await p.waitForFunction(()=>window.modAudio.length===88);
    assert.equal(await img(),neutral);
    actual=await p.evaluate(()=>window.modAudio);t0=actual[0].when;
    const A=M.ears(M.CASES[0],'A'),B=M.ears(M.CASES[0],'B');
    const offset=A.at(-1).at+A.at(-1).dur+.58;
    assert.ok(Math.abs(actual[44].when-t0-offset)<1e-6);
    for(const [i,event] of [...A,...B].entries())for(const [j,midi] of event.pitches.entries()){
      const note=actual[i*4+j];assert.ok(Math.abs(note.hz-M.hz(midi))<.001);
      assert.ok(Math.abs(note.when-t0-event.at-j*.006-(i<11?0:offset))<1e-6);
    }
    await p.waitForFunction(()=>document.querySelector('#mod-progress').textContent.includes('2/2'),null,{timeout:22000});
    assert.equal(await img(),neutral);
    await button('pick-side').selectOption('A');await button('pick-tonic').selectOption('C');await button('submit').tap();
    assert.match(await button('results').textContent(),/应选 B/);assert.ok(await button('transfer').isDisabled());
    await button('pick-side').selectOption('B');await button('pick-tonic').selectOption('G');await button('submit').tap();
    assert.match(await button('feedback-title').textContent(),/线路与听觉均已通过/);
    await button('transfer').tap();
    assert.match(await button('desk-title').textContent(),/G 大调 → D 大调/);
    assert.match(await button('progress').textContent(),/完整盲听 0\/2/);
    assert.ok(await button('feedback').isHidden());
    await run(['G','Em','A7','D']);await button('structure').tap();
    assert.match(await button('feedback-title').textContent(),/线路结构通过/);
    assert.ok(await button('next').isHidden());
    assert.deepEqual(errors,[]);
    if(process.env.QA_SCREEN)await p.screenshot({path:process.env.QA_SCREEN,fullPage:true});

    const fallback=await browser.newPage({viewport:{width:320,height:780},reducedMotion:'reduce',hasTouch:true});
    await fallback.addInitScript(()=>{
      HTMLCanvasElement.prototype.getContext=()=>null;
      localStorage.setItem('overtone-academy-v1','{"muted":true}');
    });
    await fallback.goto(origin+'/modulation-station.html');
    assert.ok(await fallback.locator('#mod-fallback').isVisible());
    assert.ok(await fallback.locator('#mod-mute').isChecked());
    await fallback.locator('#mod-hear-a').tap();
    assert.match(await fallback.locator('#mod-audio').textContent(),/本站已静音/);
    const fit=await fallback.evaluate(()=>document.documentElement.scrollWidth===innerWidth);
    assert.ok(fit);
    await fallback.locator('[data-slot="0"]').tap();await fallback.locator('#mod-chord').selectOption('Am');
    assert.match(await fallback.locator('#mod-chord-read').textContent(),/A–C–E/);
    console.log('M26 QA passed: projected pad selection, keyboard editing, exact route/A-B oscillator frequencies and timing, identical blind pixels, wrong-versus-correct closure, new key pair, 320px no-Canvas and mute.');
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
