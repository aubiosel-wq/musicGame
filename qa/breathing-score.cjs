// Chromium acceptance; QA_STATIC=1 checks direct entry before registry.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
function project(w,h,a){
  const eye=[.8,7.8,-14.6],dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),unit=a=>a.map(v=>v/Math.hypot(...a));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const f=unit(eye.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r),v=a.map((x,i)=>x-eye[i]);
  const z=Math.min(w/15,h/7.6)*Math.hypot(...eye)/dot(v,f);
  return {x:w*.5+z*dot(v,r),y:h*.54-z*dot(v,u)};
}
(async()=>{
  const root=resolve(__dirname,'..'),M=await import(root+'/src/breathing-score-model.js');
  const port=Number(process.env.QA_PORT||4341),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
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
    const p=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',hasTouch:true});
    const errors=[];p.on('pageerror',e=>errors.push(String(e)));
    p.on('response',r=>{if(r.url().startsWith(origin)&&r.status()>=400&&!r.url().endsWith('/favicon.ico'))errors.push(r.status()+' '+r.url());});
    await p.addInitScript(()=>{
      const s=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop,ramp=AudioParam.prototype.linearRampToValueAtTime,memo=new WeakMap();
      OscillatorNode.prototype.start=function(when=0){
        const spec={when,hz:this.frequency.value,type:this.type};
        memo.set(this,spec);(window.bsAudio||=[]).push(spec);return s.call(this,when);
      };
      OscillatorNode.prototype.stop=function(when=0){
        if(memo.has(this)&&memo.get(this).stop==null)memo.get(this).stop=when;
        return stop.call(this,when);
      };
      AudioParam.prototype.linearRampToValueAtTime=function(level,at){
        (window.bsRamp||=[]).push({level,at});return ramp.call(this,level,at);
      };
    });
    await p.goto(origin+'/');
    if(direct)await p.goto(origin+'/breathing-score.html');
    else{
      await p.getByRole('button',{name:'Open navigation'}).tap();
      await p.locator('a[href="./breathing-score.html"]').click();
      await p.waitForURL(origin+'/breathing-score.html');
    }
    const b=id=>p.locator('#bs-'+id),canvas=b('canvas'),apply=async(id)=>{
      await b('edit').selectOption(id);await b('apply').tap();
    };
    await canvas.waitFor();
    const rect=await canvas.boundingBox(),q=project(rect.width,rect.height,[-5.85+9*.73+.32,.413,-1.93]);
    await p.touchscreen.tap(rect.x+q.x,rect.y+q.y);assert.equal(await b('location').inputValue(),'9');
    await b('location').focus();await p.keyboard.press('End');await p.keyboard.press('Enter');
    assert.equal(await b('location').inputValue(),'15');
    await apply('t3');await b('submit').tap();
    assert.match(await b('results').textContent(),/定位：不正确.*修订：正确/);
    await b('location').selectOption('9');await b('submit').tap();
    assert.match(await b('result').textContent(),/都正确/);
    assert.match(await b('score-b').innerHTML(),/D5 1.5 拍/);
    async function capture(button,events){
      await p.evaluate(()=>{window.bsAudio=[];window.bsRamp=[];});
      await b(button).tap();
      await p.waitForFunction(n=>window.bsAudio.length===n,events.length);
      const {notes,ramps}=await p.evaluate(()=>({notes:window.bsAudio,ramps:window.bsRamp}));
      const t=notes[0].when;
      for(const [i,e] of events.entries()){
        assert.ok(Math.abs(notes[i].when-t-e.at)<1e-6);
        assert.ok(Math.abs(notes[i].hz-e.hz)<.001);
        assert.ok(Math.abs(notes[i].stop-notes[i].when-e.dur-.003)<1e-6);
      }
      await b('stop').tap();
      return {notes,ramps};
    }
    const coach=M.CASES[0],patched=M.candidates(coach).find(x=>x.id==='t3'),offset=coach.beat*8+.55;
    await capture('compare',[...M.audible(coach),...M.audible(coach,patched).map(e=>({...e,at:e.at+offset}))]);
    await b('transfer').tap();assert.match(await b('case').textContent(),/分配一次换弓/);
    assert.ok(await b('feedback').isHidden());assert.ok(await b('submit').isDisabled());
    const neutral=await canvas.evaluate(x=>x.toDataURL());
    const bow=M.CASES[1];
    await b('solo').check();await capture('a',M.audible(bow,null,true));
    assert.equal(await canvas.evaluate(x=>x.toDataURL()),neutral);
    await b('location').selectOption('7');await apply('b3');await b('submit').tap();
    assert.match(await b('results').textContent(),/定位：正确.*修订：不通过/);
    await apply('b6');
    const repaired=M.candidates(bow).find(x=>x.id==='b6');
    const {ramps}=await capture('b',M.audible(bow,repaired,true));
    assert.equal(ramps.filter(x=>x.level===.165).length,1);
    assert.match(await b('score-b').innerHTML(),/bs-svg-bow/);
    await b('submit').tap();await b('next').tap();
    assert.match(await b('case').textContent(),/收在交接门前/);
    await b('location').selectOption('9');await apply('t3');await b('submit').tap();
    assert.match(await b('result').textContent(),/都正确/);
    await b('next').tap();assert.match(await b('case').textContent(),/无需拿掉的休止/);
    await b('location').selectOption('none');await apply('t2');await b('submit').tap();
    assert.match(await b('results').textContent(),/原稿已满足规则/);
    await apply('none');await b('submit').tap();
    assert.match(await b('result').textContent(),/都正确/);
    assert.deepEqual(errors,[]);
    if(process.env.QA_SCREEN)await p.screenshot({path:process.env.QA_SCREEN,fullPage:true});
    const fallback=await browser.newPage({viewport:{width:320,height:800},reducedMotion:'reduce',hasTouch:true});
    await fallback.addInitScript(()=>{
      HTMLCanvasElement.prototype.getContext=()=>null;
      localStorage.setItem('overtone-academy-v1','{"muted":true}');
    });
    await fallback.goto(origin+'/breathing-score.html');
    assert.ok(await fallback.locator('#bs-fallback').isVisible());
    assert.ok(await fallback.locator('#bs-mute').isChecked());
    assert.ok(await fallback.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
    await fallback.locator('#bs-location').selectOption('9');await fallback.locator('#bs-edit').selectOption('t3');
    await fallback.locator('#bs-apply').tap();await fallback.locator('#bs-submit').tap();
    assert.match(await fallback.locator('#bs-result').textContent(),/都正确/);
    await fallback.locator('#bs-a').tap();assert.match(await fallback.locator('#bs-audio').textContent(),/已静音/);
    console.log('M41 QA passed: projected beat touch, keyboard/fallback, independent scoring, exact Web Audio release and bow accent, no clue during playback, and bow/held-note/no-conflict transfers.');
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
