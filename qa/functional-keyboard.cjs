const playwright=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

(async()=>{
  const engine=process.env.QA_BROWSER||'chromium';
  if(!['chromium','webkit'].includes(engine))throw Error('Use chromium or webkit');
  const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4374),url='http://127.0.0.1:'+port+'/functional-keyboard.html';
  const model=await import(pathToFileURL(resolve(root,'src/functional-keyboard-model.js')));
  const {keyboardStageTargets}=await import(pathToFileURL(resolve(root,'src/functional-keyboard-scene.js')));
  const host=process.env.FK_STATIC
    ?spawn('python',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root})
    :spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  const testedWidths=[1440,930,791,790,681,680,432,390,361,360,320];
  let browser;
  try{
    await once(host.stdout,'data');
    browser=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{}),});
    const p=await browser.newPage({viewport:{width:1440,height:950},hasTouch:true,reducedMotion:'reduce'});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      window.fkOscillators=[];
      const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
      OscillatorNode.prototype.start=function(time,...rest){
        this.__fkTone={time,wave:this.type,pitch:this.frequency.value};
        window.fkOscillators.push(this.__fkTone);
        return start.call(this,time,...rest);
      };
      OscillatorNode.prototype.stop=function(time){if(this.__fkTone&&Number.isFinite(time))this.__fkTone.end=time;return stop.call(this,time);};
    });
    await p.goto(url);
    const canvas=p.locator('canvas[data-renderer=perspective]'),selected=p.locator('#fk-selection'),result=p.locator('#fk-result');
    const slot=(i)=>p.locator('#fk-slots [data-slot="'+i+'"]');
    const key=(i)=>p.locator('#fk-keys [data-note="'+i+'"]');
    await canvas.waitFor();
    assert.equal(await p.locator('.fk-melody-svg').count(),4);
    assert.equal(await p.locator('#fk-keys button').count(),24);
    assert.equal(await p.locator('#fk-slots button').count(),11);
    const submit=()=>p.locator('#fk-submit').click();
    async function tap(where,number){
      await canvas.scrollIntoViewIfNeeded();
      const {width,height}=await canvas.boundingBox(),targets=keyboardStageTargets(Math.round(width),Math.round(height));
      const pos=targets[where].find(t=>(where==='keys'?t.note:t.i)===number).center;
      await canvas.tap({position:{x:pos[0],y:pos[1]}});
    }
    const note=(i,pitch)=>new RegExp('，'+model.noteName(pitch)+'$');
    async function write(draft){
      for(const [i,pitch] of draft.entries()){
        await slot(i).click();
        if(pitch===null)await p.locator('#fk-delete').click();
        else await key(pitch).click();
        assert.match(await slot(i).getAttribute('aria-label'),note(i,pitch));
      }
    }
    async function capture(key,mode,draft){
      const exercise=model.EXERCISES[mode],plan=model.accompanimentPlan(exercise,draft,{mode:key==='sample'?'together':key});
      await p.evaluate(()=>window.fkOscillators.length=0);
      await p.locator('[data-play="'+key+'"]').click();
      await p.waitForFunction(k=>document.querySelector('[data-play="'+k+'"]').getAttribute('aria-pressed')==='true',key);
      const rows=await p.evaluate(()=>window.fkOscillators.slice());
      const t0=rows[0].time-plan.events[0].at,bass=[],fixed=[];
      let cursor=0;
      for(const event of plan.events){
        const count=event.kind==='harmony'?2:3;
        const expectedWave=event.kind==='bass'?'triangle':'sine';
        const hz=440*2**((event.pitch-69)/12);
        for(let i=0;i<count;i++){
          const tone=rows[cursor++];
          assert.ok(Math.abs(tone.time-t0-event.at)<1e-9);
          assert.ok(Math.abs(tone.pitch-hz*(i+1))<.005);
          assert.ok(Math.abs(tone.end-tone.time-event.length-.006)<1e-8);
          assert.equal(tone.wave,i===0?expectedWave:'sine');
        }
        (event.kind==='bass'?bass:fixed).push([event.pitch,Math.round(event.at*1000),Math.round(event.length*1000)]);
      }
      assert.equal(cursor,rows.length);
      return {bass,fixed,oscillators:rows.length};
    }

    await p.locator('#fk-hints').check();
    assert.equal(await p.locator('[data-hint="1"]').count(),2);
    await p.setViewportSize({width:390,height:920});
    await tap('slots',3);
    assert.match(await selected.textContent(),/第 2 小节 · F\/A/);
    await tap('keys',41);
    assert.match(await slot(3).getAttribute('aria-label'),/F2$/);
    await slot(0).focus();await p.keyboard.press('ArrowRight');
    assert.equal(await p.evaluate(()=>document.activeElement.dataset.slot),'1');
    await p.locator('#fk-octave').selectOption('48');
    await p.locator('#fk-octave').focus();
    await p.keyboard.press('a');
    assert.match(await slot(1).getAttribute('aria-label'),/未写$/); // combo box owns character keys
    await slot(0).focus();await p.keyboard.press('a');
    assert.match(await slot(0).getAttribute('aria-label'),/C3$/);
    await slot(2).click();await tap('keys',44);
    assert.match(await slot(2).getAttribute('aria-label'),/G♯2$/);
    assert.match(await p.locator('#fk-audio').textContent(),/G♯2/);
    await write(model.GUIDE_SAMPLE);
    await slot(3).click();await key(41).click();await submit();
    assert.equal(await result.getAttribute('data-passed'),'false');
    assert.match(await p.locator('#fk-changes').textContent(),/第 2 小节第 1 拍：注意斜线后的指定低音/);
    await key(45).click();await submit();
    assert.equal(await result.getAttribute('data-passed'),'true');
    if(process.env.FK_SCREENSHOTS)await p.screenshot({path:'/tmp/functional-keyboard-mobile.png',fullPage:true});
    const guideRef=await capture('reference','guided',model.GUIDE_SAMPLE);
    const guideBass=await capture('bass','guided',model.GUIDE_SAMPLE);
    const guideTogether=await capture('together','guided',model.GUIDE_SAMPLE);
    assert.deepEqual(guideTogether.fixed,guideRef.fixed);assert.deepEqual(guideTogether.bass,guideBass.bass);
    assert.equal(guideBass.bass.length,10);

    await p.locator('#fk-transfer').click();
    assert.match(await p.locator('#fk-stage-piece').textContent(),/D 大调/);
    assert.equal(await p.locator('#fk-hint-block').isVisible(),false);
    assert.equal(await p.locator('#fk-sample').isVisible(),false);
    assert.equal(await p.locator('[data-hint="1"]').count(),0);
    assert.match(await p.locator('[data-bar="2"] strong').textContent(),/A\/C♯ · V⁶/);
    assert.match(await slot(3).getAttribute('aria-label'),/未写$/);
    assert.equal(await p.locator('.fk-melody-svg .fk-accidental').count(),8);
    const first=[50,45,null,47,42,null,49,45,49,50,45],second=[38,45,null,47,54,null,49,52,51,50,45];
    await write(first);await submit();
    assert.equal(await result.getAttribute('data-passed'),'true');
    const one=await capture('together','transfer',first);
    await write(second);await submit();
    assert.equal(await result.getAttribute('data-passed'),'true');
    const two=await capture('together','transfer',second);
    assert.deepEqual(one.fixed,two.fixed);assert.notDeepEqual(one.bass,two.bass);
    await p.locator('#fk-stop').click();
    await p.locator('#fk-guided').click();
    assert.match(await slot(3).getAttribute('aria-label'),/A2$/);
    await p.locator('#fk-transfer').click();
    assert.match(await slot(0).getAttribute('aria-label'),/D2$/);
    for(const width of testedWidths){
      await p.setViewportSize({width,height:width<=390?568:900});
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
      const metrics=await p.locator('#fk-slots button,#fk-keys button').evaluateAll(
        list=>Math.min(...list.flatMap(x=>[x.getBoundingClientRect().width,x.getBoundingClientRect().height])));
      assert.ok(metrics>=44,'native hit dimension at '+width+'px: '+metrics);
      if(width===390||width===320){
        await slot(0).tap();
        await key(50).scrollIntoViewIfNeeded();
        assert.equal(await key(50).evaluate(e=>{
          const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
          return e===hit||e.contains(hit);
        }),true,'native center hit at '+width+'px');
        await key(50).tap();
        assert.match(await slot(0).getAttribute('aria-label'),note(0,50));
      }
    }
    await p.setViewportSize({width:1440,height:950});
    if(process.env.FK_SCREENSHOTS)await p.screenshot({path:'/tmp/functional-keyboard-desktop.png',fullPage:true});

    const fallback=await browser.newPage({viewport:{width:320,height:900},reducedMotion:'reduce'});
    fallback.on('pageerror',e=>errors.push(e.message));
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await fallback.goto(url);await fallback.locator('#fk-fallback').waitFor();
    await fallback.locator('#fk-keys [data-note="36"]').focus();
    await fallback.keyboard.press('Space');
    assert.match(await fallback.locator('#fk-slots [data-slot="0"]').getAttribute('aria-label'),/C2$/);
    await fallback.locator('[data-play=together]').click();
    await fallback.waitForFunction(()=>document.querySelector('[data-play=together]').getAttribute('aria-pressed')==='true');
    const blocked=await browser.newPage();
    await blocked.addInitScript(()=>{window.AudioContext=window.webkitAudioContext=undefined;});
    await blocked.goto(url);
    await blocked.locator('#fk-keys [data-note="48"]').click();
    assert.match(await blocked.locator('#fk-audio').textContent(),/未能发声/);
    assert.match(await blocked.locator('#fk-slots [data-slot="0"]').getAttribute('aria-label'),/C3$/);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({actualWebAudio:'isolated and combined oscillator schedules; no hardware',
      guidedOscillators:{reference:guideRef.oscillators,bass:guideBass.oscillators,together:guideTogether.oscillators},
      realTouchCanvasKeysAndSlots:true,slashBassRejected:true,transferSolutions:2,transferReferenceUnchanged:true,neutralTransfer:true,
      independentDrafts:true,nativeKeyboard:true,nativeNoCanvas:true,blockedAudioStillEditable:true,nativeCentersHit:[390,320],widths:testedWidths,engine,errors}));
  }finally{await browser?.close();host.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
