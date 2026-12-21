/* M354 independent native UI + 48 kHz Web Audio fixture. No physical-device or human inference. */
'use strict';
const A=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {existsSync}=require('node:fs');
const {join,resolve}=require('node:path');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const RATE=48000;
const SPEC={
 guided:{tempo:96,priorAt:2.5,prior:65,early:3.5,seam:4,release:5.5,pitch:64,wrongEarly:3.75,chords:[[43,47,50,53],[48,52,55]]},
 transfer:{tempo:108,priorAt:2.25,prior:64,early:3.25,seam:4,release:5.75,pitch:65,wrongEarly:3.75,chords:[[45,49,52,55],[50,53,57]]},
};
const FILE='/functional-keyboard.html';
const MODEL='/src/functional-keyboard-anticipation-model.js';
const AUDIO='/src/functional-keyboard-anticipation-audio.js';
const SCENE='/src/functional-keyboard-anticipation-scene.js';
const JOINS=['rearticulate','hold','late'];
async function open(){
 const engine=process.env.QA_BROWSER??'chromium';
 A.ok(['chromium','webkit'].includes(engine),'set QA_BROWSER to chromium or webkit');
 const root=resolve(__dirname,'..');
 const cache=process.env.PLAYWRIGHT_BROWSERS_PATH??resolve(root,'../recovered-browsers');
 const known=join(cache,engine==='webkit'?'webkit-2336/pw_run.sh':'chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell');
 if(!process.env.PLAYWRIGHT_BROWSERS_PATH&&existsSync(cache))process.env.PLAYWRIGHT_BROWSERS_PATH=cache;
 const port=Number(process.env.QA_PORT??(7261+process.pid%55));
 A.ok(Number.isInteger(port)&&port>=1025&&port<=65535,'invalid fixture port');
 const origin='http://127.0.0.1:'+port;
 let stdout='',stderr='',browser;
 const server=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','pipe']});
 server.stdout.on('data',b=>stdout+=b);server.stderr.on('data',b=>stderr+=b);
 const close=async()=>{try{await browser?.close();}finally{if(server.exitCode===null)server.kill();}};
 try{
  for(let i=0;i<125&&!stdout.includes(origin);i++){
   A.equal(server.exitCode,null,'source server exited: '+stderr);await sleep(40);
  }
  A.ok(stdout.includes(origin),'source server did not announce own port: '+stderr);
  for(const path of [FILE,MODEL,AUDIO,SCENE]){
   A.equal((await fetch(origin+path,{method:'HEAD'})).status,200,path);
  }
  browser=await require('playwright')[engine].launch({headless:true,
   executablePath:process.env.BROWSER_EXECUTABLE||(existsSync(known)?known:undefined),
   ...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}: {})});
  return {browser,origin,engine,close};
 }catch(e){await close();throw e;}
}

async function audioProof(page){
 return page.evaluate(async({spec,joins,rate,modelPath,audioPath})=>{
  const {referenceAnticipationDraft,anticipationPlan,gradeAnticipation}=await import(modelPath);
  const {scheduleAnticipation}=await import(audioPath);
  const Off=window.OfflineAudioContext??window.webkitOfflineAudioContext;
  const ok=(v,msg)=>{if(!v)throw Error(msg);};
  const eq=(a,b,msg)=>ok(JSON.stringify(a)===JSON.stringify(b),msg+': '+JSON.stringify(a)+' != '+JSON.stringify(b));
  const near=(x,y,msg)=>ok(Math.abs(x-y)<1e-9,msg+': '+x+' != '+y);
  const originFrames=4800,origin=originFrames/rate;
  const samples=(x)=>Math.round(x*rate);
  const peak=(s,lo,hi)=>{let mx=0;for(let i=lo;i<hi;i++)mx=Math.max(mx,Math.abs(s[i]));return mx;};
  const rms=(s,lo,hi)=>{let sum=0;for(let i=lo;i<hi;i++)sum+=s[i]*s[i];return Math.sqrt(sum/(hi-lo));};
  const delta=(x,y,lo,hi)=>{let d=0;for(let i=lo;i<hi;i++)d=Math.max(d,Math.abs(x[i]-y[i]));return d;};
  const freq=(m)=>440*2**((m-69)/12);
  function amp(s,lo,hi,hz){
   let real=0,imag=0,weight=0;
   for(let i=lo;i<hi;i++){
    const w=.5-.5*Math.cos(2*Math.PI*(i-lo)/(hi-lo-1)), a=2*Math.PI*hz*(i-lo)/rate;
    real+=w*s[i]*Math.cos(a);imag+=w*s[i]*Math.sin(a);weight+=w;
   }
   return 2*Math.hypot(real,imag)/weight;
  }
  ok(Off&&typeof scheduleAnticipation==='function','native OfflineAudioContext and production scheduler required');
  const summary={rate,positions:0,cases:{}};
  for(const [id,item] of Object.entries(spec)){
   const sec=60/item.tempo,early=originFrames+samples(item.early*sec),seam=originFrames+samples(item.seam*sec),
    release=originFrames+samples(item.release*sec);
   const earlyProofStart=early+samples(.040),earlyProofEnd=seam-samples(.040);
   const lateProofStart=seam+samples(.045),lateProofEnd=release-samples(.050);
   const fullLength=originFrames+samples(10*sec+.5);
   const rendered={},harmony={};
   const expected={
    rearticulate:[[item.pitch,item.early,item.seam-item.early],[item.pitch,item.seam,item.release-item.seam]],
    hold:[[item.pitch,item.early,item.release-item.early]],
    late:[[item.pitch,item.seam,item.release-item.seam]],
   };
   for(const join of joins){
    const tag=id+'/'+join,draft=referenceAnticipationDraft(id,join);
    const line=anticipationPlan(id,draft,'line');
    const fixed=anticipationPlan(id,draft,'harmony'),together=anticipationPlan(id,draft,'together');
    eq(gradeAnticipation(id,draft).passed,join==='rearticulate',tag+' independent target');
    near(line.tempo,item.tempo,tag+' tempo');
    near(line.beatSeconds,sec,tag+' beat seconds');
    const expectedLine=[[item.prior,item.priorAt,item.early-item.priorAt],...expected[join]];
    eq(line.events.map(({role,midi,atBeat,lengthBeats})=>[role,midi,atBeat,lengthBeats]),expectedLine.map(e=>['line',...e]),tag+' authored line');
    eq(together.events.filter(e=>e.role==='line'),line.events,tag+' together line identity');
    eq(together.events.filter(e=>e.role==='harmony'),fixed.events,tag+' together chord identity');
    eq(fixed.events.map(({role,midi,atBeat,lengthBeats})=>[role,midi,atBeat,lengthBeats]),
     item.chords.flatMap((notes,i)=>notes.map(m=>['harmony',m,i*item.seam,item.seam])),tag+' fixed harmonic spans');
    for(const [i,ev] of line.events.entries()){
     near(ev.at,expectedLine[i][1]*sec,tag+' start seconds '+i);
     near(ev.duration,expectedLine[i][2]*sec,tag+' duration seconds '+i);
    }
    for(const [scope,plan] of [['line',line],['harmony',fixed],['together',together]]){
     const off=new Off(1,fullLength,rate);
     scheduleAnticipation(off,plan,origin,off.destination);
     const signal=(await off.startRendering()).getChannelData(0);
     ok(signal.length===fullLength&&signal.every(Number.isFinite),tag+'/'+scope+' finite PCM');
     ok(peak(signal,0,originFrames)<1e-7,tag+'/'+scope+' pre-origin not silent');
     summary.positions+=signal.length;
     if(scope==='line')rendered[join]=signal;
     else if(scope==='harmony')harmony[join]=signal;
     else{
      let residual=0;
      for(let i=0;i<signal.length;i++)residual=Math.max(residual,Math.abs(signal[i]-rendered[join][i]-harmony[join][i]));
      ok(residual<.0001,tag+' exact dry sum expected, residual '+residual);
     }
    }
   }
   const {rearticulate,hold,late}=rendered;
   const bedDelta=[delta(harmony.rearticulate,harmony.hold,0,fullLength),delta(harmony.rearticulate,harmony.late,0,fullLength)];
   ok(Math.max(...bedDelta)<1e-6,id+' edited line altered fixed harmony '+bedDelta);
   const bed=harmony.rearticulate, preTop=[originFrames+samples(.15),originFrames+samples(.8)],
    postTop=[seam+samples(.15),seam+samples(.8)], preRoot=freq(item.chords[0][0]),postRoot=freq(item.chords[1][0]);
   const harmonicPre=[amp(bed,...preTop,preRoot),amp(bed,...preTop,postRoot)],
    harmonicPost=[amp(bed,...postTop,preRoot),amp(bed,...postTop,postRoot)];
   ok(harmonicPre[0]>.016&&harmonicPre[0]>5*harmonicPre[1]&&harmonicPost[1]>.016&&harmonicPost[1]>5*harmonicPost[0],
    id+' expected harmonic root really changes pre-/post-seam '+[harmonicPre,harmonicPost]);
   const prior=originFrames+samples(item.priorAt*sec);
   ok(peak(late,earlyProofStart,seam)<1e-7,id+' late foil previewed pitch before change');
   for(const s of [rearticulate,hold,late])ok(peak(s,0,prior)<1e-7,id+' line starts before fixed approach note');
   ok(delta(rearticulate,hold,0,early)===0&&delta(rearticulate,late,0,early)===0,id+' fixed approach not equivalent');
   ok(rms(late,prior+samples(.05),early-samples(.05))>.025,id+' missing approach signal');
   ok(delta(rearticulate,hold,earlyProofStart,earlyProofEnd)<1e-5,id+' shared early interior differs');
   for(const [n,s] of Object.entries(rendered)){
    const hz=freq(item.pitch), main=amp(s,lateProofStart,lateProofEnd,hz),
      a=amp(s,lateProofStart,lateProofEnd,freq(item.pitch-1)),b=amp(s,lateProofStart,lateProofEnd,freq(item.pitch+1));
    ok(main>.025&&main>4*Math.max(a,b),id+'/'+n+' post-change pitch witness '+[main,a,b]);
    ok(peak(s,release+samples(.03),fullLength)<1e-7,id+'/'+n+' line exceeds authored release');
   }
   const restartRms=rms(rearticulate,seam,seam+samples(.005)),heldRms=rms(hold,seam,seam+samples(.005));
   ok(heldRms>.02&&restartRms<heldRms*.6,id+' held note did not separate from scheduled reattack at seam '+[restartRms,heldRms]);
   ok(delta(late,rearticulate,lateProofStart,lateProofEnd)<1e-5,id+' same landing event differs between late and reattacked');
   ok(rms(hold,earlyProofStart,earlyProofEnd)>.025&&rms(rearticulate,earlyProofStart,earlyProofEnd)>.025,id+' missing early line');
   summary.cases[id]={firstFrame:early,changeFrame:seam,releaseFrame:release,
    heldRms,restartRms,earlyNoteMidi:item.pitch,allScopes:true,
    fixedHarmonyMaxDelta:Math.max(...bedDelta),harmonicPre,harmonicPost,seamTypes:joins.map(x=>expected[x].length),renders:9};
  }
  return summary;
 },{spec:SPEC,joins:JOINS,rate:RATE,modelPath:MODEL,audioPath:AUDIO});
}

async function uiPage(run,{fallback=false}={}){
 const page=await run.browser.newPage({viewport:fallback?{width:320,height:850}:{width:920,height:840},reducedMotion:'reduce'});
 page.setDefaultTimeout(6500);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(({fallback})=>{
  if(fallback)HTMLCanvasElement.prototype.getContext=()=>null;
  const records=window.fkaQA=[];
  const start=OscillatorNode.prototype.start,stop=OscillatorNode.prototype.stop;
  OscillatorNode.prototype.start=function(at,...rest){
   const result=start.call(this,at,...rest);
   this.fkaQARow={hz:this.frequency.value,wave:this.type,at,stop:[],context:this.context};
   records.push(this.fkaQARow);
   return result;
  };
  OscillatorNode.prototype.stop=function(at,...rest){
   const result=stop.call(this,at,...rest);
   this.fkaQARow?.stop.push(Number.isFinite(at)?at:this.context.currentTime);
   return result;
  };
 },{fallback});
 await page.goto(run.origin+FILE);
 await page.locator('#fka-open').waitFor();
 return {page,errors};
}
async function activate(page,selector,method='keyboard'){
 const el=page.locator(selector);
 if(method==='pointer')await el.click();
 else {await el.focus();await page.keyboard.press('Enter');}
 return el;
}
const action=(page,key,value,method)=>activate(page,'button[data-fka-'+key+'="'+value+'"]',method);
async function write(page,{join,beat,entry,landing,method}){
 await action(page,'join',join,method);
 if(beat!==null)await action(page,'entry-beat',String(beat),method);
 if(Number.isInteger(entry)){await action(page,'slot','entry',method);await action(page,'pitch',entry,method);}
 if(Number.isInteger(landing)){await action(page,'slot','landing',method);await action(page,'pitch',landing,method);}
}
async function score(page,passed,method){
 await activate(page,'#fka-submit',method);
 A.equal(await page.locator('#fka-result').getAttribute('data-passed'),String(passed),'wrong UI receipt grade');
 return page.locator('#fka-checks [data-check]').evaluateAll(items=>items.map(x=>({id:x.dataset.check,passed:x.dataset.pass??x.dataset.passed,text:x.textContent})));
}
async function recordLiveLine(page,id,which){
 const s=SPEC[id],hz=440*2**((s.pitch-69)/12),sec=60/s.tempo;
 await page.evaluate(()=>window.fkaQA.length=0);
 await action(page,'play','line');
 await page.waitForFunction(()=>window.fkaQA.some(x=>x.wave==='sine'),null,{timeout:5000});
 const rows=await page.evaluate(()=>window.fkaQA.map(({hz,wave,at,stop})=>({hz,wave,at,stop:[...stop]})));
 const expected=which==='rearticulate'?2:1,targetStart=which==='late'?s.seam:s.early;
 A.equal(rows.length,expected+1,'unexpected native oscillator count for selected draft line (isolated, includes fixed approach)');
 const priorHz=440*2**((s.prior-69)/12);
 A.ok(rows[0].wave==='sine'&&Math.abs(rows[0].hz-priorHz)<.005,'wrong fixed approach frequency');
 for(const row of rows.slice(1))A.ok(row.wave==='sine'&&Math.abs(row.hz-hz)<.005,'wrong browser frequency from selected draft');
 A.ok(Math.abs(rows[1].at-rows[0].at-(targetStart-s.priorAt)*sec)<1e-6,'correct fixed approach but wrong first target onset');
 if(which==='rearticulate'){
  A.ok(Math.abs(rows[2].at-rows[1].at-(s.seam-s.early)*sec)<1e-6,'fresh seam onset not scheduled');
 }
 const total=(which==='rearticulate'?s.release-s.seam:s.release-targetStart)*sec;
 A.ok(Math.abs(rows.at(-1).stop[0]-rows.at(-1).at-total)<.04,'wrong scheduled release from selected draft');
 await activate(page,'#fka-stop');
 await page.waitForFunction(()=>window.fkaQA.every(x=>x.stop.length>=2||x.context.currentTime>=x.stop[0]),null,{timeout:5000});
 A.match(await page.locator('#fka-status').textContent(),/已停止/,'explicit stop acknowledgement');
 A.equal(await page.locator('button[data-fka-play="line"]').getAttribute('aria-pressed'),'false','line remains marked playing');
 const cancelled=await page.evaluate(()=>window.fkaQA.map(x=>x.stop));
 A.ok(cancelled.every((s,i)=>s.length>=2&&s.at(-1)<rows[i].stop[0]),'manual stop did not cancel all pending/sounding oscillator lifetimes');

 return {targetOnsets:expected,includesFixedApproach:true,cancelledNative:true};
}
async function clickPerspective(page,canvas,caseId,type,key){
 const positions=await canvas.evaluate(async(el,{caseId,scenePath,modelPath})=>{
  const {anticipationStageTargets}=await import(scenePath),{ANTICIPATION_CASES}=await import(modelPath);
  return anticipationStageTargets(el.clientWidth,el.clientHeight,ANTICIPATION_CASES[caseId]);
 },{caseId,scenePath:SCENE,modelPath:MODEL});
 const {center}=positions[type].find(it=>(type==='slots'?it.id:it.midi)===key);
 await canvas.click({position:{x:center[0],y:center[1]}});
}
async function legacyRunThenOpen(page){
 await page.evaluate(()=>{window.fkaQA.length=0;});
 await activate(page,'button[data-play="reference"]','pointer');
 await page.waitForFunction(()=>window.fkaQA.length>5&&document.querySelector('button[data-play="reference"]').getAttribute('aria-pressed')==='true',null,{timeout:5000});
 const before=await page.evaluate(()=>window.fkaQA.map(row=>({end:row.stop[0],eligible:row.stop[0]>row.context.currentTime+.5})));
 await activate(page,'#fka-open','pointer');
 A.equal(await page.locator('button[data-play="reference"]').getAttribute('aria-pressed'),'false','advance did not clear legacy playing label');
 const after=await page.evaluate(()=>window.fkaQA.map(row=>row.stop));
 const deferred=before.flatMap((row,i)=>row.eligible?[i]:[]);
 A.ok(after.length===before.length&&deferred.length>5&&deferred.every(i=>after[i].length>=2&&after[i].at(-1)<before[i].end),
  'opening advanced did not stop legacy future oscillators');
}
async function visualAndGui(run){
 const {page,errors}=await uiPage(run);
 try{
  await legacyRunThenOpen(page);
  await page.locator('#fka-exercise').waitFor();
  const actualCanvas=page.locator('#fka-canvas[data-fka-renderer=perspective]');
  await actualCanvas.waitFor();
  const shape=await actualCanvas.boundingBox();
  A.ok(shape&&shape.width>=200&&shape.height>=80,'no usable native perspective canvas');
  const pending=await page.locator('#fka-result').getAttribute('data-passed');
  A.notEqual(pending,'true','unplayed/untouched draft already graded');
  let actualPerspectiveWrites=0,checks=[];
  for(const join of JOINS){
   if(join==='rearticulate'){
    await action(page,'join',join,'pointer');
    await action(page,'entry-beat',String(SPEC.guided.early),'pointer');
    for(const slot of ['entry','landing']){
     await clickPerspective(page,actualCanvas,'guided','slots',slot);
     A.equal(await page.locator('button[data-fka-slot="'+slot+'"]').getAttribute('aria-pressed'),'true','perspective target did not focus the correct slot');
     await clickPerspective(page,actualCanvas,'guided','keys',64);
     A.match(await page.locator('button[data-fka-slot="'+slot+'"]').textContent(),/E4/,'3D key did not edit actual draft');
     actualPerspectiveWrites++;
    }
   }else await write(page,{join,beat:join==='late'?null:SPEC.guided.early,entry:join==='late'?null:64,landing:join==='hold'?null:64,method:'pointer'});
   A.equal(await page.locator('button[data-fka-slot="landing"]').isDisabled(),join==='hold','held line must not have editable new landing');
   A.equal(await page.locator('button[data-fka-slot="entry"]').isDisabled(),join==='late','late line must not have editable earlier entry');
   checks=await score(page,join==='rearticulate','pointer');
   A.ok(checks.length>=2,'need separate diagnostic checks');
   await recordLiveLine(page,'guided',join);
  }
  await page.evaluate(()=>window.fkaQA.length=0);
  await action(page,'play','line','pointer');
  await page.waitForFunction(()=>window.fkaQA.length===2&&document.querySelector('button[data-fka-play="line"]').getAttribute('aria-pressed')==='true');
  const forecast=await page.evaluate(()=>window.fkaQA.slice(0,2).map(r=>r.stop[0]));
  await activate(page,'button[data-play="reference"]','pointer');
  A.equal(await page.locator('button[data-fka-play="line"]').getAttribute('aria-pressed'),'false','starting legacy did not clear advanced playback state');
  const advancedCut=await page.evaluate(()=>window.fkaQA.slice(0,2).map(r=>r.stop));
  A.ok(advancedCut.every((r,i)=>r.length>=2&&r.at(-1)<forecast[i]),'legacy playback did not cancel advanced pending source');
  await activate(page,'#fk-stop','pointer');
  await activate(page,'#fka-close','pointer');
  await page.locator('#fka-exercise').waitFor({state:'hidden'});
  A.equal(await page.evaluate(()=>document.activeElement?.id),'fka-open','close should restore original focus');
  A.equal(await page.locator('#fk-guided').isVisible(),true,'legacy learner path unavailable after advanced close');
  A.deepEqual(errors,[]);
  return {perspective:true,actualPerspectiveWrites,guideJoins:JOINS,nativeDraftAndStop:true,mutualAudioExclusion:true,legacyOnClose:true,shownChecks:checks.map(x=>x.id)};
 }finally{await page.close();}
}
async function mobileAndGui(run){
 const {page,errors}=await uiPage(run,{fallback:true});
 try{
  await activate(page,'#fka-open');
  await page.locator('#fka-exercise').waitFor();
  await page.locator('#fka-canvas[data-fka-renderer=unavailable]').waitFor({state:'attached'});
  await action(page,'case','transfer');
  A.equal(await page.locator('button[data-fka-demo]').filter({visible:true}).count(),0,'unguided answer reference shown');
  A.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,'320px horizontal overflow');
  A.equal(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true);
  const hit=await page.locator('#fka-exercise button').evaluateAll(ns=>Math.min(...ns.filter(x=>x.getClientRects().length).flatMap(x=>{
   const b=x.getBoundingClientRect();return [b.width,b.height];
  })));
  A.ok(Number.isFinite(hit)&&hit>=44,'320px strict native target hit '+hit);
  await write(page,{join:'rearticulate',beat:SPEC.transfer.wrongEarly,entry:65,landing:65});
  const badTiming=await score(page,false);
  await write(page,{join:'rearticulate',beat:SPEC.transfer.early,entry:65,landing:67});
  const badPitch=await score(page,false);
  A.deepEqual(badTiming.filter(x=>x.passed==='false').map(x=>x.id),['placement'],'wrong subdivision must isolate placement');
  A.deepEqual(badPitch.filter(x=>x.passed==='false').map(x=>x.id),['harmonic','identity'],'wrong landing pitch must isolate harmonic and identity');
  await write(page,{join:'rearticulate',beat:SPEC.transfer.early,entry:65,landing:65});
  await score(page,true);
  await recordLiveLine(page,'transfer','rearticulate');
  A.deepEqual(errors,[]);
  return {width:320,reducedMotion:true,keyboardCanvasFallback:true,hitSize:hit,badTiming:badTiming.map(x=>x.id+':'+x.passed),
   badPitch:badPitch.map(x=>x.id+':'+x.passed),transferAccepted:true};
 }finally{await page.close();}
}
module.exports={open,audioProof};
if(require.main===module)(async()=>{
 const run=await open();
 try{
  const visual=await visualAndGui(run),mobile=await mobileAndGui(run);
  const p=await run.browser.newPage();
  await p.goto(run.origin+'/assets/overtone.svg');
  let audio;
  try{audio=await audioProof(p);}finally{await p.close();}
  console.log(JSON.stringify({engine:run.engine,version:run.browser.version(),visual,mobile,audio,
   scope:'native browser operations, oscillator transport, and pre-device offline output; not external devices or learning outcomes'},null,2));
 }finally{await run.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
