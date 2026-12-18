const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

(async()=>{
  const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4450),url='http://127.0.0.1:'+port+'/development-workbench.html';
  const model=await import(pathToFileURL(resolve(root,'src/development-workbench-model.js')));
  const {workbenchTargets}=await import(pathToFileURL(resolve(root,'src/development-workbench-scene.js')));
  const server=process.env.DW_STATIC
    ?spawn('python',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root})
    :spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    await once(server.stdout,'data');
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:1440,height:930},hasTouch:true,reducedMotion:'reduce'});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      window.dwAudio=[];
      const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
      OscillatorNode.prototype.start=function(when,...args){
        this.__dwRow={when,wave:this.type,pitch:this.frequency.value};window.dwAudio.push(this.__dwRow);
        return start.call(this,when,...args);
      };
      OscillatorNode.prototype.stop=function(when){if(this.__dwRow&&Number.isFinite(when))this.__dwRow.end=when;return stop.call(this,when);};
    });
    await p.goto(url);
    const canvas=p.locator('canvas[data-renderer=perspective]'),result=p.locator('#dw-result');
    const cell=(at)=>p.locator('#dw-grid button[data-at="'+at+'"]');
    await canvas.waitFor();
    const {guided,transfer}=model.CASES,guide=model.demonstration(guided),first=model.demonstration(transfer);
    const alt={sequence:7,fragment:'tail',at:2,fragmentShift:-5,augment:5,echo:-5,tonic:74};
    const variant=model.demonstration(transfer,alt);
    const tryDraft=async(accepted)=>{
      await p.locator('#dw-submit').click();assert.equal(await result.getAttribute('data-passed'),String(accepted));
    };
    async function tool(at,which,shift){
      if(at!==null)await cell(at).click();
      await p.locator('#dw-tool').selectOption(which);
      await p.locator('#dw-shift').selectOption(String(shift));
      await p.locator('#dw-apply').click();
      assert.match(await p.locator('#dw-audio').textContent(),/已铺入/);
    }
    async function note(at,pitch,len){
      await cell(at).click();
      await p.locator('#dw-pitch').selectOption(String(pitch));
      await p.locator('#dw-length').selectOption(String(len));
      await p.locator('#dw-write').click();
      assert.match(await cell(at).getAttribute('aria-label'),new RegExp(model.noteName(pitch)+'，起音持续 '+len+' 格'));
    }
    async function compose(room,options={}){
      const m=room.ticks,tonic=options.tonic??room.tonic;
      await tool(m,'copy',options.sequence??5);
      await tool(2*m+(options.at??0),options.fragment??'head',options.fragmentShift??0);
      await tool(3*m,'double',options.augment??0);
      await tool(5*m,'echo',options.echo??0);
      await note(6*m-3,tonic-1,1);
      await note(6*m-2,tonic,2);
    }
    const timbres={melody:['triangle',[1,2,3]],pedal:['sine',[1,2]],tick:['sine',[1]]};
    async function capture(room,draft,key,planMode=key){
      const plan=model.developmentPlan(room,draft,planMode);
      await p.evaluate(()=>window.dwAudio.length=0);
      const switcher=p.locator('[data-play="'+key+'"]');
      await switcher.click();
      await p.waitForFunction(k=>document.querySelector('[data-play="'+k+'"]').getAttribute('aria-pressed')==='true',key);
      const rows=await p.evaluate(()=>window.dwAudio.slice()),base=rows[0].when-plan.events[0].when,measured=[];
      let index=0;
      for(const event of plan.events){
        const first=rows[index];
        measured.push({voice:event.voice,at:event.at,pitch:event.pitch,when:round(first.when-base),span:round(first.end-first.when-.005)});
        const [wave,parts]=timbres[event.voice],hz=440*2**((event.pitch-69)/12);
        for(const [i,partial] of parts.entries()){
          const current=rows[index++];
          assert.ok(Math.abs(current.when-base-event.when)<1e-8);
          assert.ok(Math.abs(current.end-current.when-event.span-.005)<1e-8);
          assert.ok(Math.abs(current.pitch-hz*partial)<.007);
          assert.equal(current.wave,i?'sine':wave);
        }
      }
      assert.equal(rows.length,index);await p.locator('#dw-stop').click();
      return {measured,starts:index};
    }
    const round=(n)=>Math.round(n*100000)/100000;
    await p.setViewportSize({width:390,height:900});
    await canvas.scrollIntoViewIfNeeded();
    const b=await canvas.boundingBox(),hit=workbenchTargets(Math.round(b.width),Math.round(b.height))[3].center;
    await canvas.tap({position:{x:hit[0],y:hit[1]}});
    assert.match(await p.locator('#dw-selected').textContent(),/第 4 小节 · 第 1 格/);
    await tool(null,'copy',0);await tryDraft(false);
    assert.match(await p.locator('#dw-report').textContent(),/两小节扩大：音高关系成立；起点或时值不符/);
    await p.locator('#dw-clear').click();
    await compose(guided);await tryDraft(true);
    assert.match(await cell(32).getAttribute('aria-label'),/承接前音/);
    const guideLine=await capture(guided,guide,'line');
    const guideMix=await capture(guided,guide,'stage');
    const held=guideLine.measured.filter(e=>e.at===30);
    assert.equal(held.length,1);assert.equal(held[0].span,1.25);
    assert.equal(guideLine.measured.some(e=>e.at===32),false);
    assert.deepEqual(guideLine.measured,guideMix.measured.filter(e=>e.voice==='melody'));
    const goodDemo=await capture(guided,guide,'good','line');
    const shortDemo=[...guide.filter(n=>n.at<24||n.at>=40),...model.toolEvents(guided,{tool:'copy',bar:3})];
    const short=await capture(guided,shortDemo,'short','line');
    assert.notDeepEqual(goodDemo.measured,short.measured);
    if(process.env.DW_SCREENSHOTS)await p.screenshot({path:'/tmp/development-workbench-mobile.png',fullPage:true});

    const oldMotif=await p.locator('#dw-source').textContent();
    await p.locator('#dw-transfer').click();
    assert.notEqual(await p.locator('#dw-source').textContent(),oldMotif);
    assert.match(await p.locator('#dw-piece').textContent(),/D 大调 · 3\/4/);
    assert.equal(await p.locator('#dw-demo').isVisible(),false);
    assert.equal(await p.locator('#dw-grid [data-note="1"]').count(),4);
    assert.equal(await p.locator('#dw-grid button').count(),36);
    await cell(0).click();assert.equal(await p.locator('#dw-apply').isDisabled(),true);
    await cell(6).focus();await p.keyboard.press('ArrowDown');
    assert.equal(await p.evaluate(()=>document.activeElement.dataset.at),'12');
    await compose(transfer);await tryDraft(true);
    const takeA=await capture(transfer,first,'stage');
    await p.locator('#dw-clear').click();
    await compose(transfer,alt);await tryDraft(true);
    const takeB=await capture(transfer,variant,'stage');
    assert.notDeepEqual(takeA.measured.filter(n=>n.voice==='melody'),takeB.measured.filter(n=>n.voice==='melody'));
    assert.deepEqual(takeA.measured.filter(n=>n.voice!=='melody'),takeB.measured.filter(n=>n.voice!=='melody'));
    await p.locator('#dw-guided').click();
    assert.match(await cell(32).getAttribute('aria-label'),/承接前音/);
    await p.locator('#dw-transfer').click();
    assert.match(await cell(34).getAttribute('aria-label'),/D5/);
    for(const width of [1440,390,320]){
      await p.setViewportSize({width,height:900});
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
      const target=await p.locator('#dw-grid button').evaluateAll(els=>Math.min(...els.flatMap(el=>[el.getBoundingClientRect().width,el.getBoundingClientRect().height])));
      assert.ok(target>=44);
    }
    await p.setViewportSize({width:1440,height:950});
    if(process.env.DW_SCREENSHOTS)await p.screenshot({path:'/tmp/development-workbench-desktop.png',fullPage:true});
    const fallback=await browser.newPage({viewport:{width:320,height:900},reducedMotion:'reduce'});
    fallback.on('pageerror',e=>errors.push(e.message));
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await fallback.goto(url);await fallback.locator('#dw-fallback').waitFor();
    await fallback.locator('#dw-grid [data-at="8"]').focus();
    await fallback.keyboard.press('ArrowRight');
    assert.equal(await fallback.evaluate(()=>document.activeElement.dataset.at),'9');
    await fallback.locator('#dw-pitch').selectOption('65');
    await fallback.locator('#dw-write').click();
    assert.match(await fallback.locator('#dw-grid [data-at="9"]').getAttribute('aria-label'),/F4/);
    await fallback.locator('[data-play=line]').click();
    await fallback.waitForFunction(()=>document.querySelector('[data-play=line]').getAttribute('aria-pressed')==='true');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({realWebAudio:'measured oscillator frequencies, onset and duration; no hardware',guideLine:guideLine.starts,
      guideMix:guideMix.starts,heldAcrossBarSeconds:held[0].span,singleAttackAcrossBar:true,distinctTransfer:[takeA.starts,takeB.starts],
      authenticCopyWithoutExpansionRejected:true,twoTransferScoresPassed:true,sourceMeterKeyTempoChanged:true,touchCanvas:true,
      keyboardAndNoCanvas:true,reducedMotion:true,widths:[1440,390,320],errors}));
  }finally{await browser?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
