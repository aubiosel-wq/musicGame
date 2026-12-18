const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

(async()=>{
  const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4396),url='http://127.0.0.1:'+port+'/guide-tone-chamber.html';
  const {GUIDE,TRANSFER,DEMOS,blankDraft,nameOf,guideTonePlan,optimalPaths}=await import(pathToFileURL(resolve(root,'src/guide-tone-chamber-model.js')));
  const {chamberTargets}=await import(pathToFileURL(resolve(root,'src/guide-tone-chamber-scene.js')));
  const host=process.env.GT_STATIC
    ?spawn('python',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root})
    :spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    await once(host.stdout,'data');
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:1440,height:950},hasTouch:true,reducedMotion:'reduce'});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      window.gtAudio=[];
      const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
      OscillatorNode.prototype.start=function(time,...args){
        this.__gtStart={time,wave:this.type,pitch:this.frequency.value};
        window.gtAudio.push(this.__gtStart);
        return start.call(this,time,...args);
      };
      OscillatorNode.prototype.stop=function(time){if(this.__gtStart&&Number.isFinite(time))this.__gtStart.end=time;return stop.call(this,time);};
    });
    await p.goto(url);
    const canvas=p.locator('canvas[data-renderer=perspective]'),selection=p.locator('#gt-selection'),result=p.locator('#gt-result');
    const button=(c,v)=>p.locator('#gt-cells button[data-col="'+c+'"][data-voice="'+v+'"]');
    const pitch=p.locator('#gt-pitch');
    await canvas.waitFor();
    assert.equal(await p.locator('#gt-cells button').count(),6);
    assert.equal(await pitch.locator('option').count(),26);
    assert.match(await p.locator('#gt-chart').textContent(),/三音 F · 七音 C/);
    await p.locator('#gt-hints').check();
    assert.ok(await pitch.locator('[data-hint="1"]').count()>0);
    async function target(draft,c,v){
      await canvas.scrollIntoViewIfNeeded();
      const b=await canvas.boundingBox();
      const t=chamberTargets(Math.round(b.width),Math.round(b.height),draft).find(t=>t.col===c&&t.voice===v);
      return {local:{x:t.x,y:t.y},page:{x:b.x+t.x,y:b.y+t.y}};
    }
    const drag=await target(blankDraft(),0,0);
    await p.mouse.move(drag.page.x,drag.page.y);await p.mouse.down();
    await p.mouse.move(drag.page.x,drag.page.y+20,{steps:4});await p.mouse.up();
    assert.equal(await pitch.inputValue(),'60');
    assert.match(await button(0,0).getAttribute('aria-label'),/C4$/);
    await p.setViewportSize({width:390,height:900});
    const hit=await target([[60,null],[null,null],[null,null]],2,1);
    await canvas.tap({position:hit.local});
    assert.match(await selection.textContent(),/Cmaj7 · 高声部/);

    async function enter(room,draft){
      for(const [i,pair] of draft.entries())for(const [voice,note] of pair.entries()){
        await button(i,voice).click();
        await pitch.selectOption(String(note));
        assert.match(await button(i,voice).getAttribute('aria-label'),new RegExp(nameOf(note,room.flat)+'$'));
      }
    }
    async function check(value){
      await p.locator('#gt-submit').click();
      assert.equal(await result.getAttribute('data-passed'),String(value));
    }
    async function capture(key,room,draft,parts){
      const plan=guideTonePlan(room,draft,parts),control=p.locator('[data-play="'+key+'"]');
      await p.evaluate(()=>window.gtAudio.length=0);
      await control.click();
      await p.waitForFunction(k=>document.querySelector('[data-play="'+k+'"]').getAttribute('aria-pressed')==='true',key);
      const rows=await p.evaluate(()=>window.gtAudio.slice()),t0=rows[0].time-plan.events[0].at;
      assert.equal(rows.length,plan.events.length*2);
      for(const [i,event] of plan.events.entries()){
        const hz=440*2**((event.pitch-69)/12);
        for(const partial of [0,1]){
          const row=rows[i*2+partial],ratio=partial?(event.voice==='high'?3:2):1;
          assert.ok(Math.abs(row.time-t0-event.at)<1e-8);
          assert.ok(Math.abs(row.pitch-hz*ratio)<.004);
          assert.ok(Math.abs(row.end-row.time-event.len-.005)<1e-8);
          assert.equal(row.wave,event.voice==='low'&&!partial?'triangle':'sine');
        }
      }
      return {notes:plan.events,oscillators:rows.length};
    }
    await enter(GUIDE,DEMOS.guideWide);await check(false);
    assert.match(await result.textContent(),/三音＋七音 3 \/ 3.*同一声部角色连接 2 \/ 2.*总移动 24 半音/);
    await enter(GUIDE,DEMOS.guideClose);await check(true);
    const bass=await capture('bass',GUIDE,DEMOS.guideClose,['bass']);
    const low=await capture('low',GUIDE,DEMOS.guideClose,['low']);
    const high=await capture('high',GUIDE,DEMOS.guideClose,['high']);
    const all=await capture('together',GUIDE,DEMOS.guideClose,['bass','low','high']);
    for(const [part,sample] of [['bass',bass],['low',low],['high',high]])assert.deepEqual(all.notes.filter(e=>e.voice===part),sample.notes);
    await p.locator('#gt-stop').click();
    if(process.env.GT_SCREENSHOTS)await p.screenshot({path:'/tmp/guide-tone-mobile.png',fullPage:true});
    await p.locator('#gt-transfer').click();
    assert.equal(await p.locator('#gt-teach').isVisible(),false);
    assert.equal(await pitch.locator('[data-hint="1"]').count(),0);
    assert.doesNotMatch(await p.locator('#gt-chart').textContent(),/三音|七音/);
    await p.locator('input[name=gt-ear][value=B]').check();
    await p.locator('#gt-ear-submit').click();
    assert.match(await p.locator('#gt-ear').textContent(),/完整听完/);
    const empty=await canvas.evaluate(el=>el.toDataURL());
    const soundA=await capture('A',TRANSFER,DEMOS.transferA,['bass','low','high']);
    assert.equal(await canvas.evaluate(el=>el.toDataURL()),empty);
    await p.waitForFunction(()=>document.querySelector('#gt-audio').textContent.includes('已完整听完 A'));
    const soundB=await capture('B',TRANSFER,DEMOS.transferB,['bass','low','high']);
    assert.equal(await canvas.evaluate(el=>el.toDataURL()),empty);
    assert.deepEqual(soundA.notes.map(e=>({...e,pitch:e.pitch%12})),soundB.notes.map(e=>({...e,pitch:e.pitch%12})));
    assert.notDeepEqual(soundA.notes,soundB.notes);
    await p.waitForFunction(()=>document.querySelector('#gt-audio').textContent.includes('已完整听完 B'));
    await p.locator('input[name=gt-ear][value=A]').check();
    await p.locator('#gt-ear-submit').click();
    assert.equal(await p.locator('#gt-ear').getAttribute('data-passed'),'false');
    await p.locator('input[name=gt-ear][value=B]').check();
    await p.locator('#gt-ear-submit').click();
    assert.equal(await p.locator('#gt-ear').getAttribute('data-passed'),'true');
    for(const valid of optimalPaths(TRANSFER).paths){await enter(TRANSFER,valid);await check(true);}
    await p.locator('#gt-guided').click();
    assert.match(await button(0,0).getAttribute('aria-label'),/F3$/);
    await p.locator('#gt-transfer').click();
    assert.match(await button(0,0).getAttribute('aria-label'),/E♭4$/);
    for(const width of [1440,390,320]){
      await p.setViewportSize({width,height:900});
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
      const dimensions=await p.locator('#gt-cells button,#gt-pitch').evaluateAll(controls=>Math.min(...controls.flatMap(el=>[el.getBoundingClientRect().width,el.getBoundingClientRect().height])));
      assert.ok(dimensions>=44);
    }
    await p.setViewportSize({width:1440,height:950});
    if(process.env.GT_SCREENSHOTS)await p.screenshot({path:'/tmp/guide-tone-desktop.png',fullPage:true});
    const fallback=await browser.newPage({viewport:{width:320,height:930},reducedMotion:'reduce'});
    fallback.on('pageerror',e=>errors.push(e.message));
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await fallback.goto(url);await fallback.locator('#gt-fallback').waitFor();
    await fallback.locator('[data-col="0"][data-voice="0"]').focus();
    await fallback.keyboard.press('ArrowUp');await fallback.keyboard.press('ArrowRight');
    assert.match(await fallback.locator('#gt-selection').textContent(),/G7 · 高声部/);
    await fallback.locator('#gt-pitch').selectOption('59');
    assert.match(await fallback.locator('[data-col="1"][data-voice="1"]').getAttribute('aria-label'),/B3$/);
    await fallback.locator('[data-play="high"]').click();
    await fallback.waitForFunction(()=>document.querySelector('[data-play=high]').getAttribute('aria-pressed')==='true');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({browserAudio:'actual scheduled Web Audio, no hardware',soloOscillators:[bass.oscillators,low.oscillators,high.oscillators],
      guideFull:all.oscillators,blindEach:[soundA.oscillators,soundB.oscillators],onlyOctavesChanged:true,minimumTransferSolutions:2,
      excessiveMotionRejected:true,blindCanvasUnchanged:true,heardBeforeScore:true,actualDragAndTouch:true,keyboardAndNoCanvas:true,
      widths:[1440,390,320],errors}));
  }finally{await browser?.close();host.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
