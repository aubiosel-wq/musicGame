'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||7260),host='http://127.0.0.1:'+port,engine=process.env.QA_BROWSER||'chromium';
const f=(p,n)=>p.locator('#pws-'+n);
const close=r=>Math.round(r*100)/100;
(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<125;i++){if(await fetch(host).then(r=>r.ok).catch(()=>false))break;if(i===124)throw Error('test server unavailable');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const errors=[],outside=[];
  async function open(native){
   const p=await b.newPage({viewport:{width:320,height:660},hasTouch:true,reducedMotion:'reduce',...(native?{forcedColors:'active'}:{})});
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>{if(r.request().url().startsWith(host+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
   await p.addInitScript(native=>{
    const q=window.__phaseWalkQA={starts:[],touch:0};
    document.addEventListener('touchstart',e=>{if(e.isTrusted&&e.target.id==='pws-canvas')q.touch++;},true);
    if(native){HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=window.webkitAudioContext=undefined;return;}
    const before=OscillatorNode.prototype.start;
    OscillatorNode.prototype.start=function(at=0,...more){
     q.ctx=this.context;q.starts.push({at,m:Math.round(69+12*Math.log2(this.frequency.value/440))});
     return before.call(this,at,...more);
    };
   },native);
   await p.goto(host+'/phase-walk-studio.html');
   await p.waitForFunction(()=>document.querySelectorAll('#pws-draft [data-checkpoint]').length===4);
   A.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
   return p;
  }
  const key=(p,n)=>f(p,n).press('Enter');
  const isReady=p=>f(p,'check').isEnabled();
  const row=p=>f(p,'draft').locator('[data-checkpoint]').evaluateAll(es=>es.map(e=>e.dataset.lead===undefined?null:Number(e.dataset.lead)));
  const set=async(p,i,val)=>{
   await f(p,'checkpoint').selectOption(String(i));await f(p,'lead').selectOption(String(val));
   if(await f(p,'commit').isEnabled())await key(p,'commit');
  };
  async function lock(p,value){
   await f(p,'finish').selectOption(value);if(await f(p,'commit-finish').isEnabled())await key(p,'commit-finish');
  }
  async function finish(p){await p.waitForFunction(()=>document.querySelector('#pws-stop').disabled,null,{timeout:12500});}
  function handmade(clock,start,phrase,deltas,scope){
   const per=clock*phrase.length,root=[];
   for(const voice of ['reference','moving']){
    if(scope!=='both'&&scope!==voice)continue;
    for(let i=0;i<6;i++){
     const a=voice==='reference'?0:deltas[i],z=voice==='reference'?0:deltas[i+1];
     const t=start+i*per-a,st=(per+a-z)/phrase.length;
     for(const [j,m] of phrase.entries())if(m!==null)root.push({ms:close(t+j*st),m});
    }
   }
   return root.sort((a,b)=>a.ms-b.ms||a.m-b.m);
  }
  async function audible(p,scope,expected,originMs,duration){
   await p.evaluate(()=>__phaseWalkQA.starts=[]);await key(p,'play-'+scope);
   await p.waitForFunction(n=>__phaseWalkQA.starts.length===n,expected.length);
   const actual=await p.evaluate(originMs=>{
    const q=__phaseWalkQA,root=q.starts[0].at-originMs/1000;
    q.clock=root+.06;q.actualRoot=root;
    Object.defineProperty(q.ctx,'currentTime',{configurable:true,get:()=>q.clock});
    return q.starts.map(e=>({ms:Math.round((e.at-root)*100000)/100,m:e.m})).sort((a,b)=>a.ms-b.ms||a.m-b.m);
   },originMs);
   A.deepEqual(actual,expected,'actual oscillator starts preserve each authored cycle and rests');
   // Clock-controlled visit for each full active cycle, while the same native
   // schedule above remains the audio oracle; not audio/device-latency proof.
   for(let t=50;t<duration;t+=120){
    await p.evaluate(async ms=>{const q=__phaseWalkQA;q.clock=q.actualRoot+ms/1000;
     await new Promise(r=>requestAnimationFrame(r));},t);
   }
   await p.evaluate(ms=>{const q=__phaseWalkQA;q.clock=q.actualRoot+ms/1000+.05;},duration);
   await finish(p);await p.evaluate(()=>delete __phaseWalkQA.ctx.currentTime);
  }
  const g=await open(false);
  A.equal(await g.evaluate(()=>__phaseWalkQA.starts.length),0);A.deepEqual(await row(g),[0,0,0,0]);A.ok(!await isReady(g));
  A.match(await f(g,'summary').innerText(),/预置了尚未移相/);
  const hit=await g.evaluate(async()=>{
   const mod=await import('/src/phase-walk-studio-scene.js'),data=await import('/src/phase-walk-studio-model.js');
   const c=document.querySelector('#pws-canvas'),r=c.getBoundingClientRect();
   return mod.projectPhaseWalkStudio(Math.round(r.width),Math.round(r.height),data.getStudy('guide'),{draft:data.startingDraft('guide'),selectedCheckpoint:0}).targets.find(t=>t.value===2);
  });
  A.ok(hit&&hit.w>=44&&hit.h>=44,JSON.stringify(hit));await f(g,'canvas').tap({position:{x:hit.x,y:hit.y}});
  A.equal(await g.evaluate(()=>__phaseWalkQA.touch),1);A.equal(await f(g,'checkpoint').inputValue(),'2');A.deepEqual(await row(g),[0,0,0,0]);
  for(const [i,n] of [1,2,3,4].entries())await set(g,i,n);
  const gCell=[60,67,64,null,65,62],gLead=[0,57.5,115,172.5,230,230,230];
  await audible(g,'reference',handmade(230,140,gCell,gLead,'reference'),140,8640);
  A.ok(!await isReady(g));
  await audible(g,'both',handmade(230,140,gCell,gLead,'both'),140,8640);
  A.ok(await isReady(g));await key(g,'check');
  A.equal(await f(g,'result').getAttribute('data-passed'),'true');A.equal(await f(g,'result').getAttribute('data-modality'),'audio');
  await lock(g,'continue');A.ok(!await isReady(g));await g.close();
  const v=await open(true);A.ok(await f(v,'canvas').isHidden());A.ok(await f(v,'fallback').isVisible());
  A.ok(await f(v,'commit').evaluate(e=>e.getBoundingClientRect().height>=44));
  await v.locator('[data-study=transfer]').click();
  A.deepEqual(await row(v),[null,null,null,null]);A.match(await f(v,'summary').innerText(),/固定音型.*休/);
  await f(v,'visual-only').check();await lock(v,'lock');
  for(const [i,n] of [0,0,0,8].entries())await set(v,i,n);
  async function visualPass(p,skip=false){
   await p.evaluate(skip=>{
    const actual=performance.now.bind(performance),raf=requestAnimationFrame.bind(window);
    let elapsed=100000;
    performance.now=()=>elapsed;
    window.requestAnimationFrame=fn=>raf(()=>{elapsed+=skip?7500:115;fn(elapsed);});
    window.__restorePhase=()=>{performance.now=actual;window.requestAnimationFrame=raf;};
   },skip);
   await key(p,'play-both');await finish(p);await p.evaluate(()=>__restorePhase());
  }
  await visualPass(v);A.ok(await isReady(v));await key(v,'check');
  A.equal(await f(v,'result').getAttribute('data-passed'),'false');
  A.deepEqual((await f(v,'result').locator('li').allTextContents()).map(s=>s.endsWith('：符合')),[true,false,true,true,true]);
  for(const [i,n] of [0,0,4,8].entries())await set(v,i,n);
  A.ok(!await isReady(v));await visualPass(v,true);A.ok(!await isReady(v));
  await visualPass(v);A.ok(await isReady(v));await key(v,'check');
  A.equal(await f(v,'result').getAttribute('data-passed'),'true');A.equal(await f(v,'result').getAttribute('data-modality'),'visual');
  A.deepEqual(await v.evaluate(()=>__phaseWalkQA.starts),[]);await v.close();
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),trustedTouch:1,guideActualBothAndReference:true,sameEndpointLeapRejected:true,alternateTransferPassed:true,skippedVisualRejected:true,physicalVerified:false}));
 }finally{await b?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
