'use strict';
// A native browser pathway from a Tide comparison to a fresh Hemiola room.
// Authored pulse-count oracles, native scheduling and DOM only: no room-model imports,
// answer injection, virtual clocks, physical-audio or learner evidence.
const A=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFile,realpath}=require('node:fs/promises');
const {resolve,extname,sep}=require('node:path');
const pw=require('playwright');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||0);
A.ok(['chromium','webkit'].includes(engine)&&Number.isInteger(port)&&port>=0&&port<=65535);
const source=resolve(__dirname,'..');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png'};
const tide='/compound-tide.html',hemiola='/hemiola-bridge.html',marker='#rhythm-route';
const b=(p,id)=>p.locator('#ctb-'+id),h=(p,id)=>p.locator('#hb-'+id);
const anchor=p=>b(p,'next-hemiola');
const take=(p,id)=>p.locator('[data-ctb-take="'+id+'"]');
const cell=(p,id)=>p.locator('[data-ctb-cell="'+id+'"]');
const playback=(p,id)=>p.locator('[data-hb-play="'+id+'"]');
const proof=(p,id)=>p.locator('[data-hb-proof="'+id+'"]');

async function serve(){
 const root=await realpath(process.env.QA_STATIC_DIR||source);
 const server=createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
   if(path==='/favicon.ico')return res.writeHead(204).end();
   const file=await realpath(resolve(root,'.'+path));
   if(!file.startsWith(root+sep))return res.writeHead(404).end();
   const bytes=await readFile(file);
   res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream',
    'Content-Length':bytes.length,'Cache-Control':'no-store'});
   res.end(req.method==='HEAD'?undefined:bytes);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise((yes,no)=>server.once('error',no).listen(port,'127.0.0.1',yes));
 return {built:root!==source,origin:'http://127.0.0.1:'+server.address().port,
  close:()=>new Promise((yes,no)=>server.close(err=>err?no(err):yes()))};
}

function probe(noCanvas){
 const q=window.__routeQA={starts:[],buffers:[],gains:[],clicks:[],keys:[],touches:[],storage:[],history:[],contexts:0};
 if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
 const id=e=>e.target.closest('#ctb-next-hemiola,#hb-return-tide')?.id||e.target.id||
  e.target.getAttribute('data-ctb-cell')||e.target.getAttribute('data-ctb-take')||e.target.getAttribute('data-hb-play');
 for(const [kind,field] of [['keydown','keys'],['click','clicks'],['touchstart','touches']]){
  document.addEventListener(kind,e=>{
   if(!e.isTrusted)return;
   const tag=id(e);if(!tag)return;
   q[field].push([tag,e.key||'']);
   if((tag==='ctb-next-hemiola'||tag==='hb-return-tide')&&(kind!=='keydown'||e.key==='Enter')){
    // Cross-document observation lives on the Playwright side, not in storage.
    console.debug('rhythm-journey-trusted:'+JSON.stringify([tag,kind,e.key||'']));
   }
  },true);
 }
 for(const name of ['setItem','removeItem','clear']){
  const native=Storage.prototype[name];
  Storage.prototype[name]=function(...args){q.storage.push(name);return native.apply(this,args);};
 }
 for(const name of ['replaceState','pushState']){
  const native=History.prototype[name];
  History.prototype[name]=function(...args){q.history.push(name);return native.apply(this,args);};
 }
 const seen=new WeakMap();
 const contextId=c=>{if(!seen.has(c))seen.set(c,++q.contexts);return seen.get(c);};
 const oscStart=OscillatorNode.prototype.start;
 OscillatorNode.prototype.start=function(when,...rest){
  const r=oscStart.call(this,when,...rest);
  q.starts.push({when,hz:this.frequency.value,context:contextId(this.context)});return r;
 };
 const bufStart=AudioBufferSourceNode.prototype.start,bufStop=AudioBufferSourceNode.prototype.stop;
 const receipts=new WeakMap();
 AudioBufferSourceNode.prototype.start=function(origin,...rest){
  const r=bufStart.call(this,origin,...rest);
  const c=this.context,row={origin,loop:this.loop,length:this.buffer?.length,
   context:contextId(c),sampleRate:c.sampleRate,duration:this.buffer?.duration,stops:[],end:null};
  receipts.set(this,row);q.buffers.push(row);
  this.addEventListener('ended',e=>{row.end={clock:c.currentTime,trusted:e.isTrusted};},{once:true});
  return r;
 };
 AudioBufferSourceNode.prototype.stop=function(when,...rest){
  const r=bufStop.call(this,when,...rest);
  receipts.get(this)?.stops.push(when??null);return r;
 };
 const ramp=AudioParam.prototype.linearRampToValueAtTime;
 AudioParam.prototype.linearRampToValueAtTime=function(value,when){
  const r=ramp.call(this,value,when);q.gains.push({value,when});return r;
 };
 const C=window.AudioContext??window.webkitAudioContext;
 if(C){
  const resume=C.prototype.resume;
  C.prototype.resume=function(...args){contextId(this);return resume.apply(this,args);};
 }
}

async function open(browser,app,input){
 const noCanvas=input==='keyboard';
 const context=await browser.newContext({viewport:{width:320,height:568},reducedMotion:'reduce',
  forcedColors:noCanvas?'active':'none',serviceWorkers:'block',hasTouch:!noCanvas});
 try{
  const p=await context.newPage(),issues=[],requests=[],trusted=[];
  p.setDefaultTimeout(6500);
  p.on('pageerror',e=>issues.push(e.message));
  p.on('console',m=>{
   if(m.type()==='error')issues.push(m.text());
   const pre='rhythm-journey-trusted:';
   if(m.text().startsWith(pre))trusted.push(JSON.parse(m.text().slice(pre.length)));
  });
  p.on('response',r=>{if(r.status()>=400)issues.push(r.status()+' '+r.url());});
  await context.route('**/*',r=>{
   const q=r.request(),u=new URL(q.url());
   if(!['GET','HEAD'].includes(q.method())||u.origin!==app.origin){issues.push(q.method()+' '+u.href);return r.abort();}
   if(q.isNavigationRequest())requests.push(u.pathname+u.search);
   return r.continue();
  });
  await p.addInitScript(probe,noCanvas);
  return {p,context,issues,requests,trusted,noCanvas};
 }catch(e){await context.close();throw e;}
}
const use=(loc,input)=>input==='touch'?loc.tap():loc.press('Enter');
const focus=(p,id)=>p.waitForFunction(id=>document.activeElement?.id===id,id);
const twoFrames=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const noLink=async p=>A.equal(await anchor(p).count(),0,'unexpected course route before current exact compare');
const sizes=async p=>A.deepEqual(await p.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth]),[320,568,320]);
const quiet=async p=>A.deepEqual(await p.evaluate(()=>[
 __routeQA.starts.length,__routeQA.buffers.length,__routeQA.contexts,__routeQA.storage.length,
 __routeQA.history.length,localStorage.length,sessionStorage.length]),[0,0,0,0,0,0,0]);
const withoutWrites=async p=>A.deepEqual(await p.evaluate(()=>[
 __routeQA.storage.length,__routeQA.history.length,localStorage.length,sessionStorage.length]),[0,0,0,0]);
const marks=p=>p.locator('[data-ctb-cell][aria-pressed=true]').evaluateAll(ns=>ns.map(n=>+n.dataset.ctbCell));
async function startTide(p){
 await p.locator('[data-tick="11"]').waitFor();
 A.ok(await b(p,'root').isHidden());
 A.ok(await p.locator('#ct-transfer').isDisabled());
 A.ok(await p.locator('#ct-blind-continue').isHidden());
 await noLink(p);await sizes(p);await quiet(p);
}
async function blankBlind(p){
 await noLink(p);
 A.deepEqual(await marks(p),[]);
 for(const id of ['commit','compare','stop'])A.ok(await b(p,id).isDisabled(),id+' enabled before fresh audio');
 A.ok(await b(p,'feedback').isHidden());
 const state=await b(p,'own').textContent();
 A.equal((state.match(/尚无完整试听/g)||[]).length,2);
 A.equal((state.match(/尚未提交/g)||[]).length,2);
}

async function compareTake(p,key,input,shift=0){
 if(key==='b')await use(take(p,key),input);
 await noLink(p);
 A.ok(await b(p,'commit').isDisabled());
 A.deepEqual(await marks(p),[]);
 const before=await p.evaluate(()=>[__routeQA.starts.length,__routeQA.gains.length,__routeQA.buffers.length]);
 await use(b(p,'play'),input);
 await p.waitForFunction(()=>document.getElementById('ctb-status')?.textContent.includes('已完整播放'),null,{timeout:9000});
 const native=await p.evaluate(([s,g,o])=>({
  starts:__routeQA.starts.slice(s),gains:__routeQA.gains.slice(g),buffers:__routeQA.buffers.slice(o)
 }),before);
 A.equal(native.starts.length,20);
 const low=native.starts.filter(x=>x.hz===180),upper=native.starts.filter(x=>x.hz!==180);
 A.equal(low.length,12);A.equal(upper.length,8);
 const at=low[0].when;
 A.ok(low.every((x,i)=>Math.abs(x.when-at-.25*i)<1e-6));
 const heard=native.gains.filter(x=>x.value===.15).map(g=>low.findIndex(x=>Math.abs(g.when-x.when-.006)<1e-6));
 A.deepEqual(heard,heard.length===4?[0,3,6,9]:[0,2,4,6,8,10]);
 A.equal(native.buffers.length,1);
 const marker=native.buffers[0];
 A.ok(marker.loop&&marker.length===1&&marker.end?.trusted,'natural Web Audio marker missing');
 A.ok(Math.abs(marker.origin-at)<1e-6&&marker.stops.length===1&&Math.abs(marker.stops[0]-at-3)<1e-6);
 A.ok(marker.end.clock+128/marker.sampleRate>=at+3-.000001);
 const chosen=heard.map(i=>i+shift);
 A.ok(chosen.every(i=>i>=0&&i<12));
 for(const i of chosen)await use(cell(p,i),input);
 A.deepEqual(await marks(p),chosen);
 await noLink(p);
 await use(b(p,'commit'),input);
 await noLink(p);
 return {heard,upper:upper.map(n=>[Math.round((n.when-at)*48000),n.hz]),context:marker.context};
}

async function pair(p,input,wrong=false){
 const a=await compareTake(p,'a',input,wrong?1:0);
 A.ok(await b(p,'compare').isDisabled(),'only one take enabled comparison');
 const z=await compareTake(p,'b',input);
 A.ok(await b(p,'compare').isEnabled());
 A.deepEqual(a.upper,z.upper);
 A.equal(a.context,z.context);
 const observedPulseCounts=[a.heard.length,z.heard.length].sort((x,y)=>x-y);
 A.deepEqual(observedPulseCounts,[4,6]);
 await use(b(p,'compare'),input);
 await focus(p,'ctb-feedback');
 A.match(await b(p,'feedback').textContent(),wrong?/再对照两个低层的实际拍头/:/两种听法都标对了/);
 if(wrong)await noLink(p);
 return {observedPulseCounts,nativeNaturalCompletions:2};
}

async function coldHemiola(p,noCanvas){
 await p.waitForFunction(renderer=>document.querySelector('#hb-stage-shell')?.dataset.renderer===renderer,noCanvas?'native':'canvas');
 await twoFrames(p);await sizes(p);
 A.ok(await h(p,'open').isEnabled());
 A.ok(await h(p,'score-head').isHidden());
 A.equal(await h(p,'score').locator('li').count(),0);
 A.equal(await h(p,'draft').getAttribute('data-marks'),'');
 A.equal(await h(p,'feedback').getAttribute('data-passed'),null);
 A.ok(await h(p,'check').isDisabled());
 for(const id of ['score','a','b']){
  A.equal(await proof(p,id).getAttribute('data-complete'),'false');
  A.ok(await playback(p,id).isDisabled());
 }
 await quiet(p);
}
async function naturalHemiola(p,id){
 const before=await p.evaluate(()=>__routeQA.buffers.length);
 await playback(p,id).press('Enter');
 await p.waitForFunction(id=>document.querySelector('[data-hb-proof="'+id+'"]')?.dataset.complete==='true',id,{timeout:9500});
 const starts=await p.evaluate(n=>__routeQA.buffers.slice(n),before);
 A.equal(starts.length,1);
 const row=starts[0];A.ok(row.length>1000&&row.duration>1&&row.end?.trusted);
 A.ok(row.end.clock+128/row.sampleRate>=row.origin+row.duration-.000001);
}
async function enterScore(p,input,correct){
 await use(h(p,'open'),input);
 A.ok(await h(p,'score-head').isVisible());
 const printed=await h(p,'score').locator('[data-beat]').evaluateAll(ns=>ns.map(n=>[+n.dataset.beat,+n.dataset.bar,+n.dataset.barBeat]));
 A.deepEqual(printed,[[1,1,1],[2,1,2],[3,1,3],[4,2,1],[5,2,2],[6,2,3],[7,3,1],[8,3,2]]);
 A.ok(await h(p,'check').isDisabled());
 await quiet(p);
 if(!correct)return {openScore:true,originalBars:printed.filter(n=>n[2]===1).map(n=>n[0]),targetCorrection:null};
 for(const id of ['score','a','b'])await naturalHemiola(p,id);
 const write=async(requested,version)=>{
  const old=(await h(p,'pending').getAttribute('data-marks')).split(',').filter(Boolean).map(Number);
  for(const n of [...old.filter(n=>!requested.includes(n)),...requested.filter(n=>!old.includes(n))])
   await p.locator('[data-hb-beat="'+n+'"]').press('Space');
  await h(p,'take').selectOption(version);await h(p,'return').selectOption('7');
  await h(p,'basis').selectOption('accent-placement');
  A.equal(await h(p,'pending').getAttribute('data-marks'),requested.join(','));
  await h(p,'write').press('Enter');
  A.equal(await h(p,'draft').getAttribute('data-marks'),requested.join(','));
  A.equal(await h(p,'feedback').getAttribute('data-passed'),null);
  await h(p,'check').press('Enter');
 };
 await write([1,4,6],'b');
 A.equal(await h(p,'feedback').getAttribute('data-passed'),'false');
 await write([1,3,5],'a');
 A.equal(await h(p,'feedback').getAttribute('data-passed'),'true');
 await withoutWrites(p);
 return {openScore:true,originalBars:printed.filter(n=>n[2]===1).map(n=>n[0]),targetCorrection:true,nativeTargetReplays:3};
}

async function journey(browser,app,input){
 const {p,context,issues,requests,trusted,noCanvas}=await open(browser,app,input);
 try{
  A.equal((await p.goto(app.origin+tide)).status(),200);
  await startTide(p);
  await use(p.locator('#ct-blind-open'),input);await focus(p,'ctb-controls');
  await blankBlind(p);await quiet(p);
  A.equal(await b(p,'fallback').isVisible(),noCanvas);
  const full=input==='keyboard';
  if(full){
   await pair(p,input,true);
   await use(b(p,'new'),input);await blankBlind(p);
  }
  const comparison=await pair(p,input);
  const next=anchor(p);
  A.equal(await next.getAttribute('href'),'./hemiola-bridge.html#rhythm-route');
  A.ok(await next.isVisible());
  const rect=await next.boundingBox();A.ok(Math.min(rect.width,rect.height)>=43.999);
  const aBefore=await p.evaluate(()=>[__routeQA.starts.length,__routeQA.buffers.length]);
  if(full){
   // A valid edit invalidates the old route before a newly explicit comparison.
   // The same record keeps the natural audio receipt; neither edit alone can
   // republish the route or navigate.
   await use(cell(p,11),input);await noLink(p);
   await use(cell(p,11),input);await noLink(p);
   await use(b(p,'commit'),input);await noLink(p);
   await use(b(p,'compare'),input);
   A.ok(await next.isVisible());await focus(p,'ctb-feedback');
   await p.keyboard.press('Tab');
   A.equal(await next.evaluate(n=>document.activeElement===n),true,'next action is not next on native Tab');
  }
  A.deepEqual(await p.evaluate(()=>[__routeQA.starts.length,__routeQA.buffers.length]),aBefore);
  await withoutWrites(p);
  A.equal(p.url(),app.origin+tide);
  const from=await p.evaluate(()=>performance.timeOrigin);
  await Promise.all([p.waitForURL(app.origin+hemiola+marker),full?p.keyboard.press('Enter'):next.tap()]);
  await coldHemiola(p,noCanvas);await focus(p,'rhythm-route');
  A.ok(await p.locator('#rhythm-route').isVisible());
  A.notEqual(await p.evaluate(()=>performance.timeOrigin),from);
  const after=await p.evaluate(()=>performance.timeOrigin);
  const target=await enterScore(p,input,full);
  const ret=h(p,'return-tide');
  A.equal(await ret.getAttribute('href'),'./compound-tide.html');
  A.ok(await ret.isVisible());
  await Promise.all([p.waitForURL(app.origin+tide),use(ret,input)]);
  await startTide(p);
  A.notEqual(await p.evaluate(()=>performance.timeOrigin),after);
  await use(p.locator('#ct-blind-open'),input);await focus(p,'ctb-controls');await blankBlind(p);
  await quiet(p);
  A.deepEqual(issues,[]);
  A.deepEqual(requests,[tide,hemiola,tide]);
  for(const tag of ['ctb-next-hemiola','hb-return-tide']){
   A.ok(trusted.some(x=>x[0]===tag&&x[1]===(full?'keydown':'touchstart')),'missing genuine navigation event '+tag);
   A.ok(trusted.some(x=>x[0]===tag&&x[1]==='click'),'missing genuine activation '+tag);
  }
  return {input,wrongPairRejected:full,renewedPairBlank:full,editedComparisonRevoked:full,
   correctPairCompared:true,...comparison,landingFocused:true,quietUntilAction:true,
   independentTargetDraft:true,...target,explicitFreshReturn:true,documentRequests:requests,
   storageWrites:0,minimumLinkTarget:Math.min(rect.width,rect.height)};
 }finally{await context.close();}
}

async function direct(browser,app){
 const {p,context,issues,noCanvas}=await open(browser,app,'keyboard');
 try{
  const targets=[['normal',''],['otherFragment','#hb-stage-title'],['wrongMarker','#rhythm-route-extra']];
  for(const [,hash] of targets){
   // Fresh document; ordinary URL behavior may focus its own named target.
   await p.goto('about:blank');
   A.equal((await p.goto(app.origin+hemiola+hash)).status(),200);
   await coldHemiola(p,noCanvas);
   A.ok(await p.locator('#hb-rhythm-arrival').isHidden());
   A.ok(await h(p,'return-tide').isHidden());
   A.notEqual(await p.evaluate(()=>document.activeElement?.id),'rhythm-route');
  }
  A.deepEqual(issues,[]);
  return Object.fromEntries(targets.map(([key])=>[key,true]));
 }finally{await context.close();}
}

(async()=>{
 const app=await serve();let browser;
 try{
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
  const routes=[];
  for(const input of ['keyboard','touch'])routes.push(await journey(browser,app,input));
  console.log(JSON.stringify({engine,version:browser.version(),serve:app.built?'static':'source',
   viewport:[320,568],routes,direct:await direct(browser,app),physical:false}));
 }finally{try{await browser?.close();}finally{await app.close();}}
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
