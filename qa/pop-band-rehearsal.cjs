'use strict';
const A=require('node:assert/strict'),pw=require('playwright');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||7050);
const origin='http://127.0.0.1:'+port;
const contextSize={width:320,height:650};
(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<130;i++){if(await fetch(origin).then(r=>r.ok).catch(()=>false))break;
   if(i===129)throw Error('server not ready');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const errs=[],outside=[];
  async function open(denied){
   const p=await b.newPage({viewport:contextSize,hasTouch:true,reducedMotion:'reduce',...(denied?{forcedColors:'active'}:{})});
   p.on('pageerror',e=>errs.push(e.message));
   await p.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();outside.push(r.request().url());return r.abort();});
   await p.addInitScript(denied=>{
    window.__band={starts:[],stops:[],taps:0};
    if(denied){HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=window.webkitAudioContext=undefined;return;}
    const s=OscillatorNode.prototype.start,t=OscillatorNode.prototype.stop;
    OscillatorNode.prototype.start=function(at=0,...args){__band.starts.push([at,this.frequency.value,this.type]);return s.call(this,at,...args);};
    OscillatorNode.prototype.stop=function(...args){__band.stops.push(args[0]??null);return t.apply(this,args);};
    document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.target.id==='pbr-canvas'&&e.pointerType==='touch')__band.taps++;},true);
   },denied);
   await p.goto(origin+'/pop-band-rehearsal.html');
   await p.waitForFunction(()=>document.getElementById('pbr-summary').textContent.includes('4/4'));
   A.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
   return p;
  }
  const f=(p,k)=>p.locator('#pbr-'+k);
  const p=await open(false);A.equal(await p.evaluate(()=>__band.starts.length),0);
  A.ok(await f(p,'check').isDisabled());A.ok(await f(p,'canvas').isVisible());
  const stations=await p.evaluate(async()=>{
   const {projectPopBandRehearsal}=await import('/src/pop-band-rehearsal-scene.js');
   const {getStudy,startingDraft,auditionPlan}=await import('/src/pop-band-rehearsal-model.js');
   const subject=getStudy('guide'),r=document.getElementById('pbr-canvas').getBoundingClientRect();
   const d=startingDraft('guide');
   const scene=projectPopBandRehearsal(Math.round(r.width),Math.round(r.height),subject,{activeStation:'bass',plan:auditionPlan('guide',d,'mix')});
   return scene.targets.filter(t=>t.kind==='station').map(({x,y,w,h,place,value})=>({x,y,w,h,place,value}));
  });
  const mark=stations.find(t=>t.value==='keys'&&t.place==='world')??stations.find(t=>t.value==='keys');
  A.ok(mark&&mark.w>=44&&mark.h>=44);
  await f(p,'canvas').tap({position:{x:mark.x,y:mark.y}});
  A.equal(await f(p,'station').inputValue(),'keys');A.equal(await p.evaluate(()=>__band.taps),1);
  A.equal(await p.evaluate(()=>__band.starts.length),0);
  async function edit(p,field,v){
   if(await f(p,'field').inputValue()!==field)await f(p,'field').selectOption(field);
   const options=await f(p,'value').locator('option').evaluateAll(es=>es.map(x=>x.value));
   A.ok(options.includes(String(v)),field+': '+options.join(','));
   if(await f(p,'value').inputValue()===String(v)&&await f(p,'commit').isDisabled())return;
   await f(p,'value').selectOption(String(v));
   if(!(await f(p,'commit').isDisabled()))await f(p,'commit').press('Enter');
  }
  const eventCount=()=>p.evaluate(()=>__band.starts.length);
  await f(p,'play-learner').press('Enter');await p.waitForFunction(()=>__band.starts.length===4);
  await f(p,'stop').press('Enter');A.ok(await f(p,'check').isDisabled());
  const diagnostic=await eventCount();
  await f(p,'play-full').press('Enter');
  await p.waitForFunction(n=>__band.starts.length===n,diagnostic+36);
  A.match(await f(p,'role-proof').textContent(),/键盘 12 个音/);
  await f(p,'stop').press('Enter');A.ok(await f(p,'check').isDisabled());
  await edit(p,'n0-duration',3);await edit(p,'n1-onset',10);await edit(p,'mode','shadow');
  const before=await eventCount();
  await f(p,'play-full').press('Enter');await p.waitForFunction(n=>__band.starts.length===n,before+40);
  const native=await p.evaluate(n=>__band.starts.slice(n),before);
  const originAt=native[0][0], pair=(m,offset)=>native.filter(x=>Math.abs(x[0]-originAt-offset/1000)<1e-7&&
    Math.abs(x[1]-440*2**((m-69)/12))<1e-3).map(x=>x[2]).sort();
  A.match(await f(p,'role-proof').textContent(),/同步 4 个音/);
  A.deepEqual(pair(43,2340),['sine','triangle']);A.deepEqual(pair(48,3240),['sine','triangle']);
  await p.waitForFunction(()=>!document.getElementById('pbr-check').disabled,null,{timeout:20000});
  await f(p,'check').press('Enter');
  A.equal(await f(p,'result').getAttribute('data-passed'),'false');
  A.match(await f(p,'result').textContent(),/目标段没有教师同步重叠：需修订/);
  A.match(await f(p,'result').textContent(),/两段低音的音高：符合/);
  await edit(p,'mode','demo');A.ok(await f(p,'result').isHidden());A.ok(await f(p,'check').isDisabled());
  const earlier=await eventCount();
  await f(p,'play-full').press('Enter');await p.waitForFunction(n=>__band.starts.length===n,earlier+38);
  const demo=await p.evaluate(n=>__band.starts.slice(n),earlier);
  for(const [m,time] of [[55,.36],[57,.90]]){
   A.ok(demo.some(e=>Math.abs(e[0]-demo[0][0]-time)<1e-7&&Math.abs(e[1]-440*2**((m-69)/12))<1e-3&&e[2]==='sine'));
  }
  await p.waitForFunction(()=>!document.getElementById('pbr-check').disabled,null,{timeout:20000});
  await f(p,'check').press('Enter');
  A.equal(await f(p,'result').getAttribute('data-passed'),'true');A.equal(await f(p,'result').getAttribute('data-modality'),'audio');

  const q=await open(true);
  A.ok(await f(q,'fallback').isVisible());A.ok(await f(q,'canvas').isHidden());
  A.ok(await f(q,'commit').evaluate(e=>e.getBoundingClientRect().height>=44));
  await q.locator('[data-study="transfer"]').press('Enter');A.match(await f(q,'summary').textContent(),/6\/8.*A 小三和弦、G 小三和弦/);
  await f(q,'visual-only').check();
  await edit(q,'n0-duration',2);await edit(q,'n1-onset',8);await edit(q,'mode','count-in');
  await f(q,'play-full').press('Enter');
  await q.waitForFunction(()=>!document.getElementById('pbr-check').disabled,null,{timeout:18000});
  await f(q,'check').press('Enter');
  A.equal(await f(q,'result').getAttribute('data-passed'),'true');A.equal(await f(q,'result').getAttribute('data-modality'),'visual');
  A.equal(await q.evaluate(()=>__band.starts.length),0);
  A.match(await f(q,'role-proof').textContent(),/低音 4 个音/);
  A.deepEqual(errs,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),projectedTouch:true,independentOnlyAfterFull:true,guideTeacherShadowRejected:true,
   actualDoubleVoices:pair(43,2340),actualPreDemoOnly:true,heldOutGrid:'6/8',fallbackWithoutAudio:true,hardwareVerified:false}));
 }finally{await b?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
