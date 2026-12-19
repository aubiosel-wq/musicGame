'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||7270),host='http://127.0.0.1:'+port,engine=process.env.QA_BROWSER||'chromium';
const f=(p,n)=>p.locator('#sva-'+n),key=(p,n)=>f(p,n).press('Enter');
(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<125;i++){if(await fetch(host).then(r=>r.ok).catch(()=>false))break;if(i===124)throw Error('server not ready');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const errors=[],outside=[];
  async function open(native){
   const p=await b.newPage({viewport:{width:320,height:660},hasTouch:true,reducedMotion:'reduce',...(native?{forcedColors:'active'}:{})});
   p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',r=>{if(r.request().url().startsWith(host+'/'))return r.continue();outside.push(r.request().url());return r.abort();});
   await p.addInitScript(native=>{
    const q=window.__svaQA={starts:[],touch:0};
    document.addEventListener('touchstart',e=>{if(e.isTrusted&&e.target.id==='sva-canvas')q.touch++;},true);
    if(native){HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=window.webkitAudioContext=undefined;return;}
    const base=OscillatorNode.prototype.start;
    OscillatorNode.prototype.start=function(at=0,...xs){q.starts.push({at,hz:this.frequency.value,type:this.type});return base.call(this,at,...xs);};
   },native);
   await p.goto(host+'/spectral-voicing-studio.html');
   await p.waitForFunction(()=>document.querySelectorAll('#sva-draft [data-voice]').length===4);
   A.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
   return p;
  }
  const trace=p=>p.evaluate(()=>__svaQA.starts);
  const resetTrace=p=>p.evaluate(()=>__svaQA.starts=[]);
  const ready=p=>f(p,'check').isEnabled();
  const done=p=>p.waitForFunction(()=>document.querySelector('#sva-stop').disabled,null,{timeout:8500});
  const rows=p=>f(p,'draft').locator('[data-voice]').evaluateAll(es=>es.map(e=>['partial','midi','cents'].map(k=>e.dataset[k]===undefined?null:Number(e.dataset[k]))));
  async function set(p,index,h,m,c){
   await f(p,'voice').selectOption(String(index));await f(p,'partial').selectOption(String(h));await f(p,'pitch').selectOption(String(m));await f(p,'cents').selectOption(String(c));
   if(await f(p,'commit').isEnabled())await key(p,'commit');
  }
  async function expectResult(p,out,mode,flags){
   A.ok(await ready(p));await key(p,'check');
   A.equal(await f(p,'result').getAttribute('data-passed'),String(out));A.equal(await f(p,'result').getAttribute('data-modality'),mode);
   if(flags)A.deepEqual((await f(p,'result').locator('li').allTextContents()).map(t=>t.endsWith('：符合')),flags);
  }
  const g=await open(false);
  A.deepEqual(await trace(g),[]);A.ok(!await ready(g));
  const tap=await g.evaluate(async()=>{
   const a=await import('/src/spectral-voicing-studio-scene.js'),m=await import('/src/spectral-voicing-studio-model.js');
   const r=document.querySelector('#sva-canvas').getBoundingClientRect();
   return a.projectSpectralVoicingStudio(Math.round(r.width),Math.round(r.height),m.getStudy('guide'),{selectedVoice:0,draft:m.emptyDraft('guide')}).targets.find(t=>t.kind==='voice'&&t.value===3);
  });
  A.ok(tap&&tap.w>=44&&tap.h>=44,JSON.stringify(tap));
  await f(g,'canvas').tap({position:{x:tap.x,y:tap.y}});
  A.equal(await f(g,'voice').inputValue(),'3');A.equal(await g.evaluate(()=>__svaQA.touch),1);
  await key(g,'cents-down');A.equal(await f(g,'cents').inputValue(),'-1');
  await key(g,'cents-up');A.equal(await f(g,'cents').inputValue(),'0');A.deepEqual(await rows(g),Array.from({length:4},()=>[null,null,null]));
  for(const [i,entry] of [[4,60,0],[5,64,-14],[6,67,2],[7,70,0]].entries())await set(g,i,...entry);
  await f(g,'voice').selectOption('3');await key(g,'compare');await g.waitForFunction(()=>__svaQA.starts.length===2);
  const together=await trace(g);
  A.equal(together[0].at,together[1].at);A.ok(Math.abs(Math.abs(together[1].hz-together[0].hz)-8.319)<.002);
  A.ok(together.every(e=>e.type==='sine'));await key(g,'stop');A.ok(!await ready(g));
  await resetTrace(g);await key(g,'play-reference');
  await g.waitForFunction(()=>document.querySelector('#sva-playhead').textContent.includes('分音'));
  A.doesNotMatch(await f(g,'playhead').textContent(),/Hz|音分|B♭/);
  await done(g);A.ok(!await ready(g));
  const ref=await trace(g);A.equal(ref.length,4);
  A.deepEqual(ref.map(e=>Math.round((e.at-ref[0].at)*1000)),[0,160,320,480]);
  await resetTrace(g);await key(g,'play-draft');await done(g);await expectResult(g,false,'audio',[true,true,false,false]);
  A.equal((await trace(g)).length,4);
  await set(g,3,7,70,-31);A.ok(!await ready(g));await key(g,'play-draft');await done(g);await expectResult(g,true,'audio');
  await g.close();
  const v=await open(true);
  A.ok(await f(v,'canvas').isHidden());A.ok(await f(v,'fallback').isVisible());
  await v.locator('[data-study=transfer]').click();await f(v,'visual-only').check();
  A.deepEqual(await rows(v),Array.from({length:4},()=>[null,null,null]));
  for(const [i,entry] of [[7,79,-31],[4,69,0],[6,76,2],[5,73,-14]].entries())await set(v,i,...entry);
  async function silent(scope,skip=false){
   await v.evaluate(skip=>{
    const now=performance.now.bind(performance),raf=requestAnimationFrame.bind(window);let ms=90000;
    performance.now=()=>ms;window.requestAnimationFrame=fn=>raf(()=>{ms+=skip?5600:120;fn(ms);});
    window.__restoreSVA=()=>{performance.now=now;window.requestAnimationFrame=raf;};
   },skip);
   await key(v,'play-'+scope);await done(v);await v.evaluate(()=>__restoreSVA());
  }
  await silent('reference');await silent('draft',true);A.ok(!await ready(v),'a missed active schedule must not qualify');
  await silent('draft');await expectResult(v,true,'visual');A.deepEqual(await trace(v),[]);await v.close();
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),trustedTouch:1,ETSeventhRejected:true,monoCompare:true,
   currentDraftAndReferenceRequired:true,heldOutVisualOnly:true,skippedVisualRejected:true,physicalVerified:false}));
 }finally{await b?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
