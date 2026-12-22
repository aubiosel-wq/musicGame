'use strict';
// Actual trusted controls + original case oracle. No music-device/performer verification.
const A=require('node:assert/strict'),path=require('node:path');
const {readFile,realpath}=require('node:fs/promises'),{createServer}=require('node:http');
const pw=require('playwright');
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium',widths=[264,320,1366],height=568;
const port=Number(process.env.QA_PORT||0),route='/reed-clef-rehearsal.html';
A.ok(['chromium','webkit'].includes(engine)&&Number.isInteger(port)&&port>=0&&port<=65535);
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.json':'application/json'};
async function host(){
 const root=await realpath(process.env.QA_STATIC_DIR||process.env.QA_APP_ROOT||path.resolve(__dirname,'..'));
 const server=createServer(async(req,res)=>{
  try{
   const url=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
   if(url==='/favicon.ico')return res.writeHead(204).end();
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const file=await realpath(path.resolve(root,'.'+url));
   if(!file.startsWith(root+path.sep))return res.writeHead(404).end();
   const body=await readFile(file);
   res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream',
    'Content-Length':body.length,'Cache-Control':'no-store'}).end(req.method==='HEAD'?undefined:body);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise((yes,no)=>server.once('error',no).listen(port,'127.0.0.1',yes));
 return {server,root,origin:'http://127.0.0.1:'+server.address().port};
}
function probes(mode) {
 const q=window.__rhhQA={touch:[],keys:[],changes:[],clicks:[],contexts:[],rows:[],
  storage:[],history:[],media:[],byContext:[]};
 if(mode==='noCanvas'){
  const real=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='rhh-canvas'?null:real.apply(this,args);};
 }
 const id=e=>e.target.closest('[id]')?.id||'';
 document.addEventListener('touchstart',e=>{if(e.isTrusted)q.touch.push(id(e));},{capture:true,passive:true});
 document.addEventListener('keydown',e=>{if(e.isTrusted)q.keys.push([id(e),e.key]);},true);
 document.addEventListener('change',e=>{if(e.isTrusted)q.changes.push([id(e),e.target.value]);},true);
 document.addEventListener('click',e=>{if(e.isTrusted)q.clicks.push(id(e));},true);
 const gains=new WeakMap(),contextIds=new WeakMap(),seen=new Set();
 for(const key of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext']){
  const C=window[key];
  if(typeof C!=='function')continue;
  if(!seen.has(C.prototype)&&typeof C.prototype.createOscillator==='function'){
   seen.add(C.prototype);
   const makeGain=C.prototype.createGain,makeOsc=C.prototype.createOscillator;
   Object.defineProperty(C.prototype,'createGain',{configurable:true,writable:true,value:function(...args){
    const ctx=this,g=makeGain.apply(ctx,args),p=g.gain;
    const r={disconnects:[],sets:[],ramps:[],cancels:[]};gains.set(g,r);
    const cut=g.disconnect.bind(g),set=p.setValueAtTime.bind(p),ramp=p.linearRampToValueAtTime.bind(p),cancel=p.cancelScheduledValues.bind(p);
    g.disconnect=(...a)=>{const result=cut(...a);r.disconnects.push(ctx.currentTime);return result;};
    p.setValueAtTime=(v,t)=>{const result=set(v,t);r.sets.push([v,t]);return result;};
    p.linearRampToValueAtTime=(v,t)=>{const result=ramp(v,t);r.ramps.push([v,t]);return result;};
    p.cancelScheduledValues=t=>{const result=cancel(t);r.cancels.push(t);return result;};
    return g;
   }});
   Object.defineProperty(C.prototype,'createOscillator',{configurable:true,writable:true,value:function(...args){
    const ctx=this,o=makeOsc.apply(ctx,args);
    const start=o.start.bind(o),stop=o.stop.bind(o),disconnect=o.disconnect.bind(o),connect=o.connect.bind(o),
     set=o.frequency.setValueAtTime.bind(o.frequency);
    let row,gain;
    const frequencies=[];
    o.frequency.setValueAtTime=(v,t)=>{const result=set(v,t);frequencies.push([v,t]);return result;};
    o.connect=(node,...a)=>{const result=connect(node,...a);gain=gains.get(node);return result;};
    o.start=(when=0)=>{
     const result=start(when),hz=frequencies.filter(x=>x[1]<=when+1e-8).at(-1)?.[0]??o.frequency.value;
     row={hz,type:o.type,start:when,at:ctx.currentTime,state:ctx.state,sampleRate:ctx.sampleRate,
      context:contextIds.get(ctx),stops:[],disconnects:[],gain,ended:false};
     q.rows.push(row);return result;
    };
    o.stop=(when=0)=>{const result=stop(when);row?.stops.push({when,at:ctx.currentTime});return result;};
    o.disconnect=(...a)=>{const result=disconnect(...a);row?.disconnects.push(ctx.currentTime);return result;};
    o.addEventListener('ended',()=>{if(row)row.ended=true;});
    return o;
   }});
  }
  window[key]=new Proxy(C,{construct(target,args,newTarget){
   const ctx=Reflect.construct(target,args,newTarget),n=q.contexts.length;contextIds.set(ctx,n);
   q.contexts.push({key,rate:ctx.sampleRate});q.byContext[n]=()=>ctx.currentTime;return ctx;
  }});
 }
 for(const key of ['getItem','setItem','removeItem','clear']){
  const fn=Storage.prototype[key];
  Storage.prototype[key]=function(...a){q.storage.push(key);return fn.apply(this,a);};
 }
 for(const key of ['pushState','replaceState']){
  const fn=History.prototype[key];
  History.prototype[key]=function(...a){q.history.push(key);return fn.apply(this,a);};
 }
 const play=HTMLMediaElement.prototype.play;
 HTMLMediaElement.prototype.play=function(...a){q.media.push('play');return play.apply(this,a);};
}
const q=(p,id)=>p.locator('#rhh-'+id), old=(p,id)=>p.locator('#rc-'+id), annex=p=>q(p,'room');
const summary=p=>annex(p).locator(':scope > summary'), canvas=p=>q(p,'canvas');
const active=p=>p.evaluate(()=>document.activeElement.id);
const fire=(loc,mode)=>mode==='touch'?loc.tap():loc.press('Enter');
const nextFrame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const state=p=>q(p,'audio').getAttribute('data-state');
const trace=p=>p.evaluate(()=>({touch:__rhhQA.touch,keys:__rhhQA.keys,changes:__rhhQA.changes,clicks:__rhhQA.clicks}));
const graphs=p=>p.evaluate(()=>({contexts:__rhhQA.contexts,rows:__rhhQA.rows,times:__rhhQA.byContext.map(f=>f())}));
const closeTo=(found,wanted,tol,msg)=>A.ok(Math.abs(found-wanted)<=tol,msg+': '+found+' ≠ '+wanted);
const initial={guide:{correct:'g5',enharmonic:'f-double-sharp5',untransposed:'c5',other:'g4',
 midi:[69,72,65],frames:[[4800,48000],[96000,120000]],slots:[36000,48000,60000,72000]},
 transfer:{correct:'c-sharp5',enharmonic:'d-flat5',untransposed:'f-sharp4',other:'c-sharp4',
 midi:[64,66,59],frames:[[4800,38400],[76800,105600]],slots:[28800,38400,48000,57600]}};
const slots=['early','start','latest','late'];
async function fresh(browser,origin,mode,observed){
 const ctx=await browser.newContext({viewport:{width:320,height},hasTouch:mode==='touch',
  reducedMotion:'reduce',forcedColors:mode==='forced'?'active':'none',serviceWorkers:'block'});
 try{
  const p=await ctx.newPage();p.setDefaultTimeout(6500);
  p.on('pageerror',e=>observed.errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')observed.errors.push(m.text());});
  p.on('response',res=>{if(res.status()>=400)observed.http.push([res.status(),res.url()]);});
  await ctx.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(u.origin!==origin)observed.external.push(u.href);
   if(!['GET','HEAD'].includes(req.method()))observed.methods.push([req.method(),u.href]);
   if(req.resourceType()==='media'||/\.(?:flac|mp3|mp4|wav|ogg|opus)$/i.test(u.pathname))observed.media.push(u.href);
   return u.origin===origin&&['GET','HEAD'].includes(req.method())?r.continue():r.abort();
  });
  await p.addInitScript(probes,mode);
  A.equal((await p.goto(origin+route)).status(),200);
  await p.waitForFunction(()=>document.querySelector('#rc-cell')?.options.length>=8);
  return {ctx,p};
 }catch(e){await ctx.close();throw e;}
}
async function oldState(p){
 return p.evaluate(()=>['guide','transfer','bar','cell','step','acc','oboe','clarinet','bassoon','result','current','parts']
  .map(id=>{const x=document.getElementById('rc-'+id);return [id,x.value??null,x.textContent,x.getAttribute('aria-pressed'),Object.entries(x.dataset).sort()];}));
}
async function seedOld(p,mode){
 await fire(old(p,'oboe'),mode);
 const acc=old(p,'acc'),from=await acc.evaluate(e=>e.selectedIndex);
 A.ok(from>=0&&from<4);
 await acc.focus();await p.keyboard.press('ArrowDown');
 A.equal(await acc.evaluate(e=>e.selectedIndex),from+1);
 await fire(old(p,'check'),mode);
 A.ok(await old(p,'result').getAttribute('data-pass')!==null);
 return oldState(p);
}
async function noDurable(p){
 A.deepEqual(await p.evaluate(()=>Object.fromEntries(['storage','history','media']
  .map(k=>[k,__rhhQA[k]]))),{storage:[],history:[],media:[]});
 A.deepEqual(await p.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
}
async function quiet(p,n=0){
 const a=await graphs(p);A.equal(a.rows.length,n,'only explicit audition may schedule oscillators');
 if(n===0)A.deepEqual(a.contexts,[],'opened audio context without audition');
}
const overlap=(a,b)=>Math.min(a.x+a.width/2,b.x+b.width/2)>Math.max(a.x-a.width/2,b.x-b.width/2)+.02&&
 Math.min(a.y+a.height/2,b.y+b.height/2)>Math.max(a.y-a.height/2,b.y-b.height/2)+.02;
async function projection(p){
 const d=await canvas(p).evaluate(c=>{
  const {width,height}=c.getBoundingClientRect();
  return {width,height,...JSON.parse(c.dataset.projection)};
 });
 const hits=[...d.note,...d.slot];
 A.ok(d.note.length>=4&&d.slot.length>=4,'both teaching stations require all authored targets');
 for(const t of hits){
  A.ok(t.width>=43.99&&t.height>=43.99,'undersized projected target: '+JSON.stringify(t));
  A.ok(t.x-t.width/2>=-.1&&t.y-t.height/2>=-.1&&t.x+t.width/2<=d.width+.1&&t.y+t.height/2<=d.height+.1,
      'projected target extends beyond real Canvas: '+JSON.stringify({t,size:[d.width,d.height]}));
  A.ok(!hits.some(o=>o!==t&&overlap(t,o)),'overlapping projected target: '+t.id);
 }
 for(const field of ['note','slot'])A.equal(new Set(d[field].map(t=>t.id)).size,d[field].length);
 A.deepEqual(d.slot.toSorted((a,b)=>a.x-b.x).map(x=>x.id),slots,'3D time controls must be in chronological order');
 return d;
}
async function sizes(p,rendered){
 const out=[];
 for(const width of widths){
  await p.setViewportSize({width,height});await nextFrame(p);
  const actual=await p.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth,document.documentElement.scrollLeft]);
  A.deepEqual(actual,[width,height,width,0],'envelope viewport reflow');
  const targets=await annex(p).evaluate(el=>[...el.querySelectorAll('summary,button,select')]
   .filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return [e.id||'summary',r.width,r.height];}));
  A.ok(targets.length>=8);
  for(const t of targets)A.ok(t[1]>=43.99&&t[2]>=43.99,'undersized native target: '+t.join(' '));
  if(!rendered)A.ok(await canvas(p).isHidden());
  const g=rendered?await projection(p):null;
  out.push({viewport:actual,nativeMinimum:Math.min(...targets.flatMap(t=>t.slice(1))),
    projectedMinimum:g?Math.min(...[...g.note,...g.slot].flatMap(t=>[t.width,t.height])):null});
 }
 await p.setViewportSize({width:320,height});await nextFrame(p);
 return out;
}
async function pixelDigest(p){
 return canvas(p).evaluate(c=>{
  const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  let h=2166136261, painted=0;
  for(let i=0;i<p.length;i+=4){h=Math.imul(h^p[i]^p[i+1]<<8^p[i+2]<<16^p[i+3]<<24,16777619);painted+=p[i+3]>0;}
  return {hash:h>>>0,painted};
 });
}
async function byKey(p,loc,id){
 const before=await loc.evaluate((node,val)=>({current:node.selectedIndex,to:[...node.options].findIndex(o=>o.value===val)}),id);
 A.ok(before.current>=0&&before.to>=0,'unknown native option '+id);
 if(before.current!==before.to){
  const n=(await trace(p)).changes.length;
  await loc.focus();
  for(let k=0;k<Math.abs(before.current-before.to);k++)await p.keyboard.press(before.to>before.current?'ArrowDown':'ArrowUp');
  A.deepEqual((await trace(p)).changes.slice(n).at(-1),[await loc.getAttribute('id'),id],'native keyboard select was not trusted');
 }
 A.equal(await loc.inputValue(),id);
}
async function values(p){return Promise.all(['note','slot'].map(field=>q(p,field).inputValue()));}
async function noReceipt(p){
 const res=q(p,'result');
 const f=await res.getAttribute('data-accepted');
 A.ok((await res.isHidden())||f===null||f==='', 'an obsolete grade was retained after edit or closure');
}
async function write(p,field,target,mode){
 const before=await values(p),idx=field==='note'?0:1;
 if(before[idx]===target)return;
 if(mode==='touch'){
  const c=canvas(p);await c.scrollIntoViewIfNeeded();
  const g=await projection(p),hit=g[field].find(o=>o.id===target);
  A.ok(hit,'unknown projected '+field+'/'+target);
  const prior=await pixelDigest(p),count=(await trace(p)).touch.filter(id=>id==='rhh-canvas').length;
  A.ok(prior.painted>50,'the 3D display did not draw a visible raster');
  await c.tap({position:{x:hit.x,y:hit.y}});
  A.equal((await trace(p)).touch.filter(id=>id==='rhh-canvas').length,count+1);
  await nextFrame(p);
  A.notEqual((await pixelDigest(p)).hash,prior.hash,'true projected selection failed to change rendered scene');
 }else await byKey(p,q(p,field),target);
 const next=[...before];next[idx]=target;
 A.deepEqual(await values(p),next,'changed actual lesson draft at the wrong station');
 await noReceipt(p);
}
async function author(p,n,s,mode){
 await write(p,'note',n,mode);await write(p,'slot',s,mode);
 A.deepEqual(await values(p),[n,s]);
}
const criteria=['written','sounding','exchange'];
async function grade(p,want,mode){
 await fire(q(p,'check'),mode);
 const loc=q(p,'result');
 const actual=await loc.evaluate(e=>[...['written','sounding','exchange','accepted','complete'].map(k=>e.dataset[k]),e.textContent]);
 A.deepEqual(actual.slice(0,5),[...want,want.every(Boolean),true].map(String));
 A.match(actual.at(-1),/[\p{Script=Han}]{2}/u,'readable independent criteria feedback missing');
 return want;
}
async function tabFocus(p) {
 await summary(p).focus();
 let n=0;
 while(await active(p)!=='rhh-case'&&n<12){await p.keyboard.press('Tab');n++;}
 A.ok(n>=1&&n<12,'real Tab could not reach first case select');
 const ring=await q(p,'case').evaluate(e=>[e.matches(':focus-visible'),getComputedStyle(e).outlineStyle,parseFloat(getComputedStyle(e).outlineWidth)]);
 A.ok(ring[0]&&ring[1]!=='none'&&ring[2]>=2,'keyboard focus ring absent: '+JSON.stringify(ring));
 return n;
}
async function useCase(p,id){await byKey(p,q(p,'case'),id);await noReceipt(p);}
async function start(p,mode,caseId,source,lastMidi){
 const a=await graphs(p),index=a.rows.length;
 A.ok(await q(p,source).isEnabled(),'fixture tried to audition an unavailable plan');
 await fire(q(p,source),mode);
 await p.waitForFunction(n=>__rhhQA.rows.length>=n+2,index);
 A.equal(await state(p),'playing','audio started without real playing status');
 const after=await graphs(p),rows=after.rows.slice(index),setting=initial[caseId],expected=[setting.midi[0],lastMidi];
 A.equal(rows.length,2,'preview includes unlocked or extra notes');
 const base=rows[0].start-setting.frames[0][0]/48000;
 for(const [i,v] of rows.entries()){
  A.equal(v.context,rows[0].context);A.equal(v.state,'running');
  A.equal(v.sampleRate,after.contexts[v.context]?.rate);
  A.ok(Number.isFinite(v.sampleRate)&&v.sampleRate>0,'browser did not provide an audio sample rate');
  A.equal(v.type,'sine');A.ok(v.gain,'synth oscillator not connected to source-local gain');
  closeTo(v.hz,440*2**((expected[i]-69)/12),.001,'audible pitch at '+caseId+'/'+source+'/'+i);
  closeTo(v.start-base,setting.frames[i][0]/48000,1e-6,'locked audible onset');
  closeTo(v.stops[0].when-base,setting.frames[i][1]/48000,1e-6,'locked audio release');
 }
 A.ok((await q(p,'monitor').textContent()).trim().length>0,'explicit audition evidence absent');
 const [prefix,suffix]=rows;
 A.ok(prefix.stops[0].when<suffix.start,'the modeled exchange has audible extra sound in the silence');
 return {index,context:rows[0].context,end:suffix.stops[0].when,
  nativeRate:rows[0].sampleRate,pitches:rows.map(v=>v.hz),frames:rows.map(v=>[Math.round((v.start-base)*48000),Math.round((v.stops[0].when-base)*48000)])};
}
async function finish(p,run){
 await p.waitForFunction(()=>document.querySelector('#rhh-audio')?.dataset.state==='ended');
 await p.waitForFunction(i=>__rhhQA.rows.slice(i,i+2).every(r=>r.ended),run.index);
 const rows=(await graphs(p)).rows.slice(run.index,run.index+2);
 return {frames:run.frames,pitches:run.pitches,planRate:48000,nativeRate:run.nativeRate,ended:rows.filter(r=>r.ended).length};
}
async function cancel(p,run,reason,{stale=true}={}){
 const a=await graphs(p),tail=a.rows.slice(run.index,run.index+2);
 A.ok(!['playing','starting'].includes(await state(p)),'obsolete graph still marked as playing after '+reason);
 if(stale)await noReceipt(p);
 for(const v of tail){
  const when=v.stops.at(-1);
  A.ok(v.stops.length>=2&&when.at<run.end-.03&&when.when<run.end-.03,'graph was not stopped early on '+reason);
  A.ok(v.disconnects.some(t=>t<run.end-.03)&&v.gain.disconnects.some(t=>t<run.end-.03),
    'obsolete oscillator or gain remained connected on '+reason);
 }
 return {reason,stopped:2,sourceDisconnected:2,gainDisconnected:2,horizon:run.end};
}
async function coalesce(p){
 await annex(p).evaluate(e=>{
  const w=window.__rhhClose={trusted:false,removed:false,reopened:false};
  e.querySelector(':scope > summary').addEventListener('click',x=>{w.trusted=x.isTrusted&&e.open;},{once:true,capture:true});
  const observer=new MutationObserver(records=>{
   if(e.open||!records.some(r=>r.oldValue!==null))return;
   observer.disconnect();w.removed=true;e.open=true;w.reopened=e.open;
  });
  observer.observe(e,{attributes:true,attributeFilter:['open'],attributeOldValue:true});
 });
 await fire(summary(p),'touch');
 await p.waitForFunction(()=>window.__rhhClose?.reopened);
 A.deepEqual(await p.evaluate(()=>__rhhClose),{trusted:true,removed:true,reopened:true});
}
async function crossMonitor(p,mode){
 const fresh=await start(p,mode,'guide','draft',72);
 await fire(old(p,'reference'),mode);
 await p.waitForFunction(n=>__rhhQA.rows.length>n+2,fresh.index);
 A.ok(await old(p,'transport').isVisible(),'original room audition did not really start');
 const annexStop=await cancel(p,fresh,'original-room-switch',{stale:false});
 const legacy=(await graphs(p)).rows.slice(fresh.index+2);
 A.ok(legacy.length>=12&&legacy.every(v=>v.stops.length===1),'old monitor should still be genuinely playing');
 const replacement=await start(p,mode,'guide','reference',72);
 A.ok(await old(p,'transport').isHidden(),'annex did not stop old room transport');
 const prior=(await graphs(p)).rows.slice(fresh.index+2,replacement.index);
 A.equal(prior.length,legacy.length);
 A.ok(prior.every(v=>v.stops.length>=2&&v.stops.at(-1).when<v.stops[0].when),'old room oscillator was left running under annex');
 await fire(q(p,'stop'),mode);
 const second=await cancel(p,replacement,'user-stop-switch',{stale:false});
 return {annexStop,oldOscillatorsStopped:prior.length,annexManualStop:second};
}
async function alternatives(p,id,mode){
 const o=initial[id],out=[];
 for(const [n,s,w] of [[o.correct,'start',[true,true,true]],[o.correct,'latest',[true,true,true]],
  [o.enharmonic,'start',[false,true,true]],[o.untransposed,'start',[false,false,true]],
  [o.correct,'early',[true,true,false]],[o.correct,'late',[true,true,false]]]){
  await author(p,n,s,mode);out.push({draft:[n,s],flags:await grade(p,w,mode)});
 }
 await author(p,o.correct,'start',mode);
 return out;
}
async function journey(browser,origin,mode,observed){
 const {ctx,p}=await fresh(browser,origin,mode,observed);
 try{
  A.equal(await annex(p).count(),1,'missing M427 double-reed instrument handoff annex in this exact revision');
  A.equal(await annex(p).getAttribute('open'),null,'annex must be opt-in');
  const cold=await oldState(p),legacy=await seedOld(p,mode);
  await quiet(p);await fire(summary(p),mode);
  const rendered=mode==='touch';
  if(rendered){
   await canvas(p).waitFor({state:'visible'});
   await p.waitForFunction(()=>document.querySelector('#rhh-canvas')?.dataset.renderer==='perspective');
   A.ok(await q(p,'fallback').isHidden());
  }else{
   await q(p,'fallback').waitFor({state:'visible'});
   A.ok(await canvas(p).isHidden());
   await tabFocus(p);
  }
  const layout=await sizes(p,rendered);
  A.equal(await q(p,'case').inputValue(),'guide');
  A.deepEqual(await values(p),['','']);
  await noReceipt(p);await noDurable(p);
  const guide=await alternatives(p,'guide',mode);
  await quiet(p);
  const audio={guide:[],transfer:[],canceled:[]};
  if(mode==='touch'){
   audio.guide.push(await finish(p,await start(p,mode,'guide','reference',72)));
   audio.guide.push(await finish(p,await start(p,mode,'guide','draft',72)));
   A.deepEqual(audio.guide[0],audio.guide[1],'guide written fifth must render same pitch and pulse windows as concert source');
   await grade(p,[true,true,true],mode);
   let v=await start(p,mode,'guide','draft',72);
   await write(p,'slot','latest',mode);
   audio.canceled.push(await cancel(p,v,'edit'));
   await grade(p,[true,true,true],mode);
   v=await start(p,mode,'guide','draft',72);
   await coalesce(p);
   audio.canceled.push(await cancel(p,v,'coalesced-close'));
   A.deepEqual(await values(p),['g5','latest'],'rapid native close changed authored draft');
   v=await start(p,mode,'guide','draft',72);
   await useCase(p,'transfer');
   audio.canceled.push(await cancel(p,v,'case-switch'));
   await p.waitForFunction(({context,end})=>__rhhQA.byContext[context]()>=end+.085,v);
   A.equal((await graphs(p)).rows.length,v.index+2,'a stale callback replayed an old graph');
   A.ok(!['starting','playing'].includes(await state(p)));
  }else await useCase(p,'transfer');
  A.deepEqual(await values(p),['',''],'untouched transfer draft must be independent and blank');
  const transfer=await alternatives(p,'transfer',mode);
  if(mode==='touch'||mode==='noCanvas'){
   audio.transfer.push(await finish(p,await start(p,mode,'transfer','reference',66)));
   await author(p,'d-flat5','start',mode);
   await grade(p,[false,true,true],mode);
   audio.transfer.push(await finish(p,await start(p,mode,'transfer','draft',66)));
   A.deepEqual(audio.transfer[0],audio.transfer[1],'enharmonic spelling foil did not preserve the real sounding onset and pitch');
   await author(p,'f-sharp4','start',mode);
   await grade(p,[false,false,true],mode);
   audio.transfer.push(await finish(p,await start(p,mode,'transfer','draft',59)));
   A.notEqual(audio.transfer[1].pitches[1],audio.transfer[2].pitches[1],'actual sounding error must be audible');
  }
  await fire(q(p,'reset'),mode);A.deepEqual(await values(p),['','']);
  await useCase(p,'guide');A.deepEqual(await values(p),['g5',mode==='touch'?'latest':'start']);
  if(mode==='touch')audio.mutualExclusion=await crossMonitor(p,mode);
  A.deepEqual(await oldState(p),legacy,'new annex changed the original three-reed study work/grade');
  await noDurable(p);
  const events=await trace(p);
  const input={canvasTaps:events.touch.filter(id=>id==='rhh-canvas').length,selected:[...new Set(events.changes
   .map(e=>e[0]).filter(x=>x.startsWith('rhh-')))].sort(),arrows:events.keys.filter(e=>e[0].startsWith('rhh-')&&/^Arrow/.test(e[1])).length,
   enters:events.keys.filter(e=>e[0].startsWith('rhh-')&&e[1]==='Enter').length};
  if(mode==='touch')A.ok(input.canvasTaps>=16);
  else {
   A.equal(input.canvasTaps,0);A.ok(input.enters>=10&&input.arrows>=12);
   A.deepEqual(input.selected,['rhh-case','rhh-note','rhh-slot']);
  }
  A.equal((await p.reload()).status(),200);await p.waitForFunction(()=>document.querySelector('#rc-cell')?.options.length>=8);
  A.equal(await annex(p).getAttribute('open'),null,'annex open state was durably retained');
  await fire(summary(p),mode);
  A.deepEqual(await values(p),['',''],'new document must not resurrect a transient draft');
  await noReceipt(p);await quiet(p);await noDurable(p);A.deepEqual(await oldState(p),cold);
  return {mode,layout,guide,transfer,input,audio,newPageIsBlank:true,originalRoomIsolated:true};
 }finally{await ctx.close();}
}
(async()=>{
 let browser,h;
 try{
  h=await host();
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  const observed={errors:[],http:[],external:[],methods:[],media:[]},results=[];
  for(const mode of ['touch','noCanvas'])results.push(await journey(browser,h.origin,mode,observed));
  A.deepEqual(observed,{errors:[],http:[],external:[],methods:[],media:[]});
  console.log(JSON.stringify({engine,version:browser.version(),serve:process.env.QA_STATIC_DIR?'static':'source',
   tree:h.root,variants:results,observed,physicalTechniqueVerified:false}));
 }finally{
  await browser?.close();
  if(h?.server.listening)await new Promise((yes,no)=>h.server.close(e=>e?no(e):yes()));
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
