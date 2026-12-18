// Chromium acceptance; QA_STATIC=1 uses direct entry until root registry.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
function project(w,h,a){
  const e=[1.5,6.5,-14.4],dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),unit=a=>a.map(v=>v/Math.hypot(...a));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const f=unit(e.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r),v=a.map((x,i)=>x-e[i]);
  const z=Math.min(w/15.15,h/7.2)*Math.hypot(...e)/dot(v,f);
  return {x:w*.5+z*dot(v,r),y:h*.54-z*dot(v,u)};
}
(async()=>{
  const root=resolve(__dirname,'..'),M=await import(root+'/src/spelling-studio-model.js');
  const port=Number(process.env.QA_PORT||4338),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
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
      const old=OscillatorNode.prototype.start;
      OscillatorNode.prototype.start=function(when=0){
        (window.ssAudio||=[]).push({when,hz:this.frequency.value,type:this.type});
        return old.call(this,when);
      };
    });
    await p.goto(origin+'/');
    if(direct)await p.goto(origin+'/spelling-studio.html');
    else{
      await p.getByRole('button',{name:'Open navigation'}).tap();
      await p.locator('a[href="./spelling-studio.html"]').click();
      await p.waitForURL(origin+'/spelling-studio.html');
    }
    const b=id=>p.locator('#ss-'+id);
    const c=b('canvas');await c.waitFor();
    const rect=await c.boundingBox(),plane=project(rect.width,rect.height,[-.97,.56+(35-28)*.21,1.18]);
    await p.touchscreen.tap(rect.x+plane.x,rect.y+plane.y);
    assert.equal(await p.locator('[data-slot="2"]').getAttribute('aria-pressed'),'true');
    assert.equal(await b('letter').inputValue(),'C');assert.equal(await b('oct').inputValue(),'5');
    await p.locator('[data-slot="0"]').focus();await p.keyboard.press('Enter');
    assert.equal(await p.locator('[data-slot="0"]').getAttribute('aria-pressed'),'true');
    const fill=async(i,note)=>{
      await p.locator('[data-slot="'+i+'"]').tap();await b('letter').selectOption(note.letter);
      await b('acc').selectOption(String(note.alt));await b('oct').selectOption(String(note.octave));await b('put').tap();
    };
    const complete=async(t,notes=M.solution(t))=>{
      await b('key').selectOption(t.written);
      for(const [i,n] of notes.entries())await fill(i,n);
    };
    const start=M.TRIALS[0],trueScores=M.solution(start),alias=M.solution(start);
    alias[1]={letter:'G',alt:-1,octave:4};
    await complete(start,alias);
    const paper=await b('written-score').innerHTML();
    assert.match(paper,/title>G♭4/);assert.match(paper,/ss-svg-acc[^>]*>♮/);
    assert.ok(!(await b('compare').isDisabled()));
    await p.evaluate(()=>window.ssAudio=[]);await b('compare').tap();
    await p.waitForFunction(()=>window.ssAudio.length===12);
    const taken=await p.evaluate(()=>window.ssAudio),offset=M.audioTake(start).at(-1).at+M.audioTake(start).at(-1).dur+.63;
    assert.ok(Math.abs(taken[6].when-taken[0].when-offset)<1e-6);
    for(let i=0;i<6;i++){
      assert.equal(taken[i].type,taken[6+i].type);
      assert.equal(taken[i].hz,taken[6+i].hz);
      assert.ok(Math.abs(taken[6+i].when-taken[6].when-(taken[i].when-taken[0].when))<1e-6);
    }
    await b('stop').tap();
    await b('submit').tap();
    assert.match(await b('summary').textContent(),/实音正确 6\/6.*拼写|实音正确 6\/6.*同时正确 5\/6/);
    assert.match(await b('errors').textContent(),/实音相同/);
    assert.ok(await b('transfer').isDisabled());
    await fill(1,trueScores[1]);await b('submit').tap();
    assert.match(await b('result').textContent(),/均正确/);
    await b('transfer').tap();assert.match(await b('direction').textContent(),/实际|实音 E♭ 大调 → F 圆号.*纯五度/);
    assert.equal(await b('key').inputValue(),'');assert.ok(await b('submit').isDisabled());
    assert.match(await b('written-score').innerHTML(),/ss-svg-blank/);
    const horn=M.TRIALS[1];await complete(horn);await b('submit').tap();
    assert.match(await b('result').textContent(),/均正确/);
    assert.match(await b('written-score').innerHTML(),/ss-svg-acc[^>]*>♮.*ss-svg-acc[^>]*>♭/);
    await b('next').tap();await complete(M.TRIALS[2]);await b('submit').tap();
    assert.match(await b('result').textContent(),/均正确/);
    await b('next').tap();
    const last=M.TRIALS[3];await complete(last);
    assert.match(await b('written-score').innerHTML(),/F𝄪4.*ss-svg-acc[^>]*>×/);
    await b('key').selectOption('Db');await b('submit').tap();
    assert.match(await b('summary').textContent(),/实音正确 6\/6.*同时正确 6\/6.*应是 C♯ 大调，而不是 D♭ 大调/);
    await b('key').selectOption('Cs');await b('submit').tap();
    assert.match(await b('result').textContent(),/均正确/);
    assert.deepEqual(errors,[]);
    if(process.env.QA_SCREEN)await p.screenshot({path:process.env.QA_SCREEN,fullPage:true});
    const fallback=await browser.newPage({viewport:{width:320,height:800},reducedMotion:'reduce',hasTouch:true});
    await fallback.addInitScript(()=>{
      HTMLCanvasElement.prototype.getContext=()=>null;
      localStorage.setItem('overtone-academy-v1','{"muted":true}');
    });
    await fallback.goto(origin+'/spelling-studio.html');
    assert.ok(await fallback.locator('#ss-fallback').isVisible());
    assert.ok(await fallback.locator('#ss-mute').isChecked());
    assert.ok(await fallback.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
    await fallback.locator('#ss-letter').selectOption('D');await fallback.locator('#ss-put').tap();
    assert.match(await fallback.locator('#ss-progress').textContent(),/1\/6/);
    await fallback.locator('#ss-a').tap();assert.match(await fallback.locator('#ss-audio').textContent(),/已静音/);
    console.log('M38 QA passed: projected letter/register touch, keyboard, exact equal-sounding A/B Web Audio, spelling vs pitch vs key, true accidentals, F horn + further transfers, 320px/no Canvas.');
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
