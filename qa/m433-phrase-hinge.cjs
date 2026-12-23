'use strict';
// Independent native Chromium/WPE witness for the phrase-hinge elective.
// Do not import product model, expected ratings or synthesis to build the oracle.
const A=require('node:assert/strict'),path=require('node:path'),pw=require('playwright');
const {readFile,realpath}=require('node:fs/promises'),{createServer}=require('node:http');
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
const serve=process.env.QA_STATIC_DIR?'static':'source';
const port=Number(process.env.QA_PORT||0),height=568,route='/cadence-workshop.html';
const legacy=process.env.QA_M433_EXPECT_BASELINE==='1';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const cases={
 guide:{frames:76800,step:9600,melody:[72,74,76,71,72,74,76,72],close:'4',theme:'4',wrongClose:'3',wrongTheme:'7',
  relation:'shared',wrongRelation:'support-only',width:264},
 transfer:{frames:108000,step:10800,melody:[67,69,71,74,66,67,null,67,69,71],close:'5',theme:'7',wrongClose:'4',wrongTheme:'5',
  relation:'support-only',wrongRelation:'shared',width:320},
};
const fields=['cadence','theme','relation'];
const stateKeys=[...fields,'complete','passed'];
A.ok(['chromium','webkit'].includes(engine)&&Number.isInteger(port)&&port>=0&&port<=65535);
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
function instrument({mode,cases}){
 const log=window.__hingeQA={touch:[],pointer:[],keys:[],changes:[],clicks:[],storage:[],history:[],media:[],
  contexts:[],oscillators:[],buffers:[],now:[],denied:0};
 if(mode==='noCanvas'){
  const make=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...args){
   if(this.id==='phg-canvas'){log.denied++;return null;}return make.apply(this,args);
  };
 }
 const id=e=>e.target.closest?.('[id]')?.id||'';
 document.addEventListener('touchstart',e=>{if(e.isTrusted)log.touch.push(id(e));},{capture:true,passive:true});
 document.addEventListener('pointerdown',e=>{if(e.isTrusted)log.pointer.push([id(e),e.pointerType]);},true);
 document.addEventListener('keydown',e=>{if(e.isTrusted)log.keys.push([id(e),e.key]);},true);
 document.addEventListener('change',e=>log.changes.push([id(e),e.target.value,e.isTrusted]),true);
 document.addEventListener('click',e=>{if(e.isTrusted)log.clicks.push([id(e),e.detail]);},true);
 for(const k of ['setItem','removeItem','clear']){
  const fn=Storage.prototype[k];Storage.prototype[k]=function(...a){log.storage.push(k);return fn.apply(this,a);};
 }
 for(const k of ['pushState','replaceState']){
  const fn=History.prototype[k];History.prototype[k]=function(...a){log.history.push(k);return fn.apply(this,a);};
 }
 const play=HTMLMediaElement.prototype.play;
 HTMLMediaElement.prototype.play=function(...a){log.media.push(this.id);return play.apply(this,a);};

 // Capture arguments at the native boundary while keeping original real audio.
 // Read PCM only after start() so inspection cannot move the recorded call time.
 const ids=new WeakMap(),nodes=new WeakMap(),installed=new WeakSet();
 const freq=m=>440*2**((m-69)/12);
 function raw(data){
  let hash=2166136261,peak=0,first=-1,last=-1,finite=true;
  for(let i=0;i<data.length;i++){
   const x=data[i];finite&&=Number.isFinite(x);
   hash=Math.imul(hash^(Math.round(x*1e7)|0),16777619);
   peak=Math.max(peak,Math.abs(x));if(Math.abs(x)>1e-7){if(first<0)first=i;last=i;}
  }
  return {hash:hash>>>0,peak,first,last,finite};
 }
 function coefficient(data,from,n,midi,rate){
  let re=0,im=0,weight=0;const phi=2*Math.PI*freq(midi)/rate;
  for(let i=0;i<n;i++){
   const a=(1-Math.cos(2*Math.PI*i/(n-1)))/2;
   const x=(data[from+i]??0)*a;
   re+=x*Math.cos(phi*i);im+=x*Math.sin(phi*i);weight+=a;
  }
  return 2*Math.hypot(re,im)/weight;
 }
 function audit(data,rate,c){
  const h=raw(data);
  if(!c||rate!==48000)return h;
  const pulse=(i)=>data.subarray(i*c.step,(i+1)*c.step);
  const diff=(a,b,from,to)=>{
   let peak=0;for(let i=from;i<to;i++)peak=Math.max(peak,Math.abs(a[i]-b[i]));return peak;
  };
  const tails=c.melody.map((_,i)=>raw(pulse(i).subarray(c.step*7/8)).peak);
  const firstAtClose=diff(pulse(0),pulse(Number(c.close)),64,2000);
  const twoRoleComparison=c.frames===76800?
   {sameSingleHead:firstAtClose,changedSupport:diff(pulse(0),pulse(4),3800,4500)}:
   {sameSingleHead:firstAtClose,firstVsReturn:diff(pulse(5),pulse(7),0,c.step),
    supportChangedBeforeSecondHalf:diff(pulse(0),pulse(5),4300,5000),
    supportChangedAtSecondHalf:diff(pulse(0),pulse(5),5700,6400),
    absentMelody:coefficient(pulse(6),1900,2880,67,rate),
    continuingSupport:coefficient(pulse(6),920,2350,59,rate),
    firstMelody:coefficient(pulse(5),1900,2880,67,rate),
    restartedMelody:coefficient(pulse(7),1900,2880,67,rate)};
  return {...h,tails,twoRoleComparison};
 }
 for(const key of ['AudioContext','webkitAudioContext','OfflineAudioContext','webkitOfflineAudioContext']){
  const C=window[key];if(typeof C!=='function')continue;
  if(!installed.has(C.prototype)){
   installed.add(C.prototype);
   for(const method of ['createGain','createStereoPanner']){
    const original=C.prototype[method];if(typeof original!=='function')continue;
    Object.defineProperty(C.prototype,method,{configurable:true,writable:true,value:function(...a){
     const n=original.apply(this,a),record={kind:method,disconnects:[]},cut=n.disconnect.bind(n),ctx=this;
     nodes.set(n,record);n.disconnect=(...x)=>{const ret=cut(...x);record.disconnects.push(ctx.currentTime);return ret;};return n;
    }});
   }
   for(const [method,bucket] of [['createOscillator','oscillators'],['createBufferSource','buffers']]){
    const original=C.prototype[method];if(typeof original!=='function')continue;
    Object.defineProperty(C.prototype,method,{configurable:true,writable:true,value:function(...a){
     const src=original.apply(this,a),ctx=this,start=src.start.bind(src),stop=src.stop.bind(src);
     const cut=src.disconnect.bind(src),join=src.connect.bind(src);let rec,downstream=null;
     src.connect=(dest,...x)=>{const ret=join(dest,...x);downstream=nodes.get(dest)||null;return ret;};
     src.start=(...args)=>{
      const calledAt=ctx.currentTime,ret=start(...args),b=src.buffer;
      const data=b&&b.numberOfChannels===1?b.getChannelData(0):null;
      rec={args,start:args[0]??0,calledAt,context:ids.get(ctx),gain:downstream,
       authoredRate:b?.sampleRate??null,channels:b?.numberOfChannels??null,frames:b?.length??null,
       pcm:data?audit(data,b.sampleRate,Object.values(cases).find(c=>c.frames===b.length)):null,
       stops:[],disconnects:[],ended:0};
      log[bucket].push(rec);return ret;
     };
     src.stop=(...x)=>{const t=ctx.currentTime,ret=stop(...x);rec?.stops.push([x[0]??t,t]);return ret;};
     src.disconnect=(...x)=>{const ret=cut(...x);rec?.disconnects.push(ctx.currentTime);return ret;};
     src.addEventListener('ended',e=>{if(rec&&e.isTrusted)rec.ended++;});
     return src;
    }});
   }
  }
  window[key]=new Proxy(C,{construct(target,args,actual){
   const ctx=Reflect.construct(target,args,actual),n=log.contexts.length;ids.set(ctx,n);
   log.contexts.push({key,rate:ctx.sampleRate});log.now[n]=()=>ctx.currentTime;return ctx;
  }});
 }
}
const q=(p,k)=>p.locator('#phg-'+k),old=(p,k)=>p.locator('#cad-'+k),cvs=p=>q(p,'canvas');
const status=p=>q(p,'audio').getAttribute('data-state');
const fire=(e,mode)=>mode==='touch'?e.tap():e.press('Enter');
const nextFrame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const events=p=>p.evaluate(()=>({touch:__hingeQA.touch,pointer:__hingeQA.pointer,changes:__hingeQA.changes,
 keys:__hingeQA.keys,clicks:__hingeQA.clicks,denied:__hingeQA.denied}));
const sound=p=>p.evaluate(()=>({contexts:__hingeQA.contexts,oscillators:__hingeQA.oscillators,
 buffers:__hingeQA.buffers,now:__hingeQA.now.map(f=>f())}));
async function fresh(browser,origin,mode,observed){
 const context=await browser.newContext({viewport:{width:320,height},hasTouch:mode==='touch',
  reducedMotion:'reduce',serviceWorkers:'block',forcedColors:'none'});
 try{
  const p=await context.newPage();p.setDefaultTimeout(7200);p.setDefaultNavigationTimeout(12000);
  p.on('pageerror',e=>observed.errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')observed.errors.push(m.text());});
  p.on('response',r=>{if(r.status()>=400)observed.http.push([r.status(),r.url()]);});
  const moduleRequests=[];
  await context.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(/\/src\/phrase-hinge(?:-[a-z]+)?[.](?:js|css)$/.test(u.pathname))moduleRequests.push(u.pathname);
   if(u.origin!==origin)observed.external.push(u.href);
   if(!['GET','HEAD'].includes(req.method()))observed.methods.push([req.method(),u.href]);
   if(req.resourceType()==='media'||/\.(flac|mp3|mp4|wav|ogg|opus)$/i.test(u.pathname))observed.media.push(u.href);
   return u.origin===origin&&['GET','HEAD'].includes(req.method())?r.continue():r.abort();
  });
  await p.addInitScript(instrument,{mode,cases});
  A.equal((await p.goto(origin+route)).status(),200);
  await old(p,'tick').locator('option[value="0"]').waitFor({state:'attached'});
  return {context,p,moduleRequests};
 }catch(e){await context.close();throw e;}
}
async function byKey(p,loc,id){
 const ix=await loc.evaluate((e,id)=>({current:e.selectedIndex,target:[...e.options].findIndex(o=>o.value===id)}),id);
 A.ok(ix.current>=0&&ix.target>=0,'unknown native choice '+id+' at '+await loc.getAttribute('id'));
 if(ix.current!==ix.target){
  const offset=(await events(p)).changes.length;
  await loc.focus();
  for(let i=0;i<Math.abs(ix.current-ix.target);i++)await p.keyboard.press(ix.target>ix.current?'ArrowDown':'ArrowUp');
  A.deepEqual((await events(p)).changes.slice(offset).at(-1),[await loc.getAttribute('id'),id,true],
   'select did not use trusted native Arrow navigation');
 }
 A.equal(await loc.inputValue(),id);
}
function screen(p){
 return p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth,document.documentElement.scrollLeft]);
}
async function scoreQuiet(p){
 A.ok(await q(p,'result').isHidden(),'a draft was graded without an explicit check');
 const values=await q(p,'result').evaluate((e,keys)=>keys.map(k=>e.dataset[k]??null),stateKeys);
 A.deepEqual(values,stateKeys.map(()=>null),'stale verdict attached to draft');
}
async function noDurable(p){
 A.deepEqual(await p.evaluate(()=>[__hingeQA.storage,__hingeQA.history,__hingeQA.media,localStorage.length,sessionStorage.length]),
  [[],[],[],0,0],'fixture did not author a broader progress/storage action');
}
async function initiallySilent(p){
 const log=await sound(p);A.deepEqual([log.buffers,log.oscillators,log.contexts],[[],[],[]]);
}
async function parentEvidence(p){
 return p.evaluate(()=>{
  const e=id=>document.getElementById('cad-'+id);
  return {rows:[...e('rows').children].map(x=>[x.dataset.field,x.dataset.value??null,x.textContent]),
   stageInputs:['take','tool','tick','choice','event','part'].map(x=>[x,e(x).value]),
   gating:[e('check').disabled,e('transfer').disabled,e('notation-panel').hidden],
   grade:[e('result').dataset.pass??null,e('result').dataset.evidence??null,e('result').textContent],
   url:location.pathname+location.search+location.hash};
 });
}
async function seedParent(p,mode){
 await byKey(p,old(p,'tick'),'0');await fire(old(p,'commit'),mode);
 A.equal(await old(p,'rows').locator('[data-field=promised]').getAttribute('data-value'),'0');
 return parentEvidence(p);
}
async function projection(p){
 const d=await cvs(p).evaluate(c=>({w:c.clientWidth,h:c.clientHeight,hits:JSON.parse(c.dataset.projection)}));
 A.ok(Array.isArray(d.hits)&&d.hits.length>=2,'missing selectable projected choices: '+JSON.stringify(d.hits));
 A.equal(new Set(d.hits.map(o=>o.id)).size,d.hits.length);
 for(const a of d.hits){
  A.ok(a.width>=43.99&&a.height>=43.99,'undersized hit '+JSON.stringify(a));
  A.ok(a.x-a.width/2>=-.15&&a.y-a.height/2>=-.15&&a.x+a.width/2<=d.w+.15&&a.y+a.height/2<=d.h+.15,
   'projected hit outside the rendered canvas '+JSON.stringify(a));
  for(const b of d.hits)if(b!==a)A.ok(Math.abs(a.x-b.x)>=(a.width+b.width)/2-.11||
   Math.abs(a.y-b.y)>=(a.height+b.height)/2-.11,'intersecting projected controls '+JSON.stringify([a,b]));
 }
 return d.hits;
}
async function bitmap(p){
 return cvs(p).evaluate(c=>{
  const g=c.getContext('2d'),v=g.getImageData(0,0,c.width,c.height).data;let h=2166136261,n=0;
  for(let i=0;i<v.length;i+=12){h=Math.imul(h^(v[i]|v[i+1]<<8|v[i+2]<<16|v[i+3]<<24),16777619);n+=v[i+3]>0;}
  return [h>>>0,n];
 });
}
async function touchChoice(p,k,value){
 await byKey(p,q(p,'tool'),k);
 const c=cvs(p);
 for(let pass=0;pass<16;pass++){
  await c.scrollIntoViewIfNeeded();await nextFrame(p);
  const targets=await projection(p);
  const hit=targets.find(t=>t.field===k&&String(t.id)===value);
  if(hit){
   const before=await bitmap(p),n=(await events(p)).touch.length;
   A.ok(before[1]>1000,'preselection canvas painted nothing');
   await c.tap({position:{x:hit.x,y:hit.y}});await nextFrame(p);
   const after=await events(p);
   A.deepEqual(after.touch.slice(n),['phg-canvas']);
   A.deepEqual(after.pointer.at(-1),['phg-canvas','touch']);
   A.notEqual((await bitmap(p))[0],before[0],'trusted physical tap did not cause a visible change');
   return;
  }
  // At narrow widths the temporal row may page. Only use documented
  // native controls, never computed synthetic commits or direct state access.
  const more=q(p,'next');
  A.ok(await more.count()&&await more.isVisible()&&await more.isEnabled(),'projected pad not found '+k+'='+value);
  await fire(more,'touch');
 }
 throw Error('projected time pad could not be reached');
}
const draft=p=>Promise.all(fields.map(k=>q(p,k).inputValue()));
async function put(p,k,value,mode){
 const before=await draft(p),i=fields.indexOf(k);
 if(before[i]===value)return false;
 if(mode==='touch')await touchChoice(p,k,value);else await byKey(p,q(p,k),value);
 before[i]=value;
 A.deepEqual(await draft(p),before,'one edit mutated or substituted a different field');
 await scoreQuiet(p);return true;
}
async function caseTo(p,name){
 await byKey(p,q(p,'case'),name);
 await nextFrame(p);
}
async function putDraft(p,x,mode){for(const k of fields)await put(p,k,x[k],mode);}
async function verify(p,expected,mode){
 await fire(q(p,'check'),mode);
 const got=await q(p,'result').evaluate((e,keys)=>keys.map(k=>e.dataset[k]),stateKeys);
 A.deepEqual(got,[...expected,true,expected.every(Boolean)].map(String),
  'an annotation near the correct joint failed independent flags');
 const e=await q(p,'result').isVisible();A.ok(e);
 return expected;
}
async function sizes(p,mode){
 const out=[];
 for(const width of [264,320,1366]){
  await p.setViewportSize({width,height});await nextFrame(p);
  A.deepEqual(await screen(p),[width,width,0],'room overflows');
  const native=await q(p,'room').evaluate(r=>[...r.querySelectorAll('summary,button,select')].filter(x=>x.getClientRects().length)
   .map(x=>{const v=x.getBoundingClientRect();return [x.id,v.width,v.height];}));
  A.ok(native.length>=10,native.map(x=>x[0]).join(','));
  for(const [k,w,h] of native)A.ok(w>=43.99&&h>=43.99,k+' actual bounds '+w+'×'+h);
  let min=null;
  if(mode==='touch'){
   await cvs(p).waitFor({state:'visible'});
   min=Math.min(...(await projection(p)).flatMap(t=>[t.width,t.height]));
  }else{A.ok(await cvs(p).isHidden()&&await q(p,'fallback').isVisible()&&await q(p,'text').isVisible());}
  out.push({viewport:[width,height,width,0],nativeMinimum:Math.min(...native.flatMap(x=>x.slice(1))),projectedMinimum:min});
 }
 return out;
}
async function focusPath(p){
 await q(p,'open').focus();
 for(let i=0;i<=12;i++){
  await p.keyboard.press('Tab');
  if(await q(p,'case').evaluate(e=>document.activeElement===e)){
   const w=await q(p,'case').evaluate(e=>{const s=getComputedStyle(e);return [e.matches(':focus-visible'),s.outlineStyle,s.outlineWidth];});
   A.ok(w[0]&&w[1]!=='none'&&parseFloat(w[2])>=2,'native keyboard outline absent '+JSON.stringify(w));
   return i+1;
  }
 }
 throw Error('Tab did not reach the case selector');
}
async function scoreCase(p,id,mode){
 const c=cases[id],x={cadence:c.close,theme:c.theme,relation:c.relation};
 await caseTo(p,id);
 A.deepEqual(await draft(p),['','',''],'first look cannot pick a boundary or relationship automatically');
 await scoreQuiet(p);
 await p.setViewportSize({width:c.width,height});await nextFrame(p);
 A.deepEqual(await screen(p),[c.width,c.width,0]);
 const text=await q(p,'text').locator('li').allTextContents();
 A.equal(text.length,c.melody.length);
 const readAt=(slot)=>text[slot].replace(/ /g,' ');
 if(id==='guide')A.ok(/旋律 C5[；;]/.test(readAt(0))&&/旋律 C5[；;]/.test(readAt(4))&&/旋律 C5[；;]/.test(readAt(7)));
 else A.ok(/旋律 G4[；;]/.test(readAt(5))&&/旋律 (休止|无|—)[；;]/.test(readAt(6))&&/旋律 G4[；;]/.test(readAt(7)));
 const choices=await Promise.all(['cadence','theme'].map(k=>q(p,k).locator('option').evaluateAll(nodes=>nodes.map(n=>n.value))));
 A.deepEqual(choices,[c.melody,c.melody].map(x=>['',...x.map((_,i)=>String(i))]),'draft markers must offer actual beat zeros');
 await putDraft(p,x,mode);
 const results=[['matched',await verify(p,[true,true,true],mode)]];
 for(const [k,wrong,label,expected] of [
  ['cadence',c.wrongClose,'wrong-cadence',[false,true,true]],
  ['theme',c.wrongTheme,'same-pitch-not-theme',[true,false,true]],
  ['relation',c.wrongRelation,'wrong-role',[true,true,false]],
 ]){
  await put(p,k,wrong,mode);
  results.push([label,await verify(p,expected,mode)]);
  await put(p,k,x[k],mode);
 }
 A.deepEqual(await draft(p),fields.map(k=>x[k]));
 return {viewport:c.width,markers:[+c.close,+c.theme],samePitchFoil:[+c.theme,+c.wrongTheme],
  grades:results,rootSamePitch:c.melody[+c.theme]===c.melody[+c.wrongTheme]};
}

async function startListening(p,id,mode,button){
 const c=cases[id],before=await sound(p),loc=q(p,button);
 await fire(loc,mode);
 await p.waitForFunction(n=>__hingeQA.buffers.length>n,before.buffers.length);
 await p.waitForFunction(()=>document.getElementById('phg-audio').dataset.state==='playing');
 const a=await sound(p),r=a.buffers[before.buffers.length];
 A.equal(a.buffers.length,before.buffers.length+1,'the two labels at one joint do not instantiate another native source');
 A.equal(a.oscillators.length,before.oscillators.length,'annotations must not add notes via an alternate oscillator path');
 A.equal(r.args.length,1,'the native buffer owns the duration');
 A.equal(r.authoredRate,48000);A.equal(r.channels,1);A.equal(r.frames,c.frames);
 A.ok(r.start>=r.calledAt-1e-7&&r.start-r.calledAt<.3,'bounded first native start, capture before measuring samples');
 A.ok(r.pcm?.finite&&r.pcm.peak>.08&&r.pcm.peak<.8&&r.pcm.first>=0&&r.pcm.last<c.frames);
 A.deepEqual(r.pcm.tails,c.melody.map(()=>0),'authored release gaps did not stay silent');
 const d=r.pcm.twoRoleComparison;
 A.ok(d.sameSingleHead<1e-7,JSON.stringify(d));
 if(id==='guide')A.ok(d.changedSupport>.025,JSON.stringify(d));
 else{
  A.ok(d.firstVsReturn<1e-7&&d.supportChangedBeforeSecondHalf>.025&&d.supportChangedAtSecondHalf>.025,JSON.stringify(d));
  A.ok(d.firstMelody>.06&&d.restartedMelody>.06&&d.absentMelody<d.firstMelody*.22&&d.continuingSupport>.024,JSON.stringify(d));
 }
 return {index:before.buffers.length,context:r.context,liveRate:a.contexts[r.context].rate,
  frames:r.frames,authoredRate:r.authoredRate,sourceCount:1,hash:r.pcm.hash,roles:d};
}
async function finish(p,run){
 await p.waitForFunction(()=>document.getElementById('phg-audio').dataset.state==='ended',null,{timeout:5200});
 await p.waitForFunction(i=>__hingeQA.buffers[i]?.ended===1&&__hingeQA.buffers[i].disconnects.length,run.index,{timeout:1800});
 const r=(await sound(p)).buffers[run.index];
 A.deepEqual([r.ended,r.stops.length,r.disconnects.length,r.gain?.disconnects.length],[1,0,1,1]);
 await scoreQuiet(p);
 return {...run,ended:1};
}

async function cut(p,run,reason){
 await p.waitForFunction(j=>__hingeQA.buffers[j]?.stops.length>=1&&__hingeQA.buffers[j].disconnects.length>=1,run.index);
 const r=(await sound(p)).buffers[run.index];
 A.deepEqual([r.stops.length,r.disconnects.length,r.gain?.disconnects.length],[1,1,1]);
 A.ok(r.stops[0][0]<r.start+r.frames/r.authoredRate,'scheduled stop did not interrupt playback');
 A.notEqual(await status(p),'ended','cut created a phantom completion');
 await scoreQuiet(p);
 return {reason,sourceStopped:r.stops.length,sourceDisconnect:r.disconnects.length,gainDisconnect:r.gain.disconnects.length};
}
async function oldPlaying(p,mode){
 const prev=await sound(p);
 await fire(old(p,'play'),mode);
 await p.waitForFunction(n=>__hingeQA.oscillators.length>n,prev.oscillators.length);
 const after=await sound(p),rows=after.oscillators.slice(prev.oscillators.length);
 A.ok(rows.length>=6,'legacy live positive control did not start real tones');
 return {start:prev.oscillators.length,count:rows.length,index:rows[0].context};
}
function correct(id){const c=cases[id];return {cadence:c.close,theme:c.theme,relation:c.relation};}
async function playback(p,mode){
 const natural=[],identical=[],cuts=[];
 for(const id of Object.keys(cases)){
  const c=cases[id];
  await caseTo(p,id);await p.setViewportSize({width:c.width,height});await nextFrame(p);
  await putDraft(p,correct(id),mode);
  const source=await startListening(p,id,mode,'source');
  natural.push(await finish(p,source));

  const correctDraft=await startListening(p,id,mode,'play');
  A.equal(correctDraft.hash,source.hash,'two labels created a changed musical event');
  await fire(q(p,'stop'),mode);cuts.push(await cut(p,correctDraft,id+'-manual'));

  await put(p,'theme',c.wrongTheme,mode);
  const samePitchFoil=await startListening(p,id,mode,'play');
  A.equal(samePitchFoil.hash,source.hash,'same-pitch misplaced annotation changed waveform');
  // A distinct incorrect structural label while hearing the same source.
  await put(p,'relation',c.wrongRelation,mode);cuts.push(await cut(p,samePitchFoil,id+'-edit'));
  const wrongBoth=await startListening(p,id,mode,'play');
  A.equal(wrongBoth.hash,source.hash,'structural classification cannot modify score audio');
  await put(p,'theme',c.theme,mode);cuts.push(await cut(p,wrongBoth,id+'-role-edit'));
  await put(p,'relation',c.relation,mode);
  identical.push({id,source:source.hash,correct:correctDraft.hash,wrongMarker:samePitchFoil.hash,wrongRole:wrongBoth.hash,
   frames:source.frames});
 }
 await caseTo(p,'guide');
 let run=await startListening(p,'guide',mode,'source');
 await caseTo(p,'transfer');cuts.push(await cut(p,run,'case'));
 A.deepEqual(await draft(p),fields.map(k=>correct('transfer')[k]),'switch did not retain real separate local draft');
 run=await startListening(p,'transfer',mode,'source');await fire(q(p,'open'),mode);
 cuts.push(await cut(p,run,'closed'));A.equal(await q(p,'room').evaluate(e=>e.open),false);
 const n=(await sound(p)).buffers.length;
 await fire(q(p,'open'),mode);await nextFrame(p);
 A.equal((await sound(p)).buffers.length,n,'reopen auto-resumed');
 A.notEqual(await status(p),'ended');

 run=await startListening(p,'transfer',mode,'source');
 if(mode==='touch')await old(p,'muted').tap();else await old(p,'muted').press('Space');
 A.ok(await old(p,'muted').isChecked());A.equal(await q(p,'mute').getAttribute('aria-pressed'),'true');
 cuts.push(await cut(p,run,'shared-mute'));
 const m=(await sound(p)).buffers.length;
 if(await q(p,'source').isEnabled())await fire(q(p,'source'),mode);
 await nextFrame(p);A.equal((await sound(p)).buffers.length,m,'annex bypassed authoritative base mute');
 await fire(q(p,'mute'),mode);A.equal(await q(p,'mute').getAttribute('aria-pressed'),'false');
 A.ok(!await old(p,'muted').isChecked());await nextFrame(p);
 A.equal((await sound(p)).buffers.length,m,'unmuting triggered playback');

 const oldRun=await oldPlaying(p,mode);
 run=await startListening(p,'transfer',mode,'source');A.notEqual(run.context,oldRun.index);
 const tones=(await sound(p)).oscillators.slice(oldRun.start,oldRun.start+oldRun.count);
 A.ok(tones.length===oldRun.count&&tones.every(t=>t.stops.length>=2&&t.stops[1][0]<t.stops[0][0]&&
  t.disconnects.length&&t.gain?.disconnects.length),'new audio did not release legacy oscillator graph');
 const back=await oldPlaying(p,mode);
 cuts.push(await cut(p,run,'annex-to-base'));await fire(old(p,'stop'),mode);
 await scoreQuiet(p);
 return {natural,identical,cuts,oldCut:tones.length,returnLegacyTones:back.count};
}
async function run(browser,origin,mode,observed){
 const {context,p,moduleRequests}=await fresh(browser,origin,mode,observed);
 try{
  if(legacy){
   A.equal(await q(p,'room').count(),0);await seedParent(p,mode);await initiallySilent(p);await noDurable(p);
   A.deepEqual(moduleRequests,[]);
   await p.setViewportSize({width:264,height});await nextFrame(p);
   const narrow=await screen(p);
   return {mode,originalOnly:true,existingRoute:true,narrow};
  }
  A.equal(await q(p,'room').evaluate(r=>r.open),false,'room opened without deliberate native action');
  A.equal(await q(p,'case').count(),0,'conditional annex mounted into the original room by default');
  A.deepEqual(moduleRequests,[],'lazy game assets fetched before the opt-in');
  const oldState=await seedParent(p,mode);
  await p.setViewportSize({width:264,height});await nextFrame(p);
  const legacyNarrow=await screen(p);
  A.deepEqual(legacyNarrow,[264,264,0],'seeded parent controls overflow before the optional assets even load');
  await p.setViewportSize({width:320,height});await nextFrame(p);
  const legacyRestored=await screen(p);
  A.deepEqual(legacyRestored,[320,320,0]);
  A.deepEqual(await parentEvidence(p),oldState);
  A.deepEqual(moduleRequests,[]);await initiallySilent(p);await noDurable(p);
  await fire(q(p,'open'),mode);await q(p,'case').waitFor({state:'visible'});
  const lazyFiles=[...new Set(moduleRequests)].sort();
  A.ok(lazyFiles.includes('/src/phrase-hinge-game.js')&&lazyFiles.includes('/src/phrase-hinge-model.js')&&
       lazyFiles.includes('/src/phrase-hinge-audio.js')&&lazyFiles.includes('/src/phrase-hinge.css'),'optional content not loaded via actual same-origin modules '+JSON.stringify(lazyFiles));
  await initiallySilent(p);await scoreQuiet(p);
  const layout=await sizes(p,mode),tabs=mode==='noCanvas'?await focusPath(p):null;
  const graded={};
  for(const id of Object.keys(cases))graded[id]=await scoreCase(p,id,mode);
  A.deepEqual(await parentEvidence(p),oldState);await noDurable(p);await initiallySilent(p);
  const audio=await playback(p,mode);
  A.deepEqual(await parentEvidence(p),oldState,'audition or annotations changed protected parent draft, grading, evidence or URL');
  A.deepEqual([...new Set(moduleRequests)].sort(),lazyFiles,'case or collapse unexpectedly loaded an alternative course');
  await noDurable(p);await scoreQuiet(p);

  await caseTo(p,'guide');A.deepEqual(await draft(p),fields.map(k=>correct('guide')[k]));
  await fire(q(p,'reset'),mode);A.deepEqual(await draft(p),['','','']);
  await caseTo(p,'transfer');A.deepEqual(await draft(p),fields.map(k=>correct('transfer')[k]),'reset erased a second local draft');
  const t=await events(p),input={canvasTaps:t.touch.filter(x=>x==='phg-canvas').length,
   keyboardWrites:t.changes.filter(x=>x[0].startsWith('phg-')&&x[2]).length,deniedCanvas:t.denied,tabs};
  if(mode==='touch')A.ok(input.canvasTaps>=18&&input.deniedCanvas===0);
  else A.ok(input.canvasTaps===0&&input.keyboardWrites>=20&&input.deniedCanvas>0&&tabs);
  return {mode,layout,input,graded,audio,lazyFiles,legacyNarrow,legacyRestored,analysisOnly:true,legacyPreserved:true,noDurableWrites:true};
 }finally{await context.close();}
}
(async()=>{
 const {server,origin}=await host();let browser;
 try{
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  const observed={errors:[],http:[],external:[],methods:[],media:[]},variants=[];
  for(const mode of ['touch','noCanvas'])variants.push(await run(browser,origin,mode,observed));
  A.deepEqual(observed,{errors:[],http:[],external:[],methods:[],media:[]});
  console.log(JSON.stringify({engine,version:browser.version(),serve,legacy,variants,observed,
   blindListeningCertified:false,structuralCourseCertified:false,markersDoNotResynthesize:true}));
 }finally{try{await browser?.close();}finally{await new Promise(r=>server.close(r));}}
})().catch(e=>{console.error(e);process.exitCode=1;});
