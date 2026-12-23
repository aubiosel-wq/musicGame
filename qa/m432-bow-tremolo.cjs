'use strict';
// Native touch and noCanvas keyboard evidence for the optional bow tremolo annex.
// Fixed score/foil oracle below is not imported from the product's grader.
const A=require('node:assert/strict'),path=require('node:path'),pw=require('playwright');
const {readFile,realpath}=require('node:fs/promises'),{createServer}=require('node:http');
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium',height=568;
const nominal=process.env.QA_STATIC_DIR?'static':'source';
const port=Number(process.env.QA_PORT||0),route='/bowing-rail-studio.html';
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
function probe({mode,probes,timelines}){
 const q=window.__btrQA={touch:[],pointer:[],keys:[],changes:[],clicks:[],contexts:[],rows:[],byContext:[],
  storage:[],history:[],media:[],buffers:[],deniedCanvas:0};
 if(mode==='noCanvas'){
  const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...args){if(this.id==='btr-canvas'){q.deniedCanvas++;return null;}return get.apply(this,args);};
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
   const makeSource=C.prototype.createBufferSource;
   Object.defineProperty(C.prototype,'createBufferSource',{configurable:true,writable:true,value:function(...args){
    const src=makeSource.apply(this,args),ctx=this,start=src.start.bind(src),stop=src.stop.bind(src),
     cut=src.disconnect.bind(src),connect=src.connect.bind(src);let row,gain;
    src.connect=(target,...a)=>{const ret=connect(target,...a);gain=gains.get(target);return ret;};
    src.start=(...a)=>{
     const at=ctx.currentTime,ret=start(...a),buf=src.buffer,data=buf?.getChannelData(0);
     const shape=data&&timelines.find(c=>c.cue[1]===data.length);
     function fingerprint(from,to){
      let hash=2166136261,peak=0;
      for(let i=from;i<to;i++){
       const value=data[i];peak=Math.max(peak,Math.abs(value));hash=Math.imul(hash^(Math.round(value*1e7)|0),16777619);
      }
      return {hash:hash>>>0,peak};
     }
     function region(from,to,cycleAt=600){
      const out=fingerprint(from,to);let cycles=0;const rms={};
      for(let i=from+cycleAt+1;i<=from+cycleAt+2000&&i<to;i++)if(data[i-1]<=0&&data[i]>0)cycles++;
      if(to-from>25000)for(const n of probes){
       if(n-96<0||from+n+96>=to)continue;
       let sum=0;for(let i=from+n-96;i<from+n+96;i++)sum+=data[i]*data[i];
       rms[n]=Math.sqrt(sum/192);
      }
      return {...out,cycles,rms,endSamples:[data[from],data[to-1]],
       firstPeak:fingerprint(from,from+16).peak,lastPeak:fingerprint(to-16,to).peak};
     }
     const audit=shape?{
      measured:region(...shape.measure),free:region(...shape.free),cue:region(...shape.cue,2400),
      cueHead:fingerprint(shape.cue[0],shape.late),cueTail:fingerprint(shape.late,shape.cue[1]),
      overlapTail:fingerprint(shape.free[1],shape.late),beforeCue:fingerprint(shape.free[1],shape.cue[0]),
      earlyGate:fingerprint(shape.early,shape.free[1]),
      intro:fingerprint(0,shape.measure[0]),middle:fingerprint(shape.measure[1],shape.free[0]),
     }:null;
     row={time:a[0]??0,args:a,rate:buf?.sampleRate,length:buf?.length,channels:buf?.numberOfChannels,
      audit,endSamples:data?[data[0],data.at(-1)]:null,at,context:ids.get(ctx),stops:[],disconnects:[],gain,ended:false};
     q.buffers.push(row);return ret;
    };
    src.stop=(...a)=>{const ret=stop(...a);row?.stops.push([a[0]??ctx.currentTime,ctx.currentTime]);return ret;};
    src.disconnect=(...a)=>{const ret=cut(...a);row?.disconnects.push(ctx.currentTime);return ret;};
    src.addEventListener('ended',e=>{if(row)row.ended=e.isTrusted;});
    return src;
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
const q=(p,id)=>p.locator('#btr-'+id),old=(p,id)=>p.locator('#brs-'+id),canvas=p=>q(p,'canvas');
const state=p=>q(p,'audio').getAttribute('data-state'),fire=(loc,mode)=>mode==='touch'?loc.tap():loc.press('Enter');
const nextFrame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const audio=p=>p.evaluate(()=>({contexts:__btrQA.contexts,rows:__btrQA.rows,buffers:__btrQA.buffers,now:__btrQA.byContext.map(f=>f())}));
const trace=p=>p.evaluate(()=>({touch:__btrQA.touch,pointer:__btrQA.pointer,keys:__btrQA.keys,
 clicks:__btrQA.clicks,changes:__btrQA.changes}));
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
  await p.addInitScript(probe,{mode,probes:[3600,4080,4320,4848,5760,7200,9600,12000],timelines:Object.values(cases)});
  A.equal((await p.goto(origin+route)).status(),200);
  await p.waitForFunction(()=>document.querySelectorAll('#brs-start-tick option').length>1);
  if(expected)await q(p,'open').waitFor({state:'visible'});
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

const fields=['measured','unmeasured','release'],ids=['guide','transfer'];
const good={measured:'aligned',unmeasured:'free-a',release:'within'};
const cases={
 guide:{midi:69,measure:[3840,49920],free:[57600,103680],cue:[107520,113280],cueMidi:81,pitch:"A4",beat:23040,divisions:4,
  measuredOffsets:[0,5760,11520,17280,23040,28800,34560,40320],shift:1440,
  freeA:[0,4320,10080,15120,21840,28800,35136,40704],
  freeB:[0,3600,7600,12400,15900,20600,25500,30500,35700,42000],early:97920,late:109440},
 transfer:{midi:74,measure:[5760,63360],free:[70560,128160],cue:[132000,137760],cueMidi:86,pitch:"D5",beat:19200,divisions:2,
  measuredOffsets:[0,9600,19200,28800,38400,48000],shift:2400,
  freeA:[0,4848,10608,17088,22080,28944,34848,41664,48336,54288],
  freeB:[0,4080,8880,13680,19008,23184,28032,33600,37920,44064,50112,54768],early:122400,late:133920},
};
const stateKeys=[...fields,'complete','passed'];

const draft=p=>Promise.all(fields.map(f=>q(p,f).inputValue()));
async function noReceipt(p){
 A.ok(await q(p,'result').isHidden(),'a plan was graded without explicit check');
 const grades=await q(p,'result').evaluate((e,keys)=>keys.map(k=>e.dataset[k]??null),stateKeys);
 A.deepEqual(grades,stateKeys.map(()=>null),'stale verdict remains on edited draft');
}
async function noDurable(p){
 A.deepEqual(await p.evaluate(()=>[__btrQA.storage,__btrQA.history,__btrQA.media,localStorage.length,sessionStorage.length]),[[],[],[],0,0]);
}
async function silent(p){
 const a=await audio(p);
 A.deepEqual([a.contexts,a.rows,a.buffers],[[],[],[]],'opening or drafting optional annex started real audio');
}
async function olderSnapshot(p){
 return p.evaluate(()=>{
  const e=id=>document.getElementById(id);
  const baseControls=['mode','direction','start-tick','start-pos','end-tick','end-pos','selected-stroke','voice'];
  return {old:baseControls.map(x=>[x,e('brs-'+x).value]),docs:['score','score-text','strokes','marks','result','errors']
   .map(x=>[x,e('brs-'+x).innerHTML]),annex:{open:e('m416').open,guide:e('bd-case-guide').getAttribute('aria-pressed'),
   values:['first','second'].map(k=>e('bd-draft').dataset[k]),result:e('bd-feedback').getAttribute('data-passed')},
   route:location.pathname+location.search+location.hash};
 });
}
async function seedOlder(p,mode){
 // A real earlier-elective edit (not a crafted dataset mutation) is the witness
 // that M432 neither rerenders its sibling nor clears its local draft.
 await fire(p.locator('#bd-open'),mode);
 await p.locator('#bd-check').waitFor({state:'visible'});
 await fire(p.locator('#bd-joint-one'),mode);
 await fire(p.locator('#bd-rail [data-bd-position="6"]'),mode);
 A.equal(await p.locator('#bd-draft').getAttribute('data-first'),'6');
 await fire(p.locator('#bd-open'),mode);
 A.equal(await p.locator('#m416').evaluate(e=>e.open),false);
 return olderSnapshot(p);
}

async function projection(p){
 const d=await canvas(p).evaluate(c=>({w:c.clientWidth,h:c.clientHeight,hits:JSON.parse(c.dataset.projection)}));
 A.ok(Array.isArray(d.hits)&&d.hits.length>=2);
 A.equal(new Set(d.hits.map(t=>t.id)).size,d.hits.length);
 for(const a of d.hits){
  A.ok(a.width>=43.99&&a.height>=43.99,'undersized projected hit '+JSON.stringify(a));
  A.ok(a.x-a.width/2>=-.15&&a.y-a.height/2>=-.15&&a.x+a.width/2<=d.w+.15&&a.y+a.height/2<=d.h+.15,
   'projected hit not on visible canvas '+JSON.stringify(a));
  for(const b of d.hits)if(a!==b)
   A.ok(Math.abs(a.x-b.x)>=(a.width+b.width)/2-.1||Math.abs(a.y-b.y)>=(a.height+b.height)/2-.1,
    'two projected choices share a target: '+JSON.stringify([a,b]));
 }
 return d;
}
async function bitmap(p){
 return canvas(p).evaluate(c=>{
  const g=c.getContext('2d'),data=g.getImageData(0,0,c.width,c.height).data;
  let h=2166136261,n=0;
  for(let i=0;i<data.length;i+=12){h=Math.imul(h^(data[i]|data[i+1]<<8|data[i+2]<<16|data[i+3]<<24),16777619);n+=data[i+3]>0;}
  return {hash:h>>>0,alpha:n};
 });
}
async function tapChoice(p,field,id){
 await byKey(p,q(p,'field'),field);
 const c=canvas(p);await c.scrollIntoViewIfNeeded();await nextFrame(p);
 const hit=(await projection(p)).hits.find(t=>t.field===field&&String(t.id)===id);
 A.ok(hit,'missing projected choice '+field+': '+id);
 const old=await bitmap(p);A.ok(old.alpha>1000,'blank Canvas earlier than trusted edit');
 const begin=(await trace(p)).touch.length;
 await c.tap({position:{x:hit.x,y:hit.y}});
 await nextFrame(p);
 const events=await trace(p);
 A.deepEqual(events.touch.slice(begin),['btr-canvas']);
 A.deepEqual(events.pointer.at(-1),['btr-canvas','touch']);
 A.notEqual((await bitmap(p)).hash,old.hash,'visible projected scene did not change after edit');
}
async function write(p,patch,mode){
 for(const [field,value] of Object.entries(patch)){
  const ix=fields.indexOf(field),before=await draft(p);
  A.ok(ix>=0,field);
  if(before[ix]===value)continue;
  if(mode==='touch')await tapChoice(p,field,value);
  else await byKey(p,q(p,field),value);
  before[ix]=value;
  A.deepEqual(await draft(p),before,'one edit must not affect the two other choices');
  await noReceipt(p);
 }
}
async function useCase(p,id){
 await byKey(p,q(p,'case'),id);
 A.equal(await q(p,'case').inputValue(),id);
}
async function grade(p,mode,want){
 await fire(q(p,'check'),mode);
 const loc=q(p,'result');
 await loc.waitFor({state:'visible'});
 const actual=await loc.evaluate((e,keys)=>keys.map(k=>e.dataset[k]),stateKeys);
 A.deepEqual(actual,[...want,true,want.every(Boolean)].map(String),'wrong independent grade axes');
 A.ok((await loc.textContent()).trim().length>=5);
 return want;
}
async function readMarks(p,field,option,expected){
 await byKey(p,q(p,'field'),field);
 const text=await q(p,'text').locator('[data-choice="'+option+'"]').textContent();
 const match=text.match(/起笔 (.*?)；收弓 (\d+(?:\.\d+)?) ms/u);
 A.ok(match,'numeric witness is not available via native text: '+text);
 const starts=[...match[1].matchAll(/(\d+(?:\.\d+)?) ms/gu)].map(m=>Number(m[1]));
 const asMs=f=>Number((f/48).toFixed(2));
 A.deepEqual(starts,expected.strokes.map(asMs),field+' verbal bow markers are not on the fixed authored rail');
 A.equal(Number(match[2]),asMs(expected.end),field+' accessible exclusive release differs');
 return starts.length;
}
async function scoreRun(p,mode,id){
 await useCase(p,id);
 A.deepEqual(await draft(p),['','',''],'new case must start with its own blank draft');
 const printed=cases[id];
 A.match(await q(p,'notation').textContent(),new RegExp('同一音高 '+printed.pitch+' · '+printed.divisions+' 等分／拍'));
 A.deepEqual(printed.measuredOffsets,Array.from({length:printed.measuredOffsets.length},(_,i)=>i*printed.beat/printed.divisions));
 await write(p,good,mode);
 const out=[['matched',await grade(p,mode,[true,true,true])]];
 await write(p,{measured:'shifted'},mode);
 const displaced=printed.measuredOffsets.map((x,i)=>i?x+printed.shift:x);
 A.equal(displaced.length,printed.measuredOffsets.length);
 A.equal(displaced[0],printed.measuredOffsets[0]);
 A.ok(displaced.slice(1).every((n,i)=>n!==printed.measuredOffsets[i+1]));
 out.push(['same-count-displaced',await grade(p,mode,[false,true,true])]);
 await write(p,{measured:'aligned',unmeasured:'beat-locked'},mode);
 out.push(['beat-locked-on-free',await grade(p,mode,[true,false,true])]);
 await write(p,{unmeasured:'free-b'},mode);
 out.push(['alternate-free',await grade(p,mode,[true,true,true])]);
 await write(p,{release:'early'},mode);
 out.push(['early-release',await grade(p,mode,[true,true,false])]);
 await write(p,{release:'late'},mode);
 out.push(['boundary-overlap',await grade(p,mode,[true,true,false])]);
 const measuredCount=await readMarks(p,'measured','aligned',{end:printed.measure[1],strokes:printed.measuredOffsets.map(d=>printed.measure[0]+d)});
 const shiftedCount=await readMarks(p,'measured','shifted',{end:printed.measure[1],strokes:displaced.map(d=>printed.measure[0]+d)});
 const counts=[];
 for(const [option,offsets] of [['free-a',printed.freeA],['free-b',printed.freeB],['beat-locked',printed.measuredOffsets]])
  counts.push(await readMarks(p,'unmeasured',option,{end:printed.free[1],strokes:offsets.map(d=>printed.free[0]+d)}));
 A.equal(measuredCount,shiftedCount);A.notEqual(counts[0],counts[1]);
 await write(p,good,mode);
 return {grades:out,measuredCount,shiftedCount,freeCounts:counts.slice(0,2),
  earlyBy:printed.free[1]-printed.early,lateOverlap:printed.late-printed.cue[0]};
}

async function sizes(p,mode){
 const out=[];
 for(const width of [264,320,1366]){
  await p.setViewportSize({width,height});await nextFrame(p);
  const viewport=await p.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth,document.documentElement.scrollLeft]);
  A.deepEqual(viewport,[width,height,width,0],'annex/old workshop overflows');
  const controls=await q(p,'room').locator('summary,button,select').evaluateAll(nodes=>{
   return nodes.filter(e=>e.getClientRects().length).map(e=>{
    const b=e.getBoundingClientRect();return [e.id,b.width,b.height,b.left,b.right];
   });
  });
  A.ok(controls.length>=9);
  for(const [name,w,h,left,right] of controls)A.ok(w>=43.99&&h>=43.99&&left>=-.01&&right<=width+.01,
   'native choice falls off screen or smaller than 44px '+JSON.stringify([name,w,h,left,right]));
  let pr=null;
  if(mode==='touch'){
   A.ok(await canvas(p).isVisible());
   for(const field of fields){
    await byKey(p,q(p,'field'),field);await nextFrame(p);
    for(const t of (await projection(p)).hits)
     pr=Math.min(pr??Infinity,t.width,t.height);
   }
  }else{
   A.ok(await canvas(p).isHidden());A.ok(await q(p,'fallback').isVisible());
  }
  out.push({viewport,nativeMinimum:Math.min(...controls.map(([,w,h])=>Math.min(w,h))),projectedMinimum:pr});
 }
 await p.setViewportSize({width:320,height});await nextFrame(p);
 return out;
}
async function trueTab(p){
 await q(p,'open').focus();
 for(let n=1;n<=15;n++){
  await p.keyboard.press('Tab');
  if(await q(p,'case').evaluate(e=>e===document.activeElement)){
   const ring=await q(p,'case').evaluate(e=>{
    const s=getComputedStyle(e);return [e.matches(':focus-visible'),s.outlineStyle,parseFloat(s.outlineWidth)];
   });
   A.ok(ring[0]&&ring[1]!=='none'&&ring[2]>=2,'annex has no visible keyboard focus cue');
   return n;
  }
 }
 A.fail('native Tab route could not reach case select');
}

async function start(p,mode,key,id,variant='within'){
 const before=await audio(p);
 await fire(q(p,key),mode);
 await p.waitForFunction(n=>__btrQA.buffers.length>=n,before.buffers.length+1);
 const a=await audio(p),rows=a.buffers.slice(before.buffers.length),c=cases[id];
 A.equal(rows.length,1,'a single native source owns the complete authored timeline and preserves all absolute offsets');
 A.equal(a.rows.length,before.rows.length,'unexpected carrier from an independently triggered oscillator');
 const r=rows[0],audit=r.audit;
 A.ok(audit&&r.gain&&r.gain.disconnects.length===0,'no observed continuous native buffer or master');
 A.equal(r.rate,48000);A.equal(r.channels,1);A.equal(r.length,c.cue[1]);
 A.equal(r.args.length,1,'duration must come from the exact native buffer, not a floating stop');
 // Buffer begins with an authored silent lead. The browser call during that
 // lead still precedes the actual first sound and is not a missed attack.
 const actualOnset=r.time+c.measure[0]/48000;
 A.ok(actualOnset>=r.at-1e-7&&actualOnset-r.at<.3,
  'native first authored event must have positive look-ahead '+JSON.stringify({when:r.time,calledAt:r.at,actualOnset}));
 A.deepEqual(r.endSamples,[0,0]);
 A.equal(audit.intro.peak,0,'first event is not contained at its exact authored frame');
 A.equal(audit.middle.peak,0,'measured bow must release before the free source window');
 if(variant==='late'){
  A.ok(audit.beforeCue.peak>.06&&audit.overlapTail.peak>.06,'native composite did not continue through the formerly silent gap');
 }else{
  A.equal(audit.beforeCue.peak,0,'a normal/early release must not play into the gap or following cue');
 }
 const pitches=[c.midi,c.midi,c.cueMidi];
 const boundaries=[c.measure,[c.free[0],variant==='within'?c.free[1]:c[variant]],c.cue];
 const starts=[];
 for(const [i,piece] of [audit.measured,audit.free,audit.cue].entries()){
  const [start,end]=boundaries[i];
  A.ok(piece.peak>.08&&piece.peak<.35&&piece.firstPeak>1e-8&&piece.lastPeak>1e-8,
   'authored region was inaudible or lost an edge '+JSON.stringify({piece,i,variant}));
  if(variant==='within'||i===0){
   A.deepEqual(piece.endSamples,[0,0],'bounded origin and exclusive release must be silent samples');
  }
  A.ok(eps(piece.cycles,hz(pitches[i])*2000/48000,1.5),
   'positive crossings disagree with authored pitch '+JSON.stringify({actual:piece.cycles,expected:pitches[i]}));
  starts.push({start,len:end-start,midi:pitches[i],cycles:piece.cycles,hash:piece.hash,rms:piece.rms});
 }
 A.equal(await state(p),'playing');
 return {begin:before.buffers.length,length:1,frames:r.length,authoredRate:r.rate,contextIndex:r.context,context:a.contexts[r.context],
  cueHead:audit.cueHead.hash,cueTail:audit.cueTail.hash,beforeCuePeak:audit.beforeCue.peak,starts};
}
async function complete(p,run){
 await p.waitForFunction(()=>document.getElementById('btr-audio').dataset.state==='ended',null,{timeout:6000});
 const a=await audio(p),rows=a.buffers.slice(run.begin,run.begin+run.length);
 A.equal(rows.length,1);
 A.ok(rows.every(r=>r.ended&&r.disconnects.length&&r.gain?.disconnects.length&&r.stops.length===0),
  'a natural-completion badge requires real native graph ends and release without stop');
 return {...run,ended:rows.length};
}
async function cut(p,run,why,{badge=true}={}){
 const after=(await audio(p)).buffers.slice(run.begin,run.begin+run.length);
 A.equal(after.length,1);
 A.ok(after.every(r=>r.disconnects.length&&r.gain?.disconnects.length&&
  r.stops.some(([stop])=>stop<r.time+r.length/r.rate)),
  'Native stale or uncut buffer while '+why+': '+JSON.stringify(after));
 if(badge)A.equal(await state(p),why==='shared-mute'?'muted':'cancelled');
 return {reason:why,stopped:after.length,gainDisconnect:after.filter(r=>r.gain.disconnects.length).length,
  sourceDisconnect:after.filter(r=>r.disconnects.length).length};
}
function compareTrough(a,b,offset,msg){
 const q=a.rms[offset],r=b.rms[offset];
 A.ok(Number.isFinite(q)&&Number.isFinite(r)&&q<r*.55,
  msg+' expected reversal trough '+JSON.stringify({offset,q,r}));
}
async function bufferVariants(p,mode,id){
 await useCase(p,id);await write(p,good,mode);
 const clean=await start(p,mode,'play',id);
 const stopped=[];
 await fire(q(p,'stop'),mode);stopped.push(await cut(p,clean,'manual'));
 await write(p,{measured:'shifted'},mode);
 const shifted=await start(p,mode,'play',id);
 const a=clean.starts[0],b=shifted.starts[0],nominal=cases[id].measuredOffsets[1];
 A.notEqual(a.hash,b.hash,'same-count displaced cue should audibly move its boundaries');
 compareTrough(a,b,nominal,'on-beat measured');
 compareTrough(b,a,nominal+cases[id].shift,'equal-count displaced');
 A.deepEqual(clean.starts.slice(1),shifted.starts.slice(1),'measured edit should not change free region or cue');
 await write(p,{measured:'aligned',unmeasured:'free-b'},mode);
 // First write cuts the active graph and cannot receive completion credit.
 stopped.push(await cut(p,shifted,'edit',{badge:false}));
 A.notEqual(await state(p),'ended');
 const alt=await start(p,mode,'play',id);
 const atFree=clean.starts[1],beFree=alt.starts[1];
 compareTrough(atFree,beFree,id==='guide'?4320:4848,'free A');
 compareTrough(beFree,atFree,id==='guide'?3600:4080,'free B');
 A.equal(clean.starts[0].hash,alt.starts[0].hash);
 A.equal(clean.starts[2].hash,alt.starts[2].hash);
 await write(p,{release:'late'},mode);
 stopped.push(await cut(p,alt,'release-edit',{badge:false}));
 const late=await start(p,mode,'play',id,'late');
 A.equal(late.starts[1].start+late.starts[1].len-late.starts[2].start,1920,
  'bad independent release must truly continue into the cue in the authored preview');
 A.notEqual(late.cueHead,clean.cueHead,'first cue interval must actually mix with the overhanging bow');
 A.equal(late.cueTail,clean.cueTail,'later cue remains fixed in phase/pitch');
 A.ok(late.beforeCuePeak>.06&&clean.beforeCuePeak===0);
 await fire(q(p,'stop'),mode);stopped.push(await cut(p,late,'manual'));
 await write(p,good,mode);
 const compact=run=>run.starts.map(({start,len,midi,cycles,hash})=>({start,len,midi,cycles,hash}));
 return {clean:compact(clean),shifted:compact(shifted),alternate:compact(alt),late:compact(late),stopped,
  timelineFrames:late.frames,cueHeadChanged:late.cueHead!==clean.cueHead,cueTailUnchanged:late.cueTail===clean.cueTail};
}
async function oldPlaying(p,mode){
 const a=await audio(p);
 await fire(old(p,'plain'),mode);
 await p.waitForFunction(n=>__btrQA.rows.length>n,a.rows.length);
 const b=await audio(p),rows=b.rows.slice(a.rows.length);
 A.ok(rows.length>=4,'legacy base audible positive control never scheduled real tones');
 return {begin:a.rows.length,length:rows.length,independentContext:rows[0].context};
}
async function lifecycle(p,mode){
 const natural=[],cancels=[];
 await useCase(p,'guide');await write(p,good,mode);
 const ref=await start(p,mode,'source','guide');
 natural.push(await complete(p,ref));
 await useCase(p,'transfer');await write(p,good,mode);
 natural.push(await complete(p,await start(p,mode,'play','transfer')));
 await noReceipt(p);
 const switching=await start(p,mode,'source','transfer');
 await useCase(p,'guide');cancels.push(await cut(p,switching,'case',{badge:false}));
 A.notEqual(await state(p),'ended');
 const collapsing=await start(p,mode,'source','guide');
 await fire(q(p,'open'),mode);cancels.push(await cut(p,collapsing,'close',{badge:false}));
 A.equal(await q(p,'room').evaluate(e=>e.open),false);
 const count=(await audio(p)).buffers.length;
 await fire(q(p,'open'),mode);await nextFrame(p);
 A.equal((await audio(p)).buffers.length,count);A.notEqual(await state(p),'ended');
 const muted=await start(p,mode,'source','guide');
 // Mute is a genuinely operated authority here; annex control is a mirror,
 // not an independent bypass. Unmute by the mirror must never spawn sound.
 if(mode==='touch')await old(p,'muted').tap();else await old(p,'muted').press('Space');
 A.ok(await old(p,'muted').isChecked());A.equal(await q(p,'mute').getAttribute('aria-pressed'),'true');
 cancels.push(await cut(p,muted,'shared-mute'));
 const mutedN=(await audio(p)).buffers.length;
 if(await q(p,'source').isEnabled())await fire(q(p,'source'),mode);
 await nextFrame(p);A.equal((await audio(p)).buffers.length,mutedN);
 await fire(q(p,'mute'),mode);
 A.equal(await q(p,'mute').getAttribute('aria-pressed'),'false');A.ok(!await old(p,'muted').isChecked());
 await nextFrame(p);A.equal((await audio(p)).buffers.length,mutedN);
 const base=await oldPlaying(p,mode);
 const annex=await start(p,mode,'source','guide');
 const oldRows=(await audio(p)).rows.slice(base.begin,base.begin+base.length);
 A.ok(oldRows.every(r=>r.stops.length>=2&&r.stops[1][0]<r.stops[0][0]&&r.disconnects.length&&r.gain?.disconnects.length),
  'starting annex did not cut each old native tone');
 A.notEqual(annex.contextIndex,base.independentContext,'fixture must observe two distinct native room contexts');
 const back=await oldPlaying(p,mode);
 cancels.push(await cut(p,annex,'annex-to-base',{badge:false}));
 await fire(old(p,'stop'),mode);
 A.ok(back.length>0);
 return {natural,cancels,oldCut:oldRows.length,returnLegacyTones:back.length};
}
async function run(browser,origin,mode,observed){
 const {context,p}=await fresh(browser,origin,mode,true,observed);
 try{
  A.equal(await q(p,'room').evaluate(e=>e.open),false,'annex does not launch itself');
  const older=await seedOlder(p,mode);await silent(p);await noDurable(p);
  await fire(q(p,'open'),mode);
  A.ok(await q(p,'case').isVisible());await noReceipt(p);
  const layout=await sizes(p,mode),tabs=mode==='noCanvas'?await trueTab(p):null;
  const graded={},rendered={};
  for(const [i,id] of ids.entries()){
   const width=i===0?264:320;
   await p.setViewportSize({width,height});await nextFrame(p);
   graded[id]={viewport:width,...await scoreRun(p,mode,id)};
  }
  A.deepEqual(await olderSnapshot(p),older,'grading mutated the earlier room/exercise');
  await silent(p);await noDurable(p);
  for(const id of ids)rendered[id]=await bufferVariants(p,mode,id);
  const releases=await lifecycle(p,mode);
  A.deepEqual(await olderSnapshot(p),older,'audition mutated protected old score or silent elective');
  await noDurable(p);
  const t=await trace(p),input={canvasTaps:t.touch.filter(x=>x==='btr-canvas').length,
   keyboardWrites:t.changes.filter(x=>x[0].startsWith('btr-')&&x[2]).length,
   deniedCanvas:await p.evaluate(()=>__btrQA.deniedCanvas),tabs};
  if(mode==='touch')A.ok(input.canvasTaps>=16&&input.deniedCanvas===0);
  else A.ok(input.canvasTaps===0&&input.keyboardWrites>=15&&input.deniedCanvas>0&&tabs);
  return {mode,layout,graded,rendered,releases,input,legacyPreserved:true,readOnly:true};
 }finally{await context.close();}
}
(async()=>{
 const {server,origin}=await host();let browser;
 try{
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{})});
  const observed={errors:[],http:[],external:[],methods:[],media:[]},variants=[];
  for(const mode of ['touch','noCanvas'])variants.push(await run(browser,origin,mode,observed));
  A.deepEqual(observed,{errors:[],http:[],external:[],methods:[],media:[]});
  console.log(JSON.stringify({engine,version:browser.version(),serve:nominal,variants,observed,
   realBowTechniqueVerified:false,freeChoiceIsAuthoredExample:true}));
 }finally{try{await browser?.close();}finally{await new Promise(r=>server.close(r));}}
})().catch(e=>{console.error(e);process.exitCode=1;});
