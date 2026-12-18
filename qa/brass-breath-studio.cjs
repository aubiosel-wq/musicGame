const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

(async()=>{
  const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4592),url='http://127.0.0.1:'+port+'/brass-breath-studio.html';
  const m=await import(pathToFileURL(resolve(root,'src/brass-breath-studio-model.js')));
  const {brassTargets}=await import(pathToFileURL(resolve(root,'src/brass-breath-studio-scene.js')));
  const server=process.env.BB_STATIC
    ?spawn('python',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root})
    :spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    await once(server.stdout,'data');
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:1440,height:950},hasTouch:true,reducedMotion:'reduce'});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      window.bbAudio=[];
      const orig=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
      OscillatorNode.prototype.start=function(when,...rest){
        this.__bbRow={when,wave:this.type,pitch:this.frequency.value};window.bbAudio.push(this.__bbRow);
        return orig.call(this,when,...rest);
      };
      OscillatorNode.prototype.stop=function(when){if(this.__bbRow&&Number.isFinite(when))this.__bbRow.end=when;return stop.call(this,when);};
    });
    await p.goto(url);
    const canvas=p.locator('canvas[data-renderer=perspective]'),result=p.locator('#bb-result'),note=(n)=>p.locator('#bb-notes [data-note="'+n+'"]');
    await canvas.waitFor();
    const {guide,transfer}=m.CASES,choice=(id,reason,cut=0,breathe=1)=>({id,reason,cut,breathe});
    async function audition(which,room,plan,mode,complete=false){
      const expected=m.audioPlan(room,plan,mode);
      await p.evaluate(()=>window.bbAudio.length=0);
      await p.locator('[data-play="'+which+'"]').click();
      await p.waitForFunction(key=>document.querySelector('[data-play="'+key+'"]').getAttribute('aria-pressed')==='true',which);
      const captures=await p.evaluate(()=>window.bbAudio.slice()),zero=captures[0].when-expected.events[0].at;
      let cursor=0;const track=[];
      for(const e of expected.events){
        const parts=e.part==='brass'?[1,2,3]:e.part==='cello'?[1,2]:[1],fund=440*2**((e.pitch-69)/12);
        for(const [index,multiple] of parts.entries()){
          const got=captures[cursor++];assert.ok(Math.abs(got.pitch-fund*multiple)<.007);
          assert.ok(Math.abs(got.when-zero-e.at)<1e-8);assert.ok(Math.abs(got.end-got.when-e.duration-.006)<1e-8);
          assert.equal(got.wave,e.part==='brass'&&index===0?'triangle':'sine');
          if(index===0)track.push({...e,at:round(got.when-zero),duration:round(got.end-got.when-.006)});
        }
      }
      assert.equal(captures.length,cursor);
      if(complete)await p.waitForFunction(()=>document.querySelector('#bb-audio').textContent.includes('已完整听过本轮原句与伴奏'));
      else await p.locator('#bb-stop').click();
      return {starts:cursor,track};
    }
    const round=n=>Math.round(n*1e5)/1e5;
    async function pick(n,reason,cut,gap=1){
      await note(n).click();await p.locator('#bb-cut').selectOption(String(cut));
      await p.locator('#bb-gap').selectOption(String(gap));await p.locator('#bb-reason').selectOption(reason);
    }
    async function confirm(expected){
      await p.locator('#bb-submit').click();
      assert.equal(await result.getAttribute('data-pass'),String(Object.values(expected).every(Boolean)));
      for(const [k,v] of Object.entries(expected))assert.equal(await p.locator('[data-rule="'+k+'"]').getAttribute('data-pass'),String(v));
    }
    async function point(i){
      await canvas.scrollIntoViewIfNeeded();
      const b=await canvas.boundingBox(),t=brassTargets(Math.round(b.width),Math.round(b.height))[i].center;
      return {local:{x:t[0],y:t[1]},page:{x:b.x+t[0],y:b.y+t[1]}};
    }
    await p.setViewportSize({width:390,height:930});await canvas.tap({position:(await point(2)).local});
    assert.match(await p.locator('#bb-selected').textContent(),/A4/);
    await p.locator('#bb-reason').selectOption('rest');await p.locator('#bb-submit').click();
    assert.match(await result.textContent(),/完整听过/);
    const base=await audition('baseline',guide,m.blank(),'baseline',true);
    const all={gap:true,phrase:true,entry:true};
    await confirm(all);
    const natural=await audition('draft',guide,choice('n2','rest'),'draft');
    assert.deepEqual(natural.track,base.track);
    const movement=await point(5);
    await p.mouse.move(movement.page.x,movement.page.y);await p.mouse.down();await p.mouse.move(movement.page.x-20,movement.page.y,{steps:4});await p.mouse.up();
    assert.equal(await p.locator('#bb-cut').inputValue(),'1');
    await p.locator('#bb-reason').selectOption('release');await confirm(all);
    const released=await audition('draft',guide,choice('n5','release',1),'draft');
    const attack=tracks=>tracks.map(({pitch,at,part})=>[pitch,at,part]);
    assert.deepEqual(attack(base.track),attack(released.track));
    assert.deepEqual(base.track.filter(e=>e.part!=='brass'),released.track.filter(e=>e.part!=='brass'));
    assert.deepEqual(base.track.filter((e,i)=>e.duration!==released.track[i].duration).map(e=>e.id),['n5']);
    const guideDemo=await audition('release',guide,choice('n5','release',1),'draft');
    assert.deepEqual(guideDemo.track,released.track);
    if(process.env.BB_SCREENSHOTS)await p.screenshot({path:'/tmp/brass-breath-studio-mobile.png',fullPage:true});

    const guideEntry=await p.locator('#bb-entry').textContent();
    await p.locator('#bb-transfer').click();
    assert.notEqual(await p.locator('#bb-entry').textContent(),guideEntry);
    assert.match(await p.locator('#bb-work').textContent(),/3\/4/);
    assert.equal(await p.locator('#bb-demos').isVisible(),false);
    assert.equal(await p.locator('#bb-reason').inputValue(),'');
    const held=await audition('baseline',transfer,m.blank(),'baseline',true);
    await pick(4,'release',1);await confirm({...all,phrase:false});
    await pick(10,'release',1);await confirm({gap:false,phrase:false,entry:false});
    await pick(6,'rest',0);await confirm(all);
    const heldRest=await audition('draft',transfer,choice('n6','rest'),'draft');
    await pick(3,'release',1);await confirm(all);
    const heldRelease=await audition('draft',transfer,choice('n3','release',1),'draft');
    assert.deepEqual(heldRest.track,held.track);
    assert.deepEqual(attack(heldRelease.track),attack(held.track));
    assert.deepEqual(held.track.filter(e=>e.part!=='brass'),heldRelease.track.filter(e=>e.part!=='brass'));
    assert.deepEqual(held.track.filter((e,i)=>e.duration!==heldRelease.track[i].duration).map(e=>e.id),['n3']);
    assert.equal(new Set(heldRelease.track.filter(e=>e.entry).map(e=>e.at)).size,1);
    await p.setViewportSize({width:1440,height:950});
    if(process.env.BB_SCREENSHOTS)await p.screenshot({path:'/tmp/brass-breath-studio-desktop.png',fullPage:true});
    for(const width of [1440,390,320]){
      await p.setViewportSize({width,height:900});
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
      assert.ok(await p.locator('#bb-notes button').evaluateAll(b=>b.every(x=>x.getBoundingClientRect().width>=44&&x.getBoundingClientRect().height>=44)));
    }
    const fallback=await browser.newPage({viewport:{width:320,height:900},reducedMotion:'reduce'});
    fallback.on('pageerror',e=>errors.push(e.message));
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await fallback.goto(url);await fallback.locator('#bb-fallback').waitFor();
    await fallback.locator('[data-note="1"]').focus();await fallback.keyboard.press('ArrowRight');
    assert.equal(await fallback.evaluate(()=>document.activeElement.dataset.note),'2');
    await fallback.locator('[data-play=solo]').click();
    await fallback.waitForFunction(()=>document.querySelector('[data-play=solo]').getAttribute('aria-pressed')==='true');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({actualWebAudio:'real phase-aligned synthesized parts; no hardware',guideOscillatorStarts:[base.starts,released.starts],
      transferOscillatorStarts:[heldRest.starts,heldRelease.starts],twoValidPerPhrase:true,fullOriginalBeforeScore:true,
      unshiftedAttacksAndBacking:true,midPhraseTrapRejected:true,protectedEntryTrimRejected:true,projectedMobileTapAndDrag:true,
      nativeKeyboardAndNoCanvas:true,widths:[1440,390,320],errors}));
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
