'use strict';

// Native browsing evidence for the optional *silent*, authored practice rail.
// Model constants below deliberately do not import or evaluate production grading.
const A=require('node:assert/strict');
const {readFile,realpath}=require('node:fs/promises');
const {createServer}=require('node:http');
const path=require('node:path');
const pw=require('playwright');
const engine=process.env.QA_BROWSER||'chromium';
const port=Number(process.env.QA_PORT||0);
A.ok(['chromium','webkit'].includes(engine)&&Number.isInteger(port)&&port>=0&&port<=65535);
const root=path.resolve(__dirname,'..');
const room='/bowing-rail-studio.html';
const mime={
 '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.svg':'image/svg+xml','.png':'image/png','.jpeg':'image/jpeg','.jpg':'image/jpeg','.webp':'image/webp'
};
async function serve(){
 const dir=await realpath(process.env.QA_STATIC_DIR||root);
 const server=createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const urlPath=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
   if(urlPath==='/favicon.ico')return res.writeHead(204).end();
   const f=await realpath(path.resolve(dir,'.'+urlPath));
   if(!f.startsWith(dir+path.sep))return res.writeHead(404).end();
   const bytes=await readFile(f);
   res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream',
    'Content-Length':bytes.length,'Cache-Control':'no-store'}).end(req.method==='HEAD'?undefined:bytes);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise((yes,no)=>server.once('error',no).listen(port,'127.0.0.1',yes));
 return {dir,server,origin:'http://127.0.0.1:'+server.address().port};
}

function instrument(noCanvas){
 const q=window.__m416QA={audio:[],plays:[],storage:[],history:[],touches:[],keys:[]};
 if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
 const control=e=>e.target?.closest('[id]')?.id??null;
 document.addEventListener('touchstart',e=>{if(e.isTrusted)q.touches.push(control(e));},{capture:true,passive:true});
 document.addEventListener('keydown',e=>{if(e.isTrusted)q.keys.push([control(e),e.key]);},true);
 document.addEventListener('play',e=>q.plays.push(control(e)),true);
 for(const name of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext']){
  const Ctor=window[name];
  if(typeof Ctor==='function')window[name]=new Proxy(Ctor,{
   construct(target,args,newTarget){q.audio.push(name);return Reflect.construct(target,args,newTarget);}
  });
 }
 for(const name of ['setItem','removeItem','clear']){
  const fn=Storage.prototype[name];
  Storage.prototype[name]=function(...args){q.storage.push(name);return fn.apply(this,args);};
 }
 for(const name of ['pushState','replaceState']){
  const fn=History.prototype[name];
  History.prototype[name]=function(...args){q.history.push(name);return fn.apply(this,args);};
 }
}

async function fresh(browser,origin,noCanvas,obs){
 const context=await browser.newContext({
  viewport:{width:320,height:568},reducedMotion:'reduce',hasTouch:!noCanvas,
  forcedColors:noCanvas?'active':'none',serviceWorkers:'block'
 });
 try{
  const p=await context.newPage();
  p.setDefaultTimeout(7500);
  p.on('pageerror',e=>obs.errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')obs.errors.push(m.text());});
  p.on('response',r=>{if(r.status()>=400)obs.http.push([r.status(),r.url()]);});
  await p.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url());
   const same=u.origin===origin,goodMethod=['GET','HEAD'].includes(req.method());
   if(!same)obs.external.push([req.method(),req.url()]);
   if(!goodMethod)obs.methods.push([req.method(),req.url()]);
   if(req.resourceType()==='media'||/\.(wav|flac|ogg|mp3|mp4|webm)$/i.test(u.pathname))obs.media.push(req.url());
   return same&&goodMethod?route.continue():route.abort();
  });
  await p.addInitScript(instrument,noCanvas);
  A.equal((await p.goto(origin+room))?.status(),200);
  await p.locator('#brs-direction option').nth(2).waitFor({state:'attached'});
  return {context,p};
 }catch(e){await context.close();throw e;}
}
const annex=p=>p.locator('#m416');
const summary=p=>annex(p).locator(':scope > summary');
const act=(e,noCanvas)=>noCanvas?e.press('Enter'):e.tap();

async function effectsAbsent(p){
 const observed=await p.evaluate(()=>({
  audio:__m416QA.audio,plays:__m416QA.plays,storage:__m416QA.storage,history:__m416QA.history,
  stores:[localStorage.length,sessionStorage.length]
 }));
 A.deepEqual(observed,{audio:[],plays:[],storage:[],history:[],stores:[0,0]});
}
async function workshop(p){
 return p.evaluate(()=>{
  const el=id=>document.getElementById('brs-'+id);
  return {
   controls:['mode','direction','start-tick','start-pos','end-tick','end-pos','selected-stroke','voice']
    .map(k=>[k,el(k).value]),
   muted:el('muted').checked,
   readiness:['plain','play','stop','check','transfer'].map(k=>[k,el(k).disabled]),
   text:['title','score-text','strokes','audio','result','errors'].map(k=>[k,el(k).textContent.trim()]),
   oldResult:el('result').getAttribute('data-pass'),
   url:location.pathname+location.search+location.hash
  };
 });
}
async function fit(p){
 const vp=await p.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth]);
 A.deepEqual(vp,[320,568,320],'no viewport-width overflow');
 const controls=await annex(p).locator('summary,button,select').evaluateAll(nodes=>
  nodes.filter(e=>e.getClientRects().length).map(e=>{
   const b=e.getBoundingClientRect();return [e.id||e.textContent.trim(),b.width,b.height,b.left,b.right];
  }));
 A.ok(controls.length>=7,'annex control inventory');
 for(const x of controls)A.ok(x[1]>=43.99&&x[2]>=43.99&&x[3]>=-.01&&x[4]<=320.01,
  'touch target undersized or clipped: '+JSON.stringify(x));
 return Math.min(...controls.map(([,w,h])=>Math.min(w,h)));
}
async function trueTab(p,from,target){
 await from.focus();
 for(let n=1;n<=15;n++){
  await p.keyboard.press('Tab');
  if(await target.evaluate(e=>e===document.activeElement)){
   const [style,width]=await target.evaluate(e=>{
    const s=getComputedStyle(e);return [s.outlineStyle,Number.parseFloat(s.outlineWidth)];
   });
   A.ok(style!=='none'&&width>=2,'no visible forced-color focus cue');
   return n;
  }
 }
 A.fail('no forward Tab route from summary into keyboard controls');
}
async function bitmap(canvas){
 return canvas.evaluate(e=>{
  const c=e.getContext('2d');
  if(!c||!e.width||!e.height)return null;
  const data=c.getImageData(0,0,e.width,e.height).data;
  let h=2166136261;
  for(let i=0;i<data.length;i+=67)h=Math.imul(h^data[i],16777619);
  return h>>>0;
 });
}

const bd=(p,key)=>p.locator('#bd-'+key);
const railPosition=(p,value)=>bd(p,'rail').locator('[data-bd-position="'+value+'"]');
const cases={
 guide:{ endpoints:[2,14],direction:1,duration:[2,3,1],joints:[6,12],equalShare:[6,10],reserve:10,minimumReserve:6 },
 transfer:{ endpoints:[22,4],direction:-1,duration:[1,3,2],joints:[19,10],equalShare:[16,10],reserve:4,minimumReserve:4 }
};

function intervals({endpoints:[first,end],direction}, [one,two]){
 const points=[first,one,two,end];
 return points.slice(1).map((to,i)=>(to-points[i])*direction);
}
function isProportional(spans,times){
 return spans.every((s,i)=>s*times[0]===spans[0]*times[i]);
}
const sum=values=>values.reduce((a,b)=>a+b,0);

async function selectCase(p,id,noCanvas){
 await act(bd(p,'case-'+id),noCanvas);
 A.equal(await bd(p,'case-'+id).getAttribute('aria-pressed'),'true');
 const other=id==='guide'?'transfer':'guide';
 A.equal(await bd(p,'case-'+other).getAttribute('aria-pressed'),'false');
}
async function draft(p,expected){
 const d=await bd(p,'draft').evaluate(e=>({...e.dataset}));
 A.deepEqual([d.first,d.second],expected.map(String),'draft coordinates');
}
async function noReceipt(p){
 A.ok(await bd(p,'feedback').isHidden(),'requires explicit compare');
 A.equal(await bd(p,'feedback').getAttribute('data-passed'),null);
 A.equal(await annex(p).locator('[data-bd-allocation]').count(),0,'segment verdict leaked before comparison');
}
async function cold(p){await draft(p,['','']);await noReceipt(p);A.ok(await bd(p,'check').isDisabled());}

function independentTarget(b,value){
 // Separate from the imported/production hit-test function. This follows the
 // public view contract: 25 non-overlapping positions, centered row packing,
 // 16px total side inset and 5px between the minimum 44px controls.
 const n=25,gap=5,cols=Math.min(n,Math.max(1,Math.floor((b.width-11)/49)));
 const rows=Math.ceil(n/cols),w=Math.min(62,(b.width-16-(cols-1)*gap)/cols),h=44;
 const start=(b.width-cols*w-(cols-1)*gap)/2;
 return {
  x:b.x+start+value%cols*(w+gap)+w/2,
  y:b.y+b.height-10-rows*h-(rows-1)*gap+Math.floor(value/cols)*(h+gap)+h/2,w,h
 };
}
async function stage(p,which,value,noCanvas){
 const selector=which===0?'joint-one':'joint-two';
 await act(bd(p,selector),noCanvas);
 A.equal(await bd(p,selector).getAttribute('aria-pressed'),'true');
 if(noCanvas){
  await act(railPosition(p,value),true);
  return false;
 }
 const canvas=bd(p,'canvas');
 await canvas.scrollIntoViewIfNeeded();
 let b=await canvas.boundingBox();
 A.ok(b&&b.width>100&&b.height>200,'usable drawn scene');
 let xy=independentTarget(b,value);
 if(xy.y<20||xy.y>540){
  // Scrolling affects visibility, never app state. Input is still delivered
  // by the browser's touchscreen path using the re-read CSS bounds.
  await p.evaluate(y=>window.scrollBy(0,y-innerHeight*.56),xy.y);
  b=await canvas.boundingBox();
  A.ok(b);
  xy=independentTarget(b,value);
 }
 A.ok(xy.w>=43.99&&xy.h>=43.99&&xy.x>0&&xy.x<320&&xy.y>0&&xy.y<568,
  'drawn choice outside viewport: '+JSON.stringify(xy));
 const prior=await bitmap(canvas);
 A.notEqual(prior,null);
 await p.touchscreen.tap(xy.x,xy.y);
 const at=await bd(p,'draft').getAttribute(which===0?'data-first':'data-second');
 A.equal(at,String(value),'trusted projected pointer changed intended joint');
 return prior!==await bitmap(canvas);
}
async function verifyAllocations(p,distances,durations){
 const loc=annex(p).locator('[data-bd-allocation]');
 A.equal(await loc.count(),distances.length);
 const rows=await loc.evaluateAll(es=>es.map(e=>[Number(e.dataset.bdAllocation),Number(e.dataset.distance),Number(e.dataset.duration)]));
 A.deepEqual(rows,distances.map((d,i)=>[i,d,durations[i]]),'displayed travel vs duration');
 for(let i=0;i<distances.length;i++)A.ok(await loc.nth(i).isVisible());
}
async function result(p,want,noCanvas){
 const check=bd(p,'check');
 A.ok(await check.isEnabled());
 await act(check,noCanvas);
 const f=bd(p,'feedback');
 await f.waitFor();
 A.equal(await f.getAttribute('data-passed'),String(want.every(Boolean)));
 for(const [i,key] of ['order','proportional'].entries()){
  A.equal(await f.locator('[data-axis="'+key+'"]').getAttribute('data-pass'),String(want[i]),key);
 }
}
async function runCase(p,id,noCanvas){
 const fixture=cases[id];
 const good=intervals(fixture,fixture.joints),equal=intervals(fixture,fixture.equalShare);
 A.ok(good.every(x=>x>0)&&equal.every(x=>x>0));
 A.equal(sum(good),sum(equal),'foil must preserve total travel');
 A.equal(sum(good),Math.abs(fixture.endpoints[1]-fixture.endpoints[0]));
 A.ok(isProportional(good,fixture.duration)&&!isProportional(equal,fixture.duration));
 A.equal(new Set(equal).size,1,'foil assigns one equal share per note');
 await selectCase(p,id,noCanvas);
 await cold(p);
 const read=await bd(p,'brief').evaluate(e=>['start','end','reserve','minimumReserve'].map(k=>Number(e.dataset[k])));
 A.deepEqual(read,[...fixture.endpoints,fixture.reserve,fixture.minimumReserve]);
 A.deepEqual(await bd(p,'notes').locator('[data-duration]').evaluateAll(es=>es.map(e=>Number(e.dataset.duration))),fixture.duration);
 A.equal(await bd(p,'rail').locator('[data-bd-position]').count(),25);
 const visual=[];
 visual.push(await stage(p,0,fixture.equalShare[0],noCanvas));
 await draft(p,[fixture.equalShare[0],'']);
 await noReceipt(p);
 A.ok(await bd(p,'check').isDisabled(),'one joint is incomplete');
 visual.push(await stage(p,1,fixture.equalShare[1],noCanvas));
 await draft(p,fixture.equalShare);
 await noReceipt(p);
 await result(p,[true,false],noCanvas);
 await verifyAllocations(p,equal,fixture.duration);

 const swapped=[fixture.joints[1],fixture.joints[0]];
 for(let i=0;i<swapped.length;i++)visual.push(await stage(p,i,swapped[i],noCanvas));
 await draft(p,swapped);
 await noReceipt(p);
 await result(p,[false,false],noCanvas);
 await verifyAllocations(p,[],fixture.duration);

 for(let i=0;i<fixture.joints.length;i++)visual.push(await stage(p,i,fixture.joints[i],noCanvas));
 await draft(p,fixture.joints);
 await noReceipt(p);
 await result(p,[true,true],noCanvas);
 await verifyAllocations(p,good,fixture.duration);
 return {
  direction:fixture.direction,endpoints:fixture.endpoints,durations:fixture.duration,joints:fixture.joints,
  travel:sum(good),distancePerSegment:good,foilDistancePerSegment:equal,reserve:fixture.reserve,
  sameTotalWrongRejected:true,swappedJointsRejected:true,proportionalPassed:true,
  bitmapUpdates:visual.filter(Boolean).length
 };
}

async function verifyRoving(p){
 await bd(p,'joint-two').press('Enter');
 await p.keyboard.press('Tab');
 const focused=async n=>A.ok(await railPosition(p,n).evaluate(e=>e===document.activeElement),'rail focus '+n);
 await focused(2);
 const zero=bd(p,'rail').locator('button[tabindex="0"]');
 A.equal(await zero.count(),1);
 await p.keyboard.press('ArrowRight');await focused(3);
 await p.keyboard.press('Home');await focused(0);
 await p.keyboard.press('End');await focused(24);
 A.equal(await zero.getAttribute('data-bd-position'),'24');
 await cold(p); // navigation alone is not an edit
 return 3;
}

async function exercise(browser,origin,obs,noCanvas){
 const {p,context}=await fresh(browser,origin,noCanvas,obs);
 try{
  A.equal(await annex(p).getAttribute('open'),null,'opt-in by native details');
  A.ok(await bd(p,'check').isHidden());
  // A staged field in the prior exercise must not move, and the new practice
  // must never write/grade/play the prior score. Reload starts a separate trial.
  await p.locator('#brs-start-pos').selectOption('3');
  const original=await workshop(p);
  await effectsAbsent(p);
  await act(summary(p),noCanvas);
  await bd(p,'case-guide').waitFor();
  await cold(p);
  if(noCanvas){
   A.ok(await bd(p,'fallback').isVisible());
   A.ok(await bd(p,'canvas').isHidden());
  }else{
   A.ok(await bd(p,'canvas').isVisible());
   A.ok(await bd(p,'fallback').isHidden());
  }
  const focusTraversal=noCanvas?await trueTab(p,summary(p),bd(p,'case-guide')):0;
  const keyboardRailMoves=noCanvas?await verifyRoving(p):0;
  const minimumHitArea=await fit(p);
  const guide=await runCase(p,'guide',noCanvas);
  const transfer=await runCase(p,'transfer',noCanvas);
  await selectCase(p,'guide',noCanvas);
  await draft(p,cases.guide.joints);
  A.equal(await bd(p,'feedback').getAttribute('data-passed'),'true');
  await selectCase(p,'transfer',noCanvas);
  await draft(p,cases.transfer.joints);
  A.equal(await bd(p,'feedback').getAttribute('data-passed'),'true');
  await act(bd(p,'reset'),noCanvas);
  await cold(p);
  await selectCase(p,'guide',noCanvas);
  await draft(p,cases.guide.joints);
  A.equal(await bd(p,'feedback').getAttribute('data-passed'),'true');
  await selectCase(p,'transfer',noCanvas);
  await cold(p);
  A.deepEqual(await workshop(p),original,'prior exercise changed before reload');
  await effectsAbsent(p);
  await fit(p);
  const q=await p.evaluate(()=>({
   canvas:__m416QA.touches.filter(x=>x==='bd-canvas').length,
   native:__m416QA.keys.filter(([id,k])=>id?.startsWith('bd-')&&k==='Enter').length,
   tab:__m416QA.keys.filter(([,k])=>k==='Tab').length
  }));
  if(noCanvas){
   A.equal(q.canvas,0);
   A.ok(q.native>=17&&q.tab>=1,'actual keyboard interactions absent');
  }else{
   A.ok(q.canvas>=12,'actual touchscreen canvas edits absent');
   A.ok(guide.bitmapUpdates>=5&&transfer.bitmapUpdates>=5,'rendered joint flags did not update');
  }

  A.equal((await p.reload())?.status(),200);
  await p.locator('#brs-direction option').nth(2).waitFor({state:'attached'});
  A.equal(await annex(p).getAttribute('open'),null,'reload should not restore open state');
  const freshOriginal=await workshop(p);
  await act(summary(p),noCanvas);
  await bd(p,'case-guide').waitFor();
  await cold(p);
  await selectCase(p,'transfer',noCanvas);
  await cold(p);
  await effectsAbsent(p);
  A.deepEqual(await workshop(p),freshOriginal);
  return {
   input:noCanvas?'keyboard':'touch',renderer:noCanvas?'native-fallback':'canvas',minimumHitArea,
   guide,transfer,focusTraversal,keyboardRailMoves,canvasTouches:q.canvas,nativeEnter:q.native,
   explicitCompare:true,priorWorkshopUnchanged:true,coldResetAndReload:true,audioContexts:0,storageWrites:0
  };
 }finally{await context.close();}
}
(async()=>{
 let local,browser;
 try{
  local=await serve();
  browser=await pw[engine].launch({
   executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   args:engine==='chromium'?['--disable-dev-shm-usage']:[]
  });
  const observed={errors:[],http:[],external:[],methods:[],media:[]};
  const touch=await exercise(browser,local.origin,observed,false);
  const keyboard=await exercise(browser,local.origin,observed,true);
  A.deepEqual(observed,{errors:[],http:[],external:[],methods:[],media:[]});
  console.log(JSON.stringify({
   engine,version:browser.version(),serve:local.dir===root?'source':'static',viewport:[320,568],
   touch,keyboard,observed,authoredSilentPlanningOnly:true,physicalBowOrLearningVerified:false
  }));
 }finally{
  await browser?.close();
  if(local?.server.listening)await new Promise((yes,no)=>local.server.close(error=>error?no(error):yes()));
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
