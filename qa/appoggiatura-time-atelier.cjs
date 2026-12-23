// 320px appoggiatura consoles: native and Canvas preselection, independent authored timing proof.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5760),origin='http://127.0.0.1:'+port;
const tree=process.env.QA_TREE||path.resolve(__dirname,'..');
const q=p=>k=>p.locator('#ata-'+k),focus=p=>p.evaluate(()=>document.activeElement.id);
const all={ownerStart:true,ownerEnd:true,split:true,priorPreserved:true,attack:true,bassAnchor:true};
const clean={start:'',resolve:'',end:'',join:'',read:'false'};
async function draft(p){
 return q(p)('draft').evaluate(n=>Object.fromEntries(['start','resolve','end','join','read'].map(k=>[k,n.dataset[k]??''])));
}
const heard=p=>q(p)('proof').getAttribute('data-heard');
const verdict=p=>q(p)('result').getAttribute('data-pass');
async function status(p,key){
 await p.locator('#ata-audio-status[data-state="'+key+'"]').waitFor({state:'attached',timeout:9500});
}
async function move(p,where){
 const r=q(p);await r('station').selectOption(where);await r('go').press('Enter');
 A.equal(await r(where+'-panel').isVisible(),true,where);
 A.equal(await focus(p),'ata-arrival');
}
async function choose(p,field,value){
 const r=q(p),old=await draft(p);
 await r('boundary').selectOption(field);await r('tick').selectOption(String(value));
 A.deepEqual(await draft(p),old,'time selections do not write themselves');
 if(await r('write').isEnabled())await r('write').press('Enter');
 A.deepEqual(await draft(p),{...old,[field]:String(value)});
}
async function join(p,value){
 const r=q(p),old=await draft(p);
 await r('join').selectOption(value);A.deepEqual(await draft(p),old);
 if(await r('write-join').isEnabled())await r('write-join').press('Enter');
 A.deepEqual(await draft(p),{...old,join:value});
}
async function check(p,pass,criteria){
 const r=q(p);await r('check').press('Enter');A.equal(await verdict(p),String(pass));
 for(const [key,ok] of Object.entries(criteria))
  A.equal(await r('result').locator('[data-criterion="'+key+'"]').getAttribute('data-ok'),String(ok),key);
}
async function openScoreAndDivide(p){
 const r=q(p),last=await draft(p);await r('read').press('Enter');
 A.deepEqual(await draft(p),{...last,read:'true'});A.equal(await verdict(p),null);
 await move(p,'divide');
}
async function canvasNext(p){
 const r=q(p),canvas=r('canvas'),old=await draft(p);
 await r('boundary').selectOption('start');await r('tick').selectOption('3');await canvas.scrollIntoViewIfNeeded();
 const pos=await canvas.evaluate(async node=>{
  const {getStudy,emptyDraft}=await import('/src/appoggiatura-time-atelier-model.js');
  const {projectAppoggiaturaTimeAtelier,hitAppoggiaturaTimeAtelier}=await import('/src/appoggiatura-time-atelier-scene.js');
  const camera=document.querySelector('[data-ata-view][aria-pressed=true]')?.dataset.ataView??'side';
  const allowedStations=[...document.querySelector('#ata-station').options].map(o=>o.value).filter(Boolean);
  const s=projectAppoggiaturaTimeAtelier(node.clientWidth,node.clientHeight,getStudy('guide'),{
   station:'divide',camera,viewpoint:camera,opened:true,allowedStations,draft:emptyDraft('guide'),
   boundary:'start',pendingTick:3,tick:3,
  });
  const t=s.targets.find(r=>r.kind==='step'&&r.value==='next');
  if(!t)return null;
  const x=t.x+t.w/2,y=t.y+t.h/2,hit=hitAppoggiaturaTimeAtelier(s,x,y);
  return {x:x+node.clientLeft,y:y+node.clientTop,w:t.w,h:t.h,kind:hit?.kind,value:hit?.value};
 });
 A.ok(pos&&pos.w>=44&&pos.h>=44,JSON.stringify(pos));A.deepEqual([pos.kind,pos.value],['step','next']);
 const touches=await p.evaluate(()=>window.__ataQA.touch);
 await canvas.tap({position:{x:pos.x,y:pos.y}});
 A.equal(await p.evaluate(()=>window.__ataQA.touch),touches+1);
 A.equal(await r('tick').inputValue(),'4');
 A.deepEqual(await draft(p),old,'trusted scene time step is only a preview');
 A.equal(await heard(p),'');
 await r('write').press('Enter');A.equal((await draft(p)).start,'4');
}
async function play(p,kind,result){
 const r=q(p);await r('play-'+kind).press('Enter');await status(p,'complete');A.equal(await heard(p),result);
}
async function exercise(b,{deny=false,forced=false}={}){
 const p=await b.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce',forcedColors:forced?'active':'none'});
 const outside=[],errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?
  r.continue():(outside.push(r.request().url()),r.abort()));
 await p.addInitScript(deny=>{
  const state=window.__ataQA={touch:0,audio:0,media:0,storage:0};
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  for(const k of ['AudioContext','webkitAudioContext'])if(window[k])window[k]=class extends window[k]{constructor(...a){super(...a);state.audio++;}};
  HTMLMediaElement.prototype.play=function(){state.media++;return Promise.reject(Error('No media archive allowed'));};
  for(const k of ['setItem','removeItem','clear']){const f=Storage.prototype[k];Storage.prototype[k]=function(...a){state.storage++;return f.apply(this,a);};}
  addEventListener('pointerdown',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='ata-canvas')state.touch++;},true);
 },deny);
 try{
  const r=q(p),normal=!deny&&!forced;
  A.equal((await p.goto(origin+'/appoggiatura-time-atelier.html')).status(),200);
  await p.locator('#ata-stage-shell[data-ready=true]').waitFor({state:'attached'});
  A.equal(await r('stage-shell').getAttribute('data-renderer'),normal?'canvas':'native');
  A.equal(await r('canvas').isHidden(),!normal);
  A.equal(await r('fallback').isVisible(),!normal);
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  A.equal(await r('score-panel').isVisible(),true);A.deepEqual(await draft(p),clean);
  await r('stage-entry').press('Enter');A.equal(await focus(p),'ata-stage-title');
  await r('stage-return').press('Enter');A.equal(await focus(p),'ata-stage-entry');
  A.deepEqual(await draft(p),clean);A.equal(await heard(p),'');
  A.equal(await p.evaluate(()=>window.__ataQA.audio),0);
  await openScoreAndDivide(p);
  if(normal)await canvasNext(p);else await choose(p,'start',4);
  await choose(p,'resolve',6);await choose(p,'end',8);await join(p,'reattack');
  await move(p,'review');A.equal(await verdict(p),null);
  if(normal){
   await r('mode').selectOption('mix');
   await play(p,'before','before:mix');
   await play(p,'draft','before:mix,draft:mix');
   A.equal(await verdict(p),null);
  }
  await check(p,true,all);
  await move(p,'divide');await choose(p,'start',2);await choose(p,'resolve',5);
  A.equal(await verdict(p),null);
  A.equal(await heard(p),normal?'before:mix':'');
  await move(p,'review');await check(p,false,{...all,ownerStart:false,priorPreserved:false,bassAnchor:false});
  await move(p,'divide');await choose(p,'start',5);
  await move(p,'review');A.equal(await r('play-draft').isDisabled(),true,'crossed edges cannot produce audio');
  A.equal(await r('play-before').isEnabled(),true,'before score has no dependence on draft validity');
  await check(p,false,Object.fromEntries(Object.keys(all).map(k=>[k,false])));
  await p.locator('[data-ata-study=transfer]').press('Enter');
  A.deepEqual(await draft(p),clean);A.equal(await heard(p),'');A.equal(await verdict(p),null);
  await openScoreAndDivide(p);
  await choose(p,'start',6);await choose(p,'resolve',9);await choose(p,'end',12);await join(p,'reattack');
  await move(p,'review');await check(p,false,{...all,split:false});
  await move(p,'divide');await choose(p,'resolve',10);await join(p,'merge');
  await move(p,'review');await check(p,false,{...all,attack:false,bassAnchor:false});
  if(normal){
   await r('mode').selectOption('melody');
   await r('play-draft').press('Enter');await status(p,'playing');await r('stop').press('Enter');await status(p,'stopped');
   A.equal(await heard(p),'','stopped still-valid foil does not receive completion');
  }
  await move(p,'divide');await join(p,'reattack');
  await move(p,'review');await check(p,true,all);
  await r('reset').press('Enter');A.deepEqual(await draft(p),clean);A.equal(await heard(p),'');A.equal(await verdict(p),null);
  const z=await p.evaluate(()=>window.__ataQA);
  A.deepEqual([z.media,z.storage],[0,0]);A.equal(z.audio>0,normal);
  A.deepEqual(errors,[]);A.deepEqual(outside,[]);
  return {deny,forced,actualTouch:normal,fixedOwnerEvidence:true,transferNewAttack:true,actualDraftAudition:normal};
 }finally{await p.close();}
}
(async()=>{
 const child=spawn(process.execPath,['server.mjs','--port',String(port)],{cwd:tree,stdio:['ignore','pipe','inherit']});let b;
 try{
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(([code])=>{throw Error('Server stopped '+code);})]);
  b=await P[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
  const results=[await exercise(b),await exercise(b,{deny:true})];
  if(engine==='chromium')results.push(await exercise(b,{forced:true}));
  console.log(JSON.stringify({engine,version:b.version(),results}));
 }finally{await b?.close();child.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
