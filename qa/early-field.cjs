const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
  const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||4746),url='http://127.0.0.1:'+port+'/early-field.html';
  const m=await import(pathToFileURL(resolve(root,'src/early-field-model.js')));
  const {fieldLayout}=await import(pathToFileURL(resolve(root,'src/early-field-scene.js')));
  const server=process.env.EF_STATIC
    ?spawn('python',['-u','-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root})
    :spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root});
  let browser;
  try{
    await once(server.stdout,'data');
    browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--disable-dev-shm-usage']});
    const p=await browser.newPage({viewport:{width:1440,height:950},hasTouch:true,reducedMotion:'reduce'});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>{
      window.efStarts=[];
      const x=AudioBufferSourceNode.prototype.connect,s=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.connect=function(to,...args){this.__fixtureGain=to.gain;return x.call(this,to,...args);};
      AudioBufferSourceNode.prototype.start=function(t,...args){
        window.efStarts.push({t,gain:this.__fixtureGain.value,frames:this.buffer.length,hz:this.buffer.sampleRate,first:this.buffer.getChannelData(0)[15]});
        return s.call(this,t,...args);
      };
    });
    await p.goto(url);
    const canvas=p.locator('canvas[data-renderer=perspective]'),result=p.locator('#ef-result');
    await canvas.waitFor();
    const {guide,transfer}=m.LABS;
    const g1={seat:1,wall:{west:'felt',east:'hard',near:'panel',far:'hard'}};
    const g2={seat:0,wall:{west:'panel',east:'hard',near:'felt',far:'hard'}};
    const t1={seat:0,wall:{west:'hard',east:'hard',near:'hard',far:'felt'}};
    const t2={seat:2,wall:{west:'hard',east:'panel',near:'hard',far:'panel'}};
    const valid={direct:true,early:true,wet:true,budget:true};
    async function choose(page,draft){
      await page.locator('#ef-seats [data-seat="'+draft.seat+'"]').press('Enter');
      for(const [id,value] of Object.entries(draft.wall))await page.locator('#ef-wall-controls select[data-wall='+id+']').selectOption(value);
    }
    async function expected(rule){
      await p.locator('#ef-work [type=submit]').click();
      assert.equal(await result.getAttribute('data-pass'),String(Object.values(rule).every(Boolean)));
      for(const [id,ok] of Object.entries(rule))assert.equal(await result.locator('[data-rule='+id+']').getAttribute('data-pass'),String(ok));
    }
    async function tap(lab,kind,id){
      const box=await canvas.boundingBox(),l=fieldLayout(Math.round(box.width),Math.round(box.height),lab);
      if(kind==='wall'){
        const w=l.wallPads.find(v=>v.id===id);assert.ok(w.w>=44&&w.h>=44);
        await canvas.tap({position:{x:w.x+w.w/2,y:w.y+23}});
      }else{
        const b=l.seatPads.find(v=>v.id===id);await canvas.tap({position:{x:b.p[0],y:b.p[1]}});
        assert.equal(await p.locator('#ef-seats [data-seat="'+id+'"]').getAttribute('aria-pressed'),'true');
      }
    }
    async function sound(lab,draft,mode,slow=false){
      const check=p.locator('#ef-slow');
      if(await check.isChecked()!==slow)await check.setChecked(slow);
      await p.evaluate(()=>window.efStarts.length=0);
      await p.locator('[data-play='+mode+']').click();
      await p.waitForFunction(k=>document.querySelector('[data-play='+k+']').getAttribute('aria-pressed')==='true',mode);
      const got=await p.evaluate(()=>window.efStarts.slice()),expected=m.listenPlan(lab,draft,mode,slow);
      assert.equal(got.length,expected.events.length);
      const zero=got[0].t-expected.events[0].at;
      for(const [i,e] of expected.events.entries()){
        assert.ok(Math.abs(got[i].t-zero-e.at)<1e-10);
        assert.ok(Math.abs(got[i].gain-e.gain)<1e-6);
        assert.equal(got[i].hz,48000);assert.equal(got[i].frames,1488);assert.notEqual(got[i].first,0);
      }
      assert.equal(new Set(got.map(e=>e.first)).size,1);
      await p.locator('#ef-stop').click();
      return {starts:got.length,span:got.at(-1).t-got[0].t};
    }
    await expected({...valid,early:false,wet:false});
    await p.setViewportSize({width:390,height:970});
    await tap(guide,'seat',1);
    await tap(guide,'wall','west');await tap(guide,'wall','west');
    await tap(guide,'wall','near');
    assert.equal(await p.locator('#ef-wall-controls [data-wall=west]').inputValue(),'felt');
    assert.equal(await p.locator('#ef-wall-controls [data-wall=near]').inputValue(),'panel');
    await expected(valid);
    const a=[await sound(guide,g1,'direct'),await sound(guide,g1,'wet'),await sound(guide,g1,'mix')];
    await choose(p,g2);await expected(valid);
    if(process.env.EF_SCREENSHOTS)await p.screenshot({path:'/tmp/early-field-mobile.png',fullPage:true});
    await p.locator('#ef-transfer').press('Enter');
    assert.equal(await p.locator('#ef-demo').isVisible(),false);assert.match(await p.locator('#ef-size').textContent(),/7.8 × 4.6/);
    await expected({...valid,early:false,wet:false});
    await choose(p,t1);await expected(valid);a.push(await sound(transfer,t1,'mix'));
    await choose(p,t2);await expected(valid);a.push(await sound(transfer,t2,'mix',true));
    assert.deepEqual(a.map(x=>x.starts),[3,12,15,15,15]);
    await p.setViewportSize({width:1440,height:950});
    if(process.env.EF_SCREENSHOTS)await p.screenshot({path:'/tmp/early-field-desktop.png',fullPage:true});
    const pcm=await p.evaluate(async draft=>{
      const {LABS,listenPlan}=await import('/src/early-field-model.js');
      const {scheduleField}=await import('/src/early-field-audio.js');
      const rate=48000,lab=LABS.transfer,tracks={};
      const minimum=(data)=>{const index=data.findIndex(v=>Math.abs(v)>.0000001);return index;};
      for(const mode of ['direct','wet','mix']){
        const plan=listenPlan(lab,draft,mode,true);
        const ctx=new OfflineAudioContext(2,Math.ceil(plan.duration*rate),rate);
        scheduleField(ctx,plan,0);
        const data=await ctx.startRendering();
        tracks[mode]={channels:[data.getChannelData(0),data.getChannelData(1)],predicted:Math.round(plan.events[0].at*rate)};
      }
      let largestError=0;
      for(let c=0;c<2;c++)for(let i=0;i<tracks.mix.channels[c].length;i++){
        const dry=tracks.direct.channels[c][i]||0,wet=tracks.wet.channels[c][i]||0,mix=tracks.mix.channels[c][i];
        largestError=Math.max(largestError,Math.abs(dry+wet-mix));
      }
      return {largestError,firstFrames:Object.fromEntries(Object.entries(tracks).map(([k,t])=>[k,minimum(t.channels[0])])),
        predictedFrames:Object.fromEntries(Object.entries(tracks).map(([k,t])=>[k,t.predicted]))};
    },t2);
    for(const k of ['direct','wet','mix'])assert.ok(Math.abs(pcm.firstFrames[k]-pcm.predictedFrames[k])<=2);
    assert.ok(pcm.firstFrames.wet>pcm.firstFrames.direct);
    assert.ok(pcm.largestError<1e-6);
    const fallback=await browser.newPage({viewport:{width:320,height:820},reducedMotion:'reduce'});
    fallback.on('pageerror',e=>errors.push(e.message));
    await fallback.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=undefined;window.webkitAudioContext=undefined;});
    await fallback.goto(url);await fallback.locator('#ef-fallback').waitFor();
    assert.equal(await fallback.locator('#ef-canvas').isVisible(),false);
    assert.equal(await fallback.evaluate(()=>document.documentElement.scrollWidth),320);
    await fallback.locator('#ef-transfer').press('Enter');
    await choose(fallback,t2);
    await fallback.locator('#ef-work [type=submit]').press('Enter');
    assert.equal(await fallback.locator('#ef-result').getAttribute('data-pass'),'true');
    await fallback.locator('[data-play=mix]').press('Enter');
    assert.match(await fallback.locator('#ef-audio').textContent(),/无法试听/);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({probe:'earlyFieldImagePathAndWetDry',result:'PASS',guideValid:2,transferValid:2,starts:a.map(x=>x.starts),pcm,controls:['390 touch seat/wall','1440 monitor','320 native and no Canvas/no Audio'],pageErrors:errors.length}));
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
