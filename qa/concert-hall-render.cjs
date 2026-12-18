// Optional pixel reference: HALL_RENDER_BASELINE=04763f0 node qa/concert-hall-render.cjs
// Measures visible canvas writes, not hardware FPS, input latency or human performance.
const { chromium }=require('playwright');
const assert=require('node:assert/strict');
const {spawn,execFileSync}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

(async()=>{
  const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4378),host='http://127.0.0.1:'+port;
  const ref=process.env.HALL_RENDER_BASELINE,file=process.env.HALL_RENDER_BASELINE_FILE;
  const before=file?require('node:fs').readFileSync(file,'utf8'):
    ref?execFileSync('git',['show',ref+':src/concert-hall-scene.js'],{cwd:root,encoding:'utf8'}):null;
  const {polyPlan}=await import(pathToFileURL(resolve(root,'src/concert-hall-poly.js')));
  const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    await once(server.stdout,'data');
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    async function setup(width,reducedMotion='reduce',old=false) {
      const p=await browser.newPage({viewport:{width,height:840},deviceScaleFactor:2,reducedMotion,hasTouch:true});
      const errors=[];p.on('pageerror',e=>errors.push(e.message));
      if(before)await p.route('**/src/concert-hall-scene.js*',route=>{
        const q=new URL(route.request().url()).searchParams;
        if(q.get('reference')==='1'||old)return route.fulfill({contentType:'text/javascript; charset=utf-8',body:before});
        return route.continue();
      });
      await p.addInitScript(()=>{
        window.hallBlits={live:0,actual:0,reference:0};window.sounds=[];
        const draw=CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.drawImage=function(...args){
          const tag=this.canvas.dataset.testSink||(this.canvas.classList.contains('hall-canvas')?'live':'');
          if(tag)window.hallBlits[tag]++;
          return draw.apply(this,args);
        };
        const start=OscillatorNode.prototype.start;
        OscillatorNode.prototype.start=function(at=0){
          window.hallAudio=this.context;window.sounds.push({at,hz:this.frequency.value});
          return start.call(this,at);
        };
      });
      await p.goto(host+'/concert-hall.html');
      await p.locator('canvas[data-hall-renderer=perspective]').waitFor();
      return {p,errors};
    }
    const standalone=[];
    for(const width of [320,390]){
      const {p,errors}=await setup(width);
      const evidence=await p.evaluate(async reference=>{
        const {mountConcertHall:mount}=await import('/src/concert-hall-scene.js');
        const old=reference?await import('/src/concert-hall-scene.js?reference=1'):null;
        const frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const canvases=['actual',...(old?['reference']:[])].map(key=>{
          const canvas=document.createElement('canvas');canvas.dataset.testSink=key;
          Object.assign(canvas.style,{display:'block',width:'289px',height:'188px'});document.body.append(canvas);
          return canvas;
        });
        const controls=canvases.map((canvas,i)=>(i?old.mountConcertHall:mount)(canvas));
        const snap=()=>canvases.map(c=>c.toDataURL());
        const same=(files)=>files.every(x=>x===files[0]);
        const state=(a,b,finish=false,still=true,pulse=.7,running=true)=>({groupA:a,groupB:b,finish,reducedMotion:still,pulse,running});
        await frame();
        const start={...window.hallBlits};
        const visits=[];
        const poses=[
          state(0,0),state(.02,0),state(.07,0),state(.070001,0),state(.8,0),
          state(.8,.02),state(.8,.075),state(0,.075),state(0,.04),state(0,0),
          state(0,0,true),state(0,0,true),state(0,0),
        ];
        for(const [index,pose] of poses.entries()){
          const step={...window.hallBlits};
          for(let i=0;i<9;i++)for(const r of controls)r.render({...pose,pulse:i/12,running:i%2===0});
          const files=snap();
          visits.push({index,identical:same(files),writes:window.hallBlits.actual-step.actual,
            referenceWrites:window.hallBlits.reference-step.reference,pixelsChanged:index===0?null:files[0]!==window.previousPixel});
          window.previousPixel=files[0];
        }
        const last={...window.hallBlits},off=snap()[0];
        for(const canvas of canvases)canvas.style.width='301px';
        await frame();await frame();
        const resized=snap();
        const resize={identical:same(resized),changed:resized[0]!==off,writes:window.hallBlits.actual-last.actual};
        const count={...window.hallBlits};
        for(const pulse of [.10,.15,.30,.83])for(const r of controls)r.render(state(.5,.02,false,false,pulse));
        const motion={writes:window.hallBlits.actual-count.actual,identical:same(snap())};
        for(const r of controls)r.render(state(0,0));
        const returnToStill={identical:same(snap()),matchesResizedIdle:snap()[0]===resized[0]};
        controls.forEach(r=>r.dispose());
        return {visits,stillWrites:last.actual-start.actual,referenceWrites:last.reference-start.reference,resize,motion,returnToStill};
      },!!before);
      assert.deepEqual(evidence.visits.map(v=>v.writes),[1,1,0,1,0,1,1,1,1,1,1,0,1]);
      assert.deepEqual(evidence.visits.slice(1).map(v=>v.pixelsChanged),[true,false,true,false,true,true,true,true,true,true,false,true]);
      assert.equal(evidence.stillWrites,10);
      assert.deepEqual(evidence.resize,{identical:true,changed:true,writes:1});
      assert.deepEqual(evidence.motion,{writes:4,identical:true});
      assert.deepEqual(evidence.returnToStill,{identical:true,matchesResizedIdle:true});
      if(before){assert.equal(evidence.referenceWrites,117);assert.ok(evidence.visits.every(v=>v.identical));}
      assert.deepEqual(errors,[]);
      standalone.push({width,...evidence});await p.close();
    }
    async function realRound(old){
      const {p,errors}=await setup(390,'reduce',old);
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
      const picture=p.locator('canvas[data-hall-renderer=perspective]');
      await p.waitForTimeout(110);
      const idle1=await p.evaluate(()=>window.hallBlits.live),idleRaster=await picture.evaluate(c=>c.toDataURL());
      await p.waitForTimeout(100);assert.equal(await p.evaluate(()=>window.hallBlits.live),idle1);
      await p.locator('#hall-listen').click();await p.waitForFunction(()=>window.sounds.length===60);
      const notes=await p.evaluate(()=>window.sounds.map(({at,hz},_,entries)=>[Math.round((at-entries[0].at)*1000000),hz]));
      await p.waitForTimeout(215);
      const a=await p.evaluate(()=>window.hallBlits.live);
      await p.waitForTimeout(760);
      const activeWrites=(await p.evaluate(()=>window.hallBlits.live))-a;
      await p.locator('#hall-listen').click();
      await p.waitForTimeout(85);
      const off1=await p.evaluate(()=>window.hallBlits.live);
      await p.waitForTimeout(110);assert.equal(await p.evaluate(()=>window.hallBlits.live),off1);
      await p.locator('[data-mode=poly-guided]').click();
      await p.evaluate(()=>window.sounds=[]);
      const plan=polyPlan('poly-guided');
      await p.locator('#hall-poly-start').click();
      await p.waitForFunction(()=>window.sounds.length>20);
      const tap=await p.evaluate(async({step,playStart})=>{
        const audio=window.hallAudio,origin=Math.min(...window.sounds.map(e=>e.at));
        const now=()=>{const q=audio.getOutputTimestamp();return q.contextTime>0&&q.performanceTime>0?q.contextTime+(performance.now()-q.performanceTime)/1000:audio.currentTime;};
        const aimed=origin+playStart+1.28*step;
        while(now()<aimed)await new Promise(r=>setTimeout(r,Math.max(1,Math.min(20,(aimed-now())*800))));
        const c=document.querySelector('canvas'),pad=document.querySelector('[data-pad=a]');
        const pre=c.toDataURL(),phaseBefore=now()-origin,previousState=pad.dataset.state||'';
        pad.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyF',bubbles:true,cancelable:true}));
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        return {previousState,state:pad.dataset.state||'',changed:pre!==c.toDataURL(),ms:Math.round((phaseBefore-playStart-1.28*step)*1000)};
      },{step:plan.step,playStart:plan.start});
      assert.equal(tap.previousState,'');
      assert.equal(tap.state,'active');assert.equal(tap.changed,true);
      assert.ok(tap.ms<100);
      await p.locator('#hall-feedback').waitFor({state:'visible',timeout:11000});
      const result=await p.locator('#hall-results-title').textContent(),summary=await p.locator('#hall-summary').textContent();
      assert.doesNotMatch(result,/已通过/);assert.match(summary,/A 命中 0\/6/);
      const finalRaster=await picture.evaluate(c=>c.toDataURL());
      assert.notEqual(finalRaster,idleRaster);
      const endWrites=await p.evaluate(()=>window.hallBlits.live);
      await p.waitForTimeout(110);assert.equal(await p.evaluate(()=>window.hallBlits.live),endWrites);
      assert.deepEqual(errors,[]);
      await p.close();
      return {activeWrites,notes,tap,result,summary,finalRaster};
    }
    const current=await realRound(false);
    assert.ok(current.activeWrites>0);
    const base=before?await realRound(true):null;
    if(base){
      assert.deepEqual(current.notes,base.notes);
      assert.equal(current.finalRaster,base.finalRaster);
      assert.ok(current.activeWrites<=base.activeWrites*.55,{after:current.activeWrites,before:base.activeWrites});
    }
    console.log(JSON.stringify({
      probe:'concertHallStillFramesPreserveTimingAndPixels',baseline:ref||null,
      pixels:standalone.map(({width,stillWrites,referenceWrites,visits,resize,motion,returnToStill})=>({width,stillWrites,referenceWrites,pixelStates:visits.length,resize,motion,returnToStill})),
      actualAudioStarts:current.notes.length,activeBlits760ms:{before:base?.activeWrites??null,after:current.activeWrites},
      ownTapVisible:current.tap,finishMatchesBefore:base?current.finalRaster===base.finalRaster:null,partialPlayRejected:current.summary
    }));
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
