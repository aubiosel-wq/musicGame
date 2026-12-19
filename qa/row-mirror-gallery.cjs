'use strict';
const A=require('node:assert/strict'),pw=require('playwright');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||7100),origin='http://127.0.0.1:'+port;
(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<125;i++){if(await fetch(origin).then(r=>r.ok).catch(()=>false))break;if(i===124)throw Error('server not ready');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const errors=[],outside=[];
  async function open(native){
   const p=await b.newPage({viewport:{width:320,height:650},hasTouch:true,reducedMotion:'reduce',...(native?{forcedColors:'active'}:{})});
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();outside.push(r.request().url());return r.abort();});
   await p.addInitScript(native=>{
    const q=window.__row={notes:[],touch:0};
    if(native){HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=window.webkitAudioContext=undefined;return;}
    const s=OscillatorNode.prototype.start;
    OscillatorNode.prototype.start=function(at=0,...rest){q.notes.push({at,hz:this.frequency.value});return s.call(this,at,...rest);};
    document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='rmg-canvas')q.touch++;},true);
   },native);
   await p.goto(origin+'/row-mirror-gallery.html');
   await p.waitForFunction(()=>document.querySelectorAll('#rmg-source [data-pitch]').length===12);
   A.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
   return p;
  }
  const f=(p,n)=>p.locator('#rmg-'+n),key=(p,n)=>f(p,n).press('Enter'),check=p=>f(p,'check').isEnabled();
  const row=p=>f(p,'draft').locator('[data-slot]').evaluateAll(es=>es.map(e=>e.dataset.pitch===undefined?null:Number(e.dataset.pitch)));
  const set=async(p,index,n)=>{await f(p,'slot').selectOption(String(index));await f(p,'pitch').selectOption(String(n));if(await f(p,'commit').isEnabled())await key(p,'commit');};
  const notes=p=>p.evaluate(()=>__row.notes);
  const finish=p=>p.waitForFunction(()=>document.querySelector('#rmg-stop').disabled,null,{timeout:9000});
  const g=await open(false);
  A.deepEqual(await notes(g),[]);A.ok(!await check(g));
  for(const [kind,k] of [['pitch',0],['slot',7]]){
   const t=await g.evaluate(async([kind,k])=>{
    const {projectRowMirrorGallery}=await import('/src/row-mirror-gallery-scene.js');
    const {getStudy,emptyDraft}=await import('/src/row-mirror-gallery-model.js');
    const r=document.getElementById('rmg-canvas').getBoundingClientRect();
    return projectRowMirrorGallery(Math.round(r.width),Math.round(r.height),getStudy('guide'),
      {selectedSlot:0,selectedPitch:null,draft:emptyDraft('guide')}).targets.find(t=>t.kind===kind&&(kind==='pitch'?t.value:t.index)===k);
   },[kind,k]);
   A.ok(t&&t.w>=44&&t.h>=44,JSON.stringify(t));await f(g,'canvas').tap({position:{x:t.x,y:t.y}});
  }
  A.equal(await g.evaluate(()=>__row.touch),2);A.equal(await f(g,'pitch').inputValue(),'0');A.equal(await f(g,'slot').inputValue(),'7');
  A.deepEqual(await row(g),Array(12).fill(null));await f(g,'slot').selectOption('0');await key(g,'commit');
  await g.locator('[data-study=guide]').click();A.equal((await row(g))[0],0);
  await set(g,3,9);await set(g,11,3);
  await key(g,'play-draft');
  await g.waitForFunction(()=>__row.notes.length===3);
  const sparse=await notes(g);
  A.deepEqual(sparse.map(e=>Math.round((e.at-sparse[0].at)*1000)),[0,1080,3960]);await key(g,'stop');A.ok(!await check(g));
  const guide=[0,10,5,9,2,11,6,4,8,1,7,3];
  for(let i=0;i<12;i++)await set(g,i,guide[i]);
  await key(g,'play-source');await finish(g);A.ok(!await check(g));
  A.deepEqual(await row(g),guide);
  await key(g,'play-draft');await finish(g);A.ok(await check(g));await key(g,'check');
  A.equal(await f(g,'result').getAttribute('data-passed'),'true');A.equal(await f(g,'result').getAttribute('data-modality'),'audio');
  const home=(await notes(g)).slice(-12);
  await f(g,'register').selectOption('octave-up');A.ok(!await check(g));A.deepEqual(await row(g),guide);
  await key(g,'play-draft');await g.waitForFunction(()=>__row.notes.length===39);
  A.ok((await notes(g)).slice(-12).every((e,i)=>Math.abs(e.hz/home[i].hz-2)<.0001));await key(g,'stop');
  await g.close();
  const v=await open(true);A.ok(await f(v,'canvas').isHidden());A.ok(await f(v,'fallback').isVisible());
  A.ok(await f(v,'commit').evaluate(e=>e.getBoundingClientRect().height>=44));
  await v.locator('[data-study=transfer]').click();await f(v,'visual-only').check();
  const foil=[1,10,3,8,0,5,7,2,9,6,11,4],answer=[7,10,5,0,8,3,1,6,11,2,9,4];
  for(const [i,pc] of foil.entries())await set(v,i,pc);
  await key(v,'play-draft');await finish(v);A.ok(await check(v));await key(v,'check');
  A.equal(await f(v,'result').getAttribute('data-passed'),'false');
  A.deepEqual((await f(v,'result').locator('li').allTextContents()).map(s=>s.endsWith('：符合')),[true,false,true]);
  for(const [i,pc] of answer.entries())await set(v,i,pc);
  A.ok(!await check(v));
  await v.evaluate(()=>{
   const realNow=performance.now.bind(performance),realRaf=requestAnimationFrame.bind(window),realCancel=cancelAnimationFrame.bind(window);
   let step=0,ms=90000,id=0;const timers=new Map();
   performance.now=()=>ms;
   window.requestAnimationFrame=fn=>{const n=++id;timers.set(n,setTimeout(()=>{timers.delete(n);ms+=step++===0?3135:300;fn(ms);},0));return n;};
   window.cancelAnimationFrame=n=>{clearTimeout(timers.get(n));timers.delete(n);};
   window.__restoreRow=()=>{performance.now=realNow;window.requestAnimationFrame=realRaf;window.cancelAnimationFrame=realCancel;};
  });
  await key(v,'play-draft');await finish(v);A.ok(!await check(v),'skipped eight or more actual presentations must not count');
  await v.evaluate(()=>__restoreRow());
  await key(v,'play-draft');await finish(v);A.ok(await check(v));await key(v,'check');
  A.equal(await f(v,'result').getAttribute('data-passed'),'true');A.equal(await f(v,'result').getAttribute('data-modality'),'visual');
  A.deepEqual(await notes(v),[]);await v.close();
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),trustedTouch:2,sparseOnsetsMs:[0,1080,3960],guideAudio:true,transferAnchoredWrongOrderRejected:true,transferVisual:true,skippedFramesRejected:true,physicalVerified:false}));
 }finally{await b?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
