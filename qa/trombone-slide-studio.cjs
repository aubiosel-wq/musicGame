'use strict';
const A=require('node:assert/strict'),pw=require('playwright');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||7110),origin='http://127.0.0.1:'+port;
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
    const q=window.__slide={notes:[],touch:0};
    if(native){HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=window.webkitAudioContext=undefined;return;}
    const s=OscillatorNode.prototype.start;
    OscillatorNode.prototype.start=function(at=0,...rest){q.notes.push(at);return s.call(this,at,...rest);};
    document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='tst-canvas')q.touch++;},true);
   },native);
   await p.goto(origin+'/trombone-slide-studio.html');
   await p.waitForFunction(()=>document.querySelectorAll('#tst-draft [data-endpoint]').length===2);
   A.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
   return p;
  }
  const f=(p,n)=>p.locator('#tst-'+n),key=(p,n)=>f(p,n).press('Enter'),check=p=>f(p,'check').isEnabled();
  const notes=p=>p.evaluate(()=>__slide.notes);
  const finish=p=>p.waitForFunction(()=>document.querySelector('#tst-stop').disabled,null,{timeout:5000});
  const draft=p=>f(p,'draft').locator('[data-endpoint]').evaluateAll(es=>es.map(e=>[e.dataset.position??null,e.dataset.partial??null]));
  const set=async(p,i,x,y)=>{
   await f(p,'endpoint').selectOption(String(i));await f(p,'position').selectOption(String(x));await f(p,'partial').selectOption(String(y));
   if(await f(p,'commit').isEnabled())await key(p,'commit');
  };
  const claim=async(p,n)=>{
   await f(p,'claim').selectOption(String(n));if(await f(p,'commit-claim').isEnabled())await key(p,'commit-claim');
  };
  const result=async(p,passed,mode)=>{
   await key(p,'check');A.equal(await f(p,'result').getAttribute('data-passed'),String(passed));
   A.equal(await f(p,'result').getAttribute('data-modality'),mode);
  };
  const g=await open(false);
  A.deepEqual(await notes(g),[]);A.ok(!await check(g));
  for(const [kind,value] of [['position',1],['partial',3]]){
   const pos=await g.evaluate(async([kind,value])=>{
    const {projectTromboneSlideTheatre}=await import('/src/trombone-slide-studio-scene.js');
    const {getStudy,emptyDraft}=await import('/src/trombone-slide-studio-model.js');
    const r=document.getElementById('tst-canvas').getBoundingClientRect();
    return projectTromboneSlideTheatre(Math.round(r.width),Math.round(r.height),getStudy('guide'),
      {selectedEndpoint:0,selectedPosition:null,selectedPartial:null,draft:emptyDraft('guide')}).targets.find(t=>t.kind===kind&&t.value===value);
   },[kind,value]);
   A.ok(pos&&pos.w>=44&&pos.h>=44,JSON.stringify(pos));await f(g,'canvas').tap({position:{x:pos.x,y:pos.y}});
  }
  A.equal(await g.evaluate(()=>__slide.touch),2);A.equal(await f(g,'position').inputValue(),'1');A.equal(await f(g,'partial').inputValue(),'3');
  A.deepEqual(await draft(g),[[null,null],[null,null]]);await key(g,'commit');
  await set(g,1,2,3);await claim(g,3);
  await g.locator('[data-study=guide]').click();A.deepEqual(await draft(g),[['1','3'],['2','3']]);
  await key(g,'play-reference');
  await g.waitForFunction(()=>document.querySelector('#tst-playhead').textContent.includes('F3'));
  const refText=await f(g,'playhead').textContent();A.ok(!/把位|分音/.test(refText));
  await finish(g);A.ok(!await check(g));
  const fixed=await notes(g);A.equal(fixed.length,2);A.equal(Math.round((fixed[1]-fixed[0])*1000),750);
  await key(g,'play-draft');
  await g.waitForFunction(()=>document.querySelector('#tst-playhead').textContent.includes('滑向'));
  await finish(g);A.ok(await check(g));await result(g,true,'audio');
  A.equal((await notes(g)).length,3);
  await set(g,0,6,4);await set(g,1,7,4);await claim(g,4);A.ok(!await check(g));
  await key(g,'play-draft');await finish(g);await result(g,true,'audio');A.equal((await notes(g)).length,4);
  await g.close();
  const v=await open(true);A.ok(await f(v,'canvas').isHidden());A.ok(await f(v,'fallback').isVisible());
  A.ok(await f(v,'commit').evaluate(e=>e.getBoundingClientRect().height>=44));
  await v.locator('[data-study=transfer]').click();await f(v,'visual-only').check();
  await set(v,0,6,4);await set(v,1,3,3);await claim(v,'partial-change');
  await key(v,'play-draft');await v.waitForFunction(()=>document.querySelector('#tst-playhead').textContent.includes('第 6 把位'));
  await v.waitForFunction(()=>document.querySelector('#tst-playhead').textContent.includes('之间无声'));
  await finish(v);await result(v,false,'visual');
  A.deepEqual((await f(v,'result').locator('li').allTextContents()).map(s=>s.endsWith('：符合')),[true,true,false,true]);
  await set(v,0,1,3);await claim(v,3);A.ok(!await check(v));
  await v.evaluate(()=>{
   const now=performance.now.bind(performance),raf=requestAnimationFrame.bind(window),cancel=cancelAnimationFrame.bind(window);
   let ms=90000,n=0;const timers=new Map();
   performance.now=()=>ms;
   window.requestAnimationFrame=cb=>{const i=++n;timers.set(i,setTimeout(()=>{timers.delete(i);ms+=n===1?1200:700;cb(ms);},0));return i;};
   window.cancelAnimationFrame=i=>{clearTimeout(timers.get(i));timers.delete(i);};
   window.__restoreSlide=()=>{performance.now=now;window.requestAnimationFrame=raf;window.cancelAnimationFrame=cancel;};
  });
  await key(v,'play-draft');await finish(v);A.ok(!await check(v));
  await v.evaluate(()=>__restoreSlide());
  await key(v,'play-draft');await v.waitForFunction(()=>document.querySelector('#tst-playhead').textContent.includes('滑向第 3'));
  await finish(v);await result(v,true,'visual');
  A.deepEqual(await notes(v),[]);await v.close();
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),trustedTouch:2,referenceHasNoPhysicalAnswer:true,differentRouteSameGuideEndpoints:true,heldOutSplitRejected:true,skippedVisualRejected:true,physicalVerified:false}));
 }finally{await b?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
