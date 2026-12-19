// Actual Arrangement authoring / explicit handoff / native oscillator capture; not human hearing.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),
 {once}=require('node:events'),{resolve}=require('node:path'),{pathToFileURL}=require('node:url');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5901),
 origin='http://127.0.0.1:'+port,root=process.env.QA_TREE||resolve(__dirname,'..');
const key='overtone-showcase-journey-v1',sidecar='overtone-showcase-arrangement-handoff-v1';
const tok='671230cde9917712ac43d2ee',other='b7f657929e2a14dbb8ad3805';
const done=['contour-relay','tie-engraving'],complete=[...done,'arrangement-atelier'];
const backing=[[36,43,41,45,43,47,36,40],[40,43,41,45,43,47,36,40]];
const read=(p,k)=>p.evaluate(k=>JSON.parse(sessionStorage.getItem(k)),k);
const make=pitches=>({spans:[{owners:['oboe'],octaves:0},{owners:['viola'],octaves:0}],support:pitches.map(pitch=>({player:'bassoon',pitch}))});
const eps=(a,b)=>Math.abs(a-b)<5e-7;
async function newPage(b,{compact=false,denyCanvas=false}={}){
 const p=await b.newPage({viewport:{width:compact?320:1440,height:compact?610:900},
  hasTouch:compact,reducedMotion:'reduce'});
 p.setDefaultTimeout(7500);
 const errors=[],outside=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().method()==='GET'&&r.request().url().startsWith(origin+'/')?r.continue():(outside.push(r.request().url()),r.abort()));
 await p.addInitScript(({denyCanvas})=>{
  if(denyCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
  const q=window.__handoffQA={starts:[],contexts:0};
  const C=window.AudioContext||window.webkitAudioContext;
  if(!C)return;
  const bump=k=>sessionStorage.setItem('variant-audio-'+k,String(1+Number(sessionStorage.getItem('variant-audio-'+k)||0)));
  class Probe extends C{
   constructor(...xs){super(...xs);q.contexts++;}
   createOscillator(){
    const o=super.createOscillator(),start=o.start.bind(o),stop=o.stop.bind(o),connect=o.connect.bind(o);
    let stage,rowIndex;
    o.connect=(dest,...xs)=>{
     const next=dest.connect.bind(dest);
     dest.connect=(x,...more)=>{if(x.pan)stage=x;return next(x,...more);};
     return connect(dest,...xs);
    };
    o.start=(t,...xs)=>{rowIndex=q.starts.push({f:o.frequency.value,t,end:null,pan:stage?.pan.value??null,type:o.type})-1;bump('start');return start(t,...xs);};
    o.stop=(...xs)=>{if(xs.length===0)bump('stop');else if(rowIndex!==undefined)q.starts[rowIndex].end=xs[0];return stop(...xs);};
    return o;
   }
  }
  if(window.AudioContext)window.AudioContext=Probe;else window.webkitAudioContext=Probe;
 },{denyCanvas});
 return {p,clean:()=>{A.deepEqual(errors,[]);A.deepEqual(outside,[]);}};
}
async function seedGoto(p){
 await p.goto(origin+'/showcase-journey.html');
 await p.evaluate(({key,tok,done})=>sessionStorage.setItem(key,JSON.stringify({token:tok,done})),{key,tok,done});
 await p.reload();await p.locator('#sj-enter').press('Enter');
 await p.waitForURL('**/arrangement-atelier.html?showcase='+tok);
}
async function writeArrangement(p,pitches){
 await p.locator('#aa-transfer').press('Enter');
 for(const [i,part] of ['oboe','viola'].entries())await p.locator('button[data-span="'+i+'"][data-owner="'+part+'"]').press('Enter');
 for(const [i,pitch] of pitches.entries()){
  await p.locator('button[data-slot="'+i+'"]').press('Enter');
  await p.locator('#aa-player').selectOption('bassoon');await p.locator('#aa-pitch').selectOption(String(pitch));
 }
 await p.locator('#aa-submit').press('Enter');A.equal(await p.locator('#aa-result').getAttribute('data-passed'),'true');
}
const partials={oboe:[1,2,4],viola:[1,2],bassoon:[1,2,3]}, pans={oboe:-.42,viola:.06,bassoon:.4};
function checkPlan(rows,plan){
 const expect=plan.events.flatMap(e=>partials[e.player].map((o,i)=>({
  f:440*2**((e.pitch-69)/12)*o,t:e.seconds,length:e.length+.004,pan:pans[e.player],type:i===0?'triangle':'sine'
 })));
 A.equal(rows.length,expect.length);
 if(expect.length===0)return;
 const origin=rows[0].t-expect[0].t;
 rows.forEach((r,i)=>{
  const e=expect[i];
  A.ok(Math.abs(r.f-e.f)<=e.f*1.5e-7,JSON.stringify({i,r,e,why:'AudioParam Float32 frequency'}));
  for(const [a,b] of [[r.t-origin,e.t],[r.end-r.t,e.length],[r.pan,e.pan]]){
   A.ok(a!==null&&eps(a,b),JSON.stringify({i,r,e,a,b}));
  }
  A.equal(r.type,e.type);
 });
}
async function play(p,control){
 const start=await p.evaluate(()=>window.__handoffQA.starts.length);
 await p.locator(control).press('Enter');
 await p.waitForFunction(n=>window.__handoffQA.starts.length>n,start,{timeout:3500});
 return p.evaluate(i=>window.__handoffQA.starts.slice(i),start);
}
const totals=(p,name)=>p.evaluate(name=>Number(sessionStorage.getItem('variant-audio-'+name)||0),name);
async function trial(b,M,i){
 const {p,clean}=await newPage(b,{compact:i===1,denyCanvas:i===1});
 try{
  if(i===0)await p.addInitScript(sidecar=>{
   const real=Storage.prototype.setItem;
   Storage.prototype.setItem=function(k,v){
    if(k===sidecar&&!window.__allowHandoffWrite)return;
    return real.call(this,k,v);
   };
  },sidecar);
  await seedGoto(p);
  const hand=p.locator('#aa-handoff');
  A.ok(await hand.isHidden());A.equal(await read(p,sidecar),null);
  await writeArrangement(p,backing[i]);
  A.deepEqual((await read(p,key)).done,complete);A.equal(await read(p,sidecar),null,'grade alone cannot share the draft');
  await hand.waitFor();
  if(i===0){
   await hand.press('Enter');
   A.equal(new URL(p.url()).pathname,'/arrangement-atelier.html','unconfirmed draft must not leave workshop');
   A.equal(await read(p,sidecar),null);await p.evaluate(()=>{window.__allowHandoffWrite=true;});
  }
  await hand.press('Enter');
  await p.waitForURL('**/showcase-soundcheck.html?showcase='+tok);
  const panel=p.locator('#sc-handoff');await panel.waitFor();
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),i===1?320:1440);
  A.equal(await p.evaluate(()=>window.__handoffQA.contexts),0,'showing a handoff must not start audio');
  const stored=await read(p,sidecar);
  A.deepEqual(Object.keys(stored).sort(),['version','room','scenario','token','draft'].sort());
  A.deepEqual(stored.draft,make(backing[i]));
  A.equal(await p.locator('#sc-handoff-canvas').isHidden(),i===1);
  const model=make(backing[i]),plan=mode=>M.arrangementPlan(M.SCENARIOS.transfer,model,mode);
  const fixedBefore=await p.locator('#sc-receipt').textContent();
  const routeBefore=await read(p,key),copy=await read(p,sidecar);
  const all=await play(p,'#sc-handoff-all');checkPlan(all,plan('all'));
  const stopBefore=await totals(p,'stop');await p.locator('#sc-handoff-stop').press('Enter');
  A.ok(await totals(p,'stop')>stopBefore);
  checkPlan(await play(p,'#sc-handoff-melody'),plan('melody'));
  await p.locator('#sc-handoff-stop').press('Enter');
  checkPlan(await play(p,'#sc-handoff-support'),plan('support'));
  const stopWing=await totals(p,'stop');
  const fixed=await play(p,'#sc-hear-reference');A.ok(fixed.length>0);
  A.ok(await totals(p,'stop')>stopWing,'fixed repair stops the playing handoff');
  A.equal(await p.locator('#sc-handoff-audio').getAttribute('data-active'),'false');
  await p.locator('#sc-handoff-seats [data-player="bassoon"]').press('Enter');
  const rows=await p.locator('#sc-handoff-events [data-role][data-player][data-pitch][data-at][data-len]').evaluateAll(nodes=>
   nodes.map(n=>[n.dataset.role,n.dataset.player,+n.dataset.pitch,+n.dataset.at,+n.dataset.len]));
  A.ok(rows.some(([role,player,pitch])=>role==='support'&&player==='bassoon'&&pitch===backing[i][0]));
  const bassPlan={...plan('all'),events:plan('all').events.filter(e=>e.player==='bassoon')};
  const stopFixed=await totals(p,'stop');
  checkPlan(await play(p,'#sc-handoff-solo'),bassPlan);
  A.ok(await totals(p,'stop')>stopFixed,'starting handoff stops the unfinished fixed exercise');
  A.equal(await p.locator('body').getAttribute('data-playing'),null);
  A.equal(await p.locator('#sc-receipt').textContent(),fixedBefore,'wing audition cannot count toward fixed repair');
  A.equal(await p.locator('#sc-result').getAttribute('data-passed'),null);
  A.deepEqual(await read(p,key),routeBefore);A.deepEqual(await read(p,sidecar),copy);
  const ready=await totals(p,'start'),stopping=await totals(p,'stop');
  await p.goto(origin+'/showcase-journey.html');
  A.ok(await totals(p,'stop')>stopping,'actual navigation cuts the wing audio graph');
  const link=p.locator('#sj-soundcheck');A.match(await link.getAttribute('href'),new RegExp('showcase='+tok));
  await link.press('Enter');await p.waitForURL('**/showcase-soundcheck.html?showcase='+tok);
  await panel.waitFor();A.equal(await totals(p,'start'),ready);
  await p.goto(origin+'/showcase-soundcheck.html?showcase='+other);await p.waitForLoadState('networkidle');
  A.ok(await panel.isHidden());A.ok(await p.locator('#sc-hear-reference').isVisible());
  await p.goto(origin+'/showcase-soundcheck.html');await p.waitForLoadState('networkidle');
  A.ok(await panel.isHidden());A.ok(await p.locator('#sc-hear-reference').isVisible());
  A.equal(await p.locator('table').count(),0,'standalone must not mount optional event tables');
  A.deepEqual(await read(p,sidecar),copy);
  if(i===0){
   await p.goto(origin+'/arrangement-atelier.html?showcase='+tok);
   A.ok(await hand.isHidden(),'cannot re-use old checked state without a new score check');
   A.deepEqual(await read(p,sidecar),copy);
   await writeArrangement(p,backing[1]);A.deepEqual(await read(p,key),routeBefore);
   A.deepEqual(await read(p,sidecar),copy,'draft remains the previously explicit snapshot until new export');
   await p.evaluate(()=>{window.__allowHandoffWrite=true;});await hand.press('Enter');
   await p.waitForURL('**/showcase-soundcheck.html?showcase='+tok);
   A.deepEqual((await read(p,sidecar)).draft,make(backing[1]));
   await p.goto(origin+'/showcase-journey.html');
   await p.locator('details summary').click();await p.locator('#sj-reset').press('Enter');
   A.equal(await read(p,sidecar),null);A.equal(await read(p,key),null);
   await p.goto(origin+'/showcase-soundcheck.html?showcase='+tok);await p.waitForLoadState('networkidle');
   A.ok(await panel.isHidden());
  }
  clean();
  return {compact:i===1,explicitDraftOnly:true,fixedRepairUnaffected:true,exclusiveRealPlayback:true,exactNativePlan:true,
   staleAndStandaloneSeparated:true,completedCanRecheckAndExport:i===0,resetOwnerOnly:i===0,
   wholeOscillators:all.length,firstSupportPitch:backing[i][0],
   melodyEvents:plan('melody').events.map(n=>[n.i,n.player,n.pitch,n.at,n.len])};
 }finally{await p.close();}
}
async function projectedTouch(b){
 const {p,clean}=await newPage(b,{compact:true});
 try{
  await p.goto(origin+'/showcase-journey.html');
  await p.evaluate(({key,tok,complete,sidecar,draft})=>{
   sessionStorage.setItem(key,JSON.stringify({token:tok,done:complete}));
   sessionStorage.setItem(sidecar,JSON.stringify({version:1,room:'arrangement-atelier',scenario:'transfer',token:tok,draft}));
  },{key,tok,complete,sidecar,draft:make(backing[0])});
  await p.goto(origin+'/showcase-soundcheck.html?showcase='+tok);
  const canvas=p.locator('#sc-handoff-canvas');await canvas.scrollIntoViewIfNeeded();
  A.equal(await canvas.isHidden(),false);
  await p.evaluate(()=>{window.__handoffRealTouch=0;document.addEventListener('pointerup',e=>{
   if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='sc-handoff-canvas')window.__handoffRealTouch++;
  },true);});
  const target=()=>p.evaluate(async()=>{
   const {projectArrangementHandoff}=await import('/src/showcase-soundcheck-handoff.js');
   const n=document.getElementById('sc-handoff-canvas'),r=n.getBoundingClientRect();
   const t=projectArrangementHandoff(n.clientWidth,n.clientHeight).targets.find(x=>x.id==='bassoon');
   const x=r.left+n.clientLeft+t.x,y=r.top+n.clientTop+t.y;
   return {x,y,w:t.w,h:t.h,hit:document.elementFromPoint(x,y)===n};
  });
  let s=await target();
  if(!s.hit){await p.evaluate(y=>scrollBy(0,y-innerHeight*.63),s.y);s=await target();}
  A.ok(s.hit&&s.w>=44&&s.h>=44,JSON.stringify(s));await p.touchscreen.tap(s.x,s.y);
  A.equal(await p.evaluate(()=>window.__handoffRealTouch),1);
  A.equal(await p.locator('#sc-handoff-seats [data-player="bassoon"]').getAttribute('aria-pressed'),'true');
  A.equal(await p.evaluate(()=>window.__handoffQA.contexts),0,'seat selection is not autoplay');
  await p.evaluate(key=>{
   sessionStorage.removeItem(key);
   window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
  },key);
  A.equal(await p.locator('#sc-handoff').count(),0,'loss of matched scope removes live score DOM');
  if(engine==='chromium')await p.emulateMedia({forcedColors:'active'});
  A.ok(await p.locator('#sc-hear-reference').isVisible(),'fixed repair survives optional wing teardown');
  clean();return true;
 }finally{await p.close();}
}
(async()=>{
 const M=await import(pathToFileURL(resolve(root,'src/arrangement-atelier-model.js')));
 const s=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:root,stdio:['ignore','pipe','inherit']});let b;
 try{
  await Promise.race([once(s.stdout,'data'),once(s,'exit').then(()=>{throw Error('Local QA server exited');})]);
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  const results=[await trial(b,M,0),await trial(b,M,1)];
  A.deepEqual(results[0].melodyEvents,results[1].melodyEvents);
  A.equal(results[0].melodyEvents.length,14);A.notEqual(results[0].firstSupportPitch,results[1].firstSupportPitch);
  console.log(JSON.stringify({engine,version:b.version(),results,trustedProjectedTouch320:await projectedTouch(b)}));
 }finally{await b?.close();s.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
