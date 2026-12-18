// Chromium acceptance. QA_STATIC=1 tests the direct entry before registry.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
function project(w,h,a){
  const e=[.4,7.7,-15.8],dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),unit=a=>a.map(v=>v/Math.hypot(...a));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const f=unit(e.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r),v=a.map((x,i)=>x-e[i]);
  const z=Math.min(w/15.7,h/8.6)*Math.hypot(...e)/dot(v,f);
  return {x:w*.5+z*dot(v,r),y:h*.525-z*dot(v,u)};
}
(async()=>{
  const root=resolve(__dirname,'..'),M=await import(root+'/src/timbre-theatre-model.js');
  const port=Number(process.env.QA_PORT||4329),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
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
      const start=OscillatorNode.prototype.start,connect=AudioNode.prototype.connect;
      OscillatorNode.prototype.start=function(when=0){
        (window.ttOsc||=[]).push({when,hz:this.frequency.value});return start.call(this,when);
      };
      AudioNode.prototype.connect=function(dest,...arg){
        if(dest instanceof StereoPannerNode)(window.ttPan||=[]).push(dest.pan.value);
        return connect.call(this,dest,...arg);
      };
    });
    await p.goto(origin+'/');
    if(direct)await p.goto(origin+'/timbre-theatre.html');
    else{
      await p.getByRole('button',{name:'Open navigation'}).tap();
      await p.locator('a[href="./timbre-theatre.html"]').click();
      await p.waitForURL(origin+'/timbre-theatre.html');
    }
    const q=id=>p.locator('#tt-'+id),canvas=q('canvas');
    await canvas.waitFor();assert.ok(!(await q('stereo').isChecked()));
    const rect=await canvas.boundingBox(),pos=project(rect.width,rect.height,[1.1,.407,-2.74]);
    await p.touchscreen.tap(rect.x+pos.x,rect.y+pos.y);
    assert.equal(await p.locator('[data-row="2"]').getAttribute('data-active'),'true');
    await q('line-0').focus();await p.keyboard.press('End');await p.keyboard.press('Enter');
    assert.equal(await q('line-0').inputValue(),'bell');
    const reset=()=>p.evaluate(()=>{window.ttOsc=[];window.ttPan=[];});
    async function compare(notes){
      const expected=notes.flatMap(n=>M.planTone(n).map(t=>[n.at,t.frequency]));
      await p.waitForFunction(n=>window.ttOsc.length===n,expected.length);
      const actual=await p.evaluate(()=>window.ttOsc),t0=actual[0].when-expected[0][0];
      actual.forEach((event,i)=>{
        assert.ok(Math.abs(event.when-t0-expected[i][0])<.00001);
        assert.ok(Math.abs(event.hz-expected[i][1])<.001);
      });
    }
    const assign=async(c,wrong=false)=>{
      for(const [i,source] of c.carriers.entries())await q('line-'+i).selectOption(wrong&&i===3?M.otherSource(c,i):source);
      await q('sample').selectOption(c.contrast);
    };
    const pixels=()=>canvas.evaluate(c=>c.toDataURL());
    const first=M.CASES[0];
    await reset();await q('motif').tap();await compare(M.mix(first,{isolated:'motif'}));await q('stop').tap();
    await reset();await q('counter').tap();await compare(M.mix(first,{isolated:'counter'}));await q('stop').tap();
    await assign(first);
    assert.ok(await q('submit').isDisabled());
    await q('mix').tap();await q('stop').tap();
    assert.match(await q('progress').textContent(),/完整听完 0\/2/);
    await reset();await q('anon').tap();await compare(M.contrastSample(first));
    await p.waitForFunction(()=>document.querySelector('#tt-progress').textContent.includes('1/2'));
    await reset();await q('mix').tap();await compare(M.mix(first));
    assert.equal(await p.evaluate(()=>window.ttPan.length),0);
    await p.waitForFunction(()=>document.querySelector('#tt-progress').textContent.includes('2/2'));
    await q('submit').tap();
    assert.match(await q('feedback-title').textContent(),/均已听对/);
    await q('transfer').tap();assert.ok(await q('motif').isHidden()&&await q('counter').isHidden());
    const trial=M.CASES[1];assert.match(await q('case').textContent(),new RegExp(trial.name));
    await assign(trial,true);
    assert.ok(await q('submit').isDisabled());assert.ok(await q('feedback').isHidden());
    const blind=await pixels();
    await reset();await q('anon').tap();await compare(M.contrastSample(trial));
    assert.equal(await pixels(),blind);
    await p.waitForFunction(()=>document.querySelector('#tt-progress').textContent.includes('1/2'));
    await q('stereo').check();await reset();await q('mix').tap();await compare(M.mix(trial,{mono:false}));
    const pans=await p.evaluate(()=>window.ttPan);
    assert.ok(pans.some(p=>p<0)&&pans.some(p=>p>0));
    assert.equal(await pixels(),blind);
    await p.waitForFunction(()=>document.querySelector('#tt-progress').textContent.includes('2/2'));
    assert.equal(await pixels(),blind);
    await q('submit').tap();
    assert.match(await q('feedback-title').textContent(),/3\/4/);assert.ok(await q('next').isHidden());
    await q('line-3').selectOption(trial.carriers[3]);await q('submit').tap();
    assert.match(await q('feedback-title').textContent(),/均已听对/);
    if(process.env.QA_SCREEN)await p.screenshot({path:process.env.QA_SCREEN,fullPage:true});
    await q('next').tap();assert.match(await q('case').textContent(),new RegExp(M.CASES[2].name));
    assert.deepEqual(errors,[]);

    const fallback=await browser.newPage({viewport:{width:320,height:780},reducedMotion:'reduce',hasTouch:true});
    await fallback.addInitScript(()=>{
      HTMLCanvasElement.prototype.getContext=()=>null;
      localStorage.setItem('overtone-academy-v1','{"muted":true}');
    });
    await fallback.goto(origin+'/timbre-theatre.html');
    assert.ok(await fallback.locator('#tt-fallback').isVisible());
    assert.ok(await fallback.locator('#tt-mute').isChecked());
    await fallback.locator('#tt-mix').tap();
    assert.match(await fallback.locator('#tt-audio').textContent(),/本场已静音/);
    assert.ok(await fallback.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
    await fallback.locator('#tt-line-0').selectOption('pluck');
    assert.match(await fallback.locator('#tt-progress').textContent(),/已标记 1\/5/);
    console.log('M29 QA passed: 3D pads, keyboard, both isolated lines, exact Web Audio mix/partial schedules, default mono and stereo panning, identical neutral blind canvas, scoring/handoff, 320px no-Canvas and mute.');
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
