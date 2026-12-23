'use strict';

// Independent notation, equipment and casting vectors. Model imports below are
// stimuli only; the expected pitches, frame windows and PCM never read its tables.
const A=require('node:assert/strict'), F=require('node:fs/promises'), P=require('node:path');
const {createServer}=require('node:http'), PW=require('playwright');
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
const route='/orchestra-score-foundry.html';
const Rate=48000, pad=4096;
const book={
 guide:{frames:72000,notes:[[36,4800,16800],[38,24000,39000],[40,45600,64800]],seat:['cello','bass-e','contra'],good:'contra'},
 transfer:{frames:86400,notes:[[43,0,14400],[39,19200,28800],[36,34800,51600],[41,60000,81600]],seat:['bass-e','bass-c','contra'],good:'bass-c'},
};
const desks=['score','sound','cast'], shifts=[-12,0,12], modes=['reference','draft','both'];
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.json':'application/json'};
const wantedAssets=['/src/bass-octave-desk-model.js','/src/bass-octave-desk.css','/src/bass-octave-desk.js'].sort();
const offlineVectors=[
 ['guide','contra',0,'reference'],['guide','contra',0,'draft'],['guide','contra',0,'both'],
 ['guide','bass-e',0,'draft'],['guide','cello',0,'draft'],['guide','contra',12,'draft'],
 ['transfer','bass-c',0,'draft'],['transfer','contra',0,'draft'],['transfer','bass-e',0,'draft'],
 ['transfer','bass-c',0,'reference'],['transfer','bass-c',0,'both'],['transfer','bass-c',-12,'draft'],
];

async function serve(){
 const root=await F.realpath(process.env.QA_STATIC_DIR||process.env.QA_APP_ROOT||P.resolve(__dirname,'..'));
 const port=Number(process.env.QA_PORT||0);
 A.ok(Number.isInteger(port)&&0<=port&&port<=65535);
 const s=createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const x=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
   if(x==='/favicon.ico')return res.writeHead(204).end();
   const f=await F.realpath(P.resolve(root,'.'+x));
   if(!f.startsWith(root+P.sep))return res.writeHead(404).end();
   const bytes=await F.readFile(f);
   return res.writeHead(200,{'Content-Type':mime[P.extname(f)]||'application/octet-stream',
    'Content-Length':bytes.length,'Cache-Control':'no-store'}).end(req.method==='HEAD'?undefined:bytes);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise((yes,no)=>s.once('error',no).listen(port,'127.0.0.1',yes));
 return {s,origin:'http://127.0.0.1:'+s.address().port};
}

function instrument({noCanvas}){
 const q=window.__bodQA={starts:[],ends:[],synthetic:[],stops:[],nodes:[],contexts:[],action:[],effects:[],order:[]};
 if(noCanvas){
  const f=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...args){return this.id==='bod-scene'?null:f.apply(this,args);};
 }
 for(const type of ['click','keydown','touchstart','change']){
  document.addEventListener(type,e=>{
   const target=e.target?.closest?.('[id]')?.id;
   if(target?.startsWith('bod-'))q.action.push([type,target,e.isTrusted,e.key||'']);
  },{capture:true,passive:true});
 }
 for(const key of ['AudioContext','webkitAudioContext','Audio']){
  const f=window[key];if(typeof f!=='function')continue;
  window[key]=new Proxy(f,{construct(target,args,newTarget){q.contexts.push(key);return Reflect.construct(target,args,newTarget);}});
 }
 function wrap(proto,keys){
  for(const key of keys){
   const f=proto?.[key];if(typeof f!=='function')continue;
   proto[key]=function(...args){q.effects.push(key);return f.apply(this,args);};
  }
 }
 wrap(Storage.prototype,['setItem','removeItem','clear']);
 wrap(History.prototype,['pushState','replaceState']);
 wrap(window.IDBFactory?.prototype,['open','deleteDatabase']);
 wrap(HTMLMediaElement.prototype,['play']);
 wrap(window.Navigator?.prototype,['sendBeacon']);
 if(navigator.mediaDevices&&typeof navigator.mediaDevices.getUserMedia==='function'){
  navigator.mediaDevices.getUserMedia=()=>{q.effects.push('getUserMedia');return Promise.reject(Error('physical media not part of this fixture'));};
 }
 const make=BaseAudioContext.prototype.createBufferSource;
 const offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
 BaseAudioContext.prototype.createBufferSource=function(...args){
  const node=make.apply(this,args);
  if(offline&&this instanceof offline)return node;
  const start=node.start.bind(node), stop=node.stop.bind(node);
  let index;
  node.start=function(...args){
   const ret=start(...args);
   index=q.starts.length;
   q.starts.push({args,rate:node.buffer?.sampleRate,channels:node.buffer?.numberOfChannels,
    samples:node.buffer?.getChannelData(0).slice()});
   q.nodes[index]=node;
   q.order.push(['start',index]);
   node.addEventListener('ended',e=>{
    if(e.isTrusted){q.ends.push(index);q.order.push(['end',index]);}
    else q.synthetic.push(index);
   });
   return ret;
  };
  node.stop=function(...args){q.stops.push(index);q.order.push(['stop',index]);return stop(...args);};
  return node;
 };
}

// This function deliberately keeps the reference and sounding-draft routines
// independent: formula from the authored exercise, not from rendered metadata.
function expectedVector(id,edition,writtenStep,mode,book){
 const c=book[id], out=new Float32Array(c.frames);
 const floor=edition==='cello'?36:edition==='bass-e'?28:edition==='bass-c'?24:22;
 const shift=edition==='cello'?0:-12;
 const add=(midi,start,end)=>{
  const radians=2*Math.PI*(440*2**((midi-69)/12))/48000;
  const len=end-start;
  for(let j=1;j<len-1;j++){
   const x=radians*j,env=.22*Math.min(j/480,(len-1-j)/960,1);
   out[start+j]+=env*(.52*Math.sin(x)+.28*Math.sin(x*2)+.14*Math.sin(x*3)+.06*Math.sin(x*4));
  }
 };
 if(mode!=='draft')for(const [key,start,end] of c.notes)add(key,start,end);
 if(mode!=='reference')for(const [printed,start,end] of c.notes){
  const sounding=printed+shift+writtenStep;
  if(sounding>=floor)add(sounding,start,end);
 }
 return out;
}
function compare(actual,want,padding=0){
 if(actual.length!==want.length+2*padding)throw Error('Native buffer has wrong frame count');
 let max=0, padMax=0, outside=0, nonzero=0, energy=0;
 for(let n=0;n<actual.length;n++){
  const v=actual[n],j=n-padding;
  if(!Number.isFinite(v))throw Error('Nonfinite PCM at '+n);
  if(j<0||j>=want.length){padMax=Math.max(padMax,Math.abs(v));continue;}
  max=Math.max(max,Math.abs(v-want[j]));
  if(v!==0&&want[j]===0)outside++;
  if(v!==0)nonzero++;
  energy+=v*v;
 }
 return {frames:actual.length,max,padMax,outside,nonzero,energy};
}
function assertPcm(x,label){
 A.ok(x.max<2e-7&&x.padMax===0&&x.outside===0&&x.nonzero>1000&&x.energy>1,
  label+' '+JSON.stringify(x));
}

const at=(p,k)=>p.locator('#bod-'+k);
const fire=(l,touch=false)=>touch?l.tap():l.press('Enter');
const syncFrame=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const wait=(p,f,a)=>p.waitForFunction(f,a,{timeout:7500});
const count=(p,k)=>p.evaluate(k=>window.__bodQA[k].length,k);
const evidence=(p)=>at(p,'evidence').getAttribute('data-count');
const status=(p)=>at(p,'preview-proof').getAttribute('data-state');
const valid=(p)=>at(p,'result').getAttribute('data-passed');
const isUnscored=(v)=>v!=='true'&&v!=='false';
const assetsOf=a=>[...new Set(a.filter(x=>x.startsWith('/src/bass-octave-desk')))].sort();
async function pick(l,value){
 const data=await l.evaluate((e,k)=>({at:e.selectedIndex,target:[...e.options].findIndex(o=>!o.disabled&&o.value===k)}),String(value));
 A.ok(data.at>=0&&data.target>=0,'Fixture select needs a visible choice: '+JSON.stringify(data));
 for(let n=0;n<Math.abs(data.target-data.at);n++)await l.press(data.target>data.at?'ArrowDown':'ArrowUp');
 A.equal(await l.inputValue(),String(value));
}
async function go(p,k,touch=false,forceNative=false){
 if(touch&&!forceNative){
  const l=at(p,'scene');
  // Native scroll before reading CSS-relative hit coordinates.
  await l.scrollIntoViewIfNeeded();
  const z=await l.evaluate(e=>JSON.parse(e.dataset.hitZones));
  const hit=z.find(x=>x.id===k);
  A.ok(hit&&hit.w>=43.99&&hit.h>=43.99,'Projected '+k+' hit zone too small');
  await l.tap({position:{x:hit.x+hit.w/2,y:hit.y+hit.h/2}});
 }else await fire(p.locator('[data-bod-station="'+k+'"]'),touch);
 await p.locator('[data-bod-panel="'+k+'"]').waitFor({state:'visible'});
 for(const other of desks.filter(x=>x!==k))A.equal(await p.locator('[data-bod-panel="'+other+'"]').isHidden(),true);
}
async function setDraft(p,seat,shift,touch=false){
 await go(p,'cast',touch);await pick(at(p,'seat'),seat);
 await go(p,'score',touch);await pick(at(p,'shift'),shift);
}
async function read(p,id,seat,shift,touch=false){
 const lower=seat==='cello'?36:seat==='bass-e'?28:seat==='bass-c'?24:22;
 const offset=seat==='cello'?0:-12;
 for(const [i,k] of desks.entries()){
  await go(p,k,touch);
  await fire(at(p,'read-'+k),touch);
  A.equal(await evidence(p),String(i+1),'Wrong evidence count after '+k);
  const text=(await at(p,k+'-evidence').innerText()).trim();
  A.ok(text.length>4,'Missing '+k+' evidence snapshot');
  if(k!=='cast'){
   const rows=await at(p,k+'-evidence').locator('li').evaluateAll((nodes,k)=>nodes.map(n=>
    k==='score'?[+n.dataset.writtenMidi,+n.dataset.startFrame,+n.dataset.endFrame]
               :[+n.dataset.soundingMidi,+n.dataset.startFrame,+n.dataset.endFrame,n.dataset.inRange]),k);
   const expected=book[id].notes.map(([m,start,end])=>{
    const draft=m+shift+offset;
    return k==='score'?[m+shift,start,end]:[draft,start,end,String(draft>=lower)];
   });
   A.deepEqual(rows,expected,'Literal score/sounding evidence differs for '+[id,seat,shift,k].join('/'));
  }else{
   const name=seat==='cello'?'C2':seat==='bass-e'?'E1':seat==='bass-c'?'C1':'B♭0';
   A.ok(text.includes('本场下限 '+name),'No named hardware floor in player evidence');
   const family=id==='guide'?'弦乐或木管':'弦乐';
   A.ok(text.includes('工单允许 '+family+'。'),'Cast evidence differs from original brief');
  }
  if(i===0){
   await fire(at(p,'read-'+k),touch);
   A.equal(await evidence(p),'1','Repeating one station counted twice');
   A.equal(await at(p,'check').isDisabled(),true,'One station could grade');
  }
 }
}
async function grade(p,expected,touch=false){
 await fire(at(p,'check'),touch);
 A.equal(await valid(p),String(expected.every(Boolean)));
 A.equal(await at(p,'result').getAttribute('data-modality'),'notation');
 const actual=await at(p,'result').locator('[data-bod-criterion]').evaluateAll(nodes=>
  Object.fromEntries(nodes.map(e=>[e.dataset.bodCriterion,e.dataset.pass])));
 A.deepEqual(actual,Object.fromEntries(['pitch','range','cast'].map((k,i)=>[k,String(expected[i])])));
 return actual;
}
async function dimensions(p,o){
 await syncFrame(p);
 const layout=await p.evaluate(()=>{
  const box=(n)=>{const r=n.getBoundingClientRect();return [r.x,r.y,r.width,r.height];};
  const el=document.getElementById('bod-scene'), fallback=document.getElementById('bod-fallback');
  const controls=[...document.querySelectorAll('#bod-door :is(button,select,summary,a[href])')]
   .filter(e=>e.getClientRects().length).map(e=>[e.id||e.dataset.bodStation,...box(e)]);
  return {controls,width:innerWidth,doc:document.documentElement.scrollWidth,
   fallback:!!fallback?.getClientRects().length,canvas:!!el?.getClientRects().length,
   scene:el&&box(el),zones:el?.dataset.hitZones?JSON.parse(el.dataset.hitZones):[]};
 });
 A.equal(layout.width,o.width);
 A.equal(layout.doc,o.width,'Horizontal overflow at '+o.width);
 A.ok(layout.controls.length>=5,'No meaningful native target inventory');
 for(const [id,x,y,w,h] of layout.controls)
  A.ok(w>=43.99&&h>=43.99&&x>=-.1&&x+w<=o.width+.2,id+' at '+o.width+': '+[x,y,w,h].join(', '));
 A.equal(layout.fallback,!!(o.noCanvas||o.forced));
 A.equal(layout.canvas,!(o.noCanvas||o.forced));
 if(layout.canvas){
  A.deepEqual(layout.zones.map(x=>x.id).sort(),[...desks].sort());
  for(const z of layout.zones)A.ok(z.w>=43.99&&z.h>=43.99&&z.x>=-.1&&z.y>=-.1&&
   z.x+z.w<=layout.scene[2]+.2&&z.y+z.h<=layout.scene[3]+.2,'Invalid spatial hit zone '+JSON.stringify(z));
 }
 return {min:Math.min(...layout.controls.map(x=>Math.min(x[3],x[4]))),
  minZone:layout.canvas?Math.min(...layout.zones.map(x=>Math.min(x.w,x.h))):null};
}

async function offlineChecks(p){
 const vector=await p.evaluate(async({book,offlineVectors,pad,exp,cmp})=>{
  const expected=(0,eval)('('+exp+')'),compare=(0,eval)('('+cmp+')');
  const M=await import('/src/bass-octave-desk-model.js');
  const rows=[], captures={};
  for(const [id,seat,shift,mode] of offlineVectors) {
   const C=window.OfflineAudioContext||window.webkitOfflineAudioContext;
   const frames=book[id].frames;
   const context=new C(1,frames+2*pad,48000);
   const model=M.makePreviewPlan(id,{seat,partShift:shift},mode);
   const pcm=M.renderPreviewPcm(model);
   const sampleBuffer=context.createBuffer(1,frames,48000);
   sampleBuffer.copyToChannel(pcm,0);
   const source=context.createBufferSource();
   source.buffer=sampleBuffer;
   source.connect(context.destination);
   source.start(pad/48000); // no second, duration argument
   const actual=(await context.startRendering()).getChannelData(0);
   rows.push({id,seat,shift,mode,...compare(actual,expected(id,seat,shift,mode,book),pad)});
   if(id==='transfer'&&mode==='draft'&&shift===0&&(seat==='contra'||seat==='bass-c'))captures[seat]=actual.slice();
  }
  // This is the counterexample to accepting a woodwind on sound alone.
  const a=captures['bass-c'],b=captures.contra;
  const identical=a?.length===b?.length&&a?.every((x,i)=>Object.is(x,b[i]));
  return {rows,identical};
 },{book,offlineVectors,pad,exp:expectedVector.toString(),cmp:compare.toString()});
 A.equal(vector.rows.length,12);
 A.equal(vector.identical,true,'Same-height transfer foil should sound byte-identical');
 // The deliberately lowered C-extension assignment fits no note. Incomplete,
 // unplayable is a truly silent instantiation, not a fallback reference tone.
 for(const row of vector.rows) {
  const key=[row.id,row.seat,row.shift,row.mode].join('/');
  if(key==='transfer/bass-c/-12/draft')A.deepEqual([row.nonzero,row.outside,row.energy,row.max,row.padMax],[0,0,0,0,0]);
  else assertPcm(row,key);
 }
 return {renders:vector.rows.length,frames:vector.rows.reduce((n,row)=>n+row.frames,0),
  max:Math.max(...vector.rows.map(row=>row.max)),sameSoundFoil:vector.identical};
}
async function liveBuffer(p,index,args){
 const out=await p.evaluate(({index,args,book,exp,cmp})=>{
  const expected=(0,eval)('('+exp+')'),compare=(0,eval)('('+cmp+')');
  const q=window.__bodQA,start=q.starts[index];
  const {samples,...meta}=start;
  return {meta,comparison:compare(samples,expected(...args,book))};
 },{index,args,book,exp:expectedVector.toString(),cmp:compare.toString()});
 A.equal(out.meta.rate,Rate);
 A.equal(out.meta.channels,1);
 A.ok(out.meta.args.length===1&&out.meta.args.every(Number.isFinite),'Expected one bounded buffer start without duration');
 assertPcm(out.comparison,'native live '+args.join('/'));
 return out.comparison.frames;
}
async function triggerSilent(p,id,touch){
 await fire(at(p,'mode-'+id),touch);
 A.equal(await at(p,'mode-'+id).getAttribute('aria-pressed'),'true');
 A.equal(await evidence(p),'0');
 A.ok(isUnscored(await valid(p)),'Case change reused previous score');
}
async function preview(p,args,{touch=false,cancel=false,forgedEnd=false}={}){
 await go(p,'sound',touch);await pick(at(p,'preview-mode'),args[3]);
 const n=await count(p,'starts');
 await fire(at(p,'preview'),touch);
 await wait(p,n=>__bodQA.starts.length===n+1,n);
 A.equal(await status(p),'playing');
 const frames=await liveBuffer(p,n,args);
 if(forgedEnd){
  await p.evaluate(n=>__bodQA.nodes[n].dispatchEvent(new Event('ended')),n);
  A.equal(await status(p),'playing','Synthetic ended granted natural completion');
  A.equal(await count(p,'synthetic'),1);
 }
 if(cancel){
  await fire(at(p,'stop'),touch);
  await wait(p,n=>__bodQA.stops.includes(n),n);
  A.equal(await status(p),'stopped','Explicit stop did not revoke successful timing evidence');
 }else{
  await wait(p,n=>__bodQA.ends.includes(n)&&document.querySelector('#bod-preview-proof')?.dataset.state==='complete',n);
  A.ok(!await p.evaluate(n=>__bodQA.stops.includes(n),n),'Natural playback should not be a stop');
 }
 A.equal(await evidence(p),'0','Audio completion or stop stole notation evidence');
 return frames;
}
async function open(p,touch){
 await fire(at(p,'open'),touch);
 await at(p,'scene').waitFor({state:'attached'});
 await at(p,'mode-guide').waitFor({state:'visible'});
}
async function testCase(browser,origin,o){
 const p=await browser.newPage({viewport:{width:o.width,height:680},hasTouch:!!o.touch,
  forcedColors:o.forced?'active':'none',reducedMotion:o.reduced?'reduce':'no-preference'});
 const requests=[],errors=[],external=[];
 p.setDefaultTimeout(7500);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
 p.on('request',r=>requests.push(new URL(r.url()).pathname));
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!==origin){external.push(u.href);return r.abort();}
  return r.continue();
 });
 try{
  await p.addInitScript(instrument,{noCanvas:o.noCanvas});
  await p.goto(origin+route);
  await p.waitForFunction(()=>document.querySelector('#osf-view-part')?.options.length>1);
  if(o.forced)A.equal(await p.evaluate(()=>matchMedia('(forced-colors: active)').matches),true,'native forced-colors unavailable');
  const effects=await count(p,'effects'), probeAt=requests.length;
  A.equal(await at(p,'door').getAttribute('open'),null);
  A.deepEqual(assetsOf(requests),[]);
  A.equal(await count(p,'starts'),0);
  await p.evaluate(()=>{
   const d=document.getElementById('bod-door');
   document.getElementById('bod-open').click();
   d.open=true;
  });
  await syncFrame(p);
  A.deepEqual(assetsOf(requests.slice(probeAt)),[],'Forged details trigger loaded optional assets');
  A.equal(await at(p,'scene').count(),0);
  await p.evaluate(()=>{document.getElementById('bod-door').open=false;});
  await fire(at(p,'jump'),o.touch);
  A.equal(await at(p,'door').getAttribute('open'),null,'Locator opened the room itself');
  await open(p,o.touch);
  await wait(p,assets=>assets.every(a=>performance.getEntriesByType('resource').some(e=>new URL(e.name).pathname===a)),wantedAssets);
  A.deepEqual(assetsOf(requests),wantedAssets);
  A.equal(await count(p,'contexts'),0,'Opening optional lesson creates audio');
  A.equal(await evidence(p),'0');
  A.equal(await at(p,'check').isDisabled(),true);
  A.ok(isUnscored(await valid(p)));
  const layout=await dimensions(p,o);
  let comparisons=null,liveFrames=0,foilCount=0;
  if(o.touch){
   // This canvas route, not a simulated click, changes meaningful station state.
   await setDraft(p,'bass-e',0,true);
   await go(p,'cast',true);
   await p.evaluate(()=>{
    const choice=document.getElementById('bod-seat');
    choice.value='contra';choice.dispatchEvent(new Event('change',{bubbles:true}));
    document.getElementById('bod-read-cast').click();
   });
   A.equal(await evidence(p),'0','Forged evidence action accepted');
   // DOM forgery is not a state change. Do not handle it with an untrusted reset.
   await go(p,'score',true);
   await read(p,'guide','bass-e',0,true);
   await grade(p,[true,false,true],true);
   foilCount++;
   await setDraft(p,'contra',12,true);
   A.equal(await evidence(p),'0');
   A.ok(isUnscored(await valid(p)),'Edit left a stale failed result');
   await read(p,'guide','contra',12,true);
   await grade(p,[false,true,true],true);
   foilCount++;
   await setDraft(p,'contra',0,true);
   liveFrames+=await preview(p,['guide','contra',0,'draft'],{touch:true,cancel:true,forgedEnd:true});
   liveFrames+=await preview(p,['guide','contra',0,'both'],{touch:true});
   await read(p,'guide','contra',0,true);await grade(p,[true,true,true],true);
   await triggerSilent(p,'transfer',true);
   await setDraft(p,'contra',0,true);
   liveFrames+=await preview(p,['transfer','contra',0,'draft'],{touch:true});
   await read(p,'transfer','contra',0,true);await grade(p,[true,true,false],true);
   foilCount++;
   await setDraft(p,'bass-c',0,true);
   liveFrames+=await preview(p,['transfer','bass-c',0,'draft'],{touch:true});
   A.equal(await p.evaluate(()=>{
    const a=__bodQA.starts[2].samples,b=__bodQA.starts[3].samples;
    return a.length===b.length&&a.every((x,i)=>Object.is(x,b[i]));
   }),true,'Native correct and disallowed transfer sound must be identical');
   await read(p,'transfer','bass-c',0,true);await grade(p,[true,true,true],true);
   // Dismissing during a new live source can neither bless the partial play nor
   // immediately start anything when focus returns to the original host.
   await go(p,'sound',true);
   const n=await count(p,'starts');
   await fire(at(p,'preview'),true);
   await wait(p,n=>__bodQA.starts.length===n+1,n);
   await fire(at(p,'close'),true);
   await wait(p,n=>__bodQA.stops.includes(n),n);
   A.equal(await at(p,'door').getAttribute('open'),null);
   await open(p,true);
   A.equal(await evidence(p),'0');
   A.equal(await at(p,'mode-guide').getAttribute('aria-pressed'),'true');
   A.ok(isUnscored(await valid(p)));
   A.equal(await status(p),'idle');
   A.equal(await count(p,'starts'),n+1);
   comparisons=await offlineChecks(p);
   const trace=await p.evaluate(()=>__bodQA.action.filter(a=>a[0]==='touchstart'&&a[1]==='bod-scene'));
   A.ok(trace.length>=10&&trace.every(a=>a[2]),'No trusted canvas touch evidence');
  }else{
   // Native keyboard-equivalent read route never constructs an audio graph or
   // receives credit for hearing. The two viewports exercise different fallbacks.
   await setDraft(p,'contra',0);
   await read(p,'guide','contra',0);await grade(p,[true,true,true]);
   const nativeTrace=await p.evaluate(()=>__bodQA.action.filter(a=>a[0]==='keydown'&&a[3]==='Enter'&&a[2]));
   A.ok(nativeTrace.some(([,id])=>id==='bod-open')&&nativeTrace.some(([,id])=>id==='bod-check'));
   await triggerSilent(p,'transfer');
   await setDraft(p,'bass-e',0);
   await read(p,'transfer','bass-e',0);await grade(p,[true,false,true]);
   foilCount++;
   await setDraft(p,'bass-c',0);
   await read(p,'transfer','bass-c',0);await grade(p,[true,true,true]);
   await fire(at(p,'open'));
   A.equal(await at(p,'door').getAttribute('open'),null);
   await open(p,false);
   A.equal(await at(p,'mode-guide').getAttribute('aria-pressed'),'true');
   A.equal(await evidence(p),'0','Reopening via native summary reused a separately graded draft');
   A.ok(isUnscored(await valid(p)));
   A.deepEqual(assetsOf(requests),wantedAssets);
   await fire(at(p,'close'));
   await wait(p,()=>document.activeElement?.id==='bod-open');
   A.equal(await count(p,'starts'),0);A.equal(await count(p,'contexts'),0);
  }
  A.equal(await count(p,'effects'),effects,'Annex wrote browser/device state');
  A.deepEqual(errors,[]);A.deepEqual(external,[]);
  return {engine,width:o.width,touch:!!o.touch,noCanvas:!!o.noCanvas,forced:!!o.forced,
   ...layout,foils:foilCount,liveFrames,nativeStarts:await count(p,'starts'),nativeStops:await count(p,'stops'),offline:comparisons};
 }finally{await p.close();}
}
(async()=>{
 A.ok(['chromium','webkit'].includes(engine));
 const {s,origin}=await serve();
 let browser;
 try{
  browser=await PW[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
   ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}: {})});
  for(const o of [{width:320,touch:true},{width:264,noCanvas:true,reduced:true},{width:320,forced:true}]){
   const result=await testCase(browser,origin,o);
   console.log(JSON.stringify({suite:'M445 bass octave desk',...result}));
  }
 }finally{
  await browser?.close();
  await new Promise(resolve=>s.close(()=>resolve()));
 }
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
