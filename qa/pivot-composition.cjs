const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

(async()=>{
  const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4558),url='http://127.0.0.1:'+port+'/pivot-composition.html';
  const m=await import(pathToFileURL(resolve(root,'src/pivot-composition-model.js')));
  const {compositionTargets}=await import(pathToFileURL(resolve(root,'src/pivot-composition-scene.js')));
  const server=process.env.PC_STATIC
    ?spawn('python',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root})
    :spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    await once(server.stdout,'data');
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:1440,height:950},hasTouch:true,reducedMotion:'reduce'});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      window.pcOsc=[];
      const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
      OscillatorNode.prototype.start=function(t,...args){
        this.__pc={t,wave:this.type,hz:this.frequency.value};window.pcOsc.push(this.__pc);
        return start.call(this,t,...args);
      };
      OscillatorNode.prototype.stop=function(t){if(this.__pc&&Number.isFinite(t))this.__pc.end=t;return stop.call(this,t);};
    });
    await p.goto(url);
    const canvas=p.locator('canvas[data-renderer=perspective]'),focus=p.locator('#pc-picked'),result=p.locator('#pc-result'),pitch=p.locator('#pc-pitch');
    const cell=(slot,voice)=>p.locator('[data-slot="'+slot+'"][data-voice="'+voice+'"]');
    await canvas.waitFor();
    assert.equal(await p.locator('#pc-board button').count(),18);
    const {guided,transfer}=m.CASES;
    const inGuide=m.modelDraft(guided),inBrief=m.modelDraft(guided,{brief:true});
    const draftA=m.modelDraft(transfer),draftB=m.modelDraft(transfer,{pivot:5,pred:1}),inTransferBrief=m.modelDraft(transfer,{brief:true});
    async function target(draft,slot,voice){
      await canvas.scrollIntoViewIfNeeded();
      const b=await canvas.boundingBox(),item=compositionTargets(Math.round(b.width),Math.round(b.height),draft).find(t=>t.i===slot&&t.voice===voice);
      return {local:{x:item.center[0],y:item.center[1]},page:{x:b.x+item.center[0],y:b.y+item.center[1]}};
    }
    const start=await target(m.blankDraft(),0,0);
    await p.mouse.move(start.page.x,start.page.y);await p.mouse.down();
    await p.mouse.move(start.page.x,start.page.y-22,{steps:4});await p.mouse.up();
    assert.equal(await pitch.inputValue(),'60');
    assert.match(await cell(0,0).getAttribute('aria-label'),/C4$/);
    await p.setViewportSize({width:390,height:900});
    const touchDraft=m.blankDraft();touchDraft.upper[0][0]=60;
    const track=await target(touchDraft,5,2);
    await canvas.tap({position:track.local});
    assert.match(await focus.textContent(),/第 6 格 · 高声部/);

    async function fill(room,draft){
      for(const [i,voices] of draft.upper.entries())for(const [voice,n] of voices.entries()){
        await cell(i,voice).click();await pitch.selectOption(String(n));
        assert.match(await cell(i,voice).getAttribute('aria-label'),new RegExp(m.pitchName(n,room.flat)+'$'));
      }
      await p.locator('#pc-old').selectOption(String(draft.roles[0]));
      await p.locator('#pc-new').selectOption(String(draft.roles[1]));
    }
    async function check(expected){
      await p.locator('#pc-submit').click();
      for(const [type,v] of Object.entries(expected))assert.equal(await p.locator('li[data-type='+type+']').getAttribute('data-pass'),String(v));
      assert.equal(await result.getAttribute('data-passed'),String(Object.values(expected).every(Boolean)));
    }
    const all={chordBass:true,pivot:true,arrival:true};
    async function record(room,draft,key,mode='combined'){
      const plan=m.compositionPlan(room,draft,mode),button=p.locator('[data-play="'+key+'"]');
      await p.evaluate(()=>window.pcOsc.length=0);
      await button.click();
      await p.waitForFunction((k)=>document.querySelector('[data-play="'+k+'"]').getAttribute('aria-pressed')==='true',key);
      const rows=await p.evaluate(()=>window.pcOsc.slice()),base=rows[0].t-plan.events[0].at;
      assert.equal(rows.length,plan.events.length*2);
      for(const [i,e] of plan.events.entries())for(const partial of [0,1]){
        const low=e.part==='bass',got=rows[i*2+partial],hz=440*2**((e.pitch-69)/12)*(partial?(low?2:3):1);
        assert.ok(Math.abs(got.hz-hz)<.005);
        assert.ok(Math.abs(got.t-base-e.at)<1e-8);
        assert.ok(Math.abs(got.end-got.t-e.length-.005)<1e-8);
        assert.equal(got.wave,low||partial?'sine':'triangle');
      }
      await p.locator('#pc-stop').click();return {starts:rows.length,events:plan.events};
    }
    const confirmed=await record(guided,inGuide,'secure');
    const brief=await record(guided,inBrief,'brief');
    assert.deepEqual(confirmed.events.filter(e=>e.slot<4),brief.events.filter(e=>e.slot<4));
    assert.notDeepEqual(confirmed.events.filter(e=>e.slot>=4),brief.events.filter(e=>e.slot>=4));
    await fill(guided,inGuide);await check(all);
    if(process.env.PC_SCREENSHOTS)await p.screenshot({path:'/tmp/pivot-composition-mobile.png',fullPage:true});
    const oldBass=await p.locator('#pc-bass').textContent();
    await p.locator('#pc-transfer').click();
    assert.match(await p.locator('#pc-work').textContent(),/E♭ 大调 → B♭ 大调/);
    assert.notEqual(await p.locator('#pc-bass').textContent(),oldBass);
    assert.equal(await p.locator('#pc-comparison').isVisible(),false);
    assert.equal(await p.locator('#pc-old').inputValue(),'');
    assert.equal(await p.locator('#pc-new').inputValue(),'');
    assert.equal(await p.locator('#pc-board button[aria-label$=未写]').count(),18);
    const heldBass=await record(transfer,m.blankDraft(),'bass','bass');
    await fill(transfer,draftA);await check(all);
    const a=await record(transfer,draftA,'combined');
    assert.deepEqual(a.events.filter(e=>e.part==='bass'),heldBass.events);
    await p.locator('#pc-old').selectOption('4');
    await check({...all,pivot:false});
    await p.locator('#pc-old').selectOption('0');
    await cell(0,0).click();await pitch.selectOption('63');
    await check({chordBass:false,pivot:false,arrival:true});
    await fill(transfer,draftB);await check(all);
    assert.match(await p.locator('#pc-board fieldset').first().textContent(),/Cm \/ E♭/);
    const b=await record(transfer,draftB,'combined');
    assert.deepEqual(b.events.filter(e=>e.part==='bass'),heldBass.events);
    assert.notDeepEqual(a.events.filter(e=>e.part!=='bass'),b.events.filter(e=>e.part!=='bass'));
    if(process.env.PC_SCREENSHOTS){
      await p.setViewportSize({width:1440,height:950});await p.screenshot({path:'/tmp/pivot-composition-desktop.png',fullPage:true});
    }
    await fill(transfer,inTransferBrief);await check({...all,arrival:false});
    assert.match(await p.locator('[data-type=arrival]').textContent(),/第一次到达成立；第二次确认不成立/);
    await cell(0,0).focus();await p.keyboard.press('ArrowUp');await p.keyboard.press('ArrowRight');
    assert.deepEqual(await p.evaluate(()=>[document.activeElement.dataset.slot,document.activeElement.dataset.voice]),['1','1']);
    for(const width of [1440,390,320]){
      await p.setViewportSize({width,height:900});
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
      assert.ok(await p.locator('#pc-board button').evaluateAll(buttons=>buttons.every(b=>b.getBoundingClientRect().width>=44&&b.getBoundingClientRect().height>=44)));
    }

    const fallback=await browser.newPage({viewport:{width:320,height:900},reducedMotion:'reduce'});
    fallback.on('pageerror',e=>errors.push(e.message));
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await fallback.goto(url);await fallback.locator('#pc-fallback').waitFor();
    await fallback.locator('[data-slot="0"][data-voice="0"]').focus();
    await fallback.keyboard.press('ArrowRight');
    await fallback.locator('#pc-pitch').selectOption('59');
    assert.match(await fallback.locator('[data-slot="1"][data-voice="0"]').getAttribute('aria-label'),/B3$/);
    await fallback.locator('[data-play=combined]').click();
    await fallback.waitForFunction(()=>document.querySelector('[data-play=combined]').getAttribute('aria-pressed')==='true');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({actualWebAudio:'real Web Audio frequencies, onsets and durations; not hardware',
      guideOscillators:[confirmed.starts,brief.starts],transferOscillators:[a.starts,b.starts],fixedBassOscillators:heldBass.starts,
      commonChordInversionsAccepted:2,firstArrivalOnlyRejected:true,realizableVoicesIndependentlyEdited:18,
      chordBassAndRoleDistinct:true,identicalBassDifferentUpper:true,neutralTransfer:true,projectedDragAndTouch:true,keyboardAndNoCanvas:true,
      widths:[1440,390,320],errors}));
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
