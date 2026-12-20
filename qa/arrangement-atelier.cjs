const {chromium,webkit}=require('playwright');
const engine=process.env.QA_BROWSER||'chromium';
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

(async()=>{
  const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4425),url='http://127.0.0.1:'+port+'/arrangement-atelier.html';
  const model=await import(pathToFileURL(resolve(root,'src/arrangement-atelier-model.js')));
  const {arrangementTargets}=await import(pathToFileURL(resolve(root,'src/arrangement-atelier-scene.js')));
  const service=process.env.AA_STATIC
    ?spawn('python',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root})
    :spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    await once(service.stdout,'data');
    assert.ok(['chromium','webkit'].includes(engine),'unsupported browser engine');
    browser=await (engine==='webkit'?webkit:chromium).launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
    const p=await browser.newPage({viewport:{width:1440,height:950},hasTouch:true,reducedMotion:'reduce'});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      window.aaTones=[];window.aaCanvasLabels=0;
      const fill=CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText=function(...args){
        if(this.canvas.id==='aa-canvas')window.aaCanvasLabels++;
        return fill.apply(this,args);
      };
      const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
      OscillatorNode.prototype.start=function(time,...args){
        this.__aaRow={time,wave:this.type,hz:this.frequency.value};window.aaTones.push(this.__aaRow);
        return start.call(this,time,...args);
      };
      OscillatorNode.prototype.stop=function(time){if(this.__aaRow&&Number.isFinite(time))this.__aaRow.end=time;return stop.call(this,time);};
    });
    await p.goto(url);
    const canvas=p.locator('canvas[data-renderer=perspective]'),result=p.locator('#aa-result');
    const owner=(i,id)=>p.locator('button[data-span="'+i+'"][data-owner="'+id+'"]');
    const register=(i)=>p.locator('select[data-register="'+i+'"]');
    const slot=(i)=>p.locator('button[data-slot="'+i+'"]');
    await canvas.waitFor();
    assert.equal(await p.locator('#aa-score li').count(),14);
    const originalScore=await p.locator('#aa-score').textContent();
    async function touch(family,matcher){
      await canvas.scrollIntoViewIfNeeded();
      const b=await canvas.boundingBox(),grid=arrangementTargets(Math.round(b.width),Math.round(b.height));
      const [x,y]=grid[family].find(matcher).spot;
      await canvas.tap({position:{x,y}});
    }
    const submit=()=>p.locator('#aa-submit').click();
    async function writeSupport(points){
      for(const [i,{player,pitch}] of points.entries()){
        await slot(i).click();
        await p.locator('#aa-player').selectOption(player);
        await p.locator('#aa-pitch').selectOption(String(pitch));
      }
    }
    const draft=(owners,parts,notes)=>({
      spans:owners.map(part=>({owners:[part],octaves:0})),
      support:notes.map((pitch,i)=>({pitch,player:Array.isArray(parts)?parts[i]:parts})),
    });
    const guide=draft(['flute','clarinet'],'cello',[36,43,41,48,43,47,36,43]);
    const first=draft(['oboe','viola'],'bassoon',[36,43,41,45,43,47,36,40]);
    const second=draft(['viola','oboe'],['bassoon','bassoon','bassoon','bassoon','viola','viola','viola','viola'],[36,43,41,45,55,59,48,52]);
    const partials={flute:[1,2],clarinet:[1,3],cello:[1,2,3],oboe:[1,2,4],viola:[1,2],bassoon:[1,2,3],'score-reference':[1,2]};
    const waveform={flute:'sine',clarinet:'triangle',cello:'triangle',oboe:'triangle',viola:'triangle',bassoon:'triangle','score-reference':'sine'};
    async function capture(room,writing,mode){
      const plan=model.arrangementPlan(room,writing,mode);
      await p.evaluate(()=>window.aaTones.length=0);
      await p.locator('[data-play="'+mode+'"]').click();
      await p.waitForFunction(k=>document.querySelector('[data-play="'+k+'"]').getAttribute('aria-pressed')==='true',mode);
      const audio=await p.evaluate(()=>window.aaTones.slice());
      const base=audio[0].time-plan.events[0].seconds,measured=[];
      let rowIndex=0;
      for(const event of plan.events){
        const hz=440*2**((event.pitch-69)/12);
        const [tone]=audio.slice(rowIndex);
        measured.push({...event,seconds:Math.round((tone.time-base)*100000)/100000,length:Math.round((tone.end-tone.time-.004)*100000)/100000});
        for(const [i,partial] of partials[event.player].entries()){
          const sample=audio[rowIndex++];
          assert.ok(Math.abs(sample.hz-hz*partial)<.004);
          assert.ok(Math.abs(sample.time-base-event.seconds)<1e-8);
          assert.ok(Math.abs(sample.end-sample.time-event.length-.004)<1e-8);
          assert.equal(sample.wave,i===0?waveform[event.player]:'sine');
        }
      }
      assert.equal(rowIndex,audio.length);
      await p.locator('#aa-stop').click();
      return {measured,oscillators:audio.length};
    }
    await p.setViewportSize({width:390,height:900});
    await touch('seats',x=>x.span===0&&x.player===0);
    assert.equal(await owner(0,'flute').getAttribute('aria-pressed'),'true');
    await submit();
    assert.match(await result.textContent(),/缺失 7 · 重复 0/);
    await owner(0,'cello').click();
    await submit();
    assert.match(await result.textContent(),/缺失 7 · 重复 7/);
    await owner(0,'cello').click();await owner(1,'clarinet').click();
    const ref=await capture(model.SCENARIOS.guided,guide,'reference');
    await register(0).selectOption('1');await submit();
    assert.match(await result.textContent(),/缺失 7 · 重复 0 · 更改 7/);
    const changed={...guide,spans:[{...guide.spans[0],octaves:1},guide.spans[1]]};
    const wrong=await capture(model.SCENARIOS.guided,changed,'melody');
    assert.equal(wrong.measured[0].pitch,ref.measured[0].pitch+12);
    await register(0).selectOption('0');
    await p.locator('#aa-transpose').check();
    assert.match(await p.locator('#aa-written').textContent(),/E4 → F♯4/);
    const original=await capture(model.SCENARIOS.guided,guide,'melody');
    const musical=(measured)=>measured.map(({pitch,seconds,length})=>[pitch,seconds,length]);
    assert.deepEqual(musical(original.measured),musical(ref.measured));

    await touch('pads',x=>x.slot===0);
    await p.locator('#aa-player').selectOption('flute');
    await p.locator('#aa-pitch').selectOption('60');
    await submit();
    assert.match(await p.locator('#aa-feedback').textContent(),/长笛正在奏旋律，不能同时奏支撑/);
    await writeSupport(guide.support);await submit();
    assert.equal(await result.getAttribute('data-passed'),'true');
    const g=await capture(model.SCENARIOS.guided,guide,'together');
    assert.deepEqual(musical(g.measured.filter(e=>e.kind==='melody')),musical(ref.measured));
    if(process.env.AA_SCREENSHOTS)await p.screenshot({path:'/tmp/arrangement-atelier-mobile.png',fullPage:true});
    await p.locator('#aa-transfer').click();
    assert.equal(await p.locator('#aa-score').textContent(),originalScore);
    assert.equal(await p.locator('#aa-transpose-block').isVisible(),false);
    assert.match(await p.locator('#aa-players').textContent(),/双簧管.*中提琴.*大管/);
    assert.equal(await p.locator('#aa-owners button[aria-pressed=true]').count(),0);
    await owner(0,'oboe').click();await owner(1,'viola').click();
    await writeSupport(first.support);await submit();
    assert.equal(await result.getAttribute('data-passed'),'true');
    const one=await capture(model.SCENARIOS.transfer,first,'together');
    const backing=await capture(model.SCENARIOS.transfer,first,'support');
    assert.deepEqual(backing.measured,one.measured.filter(note=>note.kind==='support'));
    await owner(0,'oboe').click();await owner(0,'viola').click();
    await owner(1,'viola').click();await owner(1,'oboe').click();
    await writeSupport(second.support);await submit();
    assert.equal(await result.getAttribute('data-passed'),'true');
    const two=await capture(model.SCENARIOS.transfer,second,'together');
    for(const arrangement of [one,two])assert.deepEqual(musical(arrangement.measured.filter(e=>e.kind==='melody')),musical(ref.measured));
    assert.notDeepEqual(one.measured.filter(e=>e.kind==='support'),two.measured.filter(e=>e.kind==='support'));
    if(process.env.AA_SCREENSHOTS){
      await p.setViewportSize({width:1440,height:950});await p.screenshot({path:'/tmp/arrangement-atelier-desktop.png',fullPage:true});
    }
    await owner(0,'viola').click();await owner(0,'bassoon').click();await submit();
    assert.equal(await result.getAttribute('data-passed'),'false');
    assert.match(await p.locator('#aa-feedback').textContent(),/大管的 A4 超出本关乐器音域/);
    await targetMatrix('transfer');
    await p.locator('#aa-guided').click();
    assert.equal(await owner(0,'flute').getAttribute('aria-pressed'),'true');
    assert.match(await slot(0).getAttribute('aria-label'),/大提琴，C2/);

    async function targetMatrix(mode){
      for(const width of [1440,720,390,264,320]){
        await p.setViewportSize({width,height:900});
        await p.waitForFunction(w=>innerWidth===w,width);
        await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,engine+' '+mode+' '+width+'px overflow');
        const targets=await p.locator('#aa-slots button,#aa-owners button,#aa-player,#aa-pitch').evaluateAll(
          els=>els.map(el=>{
            const rect=el.getBoundingClientRect();
            return {control:el.id||el.getAttribute('aria-label')||el.textContent.trim(),
              width:rect.width,height:rect.height};
          }));
        assert.equal(targets.length,16,'expected eight slot buttons, six owner buttons and two selectors');
        assert.deepEqual(targets.filter(el=>el.width<44||el.height<44),[],
          engine+' '+mode+' '+width+'px: Arrangement Atelier requires 44×44 CSS px targets');
      }
    }
    await targetMatrix('guided');
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const before=await p.evaluate(()=>window.aaCanvasLabels);
    await slot(3).click();
    const after=await p.evaluate(()=>window.aaCanvasLabels);
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await p.evaluate(()=>window.aaCanvasLabels),after);assert.equal(after-before,16);
    const fallback=await browser.newPage({viewport:{width:320,height:900},reducedMotion:'reduce'});
    fallback.on('pageerror',e=>errors.push(e.message));
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await fallback.goto(url);await fallback.locator('#aa-fallback').waitFor();
    await fallback.locator('[data-span="0"][data-owner="flute"]').focus();await fallback.keyboard.press('Space');
    assert.equal(await fallback.locator('[data-span="0"][data-owner="flute"]').getAttribute('aria-pressed'),'true');
    await fallback.locator('[data-slot="0"]').focus();await fallback.keyboard.press('ArrowRight');
    assert.match(await fallback.locator('#aa-focus').textContent(),/第 1 小节，第 3 拍/);
    await fallback.locator('[data-play="melody"]').click();
    await fallback.waitForFunction(()=>document.querySelector('[data-play=melody]').getAttribute('aria-pressed')==='true');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({engine,version:browser.version(),layoutWidths:[1440,720,390,264,320],minimumTargetCssPx:44,actualWebAudio:'real pitches, starts and durations, not hardware',referenceOscillators:ref.oscillators,
      guidedCombined:g.oscillators,transferSupportOnly:backing.oscillators,transferCombined:[one.oscillators,two.oscillators],exactMelodyEvents:ref.measured.length,
      preservedTwoArrangements:true,missingDuplicatedTransposedRejected:true,singlePlayerConflictRejected:true,outOfRangeRejected:true,
      realProjectedTouch:true,nativeKeyboardAndNoCanvas:true,oneActionCanvasLabels:after-before,idlePaints:0,widths:[1440,390,320],errors}));
  }finally{await browser?.close();service.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
