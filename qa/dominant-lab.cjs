// Chromium acceptance; QA_STATIC=1 checks direct entry before registry.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
function project(w,h,a){
  const eye=[-.8,7.1,-13.9],dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),unit=a=>a.map(v=>v/Math.hypot(...a));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const f=unit(eye.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r),v=a.map((x,i)=>x-eye[i]);
  const z=Math.min(w/15,h/8.4)*Math.hypot(...eye)/dot(v,f);
  return {x:w*.5+z*dot(v,r),y:h*.52-z*dot(v,u)};
}
(async()=>{
  const root=resolve(__dirname,'..'),M=await import(root+'/src/dominant-lab-model.js');
  const port=Number(process.env.QA_PORT||4335),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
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
        (window.dlAudio||=[]).push({when,hz:this.frequency.value});
        return old.call(this,when);
      };
    });
    await p.goto(origin+'/');
    if(direct)await p.goto(origin+'/dominant-lab.html');
    else{
      await p.getByRole('button',{name:'Open navigation'}).tap();
      await p.locator('a[href="./dominant-lab.html"]').click();
      await p.waitForURL(origin+'/dominant-lab.html');
    }
    const b=id=>p.locator('#dl-'+id),c=b('canvas');
    await c.waitFor();
    const first=M.CASES[0];
    const coach=M.guidedDraft(first),v=coach[1][0],r=await c.boundingBox();
    const pos=project(r.width,r.height,[3.05,.75+(v-42)*.079,1.01-1.5*.81]);
    await p.touchscreen.tap(r.x+pos.x,r.y+pos.y);
    assert.equal(await b('note-1-0').getAttribute('data-active'),'true');
    await b('note-0-0').focus();await p.keyboard.press('Home');await p.keyboard.press('Enter');
    assert.equal(await b('note-0-0').inputValue(),'');
    await b('note-0-0').selectOption(String(coach[0][0]));
    const reset=()=>p.evaluate(()=>window.dlAudio=[]);
    async function capture(button,events){
      await reset();await b(button).tap();
      const expected=events.flatMap(e=>e.voices.filter(Number.isInteger).map(n=>[e.at,M.hz(n)]));
      await p.waitForFunction(n=>window.dlAudio.length===n,expected.length);
      const notes=await p.evaluate(()=>window.dlAudio),t0=notes[0].when-expected[0][0];
      notes.forEach((n,i)=>{
        assert.ok(Math.abs(n.hz-expected[i][1])<.001);
        assert.ok(Math.abs(n.when-t0-expected[i][0])<.00001);
      });
      await b('stop').tap();
      return notes;
    }
    const A=await capture('a',M.makePhrase(first,'brief'));
    const B=await capture('b',M.makePhrase(first,'modulate'));
    assert.deepEqual(A.slice(0,24).map(x=>x.hz),B.slice(0,24).map(x=>x.hz));
    assert.notEqual(A.at(-4).hz,B.at(-4).hz);
    async function setTail(c,correct=true){
      await b('tail-0').selectOption((correct?M.homeDominant(c):M.appliedChord(c)).id);
      await b('tail-1').selectOption((correct?M.homeChord(c):M.targetChord(c)).id);
    }
    async function setVoices(pair){
      for(let j=0;j<2;j++)for(let i=0;i<4;i++)await b('note-'+j+'-'+i).selectOption(String(pair[j][i]));
    }
    await setTail(first);
    await b('submit').tap();
    assert.match(await b('result').textContent(),/首要问题/);
    assert.match(await b('result-items').textContent(),/临时导音应上行半音/);
    assert.ok(await b('transfer').isDisabled());
    const alternative=M.validPairs(first.target).find(([a])=>a[0]%12===M.appliedChord(first).root);
    await setVoices(alternative);
    await capture('draft-play',M.makePhrase(first,'draft',alternative,[M.homeDominant(first).id,M.homeChord(first).id]));
    await b('note-0-3').focus();
    await capture('active-play',alternative.map((col,j)=>({at:j*.83,voices:[col[3]]})));
    await b('submit').tap();
    assert.match(await b('result').textContent(),/已回原调/);
    await b('transfer').tap();
    const second=M.CASES[1];assert.match(await b('case').textContent(),/F 大调 → Dm/);
    assert.ok(await b('a').isDisabled()&&await b('b').isDisabled()&&await b('submit').isDisabled());
    const neutral=await c.evaluate(x=>x.toDataURL());
    await reset();await b('draft-play').tap();
    await p.waitForFunction(()=>window.dlAudio.length===16);
    assert.equal(await c.evaluate(x=>x.toDataURL()),neutral);
    await b('stop').tap();
    const picked=M.validPairs(second.target).at(-1);await setVoices(picked);
    await setTail(second,false);await b('submit').tap();
    assert.match(await b('result').textContent(),/首要问题/);
    assert.match(await b('result-items').textContent(),/降两个半音/);
    assert.ok(await b('next').isHidden());
    await setTail(second);await b('submit').tap();
    assert.match(await b('result').textContent(),/已回原调/);
    await b('next').tap();assert.match(await b('case').textContent(),/G 大调 → C/);
    assert.deepEqual(errors,[]);
    if(process.env.QA_SCREEN)await p.screenshot({path:process.env.QA_SCREEN,fullPage:true});
    const fallback=await browser.newPage({viewport:{width:320,height:780},reducedMotion:'reduce',hasTouch:true});
    await fallback.addInitScript(()=>{
      HTMLCanvasElement.prototype.getContext=()=>null;
      localStorage.setItem('overtone-academy-v1','{"muted":true}');
    });
    await fallback.goto(origin+'/dominant-lab.html');
    assert.ok(await fallback.locator('#dl-fallback').isVisible());
    assert.ok(await fallback.locator('#dl-mute').isChecked());
    assert.ok(await fallback.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
    await fallback.locator('#dl-draft-play').tap();
    assert.match(await fallback.locator('#dl-audio').textContent(),/已静音/);
    await fallback.locator('#dl-note-0-0').selectOption('42');
    assert.equal(await fallback.locator('#dl-note-0-0').inputValue(),'42');
    console.log('M35 QA passed: 3D rail touch, keyboard, exact Web Audio A/B/own voicings/solo, wrong leading-tone and wrong-return checks, changed minor target, neutral transfer pixels, 320px no Canvas.');
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
