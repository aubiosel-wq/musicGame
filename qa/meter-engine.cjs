const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');

const WIDTHS=[320,390,640,641,700,900,1440];
const pause=ms=>new Promise(r=>setTimeout(r,ms));

// Wait on measured viewport/grid/button geometry, not a one-off rect
// immediately after resize. This also works if frame delivery is throttled.
async function settledLayout(page,width,height){
  const deadline=Date.now()+6000;
  let last=null,previous='',stable=0;
  do{
    last=await page.evaluate(()=>{
      const native=document.getElementById('meter-native'),doc=document.documentElement,body=document.body;
      const rect=node=>{
        const b=node.getBoundingClientRect();
        return {left:b.left,right:b.right,top:b.top,bottom:b.bottom,width:b.width,height:b.height};
      };
      const grid=node=>{
        const s=getComputedStyle(node);
        return {...rect(node),display:s.display,columns:s.gridTemplateColumns,rows:s.gridTemplateRows,
          columnGap:s.columnGap,rowGap:s.rowGap,clientWidth:node.clientWidth,scrollWidth:node.scrollWidth};
      };
      const button=node=>{
        const style=getComputedStyle(node);
        const visible=!node.closest('[hidden]')&&style.display!=='none'&&style.visibility!=='hidden'&&
          style.visibility!=='collapse'&&node.getClientRects().length>0;
        return {
          id:node.id||null,play:node.dataset.play??null,tick:node.dataset.tick??null,
          label:node.getAttribute('aria-label')||node.textContent.trim(),
          number:node.dataset.tick===undefined?null:node.firstElementChild?.textContent.trim(),
          visible,disabled:node.disabled,minWidth:style.minWidth,minHeight:style.minHeight,
          boxSizing:style.boxSizing,...rect(node)
        };
      };
      return {
        viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio,clientWidth:doc.clientWidth,
          scrollWidth:doc.scrollWidth,bodyScrollWidth:body.scrollWidth,fonts:document.fonts?.status??'unavailable'},
        native:grid(native),
        groups:[...native.children].map(row=>({
          role:row.getAttribute('role'),label:row.getAttribute('aria-label'),...grid(row),
          buttons:[...row.querySelectorAll('button')].map(button)
        })),
        buttons:[...body.querySelectorAll('button')].map(button).filter(b=>b.visible)
      };
    });
    const v=last.viewport;
    const ready=v.width===width&&v.height===height&&v.fonts!=='loading'&&last.native.width>0&&
      last.groups.length===2&&last.groups.every(g=>g.width>0&&g.buttons.length===6);
    const fingerprint=ready?JSON.stringify(last):'';
    stable=fingerprint ? (previous===fingerprint?stable+1:1) : 0;
    previous=fingerprint;
    if(stable>=3)return {...last,stableSamples:stable};
    await pause(35);
  }while(Date.now()<deadline);
  assert.fail('layout did not settle at '+width+' × '+height+' (stable samples '+stable+'): '+JSON.stringify(last));
}

function proveLayout(layout,width,stage){
  const detail=JSON.stringify({stage,requestedWidth:width,...layout});
  const {viewport,groups,buttons,native}=layout;
  assert.equal(viewport.scrollWidth-viewport.width,0,'document overflow: '+detail);
  assert.ok(native.scrollWidth<=native.clientWidth,'editor overflow: '+detail);
  assert.deepEqual(groups.map(row=>[row.role,row.label,row.buttons.map(b=>b.tick)]),[
    ['group','第 1 小节',['0','1','2','3','4','5']],
    ['group','第 2 小节',['6','7','8','9','10','11']]
  ],'bar and DOM tick order: '+detail);
  const expectedPlay=stage==='guide'?['dry','subdivision','triple','duple','accent','draft']:['dry','subdivision','hidden','draft'];
  assert.deepEqual(buttons.flatMap(b=>b.play===null?[]:[b.play]),expectedPlay,'stage-visible playback controls: '+detail);
  for(const id of ['meter-stop','meter-guide','meter-transfer','meter-submit','meter-clear']){
    assert.equal(buttons.filter(b=>b.id===id).length,1,'missing visible '+id+': '+detail);
  }
  assert.equal(buttons.filter(b=>b.id==='meter-other').length,stage==='guide'?0:1,'blind-case navigation visibility: '+detail);
  assert.equal(buttons.filter(b=>b.tick!==null).length,12,'all twelve native buttons must remain visible: '+detail);
  for(const b of buttons){
    assert.ok(b.width>=44&&b.height>=44,'undersized button '+JSON.stringify(b)+': '+detail);
    assert.ok(b.left>=0&&b.right<=viewport.clientWidth+.01,'button overflow '+JSON.stringify(b)+': '+detail);
  }
  for(const row of groups){
    assert.ok(row.scrollWidth<=row.clientWidth,'bar group overflow: '+detail);
    for(const [i,b] of row.buttons.entries()){
      const number=Number(b.tick)+1;
      assert.equal(b.number,String(number),'visual tick label: '+detail);
      assert.ok(b.label.startsWith('第 '+number+' 格，'),'accessible tick label: '+detail);
      assert.ok(b.visible&&b.left>=row.left-.01&&b.right<=row.right+.01&&
        b.top>=row.top-.01&&b.bottom<=row.bottom+.01,'clipped tick: '+detail);
      const previous=row.buttons[i-1];
      if(previous){
        const sameRow=Math.abs(b.top-previous.top)<.01;
        assert.ok(sameRow?b.left>=previous.right-.01:b.top>=previous.bottom-.01,'visual tick order/overlap: '+detail);
      }
    }
  }
  return {stage,width,dpr:viewport.dpr,visibleButtons:buttons.length,
    minimumWidth:Math.min(...buttons.map(b=>b.width)),minimumHeight:Math.min(...buttons.map(b=>b.height)),
    stableSamples:layout.stableSamples,nativeColumns:native.columns,groupColumns:groups.map(g=>g.columns)};
}

async function responsiveMatrix(page,stage){
  const proof=[];
  for(const width of WIDTHS){
    await page.setViewportSize({width,height:900});
    proof.push(proveLayout(await settledLayout(page,width,900),width,stage));
  }
  return proof;
}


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
    const guidedResponsive=await responsiveMatrix(p,'guide');
    await p.setViewportSize({width:390,height:900});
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
    await beats();
    const transferResponsive=await responsiveMatrix(p,'transfer');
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
      responsiveWidths:WIDTHS,responsiveLayout:[...guidedResponsive,...transferResponsive],errors}));
  }finally{await browser?.close();service.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
