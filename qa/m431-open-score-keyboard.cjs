'use strict';
// Real browser paths: Playwright drives native Canvas touch and keyboard.
// Fixed score/foil oracle below is not imported from the product's grader.
const A=require('node:assert/strict'),path=require('node:path'),pw=require('playwright');
const {readFile,realpath}=require('node:fs/promises'),{createServer}=require('node:http');
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium',height=568;
const nominal=process.env.QA_STATIC_DIR?'static':'source';
const port=Number(process.env.QA_PORT||0),route='/two-hand-lab.html';
A.ok(['chromium','webkit'].includes(engine)&&Number.isInteger(port)&&port>=0&&port<=65535);
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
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
 return {server,origin:'http://127.0.0.1:'+server.address().port};
}
function probe(mode){
 const q=window.__oskQA={touch:[],pointer:[],keys:[],changes:[],clicks:[],contexts:[],rows:[],byContext:[],
  storage:[],history:[],media:[],deniedCanvas:0};
 if(mode==='noCanvas'){
  const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...args){if(this.id==='osk-canvas'){q.deniedCanvas++;return null;}return get.apply(this,args);};
 }
 const id=e=>e.target.closest('[id]')?.id||'';
 document.addEventListener('touchstart',e=>{if(e.isTrusted)q.touch.push(id(e));},{capture:true,passive:true});
 document.addEventListener('pointerdown',e=>{if(e.isTrusted)q.pointer.push([id(e),e.pointerType]);},true);
 document.addEventListener('keydown',e=>{if(e.isTrusted)q.keys.push([id(e),e.key]);},true);
 document.addEventListener('change',e=>{
  q.changes.push([id(e),e.target.value,e.isTrusted]);
 },true);
 document.addEventListener('click',e=>{if(e.isTrusted)q.clicks.push([id(e),e.detail]);},true);
 for(const key of ['setItem','removeItem','clear']){
  const fn=Storage.prototype[key];
  Storage.prototype[key]=function(...a){q.storage.push([key,...a]);return fn.apply(this,a);};
 }
 for(const key of ['pushState','replaceState']){
  const fn=History.prototype[key];History.prototype[key]=function(...a){q.history.push(key);return fn.apply(this,a);};
 }
 const play=HTMLMediaElement.prototype.play;
 HTMLMediaElement.prototype.play=function(...a){q.media.push(this.id);return play.apply(this,a);};
 const gains=new WeakMap(),ids=new WeakMap(),epochs=new WeakSet();
 for(const key of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext']){
  const C=window[key];if(typeof C!=='function')continue;
  if(!epochs.has(C.prototype)&&typeof C.prototype.createOscillator==='function'){
   epochs.add(C.prototype);
   const makeGain=C.prototype.createGain,makeOsc=C.prototype.createOscillator;
   Object.defineProperty(C.prototype,'createGain',{configurable:true,writable:true,value:function(...args){
    const ctx=this,g=makeGain.apply(ctx,args),P=g.gain,record={disconnects:[],events:[]};gains.set(g,record);
    const cut=g.disconnect.bind(g);g.disconnect=(...a)=>{const ret=cut(...a);record.disconnects.push(ctx.currentTime);return ret;};
    for(const method of ['setValueAtTime','linearRampToValueAtTime','exponentialRampToValueAtTime','cancelScheduledValues','setTargetAtTime']){
     const native=P[method].bind(P);P[method]=(...a)=>{const ret=native(...a);record.events.push([method,...a]);return ret;};
    }
    return g;
   }});
   Object.defineProperty(C.prototype,'createOscillator',{configurable:true,writable:true,value:function(...args){
    const ctx=this,o=makeOsc.apply(ctx,args),P=o.frequency;let row, gain;
    const start=o.start.bind(o),stop=o.stop.bind(o),connect=o.connect.bind(o),cut=o.disconnect.bind(o),freq=P.setValueAtTime.bind(P);
    const frequencies=[];
    P.setValueAtTime=(...a)=>{const ret=freq(...a);frequencies.push(a);return ret;};
    o.connect=(node,...a)=>{const ret=connect(node,...a);gain=gains.get(node);return ret;};
    o.start=(...a)=>{
     const t=a[0]??0,ret=start(...a),hz=frequencies.filter(x=>x[1]<=t+1e-8).at(-1)?.[0]??P.value;
     row={hz,t,type:o.type,at:ctx.currentTime,context:ids.get(ctx),stops:[],disconnects:[],gain,ended:false};
     q.rows.push(row);return ret;
    };
    o.stop=(...a)=>{const ret=stop(...a);row?.stops.push([a[0]??ctx.currentTime,ctx.currentTime]);return ret;};
    o.disconnect=(...a)=>{const ret=cut(...a);row?.disconnects.push(ctx.currentTime);return ret;};
    o.addEventListener('ended',e=>{if(row)row.ended=e.isTrusted;});return o;
   }});
  }
  window[key]=new Proxy(C,{construct(target,args,newTarget){
   const ctx=Reflect.construct(target,args,newTarget),n=q.contexts.length;ids.set(ctx,n);
   q.contexts.push({key,rate:ctx.sampleRate});q.byContext[n]=()=>ctx.currentTime;return ctx;
  }});
 }
}
const q=(p,id)=>p.locator('#osk-'+id),old=(p,id)=>p.locator('#th-'+id),canvas=p=>q(p,'canvas');
const state=p=>q(p,'audio').getAttribute('data-state'),fire=(loc,mode)=>mode==='touch'?loc.tap():loc.press('Enter');
const nextFrame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const audio=p=>p.evaluate(()=>({contexts:__oskQA.contexts,rows:__oskQA.rows,now:__oskQA.byContext.map(f=>f())}));
const trace=p=>p.evaluate(()=>({touch:__oskQA.touch,pointer:__oskQA.pointer,keys:__oskQA.keys,
 clicks:__oskQA.clicks,changes:__oskQA.changes}));
const hz=midi=>440*2**((midi-69)/12),eps=(a,b,d)=>Math.abs(a-b)<=d;
async function fresh(browser,origin,mode,expected,observed){
 const context=await browser.newContext({viewport:{width:320,height},hasTouch:mode==='touch',
  reducedMotion:'reduce',serviceWorkers:'block',forcedColors:'none'});
 try{
  const p=await context.newPage();p.setDefaultTimeout(7200);p.setDefaultNavigationTimeout(10000);
  p.on('pageerror',e=>observed.errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')observed.errors.push(m.text());});
  p.on('response',r=>{if(r.status()>=400)observed.http.push([r.status(),r.url()]);});
  await context.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(u.origin!==origin)observed.external.push(u.href);
   if(!['GET','HEAD'].includes(req.method()))observed.methods.push([req.method(),u.href]);
   if(req.resourceType()==='media'||/\.(flac|mp3|mp4|wav|ogg|opus)$/i.test(u.pathname))observed.media.push(u.href);
   return u.origin===origin&&['GET','HEAD'].includes(req.method())?r.continue():r.abort();
  });
  await p.addInitScript(probe,mode);
  A.equal((await p.goto(origin+route)).status(),200);
  await p.waitForFunction(()=>document.querySelectorAll('#th-right-keys button').length===5);
  if(expected)await q(p,'entry').waitFor({state:'visible'});
  return {context,p};
 }catch(e){await context.close();throw e;}
}
async function byKey(p,loc,id){
 const ix=await loc.evaluate((e,id)=>({current:e.selectedIndex,target:[...e.options].findIndex(o=>o.value===id)}),id);
 A.ok(ix.current>=0&&ix.target>=0,'unknown native choice '+id+' at '+await loc.getAttribute('id'));
 if(ix.current!==ix.target){
  const start=(await trace(p)).changes.length;
  await loc.focus();
  for(let i=0;i<Math.abs(ix.current-ix.target);i++)await p.keyboard.press(ix.target>ix.current?'ArrowDown':'ArrowUp');
  A.deepEqual((await trace(p)).changes.slice(start).at(-1),[await loc.getAttribute('id'),id,true],
   'select did not use genuine hardware-style keyboard navigation');
 }
 A.equal(await loc.inputValue(),id);
}
async function unchangedBase(p){
 return p.evaluate(()=>Object.fromEntries(['case','tempo','pedal','score','text-left','text-right','result','result-lines']
  .map(id=>[id,document.getElementById('th-'+id).innerHTML])));
}
async function noDurable(p){
 A.deepEqual(await p.evaluate(()=>[__oskQA.storage,__oskQA.history,__oskQA.media,localStorage.length,sessionStorage.length]),[[],[],[],0,0]);
}
async function silent(p){
 const a=await audio(p);A.deepEqual(a.rows,[],'non-audition action started audio');
 A.deepEqual(a.contexts,[],'non-audition action created an audio context');
}
const fields=['note','pitch','hand'];
async function projection(p){
 const d=await canvas(p).evaluate(c=>({w:c.clientWidth,h:c.clientHeight,...JSON.parse(c.dataset.projection)}));
 const hits=fields.flatMap(f=>{A.ok(Array.isArray(d[f]),f+' projected targets missing');return d[f];});
 A.ok(hits.length>=4);
 for(const f of fields)A.equal(new Set(d[f].map(n=>n.id)).size,d[f].length,'duplicate projected option ids '+f);
 for(const n of hits){
  A.ok(n.width>=43.99&&n.height>=43.99,'undersized actionable projected target '+JSON.stringify(n));
  A.ok(n.x-n.width/2>=-.15&&n.y-n.height/2>=-.15&&n.x+n.width/2<=d.w+.15&&n.y+n.height/2<=d.h+.15,
   'target outside real Canvas '+JSON.stringify({n,w:d.w,h:d.h}));
  for(const o of hits)if(o!==n)A.ok(Math.abs(o.x-n.x)>=(o.width+n.width)/2-.08||
   Math.abs(o.y-n.y)>=(o.height+n.height)/2-.08,'overlapping actionable targets '+JSON.stringify([n,o]));
 }
 return d;
}
async function pixels(p){
 return canvas(p).evaluate(c=>{
  const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let h=2166136261,n=0;
  for(let i=0;i<a.length;i+=4){h=Math.imul(h^a[i]^a[i+1]<<8^a[i+2]<<16^a[i+3]<<24,16777619);n+=a[i+3]>0;}
  return {h:h>>>0,n};
 });
}
async function tap(p,kind,id){
 const c=canvas(p);await c.scrollIntoViewIfNeeded();
 const g=await projection(p),hit=g[kind].find(t=>String(t.id)===String(id));
 A.ok(hit,'projected entry missing: '+kind+'/'+id);
 const prior=await pixels(p);A.ok(prior.n>1000);
 const before=(await trace(p)).touch.length;
 await c.tap({position:{x:hit.x,y:hit.y}});await nextFrame(p);
 const after=await trace(p);
 A.deepEqual(after.touch.slice(before),['osk-canvas'],'canvas activation is not real touch input');
 A.deepEqual(after.pointer.at(-1),['osk-canvas','touch'],'projected edit must have trusted touch pointer');
 A.notEqual((await pixels(p)).h,prior.h,'projected action had no visible state change');
}
async function sizes(p,rendered){
 const out=[];
 for(const width of [264,320,1366]){
  await p.setViewportSize({width,height});await nextFrame(p);
  const vp=await p.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth,document.documentElement.scrollLeft]);
  A.deepEqual(vp,[width,height,width,0],'room overflows at width '+width);
  const controls=await q(p,'room').evaluate(root=>[...root.querySelectorAll('summary,button,select')]
   .filter(e=>e.getClientRects().length).map(e=>[e.id,e.getBoundingClientRect().width,e.getBoundingClientRect().height]));
  A.ok(controls.length>=7);
  for(const c of controls)A.ok(c[1]>=43.99&&c[2]>=43.99,'undersized actionable native control '+String(c));
  let pr=null;
  if(rendered){A.ok(await canvas(p).isVisible());const d=await projection(p);pr=Math.min(...fields.flatMap(f=>d[f].flatMap(t=>[t.width,t.height])));}
  else {A.ok(await canvas(p).isHidden());A.ok(await q(p,'fallback').isVisible());}
  out.push({vp,nativeMinimum:Math.min(...controls.flatMap(c=>c.slice(1))),projectedMinimum:pr});
 }
 await p.setViewportSize({width:320,height});await nextFrame(p);return out;
}
async function tabWitness(p){
 await q(p,'entry').focus();
 for(let i=0;i<12;i++){
  await p.keyboard.press('Tab');
  if(await q(p,'case').evaluate(e=>e===document.activeElement)){
   const ring=await q(p,'case').evaluate(e=>{const s=getComputedStyle(e);return [e.matches(':focus-visible'),s.outlineStyle,s.outlineWidth];});
   A.ok(ring[0]&&ring[1]!=='none'&&parseFloat(ring[2])>=2,'keyboard outline missing');return i+1;
  }
 }
 throw Error('the real Tab route cannot reach the elective case control');
}

// Fixed independent source-pitch/time witness; transpose and ties below are
// checked against native Web Audio start/stop calls, never the product's plan.
const scores={
 guide:{beat:.48,columns:[[48,60,64,67],[43,55,59,67]],inner:['right','right'],tie:true},
 transfer:{beat:.60,columns:[[50,62,66,69],[52,64,56,71]],inner:['right','left'],tie:false},
};
const notation={
 guide:[['第 2 线','第 4 线','第 4 线','第 2 间'],['第 2 线','第 2 间','第 2 间','第 1 线']],
 transfer:[['第 2 间','第 4 间','第 4 间','第 3 线'],['第 3 线','第 1 间','第 5 线','第 3 间']],
};
const cls=['高音谱号','中音谱号','次中音谱号','低音谱号'];
async function witnessNotation(p,id){
 const notes=[];
 for(const [i,slice] of ['one','two'].entries()){
  await byKey(p,q(p,'slice'),slice);
  const rows=await q(p,'score').locator('li').allTextContents();
  A.equal(rows.length,4);
  A.ok(rows.every((r,j)=>r.includes('：'+cls[j]+' · '+notation[id][i][j]+' · ')),JSON.stringify(rows));
  A.equal(rows[0].includes('连入延续，不重新起音'),id==='guide'&&i===1);
  A.equal(rows[1].includes(' · 升号'),id==='transfer');
  A.ok(rows[0].includes('锁定右手 '+['G4','A4','B4'][id==='guide'?0:i+1])&&rows[3].includes('锁定左手'));
  A.ok(!rows.slice(1,3).some(s=>/[A-G][♯♭]?\d/u.test(s)),'editable actual-pitch answer leaked as part of source notation');
  notes.push(rows.length);
 }
 A.equal(await q(p,'coach').isHidden(),id==='transfer');
 return notes;
}
const good=[true,true,true],nativeKeys=['reading','preservation','reach','complete','passed'];
const columnIds=['one','two'],editable=['inner','double'];
const editID=(field,voice)=>field+'-'+voice;
const order=(a,b)=>a[1]-b[1]||a[0]-b[0]||a[2]-b[2];
function recipe(id,style='drop'){
 const c=scores[id];
 return c.columns.map(([,double,inner],i)=>({
  inner:[String(inner),c.inner[i]],double:[String(double),style==='drop'?'omit':style],
 }));
}
function foil(id,kind){
 const c=scores[id],d=recipe(id);
 if(kind==='miss')d[0].inner[1]='omit';
 if(kind==='span')d[0].inner[1]='left';
 if(kind==='octave')d[0].inner=[String(c.columns[0][2]-12),'left'];
 return d;
}
const expectNotes=(id,draft=null)=>{
 const c=scores[id],rows=[];
 c.columns.forEach(([b,d,i,s],index)=>{
  const at=index*c.beat;
  rows.push([b,at,c.beat]);
  if(!c.tie||index===0)rows.push([s,at,c.tie?2*c.beat:c.beat]);
  if(!draft)rows.push([d,at,c.beat],[i,at,c.beat]);
  else for(const v of editable)if(draft[index][v][1]!=='omit')rows.push([Number(draft[index][v][0]),at,c.beat]);
 });
 return rows.sort(order);
};
async function noGrade(p){
 const g=q(p,'result');
 A.ok(await g.isHidden()||await g.getAttribute('data-passed')===null,'outdated grade remained attached to a changed draft');
}
async function enterCase(p,id){
 await byKey(p,q(p,'case'),id);
}
async function selectVoice(p,voice){
 const loc=q(p,'note-'+voice);
 if(await loc.getAttribute('aria-pressed')!=='true'){
  await tap(p,'note',voice);
  A.equal(await loc.getAttribute('aria-pressed'),'true','Canvas did not focus the chosen source voice');
 }
}
function spans(id,draft){
 return draft.map((d,i)=>{
  const [b,,,s]=scores[id].columns[i],notes={left:[b],right:[s]};
  for(const [m,h] of Object.values(d))if(h!=='omit')notes[h].push(+m);
  return ['left','right'].map(h=>Math.max(...notes[h])-Math.min(...notes[h]));
 });
}
async function grade(p,want,mode,id,draft){
 await fire(q(p,'check'),mode);
 const item=await q(p,'result').evaluate((e,keys)=>({flags:keys.map(k=>e.dataset[k]),text:e.textContent.trim(),
  spans:[...e.querySelectorAll('li')].slice(-2).map(x=>x.textContent)}),nativeKeys);
 A.deepEqual(item.flags,[...want,true,want.every(Boolean)].map(String),'incorrect independent criteria '+JSON.stringify(item));
 A.match(item.text,/[\p{Script=Han}]{2}/u,'missing independent result in accessible text');
 const actual=item.spans.map(row=>[...row.matchAll(/(?:左手|右手) (\d+)/g)].map(x=>+x[1]));
 A.deepEqual(actual,spans(id,draft),'visible hand span is not the independent selected MIDI extent');
 return want;
}
async function values(p){
 return Promise.all(editable.flatMap(v=>['pitch','hand'].map(k=>q(p,editID(k,v)).inputValue())));
}
async function write(p,draft,mode){
 for(const [i,slice] of columnIds.entries()){
  await byKey(p,q(p,'slice'),slice);
  for(const [j,v] of editable.entries())for(const [k,f] of ['pitch','hand'].entries()){
   const loc=q(p,editID(f,v)),id=draft[i][v][k],prev=await values(p);
   if(prev[j*2+k]===id)continue;
   if(mode==='touch'){await selectVoice(p,v);await tap(p,f,id);}
   else await byKey(p,loc,id);
   const want=[...prev];want[j*2+k]=id;
   A.deepEqual(await values(p),want,mode+' edit did not preserve non-target voices at '+slice);
   await noGrade(p);
  }
 }
 for(const [i,slice] of columnIds.entries()){
  await byKey(p,q(p,'slice'),slice);
  A.deepEqual(await values(p),editable.flatMap(v=>draft[i][v]),'slice choice did not retain its authored draft');
 }
}
async function inspectGrades(p,id,mode){
 const list=[['clean',recipe(id),good],['preserved-double',recipe(id,'right'),good],
  ['wrong-octave',foil(id,'octave'),[false,true,true]],
  ['missing-essential',foil(id,'miss'),[true,false,true]],
  ['overreach',foil(id,'span'),[true,true,false]],
 ];
 const out=[];
 for(const [tag,d,want] of list){await write(p,d,mode);out.push([tag,await grade(p,want,mode,id,d)]);}
 await write(p,recipe(id),mode);
 return out;
}
async function start(p,mode,key,notes){
 const before=await audio(p),n=before.rows.length;
 await fire(q(p,key),mode);
 await p.waitForFunction(n=>__oskQA.rows.length>=n,n+notes.length);
 const a=await audio(p),rows=a.rows.slice(n);
 A.equal(rows.length,notes.length,'wrong number of real scheduled Web Audio voices');
 A.ok(rows.every(r=>r.type==='triangle'&&r.gain?.events?.length===4&&
  r.gain.events[0][0]==='setValueAtTime'&&r.gain.events[0][1]===0&&eps(r.gain.events[0][2],r.t,1e-6)&&
  r.gain.events[3][0]==='linearRampToValueAtTime'&&r.gain.events[3][1]===0&&eps(r.gain.events[3][2],r.stops[0]?.[0],1e-6)),
  'instrument envelope does not align with its authored boundaries');
 A.equal(new Set(rows.map(r=>r.context)).size,1);
 const t0=Math.min(...rows.map(r=>r.t));
 const audible=rows.map(r=>{
  const midi=69+12*Math.log2(r.hz/440),t=r.t-t0;
  A.ok(r.stops.length>=1,'no natural stop scheduled '+JSON.stringify(r));
  const firstStop=r.stops[0][0]-r.t;
  return [midi,t,firstStop,r.type];
 }).sort(order);
 for(const [i,[m,t,d]] of notes.entries()){
  const r=audible[i];
  A.ok(eps(r[0],m,.00003)&&eps(r[1],t,1e-6)&&eps(r[2],d,1e-6),
   'pitch, onset, or duration diverges from the fixed printed score '+JSON.stringify({r,want:[m,t,d],i,key}));
 }
 A.equal(await state(p),'playing','not a native playing receipt');
 return {begin:n,length:rows.length,scheduled:audible.map(([m,t,d,type])=>[Math.round(m),Math.round(t*48000),Math.round(d*48000),type]),context:a.contexts[rows[0].context]};
}
async function complete(p,run){
 await p.waitForFunction(()=>document.getElementById('osk-audio').dataset.state==='ended',null,{timeout:4500});
 await p.waitForFunction(({begin,length})=>__oskQA.rows.slice(begin,begin+length).every(r=>r.ended),
  run,{timeout:1800});
 const after=(await audio(p)).rows.slice(run.begin,run.begin+run.length);
 A.equal(after.length,run.length);
 A.ok(after.every(r=>r.ended&&r.disconnects.length&&r.gain?.disconnects.length),'completion did not follow graph end/release');
 return {...run,ended:after.length};
}
async function cut(p,run,reason,{stateCheck=true}={}){
 if(stateCheck)A.equal(await state(p),reason==='shared-mute'?'muted':'cancelled','stopped run posted wrong playback receipt');
 const after=(await audio(p)).rows.slice(run.begin,run.begin+run.length);
 A.equal(after.length,run.length);
 A.ok(after.every(r=>r.stops.length>=2&&r.stops[1][0]<r.stops[0][0]&&r.disconnects.length&&r.gain?.disconnects.length),
  'stale/uncut native graph while '+reason+': '+JSON.stringify(after));
 return {reason,stopped:after.length,oscillatorDisconnect:after.filter(r=>r.disconnects.length).length,
  gainDisconnect:after.filter(r=>r.gain?.disconnects.length).length};
}
async function legacy(p,mode){
 const n=(await audio(p)).rows.length;
 await fire(old(p,'both-ref'),mode);
 await p.waitForFunction(n=>__oskQA.rows.length===n,n+15);
 const rows=(await audio(p)).rows.slice(n),base=rows[0].t,beat=60/76;
 const expected=[...Array.from({length:8},(_,i)=>[i,48]),[0,64],[1.5,67],[3,65],[3.5,64],[4,60],[5.5,62],[7,67]]
  .sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 A.ok(rows.every((r,i)=>eps(r.hz,hz(expected[i][1]),.0001)&&eps(r.t-base,expected[i][0]*beat,1e-6)),
  'legacy original demonstration changed');
 return {begin:n,length:15};
}
async function verifyLifecycle(p,mode){
 const cancelled=[],natural=[],witness=[];
 for(const id of ['guide','transfer']){
  await enterCase(p,id);
  await write(p,recipe(id),mode);
  natural.push(await complete(p,await start(p,mode,'reference',expectNotes(id))));
  natural.push(await complete(p,await start(p,mode,'draft',expectNotes(id,recipe(id)))));
  // Render the actual wrong octave and absence in addition to correct cases.
  const kind=id==='guide'?'octave':'miss',d=foil(id,kind);
  await write(p,d,mode);
  witness.push(await complete(p,await start(p,mode,'draft',expectNotes(id,d))));
  await write(p,recipe(id),mode);
 }
 await enterCase(p,'guide');await write(p,recipe('guide'),mode);
 let run=await start(p,mode,'reference',expectNotes('guide'));
 await fire(q(p,'stop'),mode);cancelled.push(await cut(p,run,'manual'));
 // Let the actual context pass the original end time after cancelling once.
 // A stale RAF/timer must neither emit another graph nor report completion.
 const total=(await audio(p)).rows.length;
 await p.waitForFunction(({begin,length})=>{
  const ended=__oskQA.rows.slice(begin,begin+length);
  return __oskQA.byContext[ended[0].context]()>Math.max(...ended.map(r=>r.stops[0][0]))+.08;
 },run,{timeout:3000});
 A.equal(await state(p),'cancelled','cancelled take minted a delayed completion receipt');
 A.equal((await audio(p)).rows.length,total,'cancelled take started another voice later');
 run=await start(p,mode,'reference',expectNotes('guide'));
 await byKey(p,q(p,'hand-inner'),'omit');cancelled.push(await cut(p,run,'edit'));
 run=await start(p,mode,'reference',expectNotes('guide'));
 await enterCase(p,'transfer');cancelled.push(await cut(p,run,'case'));await noGrade(p);
 run=await start(p,mode,'reference',expectNotes('transfer'));
 await fire(q(p,'entry'),mode);A.equal(await q(p,'room').getAttribute('open'),null);
 cancelled.push(await cut(p,run,'close'));
 await fire(q(p,'entry'),mode);await noGrade(p);
 A.notEqual(await state(p),'ended');
 await enterCase(p,'guide');
 // Both directions explicit audio arbitration plus shared legacy mute.
 const other=await legacy(p,mode),n=(await audio(p)).rows.length;
 run=await start(p,mode,'reference',expectNotes('guide'));
 A.equal(run.begin,n);const oldCut=await cut(p,other,'base→elective',{stateCheck:false});
 const back=await legacy(p,mode);A.equal(back.begin,run.begin+run.length);
 cancelled.push(await cut(p,run,'elective→base'));
 await fire(old(p,'stop'),mode);
 const m=old(p,'mute');
 run=await start(p,mode,'reference',expectNotes('guide'));
 await m.press('Space');A.ok(await m.isChecked());cancelled.push(await cut(p,run,'shared-mute'));
 const before=(await audio(p)).rows.length;
 await fire(q(p,'reference'),mode);
 A.equal((await audio(p)).rows.length,before,'legacy mute should suppress elective preview');
 await m.press('Space');A.ok(!await m.isChecked());
 A.equal((await audio(p)).rows.length,before,'unmute must not start preview');
 return {cancelled,natural,witness,oldCut,noLateCompletion:true};
}
async function modeRun(browser,origin,mode,observed){
 const {context,p}=await fresh(browser,origin,mode,true,observed);
 try{
  const base=await unchangedBase(p);
  A.equal(await q(p,'room').getAttribute('open'),null);
  await silent(p);
  await fire(q(p,'entry'),mode);
  await q(p,'case').waitFor({state:'visible'});await nextFrame(p);
  A.notEqual(await q(p,'room').getAttribute('open'),null);
  await silent(p);
  const layout=await sizes(p,mode==='touch');
  if(mode==='noCanvas')await p.setViewportSize({width:264,height});
  const tabs=mode==='noCanvas'?await tabWitness(p):null;
  await q(p,'check').focus();
  await p.keyboard.down('f');
  A.equal(await p.locator('.th-down').count(),0,'elective keyboard input activated a legacy piano key');
  await p.keyboard.up('f');
  await silent(p);
  let graded={},sourceNotation={};
  for(const id of ['guide','transfer']){
   await enterCase(p,id);await noGrade(p);sourceNotation[id]=await witnessNotation(p,id);
   graded[id]=await inspectGrades(p,id,mode);
  }
  await silent(p);await noDurable(p);A.deepEqual(await unchangedBase(p),base);
  const played=await verifyLifecycle(p,mode);
  await noDurable(p);A.deepEqual(await unchangedBase(p),base);
  const gestures=await trace(p),input={canvasTaps:gestures.touch.filter(id=>id==='osk-canvas').length,
   arrows:gestures.keys.filter(([id,k])=>id.startsWith('osk-')&&k.startsWith('Arrow')).length,
   keyboardWrites:gestures.changes.filter(([id,,isTrusted])=>id.startsWith('osk-')&&isTrusted).length,
   deniedCanvas:await p.evaluate(()=>__oskQA.deniedCanvas),tabs};
  if(mode==='touch')A.ok(input.canvasTaps>=24);
  else A.ok(input.canvasTaps===0&&input.arrows>=20&&input.keyboardWrites>=20&&input.deniedCanvas>0);
  return {mode,layout,graded,sourceNotation,played,input,legacyPreserved:true,readOnly:true};
 }finally{await context.close();}
}
(async()=>{
 let browser;const {server,origin}=await host();
 const observed={errors:[],http:[],external:[],methods:[],media:[]};
 try{
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  const variants=[];
  for(const mode of ['touch','noCanvas'])variants.push(await modeRun(browser,origin,mode,observed));
  A.deepEqual(observed,{errors:[],http:[],external:[],methods:[],media:[]});
  console.log(JSON.stringify({engine,version:browser.version(),serve:nominal,variants,observed,physicalKeyboardSkillVerified:false}));
 }finally{await browser?.close();await new Promise(ok=>server.close(ok));}
})().catch(e=>{console.error(e);process.exitCode=1;});
