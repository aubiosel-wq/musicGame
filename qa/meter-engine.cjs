const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

(async()=>{
  const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4298),url='http://127.0.0.1:'+port+'/meter-engine.html';
  const model=await import(pathToFileURL(resolve(root,'src/meter-engine-model.js')));
  const {meterTileTargets}=await import(pathToFileURL(resolve(root,'src/meter-engine-scene.js')));
  const service=process.env.METER_STATIC
    ?spawn('python',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root})
    :spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    await once(service.stdout,'data');
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:1440,height:960},reducedMotion:'reduce',hasTouch:true});
    const errors=[];p.on('pageerror',error=>errors.push(error.message));
    await p.addInitScript(()=>{
      window.meterQaOscillators=[];
      const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
      OscillatorNode.prototype.start=function(at,...rest){
        const row={at,pitch:this.frequency.value,wave:this.type};
        this.__meterQaRow=row;window.meterQaOscillators.push(row);
        return start.call(this,at,...rest);
      };
      OscillatorNode.prototype.stop=function(at){if(this.__meterQaRow&&at)this.__meterQaRow.end=at;return stop.call(this,at);};
    });
    await p.goto(url);
    const canvas=p.locator('#meter-canvas[data-renderer=perspective]'),score=p.locator('#meter-score-bars');
    await canvas.waitFor();
    assert.match(await score.locator('svg').nth(0).getAttribute('aria-label'),/连至后一小节/);
    assert.match(await score.locator('svg').nth(1).getAttribute('aria-label'),/从前小节延续/);
    const capture=async(key)=>{
      await p.evaluate(()=>window.meterQaOscillators.length=0);
      const button=p.locator('[data-play="'+key+'"]');
      await button.click();
      await p.waitForFunction((key)=>document.querySelector('[data-play="'+key+'"]').getAttribute('aria-pressed')==='true',key);
      const rows=await p.evaluate(()=>window.meterQaOscillators.slice());
      const t0=rows.find(row=>row.wave==='triangle'&&row.pitch>250&&row.pitch<500).at;
      return {
        motif:rows.filter(row=>row.wave==='triangle'&&row.pitch>250&&row.pitch<500)
          .map(row=>[+((row.at-t0).toFixed(4)),+((row.end-row.at).toFixed(4)),+(row.pitch.toFixed(3))]),
        pulse:rows.filter(row=>row.wave==='sine').map(row=>+((row.at-t0).toFixed(4))),
        subdivision:rows.filter(row=>row.pitch===980).length,
        accent:rows.filter(row=>row.pitch===780).map(row=>+((row.at-t0).toFixed(4))),
      };
    };
    const dry=await capture('dry'),even=await capture('subdivision'),triple=await capture('triple'),duple=await capture('duple'),accent=await capture('accent');
    assert.equal(dry.motif.length,model.GUIDE.notes.length*2);
    for(const mix of [even,triple,duple,accent])assert.deepEqual(mix.motif,dry.motif);
    assert.equal(even.subdivision,24);assert.deepEqual(even.pulse,[]);
    assert.deepEqual(triple.pulse.slice(0,6),[0,.494,.988,1.482,1.976,2.47]);
    assert.deepEqual(duple.pulse.slice(0,4),[0,.741,1.482,2.223]);
    assert.deepEqual(accent.accent,[1.729,4.693]);
    await p.locator('#meter-stop').click();
    const tick=(i)=>p.locator('#meter-native [data-tick="'+i+'"]');
    const marks=()=>p.locator('input[value=marks]').check();
    const beats=()=>p.locator('input[value=beats]').check();
    const clear=()=>p.locator('#meter-clear').click();
    const submit=()=>p.locator('#meter-submit').click();
    const verdict=p.locator('#meter-result');
    async function place(meter,sync,{tapFirst=false}={}){
      await beats();
      for(const [idx,i] of model.pulsePositions(meter).entries()){
        if(idx===0&&tapFirst){
          const {width,height}=await canvas.boundingBox();
          const pos=meterTileTargets(Math.round(width),Math.round(height))[i];
          await canvas.tap({position:{x:pos.x,y:pos.y}});
        }else await tick(i).click();
        assert.equal(await tick(i).getAttribute('aria-pressed'),'true');
      }
      await marks();
      for(const i of sync)await tick(i).click();
    }
    await p.setViewportSize({width:390,height:900});
    await p.locator('#meter-hints').check();
    assert.equal(await p.locator('#meter-native [data-suggest="1"]').count(),6);
    await p.locator('#meter-hints').uncheck();
    await place('triple',[1,5],{tapFirst:true});
    assert.equal(await tick(6).isDisabled(),true);
    await tick(7).click();
    await submit();
    assert.match(await verdict.textContent(),/持续切分：正确 2，漏标 0，多标 1/);
    await tick(7).click();
    await submit();
    assert.equal(await verdict.getAttribute('data-pass'),'true');
    await clear();
    await p.locator('#meter-choice').selectOption('duple');
    await place('duple',[5,8]);
    await submit();
    assert.equal(await verdict.getAttribute('data-pass'),'true');
    await p.locator('#meter-hints').check();
    if(process.env.METER_SCREENSHOTS)await p.screenshot({path:'/tmp/meter-engine-mobile.png',fullPage:true});
    await p.locator('#meter-transfer').click();
    assert.equal(await p.locator('#meter-hint-option').isVisible(),false);
    assert.equal(await p.locator('[data-play=triple]').isVisible(),false);
    assert.equal(await p.locator('#meter-native [data-suggest="1"],#meter-native [data-beat="1"],#meter-native [data-mark="1"]').count(),0);
    assert.equal(await p.locator('#meter-choice').inputValue(),'');
    await submit();
    assert.match(await verdict.textContent(),/完整播放/);
    const first=await capture('hidden');
    assert.equal(first.motif.length,model.TRANSFERS[0].notes.length*2);
    assert.notDeepEqual(first.motif,dry.motif);
    assert.deepEqual(first.pulse.slice(0,6),[0,.41,.82,1.23,1.64,2.05]);
    assert.equal(await p.locator('#meter-native [data-suggest="1"]').count(),0);
    await p.waitForTimeout(1000*(model.SIZE*model.TRANSFERS[0].tick+.15));
    await p.locator('#meter-choice').selectOption('duple');
    await place('duple',[2]);
    await submit();
    assert.equal(await verdict.getAttribute('data-pass'),'false');
    assert.match(await verdict.textContent(),/未揭示位置/);
    await clear();
    await p.locator('#meter-choice').selectOption('triple');
    await place('triple',[7,9]);
    await submit();
    assert.equal(await verdict.getAttribute('data-pass'),'true');
    await p.locator('#meter-other').click();
    const second=await capture('hidden');
    assert.deepEqual(second.pulse.slice(0,4),[0,.867,1.734,2.601]);
    assert.notDeepEqual(second.motif,first.motif);
    await p.waitForTimeout(1000*(model.SIZE*model.TRANSFERS[1].tick+.15));
    await p.locator('#meter-choice').selectOption('duple');
    await place('duple',[5,8]);
    await submit();
    assert.equal(await verdict.getAttribute('data-pass'),'true');
    for(const width of [1440,390,320]){
      await p.setViewportSize({width,height:900});
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
      await beats();
      const size=await tick(0).boundingBox();
      assert.ok(size.width>=44&&size.height>=44);
    }
    await p.setViewportSize({width:1440,height:960});
    if(process.env.METER_SCREENSHOTS)await p.screenshot({path:'/tmp/meter-engine-desktop.png',fullPage:true});
    const fallback=await browser.newPage({viewport:{width:320,height:900},reducedMotion:'reduce'});
    fallback.on('pageerror',error=>errors.push(error.message));
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await fallback.goto(url);
    await fallback.locator('#meter-fallback').waitFor();
    assert.equal(await fallback.locator('#meter-native button').count(),12);
    const altTick=fallback.locator('#meter-native [data-tick="0"]');
    await altTick.focus();
    await fallback.keyboard.press('ArrowRight');
    await fallback.keyboard.press('Space');
    assert.equal(await fallback.locator('#meter-native [data-tick="1"]').getAttribute('aria-pressed'),'true');
    await fallback.locator('[data-play=triple]').click();
    await fallback.waitForFunction(()=>document.querySelector('[data-play=triple]').getAttribute('aria-pressed')==='true');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({audioSchedule:'real Web Audio oscillator starts; not hardware',identicalMotifOscillators:dry.motif.length,
      tripleBeatStarts:triple.pulse.slice(0,6),dupleBeatStarts:duple.pulse.slice(0,4),twoFreshAccents:true,
      guidedBoth:true,transferBoth:true,scoreTie:true,touch:true,keyboard:true,canvasFallback:true,
      responsiveWidths:[1440,390,320],errors}));
  }finally{await browser?.close();service.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
