// End-to-end 7/8 regression. Synthetic browser input is not human timing evidence.
const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

(async()=>{
  const root=resolve(__dirname,'..'),M=await import(pathToFileURL(resolve(root,'src/concert-hall-model.js')));
  const port=Number(process.env.QA_PORT||4304),origin='http://127.0.0.1:'+port;
  const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    await once(server.stdout,'data');
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce',hasTouch:true});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      const random=Math.random.bind(Math);
      Math.random=()=>window.qaSevenDraws?.length?window.qaSevenDraws.shift():random();
      const original=OscillatorNode.prototype.start;
      OscillatorNode.prototype.start=function(time=0){
        window.sevenClock=this.context;
        (window.sevenStarts||=[]).push({time,hz:this.frequency.value});
        return original.call(this,time);
      };
    });
    await p.goto(origin+'/concert-hall.html');
    const canvas=p.locator('canvas');await canvas.waitFor();
    const guided=p.locator('[data-mode=guided]'),transfer=p.locator('[data-mode=transfer]');
    assert.ok(await transfer.isDisabled());
    await p.locator('#hall-mute').uncheck();
    const guide=M.roundPlan(M.CONDUCTING.guided);
    async function run(plan,taps,{blind=false,touch=false}={}){
      await p.evaluate(()=>window.sevenStarts=[]);
      await p.locator('#hall-start').click();
      const rowCount=blind?24:30;
      // Three emphasized slots in each guided bar, one extra partial per emphasis.
      await p.waitForFunction(count=>window.sevenStarts.length===count,rowCount);
      const observed=await p.evaluate(()=>window.sevenStarts);
      const t0=observed[0].time;
      for(let i=0;i<21;i++){
        const want=t0+i*plan.step;
        const hz=observed.filter(e=>Math.abs(e.time-want)<1e-7).map(e=>e.hz);
        const emphasized=plan.accents.includes(i%7)&&(i<7||!blind);
        assert.equal(hz[0]===320,!emphasized);
        assert.equal(hz.length,emphasized?2:1);
        if(blind&&i>=7)assert.deepEqual(hz,[320]);
      }
      const trace=await p.evaluate(async({taps,t0,step,touch,blind})=>{
        const ctx=window.sevenClock,hit=document.querySelector('#hall-tap'),canvas=document.querySelector('canvas');
        const read=()=>{
          const ts=ctx.getOutputTimestamp(),now=performance.now();
          return ts.contextTime>0&&ts.performanceTime>0?ts.contextTime+(now-ts.performanceTime)/1000:ctx.currentTime;
        };
        const until=async at=>{
          while(at-read()>0)await new Promise(r=>setTimeout(r,Math.max(1,Math.min(25,(at-read())*800))));
        };
        const scheduled=taps.map(time=>({at:t0+time,kind:'hit'}));
        if(blind)for(const pulse of [7,8,9,10,14,15,16,17])scheduled.push({at:t0+(pulse+.4)*step,kind:'sample'});
        scheduled.sort((a,b)=>a.at-b.at);
        const frames=[],miss=[];
        for(const {at,kind} of scheduled){
          await until(at);
          if(kind==='sample'){frames.push(canvas.toDataURL());continue;}
          miss.push(Math.round((read()-at)*1000));
          const event=touch?new PointerEvent('pointerdown',{bubbles:true,pointerType:'touch',button:0,isPrimary:true}):
            new KeyboardEvent('keydown',{code:'Space',key:' ',bubbles:true,cancelable:true});
          hit.dispatchEvent(event);
        }
        return {frames:new Set(frames).size,miss};
      },{taps,t0,step:plan.step,blind,touch});
      assert.ok(trace.miss.every(ms=>ms<100));
      if(blind)assert.equal(trace.frames,1);
      await p.locator('#hall-feedback').waitFor({state:'visible',timeout:11500});
      return {summary:await p.locator('#hall-summary').textContent(),pass:(await p.locator('#hall-results-title').textContent()).includes('已通过')};
    }
    await guided.click();
    const g=await run(guide,guide.targets);assert.ok(g.pass);assert.match(g.summary,/命中 6\/6；多击 0/);
    assert.ok(await transfer.isEnabled());
    await transfer.click();
    await p.evaluate(()=>window.qaSevenDraws=[.5/6,4.5/6]);
    const first=M.roundPlan(M.transferPattern(0));
    const old=M.roundPlan({...M.CONDUCTING.guided,step:first.step});
    const wrong=await run(first,old.targets,{blind:true,touch:true});
    assert.equal(wrong.pass,false);assert.match(wrong.summary,/命中 2\/6；多击 4.*3 \+ 2 \+ 2/);
    const fresh=M.roundPlan(M.transferPattern(4));
    const changed=await run(fresh,fresh.targets,{blind:true,touch:true});
    assert.ok(changed.pass);assert.match(changed.summary,/命中 6\/6；多击 0.*2 \+ 3 \+ 2/);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({guided:g.summary,oldGroupingRejected:wrong.summary,independentSevenTransfer:changed.summary,
      exactAudioHidesAccents:true,transferPixelsRemainNeutral:true,keyboardAndTouchEvents:true,errors}));
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
