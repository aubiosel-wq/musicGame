'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{join,resolve}=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const root=resolve(process.env.QA_APP_ROOT||resolve(__dirname,'..'));
const port=Number(process.env.QA_PORT||7060), externalOrigin=process.env.QA_ORIGIN;
const origin=externalOrigin||'http://127.0.0.1:'+port;
const screenshots=process.env.QA_SCREENSHOTS_DIR;
const engine=process.env.QA_BROWSER||'chromium';
const configurations=[
 {name:'touch',w:320,h:568,touch:true,full:true},
 {name:'desktop',w:1440,h:900},
 {name:'reduced',w:390,h:680,reduced:true},
 {name:'forced',w:320,h:568,forced:true},
 {name:'no-canvas',w:320,h:568,noCanvas:true},
];
const recipe={a:[[48,0,2],[52,2,2],[55,5,2],[47,9,2],[48,11,4]],
 b:[[62,1,2],[69,3,3],[66,6,2],[64,10,2],[62,13,3]]};
(async()=>{
 let browser,srv;
 try{
  if(!externalOrigin){
   srv=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});
   for(let i=0;i<120;i++){
    if(await fetch(origin+'/dual-tonic-studio.html').then(r=>r.ok).catch(()=>false))break;
    if(i===119)throw Error('Dual-tonic QA server failed to list the registered new room.');
    await new Promise(r=>setTimeout(r,50));
   }
  }
  browser=await pw[engine].launch(engine==='chromium'?
   {executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:
   {executablePath:process.env.BROWSER_EXECUTABLE||undefined});
  const only=process.env.QA_VIS_MODE;
  if(only)A.ok(configurations.some(c=>c.name===only),'unknown visual mode');
  for(const c of configurations.filter(m=>!only||only===m.name)){
   const p=await browser.newPage({viewport:{width:c.w,height:c.h},hasTouch:!!c.touch,
    reducedMotion:c.reduced?'reduce':'no-preference',forcedColors:c.forced?'active':'none'});
   try{
    if(c.forced&&!await p.evaluate(()=>matchMedia('(forced-colors: active)').matches)){
     console.log(JSON.stringify({engine,mode:c.name,unsupported:'forced-colors unavailable in this browser build'}));
     continue;
    }
    const err=[],ext=[],f=id=>p.locator('#dts-'+id),canvas=f('canvas');
    p.on('pageerror',e=>err.push(e.message));
    await p.route('**/*',r=>{if(new URL(r.request().url()).origin!==origin){ext.push(r.request().url());return r.abort();}return r.continue();});
    await p.addInitScript(({noCanvas})=>{
      const q=window.__dtsTest={started:0,contexts:0,trueTouches:[]};
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(Audio)window.AudioContext=class extends Audio{constructor(...a){super(...a);q.contexts++;}};
      const start=OscillatorNode.prototype.start;
      OscillatorNode.prototype.start=function(...a){q.started++;return start.apply(this,a);};
      if(noCanvas){const get=HTMLCanvasElement.prototype.getContext;
       HTMLCanvasElement.prototype.getContext=function(t,...a){return this.id==='dts-canvas'?null:get.call(this,t,...a);};}
      document.addEventListener('touchstart',e=>{if(e.target.id==='dts-canvas')q.trueTouches.push([e.isTrusted,e.touches.length]);},true);
    },c);
    await p.goto(origin+'/dual-tonic-studio.html');
    await f('slot').locator('option').nth(4).waitFor({state:'attached'});
    A.match(await f('summary').innerText(),/4\/4.*C 大调（B2 至 B3）.*D 大调（D♭4 至 D5）/);
    A.match(await p.locator('.dts-rubric').innerText(),/每小节两轨至少同响两格.*已经发声/s);
    const noStage=!!(c.forced||c.noCanvas);
    A.equal(await canvas.isHidden(),noStage);
    A.equal(await f('fallback').isHidden(),!noStage);
    A.equal(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth),true);
    for(const id of ['layer','slot','pitch','start','length','commit','play-a','play-b','play-both','check']){
     const r=await f(id).boundingBox();A.ok(r.width>=44&&r.height>=44,JSON.stringify({id,r}));
    }
    const blank=await f('draft').innerText();
    if(c.touch){
     await canvas.scrollIntoViewIfNeeded();
     const target=await p.evaluate(async()=>{
      const m=await import('/src/dual-tonic-studio-model.js'),s=await import('/src/dual-tonic-studio-scene.js');
      const b=document.getElementById('dts-canvas').getBoundingClientRect();
      const t=s.projectDualTonicStudio(Math.round(b.width),Math.round(b.height),m.getStudy('guide')).targets.find(q=>q.layer==='b'&&q.value===2);
      return {x:b.left+t.x,y:b.top+t.y,w:t.w,h:t.h};
     });
     A.ok(target.w>=44&&target.h>=44);
     await p.touchscreen.tap(target.x,target.y);
     A.deepEqual(await p.evaluate(()=>__dtsTest.trueTouches),[[true,1]]);
    }else if(!noStage){
     await canvas.focus();await p.keyboard.press('ArrowUp');await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowRight');
    }else{
     await f('layer').selectOption('b');await f('slot').selectOption('2');
    }
    A.equal(await f('layer').inputValue(),'b');A.equal(await f('slot').inputValue(),'2');
    A.equal(await f('draft').innerText(),blank);
    await f('pitch').selectOption('66');await f('start').selectOption('6');await f('length').selectOption('2');
    A.equal(await f('draft').innerText(),blank,'preselection does not author a note');
    A.equal(await f('check').isDisabled(),true);
    await f('commit').click();
    const written=f('draft').locator('[data-layer="b"][data-slot="2"]');
    A.deepEqual(await written.evaluate(el=>[el.dataset.midi,el.dataset.start,el.dataset.length]),['66','6','2']);
    if(!noStage){
     const proof=await p.evaluate(async()=>{
      const m=await import('/src/dual-tonic-studio-model.js'),s=await import('/src/dual-tonic-studio-scene.js');
      let reports=[];
      for(const id of ['guide','transfer']){
       const study=m.getStudy(id),empty=m.emptyDraft(id),canvas=document.createElement('canvas');
       canvas.width=275;canvas.height=465;
       const original=canvas.getContext('2d'),tracks=[],lights=[];
       const context=new Proxy(original,{get(o,k){
        if(k==='fillRect')return (...p)=>{if(o.fillStyle==='#d5edc2')tracks.push(p);return o.fillRect(...p);};
        if(k==='createRadialGradient')return (...p)=>{lights.push(p);return o.createRadialGradient(...p);};
        const v=o[k];return typeof v==='function'?v.bind(o):v;
       },set(o,k,v){o[k]=v;return true;}});
       const p=s.projectDualTonicStudio(275,465,study);
       const write=(base,layer,row)=>row.reduce((d,value,i)=>m.update(id,d,{type:['midi','start','length'][i],layer,index:0,value}),base);
       const simultaneous=write(write(empty,'a',[48,0,2]),'b',[62,1,2]);
       const separate=write(write(empty,'a',[48,0,2]),'b',[62,3,2]);
       const draw=(draft,view={})=>{
        tracks.length=0;lights.length=0;s.drawDualTonicStudio(context,p,study,{draft,...view});
        return {lights:lights.length,track:tracks.map(x=>[x[0],x[2]]),raster:canvas.toDataURL()};
       };
       const silence=draw(empty),staticPicture=draw(simultaneous),disjoint=draw(separate);
       const at=study.tickMs+20,playing=(scope,extra={},elapsedMs=at)=>({
        play:{scope,elapsedMs,plan:m.auditionPlan(id,simultaneous,scope),visual:!!extra.visual},
        reducedMotion:!!extra.reduced,
       });
       const early=draw(simultaneous,playing('both',{},-12)),draftA=draw(simultaneous,playing('a')),draftB=draw(simultaneous,playing('b'));
       const both=draw(simultaneous,playing('both')),visual=draw(simultaneous,playing('both',{visual:true}));
       const r1=draw(simultaneous,playing('both',{reduced:true})),r2=draw(simultaneous,playing('both',{reduced:true},at+8));
       const next=draw(simultaneous,playing('both',{reduced:true},study.tickMs*2+12));
       reports.push({
         id,layers:p.lanes.map(t=>t.layer),
         noGhost:silence.track.length===0&&early.lights===staticPicture.lights,
         literalOverlap:disjoint.track.length===0&&staticPicture.track.length===1&&
          Math.abs(staticPicture.track[0][0]-(p.xAt(1)+.6))<1e-9&&
          Math.abs(staticPicture.track[0][1]-(p.xAt(2)-p.xAt(1)-1.2))<1e-9,
         authenticScope:draftA.lights===staticPicture.lights+1&&draftB.lights===staticPicture.lights+1&&
          both.lights===staticPicture.lights+2&&visual.lights===staticPicture.lights&&draftA.raster!==draftB.raster,
         reduced:r1.raster===r2.raster&&r1.raster!==next.raster,
       });
      }
      return reports;
     });
     A.deepEqual(proof.map(x=>x.layers),[['b','a'],['a','b']]);
     for(const x of proof)A.ok(['noGhost','literalOverlap','authenticScope','reduced'].every(k=>x[k]),JSON.stringify(proof));
    }
    await f('visual-only').check();
    if(c.full){
     for(const [layer,notes] of Object.entries(recipe)){
      for(const [slot,[pitch,start,length]] of notes.entries()){
       await f('layer').selectOption(layer);await f('slot').selectOption(String(slot));
       await f('pitch').selectOption(String(pitch));await f('start').selectOption(String(start));await f('length').selectOption(String(length));
       if(await f('commit').isEnabled())await f('commit').click();
      }
     }
     A.equal(await f('draft').locator('[data-start]').count(),10);
     if(screenshots&&!noStage){
      await canvas.scrollIntoViewIfNeeded();
      await canvas.screenshot({path:join(screenshots,engine+'-dual-tonic-320-written.png')});
     }
     for(const [i,scope] of ['a','b','both'].entries()){
      await f('play-'+scope).click();
      A.equal(await f('stop').isEnabled(),true);
      await f('stop').waitFor({state:'visible'});
      await p.waitForFunction(()=>document.getElementById('dts-stop').disabled);
      A.equal(await f('check').isDisabled(),i<2);
     }
     await f('check').click();
     A.equal(await f('result').getAttribute('data-passed'),'true');
     A.equal(await f('result').getAttribute('data-modality'),'visual');
     await f('clear').click();A.equal(await f('check').isDisabled(),true);
    }else{
     await f('play-b').click();
     await p.waitForFunction(()=>/静默呈现/.test(document.getElementById('dts-playhead').textContent));
     await f('stop').click();
     A.equal(await f('check').isDisabled(),true);
    }
    A.deepEqual(await p.evaluate(()=>[__dtsTest.contexts,__dtsTest.started]),[0,0]);
    await p.locator('[data-study="transfer"]').click();
    A.equal(await f('draft').locator('[data-midi]').count(),0);
    A.match(await f('summary').innerText(),/3\/4.*A 大调（G4 至 A♭5）.*E♭ 大调（D3 至 E♭4）/);
    if(screenshots&&c.name==='desktop'&&!noStage){
      await canvas.scrollIntoViewIfNeeded();
      await canvas.screenshot({path:join(screenshots,engine+'-dual-tonic-1440-transfer.png')});
    }
    A.deepEqual(err,[]);A.deepEqual(ext,[]);
    console.log(JSON.stringify({engine,mode:c.name,stage:!noStage,nativeTouch:!!c.touch,fullCurrentScopes:!!c.full,noAudioGraph:true,physical:false}));
   }finally{await p.close();}
  }
 }finally{
  if(browser)await browser.close();
  if(srv&&srv.exitCode===null){srv.kill();await once(srv,'exit');}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
