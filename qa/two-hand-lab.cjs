// Chromium acceptance for QA machine; QA_STATIC=1 tests the direct entry before registry.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {resolve}=require('node:path');
(async()=>{
  const root=resolve(__dirname,'..'),M=await import(root+'/src/two-hand-lab-model.js');
  const port=Number(process.env.QA_PORT||4332),origin='http://127.0.0.1:'+port,direct=process.env.QA_STATIC==='1';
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
        window.thCtx=this.context;
        (window.thAudio||=[]).push({when,hz:this.frequency.value});
        return old.call(this,when);
      };
    });
    await p.goto(origin+'/');
    if(direct)await p.goto(origin+'/two-hand-lab.html');
    else{
      await p.getByRole('button',{name:'Open navigation'}).tap();
      await p.locator('a[href="./two-hand-lab.html"]').click();
      await p.waitForURL(origin+'/two-hand-lab.html');
    }
    const b=id=>p.locator('#th-'+id);
    const reset=()=>p.evaluate(()=>window.thAudio=[]);
    const audio=()=>p.evaluate(()=>window.thAudio);
    const first=M.twoHandPlan(M.EXERCISES[0]);
    assert.ok(await b('canvas').isVisible());assert.equal(await p.locator('.th-tie').count(),2);
    // True browser audio actually schedules the split and combined lines at score pitches/times.
    for(const ref of ['left','right','both']){
      const expected=M.audition(first,ref);await reset();await b(ref+'-ref').tap();
      await p.waitForFunction(n=>window.thAudio.length===n,expected.length);
      const actual=await audio();const t0=actual[0].when-expected[0].second;
      for(const [i,e] of expected.entries()){
        assert.ok(Math.abs(actual[i].hz-e.frequency)<.001);
        assert.ok(Math.abs(actual[i].when-t0-e.second)<1e-6);
      }
      await b('stop').tap();
    }
    // Native physical keyboard can hold both hands, release one, and reset via blur.
    await p.keyboard.down('f');await p.keyboard.down('j');
    assert.equal(await p.locator('.th-down').count(),2);
    await p.keyboard.up('j');assert.equal(await p.locator('.th-down').count(),1);
    await p.evaluate(()=>window.dispatchEvent(new Event('blur')));
    assert.equal(await p.locator('.th-down').count(),0);
    await p.keyboard.up('f');
    // Actual concurrent touchscreen points via the Chromium input pipeline.
    const left=b('left-key'),right=p.locator('[data-midi="64"]');
    await left.scrollIntoViewIfNeeded();
    const [l,r]=await Promise.all([left.boundingBox(),right.boundingBox()]);
    const cdp=await p.context().newCDPSession(p);
    await reset();
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:l.x+l.width/2,y:l.y+l.height/2,id:0},{x:r.x+r.width/2,y:r.y+r.height/2,id:1}]});
    assert.equal(await p.locator('.th-down').count(),2);
    const taps=await audio();assert.equal(taps.length,2);
    assert.ok(taps.some(n=>Math.abs(n.hz-M.hz(48))<.001)&&taps.some(n=>Math.abs(n.hz-M.hz(64))<.001));
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.equal(await p.locator('.th-down').count(),0);

    async function start(plan){
      await reset();await b('start').tap();
      await p.waitForFunction(()=>window.thAudio.length===10);
      const clicks=await audio(),base=clicks[0].when+M.COUNT_IN*plan.beat;
      M.neutralClicks(plan).forEach((x,i)=>{
        assert.ok(Math.abs(clicks[i].when-base-x.second)<1e-6);
        assert.equal(clicks[i].hz,x.frequency);
      });
      return base;
    }
    async function perform(plan,t0,{miss=false}={}){
      const commands=[...plan.left.filter((_,i)=>!(miss&&i===2)).map(x=>({t:x.second,code:'KeyF'})),
        ...plan.right.map((x,i)=>({t:x.second,code:miss&&i===1?'KeyH':M.RIGHT.find(r=>r.midi===x.midi).code}))].sort((a,b)=>a.t-b.t);
      // Dispatch against the real WebAudio clock. This is browser automation, not measured human skill.
      await p.evaluate(({commands,t0})=>new Promise(resolve=>{
        const ctx=window.thCtx;
        let i=0;
        const timer=setInterval(()=>{
          const ts=ctx.getOutputTimestamp();
          const now=ts.contextTime>0?ts.contextTime+(performance.now()-ts.performanceTime)/1000:ctx.currentTime;
          while(i<commands.length&&now-t0>=commands[i].t){
            const data=commands[i++];
            document.dispatchEvent(new KeyboardEvent('keydown',{code:data.code,bubbles:true}));
            document.dispatchEvent(new KeyboardEvent('keyup',{code:data.code,bubbles:true}));
          }
          if(i===commands.length){clearInterval(timer);resolve();}
        },3);
      }),{commands,t0});
      await b('feedback').waitFor({state:'visible'});
    }
    await start(first);
    await p.evaluate(()=>window.dispatchEvent(new Event('blur')));
    assert.match(await b('status').textContent(),/本轮取消/);
    assert.ok(await b('feedback').isHidden());
    const real=await start(first);await perform(first,real);
    assert.match(await b('result').textContent(),/本段通过/);
    assert.match(await b('result-lines').textContent(),/左手：8\/8.*右手：7\/7/);
    await b('transfer').tap();assert.ok(await b('left-ref').isDisabled());
    assert.equal(await b('pedal').textContent(),'D3');
    assert.match(await b('case').textContent(),/切分换位/);
    const xfer=M.twoHandPlan(M.EXERCISES[1]);
    const neutral=await b('canvas').evaluate(c=>c.toDataURL());
    const x0=await start(xfer);
    assert.equal(await p.locator('.th-guided').count(),0);
    assert.equal(await b('canvas').evaluate(c=>c.toDataURL()),neutral);
    await perform(xfer,x0,{miss:true});
    assert.match(await b('result-lines').textContent(),/左手：7\/8.*右手：7\/7 个起音在窗内，音高正确 6/);
    assert.match(await b('tap-lines').textContent(),/实际弹了 C4/);
    assert.ok(!(await b('left-ref').isDisabled()));
    assert.ok(await b('next').isHidden());
    if(process.env.QA_SCREEN)await p.screenshot({path:process.env.QA_SCREEN,fullPage:true});
    assert.deepEqual(errors,[]);

    const fb=await browser.newPage({viewport:{width:320,height:780},reducedMotion:'reduce',hasTouch:true});
    await fb.addInitScript(()=>{
      HTMLCanvasElement.prototype.getContext=()=>null;
      localStorage.setItem('overtone-academy-v1','{"muted":true}');
    });
    await fb.goto(origin+'/two-hand-lab.html');
    assert.ok(await fb.locator('#th-fallback').isVisible());
    assert.ok(await fb.locator('#th-mute').isChecked());
    assert.ok(await fb.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
    await fb.locator('#th-start').tap();
    assert.match(await fb.locator('#th-status').textContent(),/已静音/);
    await fb.locator('#th-transcription summary').tap();
    assert.match(await fb.locator('#th-text-right').textContent(),/两个八分同音相连/);
    console.log('M32 QA passed: exact A/B/combined Web Audio, neutral count-in, two native touch points, keyboard/blur clearing, clocked pass and missed-left/wrong-right transfer, no hints, 320px/no Canvas.');
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
