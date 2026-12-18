// Chromium acceptance; QA_STATIC=1 checks direct entry before registry.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
function project(w,h,a){
  const eye=[1.5,8.35,-14.7],dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),unit=a=>a.map(v=>v/Math.hypot(...a));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const f=unit(eye.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r),v=a.map((x,i)=>x-eye[i]);
  const z=Math.min(w/15.3,h/8.2)*Math.hypot(...eye)/dot(v,f);
  return {x:w*.5+z*dot(v,r),y:h*.54-z*dot(v,u)};
}
(async()=>{
  const root=resolve(__dirname,'..'),M=await import(root+'/src/entrance-gallery-model.js');
  const port=Number(process.env.QA_PORT||4343),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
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
      const s=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop,memo=new WeakMap();
      OscillatorNode.prototype.start=function(when=0){
        const spec={when,hz:this.frequency.value};
        memo.set(this,spec);(window.egAudio||=[]).push(spec);return s.call(this,when);
      };
      OscillatorNode.prototype.stop=function(when=0){
        if(memo.has(this)&&memo.get(this).stop==null)memo.get(this).stop=when;
        return stop.call(this,when);
      };
    });
    await p.goto(origin+'/');
    if(direct)await p.goto(origin+'/entrance-gallery.html');
    else{
      await p.getByRole('button',{name:'Open navigation'}).tap();
      await p.locator('a[href="./entrance-gallery.html"]').click();
      await p.waitForURL(origin+'/entrance-gallery.html');
    }
    const b=id=>p.locator('#eg-'+id),canvas=b('canvas');
    const first=M.CASES[0];
    async function hit(c,part,tick){
      await canvas.scrollIntoViewIfNeeded();
      const crop=await canvas.boundingBox(),i=M.IDS.indexOf(part);
      const at=project(crop.width,crop.height,[-5.67+11.25*tick/M.slots(c),[1.18,.66,.15][i]+.271,[2.05,.10,-1.85][i]-.56]);
      await p.touchscreen.tap(crop.x+at.x,crop.y+at.y);
      assert.equal(await b('part').inputValue(),part);
      assert.equal(await b('tick').inputValue(),String(tick));
    }
    async function answer(part,tick){
      await b('part').selectOption(part);await b('tick').selectOption(String(tick));await b('submit').tap();
    }
    async function capture(btn,events){
      await p.evaluate(()=>window.egAudio=[]);
      await b(btn).tap();
      const expanded=events.flatMap(e=>M.PARTS[e.part].partials.map((_,i)=>({...e,hz:e.hz*(i+1)})));
      await p.waitForFunction(n=>window.egAudio.length===n,expanded.length);
      const notes=await p.evaluate(()=>window.egAudio),t=notes[0].when-expanded[0].at;
      for(const [i,e] of expanded.entries()){
        assert.ok(Math.abs(notes[i].when-t-e.at)<1e-6);
        assert.ok(Math.abs(notes[i].hz-e.hz)<.001);
        assert.ok(Math.abs(notes[i].stop-notes[i].when-e.dur-.012)<1e-6);
      }
      await b('stop').tap();
      return notes;
    }
    assert.match(await b('meter').textContent(),/4\/4/);
    assert.match(await b('marker').textContent(),/第 1 小节第 4 拍/);
    assert.equal(await p.locator('.eg-svg-proven').count(),0);
    // True instrument partial scheduling; tie across bar 1 and 2 stays one sound.
    await capture('mix',M.sounding(first));
    const flute=await capture('solo',M.sounding(first,'flute'));
    assert.ok(flute.some(n=>Math.abs(n.hz-M.hz(67))<.001&&Math.abs(n.stop-n.when-4*first.step-.012)<1e-6));
    await hit(first,'flute',8);await b('submit').tap();
    assert.match(await b('diagnosis').textContent(),/延音线连入/);
    await b('tick').focus();await p.keyboard.press('End');await p.keyboard.press('Enter');
    assert.equal(await b('tick').inputValue(),'15');
    await answer('flute',10);assert.match(await b('diagnosis').textContent(),/这格休止/);
    await hit(first,'cello',12);await b('submit').tap();
    assert.match(await b('diagnosis').textContent(),/确实有新起音.*另一件乐器/);
    await hit(first,'flute',12);await b('submit').tap();
    assert.match(await b('result').textContent(),/标记正确/);
    await b('transfer').tap();assert.match(await b('meter').textContent(),/3\/4/);
    assert.equal(await b('target').textContent(),'大提琴');assert.ok(await b('solo').isDisabled());
    const neutral=await canvas.evaluate(x=>x.toDataURL());
    await capture('mix',M.sounding(M.CASES[1]));
    assert.equal(await canvas.evaluate(x=>x.toDataURL()),neutral);
    assert.equal(await p.locator('.eg-svg-proven').count(),0);
    await hit(M.CASES[1],'cello',6);await b('submit').tap();
    assert.match(await b('diagnosis').textContent(),/延音线连入/);
    await answer('cello',10);await b('next').tap();
    assert.match(await b('meter').textContent(),/6\/8/);assert.match(await b('marker').textContent(),/第 2 大拍第 3 个八分/);
    assert.equal(await b('target').textContent(),'单簧管');
    await hit(M.CASES[2],'flute',9);await b('submit').tap();
    assert.match(await b('diagnosis').textContent(),/另一件乐器/);
    await hit(M.CASES[2],'clarinet',9);await b('submit').tap();
    assert.match(await b('result').textContent(),/标记正确/);
    assert.deepEqual(errors,[]);
    if(process.env.QA_SCREEN)await p.screenshot({path:process.env.QA_SCREEN,fullPage:true});
    const fallback=await browser.newPage({viewport:{width:320,height:800},reducedMotion:'reduce',hasTouch:true});
    await fallback.addInitScript(()=>{
      HTMLCanvasElement.prototype.getContext=()=>null;
      localStorage.setItem('overtone-academy-v1','{"muted":true}');
    });
    await fallback.goto(origin+'/entrance-gallery.html');
    assert.ok(await fallback.locator('#eg-fallback').isVisible());
    assert.ok(await fallback.locator('#eg-mute').isChecked());
    assert.ok(await fallback.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
    await fallback.locator('#eg-part').selectOption('flute');await fallback.locator('#eg-tick').selectOption('12');
    await fallback.locator('#eg-submit').tap();assert.match(await fallback.locator('#eg-result').textContent(),/标记正确/);
    await fallback.locator('#eg-mix').tap();assert.match(await fallback.locator('#eg-audio').textContent(),/已静音/);
    console.log('M43 QA passed: true projected staff/beat hits, ties vs rests vs simultaneous wrong staff, changing meter and target, independently scheduled instrument audio incl. merged ties, static transfer, 320px no Canvas.');
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
