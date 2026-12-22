'use strict';
// Independent browser witness: no imports from the answer, scene or synthesis modules.
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFile,realpath}=require('node:fs/promises');
const {resolve,extname,sep}=require('node:path');
const pw=require('playwright');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||0);
const built=Boolean(process.env.QA_STATIC_DIR);
assert.ok(['chromium','webkit'].includes(engine)&&Number.isInteger(port)&&port>=0&&port<=65535);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg',
 '.webp':'image/webp','.woff2':'font/woff2','.json':'application/json'};
const ids=['hand','finger','prediction'];
const variants={hand:['open','half','full'],finger:['lower','written','higher'],prediction:['below','match','above']};
const cases={
 guide:{target:60,reference:[80,720],instrument:[1000,1640],duration:1760},
 transfer:{target:65,reference:[80,800],instrument:[1120,1840],duration:1960}
};
const el=(p,id)=>p.locator('#hs-'+id),stage=p=>p.locator('canvas#hs-stage');
const poll={polling:20,timeout:6500};
const emptyDraft=['','',''];
const goodGuide=['full','lower','match'],goodTransfer=['half','higher','match'];

async function serve(){
 const root=await realpath(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
 const server=createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
   if(path==='/favicon.ico')return res.writeHead(204).end();
   const file=await realpath(resolve(root,'.'+path));
   if(!file.startsWith(root+sep))return res.writeHead(404).end();
   const body=await readFile(file);
   res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream',
    'Content-Length':body.length,'Cache-Control':'no-store'});
   res.end(req.method==='HEAD'?undefined:body);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise((yes,no)=>server.once('error',no).listen(port,'127.0.0.1',yes));
 return {origin:'http://127.0.0.1:'+server.address().port,
  close:()=>new Promise((yes,no)=>server.close(err=>err?no(err):yes()))};
}
function observe(noCanvas){
 const q=window.hornStopQA={touch:[],click:[],key:[],starts:[],stops:[],ends:[],contexts:0,
  race:null,paint:null};
 if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
 document.addEventListener('pointerdown',e=>{
  if(e.isTrusted&&e.pointerType==='touch')q.touch.push(e.target.id);
 },true);
 document.addEventListener('click',e=>{if(e.isTrusted)q.click.push(e.target.id);},true);
 document.addEventListener('keydown',e=>{if(e.isTrusted)q.key.push([e.key,e.code,e.target.id]);},true);
 for(const key of ['AudioContext','webkitAudioContext']){
  const Native=window[key];
  if(Native)window[key]=class extends Native{constructor(...args){super(...args);q.contexts++;}};
 }
 const proto=window.AudioBufferSourceNode?.prototype;
 if(!proto)return;
 const {start,stop}=proto,records=new WeakMap();
 proto.start=function(...args){
  const result=start.apply(this,args),buffer=this.buffer, id=q.starts.length;
  records.set(this,id);
  const row={id,args,frames:buffer?.length??0,rate:buffer?.sampleRate??0,
   channels:buffer?.numberOfChannels??0,context:this.context,
   pcm:buffer?.getChannelData(0).slice()??null};
  q.starts.push(row);
  this.addEventListener('ended',e=>q.ends.push({id,trusted:e.isTrusted,clock:this.context.currentTime,
    state:this.context.state}),{once:true});
  return result;
 };
 proto.stop=function(...args){
  const result=stop.apply(this,args);
  if(records.has(this))q.stops.push(records.get(this));
  return result;
 };
}
async function open(browser,app,noCanvas,run){
 const context=await browser.newContext({viewport:{width:320,height:760},hasTouch:!noCanvas,
  reducedMotion:'reduce',serviceWorkers:'block'});
 try{
  const page=await context.newPage(),problems=[];
  page.setDefaultTimeout(5500);
  page.on('pageerror',e=>problems.push('uncaught: '+e.message));
  page.on('console',m=>{if(m.type()==='error')problems.push('console: '+m.text());});
  page.on('response',r=>{if(r.status()>=400)problems.push(r.status()+' '+r.url());});
  await context.route('**/*',r=>{
   const rq=r.request();
   if(['GET','HEAD'].includes(rq.method())&&new URL(rq.url()).origin===app.origin)return r.continue();
   problems.push('outside request '+rq.method());return r.abort();
  });
  await page.addInitScript(observe,noCanvas);
  assert.equal((await page.goto(app.origin+'/horn-stop-studio.html')).status(),200);
  await page.waitForFunction(()=>document.querySelector('#hs-app')?.dataset.case==='guide'&&
    !!document.querySelector('#hs-station-hand'),null,poll);
  await assertWidth(page,320);
  const result=await run(page);
  assert.deepEqual(problems,[],'runtime or resource failure');
  return result;
 }finally{await context.close();}
}
async function assertWidth(p,w){
 assert.deepEqual(await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]),[w,w],
  'horizontal overflow at '+w);
}
function snap(p){
 return p.evaluate(axes=>{
  const q=id=>document.getElementById('hs-'+id),a=q('app').dataset,b=q('audio').dataset,
   r=q('receipt').dataset;
  return {caseId:a.case,station:a.station,draft:axes.map(x=>a[x]??''),
   audio:{state:b.state,scope:b.scope??'',reference:b.heardReference,draft:b.heardDraft},
   grade:{state:r.state,first:r.first??'',axes:axes.map(x=>q('grade-'+x).dataset.correct??'')}};
 },ids);
}
const counters=p=>p.evaluate(()=>{
 const q=hornStopQA;return {touch:q.touch.length,click:q.click.length,key:q.key.length,
  starts:q.starts.length,ends:q.ends.length,stops:q.stops.length,contexts:q.contexts};
});
async function native(p,id,{key='Enter',focused=true,target=44}={}){
 const l=el(p,id),before=await counters(p),n=await l.evaluate(e=>e.tagName);
 const box=await l.boundingBox();
 assert.ok(box&&box.width>=target&&box.height>=target,id+' is clipped or undersized: '+JSON.stringify(box));
 assert.ok(n==='BUTTON'||n==='INPUT',id+' is not a native control');
 await l.press(key);
 const a=await p.evaluate(v=>[hornStopQA.key.slice(v.key),hornStopQA.click.slice(v.click)],before);
 assert.deepEqual(a,[[[key==='Space'?' ':key,key,'hs-'+id]],['hs-'+id]],'trusted native activation '+id);
 if(focused)assert.equal(await l.evaluate(e=>document.activeElement===e),true,'lost keyboard focus '+id);
}
async function tapButton(p,id,options={}){
 const l=el(p,id),before=await counters(p);
 const box=await l.boundingBox();assert.ok(box&&box.width>=44&&box.height>=44,id+' undersized');
 await l.tap(options);
 const a=await p.evaluate(v=>[hornStopQA.touch.slice(v.touch),hornStopQA.click.slice(v.click)],before);
 assert.deepEqual(a,[['hs-'+id],['hs-'+id]],'trusted button touch '+id);
}
async function targets(p,station){
 const expected=ids.map(x=>'station-'+x).concat(variants[station].map(x=>'choice-'+station+'-'+x));
 await stage(p).waitFor();
 await p.waitForFunction(x=>{
  const c=document.querySelector('canvas#hs-stage');
  try{const a=JSON.parse(c.dataset.targets||'[]');return a.length===x.length&&x.every(id=>a.some(t=>t.id===id));}
  catch{return false;}
 },expected,poll);
 const data=await stage(p).evaluate(c=>{
  const b=c.getBoundingClientRect(),g=c.getContext('2d');
  let painted=0;
  for(const u of [.12,.29,.51,.72,.9])for(const v of [.12,.29,.51,.72,.9])
   if(g.getImageData(Math.floor(u*c.width),Math.floor(v*c.height),1,1).data[3]>0)painted++;
  return {w:b.width,h:b.height,data:JSON.parse(c.dataset.targets),painted};
 });
 assert.ok(data.painted>=8,'insufficient visible pixels in the 3D projection');
 assert.deepEqual(data.data.map(t=>t.id).sort(),[...expected].sort());
 for(const [i,a] of data.data.entries()){
  assert.deepEqual(Object.keys(a).sort(),['h','id','w','x','y'],'non-geometric data leaked into hit targets');
  assert.ok([a.x,a.y,a.w,a.h].every(Number.isFinite)&&a.w>=44&&a.h>=44&&a.x>=-.5&&a.y>=-.5&&
   a.x+a.w<=data.w+.5&&a.y+a.h<=data.h+.5,'clipped/undersized touch target '+JSON.stringify(a));
  for(const b of data.data.slice(0,i))
   assert.ok(a.x+a.w<=b.x+.001||b.x+b.w<=a.x+.001||a.y+a.h<=b.y+.001||b.y+b.h<=a.y+.001,
    'overlapping targets '+a.id+' '+b.id);
 }
 return data;
}
async function tapScene(p,n,near=false){
 const c=stage(p),layout=await targets(p,(await snap(p)).station);
 const t=layout.data.find(x=>x.id===n);assert.ok(t,'target not published '+n);
 const before=await counters(p),id=await c.getAttribute('id');
 await c.tap({position:{x:t.x+(near?4:t.w/2),y:t.y+t.h/2}});
 assert.deepEqual(await p.evaluate(v=>[hornStopQA.touch.slice(v.touch),hornStopQA.click.slice(v.click)],before),
  [[id],[id]],'trusted canvas action '+n);
 return t;
}
async function race(p,target){
 const c=stage(p),oldStyle=await c.getAttribute('style'),before=await snap(p);
 // Hold the already painted rectangles while CSS changes within the same
 // trusted pointer event. Script changes width only, never dispatches input.
 await c.evaluate(n=>{
  let old=null,stored=null,applied=false;
  function shrink(e){
   if(!e.isTrusted||applied)return;
   applied=true;old=n.getBoundingClientRect();stored=n.dataset.targets;
   Object.assign(n.style,{width:(old.width-35)+'px',maxWidth:'none',boxSizing:'border-box'});
   const now=n.getBoundingClientRect();
   window.hornStopQA.race={oldWidth:old.width,newWidth:now.width,
    stable:old.x===now.x&&old.y===now.y&&old.height===now.height&&stored===n.dataset.targets,
    x:e.clientX-now.x,y:e.clientY-now.y};
  }
  n.addEventListener('pointerdown',shrink,{once:true,capture:true});
 },null);
 const t=await tapScene(p,target,true),w=await p.evaluate(()=>hornStopQA.race);
 assert.ok(w?.stable&&w.oldWidth-w.newWidth>30,'did not create stale geometry '+JSON.stringify(w));
 assert.ok(w.x>=t.x&&w.x<t.x+t.w&&w.y>=t.y&&w.y<t.y+t.h,'stale pointer missed old target');
 assert.deepEqual(await snap(p),before,'stale physical canvas gesture changed a draft');
 await c.evaluate((n,s)=>{if(s===null)n.removeAttribute('style');else n.setAttribute('style',s);},oldStyle);
 await c.evaluate((n,w)=>new Promise((yes,no)=>{
  let i=0;function wait(){if(n.getBoundingClientRect().width===w)return yes();if(i++>30)return no(Error('no restored width'));requestAnimationFrame(wait);}
  wait();
 }),w.oldWidth);
 return [w.oldWidth,w.newWidth];
}


// This oracle never imports product code. The examples name the written and
// sounding notes directly. Tolerance covers Float32 rounding only.
async function readPcm(p,index,key,hand,midi){
 const proof=await p.evaluate(({index,row,hand,midi})=>{
  const read=hornStopQA.starts[index];if(!read?.pcm)return null;
  const {rate,pcm,channels,frames}=read,toSample=(ms)=>Math.round(ms*rate/1000);
  const colors={
   reference:[.16,24,60,[1]],
   open:[.145,28,60,[1,.38,.14,.05]],
   half:[.145,45,85,[1,.18,.055]],
   full:[.145,19,72,[1,.62,.38,.21,.12]]
  };
  const seq=[{color:'reference',part:row.reference,pitch:row.target}];
  if(hand)seq.push({color:hand,part:row.instrument,pitch:midi});
  const oracle=new Float64Array(toSample(row.duration));
  for(const {color,part,pitch} of seq){
   const [amp,rise,fall,harmonics]=colors[color],lo=toSample(part[0]),hi=toSample(part[1]);
   const normal=amp/Math.hypot(...harmonics),angular=2*Math.PI*440*2**((pitch-69)/12)/rate;
   for(let j=lo;j<hi;j++){
    const t=j-lo,d=angular*t;
    let y=0;for(let h=0;h<harmonics.length;h++)y+=harmonics[h]*Math.sin((h+1)*d);
    const taper=Math.max(0,Math.min(1,t/toSample(rise),(hi-1-j)/toSample(fall)));
    oracle[j]=normal*taper*y;
   }
  }
  let max=0,peak=0,nonFinite=0,silent=0,tone=0;
  for(let i=0;i<pcm.length;i++){
   if(!Number.isFinite(pcm[i]))nonFinite++;
   max=Math.max(max,Math.abs(pcm[i]-oracle[i]));
   peak=Math.max(peak,Math.abs(pcm[i]));
   if(!seq.some(({part})=>i>=toSample(part[0])&&i<toSample(part[1]))){
    if(pcm[i]===0)silent++;
   }else tone++;
  }
  // Independent Hann-windowed projections of the steady signal: match the
  // intended fundamental, not a harmonic peak or the nearby wrong semitone.
  function spectral(window,target,reach){
   const lo=toSample(window[0]+160),hi=toSample(window[1]-160),n=hi-lo;
   function amp(f){
    const w=2*Math.PI*f/rate;let sin=0,cos=0;
    for(let t=0;t<n;t++){
     const y=pcm[lo+t]*(.5-.5*Math.cos(2*Math.PI*t/(n-1)));
     sin+=y*Math.sin(w*t);cos+=y*Math.cos(w*t);
    }
    return Math.hypot(sin,cos);
   }
   const hz=m=>440*2**((m-69)/12);
   const sweep=Array.from({length:2*reach+1},(_,i)=>{
    const m=target-reach+i;
    return {m,amp:amp(hz(m))};
   }).sort((a,b)=>b.amp-a.amp);
   return {midi:sweep[0].m,dominance:sweep[0].amp/sweep[1].amp,
    ratios:[2,3,4].map(k=>amp(k*hz(target))/sweep[0].amp)};
  }
  return {rate,channels,frames,expectedFrames:oracle.length,max,peak,nonFinite,silent,tone,
   reference:spectral(row.reference,row.target,2),instrument:hand?spectral(row.instrument,midi,2):null};
 },{index,row:cases[key],hand,midi});
 assert.ok(proof,'missing actual live AudioBuffer witness');
 assert.equal(proof.rate,48000);assert.equal(proof.channels,1);assert.equal(proof.frames,proof.expectedFrames);
 assert.ok(proof.peak>.1&&proof.peak<.4);assert.equal(proof.nonFinite,0);
 assert.ok(proof.max<1.5e-7,'actual PCM does not match known pitch, envelope or window '+JSON.stringify(proof));
 assert.equal(proof.silent+proof.tone,proof.frames);
 assert.equal(proof.reference.midi,cases[key].target);
 assert.ok(proof.reference.dominance>15,'reference pitch was ambiguous');
 assert.ok(proof.reference.ratios[0]<.001);
 if(hand){
  const second={open:.38,half:.18,full:.62}[hand],third={open:.14,half:.055,full:.38}[hand];
  assert.equal(proof.instrument.midi,midi);
  assert.ok(proof.instrument.dominance>15,'instrument pitch was ambiguous');
  assert.ok(Math.abs(proof.instrument.ratios[0]-second)<.001);
  assert.ok(Math.abs(proof.instrument.ratios[1]-third)<.001);
 }else assert.equal(proof.instrument,null);
 return {case:key,hand,midi,source:index,...proof};
}
async function equalBuffers(p,one,two,caseId,{interval='all',equal=true}={}){
 const evidence=await p.evaluate(({one,two,part})=>{
  const a=hornStopQA.starts[one]?.pcm,b=hornStopQA.starts[two]?.pcm;
  if(!a||!b||a.length!==b.length)return null;
  const x=new Uint32Array(a.buffer,a.byteOffset,a.length),y=new Uint32Array(b.buffer,b.byteOffset,b.length);
  const lo=part?part[0]*48:0,hi=part?part[1]*48:a.length;
  let changes=0;for(let i=lo;i<hi;i++)if(x[i]!==y[i])changes++;
  return {count:hi-lo,changes};
 },{one,two,part:interval==='all'?null:cases[caseId][interval]});
 assert.ok(evidence&&evidence.count>0);
 if(equal)assert.equal(evidence.changes,0,'supposedly identical pinned samples differ');
 else assert.ok(evidence.changes>evidence.count/2,'the choice did not alter the sound window');
 return evidence;
}
async function blank(p,which,audioState='idle'){
 const s=await snap(p);
 assert.equal(s.caseId,which);assert.deepEqual(s.draft,emptyDraft);
 assert.deepEqual(s.grade,{state:'idle',first:'',axes:emptyDraft});
 assert.equal(s.audio.reference,'0');assert.equal(s.audio.draft,'0');assert.equal(s.audio.state,audioState);
 for(const id of ['assess','play-draft','stop'])assert.ok(await el(p,id).isDisabled(),id+' enabled at blank draft');
 assert.ok(await el(p,'play-reference').isEnabled(),'reference unavailable on entry');
 assert.ok(await el(p,'result').isHidden(),'blank room revealed a result');
}
const activation=(mode,area)=>mode==='canvas'?(area==='board'?tapScene:tapButton):native;
async function station(p,mode,axis){
 const before=await snap(p);
 if(before.station===axis)return;
 await activation(mode,'board')(p,'station-'+axis);
 const after=await snap(p);
 assert.equal(after.station,axis);
 assert.deepEqual(after.draft,before.draft,'station browse wrote one of the graded choices');
 assert.deepEqual(after.grade,before.grade,'station browse graded or reset a choice');
}
async function choose(p,mode,axis,value){
 const index=ids.indexOf(axis);assert.ok(index>=0);
 await station(p,mode,axis);
 const before=await snap(p);
 await activation(mode,'board')(p,'choice-'+axis+'-'+value,true);
 const now=await snap(p);
 assert.deepEqual(now.draft,before.draft.map((x,i)=>i===index?value:x),'write changed a different station');
 if(before.draft[index]!==value)
  assert.deepEqual(now.grade,{state:'idle',first:before.grade.first,axes:emptyDraft},'draft edit retained an old grade');
}
async function write(p,mode,row){
 for(const [i,axis] of ids.entries())if(row[i]!==undefined)await choose(p,mode,axis,row[i]);
}
async function assess(p,mode,state,axes,first=state){
 const before=await snap(p),counts=await counters(p);
 await activation(mode)(p,'assess',{focused:false});
 const now=await snap(p);
 assert.deepEqual(now.grade,{state,first,axes:axes.map(x=>x?'1':'0')});
 assert.deepEqual(now.draft,before.draft,'assess rewrote the active draft');
 assert.equal((await counters(p)).starts,counts.starts,'assess autoplayed');
}
async function begin(p,mode,scope){
 const before=await snap(p),counts=await counters(p);
 await activation(mode)(p,'play-'+scope,{focused:false});
 await p.waitForFunction(n=>hornStopQA.starts.length>n,counts.starts,poll);
 const now=await snap(p),fresh=await counters(p);
 assert.equal(fresh.starts,counts.starts+1,'trusted play did not schedule exactly one buffer');
 assert.deepEqual([now.audio.state,now.audio.scope],['playing',scope]);
 assert.deepEqual(now.grade,before.grade,'playback auto-assessed');
 return counts.starts;
}
async function complete(p,id,scope){
 await p.waitForFunction(({id,scope})=>
  hornStopQA.ends.some(x=>x.id===id&&x.trusted)&&document.querySelector('#hs-audio').dataset.state==='ended'&&
  document.querySelector('#hs-audio').dataset.scope===scope,{id,scope},poll);
 const a=(await snap(p)).audio;assert.equal(a[scope],'1');
 const received=await p.evaluate(id=>hornStopQA.ends.filter(x=>x.id===id),id);
 assert.equal(received.length,1);assert.equal(received[0].state,'running');
 assert.ok(await el(p,'stop').isDisabled(),'natural end left Stop enabled');
}
async function stopped(p,id,why,{reference=null}={}){
 await p.waitForFunction(id=>hornStopQA.stops.includes(id),id,poll);
 const a=(await snap(p)).audio;
 assert.equal(a.draft,'0',why+' credited an interrupted draft');
 if(reference!==null)assert.equal(a.reference,reference,why+' incorrect independent reference receipt');
}

async function tabletopPatch(p,axis){
 const regions={hand:[.13,.38,.13,.13],finger:[.44,.36,.105,.17],prediction:[.74,.35,.11,.17]};
 return stage(p).evaluate((c,[x,y,w,h])=>{
  const a=c.getContext('2d').getImageData(Math.floor(x*c.width),Math.floor(y*c.height),
   Math.floor(w*c.width),Math.floor(h*c.height)).data;
  return Array.from(a);
 },regions[axis]);
}
async function canvasFlow(p){
 const q=await counters(p);
 assert.equal(q.contexts+q.starts,0,'entry initialized audio without a gesture');
 await blank(p,'guide');
 assert.ok(await el(p,'fallback').isHidden());
 const mode='canvas',raw=[],firstLayout=await targets(p,'hand');
 const raceWidths=await race(p,'choice-hand-open');
 let index=await begin(p,mode,'reference');
 await station(p,mode,'finger');await complete(p,index,'reference');
 assert.equal((await snap(p)).audio.draft,'0','reference borrowed draft credit');
 raw.push(await readPcm(p,index,'guide',null,null));

 await write(p,mode,['open','written',undefined]);
 assert.ok(await el(p,'assess').isDisabled(),'blank pitch prediction allowed grading');
 assert.ok(await el(p,'result').isHidden(),'unsubmitted pitch prediction leaked the answer');
 assert.ok(await el(p,'play-draft').isEnabled(),'compensated draft preview unnecessarily requires a prediction');
 await choose(p,mode,'prediction','match');
 await assess(p,mode,'retry',[false,true,true]);
 index=await begin(p,mode,'draft');
 await choose(p,mode,'hand','full');await stopped(p,index,'changing the bell hand');
 const openId=index;
 raw.push(await readPcm(p,openId,'guide','open',60));

 await choose(p,mode,'prediction','above');
 await assess(p,mode,'retry',[true,false,true]);
 index=await begin(p,mode,'draft');await tapButton(p,'stop');await stopped(p,index,'manual stop');
 raw.push(await readPcm(p,index,'guide','full',61));
 await choose(p,mode,'finger','higher');
 await assess(p,mode,'retry',[true,false,true]);
 index=await begin(p,mode,'draft');await tapButton(p,'stop');await stopped(p,index,'wrong way twice');
 raw.push(await readPcm(p,index,'guide','full',62));

 await choose(p,mode,'finger','lower');
 await assess(p,mode,'retry',[true,true,false]);
 index=await begin(p,mode,'draft');
 const before=(await counters(p)).stops;
 await station(p,mode,'hand');
 assert.equal((await counters(p)).stops,before,'browsing the same draft cut its audio');
 assert.deepEqual((await snap(p)).draft,['full','lower','above']);
 await station(p,mode,'prediction');
 const markerBefore=await tabletopPatch(p,'prediction');
 await choose(p,mode,'prediction','match');
 assert.notDeepEqual(await tabletopPatch(p,'prediction'),markerBefore,'only the text changed: forecast marker did not move');
 assert.equal((await counters(p)).stops,before,'amending a prediction changed a still-owned sound');
 await complete(p,index,'draft');
 const falsePrediction=index;
 const fullProof=await readPcm(p,index,'guide','full',60);raw.push(fullProof);
 const sameReference=await equalBuffers(p,openId,falsePrediction,'guide',{interval:'reference'});
 const colorChanges=await equalBuffers(p,openId,falsePrediction,'guide',{interval:'instrument',equal:false});
 assert.equal(raw[1].instrument.midi,fullProof.instrument.midi,'timbre turned into a fake pitch result');
 assert.ok(fullProof.instrument.ratios[0]-raw[1].instrument.ratios[0]>.2);

 await assess(p,mode,'pass',[true,true,true],'retry');
 index=await begin(p,mode,'draft');
 const n=(await counters(p)).starts;
 await tapButton(p,'transfer');
 await stopped(p,index,'switching case',{reference:'0'});
 assert.equal((await counters(p)).starts,n,'switching cases autoplayed');
 raw.push(await readPcm(p,index,'guide','full',60));
 const predictionAudio=await equalBuffers(p,falsePrediction,index,'guide');

 await blank(p,'transfer','stopped');
 await write(p,mode,['half','written','below']);
 await assess(p,mode,'retry',[true,false,true]);
 index=await begin(p,mode,'draft');await tapButton(p,'stop');await stopped(p,index,'transfer wrong pitch stop');
 raw.push(await readPcm(p,index,'transfer','half',64));
 await choose(p,mode,'finger','lower');
 await assess(p,mode,'retry',[true,false,true]);
 index=await begin(p,mode,'draft');await tapButton(p,'stop');await stopped(p,index,'reusing the guide direction');
 raw.push(await readPcm(p,index,'transfer','half',63));

 await station(p,mode,'hand');
 const bellBefore=await tabletopPatch(p,'hand');
 await choose(p,mode,'hand','open');
 assert.notDeepEqual(await tabletopPatch(p,'hand'),bellBefore,'only the text changed: bell opening did not move');
 await choose(p,mode,'hand','half');
 await station(p,mode,'finger');
 const elevatorBefore=await tabletopPatch(p,'finger');
 await choose(p,mode,'finger','higher');
 assert.notDeepEqual(await tabletopPatch(p,'finger'),elevatorBefore,'only the text changed: fingered-pitch elevator did not move');
 await choose(p,mode,'prediction','match');
 await assess(p,mode,'pass',[true,true,true],'retry');
 await p.setViewportSize({width:365,height:760});await assertWidth(p,365);
 const nextLayout=await targets(p,'prediction');
 assert.ok(nextLayout.w>firstLayout.w,'canvas did not resize at a larger viewport');
 await station(p,mode,'finger');
 assert.deepEqual((await snap(p)).draft,goodTransfer,'resized station activation changed the draft');
 await p.setViewportSize({width:320,height:760});await assertWidth(p,320);
 index=await begin(p,mode,'draft');await complete(p,index,'draft');
 raw.push(await readPcm(p,index,'transfer','half',65));
 await tapButton(p,'guide');
 const returned=await snap(p);
 assert.deepEqual(returned.draft,goodGuide,'the separate visit lost the guide draft');
 assert.equal(returned.grade.first,'retry','case roundtrip overwrote first attempt');
 assert.equal(returned.audio.draft,'0','return mixed up listening receipts');
 assert.equal(returned.audio.reference,'0');
 assert.equal(await el(p,'transfer').getAttribute('aria-pressed'),'false');

 const counts=await counters(p);
 return {viewport:320,raceWidths,staleWriteRejected:true,trustedTouches:counts.touch,nativeAudioStarts:counts.starts,
  independentFoils:['open-in-tune-wrong-color','full-uncompensated-sharp','full-opposite-sharper','tuned-wrong-prediction','half-uncompensated-flat','half-reusing-guide-direction-flatter'],
  stationBrowsePreservesNaturalEnd:true,predictionEditPreservesNaturalEnd:true,projectionChanges:true,separateCaseFirstReceipt:true,
  sameReference,colorChanges,predictionAudio,
  raw,checkedSamples:raw.reduce((n,x)=>n+x.frames,0),maxPcmResidual:Math.max(...raw.map(x=>x.max))};
}
async function keyboardFlow(p){
 const mode='native';await blank(p,'guide');
 assert.ok(await stage(p).isHidden());assert.ok(await el(p,'fallback').isVisible());
 await native(p,'transfer',{focused:false});await blank(p,'transfer');
 assert.ok(await el(p,'hint').isHidden(),'transfer leaked a guide hint');
 await write(p,mode,goodTransfer);
 const v=await el(p,'choice-prediction-match').evaluate(n=>({active:document.activeElement===n,outline:getComputedStyle(n).outlineStyle}));
 assert.ok(v.active&&v.outline!=='none','keyboard control has no visible focus');
 await assess(p,mode,'pass',[true,true,true]);
 let id=await begin(p,mode,'draft');await native(p,'mute',{key:'Space',target:1});
 await stopped(p,id,'muting',{reference:'0'});
 const n=(await counters(p)).starts;
 if(await el(p,'play-draft').isEnabled())await native(p,'play-draft',{focused:false});
 assert.equal((await counters(p)).starts,n,'muted play still scheduled a buffer');
 await native(p,'mute',{key:'Space',target:1});
 id=await begin(p,mode,'draft');await complete(p,id,'draft');
 const raw=await readPcm(p,id,'transfer','half',65);
 await native(p,'reset',{focused:false});await blank(p,'transfer');
 const counts=await counters(p);
 return {viewport:320,canvasAbsent:true,trustedKeys:counts.key,resetClearsFirstAndListening:true,mutedPlaySilent:true,
  raw,checkedSamples:raw.frames,maxPcmResidual:raw.max};
}
(async()=>{
 const app=await serve();let browser;
 try{
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   args:engine==='chromium'?['--no-sandbox']:[]});
  const display=await open(browser,app,false,canvasFlow),keyboard=await open(browser,app,true,keyboardFlow);
  console.log(JSON.stringify({engine,version:browser.version(),built,display,keyboard,physical:false,
   limitation:'Authored 48 kHz PCM and trusted input in Linux browsers, not instrument, hearing, human technique, or iPhone/Safari evidence.'}));
 }finally{try{await browser?.close();}finally{await app.close();}}
})().catch(e=>{console.error(e);process.exitCode=1;});
