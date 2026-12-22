'use strict';
const a=require('node:assert/strict'),pw=require('playwright'),{spawn}=require('node:child_process'),{resolve}=require('node:path');
const cwd=resolve(__dirname,'..'),engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||49293),base='http://127.0.0.1:'+port;
const url=base+'/classroom-evidence-lab.html';
const q=(p,k)=>p.locator('#cel-'+k),select=(p,k,v)=>q(p,k).selectOption(String(v));
const act=(p,k,key=true)=>key?q(p,k).press('Enter'):q(p,k).click();
const active=p=>p.evaluate(()=>document.activeElement?.id);
const stores=p=>p.evaluate(()=>[localStorage,sessionStorage].map(s=>Object.keys(s).sort().map(k=>[k,s.getItem(k)])));
const audit=p=>p.evaluate(()=>window.celQA);
async function init(b,opts,mode){
 const p=await b.newPage(opts),errors=[];
 p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 await p.addInitScript(mode=>{
  const t=window.celQA={audio:0,media:0,touch:0,writes:[]},A=window.AudioContext||window.webkitAudioContext;
  if(A){
   class Count extends A{constructor(...args){super(...args);t.audio++;}}
   if(window.AudioContext)window.AudioContext=Count;
   if(window.webkitAudioContext)window.webkitAudioContext=Count;
  }
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(...args){t.media++;return play.apply(this,args);};
  for(const name of ['setItem','removeItem','clear']){
   const f=Storage.prototype[name];
   Storage.prototype[name]=function(...args){t.writes.push([name,...args.map(String)]);return f.apply(this,args);};
  }
  document.addEventListener('pointerdown',e=>{
   if(e.isTrusted&&e.pointerType==='touch'&&e.target?.id==='cel-canvas')t.touch++;
  },true);
  if(mode==='noCanvas'){
   const f=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='cel-canvas'?null:f.apply(this,args);};
  }
 },mode??'');
 a.equal((await p.goto(url)).status(),200);
 a.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
 await at(p,'observe');
 return {p,errors};
}
const routes={observe:['coach'],coach:['observe','check'],check:['coach']};
async function at(p,t){
 const panels=await Promise.all(Object.keys(routes).map(async key=>[key,await q(p,key+'-panel').isVisible()]));
 a.deepEqual(panels.filter(v=>v[1]).map(v=>v[0]),[t]);
 return t;
}
async function go(p,t,{selected=false}={}){
 if(!selected)await select(p,'station',t);
 await act(p,'go');await at(p,t);a.equal(await active(p),'cel-arrival');
}
async function noEffect(p,mark,touches,contexts=0){
 const t=await audit(p);
 a.equal(t.touch,touches);a.equal(t.media,0);a.equal(t.audio,contexts);a.deepEqual(t.writes,[]);
 a.deepEqual(await stores(p),mark);
}
const A='attack',H='sustain',S='silence';
const answers={guide:[S,A,H,A,H,S,A,A],transfer:[A,S,A,H,A,S,A,H]};
const oldGuide=[A,H,S,A,A,H,S,A];
const data=p=>q(p,'draft').evaluate(n=>({...n.dataset}));
async function hit(p,kind,value,{station='observe',viewpoint='desk'}={}){
 const c=q(p,'canvas');
 const state=await c.evaluate(async (n,{kind,value,station,viewpoint})=>{
  const {getStudy}=await import('/src/classroom-evidence-lab-model.js');
  const {projectClassroomEvidenceLab,hitClassroomEvidenceLab}=await import('/src/classroom-evidence-lab-scene.js');
  const projection=projectClassroomEvidenceLab(n.clientWidth,n.clientHeight,getStudy('guide'),{station,viewpoint,view:viewpoint,allowedStations:kind==='station'?['coach']:[]});
  const to=projection.targets.find(t=>t.kind===kind&&t.value===value);
  if(!projection.available||!to)throw Error('Unreachable 320px target '+kind+' '+value);
  const x=to.x+to.w/2,y=to.y+to.h/2;
  return {x:x+n.clientLeft,y:y+n.clientTop,w:to.w,h:to.h,found:hitClassroomEvidenceLab(projection,x,y)};
 },{kind,value,station,viewpoint});
 a.ok(state.w>=44&&state.h>=44);a.deepEqual(state.found,{kind,value});
 await c.tap({position:{x:state.x,y:state.y}});
}
async function evidence(p,tick,{selected=false}={}){
 const before=await data(p);
 if(!selected)await select(p,'evidence',tick);
 a.deepEqual(await data(p),before);
 await act(p,'write-evidence');a.equal((await data(p)).evidence,String(tick));
}
async function exercise(p,which){
 const before=await data(p);
 await select(p,'exercise',which);
 a.deepEqual(await data(p),before);
 await act(p,'write-exercise');a.equal((await data(p)).exercise,which);
}
async function response(p,tick,value){
 const before=await q(p,'draft').innerText();
 await select(p,'beat',tick);await select(p,'response',value);
 a.equal(await q(p,'draft').innerText(),before);
 if(await q(p,'write-response').isEnabled())await act(p,'write-response');
}
async function responses(p,pattern){
 for(const [i,value] of pattern.entries())await response(p,i,value);
}
async function check(p,yes,bad=[]){
 await act(p,'check');
 const result=q(p,'result');
 a.equal(await result.getAttribute('data-pass'),String(yes));a.equal(await active(p),'cel-result');
 for(const k of ['evidence','exercise','freshExact','independent']){
  const row=result.locator('[data-criterion='+k+']');
  a.equal(await row.getAttribute('data-ok',{timeout:3500}),String(!bad.includes(k)),k);
 }
}
async function choose(p,id,{assisted=false}={}){
 const b=p.locator('[data-cel-study='+id+']');await b.press('Enter');a.equal(await b.getAttribute('aria-pressed'),'true');
 await at(p,'observe');a.ok(await q(p,'worked').isHidden()&&await q(p,'result').isHidden());
 const draft=await data(p);
 a.equal(draft.evidence,'');a.equal(draft.exercise,'');a.equal(draft.assisted,String(assisted));
}
async function setUp(p,id,t,idExercise){
 await at(p,'observe');
 await evidence(p,t);await go(p,'coach');await exercise(p,idExercise??(id==='guide'?'attack':'release'));await go(p,'check');
}
async function playOnly(p,k){
 const before=await data(p);
 await act(p,k);
 await p.waitForFunction(()=>document.getElementById('cel-audio-status')?.dataset.state==='playing');
 a.deepEqual(await data(p),before);
 await act(p,'stop');
 a.equal(await q(p,'audio-status').getAttribute('data-state'),'stopped');
 a.deepEqual(await data(p),before);
}
(async()=>{
 const staticDir=process.env.QA_STATIC_DIR;
 const server=staticDir
  ?spawn('python3',['-m','http.server',String(port),'--bind','127.0.0.1','--directory',resolve(staticDir)],{cwd,stdio:'ignore'})
  :spawn(process.execPath,['server.mjs','--port',String(port)],{cwd,stdio:'ignore'});
 let b;
 try{
  for(let i=0;;i++){if((await fetch(base).catch(()=>null))?.ok)break;if(i>=145)throw Error('No local server');await new Promise(r=>setTimeout(r,45));}
  b=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...engine==='chromium'?{args:['--no-sandbox']}:{}});

  const {p,errors}=await init(b,{viewport:{width:320,height:568},hasTouch:true,deviceScaleFactor:2});
  const mark=await stores(p),empty=await data(p),arrival=await q(p,'arrival').innerText();
  a.equal(await p.locator('#cel-play-fresh').count(),0);
  a.match(await q(p,'diagnostic').innerText(),/6\s*[／/]\s*8/);
  await p.locator('[data-cel-view=desk]').press('Enter');
  await hit(p,'tick',1);
  a.equal(await q(p,'evidence').inputValue(),'1');a.deepEqual(await data(p),empty);
  a.equal(await q(p,'station').locator('option[value=coach]').count(),0);
  a.ok(await q(p,'go').isDisabled());await noEffect(p,mark,1);
  await playOnly(p,'play-printed');
  await evidence(p,1,{selected:true});const committed=await data(p);
  await hit(p,'station','coach');
  a.equal(await q(p,'station').inputValue(),'coach');a.equal(await q(p,'arrival').innerText(),arrival);
  a.deepEqual(await data(p),committed);await noEffect(p,mark,2,1);
  await go(p,'coach',{selected:true});
  await exercise(p,'carry');await playOnly(p,'play-exercise');
  await go(p,'check');await responses(p,answers.guide);await check(p,false,['exercise']);
  await go(p,'coach');await exercise(p,'attack');a.ok(await q(p,'result').isHidden());
  await go(p,'check');await check(p,true); // same fresh responses valid under corrected design.

  await responses(p,oldGuide);await check(p,false,['freshExact']);
  await responses(p,answers.guide);await check(p,true);

  await go(p,'coach');await go(p,'observe');await evidence(p,0);a.ok(await q(p,'result').isHidden());
  await go(p,'coach');await go(p,'check');await check(p,false,['evidence','exercise']);
  await go(p,'coach');await go(p,'observe');await evidence(p,5);
  await go(p,'coach');await go(p,'check');await check(p,true);

  // The worked trace is never an answer-fill operation. Correct typed marks
  // after seeing it are not independent, even after Reset on the same prompt.
  await response(p,0,H);await check(p,false,['freshExact']);
  const prior=await data(p);await act(p,'reveal');
  a.ok(await q(p,'worked').isVisible());
  const helped=await data(p);a.deepEqual({...helped,assisted:prior.assisted},prior);
  a.equal(helped.assisted,'true');
  await check(p,false,['freshExact','independent']);
  await response(p,0,S);await check(p,false,['independent']);
  await act(p,'reset');await at(p,'observe');a.ok(await q(p,'worked').isHidden());a.equal((await data(p)).assisted,'true');
  await setUp(p,'guide',1);await responses(p,answers.guide);await check(p,false,['independent']);
  await noEffect(p,mark,2,1);

  await choose(p,'transfer');
  a.match(await q(p,'diagnostic').innerText(),/6\s*[／/]\s*8/);
  await setUp(p,'transfer',2,'attack');await responses(p,answers.transfer);await check(p,false,['exercise']);
  await go(p,'coach');await exercise(p,'release');await go(p,'check');await check(p,true);

  await choose(p,'guide',{assisted:true});
  await setUp(p,'guide',5);await responses(p,answers.guide);await check(p,false,['independent']);
  await noEffect(p,mark,2,1);a.deepEqual(errors,[]);

  for(const mode of ['forced','noCanvas']){
   const {p:h,errors:issues}=await init(b,{viewport:{width:320,height:568},forcedColors:mode==='forced'?'active':'none',reducedMotion:'reduce'},mode);
   const saved=await stores(h),id=mode==='forced'?'guide':'transfer';
   await q(h,'fallback').waitFor({state:'visible'});a.ok(await q(h,'canvas').isHidden());
   if(id==='transfer')await choose(h,id);
   await setUp(h,id,id==='guide'?1:5);await responses(h,answers[id]);await check(h,true);
   await noEffect(h,saved,0);a.deepEqual(issues,[]);await h.close();
  }
  console.log(JSON.stringify({engine,version:b.version(),serve:staticDir?"static":"source",firstFoldWidth320:true,trustedTickAndStationSelection:true,
   sameAggregateDifferentLocalCauses:true,replayAndMismatchedRemedyRejected:true,independentPromptAndWorkedExampleSeparated:true,
   editsInvalidatePriorVerdict:true,assistanceCannotBeLaunderedByResetOrRevisit:true,transferDoesNotInheritSamePromptAssistance:true,
   nativeKeyboardForcedAndNoCanvas:true,zeroStoredAnalytics:true,physical:false}));
 }finally{if(b)await b.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});