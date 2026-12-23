'use strict';
// M441 synthetic overdub handoff. Independent fixture truth, native inputs,
// the actual played browser buffers, and a frame-exact native offline oracle.
const A=require('node:assert/strict');
const fs=require('node:fs/promises');
const {createServer}=require('node:http');
const P=require('node:path');
const PW=require('playwright');
const engine=process.env.QA_BROWSER||'chromium';
A.ok(['chromium','webkit'].includes(engine));
const R=48000, pagePath='/s06-production-handoff.html', here=P.resolve(__dirname,'..');
const assetNames=['/src/overdub-handoff-audio.js','/src/overdub-handoff-game.js','/src/overdub-handoff-model.js','/src/overdub-handoff-view.js','/src/overdub-handoff.css'];
const LAB={
 guide:{frames:72000,want:960,marker:11040,required:12000,
  bed:[[0,9600,48],[0,9600,55],[12000,9600,53],[12000,9600,57],[24000,9600,55],[24000,9600,59],[36000,9600,48],[36000,9600,55],[48000,12000,48],[48000,12000,60]],
  take:[[11136,7300,72],[22920,7800,74],[35260,6200,76],[47040,8400,67]], prior:[2,77]},
 transfer:{frames:84000,want:-720,marker:15120,required:14400,
  bed:[[0,11520,52],[0,11520,59],[14400,11520,48],[14400,11520,55],[28800,11520,50],[28800,11520,57],[43200,11520,52],[43200,11520,59],[57600,14400,52],[57600,14400,64]],
  take:[[15000,8560,67],[29760,7120,66],[43836,8280,64],[58440,9600,71]], prior:[1,68]},
};
function truth(id,mode,revision,placement,bundle='both'){
 const c=LAB[id],bed=c.bed.map(x=>[...x,'bed']);
 const take=c.take.map(([at,length,midi],i)=>[at+placement,length,revision==='r1'&&i===c.prior[0]?c.prior[1]:midi,'take']);
 const events=mode==='bed'?bed:mode==='take'?take:[...bed,...take];
 return {frames:c.frames,events};
}
// Entirely independent of product functions. This gets serialized into in-page
// evaluators to avoid crossing host boundaries with multi-megabyte sample data.
function waveform({frames,events}){
 const result=new Float32Array(frames);
 for(const [start,length,midi,bus] of events){
  const omega=(2*Math.PI*440/48000)*2**((midi-69)/12), lead=bus==='take';
  for(let i=0;i<length;i++){
   const attack=i<96?i/96:1, release=length-i<240?(length-i)/240:1;
   const t=i*omega, partials=lead?Math.sin(t)+0.28*Math.sin(t+t)+0.11*Math.sin(t+t+t):Math.sin(t);
   result[start+i]+=Math.min(attack,release)*(lead?0.14:0.10)*partials;
  }
 }
 return result;
}
function compareSamples(actual,want,prefix=0){
 let max=0, quiet=0, nonzero=0;
 if(actual.length< prefix+want.length)throw Error('PCM result too short');
 for(let i=0;i<actual.length;i++){
  const x=actual[i], index=i-prefix;
  if(!Number.isFinite(x))throw Error('nonfinite PCM at '+i);
  if(index>=0&&index<want.length){
   max=Math.max(max,Math.abs(x-want[index]));
   if(x!==0)nonzero++;
  }else quiet=Math.max(quiet,Math.abs(x));
 }
 return {max,quiet,nonzero,samples:actual.length};
}
function checkPCM(result,frames,prefix=0){
 A.ok(result.nonzero>10000,'buffer lacks native non-silence '+JSON.stringify(result));
 A.ok(result.max<=7e-8,'independent native PCM mismatch '+JSON.stringify(result));
 A.equal(result.quiet,0,'pre/post-roll leak');
 A.equal(result.samples,frames+2*prefix);
}
async function server(){
 const root=await fs.realpath(process.env.QA_STATIC_DIR||process.env.QA_APP_ROOT||here);
 const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
 const s=createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
   if(pathname==='/favicon.ico')return res.writeHead(204).end();
   const target=await fs.realpath(P.resolve(root,'.'+pathname));
   if(!target.startsWith(root+P.sep))return res.writeHead(404).end();
   const body=await fs.readFile(target);
   res.writeHead(200,{'Content-Type':mime[P.extname(target)]||'application/octet-stream','Cache-Control':'no-store'});
   return res.end(req.method==='HEAD'?undefined:body);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 const port=Number(process.env.QA_PORT||0);
 A.ok(Number.isInteger(port)&&port>=0&&port<=65535);
 await new Promise((yes,no)=>s.once('error',no).listen(port,'127.0.0.1',yes));
 return {s,origin:'http://127.0.0.1:'+s.address().port,root};
}
function probe(noCanvas){
 const t=window.m441qa={started:[],stopped:[],ended:[],sources:[],syntheticEnded:[],audio:[],osc:[],media:[],write:[],history:[],idb:[],press:[],touch:[],changes:[]};
 if(noCanvas){
  const orig=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='odh-canvas'?null:orig.apply(this,args);};
 }
 const id=e=>e.target.closest?.('[id]')?.id||'';
 document.addEventListener('touchstart',e=>{if(e.isTrusted)t.touch.push(id(e));},{capture:true,passive:true});
 document.addEventListener('keydown',e=>{if(e.isTrusted)t.press.push([id(e),e.key]);},true);
 document.addEventListener('change',e=>{if(e.isTrusted&&id(e).startsWith('odh-'))t.changes.push([id(e),e.target.value]);},true);
 for(const key of ['AudioContext','webkitAudioContext','Audio']){
  const kind=window[key]; if(typeof kind!=='function')continue;
  window[key]=new Proxy(kind,{construct(target,args,newTarget){t.audio.push([key,args[0]?.sampleRate]);return Reflect.construct(target,args,newTarget);}});
 }
 const stream=navigator.mediaDevices;
 if(stream&&typeof stream.getUserMedia==='function')stream.getUserMedia=function(...args){
  t.media.push('getUserMedia');return Promise.reject(Error('QA: file or real device must not open'));
 };
 if(typeof navigator.getUserMedia==='function')navigator.getUserMedia=function(){t.media.push('legacy-getUserMedia');};
 const play=HTMLMediaElement.prototype.play;
 HTMLMediaElement.prototype.play=function(...args){t.media.push('media.play');return play.apply(this,args);};
 for(const key of ['setItem','removeItem','clear']){
  const f=Storage.prototype[key];Storage.prototype[key]=function(...args){t.write.push(key);return f.apply(this,args);};
 }
 for(const key of ['pushState','replaceState']){
  const f=History.prototype[key];History.prototype[key]=function(...args){t.history.push(key);return f.apply(this,args);};
 }
 for(const key of ['open','deleteDatabase']){
  const f=IDBFactory.prototype[key];IDBFactory.prototype[key]=function(...args){t.idb.push(key);return f.apply(this,args);};
 }
 if(typeof Navigator.prototype.sendBeacon==='function'){
  const f=Navigator.prototype.sendBeacon;Navigator.prototype.sendBeacon=function(...args){t.media.push('beacon');return f.apply(this,args);};
 }
 if(typeof BaseAudioContext?.prototype.createOscillator==='function'){
  const f=BaseAudioContext.prototype.createOscillator;
  BaseAudioContext.prototype.createOscillator=function(...args){t.osc.push(true);return f.apply(this,args);};
 }
 if(typeof BaseAudioContext?.prototype.createBufferSource==='function'){
  const factory=BaseAudioContext.prototype.createBufferSource, Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  BaseAudioContext.prototype.createBufferSource=function(...args){
   const node=factory.apply(this,args); if(Offline&&this instanceof Offline)return node;
   const begin=node.start.bind(node), end=node.stop.bind(node);let key;
   node.start=function(...args){
    const v=begin(...args);key=t.started.length;
    const info={args,rate:node.buffer?.sampleRate,channels:node.buffer?.numberOfChannels,contextRate:node.context.sampleRate,
      nativeClock:node.context.currentTime,pcm:node.buffer?Float32Array.from(node.buffer.getChannelData(0)):null};
    t.started.push(info);t.sources[key]=node;
    const observe=e=>{
     if(!e.isTrusted){t.syntheticEnded.push(key);return;}
     t.ended.push({key,trusted:true,clock:node.context.currentTime});
     node.removeEventListener('ended',observe);
    };
    node.addEventListener('ended',observe);
    return v;
   };
   node.stop=function(...args){t.stopped.push({key,args});return end(...args);};
   return node;
  };
 }
}
const loc=(p,k)=>p.locator('#odh-'+k);
const summary=p=>loc(p,'open').locator(':scope > summary');
const fire=(locator,mode)=>mode==='touch'?locator.tap():locator.press('Enter');
const outcome=p=>loc(p,'result').getAttribute('data-outcome');
const modal=p=>loc(p,'result').getAttribute('data-mode');
const receipt=async p=>(await loc(p,'receipt').count())?loc(p,'receipt').evaluate(e=>e.value??e.textContent):'';
const data=(p,k)=>loc(p,'open').getAttribute('data-'+k);
const audioMark=p=>p.evaluate(()=>({starts:m441qa.started.length,stopped:m441qa.stopped.length,ended:m441qa.ended.slice(),ctx:m441qa.audio.length}));
const drafts={revision:'version',bundle:'bundle',placement:'offset',permission:'rights'};
const expected=(caseId,update={})=>({revision:'r2',bundle:'both',placement:LAB[caseId].want,permission:'handoff',...update});
async function spin(p,fn,arg,times=7000){
 return p.waitForFunction(fn,arg,{timeout:times,polling:'raf'});
}
async function pick(p,id,value,mode){
 const c=loc(p,id),v=String(value);
 if(mode==='touch')await c.selectOption(v);
 else{
  const {from,to}=await c.evaluate((el,choice)=>({from:el.selectedIndex,to:[...el.options].findIndex(o=>o.value===choice)}),v);
  A.ok(from>=0&&to>=0,'missing keyboard choice '+id+'/'+v);
  if(from!==to){
   const n=await p.evaluate(()=>m441qa.changes.length);
   await c.focus();
   for(let i=0;i<Math.abs(to-from);i++)await p.keyboard.press(to>from?'ArrowDown':'ArrowUp');
   A.deepEqual(await p.evaluate(i=>m441qa.changes.slice(i).at(-1),n),['odh-'+id,v],
      'native select change not witnessed for '+id+'/'+v);
  }
 }
 A.equal(await c.inputValue(),v,'select mismatch '+id);
}
async function beforeAndAfter(p){
 return p.evaluate(()=>Object.fromEntries(
  ['hf-revision','hf-now','hf-shot','hf-B','hf-C','hf-cues','hf-quiet-in','hf-quiet-out','hf-verdict','hf-reason',
   'hf-result','hf-proof','hf-packet-box','hf-packet','hf-sync','hf-spot','hf-delivery'].map(id=>{
   const e=document.getElementById(id);
   return [id,e?[e.textContent,e.value,e.hidden,e.disabled,{...e.dataset}]:null];
  })));
}
async function noEffects(p,{silent=false}={}){
 const out=await p.evaluate(()=>{
  const t=m441qa;
  return {osc:t.osc,media:t.media,write:t.write,history:t.history,idb:t.idb,
    local:localStorage.length,session:sessionStorage.length,cookie:document.cookie,hash:location.hash,
    actualMediaElements:document.querySelectorAll('input[type=file],audio,video').length,ctx:t.audio.length,started:t.started.length};
 });
 const {ctx,started,...effects}=out;
 A.deepEqual(effects,{osc:[],media:[],write:[],history:[],idb:[],local:0,session:0,cookie:'',hash:'',actualMediaElements:0});
 if(silent)A.deepEqual([ctx,started],[0,0],'closed/silent route created audio');
}
async function browserPage(b,host,obs,mode){
 const ctx=await b.newContext({viewport:{width:320,height:700},hasTouch:mode==='touch',forcedColors:mode==='forced'?'active':'none',
   reducedMotion:'reduce',serviceWorkers:'block'});
 const p=await ctx.newPage();
 p.setDefaultTimeout(7000);
 const requests=[];
 p.on('pageerror',e=>obs.errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error'||/ResizeObserver loop/i.test(m.text()))obs.errors.push(m.text());});
 p.on('response',r=>{if(r.status()>=400)obs.http.push([r.status(),r.url()]);});
 await ctx.route('**/*',r=>{
  const req=r.request(), u=new URL(req.url());
  if(req.isNavigationRequest()&&u.protocol==='about:')return r.continue();
  requests.push(u.pathname);
  if(req.resourceType()==='media'||/\.(?:flac|wav|mp3|ogg|m4a|mp4|webm|opus)$/i.test(u.pathname))obs.media.push(u.pathname);
  if(u.origin!==host.origin)obs.external.push([req.method(),req.url()]);
  if(!['GET','HEAD'].includes(req.method()))obs.methods.push([req.method(),req.url()]);
  return u.origin===host.origin&&['GET','HEAD'].includes(req.method())?r.continue():r.abort();
 });
 await p.addInitScript(probe,mode==='noCanvas');
 try{
  A.equal((await p.goto(host.origin+pagePath))?.status(),200);
  await spin(p,()=>document.querySelector('#hf-B')?.options.length>1);
  return {p,ctx,requests};
 }catch(e){await ctx.close();throw e;}
}
async function geom(p){
 return loc(p,'canvas').evaluate(async el=>{
  const V=await import('/src/overdub-handoff-view.js'),M=await import('/src/overdub-handoff-model.js');
  const {width,height}=el.getBoundingClientRect();
  const q=(x)=>document.querySelector('#odh-'+x).value;
  const c=M.OVERDUB_CASES.find(s=>s.id===q('case'));
  const g=V.overdubGeometry(width,height,c,{revision:q('version')||null,placement:q('offset')===''?null:+q('offset'),
    bundle:q('bundle')||null,permission:q('rights')||null});
  return {width,height,targets:g.targets};
 });
}
async function viewport(p,width,mode){
 await p.setViewportSize({width,height:700});
 await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 A.deepEqual(await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]),[width,width],'room overflows at '+width);
 const controls=await loc(p,'open').evaluate(el=>[...el.querySelectorAll('summary,select,button')].filter(e=>e.getClientRects().length)
   .map(e=>{const r=e.getBoundingClientRect();return [e.id||e.tagName,r.width,r.height];}));
 A.ok(controls.length>=10,'native equivalent missing');
 for(const [id,w,h] of controls)A.ok(w>=43.99&&h>=43.99,'control below target size '+[id,width,w,h]);
 let canvasMin=null;
 if(mode==='touch'){
  const g=await geom(p);
  const covers=(a,b)=>a.left<b.left+b.w&&b.left<a.left+a.w&&a.top<b.top+b.h&&b.top<a.top+a.h;
  A.equal(g.targets.length,5,'placement rail is missing a foil');
  for(const t of g.targets){
   A.ok(t.left>=-.01&&t.top>=-.01&&t.left+t.w<=g.width+.01&&t.top+t.h<=g.height+.01,'hit target outside rail '+JSON.stringify({t,width}));
   A.ok(t.w>=43.99&&t.h>=43.99,'small canvas target '+JSON.stringify(t));
   A.ok(g.targets.every(o=>o===t||!covers(t,o)),'overlapping placement choices '+t.value);
  }
  canvasMin=Math.min(...g.targets.flatMap(t=>[t.w,t.h]));
 }
 return {width,nativeMin:Math.min(...controls.flatMap(x=>x.slice(1))),canvasMin};
}
async function raster(p){
 return loc(p,'canvas').evaluate(el=>{
  const bytes=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
  let hash=2166136261,opaque=0;
  for(let i=0;i<bytes.length;i++){
   hash=Math.imul(hash^bytes[i],16777619);
   if(i%4===3&&bytes[i]===255)opaque++;
  }
  return {hash:hash>>>0,opacity:opaque/(el.width*el.height)};
 });
}
async function tap(p,value){
 const c=loc(p,'canvas');
 await c.scrollIntoViewIfNeeded();
 const g=await geom(p),old=await loc(p,'offset').inputValue();
 const target=g.targets.find(t=>t.value===value);
 if(value!==null)A.ok(target,'no spatial hit for '+value);
 const before=await raster(p),count=await p.evaluate(()=>m441qa.touch.filter(id=>id==='odh-canvas').length);
 A.ok(before.opacity>.45,'spatial view lacks independent raster');
 await c.tap({position:target?{x:target.x,y:target.y}:{x:5,y:5}});
 A.equal(await p.evaluate(()=>m441qa.touch.filter(id=>id==='odh-canvas').length),count+1,'Canvas touch not trusted');
 A.equal(await loc(p,'offset').inputValue(),target?String(value):old,'spatial choice did not act exactly at its raster position');
 if(target&&old!==String(value)){
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  A.notEqual((await raster(p)).hash,before.hash,'offset change did not repaint frame rail');
 }
}
async function fill(p,id,draft,mode){
 await pick(p,'case',id,mode);
 for(const [k,s] of Object.entries(drafts)){
  if(k==='placement'&&mode==='touch')await tap(p,draft[k]);
  else await pick(p,s,draft[k],mode);
 }
 const labels=await loc(p,'version').locator('option').evaluateAll(options=>options.filter(o=>o.value)
    .map(o=>[o.value,o.textContent.replace(/^R[12] · /,'')]));
 A.deepEqual(labels,[['r1','overdub-take.wav'],['r2','overdub-take.wav']], 'same-filename case was not actually shown');
 await checkReadout(p,id,draft.placement);
}
async function checkReadout(p,id,offset){
 A.equal(await loc(p,'projected').getAttribute('data-frame'),String(LAB[id].marker+offset));
 A.equal(await loc(p,'projected').getAttribute('data-delta'),String(LAB[id].marker+offset-LAB[id].required));
}
async function noPass(p,mode){
 if(await loc(p,'check').isEnabled())await fire(loc(p,'check'),mode);
 A.notEqual(await outcome(p),'pass');
 A.equal(await receipt(p),'','incomplete or rejected draft yielded a receipt');
}
async function started(p,id,mode,draft,bus){
 const mark=await audioMark(p);
 await fire(loc(p,'play-'+bus),mode);
 await spin(p,(n)=>m441qa.started.length===n,mark.starts+1);
 const key=mark.starts;
 await spin(p,v=>document.querySelector('#odh-open').dataset.activePlay===v,bus);
 const result=await p.evaluate(({key,content,wave,compare})=>{
  const x=m441qa.started[key];
  const expect=(new Function('return ('+wave+');'))()(content);
  return {args:x.args,rate:x.rate,channelCount:x.channels,contextRate:x.contextRate,nativeClock:x.nativeClock,
      error:(new Function('return ('+compare+');'))()(x.pcm,expect)};
 },{key,content:truth(id,bus==='a'?'bed':'mix',draft.revision,draft.placement,draft.bundle),wave:waveform.toString(),compare:compareSamples.toString()});
 A.equal(result.rate,R,'wrong sample rate');
 A.equal(result.channelCount,1);
 A.equal(result.args.length,1,'native start must not set duration or offset');
 A.ok(result.args[0]>=0&&Number.isFinite(result.args[0]));
 checkPCM(result.error,LAB[id].frames);
 return {key,when:result.args[0],error:result.error};
}
async function natural(p,bus,trace,frames){
 const ended=await spin(p,k=>m441qa.ended.find(r=>r.key===k),trace.key);
 const native=await ended.jsonValue();
 A.ok(native.trusted,'product relied on a synthetic ended');
 A.ok(native.clock-trace.when>=frames/R-.005,'receipt preceding native sample interval '+JSON.stringify({native,trace,frames}));
 A.equal(await p.evaluate(k=>m441qa.stopped.filter(x=>x.key===k).length,trace.key),0,'natural audition called premature stop');
 await spin(p,v=>document.querySelector('#odh-open').getAttribute('data-heard-'+v)==='true',bus);
 A.equal(await data(p,'active-play'),'none');
 return {key:trace.key,fullClock:native.clock-trace.when,max:trace.error.max,samples:trace.error.samples};
}
async function currentReceipt(p,caseId,mode){
 A.equal(await outcome(p),'pass','current exact draft rejected');
 A.equal(await modal(p),mode);
 const card=JSON.parse(await receipt(p)), correct=expected(caseId), c=LAB[caseId];
 const notes=(rows,track)=>rows.map(([at,length,midi])=>({track,at,length,midi}));
 A.deepEqual(card,{caseId,...correct,rate:R,frames:c.frames,bed:notes(c.bed,'bed'),
   take:notes(c.take.map(([at,length,midi])=>[at+c.want,length,midi]),'take'),
   method:mode==='audio'?'native-audio':'event-reading'});
 const el=loc(p,'receipt');
 A.equal(await el.evaluate(x=>x.readOnly),true,'receipt is not a readonly factual snapshot');
 const firstLead=card.take[0].at;
 A.notEqual(firstLead,c.required,'first note illegally snapped to synchronization marker');
 return {bedOnsets:card.bed.map(e=>e.at),takeOnsets:card.take.map(e=>e.at),firstLead,frames:c.frames,method:card.method};
}
async function exclusiveFoil(p,caseId,what,mode){
 A.equal(await outcome(p),'revise','must explicitly reject independent '+what+' foil');
 A.equal(await modal(p),mode);
 A.equal(await receipt(p),'','rejected '+what+' foil wrote receipt');
 const actual=await loc(p,'result').locator('[data-rule]').evaluateAll(els=>Object.fromEntries(
   els.map(e=>[e.dataset.rule,e.dataset.pass])));
 A.deepEqual(actual,Object.fromEntries(Object.keys(drafts).map(k=>[k,String(what!==k)])),
   'incorrect isolation of '+what+' foil in '+caseId);
}
async function open(p,mode,requests,start=0){
 A.equal(await loc(p,'open').count(),1,'M441 overdub annex absent');
 A.equal(await loc(p,'open').getAttribute('open'),null);
 A.equal(await loc(p,'host').locator('select,button,canvas').count(),0,'annex initially mounted');
 A.deepEqual([...new Set(requests.slice(start).filter(x=>x.startsWith('/src/overdub-handoff')))],[]);
 await noEffects(p,{silent:true});
 await fire(summary(p),mode);
 await loc(p,'case').waitFor({state:'visible'});
 if(mode==='touch')await loc(p,'canvas').waitFor({state:'visible'});
 else{
  await loc(p,'fallback').waitFor({state:'visible'});
  A.ok(await loc(p,'canvas').isHidden());
 }
 A.equal(await receipt(p),'');
 A.deepEqual([...new Set(requests.slice(start).filter(x=>x.startsWith('/src/overdub-handoff')))].sort(),assetNames);
}
async function touchCase(p,id){
 const mode='touch',c=LAB[id],correct=expected(id),wrong=expected(id,{placement:c.want+1});
 await fill(p,id,wrong,mode);
 await tap(p,null);
 await noPass(p,mode);
 const cancelled=await started(p,id,mode,wrong,'b');
 await fire(loc(p,'stop'),mode);
 await spin(p,k=>m441qa.stopped.some(x=>x.key===k),cancelled.key);
 A.equal(await data(p,'active-play'),'none','Stop left audition active');
 A.equal(await data(p,'heard-b'),'false','stopped B improperly earned native evidence');
 await noPass(p,mode);
 // The same native mechanism must succeed with the full source bed and an
 // actually heard but wrong placement. Successful listening is not delivery.
 const reference=await nativeRun('a',wrong);
 A.equal(await data(p,'heard-b'),'false','cancelled B leaked into next full audition window');
 const proposed=await nativeRun('b',wrong);
 await fire(loc(p,'check'),mode);
 await exclusiveFoil(p,id,'placement','audio');
 await tap(p,c.want);
 await checkReadout(p,id,c.want);
 A.equal(await data(p,'heard-a'),'false','edit reused old A');
 A.equal(await data(p,'heard-b'),'false','edit reused old B');
 A.equal(await receipt(p),'');
 await noPass(p,mode);
 const trial=await started(p,id,mode,correct,'a');
 const forged=await p.evaluate(k=>{
   m441qa.sources[k].dispatchEvent(new Event('ended'));
   const state=document.querySelector('#odh-open');
   return {side:state.dataset.activePlay,earned:state.dataset.heardA,last:m441qa.syntheticEnded.at(-1),
    receipt:document.querySelector('#odh-receipt').value};
 },trial.key);
 A.deepEqual(forged,{side:'a',earned:'false',last:trial.key,receipt:''},'a synthetic ended evaded the native-audition gate');
 const correctedA=await natural(p,'a',trial,c.frames);
 await noPass(p,mode);
 const correctedB=await nativeRun('b',correct);
 // Confirm an independent one-frame shift occurred, not simply a grade or
 // two DOM labels, and show A truly remained fixed across the draft versions.
 const difference=await p.evaluate(({a,pr,ca,cb})=>{
  const [A,P,F,B]=[a,pr,ca,cb].map(k=>m441qa.started[k].pcm);
  let bed=0,mix=0,n=0;
  for(let i=0;i<A.length;i++){
   bed=Math.max(bed,Math.abs(A[i]-F[i]));
   const d=Math.abs(P[i]-B[i]);mix=Math.max(mix,d);
   if(d>1e-5)n++;
  }
  return {bed,oneFrameMix:mix,differentSamples:n};
 },{a:reference.key,pr:proposed.key,ca:correctedA.key,cb:correctedB.key});
 A.equal(difference.bed,0);
 A.ok(difference.oneFrameMix>0.001&&difference.differentSamples>10000,JSON.stringify(difference));
 await fire(loc(p,'check'),mode);
 const card=await currentReceipt(p,id,'audio');
 // Supersede a native play while it is in flight; neither the cancelled play
 // nor any receipt from the old draft should remain submit-ready.
 let old;
 if(id==='guide'){
  old=await started(p,id,mode,correct,'b');
  await pick(p,'version','r1',mode);
 }else{
  await pick(p,'version','r1',mode);
  old=await started(p,id,mode,expected(id,{revision:'r1'}),'b');
  await fire(summary(p),mode);
  A.equal(await loc(p,'open').getAttribute('open'),null);
 }
 await spin(p,k=>m441qa.stopped.some(x=>x.key===k),old.key);
 if(id==='transfer')await fire(summary(p),mode);
 await spin(p,({key,until})=>m441qa.sources[key].context.currentTime>=until,{key:old.key,until:old.when+c.frames/R+.01});
 A.equal(await data(p,'active-play'),'none');
 A.equal(await receipt(p),'');
 A.equal(await data(p,'heard-b'),'false');
 await noPass(p,mode);
 return {id,reference,proposed,correctedA,correctedB,forgedEndedIgnored:true,nativeStops:[cancelled.key,old.key],difference,card};
 async function nativeRun(bus,draft){
  return natural(p,bus,await started(p,id,mode,draft,bus),c.frames);
 }
}
async function visualCase(p,id,mode){
 const c=LAB[id], correct=expected(id);
 const facts=[];
 const alternatives=[['revision','r1'],['bundle','bed-only'],['bundle','take-only'],
   ['placement',c.want+1],['placement',0],['placement',-c.want],
   ['permission','audition-only'],['permission','unfiled']];
 await fill(p,id,correct,mode);
 await fire(loc(p,'mode-silent'),mode);
 await noPass(p,mode);
 for(const [what,value] of alternatives){
  await pick(p,drafts[what],value,mode);
  await fire(loc(p,'read-a'),mode);
  await fire(loc(p,'read-b'),mode);
  await fire(loc(p,'check'),mode);
  await exclusiveFoil(p,id,what,'silent');
  facts.push([what,value]);
  await pick(p,drafts[what],correct[what],mode);
  A.equal(await receipt(p),'');
 }
 await noPass(p,mode);
 await fire(loc(p,'read-a'),mode);
 await noPass(p,mode);
 await fire(loc(p,'read-b'),mode);
 const bRows=await loc(p,'events').locator('li').evaluateAll(list=>list.map(el=>[
   Number(el.dataset.at),Number(el.dataset.length),Number(el.textContent.match(/MIDI (\d+)/)?.[1]),el.dataset.track]));
 A.deepEqual(bRows,truth(id,'mix',correct.revision,correct.placement,correct.bundle).events,
   'silent route must expose exact independent sample events without audition');
 await fire(loc(p,'check'),mode);
 const card=await currentReceipt(p,id,'silent');
 await fire(loc(p,'mode-audio'),mode);
 await noPass(p,mode);
 A.ok((await audioMark(p)).starts===0,'switching modality auto-played');
 await fire(loc(p,'mode-silent'),mode);
 // Reset with the native control cannot leave the old grade or draft in the DOM.
 await fire(loc(p,'reset'),mode);
 A.equal(await receipt(p),'');
 for(const control of Object.values(drafts))A.equal(await loc(p,control).inputValue(),'');
 await noPass(p,mode);
 return {id,received:card,exclusive:facts};
}
async function offline(p){
 const PADDING=4173;
 const rows=[];
 for(const id of Object.keys(LAB)){
  const c=LAB[id];
  for(const [mode,revision,placement,permission,bundle] of [
   ['bed',null,null,null,null],['bed','r1',0,'unfiled','take-only'],
   ['take','r2',c.want,'handoff','both'],['mix','r2',c.want,'handoff','both'],
   ['mix','r2',0,'handoff','both'],['mix','r2',c.want+1,'handoff','both'],
   ['mix','r1',c.want,'handoff','both'],['mix','r2',c.want,'audition-only','bed-only'],
  ])rows.push({id,mode,draft:{revision,placement,permission,bundle},expected:truth(id,mode,revision,placement,bundle)});
 }
 const results=await p.evaluate(async ({rows,k,wave,compare})=>{
  const {overdubPlan}=await import('/src/overdub-handoff-model.js'),{playOverdub}=await import('/src/overdub-handoff-audio.js');
  const expectedWave=(new Function('return ('+wave+');'))(),diff=(new Function('return ('+compare+');'))();
  const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
  const out=[];
  for(const r of rows){
   const frames=r.expected.frames,ctx=new Offline(1,frames+2*k,48000);
   const plan=overdubPlan(r.id,r.draft,r.mode);
   if(!plan||plan.frames!==frames)throw Error('unexpected offline plan '+r.id+'/'+r.mode);
   playOverdub(ctx,plan,{at:k/48000});
   const pcm=await ctx.startRendering();
   out.push({id:r.id,mode:r.mode,frames,r:r.draft.revision,offset:r.draft.placement,rate:pcm.sampleRate,
     ...diff(pcm.getChannelData(0),expectedWave(r.expected),k)});
  }
  return out;
 },{rows,k:PADDING,wave:waveform.toString(),compare:compareSamples.toString()});
 for(const result of results){A.equal(result.rate,R);checkPCM(result,result.frames,PADDING);}
 return {plans:results.length,comparedSamples:results.reduce((n,x)=>n+x.samples,0),
   max:Math.max(...results.map(x=>x.max)),maxNonAuthored:Math.max(...results.map(x=>x.quiet))};
}
async function one(b,host,obs,mode){
 const {p,ctx,requests}=await browserPage(b,host,obs,mode);
 try{
  // Prime one currently existing scenario. No annex work may modify it.
  await p.locator('#hf-B').selectOption('b-lock');
  const parent=await beforeAndAfter(p);
  await open(p,mode,requests);
  const layouts=[];
  for(const width of [264,1366,320])layouts.push(await viewport(p,width,mode));
  const rows=mode==='touch'?[await touchCase(p,'guide'),await touchCase(p,'transfer')]:
    [await visualCase(p,'guide',mode),await visualCase(p,'transfer',mode)];
  const metrics=mode==='touch'?await offline(p):null;
  // No stale success card survives a real closed/reopened entry or cold load.
  await fire(summary(p),mode);
  A.equal(await loc(p,'open').getAttribute('open'),null);
  A.equal(await data(p,'active-play'),'none');
  await noEffects(p,{silent:mode!=='touch'});
  A.deepEqual(await beforeAndAfter(p),parent,'annex changed the locked-picture parent');
  const witness=await p.evaluate(()=>{
   const t=m441qa;
   return {canvasTaps:t.touch.filter(id=>id==='odh-canvas').length,
    enters:t.press.filter(([id,key])=>id.startsWith('odh-')&&key==='Enter').length,
    arrows:t.press.filter(([id,key])=>id.startsWith('odh-')&&/^Arrow(?:Down|Up)$/.test(key)).length,
    choiceIds:[...new Set(t.changes.map(x=>x[0]))].sort(),started:t.started.length,ended:t.ended.length,
    stopped:t.stopped.length,contexts:t.audio.length};
  });
  if(mode==='touch'){
   A.ok(witness.canvasTaps>=6,'not enough trusted placement taps');
   A.equal(witness.started,12,'unexpected automatic or duplicate native buffer starts');
   A.ok(witness.ended>=8&&witness.ended<=12,'native completion count excludes optional callbacks on already-cancelled sources');
   A.equal(witness.stopped,4);
  }else{
   A.ok(witness.enters>=25&&witness.arrows>=25,'silent fallback not exercised with native keys');
   A.deepEqual(witness.choiceIds,['odh-bundle','odh-case','odh-offset','odh-rights','odh-version']);
   A.deepEqual([witness.started,witness.ended,witness.stopped,witness.contexts],[0,0,0,0]);
  }
  const beforeReload=requests.length;
  A.equal((await p.reload())?.status(),200);
  await open(p,mode,requests,beforeReload);
  A.equal(await loc(p,'case').inputValue(),'guide');
  A.equal(await receipt(p),'');
  for(const control of Object.values(drafts))A.equal(await loc(p,control).inputValue(),'');
  return {mode,layouts,rows,witness,offline:metrics,coldReload:true,legacyUnchanged:true};
 }finally{await ctx.close();}
}
(async()=>{
 let b,host;
 try{
  host=await server();
  b=await PW[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
    args:engine==='chromium'?['--disable-dev-shm-usage']:[]});
  const observed={errors:[],http:[],external:[],media:[],methods:[]};
  const variants=[];
  for(const mode of ['touch','noCanvas','forced']) {
   try{variants.push(await one(b,host,observed,mode));}
   catch(e){e.message=engine+'/'+mode+': '+e.message;throw e;}
  }
  A.deepEqual(observed,{errors:[],http:[],external:[],media:[],methods:[]});
  console.log(JSON.stringify({engine,version:b.version(),serve:process.env.QA_STATIC_DIR?'static':'source',
    variants,observed,physicalDeviceVerified:false,realAcousticPerformanceVerified:false,academicAcceptance:false}));
 }finally{
  await b?.close();
  if(host?.s.listening)await new Promise((yes,no)=>host.s.close(e=>e?no(e):yes()));
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
