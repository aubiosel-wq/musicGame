'use strict';
const A=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const root=resolve(__dirname,'..'),port=Number(process.env.QA_PORT||7474),host='http://127.0.0.1:'+port,engine=process.env.QA_BROWSER||'chromium';
const q=(p,s)=>p.locator('#pws-'+s),key=(p,s)=>q(p,s).press('Enter'),enable=(p,s)=>q(p,s).isEnabled();
const entries=(p,which)=>q(p,which).locator('[data-checkpoint]').evaluateAll(es=>es.map(e=>e.dataset.lead===undefined?null:Number(e.dataset.lead)));
const rows=p=>q(p,'compare-rows').locator('[data-checkpoint]').evaluateAll(es=>es.map(e=>['checkpoint','baselineLead','currentLead','baselineMs','currentMs','deltaMs'].map(k=>e.dataset[k]===undefined?null:Number(e.dataset[k]))));
const rowText=(p,i)=>q(p,'compare-rows').locator('[data-checkpoint="'+i+'"]').innerText();
const focus=p=>p.evaluate(()=>document.activeElement.id);
const noPin=async(p)=>{
 A.ok(!await enable(p,'baseline-release'));A.ok(await q(p,'compare').isHidden());A.deepEqual(await rows(p),[]);
};
const fresh=async(p)=>{
 await p.waitForFunction(()=>document.querySelectorAll('#pws-draft [data-checkpoint]').length===4);
 A.equal(await p.evaluate(()=>document.documentElement.scrollWidth===innerWidth),true);
 A.ok(!await enable(p,'check'));A.ok(!await enable(p,'baseline-pin'));await noPin(p);
};
const set=async(p,i,n)=>{
 await q(p,'checkpoint').selectOption(String(i));await q(p,'lead').selectOption(String(n));
 if(await enable(p,'commit'))await key(p,'commit');
};
const tail=async(p,ending)=>{
 await q(p,'finish').selectOption(ending);
 if(await enable(p,'commit-finish'))await key(p,'commit-finish');
};
const begin=async(p,which='both')=>{
 await key(p,'play-'+which);
 A.ok(await enable(p,'stop'),'explicit transport started');
 A.ok(!await enable(p,'baseline-pin'),'active transport cannot freshly pin');
};
const clock=async(p,values)=>{
 await p.evaluate(async values=>{
  const qa=window.__phaseQA,initial=qa.now;
  for(const ms of values){qa.now=initial+ms;await new Promise(r=>requestAnimationFrame(r));}
 },values);
};
const complete=async(p,study='guide',skip=false)=>{
 // The bounded center of each signed cycle belongs to both tracks for all
 // these plans. Only the visual transport's test clock is advanced.
 const period=study==='guide'?1380:1275, origin=study==='guide'?140:180;
 await begin(p);await clock(p,skip?[9200]:[...Array.from({length:6},(_,i)=>[origin+i*period+40,origin+i*period+310]).flat(),9200]);
 await p.waitForFunction(()=>document.querySelector('#pws-stop').disabled);
};
const verdict=async(p,passed)=>{
 A.ok(await enable(p,'check'));
 await key(p,'check');
 A.equal(await q(p,'result').getAttribute('data-passed'),String(passed));
 A.ok(await q(p,'result').locator('h3:focus').count(),'a new Check still focuses the actual verdict');
 A.equal(await q(p,'result').getAttribute('data-modality'),'visual');
};
const fingerHeight=async(p,n)=>A.ok(await q(p,n).evaluate(e=>e.getBoundingClientRect().height>=44),n+' should keep the 44px control');
const evidence=async p=>({
 draft:await entries(p,'draft'),result:await q(p,'result').getAttribute('data-passed'),
 modality:await q(p,'result').getAttribute('data-modality'),check:await enable(p,'check'),
 proof:await q(p,'play-proof').innerText()
});
(async()=>{
 const srv=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'ignore'});let b;
 try{
  for(let i=0;i<125;i++){if(await fetch(host).then(r=>r.ok).catch(()=>false))break;if(i===124)throw Error('test server unavailable');await new Promise(r=>setTimeout(r,50));}
  b=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']}:{});
  const errors=[],outside=[];
  async function open(native){
   const p=await b.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce',...(native?{forcedColors:'active'}:{})});
   p.on('pageerror',e=>errors.push(e.message));
   await p.route('**/*',r=>r.request().url().startsWith(host+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
   await p.addInitScript(native=>{
    const qa=window.__phaseQA={now:100000,ops:[],audio:0,baselineTouch:0};
    performance.now=()=>qa.now;
    if(native)HTMLCanvasElement.prototype.getContext=()=>null;
    for(const op of ['setItem','removeItem','clear']){
     const method=Storage.prototype[op];
     Storage.prototype[op]=function(...args){qa.ops.push(op);return method.apply(this,args);};
    }
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(Audio){
     const mk=Audio.prototype.createOscillator;
     Audio.prototype.createOscillator=function(...args){qa.audio++;return mk.apply(this,args);};
    }
    document.addEventListener('touchstart',e=>{if(e.isTrusted&&e.target.closest('#pws-baseline-release'))qa.baselineTouch++;},true);
   },native);
   await p.goto(host+'/phase-walk-studio.html');
   await fresh(p);await q(p,'visual-only').check();
   return p;
  }
  const g=await open(false);
  A.ok(await q(g,'canvas').isVisible());
  for(const n of ['baseline-pin','baseline-release'])await fingerHeight(g,n);
  await set(g,3,4);
  const jump=[0,0,0,4],walk=[0,0,2,4];
  const initial=[[0,0,0,1520,1520,0],[1,0,0,2900,2900,0],[2,0,0,4280,4280,0],[3,4,4,5430,5430,0]];
  const edited=initial.map(x=>x[0]===2?[2,0,2,4280,4165,-115]:x);
  A.deepEqual(await entries(g,'draft'),jump);
  await complete(g);
  A.ok(await enable(g,'check'));A.ok(!await enable(g,'baseline-pin'),'hearing/viewing is not a submitted check');await noPin(g);
  await verdict(g,false);A.ok(await enable(g,'baseline-pin'));
  const wrong=await evidence(g);await key(g,'baseline-pin');
  A.equal(await focus(g),'pws-baseline-title','keyboard pin hands off focus to persistent heading');
  A.deepEqual(await evidence(g),wrong,'pinning a rejected but checked draft cannot mutate the draft, grade or proof');
  A.deepEqual(await rows(g),initial);
  A.match(await rowText(g,3),/着陆.*5430.*5430.*不变/);
  await q(g,'checkpoint').selectOption('2');await q(g,'lead').selectOption('2');
  A.deepEqual(await rows(g),initial,'preselection must not appear as current authored work');
  await key(g,'clear');
  A.deepEqual((await rows(g))[2],[2,0,null,4280,null,null]);
  A.match(await rowText(g,2),/未写.*不可比较/);
  await set(g,2,2);A.deepEqual(await rows(g),edited);A.deepEqual(await entries(g,'draft'),walk);
  A.match(await rowText(g,2),/4280.*4165.*提前\s*115/);
  A.ok(!await enable(g,'check'));A.ok(!await enable(g,'baseline-pin'));A.ok(await q(g,'result').isHidden());
  await complete(g,'guide',true);
  A.ok(!await enable(g,'check'),'retained baseline cannot fill missing new-cycle coverage');
  await complete(g);await verdict(g,true);
  A.deepEqual(await rows(g),edited,'checking revised draft must not replace frozen old one');
  A.ok(await enable(g,'baseline-pin'),'checked passing revision can be retained explicitly');
  const checked=await evidence(g);
  await q(g,'baseline-release').tap();
  A.equal(await g.evaluate(()=>__phaseQA.baselineTouch),1);await noPin(g);
  A.deepEqual(await evidence(g),checked,'touch release must not clear the current checked result or receipt');
  await key(g,'baseline-pin');A.deepEqual((await rows(g))[2],[2,2,2,4165,4165,0]);
  await begin(g,'reference');await clock(g,[450]);
  A.ok(await enable(g,'baseline-release'));
  const beforeRelease=await q(g,'playhead').innerText();
  await key(g,'baseline-release');await noPin(g);
  A.equal(await focus(g),'pws-baseline-title','release moves focus only if it owned focus');
  A.ok(await enable(g,'stop'),'releasing a comparison cannot stop an existing presentation');
  await clock(g,[1500]);
  A.notEqual(await q(g,'playhead').innerText(),beforeRelease,'same active reference transport still advances');
  await key(g,'stop');
  A.deepEqual(await evidence(g),checked,'release during single-track playback still retains current proof and verdict');
  await key(g,'baseline-pin');await key(g,'reset');await fresh(g);
  A.deepEqual(await entries(g,'draft'),[0,0,0,0]);
  A.deepEqual(await g.evaluate(()=>[__phaseQA.audio,__phaseQA.ops]),[0,[]]);
  await g.close();

  const h=await open(true);
  A.ok(await q(h,'canvas').isHidden());A.ok(await q(h,'fallback').isVisible());
  await h.locator('[data-study=transfer]').press('Enter');
  A.deepEqual(await entries(h,'draft'),[null,null,null,null]);await noPin(h);
  for(const [i,n] of [0,0,0,8].entries())await set(h,i,n);
  await tail(h,'lock');await complete(h,'transfer');await verdict(h,false);await key(h,'baseline-pin');
  const held=[[0,0,0,1455,1455,0],[1,0,0,2730,2730,0],[2,0,4,4005,3750,-255],[3,8,8,4770,4770,0]];
  await set(h,2,4);A.deepEqual(await rows(h),held);
  A.match(await rowText(h,2),/4005.*3750.*提前\s*255/);
  await tail(h,'continue');A.deepEqual(await rows(h),held,'finish choice must not falsely change any of the four calculated earlier boundaries');
  await complete(h,'transfer');await verdict(h,false);
  A.match((await q(h,'result').locator('li').allTextContents())[3],/需调整/);
  await tail(h,'lock');A.deepEqual(await rows(h),held);
  await complete(h,'transfer');await verdict(h,true);A.deepEqual(await rows(h),held);
  await h.locator('[data-study=guide]').press('Enter');await fresh(h);
  await h.locator('[data-study=transfer]').press('Enter');await fresh(h);
  A.deepEqual(await entries(h,'draft'),[null,null,null,null]);
  for(const [i,n] of [0,0,4,8].entries())await set(h,i,n);
  await tail(h,'lock');await complete(h,'transfer');await verdict(h,true);await key(h,'baseline-pin');
  A.deepEqual((await rows(h))[2],[2,4,4,3750,3750,0]);
  A.deepEqual(await h.evaluate(()=>[__phaseQA.audio,__phaseQA.ops]),[0,[]]);
  await h.reload();await fresh(h);
  A.deepEqual(await entries(h,'draft'),[0,0,0,0]);
  await h.close();
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  console.log(JSON.stringify({engine,version:b.version(),guideDelta:-115,transferDelta:-255,guideEndpoint:5430,transferEndpoint:4770,independentCurrentLatch:true,deniedCanvas:true,trustedTouchRelease:true,releaseKeepsActiveTransport:true,resetAndCaseAndReloadClear:true,noStorageWrites:true,physicalVerified:false}));
 }finally{await b?.close();if(srv.exitCode===null){srv.kill();await once(srv,'exit');}}
})().catch(e=>{console.error(e);process.exitCode=1;});
