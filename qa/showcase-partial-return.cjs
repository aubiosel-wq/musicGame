// Actual same-tab pause/resume. Other-room progress is fixture seeded, not a learner receipt.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),
 {once}=require('node:events'),{resolve}=require('node:path'),{pathToFileURL}=require('node:url');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5858),
 origin='http://127.0.0.1:'+port,root=process.env.QA_TREE||resolve(__dirname,'..');
const key='overtone-showcase-journey-v1',draftKey='overtone-showcase-tie-draft-v1';
const pin='41c678897d83415418021234',stale='6102f21b74d16ca816403344';
const room='tie-engraving'; const q=p=>k=>p.locator('#te-'+k);
const read=(p,k)=>p.evaluate(k=>JSON.parse(sessionStorage.getItem(k)),k);
const studio=(id,t=pin)=>origin+'/'+id+'.html?showcase='+t;
async function seed(p,done=[]){
 await p.goto(origin+'/showcase-journey.html');
 await p.evaluate(({key,pin,done})=>sessionStorage.setItem(key,JSON.stringify({token:pin,done})),{key,pin,done});
 await p.reload();
}
async function write(p,n){
 const r=q(p);await r('slot').selectOption(String(n.at));await r('length').selectOption(String(n.length));
 await r('tie').setChecked(n.tie);await r('write').press('Enter');
}
async function localPage(b,compact=false){
 const p=await b.newPage({viewport:compact?{width:320,height:600}:{width:1440,height:900},reducedMotion:'reduce',hasTouch:compact});
 p.setDefaultTimeout(7000);
 const errors=[],outside=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
 await p.addInitScript(()=>{
  const C=window.AudioContext||window.webkitAudioContext;
  const counter=(k)=>sessionStorage.setItem(k,String(1+Number(sessionStorage.getItem(k)||0)));
  if(C){
   const Probe=class extends C{
    createOscillator(){
     const o=super.createOscillator(),start=o.start.bind(o),stop=o.stop.bind(o);
     o.start=(...xs)=>{counter('fixture-showcase-start');return start(...xs);};
     o.stop=(...xs)=>{if(!xs.length)counter('fixture-showcase-stop');return stop(...xs);};
     return o;
    }
   };
   if(window.AudioContext)window.AudioContext=Probe;else window.webkitAudioContext=Probe;
  }
 });
 return {p,clean:()=>{A.deepEqual(errors,[]);A.deepEqual(outside,[]);}};
}
async function pause(p){
 const link=p.locator('#showcase-pause');
 await link.waitFor();A.match(await link.textContent(),/暂停.*返回/);
 A.equal(await p.locator('#showcase-return').count(),0);
 await link.press('Enter');await p.waitForURL('**/showcase-journey.html');
}
function played(p,k){return p.evaluate(k=>Number(sessionStorage.getItem('fixture-showcase-'+k)||0),k);}
async function sameStation(p,pattern){
 const a=p.locator('#sj-enter');A.match(await a.getAttribute('href'),pattern);await a.press('Enter');
}
async function tie(b,T){
 const {p,clean}=await localPage(b,true);
 try{
  await p.addInitScript(key=>{
   HTMLCanvasElement.prototype.getContext=()=>null;
   const store=Storage.prototype.setItem;
   Storage.prototype.setItem=function(k,v){
    if(k===key&&!window.__allowShowcaseAdvance&&JSON.parse(v).done.length===2)return;
    return store.call(this,k,v);
   };
  },key);
  await seed(p,['contour-relay']);await sameStation(p,/tie-engraving/);
  await p.waitForURL('**/tie-engraving.html?showcase='+pin);
  const r=q(p);
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  const guide=T.targetSegments(T.CASES[0]),transfer=T.targetSegments(T.CASES[1]);
  A.ok(guide.length>1&&transfer.length>1);
  await write(p,guide[0]);const d0=await read(p,draftKey);
  A.equal(d0.guideRows.length,1);A.deepEqual((await read(p,key)).done,['contour-relay']);
  await r('slot').selectOption(String(guide[1].at));await r('length').selectOption(String(guide[1].length));
  await r('tie').setChecked(guide[1].tie);
  A.deepEqual(await read(p,draftKey),d0,'uncommitted control choices are not drafts');
  await r('reference').press('Enter');
  await p.waitForFunction(()=>Number(sessionStorage.getItem('fixture-showcase-start')||0)>0,null,{timeout:3500});
  const n0=await played(p,'start'),s0=await played(p,'stop');
  await pause(p);
  A.ok(await played(p,'stop')>s0,'actual pause should stop the current graph');
  A.match(await p.locator('#sj-progress').textContent(),/1\s*\/\s*3/);
  await sameStation(p,/tie-engraving/);
  await r('score').locator('[data-slot="'+guide[0].at+'"]').waitFor();
  A.equal(await r('result').getAttribute('data-state'),null);
  A.equal(await played(p,'start'),n0,'draft restoration must stay quiet');
  await r('submit').press('Enter');A.equal(await r('result').getAttribute('data-state'),'retry');
  A.deepEqual((await read(p,key)).done,['contour-relay']);
  for(const n of guide.slice(1))await write(p,n);
  await r('submit').press('Enter');A.equal(await r('result').getAttribute('data-state'),'pass');
  await r('transfer').press('Enter');await write(p,transfer[0]);
  const beforePause=await read(p,draftKey);
  A.equal(beforePause.mode,'transfer');A.equal(beforePause.transferRows.length,1);
  A.deepEqual(Object.keys(beforePause).sort(),['guideRows','mode','room','token','transferRows','version'].sort());
  await pause(p);await sameStation(p,/tie-engraving/);
  await r('score').locator('[data-slot="'+transfer[0].at+'"]').waitFor();
  A.equal(await r('result').getAttribute('data-state'),null);
  A.equal(await played(p,'start'),n0);
  await r('submit').press('Enter');A.equal(await r('result').getAttribute('data-state'),'retry');
  for(const n of transfer.slice(1))await write(p,n);
  await r('submit').press('Enter');A.equal(await r('result').getAttribute('data-state'),'pass');
  A.deepEqual((await read(p,key)).done,['contour-relay'],'noop route write is not an award');
  A.equal(await p.locator('#showcase-return').count(),0);A.ok(await p.locator('#showcase-pause').isVisible());
  A.equal((await read(p,draftKey)).transferRows.length,transfer.length);
  await p.evaluate(()=>{window.__allowShowcaseAdvance=true;});
  await r('submit').press('Enter');A.equal(await r('result').getAttribute('data-state'),'pass');
  A.deepEqual((await read(p,key)).done,['contour-relay',room]);
  A.equal(await read(p,draftKey),null);
  await p.locator('#showcase-return a').waitFor();A.equal(await p.locator('#showcase-pause').count(),0);
  await r('submit').press('Enter');A.deepEqual((await read(p,key)).done,['contour-relay',room]);
  await p.locator('#showcase-return a').press('Enter');await p.waitForURL('**/showcase-journey.html');
  A.match(await p.locator('#sj-enter').getAttribute('href'),/arrangement-atelier/);
  clean();return {draftResumedAtBothStages:true,quietPartialReturn:true,onlyHeldoutGradeAdvances:true,noopCannotDiscardDraft:true,completedDraftCleared:true};
 }finally{await p.close();}
}
async function scope(b){
 const {p,clean}=await localPage(b);
 try{
  await seed(p,[]);await sameStation(p,/contour-relay/);
  await pause(p);A.deepEqual((await read(p,key)).done,[]);
  await p.goto(studio('arrangement-atelier'));A.equal(await p.locator('#showcase-pause').count(),0);
  await seed(p,['contour-relay',room]);await sameStation(p,/arrangement-atelier/);
  await pause(p);A.deepEqual((await read(p,key)).done,['contour-relay',room]);
  await seed(p,['contour-relay']);await sameStation(p,/tie-engraving/);
  const r=q(p);await write(p,{at:1,length:1,tie:false});const current=await read(p,draftKey);A.equal(current.guideRows.length,1);
  await p.goto(studio(room,stale));await r('slot').locator('option').first().waitFor({state:'attached'});
  A.equal(await p.locator('#showcase-pause').count(),0);A.equal(await r('score').locator('[data-slot]').count(),0);
  await p.goto(origin+'/'+room+'.html');await r('slot').locator('option').first().waitFor({state:'attached'});
  A.equal(await p.locator('#showcase-pause').count(),0);A.equal(await r('score').locator('[data-slot]').count(),0);
  A.deepEqual(await read(p,draftKey),current,'standalone/stale must not delete valid practice from current route');
  await p.goto(origin+'/showcase-journey.html');await p.locator('details summary').click();await p.locator('#sj-reset').press('Enter');
  A.equal(await read(p,draftKey),null);A.equal(await read(p,key),null);
  await p.locator('#sj-start').press('Enter');A.notEqual((await read(p,key)).token,pin);
  clean();return {otherTwoPauseWithoutAward:true,staleAndStandaloneSeparation:true,resetClearsDraft:true};
 }finally{await p.close();}
}
async function storageDenied(b){
 const {p,clean}=await localPage(b);
 try{
  await p.addInitScript(({draftKey})=>{
   for(const fn of ['getItem','setItem','removeItem']){
    const original=Storage.prototype[fn];
    Storage.prototype[fn]=function(k,...args){
     if(k===draftKey)throw new DOMException('fixture draft storage denied','SecurityError');
     return original.call(this,k,...args);
    };
   }
  },{draftKey});
  await seed(p,['contour-relay']);await sameStation(p,/tie-engraving/);
  const r=q(p);await write(p,{at:1,length:1,tie:false});
  await r('score').locator('[data-slot="1"]').waitFor();
  await r('submit').press('Enter');A.equal(await r('result').getAttribute('data-state'),'retry');
  await pause(p);A.deepEqual((await read(p,key)).done,['contour-relay']);
  await sameStation(p,/tie-engraving/);await r('slot').locator('option').first().waitFor({state:'attached'});
  A.equal(await r('score').locator('[data-slot]').count(),0);
  clean();return {storageDenialLeavesClassroomAndProgressWorking:true,noFalseDraftRecovery:true};
 }finally{await p.close();}
}
(async()=>{
 const T=await import(pathToFileURL(resolve(root,'src/tie-engraving-model.js')));
 const s=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','inherit']});let b;
 try{
  await Promise.race([once(s.stdout,'data'),once(s,'exit').then(()=>{throw Error('Local QA server exited');})]);
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  console.log(JSON.stringify({engine,version:b.version(),results:[await tie(b,T),await scope(b),await storageDenied(b)]}));
 }finally{await b?.close();s.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
