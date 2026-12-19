// Native software-browser proof: real audible scheduling, stage lamps and an independent early graphics-loss probe.
'use strict';
const {spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const A=require('node:assert/strict'),pw=require('playwright');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6261);
const origin='http://127.0.0.1:'+port,url=origin+'/violin-unison-handoff.html';
const root=process.env.QA_TREE||resolve(__dirname,'..');
(async()=>{
 const server=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'});
 let b;
 try{
 const ready=await Promise.race([once(server.stdout,'data').then(([d])=>String(d).includes(origin)),once(server,'exit').then(()=>false)]);
 A.ok(ready,'fixture loopback server did not start');
 b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']}:{});
 async function page(kind){
  const p=await b.newPage({viewport:{width:320,height:568},hasTouch:true,forcedColors:kind==='forced'?'active':'none',reducedMotion:kind==='reduced'?'reduce':'no-preference'});
  p.errors=[];p.on('pageerror',e=>p.errors.push(e.message));
  await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?
   r.continue():(p.errors.push('unexpected request '+r.request().url()),r.abort()));
  await p.addInitScript(({kind})=>{
   const probe=window.stageProbe={draws:0,attempts:0,gl:null,stamps:[],ctx:null,states:[],frames:[],touch:0,cuts:0};
   const hp=HTMLCanvasElement.prototype,get=hp.getContext;
   hp.getContext=function(mode,...args){
    if(mode==='2d'&&kind==='native')return null;
    if(mode==='webgl2'){probe.attempts++;if(kind==='deny')return null;return probe.gl=get.call(this,mode,...args);}
    return get.call(this,mode,...args);
   };
   const gp=globalThis.WebGL2RenderingContext?.prototype,draw=gp?.drawArrays;
   if(draw)Object.defineProperty(gp,'drawArrays',{configurable:true,writable:true,value:function(...args){probe.draws++;return draw.apply(this,args);}});
   const o=OscillatorNode.prototype,old=o.start,stop=o.stop;
   o.stop=function(...args){if(!args.length)probe.cuts++;return stop.apply(this,args);};
   o.start=function(at,...args){probe.ctx=this.context;probe.stamps.push(at);return old.call(this,at,...args);};
   document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='vuh-canvas')probe.touch++;},true);
   const clock=()=>probe.ctx&&probe.stamps.length?(probe.ctx.currentTime-probe.stamps[0])*1000:null;
   const raf=window.requestAnimationFrame.bind(window);
   window.requestAnimationFrame=fn=>raf(t=>{
    const before=clock();fn(t);const after=clock();
    const d=document.getElementById('vuh-stage-evidence')?.dataset;
    if(d?.running==='true'&&Number.isFinite(before)&&Number.isFinite(after))
     probe.frames.push({before,after,active:d.activeChairs,attack:d.attackChairs,held:d.heldChairs});
   });
   document.addEventListener('DOMContentLoaded',()=>{
    const side=document.getElementById('vuh-stage-evidence');
    new MutationObserver(()=>{
     const d=side.dataset;probe.states.push({at:probe.ctx&&probe.stamps.length?(probe.ctx.currentTime-probe.stamps[0])*1000:null,
        active:d.activeChairs,attack:d.attackChairs,held:d.heldChairs,running:d.running});
    }).observe(side,{attributes:true});
   },{once:true});
  },{kind});
  await p.goto(url);await p.locator('#vuh-player option').nth(3).waitFor({state:'attached'});return p;
 }
 const $=p=>x=>p.locator('#vuh-'+x);
 const wait=(p,key,a,v)=>p.waitForFunction(([k,a,v])=>document.getElementById('vuh-'+k).getAttribute('data-'+a)===v,[key,a,v],{timeout:12000,polling:25});
 const summary=p=>p.evaluate(()=>({draws:stageProbe.draws,attempts:stageProbe.attempts,stamps:stageProbe.stamps.length,states:stageProbe.states,frames:stageProbe.frames,touch:stageProbe.touch,cuts:stageProbe.cuts,elapsed:stageProbe.ctx&&stageProbe.stamps.length?(stageProbe.ctx.currentTime-stageProbe.stamps[0])*1000:null}));
 async function full(){
  const p=await page('full'),q=$(p),c=q('canvas');
  await wait(p,'canvas','stage-renderer','webgl2');
  let s=await summary(p);A.equal(s.attempts,1);A.equal(s.draws,1);A.equal(s.stamps,0);
  await c.scrollIntoViewIfNeeded();
  const hit=async()=>p.evaluate(async()=>{
   const c=document.querySelector('canvas'),r=c.getBoundingClientRect(),{projectViolinUnisonHandoff}=await import('/src/violin-unison-handoff-scene.js'),{getStudy}=await import('/src/violin-unison-handoff-model.js');
   const t=projectViolinUnisonHandoff(c.clientWidth,c.clientHeight,{study:getStudy('guide')}).seats[1];
   const x=r.left+c.clientLeft+t.x,y=r.top+c.clientTop+t.y;return {x,y,ok:document.elementFromPoint(x,y)===c};
  });
  let t=await hit();if(!t.ok){await p.evaluate(y=>scrollBy(0,y-innerHeight*.61),t.y);t=await hit();}
  A.ok(t.ok);await p.touchscreen.tap(t.x,t.y);A.equal(await q('player').inputValue(),'p2');A.equal((await summary(p)).touch,1);
  async function write(take,arr,ch='p2',tick=8){
   await q('take').selectOption(take);
   for(const [i,r]of arr.entries()){
    const id='p'+(i+1);await q('player').selectOption(id);await q('split').selectOption(r);
    await q('action').selectOption(id===ch?'carry':'fresh');if(id!==ch)await q('tick').selectOption(String(id==='p1'?tick:8));
    await q('commit').click();
   }
   await q('cue').selectOption('7');await q('commit-cue').click();
  }
  await write('b',['high','low','low','high']);
  await q('play-b').click();await wait(p,'stage-evidence','running','true');
  A.equal((await summary(p)).stamps,60);A.equal((await summary(p)).draws,1);
  const canLose=await p.evaluate(()=>!!stageProbe.gl.getExtension('WEBGL_lose_context'));
  let afterLoss=null;
  if(canLose&&engine==='chromium'){
   await p.waitForFunction(()=>stageProbe.ctx.currentTime>=stageProbe.stamps[0]+.12,null,{polling:20,timeout:8000});
   const before=await summary(p);
   await p.evaluate(()=>stageProbe.gl.getExtension('WEBGL_lose_context').loseContext());
   await wait(p,'canvas','stage-renderer','canvas2d');
   A.equal(await q('audio').getAttribute('data-active'),'true');
   const after=await summary(p);A.equal(after.stamps,60);A.equal(after.cuts,before.cuts);
   A.ok(after.elapsed>=before.elapsed&&after.elapsed<4300,JSON.stringify({before,after}));
   afterLoss={beforeMs:before.elapsed,afterMs:after.elapsed,oldCuts:before.cuts,newCuts:after.cuts,actualStarts:after.stamps};
   await q('stage-quality').click();await wait(p,'canvas','stage-renderer','webgl2');
  }
  await wait(p,'play-proof','b-complete','true');
  s=await summary(p);
  // Audio clock keeps moving if the OS compositor does not deliver a frame
  // during the 105 ms pulse. Distinguish a missing frame from a wrong visual
  // classification; do not widen the application timing window.
  const seamFrames=s.frames.filter(d=>d.before>=2080&&d.after<2185);
  A.ok(seamFrames.every(d=>d.held==='p2'&&d.attack==='p1 p3 p4'&&d.active==='p1 p2 p3 p4'),JSON.stringify(seamFrames));
  const heldEvidence=s.frames.find(d=>d.before>=2185&&d.after<3120&&d.held==='p2'&&d.attack===''&&d.active==='p1 p2 p3 p4')
   ||s.states.find(d=>d.at>=2185&&d.at<3120&&d.held==='p2'&&d.attack===''&&d.active==='p1 p2 p3 p4');
  A.ok(heldEvidence,JSON.stringify(s.states));A.equal(await q('stage-evidence').getAttribute('data-active-chairs'),'');
  await q('check').click();A.equal(await q('result').getAttribute('data-pass'),'true');
  if(canLose&&engine==='webkit'){
   await p.evaluate(()=>{stageProbe.stamps=[];});
   await q('play-b').click();await wait(p,'stage-evidence','running','true');
   await p.waitForFunction(()=>stageProbe.ctx.currentTime>=stageProbe.stamps[0]+.12,null,{polling:20,timeout:8000});
   const before=await summary(p);
   await p.evaluate(()=>stageProbe.gl.getExtension('WEBGL_lose_context').loseContext());
   await wait(p,'canvas','stage-renderer','canvas2d');
   const after=await summary(p);
   A.equal(await q('audio').getAttribute('data-active'),'true');A.equal(after.stamps,60);A.equal(after.cuts,before.cuts);
   A.ok(after.elapsed>=before.elapsed&&after.elapsed<4300);
   await q('stage-quality').click();await wait(p,'canvas','stage-renderer','webgl2');
   const resumed=await summary(p);A.equal(await q('audio').getAttribute('data-active'),'true');A.equal(resumed.stamps,60);A.equal(resumed.cuts,before.cuts);
   afterLoss={beforeMs:before.elapsed,afterMs:after.elapsed,retryMs:resumed.elapsed,oldCuts:before.cuts,newCuts:after.cuts,actualStarts:after.stamps};
   await q('stop').click();A.equal(await q('play-proof').getAttribute('data-b-complete'),'true');
  }

  await q('player').selectOption('p2');await q('play-player').click();await wait(p,'stage-evidence','active-chairs','p2');
  await q('read-stage').click();A.match(await q('stage-readout').textContent(),/提琴手 2/);
  A.equal(await q('stage-readout').getAttribute('data-active-chairs'),'p2');
  const solo=await summary(p);
  await q('cue').selectOption('6');await q('commit-cue').click();
  A.equal((await summary(p)).stamps,solo.stamps);
  A.equal(await q('audio').getAttribute('data-active'),'true');
  await q('stop').click();
  A.equal(await q('stage-readout').textContent(),'');A.equal(await q('stage-evidence').getAttribute('data-running'),'false');
  if(engine==='webkit'){await q('stage-quality').click();await wait(p,'canvas','stage-renderer','canvas2d');}
  await write('a',['low','low','high','high'],'p2',7);
  await p.evaluate(()=>{stageProbe.stamps=[];stageProbe.states=[];stageProbe.frames=[];});
  await q('play-a').click();await wait(p,'stage-evidence','running','true');
  await wait(p,'play-proof','completed','true');
  const wrongRun=await summary(p);
  const earlyFrames=wrongRun.frames.filter(d=>d.before>=1820&&d.after<1925);
  A.ok(earlyFrames.every(d=>d.attack==='p1'&&!d.held),JSON.stringify(earlyFrames));
  const wrong=earlyFrames[0]||wrongRun.states.find(r=>r.at>=1820&&r.at<1925&&r.attack==='p1')||null;
  A.ok(wrongRun.frames.every(r=>r.after>=2080||!r.held),'no holding indicator before the written seam');
  A.equal(await q('play-proof').getAttribute('data-b-complete'),'true');A.deepEqual(p.errors,[]);
  await p.close();return {kind:'full',canLose,afterLoss,wrong,correctSeam:seamFrames[0]||s.states.find(d=>d.at>=2080&&d.at<2185&&d.held==='p2'&&d.attack==='p1 p3 p4')||null,semanticsCoverage:{goodAttackFrames:seamFrames.length,earlyAttackFrames:earlyFrames.length,heldEvidence},drawsBeforeInteraction:1,drawsAtBComplete:s.draws,scopedSnapshot:true,retainedGrade:true};
 }
 async function small(kind){
  const p=await page(kind),q=$(p);const expected=['native','forced'].includes(kind)?'native':'canvas2d';
  await wait(p,'canvas','stage-renderer',expected);
  const first=await summary(p);A.equal(first.attempts,kind==='deny'?1:0);A.equal(first.stamps,0);
  await q('reference').click();await p.waitForFunction(()=>stageProbe.ctx&&stageProbe.stamps.length===60&&stageProbe.ctx.currentTime>=stageProbe.stamps[0]+.13,null,{polling:20});
  if(kind!=='deny')A.equal(await q('stage-evidence').getAttribute('data-running'),'false');
  await q('read-stage').click();A.match(await q('stage-readout').textContent(),/提琴手/);
  await q('stop').click();A.equal(await q('stage-readout').textContent(),'');
  A.equal((await summary(p)).attempts,first.attempts);A.deepEqual(p.errors,[]);await p.close();return {kind,staticSnapshot:true,gpuAttempts:first.attempts};
 }
 const live=await full(),fallback=[];
 for(const m of ['native','reduced','deny',...(engine==='chromium'?['forced']:[])])fallback.push(await small(m));
 console.log(JSON.stringify({engine,browser:b.version(),live,fallback}));
 }finally{if(b)await b.close();if(server.exitCode===null){server.kill();await once(server,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
