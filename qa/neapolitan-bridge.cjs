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
const ids=['structure','seat','path'];
const variants={structure:['flat-major','diatonic'],seat:['third','root'],path:['direct','six-four','held']};
const basis={guide:[0,480,1200,1680,2160,2880],transfer:[0,520,1220,1660,2220,3040]};
const el=(p,id)=>p.locator('#nb-'+id);
const stage=p=>p.locator('canvas#nb-stage,#nb-stage canvas');
const poll={polling:20,timeout:6500};
const emptyDraft=['','',''];
const goodGuide=['flat-major','third','direct'],goodTransfer=['flat-major','third','six-four'];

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
 const q=window.neapolitanQA={touch:[],click:[],key:[],starts:[],stops:[],ends:[],contexts:0,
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
  assert.equal((await page.goto(app.origin+'/neapolitan-bridge.html')).status(),200);
  await page.waitForFunction(()=>document.querySelector('#nb-app')?.dataset.case==='guide'&&
    !!document.querySelector('#nb-station-structure'),null,poll);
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
  const q=id=>document.getElementById('nb-'+id),a=q('app').dataset,b=q('audio').dataset,
   r=q('receipt').dataset;
  return {caseId:a.case,station:a.station,draft:axes.map(x=>a[x]??''),
   audio:{state:b.state,scope:b.scope??'',heard:b.heard,mix:b.heardMix,upper:b.heardUpper},
   grade:{state:r.state,first:r.first??'',axes:axes.map(x=>q('grade-'+x).dataset.correct??'')}};
 },ids);
}
const counters=p=>p.evaluate(()=>{
 const q=neapolitanQA;return {touch:q.touch.length,click:q.click.length,key:q.key.length,
  starts:q.starts.length,ends:q.ends.length,stops:q.stops.length,contexts:q.contexts};
});
async function native(p,id,{key='Enter',focused=true,target=44}={}){
 const l=el(p,id),before=await counters(p),n=await l.evaluate(e=>e.tagName);
 const box=await l.boundingBox();
 assert.ok(box&&box.width>=target&&box.height>=target,id+' is clipped or undersized: '+JSON.stringify(box));
 assert.ok(n==='BUTTON'||n==='INPUT',id+' is not a native control');
 await l.press(key);
 const a=await p.evaluate(v=>[neapolitanQA.key.slice(v.key),neapolitanQA.click.slice(v.click)],before);
 assert.deepEqual(a,[[[key==='Space'?' ':key,key,'nb-'+id]],['nb-'+id]],'trusted native activation '+id);
 if(focused)assert.equal(await l.evaluate(e=>document.activeElement===e),true,'lost keyboard focus '+id);
}
async function tapButton(p,id,options={}){
 const l=el(p,id),before=await counters(p);
 const box=await l.boundingBox();assert.ok(box&&box.width>=44&&box.height>=44,id+' undersized');
 await l.tap(options);
 const a=await p.evaluate(v=>[neapolitanQA.touch.slice(v.touch),neapolitanQA.click.slice(v.click)],before);
 assert.deepEqual(a,[['nb-'+id],['nb-'+id]],'trusted button touch '+id);
}
async function targets(p,station){
 const expected=ids.map(x=>'station-'+x).concat(variants[station].map(x=>'choice-'+station+'-'+x));
 await stage(p).waitFor();
 await p.waitForFunction(x=>{
  const c=document.querySelector('canvas#nb-stage,#nb-stage canvas');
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
 assert.deepEqual(await p.evaluate(v=>[neapolitanQA.touch.slice(v.touch),neapolitanQA.click.slice(v.click)],before),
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
   window.neapolitanQA.race={oldWidth:old.width,newWidth:now.width,
    stable:old.x===now.x&&old.y===now.y&&old.height===now.height&&stored===n.dataset.targets,
    x:e.clientX-now.x,y:e.clientY-now.y};
  }
  n.addEventListener('pointerdown',shrink,{once:true,capture:true});
 },null);
 const t=await tapScene(p,target,true),w=await p.evaluate(()=>neapolitanQA.race);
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

function expectedNotes(caseId,{natural=false,root=false,path='direct'}={}){
 if(caseId==='guide'){
  const tonic=[48,55,63,72],dominant=[43,55,62,71];
  const middle=[root?(natural?38:37):41,56,65,natural?74:73];
  return [tonic,middle,path==='six-four'?[43,55,63,72]:
   path==='held'?[43,55,62,middle[3]]:dominant,dominant,tonic];
 }
 const tonic=[45,52,60,69],dominant=[40,52,59,68];
 const middle=[root?(natural?47:46):38,53,62,natural?71:70];
 return [tonic,middle,path==='six-four'?[40,52,60,69]:
  path==='held'?[40,52,59,middle[3]]:dominant,dominant,tonic];
}
async function trace(p,matrix){
 const voices=['bass','tenor','alto','soprano'];
 const stages=await el(p,'trace').locator('li[data-stage]').evaluateAll((nodes,voices)=>
  nodes.map(x=>({id:x.dataset.stage,midi:voices.map(v=>Number(x.querySelector('[data-voice="'+v+'"]')?.dataset.midi))})),voices);
 assert.deepEqual(stages.map(x=>x.id),['opening','arrangement','approach','dominant','tonic'],'voice evidence stage labels');
 assert.deepEqual(stages.map(x=>x.midi),matrix,'written evidence is not the authored draft');
}
async function pcm(p,index,caseId,scope,matrix){
 const proof=await p.evaluate(({index,edges,scope,matrix})=>{
  const read=neapolitanQA.starts[index];
  if(!read||!read.pcm)return null;
  const {rate,pcm,channels,frames}=read;
  const a=[.108,.086,.087,.105],attack=Math.round(rate*.012),release=Math.round(rate*.042);
  const wanted=Math.round(edges.at(-1)*rate/1000),oracle=new Float64Array(wanted);
  let events=0;
  const frame=ms=>Math.round(ms*rate/1000);
  for(const part of scope==='upper'?[3]:[0,1,2,3]){
   for(let l=0,r;l<matrix.length;l=r){
    const mid=matrix[l][part];r=l+1;
    while(r<matrix.length&&matrix[r][part]===mid)r++;
    const start=frame(edges[l]),last=frame(edges[r])-1;
    const angular=(440*2**((mid-69)/12))*2*Math.PI/rate;
    for(let j=start;j<=last;j++){
     const phase=(j-start)*angular;
     const window=Math.min(1,(j-start)/attack,(last-j)/release);
     oracle[j]+=a[part]*window*(Math.sin(phase)+.19*Math.sin(2*phase)+.075*Math.sin(3*phase));
    }
    events++;
   }
  }
  let peak=0,max=0,nonFinite=0,at=-1;
  for(let i=0;i<pcm.length;i++){
   if(!Number.isFinite(pcm[i]))nonFinite++;
   const residual=Math.abs(pcm[i]-oracle[i]);
   if(residual>max){max=residual;at=i;}
   peak=Math.max(peak,Math.abs(pcm[i]));
  }
  return {frames,wanted,rate,channels,max,at,nonFinite,peak,events};
 },{index,edges:basis[caseId],scope,matrix});
 assert.ok(proof,caseId+' preview did not schedule a native AudioBuffer');
 assert.equal(proof.rate,48000);assert.equal(proof.channels,1);assert.equal(proof.frames,proof.wanted);
 assert.equal(proof.nonFinite,0);assert.ok(proof.peak>.06&&proof.peak<.8);
 assert.ok(proof.max<1.5e-7,'raw actual PCM disagrees with the independent authored score '+JSON.stringify(proof));
 return {case:caseId,scope,...proof};
}
async function inspectBlank(p,caseId){
 const s=await snap(p);
 assert.equal(s.caseId,caseId);assert.deepEqual(s.draft,emptyDraft);
 assert.deepEqual(s.grade,{state:'idle',first:'',axes:emptyDraft});
 assert.equal(s.audio.heard,'0');
 for(const id of ['assess','play-mix','play-upper','stop'])assert.ok(await el(p,id).isDisabled(),id+' exposed with a blank draft');
 assert.ok(await el(p,'trace').isHidden(),'focused truth leaking in blank draft');
}
async function settings(p,mode,values){
 for(const [i,axis] of ids.entries())if(values[i]!==undefined)await choose(p,mode,axis,values[i]);
}
async function choose(p,mode,axis,value){
 const before=await snap(p),i=ids.indexOf(axis);assert.ok(i>=0);
 const use=(n,near)=>mode==='canvas'?tapScene(p,n,near):native(p,n);
 if(before.station!==axis){
  await use('station-'+axis);
  const selected=await snap(p);
  assert.equal(selected.station,axis);assert.deepEqual(selected.draft,before.draft,'station navigation wrote a response');
  assert.deepEqual(selected.grade,before.grade,'station navigation scored or reset a response');
 }
 await use('choice-'+axis+'-'+value,true);
 const now=await snap(p);
 assert.deepEqual(now.draft,before.draft.map((x,j)=>j===i?value:x),'write affected another station');
 if(before.draft[i]!==value){
  assert.deepEqual(now.grade,{state:'idle',first:before.grade.first,axes:emptyDraft},'edit retained stale grade');
  assert.equal(now.audio.heard,'0','edit retained stale listening receipt');
 }
}
async function grade(p,mode,state,axes,first=state){
 const before=await snap(p),count=await counters(p);
 const a=mode==='canvas'?tapButton:native;
 await a(p,'assess',{focused:false});
 const now=await snap(p);
 assert.deepEqual(now.grade,{state,first,axes:axes.map(x=>x?'1':'0')});
 assert.deepEqual(now.draft,before.draft,'assessment changed self-authored draft');
 assert.equal((await counters(p)).starts,count.starts,'assessment autoplayed');
}
async function begin(p,mode,scope){
 const s=await snap(p),q=await counters(p);
 const a=mode==='canvas'?tapButton:native;
 await a(p,'play-'+scope,{focused:false});
 await p.waitForFunction(n=>neapolitanQA.starts.length>n,q.starts,poll);
 const after=await snap(p),r=await counters(p);
 assert.equal(r.starts,q.starts+1,'gesture did not schedule exactly one native buffer');
 assert.deepEqual([after.audio.state,after.audio.scope],['playing',scope]);
 assert.deepEqual(after.grade,s.grade,'audio accidentally submitted the draft');
 return q.starts;
}
async function complete(p,id,scope){
 await p.waitForFunction(({id,scope})=>
  neapolitanQA.ends.some(x=>x.id===id&&x.trusted)&&document.querySelector('#nb-audio').dataset.state==='ended'&&
  document.querySelector('#nb-audio').dataset.scope===scope,{id,scope},poll);
 const a=(await snap(p)).audio;
 assert.equal(a[scope],'1','complete source did not set dedicated receipt');
 assert.equal(a.heard,'1');
 const received=await p.evaluate(id=>neapolitanQA.ends.filter(x=>x.id===id),id);
 assert.equal(received.length,1);assert.equal(received[0].state,'running');
 assert.ok(await el(p,'stop').isDisabled(),'ended source left Stop active');
}
async function stopped(p,id,why){
 await p.waitForFunction(id=>neapolitanQA.stops.includes(id),id,poll);
 assert.equal((await snap(p)).audio.heard,'0',why+' granted a new receipt');
}
async function canvasFlow(p){
 const initial=await counters(p);assert.equal(initial.contexts+initial.starts,0,'fresh room initialized audio');
 await inspectBlank(p,'guide');
 assert.ok(await el(p,'fallback').isHidden());
 const mode='canvas',firstTarget=await targets(p,'structure');
 const raceWidths=await race(p,'choice-structure-diatonic');
 await settings(p,mode,['diatonic','third','direct']);
 let notes=expectedNotes('guide',{natural:true}),raw=[];
 await trace(p,notes);await grade(p,mode,'retry',[false,true,true]);
 let id=await begin(p,mode,'mix');
 await choose(p,mode,'structure','flat-major');await stopped(p,id,'editing');
 raw.push(await pcm(p,id,'guide','mix',notes));

 await choose(p,mode,'seat','root');
 notes=expectedNotes('guide',{root:true});
 await trace(p,notes);await grade(p,mode,'retry',[true,false,true]);
 id=await begin(p,mode,'mix');await tapButton(p,'stop');await stopped(p,id,'manual stop');
 raw.push(await pcm(p,id,'guide','mix',notes));

 await settings(p,mode,[undefined,'third','held']);
 notes=expectedNotes('guide',{path:'held'});
 await trace(p,notes);await grade(p,mode,'retry',[true,true,false]);
 id=await begin(p,mode,'upper');
 const stationAudio=await counters(p);await tapScene(p,'station-structure');
 assert.deepEqual((await snap(p)).draft,['flat-major','third','held'],'browse while listening changed the notes');
 assert.equal((await counters(p)).stops,stationAudio.stops,'station navigation canceled a still-owned source');
 await complete(p,id,'upper');
 raw.push(await pcm(p,id,'guide','upper',notes));

 await tapScene(p,'station-path');
 const paintBefore=await stage(p).evaluate(c=>c.toDataURL());
 await choose(p,mode,'path','direct');
 assert.notEqual(await stage(p).evaluate(c=>c.toDataURL()),paintBefore,'held vs direct did not change the projection');
 notes=expectedNotes('guide');
 await trace(p,notes);await grade(p,mode,'pass',[true,true,true],'retry');
 const widened=360;
 await p.setViewportSize({width:widened,height:760});await assertWidth(p,widened);
 const wide=await targets(p,'path');assert.ok(wide.w>firstTarget.w,'projection did not resize');
 await tapScene(p,'station-seat');
 assert.deepEqual((await snap(p)).draft,goodGuide,'resized station target changed content');
 await p.setViewportSize({width:320,height:760});await assertWidth(p,320);

 id=await begin(p,mode,'mix');
 const prev=(await counters(p)).starts;
 await tapButton(p,'transfer');await stopped(p,id,'switching case');
 assert.equal((await counters(p)).starts,prev,'case transition autoplays');
 raw.push(await pcm(p,id,'guide','mix',notes));

 await inspectBlank(p,'transfer');
 await settings(p,mode,goodGuide);
 notes=expectedNotes('transfer');
 await trace(p,notes);await grade(p,mode,'retry',[true,true,false]);
 id=await begin(p,mode,'upper');await tapButton(p,'stop');await stopped(p,id,'transfer stop');
 raw.push(await pcm(p,id,'transfer','upper',notes));

 await choose(p,mode,'path','six-four');
 notes=expectedNotes('transfer',{path:'six-four'});
 await trace(p,notes);await grade(p,mode,'pass',[true,true,true],'retry');
 id=await begin(p,mode,'mix');await complete(p,id,'mix');
 raw.push(await pcm(p,id,'transfer','mix',notes));
 const beforeBack=(await counters(p)).starts;
 await tapButton(p,'guide');
 const guide=await snap(p);
 assert.deepEqual(guide.draft,goodGuide,'revisit lost prior independent draft');
 assert.equal(guide.grade.first,'retry','revisit overwrote historical first attempt');
 assert.equal(guide.audio.heard,'0','case return retained audio completion');
 assert.equal((await counters(p)).starts,beforeBack,'case return autoplays');
 assert.equal(await el(p,'transfer').getAttribute('aria-pressed'),'false');
 const c=await counters(p);
 return {viewport:320,raceWidths,staleWriteRejected:true,trustedTouches:c.touch,nativeAudioStarts:c.starts,
  independentFoils:['same-bass-wrong-spelling','same-triad-wrong-bass','held-upper-same-final-dominant-and-tonic','direct-is-not-cadential-route'],
  checkedSamples:raw.reduce((m,x)=>m+x.frames,0),maxPcmResidual:Math.max(...raw.map(x=>x.max)),
  raw,browseWhilePlayingPreservesReceipt:true,projectionRespondsToRoute:true,oneCaseDoesNotCreditOther:true,firstAttemptPreserved:true,engine};
}
async function fallbackFlow(p){
 const mode='native';await inspectBlank(p,'guide');
 assert.ok(await stage(p).isHidden());
 assert.ok(await el(p,'fallback').isVisible());
 await native(p,'transfer',{focused:false});await inspectBlank(p,'transfer');
 await settings(p,mode,goodTransfer);
 const v=await el(p,'choice-path-six-four').evaluate(e=>({
  active:document.activeElement===e,outline:getComputedStyle(e).outlineStyle
 }));
 assert.ok(v.active&&v.outline!=='none','no visible keyboard focus on choice');
 await grade(p,mode,'pass',[true,true,true]);
 const notes=expectedNotes('transfer',{path:'six-four'});await trace(p,notes);
 let source=await begin(p,mode,'upper');
 await native(p,'mute',{key:'Space',target:1});
 await stopped(p,source,'mute');
 const n=(await counters(p)).starts;
 if(await el(p,'play-upper').isEnabled())await native(p,'play-upper',{focused:false});
 assert.equal((await counters(p)).starts,n,'muted play generated audio');
 await native(p,'mute',{key:'Space',target:1});
 source=await begin(p,mode,'upper');await complete(p,source,'upper');
 const raw=await pcm(p,source,'transfer','upper',notes);
 await native(p,'reset',{focused:false});await inspectBlank(p,'transfer');
 const c=await counters(p);
 return {viewport:320,canvasAbsent:true,physicalKeyboardScope:'trusted browser events',nativeKeys:c.key,
  resetClearsFirstAndListening:true,mutedPlaySilent:true,checkedSamples:raw.frames,maxPcmResidual:raw.max,raw,engine};
}

(async()=>{
 const app=await serve();let browser;
 try{
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   args:engine==='chromium'?['--no-sandbox']:[]});
  const display=await open(browser,app,false,canvasFlow),keyboard=await open(browser,app,true,fallbackFlow);
  console.log(JSON.stringify({engine,version:browser.version(),built,display,keyboard,
   physical:false,limitation:'Software fixture only: composed scores, authored synthesis, trusted browser gestures, no device or learner evidence.'}));
 }finally{try{await browser?.close();}finally{await app.close();}}
})().catch(e=>{console.error(e);process.exitCode=1;});
