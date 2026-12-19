'use strict';
const A=require('node:assert/strict'),pw=require('playwright');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||7081);
const origin='http://127.0.0.1:'+port;
(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<125;i++){if(await fetch(origin).then(r=>r.ok).catch(()=>false))break;
   if(i===124)throw Error('server not ready');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const errors=[],outside=[];
  async function open(denied){
   const p=await b.newPage({viewport:{width:320,height:650},hasTouch:true,reducedMotion:'reduce',...(denied?{forcedColors:'active'}:{})});
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();outside.push(r.request().url());return r.abort();});
   await p.addInitScript(denied=>{
    const q=window.__sos={starts:[],ends:[],touch:0},map=new WeakMap();
    if(denied){HTMLCanvasElement.prototype.getContext=()=>null;window.AudioContext=window.webkitAudioContext=undefined;return;}
    const s=OscillatorNode.prototype.start,t=OscillatorNode.prototype.stop;
    OscillatorNode.prototype.start=function(at=0,...v){
     map.set(this,q.starts.length);q.starts.push({at,hz:this.frequency.value});return s.call(this,at,...v);
    };
    OscillatorNode.prototype.stop=function(...v){if(v.length)q.ends[map.get(this)]=v[0];return t.apply(this,v);};
    document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='sos-canvas')q.touch++;},true);
   },denied);
   await p.goto(origin+'/sostenuto-select-studio.html');
   await p.waitForFunction(()=>document.getElementById('sos-mode-note').textContent.includes('4/4'));
   A.ok(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
   return p;
  }
  const f=(p,n)=>p.locator('#sos-'+n),key=(p,n)=>f(p,n).press('Enter');
  const p=await open(false);
  A.equal(await p.evaluate(()=>__sos.starts.length),0);A.ok(await f(p,'check').isDisabled());
  A.ok(await f(p,'canvas').isVisible());
  const target=await p.evaluate(async()=>{
   const {projectSostenutoStudio}=await import('/src/sostenuto-select-studio-scene.js');
   const {getStudy,emptyDraft}=await import('/src/sostenuto-select-studio-model.js');
   const c=document.getElementById('sos-canvas'),r=c.getBoundingClientRect();
   return projectSostenutoStudio(Math.round(r.width),Math.round(r.height),getStudy('guide'),
    {selectedTick:0,draft:emptyDraft('guide')}).targets.find(x=>x.kind==='tick'&&x.value===2);
  });
  A.ok(target&&target.w>=44&&target.h>=44);
  await f(p,'canvas').tap({position:{x:target.x,y:target.y}});
  A.equal(await f(p,'tick').inputValue(),'2');A.equal(await p.evaluate(()=>__sos.touch),1);
  A.match(await f(p,'snapshot').textContent(),/先写入踏板/);
  await f(p,'pedal').selectOption('center');await key(p,'commit-pedal');await key(p,'down');
  A.match(await f(p,'snapshot').textContent(),/第 2 格.*C3/);
  A.match(await f(p,'ledger').textContent(),/完整播放.*预计止音/);
  await f(p,'tick').selectOption('11');await key(p,'lift');
  A.ok(await f(p,'check').isDisabled());A.equal(await p.evaluate(()=>__sos.starts.length),0);
  const spans=[[[0,1980],[1080,1260],[1440,1620],[1800,1980],[2340,2700]],
   [[0,1980],[1080,1980],[1440,1980],[1800,1980],[2340,2700]]];
  function noteTimes(use,native){
   const base=native[0].at;
   A.equal(native.length,10);
   for(const [i,n] of [48,67,69,64,72].entries()){
    const [at,end]=use[i];const [root,partial]=native.slice(i*2,i*2+2);
    A.ok(Math.abs(root.hz-440*2**((n-69)/12))<.001);
    A.ok(Math.abs(partial.hz-3*root.hz)<.001);
    for(const atom of [root,partial]){
     A.equal(Math.round((atom.at-base)*1000),at);
     A.equal(Math.round((atom.end-base)*1000),end);
    }
   }
  }
  async function full(mode,expected){
   const before=await p.evaluate(()=>__sos.starts.length);
   await key(p,'play-'+mode);
   await p.waitForFunction(n=>__sos.starts.length===n,before+10);
   const result=await p.evaluate(i=>__sos.starts.slice(i).map((s,k)=>({...s,end:__sos.ends[i+k]})),before);
   noteTimes(expected,result);
   await p.waitForFunction(()=>document.getElementById('sos-stop').disabled,null,{timeout:12000});
  }
  await full('right',spans[1]);A.ok(await f(p,'check').isDisabled());
  A.match(await f(p,'ledger').textContent(),/刚完成的比较：右踏板/);
  await full('draft',spans[0]);A.ok(!(await f(p,'check').isDisabled()));
  await key(p,'check');A.equal(await f(p,'result').getAttribute('data-passed'),'true');
  A.equal(await f(p,'result').getAttribute('data-modality'),'audio');
  // Keep physical timing but change the committed pedal; old evidence invalid.
  await f(p,'pedal').selectOption('right');await key(p,'commit-pedal');A.ok(await f(p,'check').isDisabled());
  await full('draft',spans[1]);await key(p,'check');
  A.equal(await f(p,'result').getAttribute('data-passed'),'false');
  A.match(await f(p,'result').textContent(),/后到高音保持原本短奏：需修订/);

  const q=await open(true);A.ok(await f(q,'canvas').isHidden());A.ok(await f(q,'fallback').isVisible());
  A.ok(await f(q,'down').evaluate(e=>e.getBoundingClientRect().height>=44));
  await q.locator('[data-study="transfer"]').press('Enter');
  A.match(await f(q,'mode-note').textContent(),/6\/8/);await f(q,'visual-only').check();
  await f(q,'pedal').selectOption('center');await key(q,'commit-pedal');
  await f(q,'tick').selectOption('3');await key(q,'down');A.match(await f(q,'snapshot').textContent(),/C5/);
  await f(q,'tick').selectOption('14');await key(q,'lift');
  await key(q,'play-draft');
  await q.waitForFunction(()=>!document.getElementById('sos-check').disabled,null,{timeout:13000});
  await key(q,'check');A.equal(await f(q,'result').getAttribute('data-passed'),'false');
  await f(q,'tick').selectOption('4');await key(q,'down');A.doesNotMatch(await f(q,'snapshot').textContent(),/C5/);
  A.match(await f(q,'snapshot').textContent(),/A2.*E3/);
  await key(q,'play-draft');
  await q.waitForFunction(()=>!document.getElementById('sos-check').disabled,null,{timeout:13000});
  await key(q,'check');A.equal(await f(q,'result').getAttribute('data-passed'),'true');
  A.equal(await f(q,'result').getAttribute('data-modality'),'visual');
  A.equal(await q.evaluate(()=>__sos.starts.length),0);
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),actualProjectedTouch:true,partialSnapshot:true,rightComparisonNotGraded:true,
   committedRightRejected:true,staticGuideNativeNoteTimes:spans,heldOutVisualOnly:true,holdoutEquality:true,hardwareVerified:false}));
 }finally{await b?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
