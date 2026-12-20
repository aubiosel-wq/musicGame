// Native M329 rooms: independent structure, cultural attribution, and original-source disclosures.
'use strict';
const A=require('node:assert/strict'),P=require('playwright'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events');
const engine=process.env.QA_BROWSER||'chromium',port=+(process.env.QA_PORT||5753),origin='http://127.0.0.1:'+port;
const tree=process.env.QA_TREE||path.resolve(__dirname,'..'),route='/classroom-adaptation-studio.html';
const slots=['first','second','third'];
const plan={
 guide:{target:[6,9,13],foil:[6,10,13],source:'son',opposite:'racenica'},
 transfer:{target:[0,2,4],foil:[0,3,5],shift:[1,3,5],source:'racenica',opposite:'son'},
};
const q=p=>k=>p.locator('#cas-'+k);
const attr=(p,k,a)=>q(p)(k).getAttribute('data-'+a);
const active=p=>p.evaluate(()=>document.activeElement.id);
async function draft(p){
 return q(p)('draft').evaluate(n=>Object.fromEntries(['first','second','third','source','scope','read'].map(k=>[k,n.dataset[k]??''])));
}
async function waitReceipt(p,state){
 await p.locator('#cas-audio-status[data-state="'+state+'"]').waitFor({state:'attached',timeout:9000});
}
async function travel(p,id){
 const r=q(p);await r('station').selectOption(id);await r('go').press('Enter');
 A.equal(await r(id+'-panel').isVisible(),true,id);
 A.equal(await active(p),'cas-arrival');
}
async function write(p,slot,tick){
 const r=q(p);await r('slot').selectOption(slot);await r('position').selectOption(String(tick));if(await r('place').isEnabled())await r('place').press('Enter');
 A.equal(await attr(p,'draft',slot),String(tick));
}
async function label(p,source,scope){
 const r=q(p);await r('source-label').selectOption(source);await r('scope-label').selectOption(scope);
 if(await r('write-label').isEnabled())await r('write-label').press('Enter');A.equal(await attr(p,'draft','source'),source);A.equal(await attr(p,'draft','scope'),scope);
}
async function check(p,result,criteria){
 const r=q(p);await r('check').press('Enter');A.equal(await attr(p,'result','pass'),String(result));
 for(const [criterion,ok] of Object.entries(criteria))
  A.equal(await r('result').locator('[data-criterion="'+criterion+'"]').getAttribute('data-ok'),String(ok),criterion);
}
async function canvasPick(p,index,tick,destination=null){
 const r=q(p);
 await r('slot').selectOption(slots[index]);await r('canvas').scrollIntoViewIfNeeded();
 const snapshot=await draft(p);const before=(await p.evaluate(()=>window.__casQA)).touch;
 const xy=await p.evaluate(async({slot,tick,destination})=>{
  const {getStudy}=await import('/src/classroom-adaptation-studio-model.js');
  const {projectClassroomAdaptationStudio,hitClassroomAdaptationStudio}=await import('/src/classroom-adaptation-studio-scene.js');
  const n=document.getElementById('cas-canvas'),r=n.getBoundingClientRect();
  const shape=projectClassroomAdaptationStudio(n.clientWidth,n.clientHeight,getStudy('guide'),
   {station:'compare',destination,viewpoint:'bridge',slot,readingOpened:true,allowedStations:['source']});
  for(const t of shape.targets){
   if(t.kind!=='position'||String(t.value)!==String(tick))continue;
   const tx=t.x+t.w/2,ty=t.y+t.h/2;
   const p=hitClassroomAdaptationStudio(shape,tx,ty);
   const x=r.left+n.clientLeft+tx,y=r.top+n.clientTop+ty;
   if(p?.kind==='position'&&String(p.value)===String(tick)&&document.elementFromPoint(x,y)===n)
    return {x,y,w:t.w,h:t.h};
  }
  return null;
 },{slot:slots[index],tick,destination});
 A.ok(xy&&xy.w>=44&&xy.h>=44,'known in-view position target: '+JSON.stringify(xy));
 await p.touchscreen.tap(xy.x,xy.y);
 A.equal((await p.evaluate(()=>window.__casQA)).touch,before+1);
 A.equal(await r('position').inputValue(),String(tick));
 A.deepEqual(await draft(p),snapshot,'trusted Canvas pick previews only');
}
async function read(p){
 const r=q(p);
 A.equal(await r('reading').locator('a[href]').count(),0);A.equal(await attr(p,'draft','read'),'false');
 await r('read').press('Enter');A.equal(await attr(p,'draft','read'),'true');
 A.equal(await r('reading').isVisible(),true);
 const links=await r('reading').locator('a[href^="https://"]').evaluateAll(v=>v.map(a=>[a.hostname,a.rel,a.target]));
 A.ok(links.length>=1&&links.every(([host,rel,target])=>host&&target==='_blank'&& /\bnoreferrer\b/.test(rel)&& /\bnoopener\b/.test(rel)),
  JSON.stringify(links));
}
async function watchAudio(p,includeFull){
 const r=q(p);
 await r('play-reference').press('Enter');await waitReceipt(p,'complete');
 A.equal(await attr(p,'proof','heard'),'reference');
 await r('play-mix').press('Enter');
 if(includeFull){
  await waitReceipt(p,'complete');A.equal(await attr(p,'proof','heard'),'mix,reference');
 }else{
  await waitReceipt(p,'playing');await r('stop').press('Enter');await waitReceipt(p,'stopped');
  A.equal(await attr(p,'proof','heard'),'reference');
 }
 A.equal(await attr(p,'result','pass'),null);
}
async function exercise(b,{deny=false,forced=false}={}){
 const p=await b.newPage({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce',forcedColors:forced?'active':'none'});
 const external=[],errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'
  ?r.continue():(external.push(r.request().url()),r.abort()));
 await p.addInitScript(({deny})=>{
  const z=window.__casQA={touch:0,audio:0,media:0,storage:0};
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  for(const k of ['AudioContext','webkitAudioContext'])if(window[k])window[k]=class extends window[k]{constructor(...args){super(...args);z.audio++;}};
  HTMLMediaElement.prototype.play=function(){z.media++;return Promise.reject(Error('No media archive performance expected'));};
  for(const k of ['setItem','removeItem','clear']){const f=Storage.prototype[k];Storage.prototype[k]=function(...args){z.storage++;return f.apply(this,args);};}
  addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.id==='cas-canvas')z.touch++;},true);
 },{deny});
 try{
  const r=q(p),normal=!deny&&!forced;
  A.equal((await p.goto(origin+route)).status(),200);
  A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  A.equal(await r('source-panel').isVisible(),true);
  A.equal(await r('canvas').isHidden(),!normal);
  A.equal(await r('fallback').isVisible(),!normal);
  A.equal(await r('compare-panel').isHidden(),true);A.equal(await r('label-panel').isHidden(),true);
  A.deepEqual(await draft(p),{first:'',second:'',third:'',source:'',scope:'',read:'false'});
  const cold=await draft(p);
  await r('stage-entry').press('Enter');A.equal(await active(p),'cas-stage-title');
  await r('stage-return').press('Enter');A.equal(await active(p),'cas-stage-entry');
  A.deepEqual(await draft(p),cold);
  A.equal(await p.evaluate(()=>window.__casQA.audio),0);
  A.equal(await attr(p,'proof','heard'),'');
  await read(p);
  if(normal){
   await travel(p,'compare');
   const guide=plan.guide;
   await canvasPick(p,0,guide.target[0]);await r('place').press('Enter');
   A.equal(await attr(p,'draft','first'),'6');
   await write(p,'second',guide.target[1]);await write(p,'third',guide.target[2]);
   await watchAudio(p,true);
   await travel(p,'label');
   await label(p,guide.source,'authentic'); await check(p,false,{placement:true,source:true,scope:false});
   A.equal(await attr(p,'proof','heard'),'mix,reference');
   await label(p,guide.opposite,'original'); await check(p,false,{placement:true,source:false,scope:true});
   await label(p,guide.source,'original'); await check(p,true,{placement:true,source:true,scope:true});
   await travel(p,'compare'); await write(p,'second',guide.foil[1]);
   A.equal(await attr(p,'result','pass'),null,'edit clears stale verdict');
   A.equal(await attr(p,'proof','heard'),'reference','only invariant reference receipt retained');
   await r('play-classroom').press('Enter');await waitReceipt(p,'playing');
   await write(p,'second',guide.target[1]);await waitReceipt(p,'stopped');
   A.equal(await attr(p,'proof','heard'),'reference','stale active classroom must not credit');
   await write(p,'second',guide.foil[1]);await travel(p,'label');
   await label(p,guide.source,'original');await check(p,false,{placement:false,source:true,scope:true});
  }else{
   const guide=plan.guide;await travel(p,'compare');
   for(let i=0;i<3;i++)await write(p,slots[i],guide.target[i]);
   await travel(p,'label');await label(p,guide.source,'original');await check(p,true,{placement:true,source:true,scope:true});
  }
  await p.locator('[data-cas-study=transfer]').press('Enter');
  A.equal(await r('source-panel').isVisible(),true);
  A.deepEqual(await draft(p),{first:'',second:'',third:'',source:'',scope:'',read:'false'});
  A.equal(await attr(p,'proof','heard'),'');
  const transfer=plan.transfer;
  await read(p);await travel(p,'compare');
  for(let i=0;i<3;i++)await write(p,slots[i],transfer.foil[i]);
  await travel(p,'label');await label(p,transfer.source,'original');await check(p,false,{placement:false,source:true,scope:true});
  await travel(p,'compare');
  if(normal)for(let i=0;i<3;i++)await write(p,slots[i],transfer.shift[i]);
  if(normal){await travel(p,'label');await label(p,transfer.source,'original');await check(p,false,{placement:false,source:true,scope:true});await travel(p,'compare');}
  for(let i=0;i<3;i++)await write(p,slots[i],transfer.target[i]);
  if(normal)await watchAudio(p,false);
  await travel(p,'label');await label(p,transfer.source,'universal');await check(p,false,{placement:true,source:true,scope:false});
  await label(p,transfer.source,'original');await check(p,true,{placement:true,source:true,scope:true});
  await r('reset').press('Enter');
  A.equal(await r('source-panel').isVisible(),true);
  A.deepEqual(await draft(p),{first:'',second:'',third:'',source:'',scope:'',read:'false'});
  A.equal(await attr(p,'proof','heard'),'');
  A.equal(await attr(p,'result','pass'),null);
  const z=await p.evaluate(()=>window.__casQA);
  A.deepEqual([z.media,z.storage],[0,0]);A.equal(z.audio>0,normal);
  A.deepEqual(external,[]);A.deepEqual(errors,[]);
  return {deny,forced,native320:true,independentAxes:true,transfer:true,proofRevoked:normal,actualTouch:normal,offlineOnly:true};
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
