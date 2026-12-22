'use strict';
// Audited native input and the live scheduler, not pronunciation or performance QA.
const A=require('node:assert/strict'),path=require('node:path');
const {readFile,realpath}=require('node:fs/promises'),{createServer}=require('node:http');
const pw=require('playwright');
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium',widths=[264,320,1366],height=568;
const port=Number(process.env.QA_PORT||0),route='/lyric-prosody-stage.html';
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
 const q=window.__edtQA={touch:[],keys:[],changes:[],clicks:[],contexts:[],rows:[],
  storage:[],history:[],media:[],byContext:[]};
 if(mode==='noCanvas'){
  const real=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='edt-canvas'?null:real.apply(this,args);};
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
    o.start=(...a)=>{
     const when=a[0]??0,result=start(...a),hz=frequencies.filter(x=>x[1]<=when+1e-8).at(-1)?.[0]??o.frequency.value;
     row={hz,type:o.type,start:when,at:ctx.currentTime,state:ctx.state,sampleRate:ctx.sampleRate,
      context:contextIds.get(ctx),stops:[],disconnects:[],gain,ended:false};
     q.rows.push(row);return result;
    };
    o.stop=(...a)=>{const result=stop(...a);row?.stops.push({when:a[0]??ctx.currentTime,at:ctx.currentTime});return result;};
    o.disconnect=(...a)=>{const result=disconnect(...a);row?.disconnects.push(ctx.currentTime);return result;};
    o.addEventListener('ended',e=>{if(row)row.ended=e.isTrusted;});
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
const fields=['tail','direction','connection'];
const criteria=['timing','direction','continuous'];
const expected={
 guide:{word:'high',notes:[[65,4800,52800]],tails:[28800,43200,45600,50400]},
 transfer:{word:'go',notes:[[67,4800,28800],[69,28800,62400]],tails:[21600,52800,55200,60000]},
};
const tailIds=['early','tail-a','tail-b','late'];
const q=(p,id)=>p.locator('#edt-'+id),old=(p,id)=>p.locator('#lp-'+id),annex=p=>q(p,'room');
const summary=p=>annex(p).locator(':scope > summary'),canvas=p=>q(p,'canvas');
const state=p=>q(p,'audio').getAttribute('data-state');
const fire=(loc,mode)=>mode==='touch'?loc.tap():loc.press('Enter');
const active=p=>p.evaluate(()=>document.activeElement?.id);
const nextFrame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const trace=p=>p.evaluate(()=>({touch:__edtQA.touch,keys:__edtQA.keys,changes:__edtQA.changes,clicks:__edtQA.clicks}));
const graphs=p=>p.evaluate(()=>({contexts:__edtQA.contexts,rows:__edtQA.rows,times:__edtQA.byContext.map(f=>f())}));
const hz=midi=>440*2**((midi-69)/12);
const closeTo=(number,target,tol,message)=>A.ok(Math.abs(number-target)<=tol,message+': '+number+' !== '+target);

async function fresh(browser,origin,mode,observed){
 const context=await browser.newContext({viewport:{width:320,height},hasTouch:mode==='touch',
  reducedMotion:'reduce',serviceWorkers:'block'});
 try{
  const p=await context.newPage();p.setDefaultTimeout(6800);
  p.on('pageerror',e=>observed.errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')observed.errors.push(m.text());});
  p.on('response',res=>{if(res.status()>=400)observed.http.push([res.status(),res.url()]);});
  await context.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(u.origin!==origin)observed.external.push(u.href);
   if(!['GET','HEAD'].includes(req.method()))observed.methods.push([req.method(),u.href]);
   if(req.resourceType()==='media'||/\.(flac|mp3|mp4|wav|ogg|opus)$/i.test(u.pathname))observed.media.push(u.href);
   return u.origin===origin&&['GET','HEAD'].includes(req.method())?r.continue():r.abort();
  });
  await p.addInitScript(probes,mode);
  A.equal((await p.goto(origin+route)).status(),200);
  await p.waitForFunction(()=>document.querySelectorAll('#lp-notes [data-index]').length===11);
  return {context,p};
 }catch(e){await context.close();throw e;}
}

async function oldState(p){
 return p.evaluate(()=>{
  const a=['guide','transfer','mode','clock','text','edit-a','edit-b','count','underlay','result','checks','receipt']
   .map(id=>{const x=document.getElementById('lp-'+id);return [id,x.textContent,x.getAttribute('aria-pressed'),Object.entries(x.dataset).sort()];});
  return {summary:a,notes:[...document.querySelectorAll('#lp-notes [data-index]')].map(e=>[e.dataset.index,e.dataset.start])};
 });
}
async function seedOld(p,mode){
 const b=p.locator('#lp-notes [data-index="3"]');
 await fire(b,mode);A.equal(await b.getAttribute('data-start'),'true');
 await fire(old(p,'check'),mode);
 A.notEqual(await old(p,'checks').getAttribute('data-passed'),null,'original exercise grade not revealed');
 return oldState(p);
}
async function noDurable(p){
 A.deepEqual(await p.evaluate(()=>['storage','history','media'].map(k=>__edtQA[k])),[[],[],[]]);
 A.deepEqual(await p.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
}
async function quiet(p){
 const a=await graphs(p);A.deepEqual(a.rows,[],'a non-audition action started audio');
 A.deepEqual(a.contexts,[],'a non-audition action created an audio context');
}
const overlap=(a,b)=>Math.min(a.x+a.width/2,b.x+b.width/2)>Math.max(a.x-a.width/2,b.x-b.width/2)+.02&&
 Math.min(a.y+a.height/2,b.y+b.height/2)>Math.max(a.y-a.height/2,b.y-b.height/2)+.02;
async function projection(p){
 const d=await canvas(p).evaluate(c=>{
  const {width,height}=c.getBoundingClientRect();
  return {width,height,...JSON.parse(c.dataset.projection)};
 });
 const hits=fields.flatMap(f=>d[f]);
 for(const [i,f] of fields.entries())A.equal(new Set(d[f].map(t=>t.id)).size,i===0?4:2);
 A.equal(hits.length,8);
 for(const t of hits){
  A.ok(t.width>=43.99&&t.height>=43.99,'undersized projected target: '+JSON.stringify(t));
  A.ok(t.x-t.width/2>=-.1&&t.y-t.height/2>=-.1&&t.x+t.width/2<=d.width+.1&&t.y+t.height/2<=d.height+.1,
      'projected target extends beyond real Canvas: '+JSON.stringify({t,size:[d.width,d.height]}));
  A.ok(!hits.some(o=>o!==t&&overlap(t,o)),'overlapping projected target: '+t.id);
 }
 A.deepEqual(d.tail.toSorted((a,b)=>a.x-b.x).map(x=>x.id),tailIds,'tail choice rail should follow time');
 return d;
}
async function sizes(p,rendered){
 const out=[];
 for(const width of widths){
  await p.setViewportSize({width,height});await nextFrame(p);
  const actual=await p.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth,document.documentElement.scrollLeft]);
  A.deepEqual(actual,[width,height,width,0],'annex viewport reflow');
  const pts=await annex(p).evaluate(root=>[...root.querySelectorAll('summary,button,select')]
   .filter(e=>e.getClientRects().length).map(e=>{const r=e.getBoundingClientRect();return [e.id||'summary',r.width,r.height];}));
  A.ok(pts.length>=8);
  for(const t of pts)A.ok(t[1]>=43.99&&t[2]>=43.99,'undersized native target: '+t.join(' '));
  if(!rendered)A.ok(await canvas(p).isHidden());
  const g=rendered?await projection(p):null;
  out.push({viewport:actual,nativeMinimum:Math.min(...pts.flatMap(t=>t.slice(1))),
    projectedMinimum:g?Math.min(...fields.flatMap(f=>g[f]).flatMap(t=>[t.width,t.height])):null});
 }
 await p.setViewportSize({width:320,height});await nextFrame(p);
 return out;
}
async function pixelDigest(p){
 return canvas(p).evaluate(c=>{
  const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  let hash=2166136261,painted=0;
  for(let i=0;i<pixels.length;i+=4){hash=Math.imul(hash^pixels[i]^pixels[i+1]<<8^pixels[i+2]<<16^pixels[i+3]<<24,16777619);painted+=pixels[i+3]>0;}
  return {hash:hash>>>0,painted};
 });
}
async function byKey(p,loc,id){
 const ix=await loc.evaluate((e,id)=>({current:e.selectedIndex,target:[...e.options].findIndex(o=>o.value===id)}),id);
 A.ok(ix.current>=0&&ix.target>=0,'unknown native choice '+id);
 if(ix.current!==ix.target){
  const start=(await trace(p)).changes.length;
  await loc.focus();
  for(let i=0;i<Math.abs(ix.current-ix.target);i++)await p.keyboard.press(ix.target>ix.current?'ArrowDown':'ArrowUp');
  A.deepEqual((await trace(p)).changes.slice(start).at(-1),[await loc.getAttribute('id'),id],'select change must be real native keyboard input');
 }
 A.equal(await loc.inputValue(),id);
}
const values=p=>Promise.all(fields.map(f=>q(p,f).inputValue()));
async function noReceipt(p){
 const res=q(p,'result');
 A.ok(await res.isHidden()||(await res.getAttribute('data-accepted'))===null,
   'an obsolete result remained after an edit or close');
}
async function write(p,field,choice,mode){
 const before=await values(p),i=fields.indexOf(field);
 if(before[i]===choice)return;
 if(mode==='touch'){
  const c=canvas(p);await c.scrollIntoViewIfNeeded();
  const g=await projection(p),hit=g[field].find(t=>t.id===choice);
  A.ok(hit,'missing projected choice '+field+'/'+choice);
  const prior=await pixelDigest(p),count=(await trace(p)).touch.filter(id=>id==='edt-canvas').length;
  A.ok(prior.painted>50);
  await c.tap({position:{x:hit.x,y:hit.y}});await nextFrame(p);
  A.equal((await trace(p)).touch.filter(id=>id==='edt-canvas').length,count+1,'native touchscreen Canvas witness missing');
  A.notEqual((await pixelDigest(p)).hash,prior.hash,'projected selection did not visibly alter the rendered stage');
 }else await byKey(p,q(p,field),choice);
 const after=[...before];after[i]=choice;A.deepEqual(await values(p),after);
 await noReceipt(p);
}
async function author(p,answers,mode){for(const [i,field] of fields.entries())await write(p,field,answers[i],mode);}
async function grade(p,want,mode){
 await fire(q(p,'check'),mode);
 const actual=await q(p,'result').evaluate((x,keys)=>[...keys.map(k=>x.dataset[k]),x.textContent],[...criteria,'accepted','complete']);
 A.deepEqual(actual.slice(0,5),[...want,want.every(Boolean),true].map(String));
 A.match(actual.at(-1),/[\p{Script=Han}]{2}/u,'readable independent feedback missing');
 return want;
}
async function tabFocus(p) {
 await summary(p).focus();
 let count=0;
 while(await active(p)!=='edt-case'&&count<8){await p.keyboard.press('Tab');count++;}
 A.ok(count>=1&&count<8,'real Tab failed to reach annex case option');
 const ring=await q(p,'case').evaluate(e=>[e.matches(':focus-visible'),getComputedStyle(e).outlineStyle,parseFloat(getComputedStyle(e).outlineWidth)]);
 A.ok(ring[0]&&ring[1]!=='none'&&ring[2]>=2,'no visible keyboard focus ring: '+JSON.stringify(ring));
 return count;
}
async function useCase(p,id){await byKey(p,q(p,'case'),id);await noReceipt(p);}
const forward='nucleus-offglide',reverse='offglide-nucleus',continuous='continuous',reattack='reattack';
async function alternatives(p,mode){
 const out=[];
 for(const [draft,want] of [
  [['tail-a',forward,continuous],[true,true,true]],
  [['tail-b',forward,continuous],[true,true,true]],
  [['early',forward,continuous],[false,true,true]],
  [['late',forward,continuous],[false,true,true]],
  [['tail-a',reverse,continuous],[true,false,true]],
  [['tail-a',forward,reattack],[true,true,false]],
 ]){
  await author(p,draft,mode);out.push({draft,flags:await grade(p,want,mode)});
 }
 await author(p,['tail-a',forward,continuous],mode);
 return out;
}
async function start(p,mode,caseId,source,{tail='tail-a',dir=forward,link=continuous}={}){
 const c=expected[caseId],transition=c.tails[tailIds.indexOf(tail)];
 const segments=c.notes.flatMap(([midi,start,end])=>link===reattack&&transition>start&&transition<end
  ?[[midi,start,transition],[midi,transition,end]]:[[midi,start,end]]);
 const wanted=segments.flatMap(([midi,on,off])=>[[hz(midi),on,off],[2*hz(midi),on,off]]);
 const index=(await graphs(p)).rows.length;
 await fire(q(p,source),mode);
 await p.waitForFunction(n=>__edtQA.rows.length>=n,index+wanted.length);
 A.equal(await state(p),'playing','playback status without live production audio');
 const a=await graphs(p),nodes=a.rows.slice(index),base=nodes[0].start-wanted[0][1]/48000;
 A.equal(nodes.length,wanted.length,'wrong number of attacks at locked or internal time');
 for(const [i,v] of nodes.entries()){
  const [pitch,on,off]=wanted[i];
  A.equal(v.type,'sine');A.equal(v.state,'running');
  A.ok(Number.isFinite(v.sampleRate)&&v.sampleRate>0);
  A.equal(a.contexts[v.context]?.rate,v.sampleRate);
  A.equal(v.context,nodes[0].context);
  closeTo(v.hz,pitch,.001,'real oscillator pitch at '+caseId+'/'+source+'/'+i);
  closeTo(v.start-base,on/48000,1e-6,'locked audio attack');
  closeTo(v.stops[0].when-base,off/48000,1e-6,'locked audio release');
  A.ok(v.gain?.ramps.length>0,'missing source-local gain envelope');
  closeTo(v.gain.ramps.at(-1)[0],0,1e-8,'end envelope is not silent');
 }
 const framesOf=n=>[Math.round((n.start-base)*48000),Math.round((n.stops[0].when-base)*48000)];
 const frameRamp=(row,frame)=>row.gain.ramps.find(v=>Math.abs(v[1]-base-frame/48000)<.000001)?.[0];
 let color=null;
 if(link===continuous){
  const upper=nodes.filter((n,i)=>i%2===1).find(n=>framesOf(n)[0]<=transition&&framesOf(n)[1]>=transition+1920);
  A.ok(upper,'must stay on one scored note while color moves');
  color=[frameRamp(upper,transition),frameRamp(upper,transition+1920)];
  const pair=dir===forward?[.022,.075]:[.075,.022];
  color.forEach((v,i)=>closeTo(v,pair[i],1e-8,'40ms vowel color envelope'));
 }
 const monitor=(await q(p,'monitor').textContent()).trim();
 A.ok(monitor.length>8,'explicit audible timing evidence should be described on the page');
 return {index,n:nodes.length,context:nodes[0].context,end:nodes.at(-1).stops[0].when,caseId,source,
  issue:link===reattack?'extra-onset':dir===reverse?'reverse-color':tail==='early'?'early-color':null,
  rate:nodes[0].sampleRate,planRate:48000,transition,color,
  rows:nodes.map(v=>({hz:v.hz,frames:framesOf(v)}))};
}
async function finish(p,s){
 await p.waitForFunction(()=>document.querySelector('#edt-audio')?.dataset.state==='ended');
 await p.waitForFunction(({index,n})=>__edtQA.rows.slice(index,index+n).every(r=>r.ended),s);
 const {index,n,context,end,...out}=s;
 return {...out,ended:(await graphs(p)).rows.slice(index,index+n).filter(r=>r.ended).length};
}
async function cancel(p,s,reason,{stale=true}={}){
 const a=await graphs(p),oldRows=a.rows.slice(s.index,s.index+s.n);
 A.ok(!['starting','playing'].includes(await state(p)),reason+' retained a live preview');
 if(stale)await noReceipt(p);
 A.equal(oldRows.length,s.n);
 for(const n of oldRows){
  const last=n.stops.at(-1);
  A.ok(n.stops.length>=2&&last.at<s.end-.03&&last.when<s.end-.03,reason+' did not stop the old graph early');
  A.ok(n.disconnects.some(t=>t<s.end-.03)&&n.gain.disconnects.some(t=>t<s.end-.03),
      reason+' did not disconnect oscillator and its associated gain');
 }
 return {reason,stopped:s.n,sourceDisconnected:s.n,gainDisconnected:s.n};
}
async function coalescedClose(p){
 await annex(p).evaluate(e=>{
  const w=window.__edtClose={trusted:false,removed:false,reopened:false};
  e.querySelector(':scope > summary').addEventListener('click',x=>{w.trusted=x.isTrusted&&e.open;},{once:true,capture:true});
  const obs=new MutationObserver(records=>{
   if(e.open||!records.some(r=>r.oldValue!==null))return;
   obs.disconnect();w.removed=true;e.open=true;w.reopened=e.open;
  });
  obs.observe(e,{attributes:true,attributeFilter:['open'],attributeOldValue:true});
 });
 await fire(summary(p),'touch');
 await p.waitForFunction(()=>window.__edtClose?.reopened);
 A.deepEqual(await p.evaluate(()=>__edtClose),{trusted:true,removed:true,reopened:true});
}
async function crossMonitor(p){
 const a=await start(p,'touch','transfer','reference');
 await fire(old(p,'tune'),'touch');
 await p.waitForFunction(n=>__edtQA.rows.length>n,a.index+a.n);
 A.ok(await old(p,'stop').isEnabled(),'original playback did not really start');
 const annexCut=await cancel(p,a,'original-play',{stale:false});
 const before=await graphs(p),newer=before.rows.slice(a.index+a.n);
 A.ok(newer.length>=22&&newer.every(n=>n.stops.length===1),'original graph incomplete');
 const b=await start(p,'touch','transfer','reference');
 A.ok(await old(p,'stop').isDisabled(),'annex playing did not stop original monitor');
 const cut=(await graphs(p)).rows.slice(a.index+a.n,b.index);
 A.equal(cut.length,newer.length);
 A.ok(cut.every(n=>n.stops.length>=2&&n.stops.at(-1).when<n.stops[0].when),'old oscillator was still active');
 await fire(q(p,'stop'),'touch');
 const explicit=await cancel(p,b,'manual-stop',{stale:false});
 return {annexCut,oldStopped:cut.length,explicit};
}
async function journey(browser,origin,mode,observed){
 const {context,p}=await fresh(browser,origin,mode,observed);
 try{
  A.equal(await annex(p).count(),1,'missing M429 English diphthong tail annex in this exact revision');
  A.equal(await annex(p).getAttribute('open'),null,'annex must be opt-in');
  const cold=await oldState(p),legacy=await seedOld(p,mode);
  await quiet(p);await fire(summary(p),mode);
  const rendered=mode==='touch';
  if(rendered){
   await canvas(p).waitFor({state:'visible'});
   await p.waitForFunction(()=>document.querySelector('#edt-canvas')?.dataset.renderer==='perspective');
   A.ok(await q(p,'fallback').isHidden());
  }else {
   await q(p,'fallback').waitFor({state:'visible'});
   A.ok(await canvas(p).isHidden());await tabFocus(p);
  }
  const layout=await sizes(p,rendered);
  A.equal(await q(p,'case').inputValue(),'guide');
  A.deepEqual(await values(p),['','','']);
  await noReceipt(p);await noDurable(p);await quiet(p);
  const guide=await alternatives(p,mode),audio={guide:[],transfer:[],canceled:[]};
  await quiet(p);
  if(rendered){
   audio.guide.push(await finish(p,await start(p,mode,'guide','reference')));
   await author(p,['tail-b',forward,continuous],mode);
   audio.guide.push(await finish(p,await start(p,mode,'guide','draft',{tail:'tail-b'})));
   A.deepEqual(audio.guide[0].rows,audio.guide[1].rows,'legal alternative moved a scored attack or release');
  }
  await useCase(p,'transfer');A.deepEqual(await values(p),['','',''],'transfer did not start with a separate blank draft');
  const transfer=await alternatives(p,mode);
  audio.transfer.push(await finish(p,await start(p,mode,'transfer','reference')));
  await author(p,['early',forward,continuous],mode);
  await grade(p,[false,true,true],mode);
  audio.transfer.push(await finish(p,await start(p,mode,'transfer','draft',{tail:'early'})));
  await author(p,['tail-a',reverse,continuous],mode);
  await grade(p,[true,false,true],mode);
  audio.transfer.push(await finish(p,await start(p,mode,'transfer','draft',{dir:reverse})));
  await author(p,['tail-a',forward,reattack],mode);
  await grade(p,[true,true,false],mode);
  audio.transfer.push(await finish(p,await start(p,mode,'transfer','draft',{link:reattack})));
  for(const s of audio.transfer.slice(1,3))A.deepEqual(s.rows,audio.transfer[0].rows,'a color-only error created a spurious pitch event');
  A.equal(audio.transfer[3].rows.length,audio.transfer[0].rows.length+2,'reattack foil must add exactly one attack pair');
  await author(p,['tail-a',forward,continuous],mode);
  if(rendered){
   await grade(p,[true,true,true],mode);
   let live=await start(p,mode,'transfer','draft');
   await write(p,'tail','tail-b',mode);
   audio.canceled.push(await cancel(p,live,'edit'));
   await grade(p,[true,true,true],mode);
   live=await start(p,mode,'transfer','draft',{tail:'tail-b'});
   await coalescedClose(p);
   audio.canceled.push(await cancel(p,live,'coalesced-close'));
   A.deepEqual(await values(p),['tail-b',forward,continuous]);
   live=await start(p,mode,'transfer','draft',{tail:'tail-b'});
   await useCase(p,'guide');audio.canceled.push(await cancel(p,live,'case-switch'));
   await p.waitForFunction(({context,end})=>__edtQA.byContext[context]()>=end+.06,live);
   A.equal((await graphs(p)).rows.length,live.index+live.n,'expired transport restarted itself');
   A.deepEqual(await values(p),['tail-b',forward,continuous],'guide draft was not preserved independently');
   await useCase(p,'transfer');
   audio.mutualExclusion=await crossMonitor(p);
  }else{
   await grade(p,[true,true,true],mode);
   const live=await start(p,mode,'transfer','draft');
   await fire(summary(p),mode);
   await q(p,'result').waitFor({state:'hidden'});
   audio.canceled.push(await cancel(p,live,'keyboard-close'));
   await fire(summary(p),mode);await noReceipt(p);
   A.deepEqual(await values(p),['tail-a',forward,continuous]);
  }
  await fire(q(p,'reset'),mode);
  A.deepEqual(await values(p),['','','']);
  await useCase(p,'guide');
  A.deepEqual(await values(p),[rendered?'tail-b':'tail-a',forward,continuous],'reset affected the wrong work order');
  await noDurable(p);
  A.deepEqual(await oldState(p),legacy,'annex altered original room draft or grade');
  const events=await trace(p);
  const input={canvasTaps:events.touch.filter(id=>id==='edt-canvas').length,selected:[...new Set(events.changes
   .map(e=>e[0]).filter(id=>id.startsWith('edt-')))].sort(),arrows:events.keys.filter(e=>e[0].startsWith('edt-')&&/^Arrow/.test(e[1])).length,
   enters:events.keys.filter(e=>e[0].startsWith('edt-')&&e[1]==='Enter').length};
  if(rendered)A.ok(input.canvasTaps>=20);
  else {
   A.equal(input.canvasTaps,0);A.ok(input.arrows>=15&&input.enters>=12);
   A.deepEqual(input.selected,['edt-case','edt-connection','edt-direction','edt-tail']);
  }
  A.equal((await p.reload()).status(),200);
  await p.waitForFunction(()=>document.querySelectorAll('#lp-notes [data-index]').length===11);
  A.equal(await annex(p).getAttribute('open'),null);
  await fire(summary(p),mode);
  A.deepEqual(await values(p),['','','']);
  await noReceipt(p);await noDurable(p);await quiet(p);
  A.deepEqual(await oldState(p),cold);
  return {mode,layout,guide,transfer,input,audio,newPageIsBlank:true,originalRoomIsolated:true};
 }finally{await context.close();}
}

(async()=>{
 let browser,h;
 try{
  h=await host();
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  const variants=[],observed={errors:[],http:[],external:[],methods:[],media:[]};
  for(const mode of ['touch','noCanvas'])variants.push(await journey(browser,h.origin,mode,observed));
  A.deepEqual(observed,{errors:[],http:[],external:[],methods:[],media:[]});
  console.log(JSON.stringify({engine,version:browser.version(),serve:process.env.QA_STATIC_DIR?'static':'source',
   tree:h.root,variants,observed,physicalPronunciationVerified:false}));
 }finally{
  await browser?.close();
  if(h?.server.listening)await new Promise((yes,no)=>h.server.close(e=>e?no(e):yes()));
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
