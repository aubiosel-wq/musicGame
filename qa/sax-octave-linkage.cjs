// Silent sax mechanism: trusted native rehearsal and unseen authored transition table.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5758),origin='http://127.0.0.1:'+port;
const tree=process.env.QA_TREE||path.resolve(__dirname,'..');
const q=p=>k=>p.locator('#sol-'+k),focus=p=>p.evaluate(()=>document.activeElement.id);
const rows=['s1','s2','s3','s4','s5'],witnesses=['keep','switch','close'];
const truth={guide:['off','body','body','bocal','off'],transfer:['bocal','bocal','body','body','off']};
const marker={guide:['s3','s4','s5'],transfer:['s2','s3','s5']};
const allTrue={routes:true,keep:true,switch:true,close:true};
async function draft(p){
 return q(p)('draft').evaluate(n=>Object.fromEntries(['s1','s2','s3','s4','s5','keep','switch','close'].map(k=>[k,n.dataset[k]??''])));
}
const route=p=>q(p)('witness').getAttribute('data-route');
async function move(p,where){
 const r=q(p);await r('station').selectOption(where);await r('go').press('Enter');
 A.equal(await r(where+'-panel').isVisible(),true);
 A.equal(await focus(p),'sol-arrival');
}
async function runRig(p){
 const r=q(p),before=await draft(p);
 // Changing only the selector demonstrates both possibilities at fixed thumb=1;
 // the same toggle is causally inert with the thumb at 0.
 for(const [oct,g,output] of [['1','1','body'],['1','0','bocal'],['0','0','off'],['0','1','off']]){
  await r('thumb').selectOption(oct);await r('g-key').selectOption(g);
  A.ok(!(await route(p)),'queued inputs cannot retain or disclose a route');
  await r('observe').press('Enter');
  A.equal(await route(p),output,JSON.stringify({oct,g}));
  A.deepEqual(await draft(p),before,'explicit demonstration not an authored unit');
  A.equal(await r('result').getAttribute('data-pass'),null);
 }
}
async function pickRow(p,i,value){
 const r=q(p),old=await draft(p);
 await r('row').selectOption(rows[i]);await r('output').selectOption(value);
 A.deepEqual(await draft(p),old);
 if(await r('write').isEnabled())await r('write').press('Enter');
 A.deepEqual(await draft(p),{...old,[rows[i]]:value},rows[i]+' authored only on Write');
}
async function keepEvidence(p,steps){
 const r=q(p),old=await draft(p);
 for(let i=0;i<3;i++)await r(witnesses[i]).selectOption(steps[i]);
 A.deepEqual(await draft(p),old,'selecting a witness is not writing');
 if(await r('write-witnesses').isEnabled())await r('write-witnesses').press('Enter');
 A.deepEqual(await draft(p),{...old,...Object.fromEntries(witnesses.map((key,i)=>[key,steps[i]]))});
}
async function check(p,pass,criteria){
 const r=q(p);await r('check').press('Enter');
 A.equal(await r('result').getAttribute('data-pass'),String(pass));
 for(const [key,ok] of Object.entries(criteria))
  A.equal(await r('result').locator('[data-criterion="'+key+'"]').getAttribute('data-ok'),String(ok),key);
}
async function touchRow(p){
 const r=q(p),n=r('canvas'),before=await draft(p);
 await r('row').selectOption('s1');await n.scrollIntoViewIfNeeded();
 const pos=await n.evaluate(async canvas=>{
  const M=await import('/src/sax-octave-linkage-model.js');
  const {projectSaxOctaveLinkage,hitSaxOctaveLinkage}=await import('/src/sax-octave-linkage-scene.js');
  const camera=document.querySelector('[data-sol-view][aria-pressed=true]')?.dataset.solView;
  const shape=projectSaxOctaveLinkage(canvas.clientWidth,canvas.clientHeight,M.getStudy('guide'),{
   station:'predict',viewpoint:camera,camera,stepId:'s1',octaveDown:false,gDown:false,observation:null,
   allowedStations:['rig'],draftTrace:M.emptyDraft('guide').routes
  });
  const t=shape.targets.find(t=>t.kind==='row'&&t.value==='s4');
  if(!t)return null;
  const x=t.x+t.w/2,y=t.y+t.h/2,hit=hitSaxOctaveLinkage(shape,x,y);
  return {x:x+canvas.clientLeft,y:y+canvas.clientTop,w:t.w,h:t.h,kind:hit?.kind,value:hit?.value};
 });
 A.ok(pos&&pos.w>=44&&pos.h>=44,JSON.stringify(pos));
 A.deepEqual([pos.kind,pos.value],['row','s4']);
 const old=await p.evaluate(()=>window.__solQA.touch);
 await n.tap({position:{x:pos.x,y:pos.y}});
 A.equal(await p.evaluate(()=>window.__solQA.touch),old+1);
 A.equal(await r('row').inputValue(),'s4');A.deepEqual(await draft(p),before);
 A.equal(await r('result').getAttribute('data-pass'),null);
}
async function exercise(b,{deny=false,forced=false}={}){
 const p=await b.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce',forcedColors:forced?'active':'none'});
 const outside=[],errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'
  ?r.continue():(outside.push(r.request().url()),r.abort()));
 await p.addInitScript(deny=>{
  const z=window.__solQA={touch:0,audio:0,media:0,storage:0};
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  for(const k of ['AudioContext','webkitAudioContext'])if(window[k])window[k]=class extends window[k]{constructor(...a){super(...a);z.audio++;}};
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(...a){z.media++;return play.apply(this,a);};
  for(const k of ['setItem','removeItem','clear']){const f=Storage.prototype[k];Storage.prototype[k]=function(...a){z.storage++;return f.apply(this,a);};}
  addEventListener('pointerdown',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='sol-canvas')z.touch++;},true);
 },deny);
 try{
  const r=q(p),normal=!deny&&!forced;
  A.equal((await p.goto(origin+'/sax-octave-linkage.html')).status(),200);
  await p.locator('#sol-stage-shell[data-ready=true]').waitFor({state:'attached'});
  A.equal(await r('stage-shell').getAttribute('data-renderer'),normal?'canvas':'native');
  A.equal(await r('canvas').isHidden(),!normal);A.equal(await r('fallback').isVisible(),!normal);
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  const clean=Object.fromEntries([...rows,...witnesses].map(k=>[k,'']));
  A.deepEqual(await draft(p),clean);
  A.equal(await r('rig-panel').isVisible(),true);
  A.ok(!(await route(p)));
  await r('stage-entry').press('Enter');A.equal(await focus(p),'sol-stage-title');
  await r('stage-return').press('Enter');A.equal(await focus(p),'sol-stage-entry');
  A.deepEqual(await draft(p),clean);A.ok(!(await route(p)));
  await runRig(p);
  A.equal(await r('evidence').getAttribute('data-count'),'4');
  await move(p,'predict');
  A.ok(!(await route(p)),'arrival cannot carry the rig output');
  A.equal(await r('rig-panel').isHidden(),true);
  A.equal(await r('predict-panel').isVisible(),true);
  A.deepEqual(await draft(p),clean);A.equal(await r('result').getAttribute('data-pass'),null);
  const unread=await r('steps').locator('li').allTextContents();
  A.equal(unread.length,5);A.ok(unread.every(s=>s.includes('你写的状态：未写')));
  if(normal){
   await touchRow(p);
   await r('canvas').press('ArrowRight');
   A.equal(await r('row').inputValue(),'s4');A.deepEqual(await draft(p),clean,'keyboard cursor did not commit');
  }
  for(const [i,route] of truth.guide.entries())await pickRow(p,i,i===3?'both':route);
  const authoredFoil=await r('steps').locator('li').nth(3).textContent();
  A.ok(authoredFoil.includes('你写的状态：')&&!authoredFoil.includes('你写的状态：未写'));
  await keepEvidence(p,marker.guide);
  A.equal(await r('result').getAttribute('data-pass'),null);
  await check(p,false,{routes:false,keep:true,switch:false,close:false});
  await pickRow(p,3,truth.guide[3]);
  A.equal(await r('result').getAttribute('data-pass'),null);
  await check(p,true,allTrue);
  await keepEvidence(p,['s4','s4','s5']);
  await check(p,false,{...allTrue,keep:false});
  await keepEvidence(p,marker.guide);
  await check(p,true,allTrue);
  const saved=await draft(p);
  await r('stage-entry').press('Enter');await r('stage-return').press('Enter');
  A.deepEqual(await draft(p),saved);A.equal(await r('result').getAttribute('data-pass'),'true');
  await p.locator('[data-sol-study=transfer]').press('Enter');
  A.deepEqual(await draft(p),clean);
  A.ok(!(await route(p)));A.equal(await r('evidence').getAttribute('data-count'),'0');
  A.equal(await r('result').getAttribute('data-pass'),null);
  await move(p,'predict'); // transfer may be authored without demonstrating an answer.
  for(const [i,route] of truth.transfer.entries())await pickRow(p,i,route);
  await keepEvidence(p,marker.transfer);await check(p,true,allTrue);
  await keepEvidence(p,['s4','s3','s5']);await check(p,true,allTrue);
  await keepEvidence(p,['s3','s3','s5']);await check(p,false,{...allTrue,keep:false});
  await r('reset').press('Enter');
  A.deepEqual(await draft(p),clean);A.ok(!(await route(p)));
  A.equal(await r('result').getAttribute('data-pass'),null);
  const z=await p.evaluate(()=>window.__solQA);
  A.deepEqual([z.audio,z.media,z.storage],[0,0,0]);A.deepEqual(outside,[]);A.deepEqual(errors,[]);
  return {deny,forced,actualTouch:normal,rigTruthTable:true,witnessNeighbors:true,transferTwoKeeps:true,noAudio:true};
 }finally{await p.close();}
}
(async()=>{
 const child=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:tree,stdio:['ignore','pipe','inherit']});let b;
 try{
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(([code])=>{throw Error('Server stopped '+code);})]);
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']}:{});
  const results=[await exercise(b),await exercise(b,{deny:true})];
  if(engine==='chromium')results.push(await exercise(b,{forced:true}));
  console.log(JSON.stringify({engine,version:b.version(),results}));
 }finally{await b?.close();child.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
