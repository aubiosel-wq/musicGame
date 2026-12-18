const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
function project(w,h,a){
  const E=[1.2,7.6,-14.8],dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),unit=a=>a.map(v=>v/Math.hypot(...a));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const f=unit(E.map(v=>-v)),r=unit(cross([0,1,0],f)),u=cross(f,r),v=a.map((x,i)=>x-E[i]);
  const z=Math.min(w/15,h/8.15)*Math.hypot(...E)/dot(v,f);return {x:w*.5+z*dot(v,r),y:h*.54-z*dot(v,u)};
}
(async()=>{
  const root=resolve(__dirname,'..'),M=await import(root+'/src/contour-relay-model.js');
  const port=Number(process.env.QA_PORT||4357),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
  const server=direct?spawn('python3',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root}):spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    let ready=false;for(let i=0;i<60;i++){try{if((await fetch(origin+'/')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}
    assert.ok(ready);
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:390,height:900},hasTouch:true,reducedMotion:'reduce'});
    const errors=[];p.on('pageerror',e=>errors.push(String(e)));
    await p.addInitScript(()=>{
      const old=OscillatorNode.prototype.start;
      OscillatorNode.prototype.start=function(when=0){(window.crAudio||=[]).push({when,hz:this.frequency.value,timbre:this.type});return old.call(this,when);};
    });
    await p.goto(origin+'/');
    if(direct)await p.goto(origin+'/contour-relay.html');
    else{await p.getByRole('button',{name:'Open navigation'}).tap();await p.locator('a[href="./contour-relay.html"]').click();await p.waitForURL(origin+'/contour-relay.html');}
    const b=id=>p.locator('#cr-'+id),canvas=b('canvas');await canvas.waitFor();
    const rect=await canvas.boundingBox(),q=project(rect.width,rect.height,[-5.1+2*2.04+1.02,.91*.57+.123,.44-.56]);
    await p.touchscreen.tap(rect.x+q.x,rect.y+q.y);assert.match(await b('active').textContent(),/A · 第 3/);
    await p.mouse.move(rect.x+q.x,rect.y+q.y);await p.mouse.down();await p.mouse.move(rect.x+q.x,rect.y+q.y-27,{steps:5});await p.mouse.up();
    assert.match(await p.locator('[data-edge="2"]').getAttribute('aria-label'),/上行/);
    await p.locator('[data-edge="2"]').focus();await p.keyboard.press('0');
    assert.match(await p.locator('[data-edge="2"]').getAttribute('aria-label'),/同音/);
    await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowDown');
    assert.match(await p.locator('[data-edge="3"]').getAttribute('aria-label'),/下行/);
    const first=M.CASES[0];
    await p.evaluate(()=>window.crAudio=[]);await b('pair').tap();
    await p.waitForFunction(()=>window.crAudio.length===2);
    assert.ok((await p.evaluate(()=>window.crAudio)).every((n,i)=>Math.abs(n.hz-M.audio(first,'A',3)[i].hz)<.001));
    await b('stop').tap();assert.match(await b('progress').textContent(),/0\/3 条/);
    async function audition(c){
      const wanted=[];let offset=0;
      for(const id of M.IDS){
        const t=M.audio(c,id),end=t.at(-1);
        wanted.push(...t.map(n=>({...n,at:n.at+offset})));offset+=end.at+end.dur+.34;
      }
      await p.evaluate(()=>window.crAudio=[]);await b('group').tap();await p.waitForFunction(()=>window.crAudio.length===18);
      const heard=await p.evaluate(()=>window.crAudio),t0=heard[0].when;
      for(const [i,n] of wanted.entries()){
        assert.ok(Math.abs(heard[i].when-t0-n.at)<1e-6);assert.ok(Math.abs(heard[i].hz-n.hz)<.001);
        assert.equal(heard[i].timbre,n.timbre);
      }
      await p.waitForFunction(()=>document.querySelector('#cr-progress').textContent.includes('3/3 条'),null,{timeout:12000});
    }
    async function fill(c,wrong=false){
      for(const [j,row] of M.IDS.entries()){
        await b('lanes').locator('button').nth(j).tap();
        const vals=M.contour(c.offsets[wrong&&row==='B'?'A':row]);
        for(const [i,d] of vals.entries()){
          await p.locator('[data-edge="'+i+'"]').tap();await p.locator('[data-dir="'+d+'"]').tap();
        }
      }
      await b('match').selectOption(c.good);
    }
    await audition(first);await fill(first,true);await b('submit').tap();
    assert.match(await b('proof').textContent(),/B：4\/5/);
    assert.ok(await b('transfer').isDisabled());
    await fill(first);await b('submit').tap();assert.match(await b('result').textContent(),/都配上了/);
    assert.match(await b('intervals').textContent(),/半音距离并不相同/);
    await b('transfer').tap();assert.match(await b('title').textContent(),/低区回声/);
    const neutral=await canvas.evaluate(c=>c.toDataURL());
    await audition(M.CASES[1]);assert.equal(await canvas.evaluate(c=>c.toDataURL()),neutral);
    const wrong=M.CASES[1].good==='A'?'B':'A';
    await fill(M.CASES[1]);
    await b('lanes').locator('button').nth(0).tap();
    await p.locator('[data-edge="0"]').tap();
    const firstDirection=M.contour(M.CASES[1].offsets.R)[0];
    await p.locator('[data-dir="'+(firstDirection===0?1:0)+'"]').tap();
    await b('match').selectOption(wrong);await b('submit').tap();
    assert.match(await b('result').textContent(),/首次方向 14\/15/);
    assert.doesNotMatch(await b('proof').textContent(),/正确方向|↑|↓|[0-5]\/5/);
    assert.doesNotMatch(await b('intervals').textContent(),/与 R 方向相同|半音变化：/);
    assert.ok(await b('next').isHidden());
    await fill(M.CASES[1]);assert.ok(await b('submit').isDisabled());
    await audition(M.CASES[1]);await b('submit').tap();
    assert.match(await b('result').textContent(),/都配上了.*首次方向 14\/15/);
    await b('next').tap();assert.match(await b('title').textContent(),/高区折光/);
    assert.deepEqual(errors,[]);
    if(process.env.QA_SCREEN)await p.screenshot({path:process.env.QA_SCREEN,fullPage:true});
    const fb=await browser.newPage({viewport:{width:320,height:800},hasTouch:true,reducedMotion:'reduce'});
    await fb.addInitScript(()=>{
      HTMLCanvasElement.prototype.getContext=()=>null;
      localStorage.setItem('overtone-academy-v1','{"muted":true}');
    });
    await fb.goto(origin+'/contour-relay.html');assert.ok(await fb.locator('#cr-fallback').isVisible());
    assert.ok(await fb.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
    await fb.locator('[data-dir="1"]').tap();assert.match(await fb.locator('#cr-progress').textContent(),/1\/15/);
    await fb.locator('#cr-play-r').tap();assert.match(await fb.locator('#cr-audio').textContent(),/已静音/);
    console.log('M57 QA passed: projected touch/drag, keyboard arrows, exact pair and grouped Web Audio, wrong internal direction rejection, unchanged blind pixels, changed register, 320px no Canvas.');
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
