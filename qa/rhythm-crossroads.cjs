// Optional Chromium acceptance. Set BROWSER_EXECUTABLE for an existing Chromium;
// use QA_STATIC=1 to test the route directly before registration in the main menu.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');

function point(w,h,a){
  const camera=[2.7,7.1,-14.4];
  const unit=v=>v.map(x=>x/Math.hypot(...v));
  const cross=(x,y)=>[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
  const dot=(x,y)=>x.reduce((n,v,i)=>n+v*y[i],0);
  const f=unit(camera.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r);
  const rel=a.map((v,i)=>v-camera[i]),scale=Math.min(w/14.9,h/8.65)*Math.hypot(...camera)/dot(rel,f);
  return {x:w*.5+scale*dot(rel,r),y:h*.51-scale*dot(rel,u)};
}

(async()=>{
  const root=resolve(__dirname,'..');
  const {example,repeatedPlan}=await import(root+'/src/rhythm-crossroads-model.js');
  const port=Number(process.env.QA_PORT||4262),origin='http://127.0.0.1:'+port;
  const direct=process.env.QA_STATIC==='1';
  const server=direct?spawn('python3',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root}):
    spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    let ready=false;
    for(let i=0;i<60;i++){
      try{if((await fetch(origin+'/')).ok){ready=true;break;}}catch{/* starting */}
      await new Promise(r=>setTimeout(r,100));
    }
    assert.ok(ready,'local server failed to start');
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce',hasTouch:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(String(e)));
    p.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400&&!r.url().endsWith('/favicon.ico'))errors.push(r.status()+' '+r.url());});
    await p.addInitScript(()=>{
      const start=OscillatorNode.prototype.start;
      const set=AudioParam.prototype.setValueAtTime;
      const values=new WeakMap();
      AudioParam.prototype.setValueAtTime=function(value, time){values.set(this,value);return set.call(this,value,time);};
      OscillatorNode.prototype.start=function(when=0){
        (window.roadsSources||=[]).push({when,hz:values.get(this.frequency)??this.frequency.value});
        return start.call(this,when);
      };
    });
    await p.goto(origin+'/');
    if(direct)await p.goto(origin+'/rhythm-crossroads.html');
    else {
      await p.getByRole('button',{name:'Open navigation'}).tap();
      await p.locator('a[href="./rhythm-crossroads.html"]').click();
      await p.waitForURL(origin+'/rhythm-crossroads.html');
    }
    const canvas=p.locator('#roads-canvas');
    await canvas.waitFor();
    const {width,height}=await canvas.boundingBox();
    await canvas.tap({position:point(width,height,[-4.3,1.6,1.3])});
    assert.equal(await p.locator('#roads-seats [data-seat="0"]').getAttribute('aria-pressed'),'true');
    await canvas.tap({position:point(width,height,[-6+.5*12/16,-.17,-3])});
    assert.equal(await p.locator('#roads-pattern [data-step="0"]').getAttribute('aria-pressed'),'true');
    await canvas.focus();await p.keyboard.press('Enter');
    assert.equal(await p.locator('#roads-pattern [data-step="0"]').getAttribute('aria-pressed'),'false');
    const buttons=async(ticks)=>{for(const i of ticks)await p.locator('#roads-pattern [data-step="'+i+'"]').tap();};
    const checkStation=async(station)=>{
      await p.locator('#roads-reveal').tap();
      await buttons(example(station,0).ticks);
      await p.locator('#roads-submit').tap();
      assert.match(await p.locator('#roads-result-title').textContent(),/正确/);
      await p.locator('#roads-transfer').tap();
      assert.equal(await p.locator('#roads-pattern [data-guide=true]').count(),0);
      assert.equal(await p.locator('#roads-reveal').isVisible(),false);
      await p.locator('#roads-seats [data-seat="0"]').tap();
      const before=await canvas.evaluate(c=>c.toDataURL());
      await p.evaluate(()=>window.roadsSources=[]);
      await p.locator('#roads-hear').tap();
      await p.waitForFunction(()=>window.roadsSources.length>=6);
      const scheduled=await p.evaluate(()=>window.roadsSources);
      const v=example(station,1);
      const plan=repeatedPlan(station,v,{seats:['target'],cycles:2});
      const at=Math.min(...scheduled.map(({when})=>when))-plan.events[0].when;
      const frequency=station==='son'?1580:290;
      assert.equal(scheduled.length,plan.events.length*2);
      for(const event of plan.events) assert.ok(scheduled.some(e=>e.hz===frequency&&Math.abs(e.when-at-event.when)<1e-6));
      assert.equal(await canvas.evaluate(c=>c.toDataURL()),before);
      await p.getByText('播放完成。',{exact:true}).waitFor({timeout:16000});
      assert.equal(await canvas.evaluate(c=>c.toDataURL()),before);
      assert.equal(await p.locator('#roads-pattern [data-guide=true]').count(),0);
      await buttons(v.ticks);
      await p.locator('#roads-submit').tap();
      assert.match(await p.locator('#roads-result-title').textContent(),/正确/);
      assert.match(await p.locator('#roads-summary').textContent(),station==='son'?/2–3 son clave.*命中 5\/5/:/2\+2\+3.*命中 3\/3/);
      assert.equal(await p.locator('#roads-pattern [data-guide=true]').count(),v.ticks.length);
      await p.locator('#roads-next').tap();
      assert.equal(await p.locator('#roads-pattern [data-guide=true]').count(),0);
      assert.equal(await p.locator('#roads-pattern [aria-pressed=true]').count(),0);
    };
    await checkStation('son');
    await p.locator('[data-station=bulgarian]').tap();
    await checkStation('bulgarian');
    await p.setViewportSize({width:320,height:780});
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=1));
    assert.deepEqual(errors,[]);
    const fallback=await browser.newPage();
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await fallback.goto(origin+'/rhythm-crossroads.html');
    assert.ok(await fallback.locator('#roads-fallback').isVisible());
    assert.ok(await fallback.locator('#roads-pattern button').first().isEnabled());
    console.log(JSON.stringify({registeredEntry:!direct,canvasSeatAndPatternTouch:true,canvasKeyboard:true,
      son2to3AudioAndGrade:true,rachenitsaAudioAndGrade:true,blindCanvasUnchanged:true,mobile320NoOverflow:true,fallback:true,pageErrors:errors}));
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
