// Chromium acceptance. Set QA_STATIC=1 before production registry.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
function project(w,h,a){
  const E=[1.2,7.3,-14.5],dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),unit=a=>a.map(v=>v/Math.hypot(...a));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const f=unit(E.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r),v=a.map((x,i)=>x-E[i]);
  const z=Math.min(w/15,h/7.8)*Math.hypot(...E)/dot(v,f);return {x:w*.5+z*dot(v,r),y:h*.53-z*dot(v,u)};
}
(async()=>{
  const root=resolve(__dirname,'..'),M=await import(root+'/src/technique-gallery-model.js');
  const port=Number(process.env.QA_PORT||4352),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
  const server=direct?spawn('python3',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root}):spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    let ready=false;for(let i=0;i<60;i++){try{if((await fetch(origin+'/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}
    assert.ok(ready);
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce',hasTouch:true});
    const errors=[];p.on('pageerror',e=>errors.push(String(e)));
    await p.addInitScript(()=>{
      const old=OscillatorNode.prototype.start;
      OscillatorNode.prototype.start=function(when=0){(window.tgAudio||=[]).push({when,hz:this.frequency.value});return old.call(this,when);};
    });
    await p.goto(origin+'/');
    if(direct)await p.goto(origin+'/technique-gallery.html');
    else{await p.getByRole('button',{name:'Open navigation'}).tap();await p.locator('a[href="./technique-gallery.html"]').click();await p.waitForURL(origin+'/technique-gallery.html');}
    const q=id=>p.locator('#tg-'+id),canvas=q('canvas');
    async function click(row,tick){
      await canvas.scrollIntoViewIfNeeded();
      const r=await canvas.boundingBox(),a=project(r.width,r.height,[-5.61+tick*1.4+.23,[.50,.20][row]+.055,[1.63,-1.20][row]-.78]);
      await p.touchscreen.tap(r.x+a.x,r.y+a.y);assert.equal(await q('beat-'+row).inputValue(),String(tick));
    }
    async function capture(id,j,voice){
      await q('voice').selectOption(voice);await p.evaluate(()=>window.tgAudio=[]);await q('play-'+j).tap();
      const want=M.events(id,voice);await p.waitForFunction(n=>window.tgAudio.length===n,want.length);
      const played=await p.evaluate(()=>window.tgAudio),t0=played[0].when-want[0].when;
      want.forEach((e,i)=>{assert.ok(Math.abs(e.hz-played[i].hz)<.001);assert.ok(Math.abs(e.when-played[i].when+t0)<1e-6);});
      await q('stop').tap();
    }
    await click(0,6);await q('feature-0').selectOption('era');
    await click(1,0);await q('feature-1').selectOption('alberti');
    await q('submit').tap();assert.match(await q('proof').textContent(),/A：技法不正确；位置正确/);
    assert.ok(await q('transfer').isDisabled());
    await capture('fuga','a','high');await capture('mozart','b','both');
    await q('feature-0').selectOption('answer');await q('submit').tap();
    assert.match(await q('result').textContent(),/都成立/);
    await q('transfer').tap();assert.match(await q('plates').textContent(),/Clementi.*BWV 772/);
    const neutral=await canvas.evaluate(c=>c.toDataURL());
    await capture('clementi','a','both');await capture('inventio','b','low');
    assert.equal(await canvas.evaluate(c=>c.toDataURL()),neutral);
    await click(0,1);await q('feature-0').selectOption('rests');
    await q('feature-1').selectOption('octave');
    await q('beat-1').focus();await p.keyboard.press('End');await p.keyboard.press('Enter');
    assert.equal(await q('beat-1').inputValue(),'3');await q('submit').tap();
    assert.match(await q('proof').textContent(),/B：技法正确；位置不正确/);
    await click(1,2);await q('submit').tap();assert.match(await q('result').textContent(),/都成立/);
    assert.equal(await p.locator('img').count(),0);assert.deepEqual(errors,[]);
    if(process.env.QA_SCREEN)await p.screenshot({path:process.env.QA_SCREEN,fullPage:true});
    const fb=await browser.newPage({viewport:{width:320,height:800},hasTouch:true});
    await fb.addInitScript(()=>HTMLCanvasElement.prototype.getContext=()=>null);
    await fb.goto(origin+'/technique-gallery.html');assert.ok(await fb.locator('#tg-fallback').isVisible());
    assert.ok(await fb.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
    await fb.locator('#tg-beat-0').selectOption('6');assert.equal(await fb.locator('#tg-beat-0').inputValue(),'6');
    console.log('M52 QA passed: true projected A/B markers, keyboard/native/fallback, exact four reconstructed Web Audio timelines, inactive hints, rejected era and wrong location, and changed independent repertoire.');
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
