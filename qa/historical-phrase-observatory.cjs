'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{join,resolve}=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const root=resolve(process.env.QA_APP_ROOT||resolve(__dirname,'..')),port=Number(process.env.QA_PORT||4393);
const supplied=process.env.QA_ORIGIN,origin=supplied||'http://127.0.0.1:'+port;
const engine=process.env.QA_BROWSER||'chromium',snap=process.env.QA_SCREENSHOTS_DIR;
const modes=[
 {name:'touch',w:320,h:568,touch:true},{name:'desktop',w:1440,h:900},
 {name:'reduced',w:390,h:680,reduced:true},{name:'forced',w:320,h:568,forced:true},
 {name:'no-canvas',w:320,h:568,noCanvas:true},
];
(async()=>{
 let b,server;
 try{
  if(!supplied){
   server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});
   for(let i=0;i<120;i++){
    if(await fetch(origin+'/historical-phrase-observatory.html').then(r=>r.ok).catch(()=>false))break;
    if(i===119)throw Error('Historical phrase QA server has not registered the room');
    await new Promise(r=>setTimeout(r,50));
   }
  }
  b=await pw[engine].launch(engine==='chromium'?
   {executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:
   {executablePath:process.env.BROWSER_EXECUTABLE||undefined});
  const only=process.env.QA_VIS_MODE;
  if(only)A.ok(modes.some(x=>x.name===only),'unknown QA visual mode');
  for(const c of modes.filter(x=>!only||only===x.name)){
   const p=await b.newPage({viewport:{width:c.w,height:c.h},hasTouch:!!c.touch,
    reducedMotion:c.reduced?'reduce':'no-preference',forcedColors:c.forced?'active':'none'});
   try{
    if(c.forced&&!await p.evaluate(()=>matchMedia('(forced-colors: active)').matches)){
     console.log(JSON.stringify({engine,mode:c.name,unsupported:'native forced colors unavailable'}));continue;
    }
    const err=[],ext=[],f=id=>p.locator('#hpo-'+id),canvas=f('canvas');
    p.on('pageerror',e=>err.push(e.message));
    await p.route('**/*',r=>{if(new URL(r.request().url()).origin!==origin){ext.push(r.request().url());return r.abort();}return r.continue();});
    await p.addInitScript(({noCanvas})=>{
     const q=window.__archiveQA={starts:0,contexts:0,touches:[]};
     const Audio=window.AudioContext||window.webkitAudioContext;
     if(Audio)window.AudioContext=class extends Audio{constructor(...a){super(...a);q.contexts++;}};
     const start=OscillatorNode.prototype.start;
     OscillatorNode.prototype.start=function(...a){q.starts++;return start.apply(this,a);};
     if(noCanvas){const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(kind,...a){return this.id==='hpo-canvas'?null:get.call(this,kind,...a);};}
     document.addEventListener('touchstart',e=>{if(e.target.id==='hpo-canvas')q.touches.push([e.isTrusted,e.touches.length]);},true);
    },c);
    await p.goto(origin+'/historical-phrase-observatory.html');
    await f('candidate').locator('option').nth(8).waitFor({state:'attached'});
    const noStage=!!(c.forced||c.noCanvas);
    A.equal(await canvas.isHidden(),noStage);
    A.equal(await f('fallback').isHidden(),!noStage);
    A.equal(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth),true);
    A.match(await f('source').innerText(),/Public Domain.*2\/2.*4\/4.*四分音符坐标/s);
    A.equal(await f('source').locator('a').count(),3);
    for(const id of ['view-full','view-window','page-prev','page-next','candidate','pin-slot','commit-pin',
     'scope','play-full','play-window','claim','witness-kind','witness-a','witness-b','commit-evidence','check']){
     const r=await f(id).boundingBox();
     A.ok(r&&r.width>=44&&r.height>=44,JSON.stringify({id,r}));
    }
    A.equal(await f('candidate').inputValue(),'');
    A.equal(await f('pins').locator('[data-anchor]').count(),0);
    A.equal(await f('view-window').isDisabled(),true);
    await f('page-next').press('Enter');
    A.match(await f('page-status').innerText(),/2 \/ 2/);
    A.equal(await f('candidate').inputValue(),'');
    if(c.touch){
     await canvas.scrollIntoViewIfNeeded();
     const target=await p.evaluate(async()=>{
      const model=await import('/src/historical-phrase-observatory-model.js'),scene=await import('/src/historical-phrase-observatory-scene.js');
      const cv=document.getElementById('hpo-canvas'),r=cv.getBoundingClientRect();
      const t=scene.projectHistoricalPhraseObservatory(Math.round(r.width),Math.round(r.height),model.getStudy('guide'),{markerPage:1})
       .targets.find(x=>x.value==='m8q3');
      const y=r.top+t.y;if(y<10||y>innerHeight-10)scrollBy(0,y-innerHeight/2);
      const box=cv.getBoundingClientRect();return {x:box.left+t.x,y:box.top+t.y,w:t.w,h:t.h};
     });
     A.ok(target.w>=44&&target.h>=44);
     await p.touchscreen.tap(target.x,target.y);
     A.deepEqual(await p.evaluate(()=>__archiveQA.touches),[[true,1]]);
    }else if(!noStage){
     await canvas.focus();await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowRight');
    }else await f('candidate').selectOption('m8q3');
    A.equal(await f('candidate').inputValue(),'m8q3');
    A.equal(await f('pins').locator('[data-anchor]').count(),0);
    A.match(await f('score-ledger').innerText(),/没有新起音.*没有延续音.*两手都没有/s);
    A.equal(await f('view-full').getAttribute('aria-pressed'),'true');
    await f('view-window').click();
    A.equal(await f('view-window').getAttribute('aria-pressed'),'true');
    const zoomPage=await f('page-status').innerText();
    A.match(zoomPage,/放大：第 8 小节 · 第 3 个四分音符位置/);
    await f('candidate').selectOption('m8q4');
    A.equal(await f('page-status').innerText(),zoomPage,'preselecting does not retarget the established viewport');
    A.match(await f('score-ledger').innerText(),/左手谱表 G2/);
    await f('candidate').selectOption('m8q3');
    A.equal(await f('pins').locator('[data-anchor]').count(),0);
    await f('commit-pin').click();
    A.equal(await f('pins').locator('[data-slot="closure"]').getAttribute('data-anchor'),'m8q3');
    await f('visual-only').check();
    // Playback selection and zoom selection are independent. Full audio can
    // occur beyond the displayed zoom; the scope is reported separately.
    await f('play-full').click();
    await p.waitForFunction(()=>/回放全片段.*静默呈现/.test(document.getElementById('hpo-playhead').textContent));
    A.equal(await f('view-window').getAttribute('aria-pressed'),'true');
    await f('stop').click();
    await f('view-full').click();
    await f('scope').selectOption('left');
    await f('play-window').click();
    await p.waitForFunction(()=>/左手谱表.*静默呈现/.test(document.getElementById('hpo-playhead').textContent));
    A.equal(await f('view-full').getAttribute('aria-pressed'),'true');
    await f('stop').click();
    A.equal(await f('check').isDisabled(),true);
    A.equal(await f('pins').locator('[data-slot="closure"]').getAttribute('data-anchor'),'m8q3');
    A.deepEqual(await p.evaluate(()=>[__archiveQA.contexts,__archiveQA.starts]),[0,0]);
    if(!noStage){
     const visually=await p.evaluate(async()=>{
      const m=await import('/src/historical-phrase-observatory-model.js'),s=await import('/src/historical-phrase-observatory-scene.js');
      const cv=document.createElement('canvas');cv.width=275;cv.height=446;
      const ctx=cv.getContext('2d'),dots=[],rest=[],txt=[];
      const proc=new Proxy(ctx,{get(o,k){
       if(k==='ellipse')return (x,y,rx,ry,...p)=>{if(rx===2.28&&ry===2.28)dots.push({x,y});return o.ellipse(x,y,rx,ry,...p);};
       if(k==='fillRect')return (...r)=>{if(o.fillStyle==='#c1ddc3')rest.push(r);return o.fillRect(...r);};
       if(k==='fillText')return (s,x,y,...p)=>{txt.push([s,x,y]);return o.fillText(s,x,y,...p);};
       const v=o[k];return typeof v==='function'?v.bind(o):v;
      },set(o,k,v){o[k]=v;return true;}});
      const draw=(study,view)=>{
       const p=s.projectHistoricalPhraseObservatory(275,446,study,view);dots.length=rest.length=txt.length=0;
       s.drawHistoricalPhraseObservatory(proc,p,study,view);return {p,dots:[...dots],rest:[...rest],pixels:cv.toDataURL()};
      };
      const guide=m.getStudy('guide'),sourceG=m.auditionPlan('guide','all').events;
      const restClip=m.auditionPlan('guide','all','m8q3');
      const fixed=draw(guide,{range:'window',window:restClip,score:sourceG,markerPage:1});
      const a=fixed.p.xAt(11904),z=fixed.p.xAt(12288);
      const exactRest=fixed.rest.length===1&&Math.abs(fixed.rest[0][0]-a)<1e-9&&Math.abs(fixed.rest[0][2]-(z-a))<1e-9;
      const cho=m.getStudy('transfer'),sourceC=m.auditionPlan('transfer','all').events,clip=m.auditionPlan('transfer','all','m16q1');
      const note=sourceC.find(x=>x.staff==='right'&&x.midi===69&&x.sourceStartTick===16896);
      if(!note)throw Error('The exact ongoing A4 witness does not exist');
      const before=draw(cho,{range:'window',window:clip,score:[note],markerPage:2});
      const forged=draw(cho,{range:'window',window:clip,score:[{...note,sourceStartTick:clip.startTick}],markerPage:2});
      const carry=before.dots.length===0&&forged.dots.length===1&&forged.dots[0].x===forged.p.x0;
      const cleanView={range:'full',score:sourceC,markerPage:2};
      const staticArt=draw(cho,cleanView),foil=draw({...cho,solved:'m16q1'},cleanView);
      const play={plan:clip,elapsedMs:clip.quarterMs+20,visual:false};
      const pendingArt=draw(cho,{...cleanView,selectedCandidate:'m16q1'});
      const markArt=draw(cho,{...cleanView,pins:{end:'m16q1'}});
      const lit=draw(cho,{...cleanView,play});
      const reduced=draw(cho,{...cleanView,play,reducedMotion:true});
      const reducedLater=draw(cho,{...cleanView,play:{...play,elapsedMs:play.elapsedMs+8},reducedMotion:true});
      return {exactRest,carry,preselectSeparate:pendingArt.pixels!==markArt.pixels&&staticArt.pixels===foil.pixels,
       currentClock:lit.pixels!==staticArt.pixels,snapped:reduced.pixels===reducedLater.pixels};
     });
     A.ok(Object.values(visually).every(Boolean),JSON.stringify(visually));
    }
    if(snap&&c.touch){
     await f('view-window').click();await canvas.scrollIntoViewIfNeeded();
     await canvas.screenshot({path:join(snap,engine+'-historical-320-zoom.png')});
    }
    await p.locator('[data-study="transfer"]').click();
    A.equal(await f('pins').locator('[data-anchor]').count(),0);A.equal(await f('view-full').getAttribute('aria-pressed'),'true');
    A.match(await f('source').innerText(),/Magnus Lewis-Smith.*Public Domain.*3\/4/s);
    await f('candidate').selectOption('m16q1');
    const fresh=await f('score-ledger').getByText('此处新起音',{exact:true}).locator('xpath=following-sibling::dd[1]').innerText();
    const carried=await f('score-ledger').getByText('由之前延续',{exact:true}).locator('xpath=following-sibling::dd[1]').innerText();
    A.match(fresh,/右手谱表 A5/);A.doesNotMatch(fresh,/右手谱表 A4(?:[、。]|$)/);
    A.match(carried,/右手谱表 A4/);
    A.equal(await f('pins').locator('[data-anchor]').count(),0);
    A.match(await f('page-status').innerText(),/3 \/ 3/);
    if(snap&&c.name==='desktop'){
     await canvas.scrollIntoViewIfNeeded();await canvas.screenshot({path:join(snap,engine+'-historical-1440-transfer.png')});
    }
    A.deepEqual(err,[]);A.deepEqual(ext,[]);
    console.log(JSON.stringify({engine,mode:c.name,stage:!noStage,trueTouch:!!c.touch,independentViewport:true,genuineSilenceAndCarry:true,physical:false}));
   }finally{await p.close();}
  }
 }finally{
  if(b)await b.close();
  if(server&&server.exitCode===null){server.kill();await once(server,'exit');}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
