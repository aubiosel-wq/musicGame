'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{join,resolve}=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const root=resolve(process.env.QA_APP_ROOT||resolve(__dirname,'..')),port=Number(process.env.QA_PORT||7068);
const supplied=process.env.QA_ORIGIN,origin=supplied||'http://127.0.0.1:'+port;
const engine=process.env.QA_BROWSER||'chromium',dir=process.env.QA_SCREENSHOTS_DIR;
const modes=[
 {name:'touch',width:320,height:568,touch:true},
 {name:'desktop',width:1440,height:900},
 {name:'reduced',width:390,height:680,reduced:true},
 {name:'forced',width:320,height:568,forced:true},
 {name:'no-canvas',width:320,height:568,noCanvas:true},
];
(async()=>{
 let browser,server;
 try{
  if(!supplied){
   server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});
   for(let i=0;i<120;i++){
    if(await fetch(origin+'/harmony-planing-studio.html').then(r=>r.ok).catch(()=>false))break;
    if(i===119)throw Error('Planing QA server does not expose the registered room');
    await new Promise(r=>setTimeout(r,50));
   }
  }
  browser=await pw[engine].launch(engine==='chromium'?
   {executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:
   {executablePath:process.env.BROWSER_EXECUTABLE||undefined});
  const only=process.env.QA_VIS_MODE;
  if(only)A.ok(modes.some(c=>c.name===only),'unknown visual mode');
  for(const c of modes.filter(x=>!only||only===x.name)){
   const p=await browser.newPage({viewport:{width:c.width,height:c.height},hasTouch:!!c.touch,
    reducedMotion:c.reduced?'reduce':'no-preference',forcedColors:c.forced?'active':'none'});
   try{
    if(c.forced&&!await p.evaluate(()=>matchMedia('(forced-colors: active)').matches)){
     console.log(JSON.stringify({engine,mode:c.name,unsupported:'native forced colors not available'}));continue;
    }
    const err=[],ext=[],f=id=>p.locator('#hps-'+id),canvas=f('canvas');
    p.on('pageerror',e=>err.push(e.message));
    await p.route('**/*',r=>{if(new URL(r.request().url()).origin!==origin){ext.push(r.request().url());return r.abort();}return r.continue();});
    await p.addInitScript(({noCanvas})=>{
     const q=window.__planingTest={contexts:0,starts:0,touches:[]};
     const Audio=window.AudioContext||window.webkitAudioContext;
     if(Audio)window.AudioContext=class extends Audio{constructor(...a){super(...a);q.contexts++;}};
     const start=OscillatorNode.prototype.start;
     OscillatorNode.prototype.start=function(...a){q.starts++;return start.apply(this,a);};
     if(noCanvas){const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(kind,...a){return this.id==='hps-canvas'?null:get.call(this,kind,...a);};}
     document.addEventListener('touchstart',e=>{if(e.target.id==='hps-canvas')q.touches.push([e.isTrusted,e.touches.length]);},true);
    },c);
    await p.goto(origin+'/harmony-planing-studio.html');
    await f('index').locator('option').nth(2).waitFor({state:'attached'});
    A.match(await f('summary').innerText(),/4\/4.*220.*C 大调音阶.*固定低音 G2/s);
    A.match(await p.locator('main').innerText(),/A 音高减 B 音高/);
    const noStage=!!(c.forced||c.noCanvas);
    A.equal(await canvas.isHidden(),noStage);
    A.equal(await f('fallback').isHidden(),!noStage);
    A.equal(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth),true);
    for(const id of ['take','voice','index','pitch','commit','witness-index','witness-voice','witness-delta','witness-commit','scope','play-strict','play-scale','check']){
     const box=await f(id).boundingBox();
     A.ok(box.width>=44&&box.height>=44,JSON.stringify({id,box}));
    }
    const blank=await f('draft').innerText();
    A.equal(await f('draft').locator('[data-index="0"][data-top="67"]').count(),2);
    A.equal(await f('draft').locator('[data-index="2"][data-middle]').count(),0);
    if(c.touch){
     await canvas.scrollIntoViewIfNeeded();
     const target=await p.evaluate(async()=>{
      const m=await import('/src/harmony-planing-studio-model.js'),s=await import('/src/harmony-planing-studio-scene.js');
      const cv=document.getElementById('hps-canvas'),r=cv.getBoundingClientRect();
      const t=s.projectHarmonyPlaningStudio(Math.round(r.width),Math.round(r.height),m.getStudy('guide'),{selectedTake:'strict'}).targets
       .find(x=>x.take==='scale'&&x.voice==='middle'&&x.index===2);
      const y=r.top+t.y;if(y<12||y>innerHeight-12)scrollBy(0,y-innerHeight/2);
      const b=cv.getBoundingClientRect();return {x:b.left+t.x,y:b.top+t.y,w:t.w,h:t.h};
     });
     A.ok(target.w>=44&&target.h>=44);
     await p.touchscreen.tap(target.x,target.y);
     A.deepEqual(await p.evaluate(()=>__planingTest.touches),[[true,1]]);
    }else if(!noStage){
     await canvas.focus();await p.keyboard.press('ArrowDown');await p.keyboard.press('ArrowDown');await p.keyboard.press('ArrowDown');
     await p.keyboard.press('ArrowRight');
    }else{
     await f('take').selectOption('scale');await f('voice').selectOption('middle');await f('index').selectOption('2');
    }
    A.deepEqual(await Promise.all(['take','voice','index'].map(x=>f(x).inputValue())),['scale','middle','2']);
    A.equal(await f('draft').innerText(),blank);
    await f('pitch').selectOption('67');A.equal(await f('draft').innerText(),blank);
    await f('commit').click();
    A.equal(await f('draft').locator('[data-take="scale"][data-index="2"]').getAttribute('data-middle'),'67');
    A.equal(await f('draft').locator('[data-take="strict"][data-index="2"]').getAttribute('data-middle'),null);
    await f('voice').selectOption('top');await f('pitch').selectOption('71');await f('commit').click();
    A.equal(await f('draft').locator('[data-index="2"][data-top="71"]').count(),2);
    A.deepEqual(await p.evaluate(()=>[__planingTest.contexts,__planingTest.starts]),[0,0]);
    if(!noStage){
     const report=await p.evaluate(async()=>{
      const m=await import('/src/harmony-planing-studio-model.js'),s=await import('/src/harmony-planing-studio-scene.js'),out=[];
      for(const id of ['guide','transfer']){
       const study=m.getStudy(id),blank=m.emptyDraft(id),surface=document.createElement('canvas');
       surface.width=275;surface.height=606;
       const context=surface.getContext('2d'),txt=[],radial=[];
       const wrapped=new Proxy(context,{get(o,key){
        if(key==='fillText')return (l,x,y,...a)=>{txt.push({l,x,y});return o.fillText(l,x,y,...a);};
        if(key==='createRadialGradient')return (...a)=>{radial.push(a);return o.createRadialGradient(...a);};
        const v=o[key];return typeof v==='function'?v.bind(o):v;
       },set(o,k,v){o[k]=v;return true;}});
       let d=m.update(id,blank,{type:'voice',take:'strict',voice:'middle',index:1,value:66});
       d=m.update(id,d,{type:'voice',take:'scale',voice:'middle',index:1,value:65});
       d=m.update(id,d,{type:'top',index:1,value:69});
       const q=s.projectHarmonyPlaningStudio(275,606,study,{selectedTake:'strict'});
       const draw=(draft,view={},sheet=study)=>{
        txt.length=0;radial.length=0;s.drawHarmonyPlaningStudio(wrapped,q,sheet,{draft,...view});
        return {text:[...txt],light:radial.length,pixels:surface.toDataURL()};
       };
       const empty=draw(blank),staticArt=draw(d),known=staticArt.text.filter(x=>x.l==='A4'&&x.y<q.benchY);
       const sameX=known.length>=2&&known[known.length-1].x===known[known.length-2].x&&
        Math.abs(known[known.length-1].y-known[known.length-2].y-(q.trays[1].y-q.trays[0].y))<1e-8;
       const read=staticArt.text.filter(x=>['F♯4','G♭4'].includes(x.l));
       const spells=read.length>0&&read.every(x=>x.l===(id==='guide'?'F♯4':'G♭4'));
       const now=study.startTicks[1]*study.tickMs+30;
       const sample=(take,scope,ms=now,visual=false,reducedMotion=false)=>draw(d,{reducedMotion,
        play:{take,scope,plan:m.auditionPlan(id,d,take,scope),elapsedMs:ms,visual}});
       const a=sample('strict','all'),b=sample('scale','all'),middle=sample('strict','middle'),pedal=sample('strict','pedal');
       const visual=sample('strict','all',now,true),early=sample('strict','all',-1);
       const rigid1=sample('strict','all',now,false,true),rigid2=sample('strict','all',now+10,false,true);
       const ordinary2=sample('strict','all',now+10);
       out.push({id,sameX,spells,foot:staticArt.text.some(x=>x.l.includes('固定持续低音')),
         scopes:a.light===staticArt.light+3&&b.light===staticArt.light+3&&middle.light===staticArt.light+1&&pedal.light===staticArt.light+1&&
          visual.light===staticArt.light&&early.light===staticArt.light&&a.pixels!==b.pixels,
         reduced:rigid1.pixels===rigid2.pixels&&a.pixels!==ordinary2.pixels,
         noAnswer:empty.pixels===draw(blank,{}, {...study,finishedSolution:d}).pixels});
      }
      return out;
     });
     for(const x of report)A.ok(['sameX','spells','foot','scopes','reduced','noAnswer'].every(k=>x[k]),JSON.stringify(report));
    }
    await f('visual-only').check();
    await f('scope').selectOption('pedal');
    await f('play-strict').click();
    await p.waitForFunction(()=>/固定低音 G2.*静默呈现/.test(document.getElementById('hps-playhead').textContent));
    await f('stop').click();
    A.equal(await f('check').isDisabled(),true);
    A.deepEqual(await p.evaluate(()=>[__planingTest.contexts,__planingTest.starts]),[0,0]);
    if(dir&&c.touch){
     await canvas.scrollIntoViewIfNeeded();
     await canvas.screenshot({path:join(dir,engine+'-planing-320-written.png')});
    }
    await p.locator('[data-study="transfer"]').click();
    A.match(await f('summary').innerText(),/3\/4.*265.*F 多利亚音阶.*固定低音 E♭2/s);
    A.equal(await f('draft').locator('[data-index="2"][data-top]').count(),0);
    A.equal(await f('draft').locator('[data-index="0"][data-top="68"]').count(),2);
    A.equal(await f('witness-commit').isDisabled(),true);
    if(dir&&c.name==='desktop'){
     await canvas.scrollIntoViewIfNeeded();
     await canvas.screenshot({path:join(dir,engine+'-planing-1440-transfer.png')});
    }
    A.deepEqual(err,[]);A.deepEqual(ext,[]);
    console.log(JSON.stringify({engine,mode:c.name,stage:!noStage,trueTouch:!!c.touch,publicAnchors:true,authoredClock:true,physical:false}));
   }finally{await p.close();}
  }
 }finally{
  if(browser)await browser.close();
  if(server&&server.exitCode===null){server.kill();await once(server,'exit');}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
