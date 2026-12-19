const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

(async()=>{
  const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4352),url='http://127.0.0.1:'+port+'/tempo-trajectory.html';
  const {makeRehearsal,tempoAudioPlan}=await import(pathToFileURL(resolve(root,'src/tempo-trajectory-model.js')));
  const {tempoEntryTarget}=await import(pathToFileURL(resolve(root,'src/tempo-trajectory-scene.js')));
  const server=process.env.TEMPO_STATIC
    ?spawn('python',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root})
    :spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    await once(server.stdout,'data');
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:1440,height:920},hasTouch:true,reducedMotion:'no-preference'});
    const errors=[];p.on('pageerror',error=>errors.push(error.message));
    await p.addInitScript(()=>{
      window.tempoOscillators=[];
      window.tempoInjectedSample=null;
      window.tempoFrozenVisualSeconds=null;
      window.tempoNativeEntry=null;
      document.addEventListener('pointerdown',event=>{
        if(event.target.closest?.('#tempo-entrance'))window.tempoNativeEntry={
          trusted:event.isTrusted,pointerType:event.pointerType,primary:event.isPrimary,
        };
      },true);
      const original=OscillatorNode.prototype.start;
      OscillatorNode.prototype.start=function(when,...args){
        window.tempoContext=this.context;
        window.tempoOscillators.push({when,wave:this.type,pitch:this.frequency.value});
        return original.call(this,when,...args);
      };
      const stamp=AudioContext.prototype.getOutputTimestamp;
      AudioContext.prototype.getOutputTimestamp=function(){
        if(window.tempoInjectedSample){
          window.tempoInjectedSample.reads++;
          return window.tempoInjectedSample.pair;
        }
        // A separate non-graded visual freeze; never active on an injected entry.
        if(window.tempoFrozenVisualSeconds!==null)
          return {contextTime:window.tempoFrozenVisualSeconds,performanceTime:performance.now()};
        return stamp.call(this);
      };
    });
    await p.goto(url);
    const canvas=p.locator('#tempo-canvas[data-renderer=perspective]'),entry=p.locator('#tempo-entrance'),report=p.locator('#tempo-overview');
    await canvas.waitFor();
    const act=async(mode)=>{
      await p.evaluate(()=>window.tempoOscillators.length=0);
      await p.locator('#tempo-start').click();
      await p.waitForFunction(()=>document.querySelector('#tempo-entrance').getAttribute('aria-disabled')==='false');
      const starts=await p.evaluate(()=>window.tempoOscillators.slice());
      const round=makeRehearsal(mode),model=tempoAudioPlan(round),start=starts[0].when;
      assert.equal(starts.length,model.events.length);
      for(const [i,tone] of starts.entries())assert.ok(Math.abs(tone.when-start-model.events[i].at)<1e-9);
      const cues=starts.filter(e=>e.wave==='triangle'&&e.pitch>500);
      assert.equal(cues.length,6);
      assert.deepEqual(cues.map(e=>Math.round((e.when-start)*1000)),model.events.filter(e=>e.kind==='cue').map(e=>Math.round(e.at*1000)));
      return {round,start,cues:cueMilliseconds(cues,start),oscillators:starts.length};
    };
    const cueMilliseconds=(cues,base)=>cues.map(e=>Math.round((e.when-base)*1000));
    const waitAt=(when)=>p.waitForFunction((t)=>window.tempoContext.currentTime>=t+.022,when);
    const injected=[];
    async function inject(seconds,{hit=null,key=' ',repeat=false}={}){
      const delayMs=hit?61:37,sampleAdvanceMs=hit?61:-37;
      // Even the later pointer pair is in the real context's elapsed audio time.
      await waitAt(seconds+Math.max(0,sampleAdvanceMs)/1000);
      const witness=await p.evaluate(async ({seconds,hit,key,repeat,delayMs,sampleAdvanceMs})=>{
        const common={bubbles:true,cancelable:true};
        let target,event;
        if(hit){
          target=document.querySelector('#tempo-canvas');
          const r=target.getBoundingClientRect();
          event=new PointerEvent('pointerdown',{...common,button:0,isPrimary:true,pointerType:'touch',
            clientX:r.left+hit.x,clientY:r.top+hit.y});
        }else{
          target=document.querySelector('#tempo-entrance');
          event=new KeyboardEvent('keydown',{...common,key,repeat});
        }
        // Make dispatch observably newer than the real Event timestamp. Timer
        // overshoot is irrelevant: these two sample coordinates describe the
        // SAME moment on their respective clocks, not the time of the read.
        let ageMs;
        while((ageMs=performance.now()-event.timeStamp)<delayMs)
          await new Promise(done=>setTimeout(done,Math.ceil(delayMs-ageMs)));
        if(!(ageMs<1000))throw new Error('synthetic tempo event exceeded the production timestamp window: '+ageMs+' ms');
        if(window.tempoFrozenVisualSeconds!==null)throw new Error('cannot grade while visual clock is frozen');
        // Exercise forward projection from an earlier key sample, and
        // backward projection from a later pointer sample.
        const pair={contextTime:seconds+sampleAdvanceMs/1000,performanceTime:event.timeStamp+sampleAdvanceMs};
        const audioReachedPair=window.tempoContext.currentTime>=pair.contextTime;
        if(!audioReachedPair)throw new Error('real AudioContext has not reached the synthetic sample');
        const sample={pair,reads:0};
        window.tempoInjectedSample=sample;
        try{target.dispatchEvent(event);}finally{window.tempoInjectedSample=null;}
        return {kind:hit?'pointerdown':'keydown',repeat,trusted:event.isTrusted,requestedDelayMs:delayMs,
          eventAgeMs:ageMs,sampleAdvanceMs,audioReachedPair,reads:sample.reads,
          projectedSeconds:pair.contextTime+(event.timeStamp-pair.performanceTime)/1000};
      },{seconds,hit,key,repeat,delayMs,sampleAdvanceMs});
      assert.equal(witness.trusted,false);
      assert.ok(witness.eventAgeMs>=witness.requestedDelayMs);
      assert.equal(witness.sampleAdvanceMs,hit?61:-37);
      assert.equal(witness.reads,repeat?0:1);
      assert.ok(Math.abs(witness.projectedSeconds-seconds)<1e-12);
      injected.push(witness);
    }
    const guide=await act('guided');
    await p.waitForFunction(()=>document.activeElement.id==='tempo-entrance');
    await entry.tap();
    const nativeEntry=await p.evaluate(()=>window.tempoNativeEntry);
    assert.deepEqual(nativeEntry,{trusted:true,pointerType:'touch',primary:true});
    assert.match(await p.locator('#tempo-count').textContent(),/已记录 1 次/);
    assert.ok(await p.evaluate(()=>window.tempoOscillators.some(tone=>tone.wave==='triangle'&&Math.abs(tone.pitch-329.62756)<.005)));
    const point=2.275,phaseTime=guide.start+guide.round.map.timeAt(point);
    await waitAt(phaseTime);
    await p.evaluate((t)=>{window.tempoFrozenVisualSeconds=t;},phaseTime);
    await p.waitForFunction((beat)=>{
      const canvasBeat=Number(document.querySelector('#tempo-canvas').dataset.beat);
      const progressBeat=document.querySelector('#tempo-progress').value;
      // One browser task observes both properties under the existing tolerance.
      return Math.abs(canvasBeat-beat)<.002&&Math.abs(progressBeat-beat)<.002;
    },point);
    if(process.env.TEMPO_SCREENSHOTS)await p.screenshot({path:'/tmp/tempo-trajectory-desktop.png',fullPage:true});
    await p.evaluate(()=>{window.tempoFrozenVisualSeconds=null;});
    const [ga,gb]=guide.round.targetTimes;
    await inject(guide.start+ga.seconds-.180);
    await inject(guide.start+ga.seconds-.110,{repeat:true});
    assert.match(await p.locator('#tempo-count').textContent(),/已记录 2 次/);
    await inject(guide.start+ga.seconds);
    await p.setViewportSize({width:390,height:900});await canvas.scrollIntoViewIfNeeded();
    const bounds=await canvas.boundingBox(),hit=tempoEntryTarget(Math.round(bounds.width),Math.round(bounds.height));
    await inject(guide.start+gb.seconds+.170,{hit});
    assert.match(await p.locator('#tempo-count').textContent(),/已记录 4 次/);
    await p.waitForFunction(()=>document.querySelector('#tempo-overview').dataset.passed==='false');
    assert.match(await report.textContent(),/到位 0 \/ 3 · 提前 1 · 拖后 1 · 漏入 1 · 多入 2/);
    const chart=await p.locator('#tempo-phrases li').evaluateAll(items=>items.map(item=>[item.dataset.state,item.textContent]));
    assert.match(chart[0][1],/提前（-180 ms）/);assert.match(chart[1][1],/拖后（\+170 ms）/);assert.equal(chart[2][0],'missed');
    assert.match(await p.locator('#tempo-extra').textContent(),/同一次入场重复 1，窗口外 1/);
    await p.locator('#tempo-transfer').click();
    assert.equal(await p.locator('#tempo-guide').isVisible(),false);
    assert.equal(await p.locator('#tempo-cues').textContent(),'');
    const transfer=await act('transfer');
    assert.notDeepEqual(transfer.cues,guide.cues);
    const rate=transfer.round.map.timeAt(2);
    await waitAt(transfer.start+rate);
    assert.equal(await canvas.getAttribute('data-beat'),null);
    if(process.env.TEMPO_SCREENSHOTS)await p.screenshot({path:'/tmp/tempo-trajectory-mobile.png',fullPage:true});
    const offsets=[.012,-.028,.035];
    for(const [i,target] of transfer.round.targetTimes.entries())await inject(transfer.start+target.seconds+offsets[i],{key:i%2?'Enter':' '});
    await p.waitForFunction(()=>document.querySelector('#tempo-overview').dataset.passed==='true');
    assert.match(await report.textContent(),/到位 3 \/ 3 · 提前 0 · 拖后 0 · 漏入 0 · 多入 0/);
    const exact=await p.locator('#tempo-phrases li').allTextContents();
    for(const [i,ms] of [12,-28,35].entries())assert.match(exact[i],new RegExp((ms>0?'\\+':'')+ms+' ms'));
    assert.match(await p.locator('#tempo-extra').textContent(),/浏览器输出时间戳/);
    for(const width of [1440,390,320]){
      await p.setViewportSize({width,height:900});
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
      const box=await entry.boundingBox();assert.ok(box.width>=44&&box.height>=44);
    }
    const noCanvas=await browser.newPage({viewport:{width:320,height:890},reducedMotion:'reduce',hasTouch:true});
    noCanvas.on('pageerror',e=>errors.push(e.message));
    await noCanvas.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await noCanvas.goto(url);
    await noCanvas.locator('#tempo-fallback').waitFor();
    await noCanvas.locator('#tempo-demo').click();
    await noCanvas.waitForFunction(()=>document.querySelector('#tempo-audio').textContent.includes('提示音结束'));
    await noCanvas.locator('#tempo-start').click();
    await noCanvas.waitForFunction(()=>document.querySelector('#tempo-entrance').getAttribute('aria-disabled')==='false');
    await noCanvas.keyboard.press('Space');
    assert.match(await noCanvas.locator('#tempo-count').textContent(),/已记录 1 次/);
    assert.ok(Number.isInteger(await noCanvas.locator('#tempo-progress').evaluate(node=>node.value)));
    await noCanvas.locator('#tempo-stop').click();
    assert.match(await noCanvas.locator('#tempo-audio').textContent(),/未将未完成的轮次计分/);
    const noAudio=await browser.newPage();
    await noAudio.addInitScript(()=>{window.AudioContext=window.webkitAudioContext=undefined;});
    await noAudio.goto(url);
    await noAudio.locator('#tempo-start').click();
    await noAudio.waitForFunction(()=>document.querySelector('#tempo-audio').textContent.includes('未计分'));
    assert.equal(await noAudio.locator('#tempo-overview').getAttribute('data-passed'),null);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({sound:'real Web Audio scheduling; injected output-clock offsets do not measure hardware or human performance',
      guidedScheduled:guide.oscillators,transferScheduled:transfer.oscillators,guidedCueMs:guide.cues,transferCueMs:transfer.cues,
      sameAudioPhase:true,guideAcknowledged:{earlyMs:-180,lateMs:170,missed:1,duplicates:1,outside:1},transferOffsetsMs:[12,-28,35],
      transferHidden:true,keyboard:true,touch:true,nativeEntry,
      syntheticOutputClock:{pairedToEvent:true,samples:injected.map(({projectedSeconds,...item})=>item)},
      canvasFallback:true,audioUnavailableNeutral:true,widths:[1440,390,320],errors}));
  }finally{await browser?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
