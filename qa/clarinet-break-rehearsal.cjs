// Native 320px B-flat clarinet written-score proof. No live instrument or microphone.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5756),origin='http://127.0.0.1:'+port;
const tree=process.env.QA_TREE||path.resolve(__dirname,'..');
const q=p=>k=>p.locator('#cbr-'+k),active=p=>p.evaluate(()=>document.activeElement.id);
const expected={
 pass:{direction:true,crossing:true,adjacent:true,slur:true,exercise:true},
 attack:{direction:true,crossing:true,adjacent:true,slur:false,exercise:true},
 rest:{direction:true,crossing:true,adjacent:false,slur:false,exercise:true},
 same:{direction:true,crossing:false,adjacent:true,slur:true,exercise:true},
 intent:{direction:true,crossing:true,adjacent:true,slur:true,exercise:false},
};
async function draft(p){
 return q(p)('draft').evaluate(n=>Object.fromEntries(['card','window','exercise','readCount'].map(k=>[k,n.dataset[k]??''])));
}
async function playstate(p,phase){
 await p.locator('#cbr-audio-status[data-state="'+phase+'"]').waitFor({state:'attached',timeout:9000});
}
const heard=p=>q(p)('proof').getAttribute('data-heard');
async function go(p,id){
 const r=q(p);await r('station').selectOption(id);await r('go').press('Enter');
 A.equal(await r(id+'-panel').isVisible(),true,id);
 A.equal(await active(p),'cbr-arrival');
}
async function read(p,card,count){
 const r=q(p),old=await draft(p);
 await r('card').selectOption(card);
 A.deepEqual(await draft(p),old,'candidate selection does not open or write');
 await r('read').press('Enter');
 A.ok(await r('score').locator('li').count()>=6);
 A.deepEqual(await draft(p),{...old,readCount:String(count)});
}
async function check(p,verdict,key){
 const r=q(p);
 await r('check').press('Enter');
 A.equal(await r('result').getAttribute('data-pass'),String(verdict));
 for(const [field,ok] of Object.entries(expected[key]))
  A.equal(await r('result').locator('[data-criterion="'+field+'"]').getAttribute('data-ok'),String(ok),key+' '+field);
}
async function write(p,card,window,exercise){
 const r=q(p), old=await draft(p);
 A.equal(await r('card').inputValue(),card);A.equal(await r('window').inputValue(),window);
 await r('exercise').selectOption(exercise);
 A.deepEqual(await draft(p),old,'typing exercise does not commit a card or window');
 A.equal(await r('write').isEnabled(),true);await r('write').press('Enter');
 A.deepEqual(await draft(p),{...old,card,window,exercise});
 A.equal(await r('result').getAttribute('data-pass'),null,'changed draft invalidates stale letter');
}
async function canvasPick(p){
 const r=q(p),canvas=r('canvas'),snapshot=await draft(p);
 await r('window').selectOption('m1');await canvas.scrollIntoViewIfNeeded();
 const pos=await canvas.evaluate(async n=>{
  const {getStudy,emptyDraft}=await import('/src/clarinet-break-rehearsal-model.js');
  const {projectClarinetBreakRehearsal,hitClarinetBreakRehearsal}=await import('/src/clarinet-break-rehearsal-scene.js');
  const cameraBtn=document.querySelector('[data-cbr-camera][aria-pressed=true],[data-cbr-view][aria-pressed=true]');
  const selected=cameraBtn?.dataset.cbrCamera??cameraBtn?.dataset.cbrView??'level';
  const allowedStations=[...document.querySelector('#cbr-station').options].map(o=>o.value).filter(Boolean);
  const shape=projectClarinetBreakRehearsal(n.clientWidth,n.clientHeight,getStudy('guide'),
   {station:'bench',opened:true,openedCard:'b',windowId:'m1',camera:selected,allowedStations,draft:emptyDraft('guide')});
  const t=shape.targets.find(x=>x.kind==='window'&&x.value==='m2');
  if(!t)return null;
  const x=t.x+t.w/2,y=t.y+t.h/2,hit=hitClarinetBreakRehearsal(shape,x,y);
  return {x:x+n.clientLeft,y:y+n.clientTop,w:t.w,h:t.h,hit};
 });
 A.ok(pos&&pos.w>=44&&pos.h>=44,JSON.stringify(pos));A.deepEqual({kind:pos.hit?.kind,value:pos.hit?.value},{kind:'window',value:'m2'});
 const before=await p.evaluate(()=>window.__cbrQA.touch);
 await canvas.tap({position:{x:pos.x,y:pos.y}});
 A.equal(await p.evaluate(()=>window.__cbrQA.touch),before+1);
 A.equal(await r('window').inputValue(),'m2');
 A.deepEqual(await draft(p),snapshot);
 A.equal(await heard(p),'');
}
async function exercise(b,{deny=false,forced=false}={}){
 const p=await b.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce',forcedColors:forced?'active':'none'});
 const outside=[],errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'
  ?r.continue():(outside.push(r.request().url()),r.abort()));
 await p.addInitScript(deny=>{
  const z=window.__cbrQA={touch:0,audio:0,media:0,storage:0};
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  for(const k of ['AudioContext','webkitAudioContext'])if(window[k])window[k]=class extends window[k]{constructor(...a){super(...a);z.audio++;}};
  HTMLMediaElement.prototype.play=function(){z.media++;return Promise.reject(Error('No recorded instrument expected'));};
  for(const k of ['setItem','removeItem','clear']){const f=Storage.prototype[k];Storage.prototype[k]=function(...a){z.storage++;return f.apply(this,a);};}
  addEventListener('pointerdown',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='cbr-canvas')z.touch++;},true);
 },deny);
 try{
  const r=q(p),normal=!deny&&!forced;
  A.equal((await p.goto(origin+'/clarinet-break-rehearsal.html')).status(),200);
  await p.locator('#cbr-stage-shell[data-ready=true]').waitFor({state:'attached'});
  A.equal(await r('stage-shell').getAttribute('data-renderer'),normal?'canvas':'native');
  A.equal(await r('canvas').isHidden(),!normal);A.equal(await r('fallback').isVisible(),!normal);
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  A.equal(await r('score-panel').isVisible(),true);
  const empty={card:'',window:'',exercise:'',readCount:'0'};
  A.deepEqual(await draft(p),empty);
  A.equal(await heard(p),'');
  await r('stage-entry').press('Enter');A.equal(await active(p),'cbr-stage-title');
  await r('stage-return').press('Enter');A.equal(await active(p),'cbr-stage-entry');
  A.deepEqual(await draft(p),empty);
  A.equal(await p.evaluate(()=>window.__cbrQA.audio),0);
  await read(p,'a',1);await read(p,'c',2);await read(p,'b',3);
  await go(p,'bench');
  await r('card').selectOption('b');
  if(normal)await canvasPick(p);else await r('window').selectOption('m2');
  A.equal(await r('play-focus').isDisabled(),true,'slow focus is based on authored card/window/exercise');
  if(normal){
   await r('play-original').press('Enter');await playstate(p,'complete');
   A.equal(await heard(p),'b:part');
   await r('play-excerpt').press('Enter');await playstate(p,'complete');
   A.equal(await heard(p),'b:excerpt:m2,b:part');
  }
  await go(p,'log');await write(p,'b','m2','as-written');await check(p,true,'pass');
  A.ok((await r('result').innerText()).includes('写音 A4 → B4；实音 G4 → A4。'));
  await go(p,'bench');
  const good=await draft(p);
  await r('window').selectOption('m1');
  A.equal(await r('play-focus').isDisabled(),true);A.deepEqual(await draft(p),good);
  await r('window').selectOption('m2');A.equal(await r('play-focus').isEnabled(),true);
  if(normal){
   await r('play-focus').press('Enter');await playstate(p,'complete');
   A.equal(await heard(p),'b:excerpt:m2,b:part,b:practice:m2');
   await r('play-excerpt').press('Enter');await playstate(p,'playing');
   await r('stop').press('Enter');await playstate(p,'stopped');
   A.equal(await heard(p),'b:excerpt:m2,b:part,b:practice:m2','stopped repeat adds nothing');
  }
  await go(p,'log');await write(p,'b','m2','reattack');await check(p,false,'intent');
  if(normal){
   await go(p,'bench');await r('window').selectOption('m1');await go(p,'log');await write(p,'b','m1','as-written');await check(p,false,'same');
   await go(p,'bench');await r('card').selectOption('a');await r('window').selectOption('m2');
   await go(p,'log');await write(p,'a','m2','as-written');await check(p,false,'attack');
   await go(p,'bench');await r('card').selectOption('c');await r('window').selectOption('m2');
   await go(p,'log');await write(p,'c','m2','as-written');await check(p,false,'rest');
  }
  await p.locator('[data-cbr-study=transfer]').press('Enter');
  A.equal(await r('score-panel').isVisible(),true);A.deepEqual(await draft(p),empty);
  A.equal(await heard(p),'');
  await read(p,'b',1);await read(p,'a',2);await read(p,'c',3);
  await go(p,'bench');await r('card').selectOption('c');await r('window').selectOption('m2');
  await go(p,'log');await write(p,'c','m2','as-written');await check(p,false,'same');
  await go(p,'bench');await r('window').selectOption('m3');
  await go(p,'log');await write(p,'c','m3','as-written');await check(p,true,'pass');
  A.ok((await r('result').innerText()).includes('写音 B4 → B♭4；实音 A4 → A♭4。'));
  await r('reset').press('Enter');
  A.deepEqual(await draft(p),empty);A.equal(await heard(p),'');
  A.equal(await r('result').getAttribute('data-pass'),null);
  const z=await p.evaluate(()=>window.__cbrQA);
  A.deepEqual([z.media,z.storage],[0,0]);A.equal(z.audio>0,normal);
  A.deepEqual(outside,[]);A.deepEqual(errors,[]);
  return {deny,forced,explicitRead:true,logicalGrade:true,proofAndTouch:normal,noExternal:true};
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
