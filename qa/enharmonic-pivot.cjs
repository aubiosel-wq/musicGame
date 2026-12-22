'use strict';
// Independent native-browser witness: no imports from the model, score or renderer.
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
const axes=['spelling','path','confirmation'];
const offers={spelling:['augmented-sixth','dominant-seventh'],path:['stay','turn'],
 confirmation:['local-cadence','new-cadence','arrival-only']};
const correct=['dominant-seventh','turn','new-cadence'];
const blank=['','',''], poll={polling:20,timeout:8500};
const el=(page,id)=>page.locator('#ep-'+id);
const stage=page=>page.locator('canvas#ep-stage,#ep-stage canvas');
// Fixed guide score transcribed from the independent SATB witness. Transfer is +2.
const pivot=[44,51,60,66], newTonic=[37,56,61,65];
const routes={stay:[[43,51,60,67],[43,50,59,67],[48,51,60,67]],
 turn:[newTonic,newTonic,newTonic]};
const coda={'local-cadence':[[41,50,56,65],[43,55,59,65],[48,55,60,63]],
 'new-cadence':[[42,58,63,66],[44,56,60,66],newTonic],
 'arrival-only':[null,null,null]};
const edges={guide:[0,640,1060,1440,1960,2380,2800,3480],transfer:[0,720,1180,1560,2120,2580,3040,3800]};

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
 const log=window.pivotQA={touch:[],click:[],keys:[],contexts:0,starts:[],stops:[],ends:[]};
 if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
 const id=e=>(e.target.closest('button,input')||e.target).id;
 document.addEventListener('pointerdown',e=>{
  if(e.isTrusted&&e.pointerType==='touch')log.touch.push(id(e));
 },true);
 document.addEventListener('click',e=>{if(e.isTrusted)log.click.push(id(e));},true);
 document.addEventListener('keydown',e=>{if(e.isTrusted)log.keys.push([e.key,e.code,id(e)]);},true);
 for(const key of ['AudioContext','webkitAudioContext']){
  const Native=window[key];
  if(Native)window[key]=class extends Native{constructor(...args){super(...args);log.contexts++;}};
 }
 const proto=AudioBufferSourceNode.prototype,{start,stop}=proto,records=new WeakMap();
 proto.start=function(...args){
  const result=start.apply(this,args),buffer=this.buffer,id=log.starts.length;
  records.set(this,id);
  log.starts.push({id,args,frames:buffer?.length??0,rate:buffer?.sampleRate??0,
   channels:buffer?.numberOfChannels??0,context:this.context,pcm:buffer?.getChannelData(0).slice()??null});
  this.addEventListener('ended',e=>log.ends.push({id,trusted:e.isTrusted,state:this.context.state}),{once:true});
  return result;
 };
 proto.stop=function(...args){
  const result=stop.apply(this,args);
  if(records.has(this))log.stops.push(records.get(this));
  return result;
 };
}
const counters=page=>page.evaluate(()=>{
 const a=pivotQA;return {touch:a.touch.length,click:a.click.length,keys:a.keys.length,
  starts:a.starts.length,stops:a.stops.length,contexts:a.contexts};
});
async function flow(browser,app,noCanvas,work){
 const context=await browser.newContext({viewport:{width:320,height:760},hasTouch:!noCanvas,
  reducedMotion:'reduce',serviceWorkers:'block'});
 try{
  const page=await context.newPage(),faults=[];
  page.setDefaultTimeout(6500);
  page.on('pageerror',e=>faults.push(e.message));
  page.on('console',m=>{if(m.type()==='error')faults.push('console: '+m.text());});
  page.on('response',r=>{if(r.status()>=400)faults.push(r.status()+' '+r.url());});
  await context.route('**/*',r=>{
   const req=r.request();
   if(['GET','HEAD'].includes(req.method())&&new URL(req.url()).origin===app.origin)return r.continue();
   faults.push('outside request '+req.method());return r.abort();
  });
  await page.addInitScript(observe,noCanvas);
  assert.equal((await page.goto(app.origin+'/enharmonic-pivot.html')).status(),200);
  await page.waitForFunction(()=>document.querySelector('#ep-app')?.dataset.case==='guide'
   && document.querySelector('#ep-choice-spelling-dominant-seventh'),null,poll);
  await width(page,320);
  assert.equal(await el(page,'fallback').isVisible(),noCanvas);
  assert.equal(await stage(page).isVisible(),!noCanvas);
  const result=await work(page);
  assert.deepEqual(faults,[],'page faults or missing assets');
  return result;
 }finally{await context.close();}
}
async function width(page,w){
 assert.deepEqual(await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]),[w,w],
  'horizontal overflow at '+w);
}
async function state(page){
 return page.evaluate(axes=>{
  const $=id=>document.getElementById('ep-'+id),app=$('app').dataset,
   r=$('receipt').dataset,a=$('audio').dataset;
  return {caseId:app.case,station:app.station,draft:axes.map(k=>app[k]??''),
   grade:{state:r.state,first:r.first??'',axes:axes.map(k=>$('grade-'+k).dataset.correct??'')},
   audio:{state:a.state,scope:a.scope??'',pivot:a.heardPivot,draft:a.heardDraft}};
 },axes);
}
async function native(page,mode,name,{focused=true,min=44,key='Enter'}={}){
 const n=el(page,name),size=await n.boundingBox(),before=await counters(page),id='ep-'+name;
 assert.ok(size&&size.width>=min&&size.height>=min,name+' is clipped/undersized');
 const type=await n.evaluate(e=>e.tagName);
 assert.ok(type==='BUTTON'||type==='INPUT');
 if(mode==='canvas'){
  await n.tap();
  const actual=await page.evaluate(v=>[pivotQA.touch.slice(v.touch),pivotQA.click.slice(v.click)],before);
  assert.deepEqual(actual,[[id],[id]],'trusted touch '+name);
 }else{
  await n.press(key);
  const actual=await page.evaluate(v=>[pivotQA.keys.slice(v.keys),pivotQA.click.slice(v.click)],before);
  assert.deepEqual(actual,[[[key==='Space'?' ':key,key,id]],[id]],'trusted keyboard '+name);
  if(focused)assert.ok(await n.evaluate(e=>e===document.activeElement),'keyboard lost focus at '+name);
 }
}
async function geometry(page,station){
 const expected=axes.map(v=>'station-'+v).concat(offers[station].map(v=>'choice-'+station+'-'+v));
 await page.waitForFunction(expected=>{
  const c=document.querySelector('canvas#ep-stage,#ep-stage canvas');
  try{const a=JSON.parse(c.dataset.targets||'[]');return a.length===expected.length&&
    expected.every(id=>a.some(t=>t.id===id));}catch{return false;}
 },expected,poll);
 const frame=await stage(page).evaluate(c=>{
  const b=c.getBoundingClientRect(),g=c.getContext('2d');
  let painted=0;
  for(const x of [.12,.29,.51,.72,.9])for(const y of [.12,.29,.51,.72,.9])
   if(g.getImageData(Math.floor(x*c.width),Math.floor(y*c.height),1,1).data[3]>0)painted++;
  return {w:b.width,h:b.height,data:JSON.parse(c.dataset.targets),painted};
 });
 assert.ok(frame.painted>=8,'canvas was not painted');
 assert.deepEqual(frame.data.map(t=>t.id).sort(),expected.sort());
 for(const [i,a] of frame.data.entries()){
  assert.deepEqual(Object.keys(a).sort(),['h','id','w','x','y'],'non-geometric canvas target payload');
  assert.ok([a.x,a.y,a.w,a.h].every(Number.isFinite)&&a.w>=44&&a.h>=44&&a.x>=-.5&&a.y>=-.5&&
   a.x+a.w<=frame.w+.5&&a.y+a.h<=frame.h+.5,'clipped/undersized target '+JSON.stringify(a));
  for(const b of frame.data.slice(0,i))
   assert.ok(a.x+a.w<=b.x+.001||b.x+b.w<=a.x+.001||a.y+a.h<=b.y+.001||b.y+b.h<=a.y+.001,
    'overlapping targets '+a.id+' '+b.id);
 }
 return frame;
}
async function touchScene(page,name,edge=false){
 const c=stage(page),frame=await geometry(page,(await state(page)).station),t=frame.data.find(x=>x.id===name);
 assert.ok(t,'unknown canvas target '+name);
 const b=await counters(page),id=await c.getAttribute('id');
 await c.tap({position:{x:t.x+(edge?4:t.w/2),y:t.y+t.h/2}});
 const actual=await page.evaluate(v=>[pivotQA.touch.slice(v.touch),pivotQA.click.slice(v.click)],b);
 assert.deepEqual(actual,[[id],[id]],'trusted canvas target '+name);
}
async function preSubmit(page,caseId,unfilled=false){
 const actual=await state(page);
 assert.equal(actual.caseId,caseId);
 assert.equal(actual.grade.state,'idle');
 assert.deepEqual(actual.grade.axes,blank);
 assert.ok(await el(page,'result').isHidden(),'route result leaked before submit');
 assert.equal(await el(page,'trace').locator('li[data-stage]').count(),0,'submitting had not exposed score rows');
 assert.equal(await el(page,'hint').isHidden(),caseId==='transfer','guide-only hint');
 if(unfilled){
  assert.deepEqual(actual.draft,blank);
  assert.equal(actual.grade.first,'');
  assert.deepEqual([actual.audio.pivot,actual.audio.draft],['0','0']);
  for(const id of ['assess','play-draft','stop'])assert.ok(await el(page,id).isDisabled(),id+' pre-enabled');
 }
}
async function choose(page,mode,axis,value){
 const act=(name,edge)=>mode==='canvas'?touchScene(page,name,edge):native(page,mode,name);
 const before=await state(page),i=axes.indexOf(axis);
 if(axis!==before.station){
  await act('station-'+axis,false);
  const newStation=await state(page);
  assert.equal(newStation.station,axis);
  assert.deepEqual(newStation.draft,before.draft,'station browse wrote a draft');
  assert.deepEqual(newStation.grade,before.grade,'station browse altered an earned grade');
 }
 await act('choice-'+axis+'-'+value,true);
 const after=await state(page);
 assert.deepEqual(after.draft,before.draft.map((x,j)=>i===j?value:x),'choice wrote another axis');
 if(value!==before.draft[i]){
  assert.equal(after.grade.first,before.grade.first,'edit rewrote first attempt');
  await preSubmit(page,before.caseId);
 }
}
async function setValues(page,mode,values){
 for(const [i,k] of axes.entries())if(values[i]!==null)await choose(page,mode,k,values[i]);
}
async function grade(page,mode,values,first){
 const before=await state(page),old=await counters(page);
 await native(page,mode,'assess',{focused:false});
 const after=await state(page);
 assert.equal(after.grade.state,values.every(Boolean)?'pass':'retry');
 assert.equal(after.grade.first,first);
 assert.deepEqual(after.grade.axes,values.map(v=>v?'1':'0'));
 assert.deepEqual(after.draft,before.draft,'assessment wrote the answer');
 assert.ok(await el(page,'result').isVisible(),'submitted score not exposed');
 assert.equal((await counters(page)).starts,old.starts,'grade autoplayed');
}
async function begin(page,mode,scope){
 const old=await counters(page),before=await state(page);
 await native(page,mode,'play-'+scope,{focused:false});
 await page.waitForFunction(n=>pivotQA.starts.length>n,old.starts,poll);
 const after=await state(page);
 assert.equal((await counters(page)).starts,old.starts+1,'gesture did not schedule exactly one actual buffer');
 assert.deepEqual([after.audio.state,after.audio.scope],['playing',scope]);
 assert.deepEqual(after.grade,before.grade,'preview accidentally assessed a draft');
 return old.starts;
}
async function complete(page,id,scope){
 await page.waitForFunction(({id,scope})=>pivotQA.ends.some(x=>x.id===id&&x.trusted)&&
  document.getElementById('ep-audio').dataset.state==='ended'&&
  document.getElementById('ep-audio').dataset.scope===scope,{id,scope},poll);
 assert.equal((await state(page)).audio[scope],'1','native end did not issue the correct receipt');
 assert.ok(await el(page,'stop').isDisabled(),'ended transport still accepts stop');
 const evidence=await page.evaluate(id=>({ended:pivotQA.ends.filter(x=>x.id===id),
  stopped:pivotQA.stops.includes(id)}),id);
 assert.deepEqual(evidence,{ended:[{id,trusted:true,state:'running'}],stopped:false});
}
async function interrupted(page,id,scope){
 // An engine need not deliver an ended event for a disconnected source
 // stopped before its scheduled onset. Actual stop, receipt and transport
 // state are mandatory; natural completions separately require trusted ended.
 await page.waitForFunction(id=>pivotQA.stops.includes(id),id,poll);
 const flags=(await state(page)).audio;
 assert.equal(flags[scope],'0','interrupted preview granted audio evidence');
 assert.ok(!['starting','playing'].includes(flags.state),'interrupted source still owns transport');
}
function expected(caseId,path=null,confirmation=null){
 const columns=path?[pivot,...routes[path],...coda[confirmation]]:[pivot];
 return columns.map(m=>m?.map(n=>n+(caseId==='guide'?0:2))??null);
}
async function trace(page,caseId,path,confirmation,spelling){
 const rows=await el(page,'trace').locator('li[data-stage]').evaluateAll(nodes=>nodes.map(n=>{
  const cells=['bass','tenor','alto','soprano'].map(v=>n.querySelector('[data-voice="'+v+'"]'));
  return {id:n.dataset.stage,startMs:Number(n.dataset.startMs),endMs:Number(n.dataset.endMs),
   notes:cells.map(v=>v?.getAttribute('data-midi')===null||!v||v.dataset.midi===''?null:Number(v.dataset.midi)),
   upper:cells[3]?.textContent??''};
 }));
 assert.deepEqual(rows.map(r=>r.id),['pivot','path-a','path-b','arrival','confirm-a','confirm-b','close']);
 assert.deepEqual(rows.map(r=>[r.startMs,r.endMs]),edges[caseId].slice(1).map((end,i)=>[edges[caseId][i],end]));
 for(const [i,m] of expected(caseId,path,confirmation).entries())
  assert.deepEqual(rows[i].notes,m??[null,null,null,null],'post-submit trace is not the authored draft');
 const notes=caseId==='guide'?['F♯4','G♭4']:['G♯4','A♭4'];
 const symbol=notes[+(spelling==='dominant-seventh')];
 assert.ok(rows[0].upper.includes(symbol),'written spelling was detached from equal-sounding MIDI '+JSON.stringify(rows[0]));
}
async function pcm(page,id,caseId,path=null,confirmation=null){
 const timeline=edges[caseId].slice(0,path?8:2).map(n=>n*48);
 const columns=expected(caseId,path,confirmation);
 const proof=await page.evaluate(({id,timeline,columns})=>{
  const r=pivotQA.starts[id];
  if(!r?.pcm)return null;
  const {rate,frames,channels,pcm,args}=r,oracle=new Float64Array(timeline.at(-1));
  const levels=[.092,.071,.076,.094], rise=576,fall=1920;
  let events=0;
  for(let v=0;v<4;v++)for(let c=0;c<columns.length;){
   const m=columns[c]?.[v],start=timeline[c];
   let to=c+1;
   if(m!=null){
    while(to<columns.length&&to!==1&&to!==4&&columns[to]?.[v]===m)to++;
    const end=timeline[to]-1,step=2*Math.PI*(440*2**((m-69)/12))/48000;
    for(let i=start;i<=end;i++){
     const phase=(i-start)*step,env=Math.min(1,(i-start)/rise,(end-i)/fall);
     oracle[i]+=levels[v]*env*(Math.sin(phase)+.18*Math.sin(2*phase)+.065*Math.sin(3*phase));
    }
    events++;
   }
   c=to;
  }
  let max=0,peak=0,quietTail=0,at=-1,nonFinite=0;
  for(let i=0;i<frames;i++){
   const x=pcm[i],d=Math.abs(x-oracle[i]);
   if(!Number.isFinite(x))nonFinite++;
   if(d>max){max=d;at=i;}
   peak=Math.max(peak,Math.abs(x));
   if(i>=timeline[4])quietTail=Math.max(quietTail,Math.abs(x));
  }
  return {rate,frames,channels,peak,max,at,events,quietTail,nonFinite,args};
 },{id,timeline,columns});
 assert.ok(proof,'missing real AudioBufferSourceNode.start');
 assert.deepEqual([proof.rate,proof.channels,proof.frames,proof.nonFinite],[48000,1,timeline.at(-1),0]);
 assert.ok(proof.peak>.06&&proof.peak<.8&&proof.max<1.25e-7,'native samples differ from SATB oracle '+JSON.stringify(proof));
 if(confirmation==='arrival-only')assert.equal(proof.quietTail,0,'tonic arrival preview forged a confirming cadence');
 return {caseId,path,confirmation,...proof};
}
async function binaryComparison(page,a,b,low,high){
 const result=await page.evaluate(({a,b,low,high})=>{
  const x=pivotQA.starts[a].pcm,y=pivotQA.starts[b].pcm;
  const u=new Uint32Array(x.buffer,x.byteOffset,x.length),v=new Uint32Array(y.buffer,y.byteOffset,y.length);
  let differences=0,max=0;
  if(low<0||high>Math.min(x.length,y.length)||low>=high)return null;
  for(let i=low;i<high;i++)if(u[i]!==v[i]){differences++;max=Math.max(max,Math.abs(x[i]-y[i]));}
  return {frameCount:high-low,differences,max};
 },{a,b,low,high});
 assert.ok(result,'comparison is outside captured native audio');
 return result;
}
async function canvasFlow(page){
 const mode='canvas',raw=[];
 await preSubmit(page,'guide',true);
 assert.deepEqual(await counters(page),{touch:0,click:0,keys:0,starts:0,stops:0,contexts:0},'fresh room autoplayed');
 const original=await geometry(page,'spelling'),first=await begin(page,mode,'pivot');
 await complete(page,first,'pivot');
 raw.push(await pcm(page,first,'guide'));

 await setValues(page,mode,['augmented-sixth','turn','new-cadence']);
 await grade(page,mode,[false,true,true],'retry');
 await trace(page,'guide','turn','new-cadence','augmented-sixth');
 const wrongName=await begin(page,mode,'draft');
 await native(page,mode,'stop',{focused:false});
 await interrupted(page,wrongName,'draft');
 raw.push(await pcm(page,wrongName,'guide','turn','new-cadence'));

 await choose(page,mode,'spelling','dominant-seventh');
 await choose(page,mode,'path','stay');
 await grade(page,mode,[true,false,true],'retry');
 await trace(page,'guide','stay','new-cadence','dominant-seventh');
 const wrongTurn=await begin(page,mode,'draft');
 await native(page,mode,'stop',{focused:false});
 await interrupted(page,wrongTurn,'draft');
 raw.push(await pcm(page,wrongTurn,'guide','stay','new-cadence'));

 await choose(page,mode,'path','turn');
 await choose(page,mode,'confirmation','arrival-only');
 await grade(page,mode,[true,true,false],'retry');
 await trace(page,'guide','turn','arrival-only','dominant-seventh');
 const noConfirm=await begin(page,mode,'draft');
 await native(page,mode,'stop',{focused:false});
 await interrupted(page,noConfirm,'draft');
 raw.push(await pcm(page,noConfirm,'guide','turn','arrival-only'));

 await choose(page,mode,'confirmation','new-cadence');
 await grade(page,mode,[true,true,true],'retry');
 await trace(page,'guide','turn','new-cadence','dominant-seventh');
 const guided=await begin(page,mode,'draft');
 const oldCount=await counters(page);
 await touchScene(page,'station-path');
 assert.equal((await counters(page)).stops,oldCount.stops,'station browse cut a still-owned A/B plan');
 await complete(page,guided,'draft');
 raw.push(await pcm(page,guided,'guide','turn','new-cadence'));

 const prefix=[];
 for(const i of [wrongName,wrongTurn,noConfirm,guided])
  prefix.push(await binaryComparison(page,first,i,0,edges.guide[1]*48));
 assert.ok(prefix.every(x=>x.differences===0),'isolated/opening PCM does not match the two harmonic interpretations');
 const spellingOnly=await binaryComparison(page,wrongName,guided,0,edges.guide.at(-1)*48);
 assert.equal(spellingOnly.differences,0,'respelling alone changed sounding clips');
 const diverges=await binaryComparison(page,wrongTurn,guided,edges.guide[1]*48,edges.guide[4]*48);
 assert.ok(diverges.differences>diverges.frameCount/2&&diverges.max>.05,'contrasting resolutions did not audibly diverge');
 const sameArrival=await binaryComparison(page,noConfirm,guided,0,edges.guide[4]*48);
 assert.equal(sameArrival.differences,0,'omitting later confirmation changed already heard arrival');
 const audibleCadence=await binaryComparison(page,noConfirm,guided,edges.guide[4]*48,edges.guide.at(-1)*48);
 assert.ok(audibleCadence.differences>audibleCadence.frameCount/2&&audibleCadence.max>.05,'cadence evidence too weak');
 await page.setViewportSize({width:360,height:760});
 await width(page,360);
 await page.waitForFunction(w=>document.querySelector('canvas#ep-stage,#ep-stage canvas')?.getBoundingClientRect().width>w+5,original.w,poll);
 const wide=await geometry(page,'path');
 assert.ok(wide.w>original.w);
 await page.setViewportSize({width:320,height:760});await width(page,320);

 // Interrupt a replay by switching forms. The transfer must not inherit its receipt.
 const replay=await begin(page,mode,'draft');
 await native(page,mode,'transfer',{focused:false});
 await interrupted(page,replay,'draft');await preSubmit(page,'transfer',true);
 assert.equal((await counters(page)).starts,replay+1,'case switch autoplayed');
 const c=await counters(page);
 return {viewport:320,trustedTouches:c.touch,starts:c.starts,checkedSamples:raw.reduce((a,b)=>a+b.frames,0),
  raw,maxPcmResidual:Math.max(...raw.map(x=>x.max)),samePivotWordComparisons:prefix,
  wholeSpellingOnlyBitIdentity:spellingOnly,sameArrival,diverges,audibleCadence,
  independentFoils:['wrong-spelling-only','wrong-path-only','unconfirmed-new-tonic-only'],
  originalTargetWidth:original.w,resizedTargetWidth:wide.w,
  browseDuringOwnedAudio:true,interruptedNoReceipt:true,
  emptyTransferAfterGuide:true,untouchedFirstGrade:true};
}
async function keyboardFlow(page){
 const mode='native',raw=[];
 await preSubmit(page,'guide',true);
 await native(page,mode,'transfer',{focused:false});
 await preSubmit(page,'transfer',true);
 const canceledPivot=await begin(page,mode,'pivot');
 await native(page,mode,'stop',{focused:false});
 await interrupted(page,canceledPivot,'pivot');
 // Pass the first planned audio-clock boundary; a late event must not
 // grant credit to the transport that canceled this owned sample.
 await page.waitForFunction(id=>{
  const r=pivotQA.starts[id];
  return r.context.currentTime>r.args[0]+r.frames/r.rate+.06;
 },canceledPivot,poll);
 assert.equal((await state(page)).audio.pivot,'0','late cancellation credited fixed pivot');
 const isolate=await begin(page,mode,'pivot');
 await complete(page,isolate,'pivot');raw.push(await pcm(page,isolate,'transfer'));
 await setValues(page,mode,['dominant-seventh','turn','local-cadence']);
 const focus=await el(page,'choice-confirmation-local-cadence').evaluate(e=>
  document.activeElement===e&&getComputedStyle(e).outlineStyle!=='none');
 assert.ok(focus,'keyboard choice has no discernible focus');
 await grade(page,mode,[true,true,false],'retry');
 await trace(page,'transfer','turn','local-cadence','dominant-seventh');
 const wrongKey=await begin(page,mode,'draft');
 await native(page,mode,'stop',{focused:false});
 await interrupted(page,wrongKey,'draft');raw.push(await pcm(page,wrongKey,'transfer','turn','local-cadence'));
 await choose(page,mode,'confirmation','new-cadence');
 await grade(page,mode,[true,true,true],'retry');
 await trace(page,'transfer','turn','new-cadence','dominant-seventh');
 const correctKey=await begin(page,mode,'draft');
 await complete(page,correctKey,'draft');raw.push(await pcm(page,correctKey,'transfer','turn','new-cadence'));
 const pivotCompare=[];
 for(const i of [wrongKey,correctKey])pivotCompare.push(await binaryComparison(page,isolate,i,0,edges.transfer[1]*48));
 assert.ok(pivotCompare.every(x=>x.differences===0),'transfer isolated and integrated pivot differ');
 const heldPrefix=await binaryComparison(page,wrongKey,correctKey,0,edges.transfer[4]*48);
 assert.equal(heldPrefix.differences,0,'transfer confirmation changed the earlier voice route');
 const confirmationCompare=await binaryComparison(page,wrongKey,correctKey,edges.transfer[4]*48,edges.transfer.at(-1)*48);
 assert.ok(confirmationCompare.differences>confirmationCompare.frameCount/2&&confirmationCompare.max>.05);
 await native(page,mode,'reset',{focused:false});await preSubmit(page,'transfer',true);
 const c=await counters(page);
 return {viewport:320,canvasAbsent:true,trustedKeyboardActivations:c.keys,starts:c.starts,
  checkedSamples:raw.reduce((a,b)=>a+b.frames,0),raw,maxPcmResidual:Math.max(...raw.map(x=>x.max)),
  samePivotWordComparisons:pivotCompare,heldPrefix,confirmationCompare,lateCancellationNoReceipt:true,resetClearsEvidence:true};
}
(async()=>{
 const app=await serve();let browser;
 try{
  browser=await pw[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   args:engine==='chromium'?['--no-sandbox']:[]});
  const display=await flow(browser,app,false,canvasFlow),keyboard=await flow(browser,app,true,keyboardFlow);
  console.log(JSON.stringify({engine,version:browser.version(),built,display,keyboard,physical:false,
   limitation:'Browser gameplay and synthetic 48 kHz audio only; not physical listening or musical mastery.'}));
 }finally{try{await browser?.close();}finally{await app.close();}}
})().catch(e=>{console.error(e);process.exitCode=1;});
