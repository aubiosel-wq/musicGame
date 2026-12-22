'use strict';

// Independent playback and input witness. The score, envelopes and expectations below
// are the authored acceptance contract, not imports from the production model or scene.
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFile,realpath}=require('node:fs/promises');
const {resolve,extname,sep}=require('node:path');
const playwright=require('playwright');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||0);
const built=Boolean(process.env.QA_STATIC_DIR);
assert.ok(['chromium','webkit'].includes(engine)&&Number.isInteger(port)&&port>=0&&port<=65535);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg',
 '.webp':'image/webp','.woff2':'font/woff2','.json':'application/json'};
const $=(p,id)=>p.locator('#mp-'+id);
const stage=p=>p.locator('canvas#mp-stage');
const axes=['handoff','pattern','support'],blank=['','',''];
const offers={handoff:['early','on-time','late'],pattern:['target','same-count','flatten'],support:['withdraw','double','entry-only']};
const correct=['on-time','target','withdraw'],poll={polling:20,timeout:9500};
const score={
 guide:{step:200,slots:16,entry:8,beat:2,bar:4,target:[0,2,3,6],'same-count':[0,2,4,6],flatten:[0,2,4]},
 transfer:{step:180,slots:24,entry:12,beat:3,bar:6,target:[0,2,3,8,9],'same-count':[0,1,3,8,9],flatten:[0,3,6,9]},
};
const RATE=48000;
async function serve(){
 const root=await realpath(process.env.QA_STATIC_DIR||resolve(__dirname,'..'));
 const server=createServer(async(req,res)=>{
  try{
   const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname),type=mime[extname(path)];
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   if(path==='/favicon.ico')return res.writeHead(204).end();
   if(!type)return res.writeHead(404).end();
   const file=await realpath(resolve(root,'.'+path));
   if(!file.startsWith(root+sep))return res.writeHead(404).end();
   const body=await readFile(file);
   res.writeHead(200,{'Content-Type':type,'Content-Length':body.length,'Cache-Control':'no-store'});
   res.end(req.method==='HEAD'?undefined:body);
  }catch{
   if(!res.headersSent)res.writeHead(404);
   res.end();
  }
 });
 await new Promise((yes,no)=>server.once('error',no).listen(port,'127.0.0.1',yes));
 return {origin:'http://127.0.0.1:'+server.address().port,close:()=>new Promise((yes,no)=>server.close(e=>e?no(e):yes()))};
}
function observe(noCanvas){
 const log=window.mpQA={touch:[],click:[],keys:[],contexts:0,starts:[],stops:[],ends:[]};
 if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
 const owner=e=>(e.target.closest('button,input')||e.target).id;
 document.addEventListener('pointerdown',e=>{
  if(e.isTrusted&&e.pointerType==='touch')log.touch.push(owner(e));
 },true);
 document.addEventListener('click',e=>{if(e.isTrusted)log.click.push(owner(e));},true);
 document.addEventListener('keydown',e=>{if(e.isTrusted)log.keys.push([e.key,e.code,owner(e)]);},true);
 for(const key of ['AudioContext','webkitAudioContext']){
  const Native=window[key];
  if(Native)window[key]=class extends Native{constructor(...args){super(...args);log.contexts++;}};
 }
 const proto=AudioBufferSourceNode.prototype,{start,stop}=proto,records=new WeakMap();
 proto.start=function(...args){
  const value=start.apply(this,args),buffer=this.buffer,id=log.starts.length;
  records.set(this,id);
  log.starts.push({id,args,rate:buffer?.sampleRate??0,channels:buffer?.numberOfChannels??0,
   frames:buffer?.length??0,context:this.context,pcm:buffer?.getChannelData(0).slice()??null});
  this.addEventListener('ended',e=>log.ends.push({id,trusted:e.isTrusted,state:this.context.state}),{once:true});
  return value;
 };
 proto.stop=function(...args){
  const value=stop.apply(this,args);
  if(records.has(this))log.stops.push(records.get(this));
  return value;
 };
}
const counts=p=>p.evaluate(()=>{
 const l=mpQA;
 return {touch:l.touch.length,click:l.click.length,keys:l.keys.length,starts:l.starts.length,
  stops:l.stops.length,contexts:l.contexts};
});
async function run(browser,app,noCanvas,task){
 const c=await browser.newContext({viewport:{width:320,height:760},hasTouch:!noCanvas,
  reducedMotion:'reduce',serviceWorkers:'block'});
 try{
  const p=await c.newPage(),faults=[];
  p.setDefaultTimeout(7000);
  p.on('pageerror',e=>faults.push(e.message));
  p.on('console',m=>{if(m.type()==='error')faults.push('console: '+m.text());});
  p.on('response',r=>{if(r.status()>=400)faults.push(r.status()+' '+r.url());});
  await c.route('**/*',r=>{
   const req=r.request();
   if(['GET','HEAD'].includes(req.method())&&new URL(req.url()).origin===app.origin)return r.continue();
   faults.push('outside request '+req.method());return r.abort();
  });
  await p.addInitScript(observe,noCanvas);
  assert.equal((await p.goto(app.origin+'/movement-percussion-handoff.html')).status(),200);
  await p.waitForFunction(()=>document.querySelector('#mp-app')?.dataset.case==='guide'
   &&document.querySelector('#mp-choice-handoff-on-time'),null,poll);
  await width(p,320);
  assert.equal(await stage(p).isVisible(),!noCanvas);
  assert.equal(await $(p,'fallback').isVisible(),noCanvas);
  const r=await task(p);
  assert.deepEqual(faults,[],'page/network faults');
  return r;
 }finally{await c.close();}
}
async function width(p,w){
 assert.deepEqual(await p.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]),[w,w],'no horizontal overflow');
}
async function state(p){
 return p.evaluate(keys=>{
  const $=id=>document.getElementById('mp-'+id);
  const a=$('app').dataset, r=$('receipt').dataset, q=$('audio').dataset;
  return {caseId:a.case,station:a.station,draft:keys.map(k=>a[k]??''),
   grade:{state:r.state,first:r.first??'',axes:keys.map(k=>$('grade-'+k).dataset.correct??'')},
   audio:{state:q.state,scope:q.scope??'',reference:q.heardReference,draft:q.heardDraft,pulse:q.heardPulse,demonstrator:q.heardDemonstrator,percussion:q.heardPercussion}};
 },axes);
}
async function activate(p,mode,id,{focus=true,key='Enter'}={}){
 const n=$(p,id),box=await n.boundingBox(),old=await counts(p),domId='mp-'+id;
 assert.ok(box&&box.width>=44&&box.height>=44,id+' is clipped/undersized');
 assert.ok(await n.evaluate(e=>['BUTTON','INPUT'].includes(e.tagName)),id+' is not native control');
 if(mode==='canvas'){
  await n.tap();
  assert.deepEqual(await p.evaluate(o=>[mpQA.touch.slice(o.touch),mpQA.click.slice(o.click)],old),
   [[domId],[domId]],'trusted touch '+id);
 }else{
  await n.press(key);
  assert.deepEqual(await p.evaluate(o=>[mpQA.keys.slice(o.keys),mpQA.click.slice(o.click)],old),
   [[[key==='Space'?' ':key,key,domId]],[domId]],'trusted key '+id);
  if(focus)assert.ok(await n.evaluate(e=>e===document.activeElement),'focus lost after '+id);
 }
}
async function geometry(p,field){
 const ids=axes.map(x=>'station-'+x).concat(offers[field].map(x=>'choice-'+field+'-'+x));
 await p.waitForFunction(ids=>{
  const c=document.querySelector('canvas#mp-stage');
  try{const a=JSON.parse(c.dataset.targets||'[]');return a.length===ids.length&&
   ids.every(id=>a.some(t=>t.id===id));}catch{return false;}
 },ids,poll);
 const q=await stage(p).evaluate(c=>{
  const r=c.getBoundingClientRect(),g=c.getContext('2d');
  let pixels=0;for(const x of [.12,.29,.51,.72,.9])for(const y of [.12,.29,.51,.72,.9])
   if(g.getImageData(Math.floor(x*c.width),Math.floor(y*c.height),1,1).data[3])pixels++;
  return {w:r.width,h:r.height,targets:JSON.parse(c.dataset.targets),pixels};
 });
 assert.ok(q.pixels>=8,'stage did not paint');
 assert.deepEqual(q.targets.map(t=>t.id).sort(),ids.sort());
 q.targets.forEach((a,i)=>{
  assert.deepEqual(Object.keys(a).sort(),['h','id','w','x','y']);
  assert.ok([a.x,a.y,a.w,a.h].every(Number.isFinite)&&a.w>=44&&a.h>=44&&a.x>=-.5&&a.y>=-.5&&
   a.x+a.w<=q.w+.5&&a.y+a.h<=q.h+.5,'clipped/undersized target '+JSON.stringify(a));
  for(const b of q.targets.slice(0,i))
   assert.ok(a.x+a.w<=b.x+.001||b.x+b.w<=a.x+.001||a.y+a.h<=b.y+.001||b.y+b.h<=a.y+.001,
    'overlapping proof targets '+a.id+' '+b.id);
 });
 return q;
}
async function touch(p,name,nearEdge=false){
 const c=stage(p),q=await geometry(p,(await state(p)).station),t=q.targets.find(t=>t.id===name);
 assert.ok(t,name+' unavailable');
 const before=await counts(p);
 await c.tap({position:{x:t.x+(nearEdge?4:t.w/2),y:t.y+t.h/2}});
 assert.deepEqual(await p.evaluate(o=>[mpQA.touch.slice(o.touch),mpQA.click.slice(o.click)],before),
  [['mp-stage'],['mp-stage']],'trusted projected action '+name);
}
async function beforeSubmit(p,caseId,unfilled=false){
 const q=await state(p);
 assert.equal(q.caseId,caseId);
 assert.equal(q.grade.state,'idle');
 assert.deepEqual(q.grade.axes,blank);
 assert.ok(await $(p,'result').isHidden(),'pre-submit score/answer leak');
 assert.equal(await p.locator('#mp-trace li[data-actor]').count(),0,'hidden pre-submit trace prepopulated');
 assert.equal(await $(p,'hint').isHidden(),caseId==='transfer');
 if(unfilled){
  assert.deepEqual(q.draft,blank);
  assert.equal(q.grade.first,'');
  assert.deepEqual([q.audio.reference,q.audio.draft,q.audio.pulse,q.audio.demonstrator,q.audio.percussion],['0','0','0','0','0']);
  for(const id of ['assess','play-draft','play-pulse','play-demonstrator','play-percussion','stop'])assert.ok(await $(p,id).isDisabled(),'freshly enabled '+id);
 }
}
async function route(p,mode,field){
 const old=await state(p);
 if(field===old.station)return false;
 if(mode==='canvas')await touch(p,'station-'+field);
 else await activate(p,mode,'station-'+field);
 const after=await state(p);assert.equal(after.station,field);
 assert.deepEqual(after.draft,old.draft,'browsing wrote draft');
 assert.deepEqual(after.grade,old.grade,'browsing rewrote grade');
 return true;
}
async function choose(p,mode,field,id){
 await route(p,mode,field);
 const old=await state(p),i=axes.indexOf(field);
 if(mode==='canvas')await touch(p,'choice-'+field+'-'+id,true);
 else await activate(p,mode,'choice-'+field+'-'+id);
 const after=await state(p);
 assert.deepEqual(after.draft,old.draft.map((x,j)=>i===j?id:x),'choice edited another axis');
 if(old.draft[i]!==id){
  assert.equal(after.grade.first,old.grade.first,'editing rewrote the first grade');
  await beforeSubmit(p,old.caseId);
 }
}
async function write(p,mode,d){for(let i=0;i<axes.length;i++)if(d[i]!==null)await choose(p,mode,axes[i],d[i]);}
async function grade(p,mode,values,first){
 const old=await state(p),starts=(await counts(p)).starts;
 await activate(p,mode,'assess',{focus:false});
 const q=await state(p);
 assert.equal(q.grade.state,values.every(Boolean)?'pass':'retry');
 assert.equal(q.grade.first,first);
 assert.deepEqual(q.grade.axes,values.map(x=>x?'1':'0'));
 assert.deepEqual(q.draft,old.draft);
 assert.ok(await $(p,'result').isVisible());
 assert.equal((await counts(p)).starts,starts,'grading auto-played a clip');
}
function oracle(caseId,draft,scope){
 const k=score[caseId],pulse=[],demonstrator=[...k.target],percussion=[];
 for(let i=0;i<k.slots;i+=k.beat)pulse.push(i);
 if(draft){
  const [cue,figure,support]=draft;
  const start=k.entry+({early:-1,'on-time':0,late:1})[cue];
  percussion.push(...k[figure].map(i=>i+start));
  if(support!=='withdraw')demonstrator.push(...(support==='entry-only'?[0]:k.target).map(i=>i+k.entry));
 }
 const tracks={pulse,demonstrator,percussion};
 const named=scope==='reference'||scope==='draft'?'all':scope;
 const items=Object.entries(tracks).flatMap(([voice,slots])=>named==='all'||named===voice?
  slots.map(s=>({voice,s,accent:voice==='pulse'&&s%k.bar===0})):[]);
 return {k,tracks,items,seconds:k.slots*k.step/1000};
}
async function trace(p,caseId,draft){
 const rows=await p.locator('#mp-trace li[data-actor]').evaluateAll(a=>a.map(e=>{
  const raw=e.getAttribute('data-slots');
  return [e.dataset.actor,raw===null?null:raw===''?[]:raw.split(',').map(Number)];
 }));
 assert.equal(rows.length,3,'not all three track rows present');
 assert.equal(new Set(rows.map(([actor])=>actor)).size,3);
 const q=oracle(caseId,draft,'draft'), panel=$(p,'result');
 assert.deepEqual(Object.fromEntries(rows),q.tracks,'shown score is not the actual authored draft');
 assert.equal(await panel.getAttribute('data-entry-slot'),String(q.k.entry));
 assert.equal(await panel.getAttribute('data-percussion-entry-slot'),String(q.tracks.percussion[0]));
 assert.equal(await panel.getAttribute('data-duration-ms'),String(q.k.slots*q.k.step));
}
async function begin(p,mode,scope){
 const old=await counts(p),before=await state(p);
 await activate(p,mode,'play-'+scope,{focus:false});
 await p.waitForFunction(n=>mpQA.starts.length>n,old.starts,poll);
 assert.equal((await counts(p)).starts,old.starts+1,'one gesture must schedule exactly one real PCM buffer');
 const after=await state(p);
 assert.deepEqual([after.audio.state,after.audio.scope],['playing',scope]);
 assert.deepEqual(after.grade,before.grade,'audition changed grade');
 return old.starts;
}
async function complete(p,id,scope){
 await p.waitForFunction(({id,scope})=>mpQA.ends.some(x=>x.id===id&&x.trusted)&&
  document.getElementById('mp-audio').dataset.state==='ended'&&
  document.getElementById('mp-audio').dataset.scope===scope,{id,scope},poll);
 assert.equal((await state(p)).audio[scope],'1','owned natural completion did not earn correct receipt');
 assert.ok(await $(p,'stop').isDisabled(),'completed sound still owns Stop');
 const evidence=await p.evaluate(i=>({ended:mpQA.ends.filter(x=>x.id===i),stopped:mpQA.stops.includes(i)}),id);
 assert.deepEqual(evidence,{ended:[{id,trusted:true,state:'running'}],stopped:false});
}
async function stop(p,mode,id,scope,late=false){
 await activate(p,mode,'stop',{focus:false});
 await interrupted(p,id,scope,late);
}
async function interrupted(p,id,scope,late=false){
 // WebKit need not dispatch ended for a disconnected source stopped before its
 // scheduled onset. Require actual stop and absence of credit, not that event.
 await p.waitForFunction(i=>mpQA.stops.includes(i),id,poll);
 if(late)await p.waitForFunction(i=>{
  const s=mpQA.starts[i];return s.context.currentTime>s.args[0]+s.frames/s.rate+.06;
 },id,poll);
 const flags=(await state(p)).audio;
 assert.equal(flags[scope],'0','stopped/replaced buffer earned a receipt');
 assert.ok(!['starting','playing'].includes(flags.state),'canceled source still owns audio transport');
}
async function pcm(p,id,caseId,draft,scope){
 const q=oracle(caseId,draft,scope),frames=q.k.slots*q.k.step*48;
 const independentEntry=q.k.entry*q.k.step*48;
 const actual=await p.evaluate(({id,items,frames,entry,step})=>{
  const r=mpQA.starts[id];
  if(!r?.pcm)return null;
  const spec={pulse:{length:72,rise:5,fall:32,partials:[[1,1],[2,.27]]},
   demonstrator:{frequency:330,gain:.088,length:106,rise:4,fall:48,partials:[[1,1],[2.13,.38],[3.47,.21]]},
   percussion:{frequency:520,gain:.108,length:126,rise:3,fall:62,partials:[[1,1],[1.62,.29],[2.71,.14]]}};
  const out=new Float64Array(frames);
  // Independently sum the authored note windows without production event ordering.
  for(const {voice,s,accent} of items){
   const a=spec[voice],f=voice==='pulse'?(accent?194:148):a.frequency,g=voice==='pulse'?(accent ? .068 : .044):a.gain;
   const from=s*step*48,to=Math.min(frames,from+a.length*48),rad=2*Math.PI*f/48000;
   for(let i=from;i<to;i++){
    const n=i-from,vel=Math.min(1,n/(a.rise*48),(to-1-i)/(a.fall*48)),phase=rad*n;
    out[i]+=g*vel*a.partials.reduce((x,[m,w])=>x+w*Math.sin(m*phase),0);
   }
  }
  let max=0,peak=0,prePeak=0,tailPeak=0,nonFinite=0,where=0;
  r.pcm.forEach((x,i)=>{
   if(!Number.isFinite(x))nonFinite++;
   const d=Math.abs(x-out[i]);if(d>max){max=d;where=i;}
   peak=Math.max(peak,Math.abs(x));
   if(i<entry)prePeak=Math.max(prePeak,Math.abs(x));
   else tailPeak=Math.max(tailPeak,Math.abs(x));
  });
  return {frames:r.frames,rate:r.rate,channels:r.channels,nonFinite,peak,prePeak,tailPeak,max,where,args:r.args};
 },{id,items:q.items,frames,entry:independentEntry,step:q.k.step});
 assert.ok(actual,'native source lacked PCM');
 assert.deepEqual([actual.frames,actual.rate,actual.channels,actual.nonFinite],[frames,RATE,1,0]);
 assert.ok(actual.args.length===1&&Number.isFinite(actual.args[0]),'not one simple scheduled native buffer');
 assert.ok(actual.peak>.025&&actual.peak<.7&&Number.isFinite(actual.max)&&actual.max<1.25e-7,
  'native PCM differs at authored slot '+JSON.stringify({scope,caseId,draft,actual}));
 if(scope==='demonstrator'&&draft[2]==='withdraw')assert.equal(actual.tailPeak,0,'withdrawn demonstrator was still audible');
 if(scope==='percussion'&&draft[0]!=='early')assert.equal(actual.prePeak,0,'percussion bled into preparatory phrase');
 return {id,caseId,scope,trackSlots:q.tracks,events:q.items.length,...actual};
}
async function diff(p,a,b,from,to){
 const result=await p.evaluate(({a,b,from,to})=>{
  const x=mpQA.starts[a].pcm,y=mpQA.starts[b].pcm;
  if(from<0||to<=from||to>Math.min(x.length,y.length))return null;
  const u=new Uint32Array(x.buffer,x.byteOffset,x.length),v=new Uint32Array(y.buffer,y.byteOffset,y.length);
  let changes=0,max=0;
  for(let i=from;i<to;i++)if(u[i]!==v[i]){changes++;max=Math.max(max,Math.abs(x[i]-y[i]));}
  return {frames:to-from,changes,max};
 },{a,b,from,to});
 assert.ok(result,'comparison window lies outside independently captured slots');
 return result;
}
async function reviewDraft(p,mode,scope,caseId,draft,raw,completeNaturally=false,lateCancel=false){
 const id=await begin(p,mode,scope);
 if(completeNaturally)await complete(p,id,scope);else await stop(p,mode,id,scope,lateCancel);
 raw.push(await pcm(p,id,caseId,draft,scope));
 return id;
}
function report(raw){
 return {raw,checkedSamples:raw.reduce((sum,row)=>sum+row.frames,0),maxPcmResidual:Math.max(...raw.map(row=>row.max))};
}
async function canvasFlow(p){
 const mode='canvas',g='guide',raw=[];
 await beforeSubmit(p,g,true);
 assert.equal(await p.locator('#mp-trace li[data-actor]').count(),0);
 assert.deepEqual(await counts(p),{touch:0,click:0,keys:0,starts:0,stops:0,contexts:0},'fresh room autoplayed');
 const initial=await geometry(p,'handoff');
 const ref=await reviewDraft(p,mode,'reference',g,null,raw,true);
 const early=['early','target','withdraw'];
 await write(p,mode,early);await grade(p,mode,[false,true,true],'retry');await trace(p,g,early);
 const wrongEarly=await reviewDraft(p,mode,'draft',g,early,raw);
 const equalCount=['on-time','same-count','withdraw'];
 await write(p,mode,[equalCount[0],equalCount[1],null]);await grade(p,mode,[true,false,true],'retry');await trace(p,g,equalCount);
 const wrongCount=await reviewDraft(p,mode,'draft',g,equalCount,raw);
 const stillHelped=['on-time','target','entry-only'];
 await write(p,mode,[null,stillHelped[1],stillHelped[2]]);await grade(p,mode,[true,true,false],'retry');await trace(p,g,stillHelped);
 const leak=await reviewDraft(p,mode,'draft',g,stillHelped,raw);
 await write(p,mode,[null,null,'withdraw']);await grade(p,mode,[true,true,true],'retry');await trace(p,g,correct);

 const draftId=await begin(p,mode,'draft'),q0=await counts(p);
 await route(p,mode,'handoff');
 assert.equal((await counts(p)).stops,q0.stops,'station browse cut an owned audible draft');
 await complete(p,draftId,'draft');raw.push(await pcm(p,draftId,g,correct,'draft'));
 await reviewDraft(p,mode,'pulse',g,correct,raw);
 await reviewDraft(p,mode,'demonstrator',g,correct,raw);
 await reviewDraft(p,mode,'percussion',g,correct,raw);
 const entry=8*200*48,end=16*200*48,step=200*48;
 const prep=await diff(p,ref,draftId,0,entry);
 const earlyShift=await diff(p,wrongEarly,draftId,entry-step,entry);
 const equalCountShift=await diff(p,wrongCount,draftId,entry,end);
 const supportPre=await diff(p,leak,draftId,0,entry);
 const supportAfter=await diff(p,leak,draftId,entry,end);
 assert.equal(prep.changes,0,'independent attempt changed the teacher preparation');
 assert.ok(earlyShift.changes>4000&&earlyShift.max>.07,'early cue did not put student part in teacher window');
 assert.equal(raw[2].trackSlots.percussion.length,raw[4].trackSlots.percussion.length,'same-count foil did not keep count');
 assert.ok(equalCountShift.changes>8000&&equalCountShift.max>.07,'same-count foil did not displace audibly');
 assert.equal(supportPre.changes,0);
 assert.ok(supportAfter.changes>4000&&supportAfter.max>.05,'entry-only still supplies accented cue');
 await p.setViewportSize({width:372,height:760});await width(p,372);
 await p.waitForFunction(w=>document.querySelector('canvas#mp-stage')?.getBoundingClientRect().width>w+5,initial.w,poll);
 assert.ok((await geometry(p,'handoff')).w>initial.w);
 await p.setViewportSize({width:320,height:760});await width(p,320);
 // Use a fresh guide reference to test an actual case-switch cancellation; the
 // alternate form must clear all its inherited grade, helper and audio evidence.
 const replay=await begin(p,mode,'reference');
 await activate(p,mode,'transfer',{focus:false});
 await interrupted(p,replay,'reference');await beforeSubmit(p,'transfer',true);
 assert.equal((await counts(p)).starts,replay+1);
 const c=await counts(p);
 return {viewport:320,trustedTouches:c.touch,starts:c.starts,independentFoils:['early','same-count','entry-only'],
  prep,earlyShift,equalCountShift,supportPre,supportAfter,guideResultUnspoiled:true,emptyTransferAfterGuide:true,
  browseKeptAudio:true,firstAttemptStable:true,...report(raw)};
}
async function keyboardFlow(p){
 const mode='native',t='transfer',raw=[];
 await beforeSubmit(p,'guide',true);
 await activate(p,mode,'transfer',{focus:false});await beforeSubmit(p,t,true);
 assert.ok(await $(p,'hint').isHidden(),'guide opened in transfer');
 await reviewDraft(p,mode,'reference',t,null,raw,false,true);
 const late=['late','target','withdraw'];
 await write(p,mode,late);await grade(p,mode,[false,true,true],'retry');await trace(p,t,late);
 const lateId=await reviewDraft(p,mode,'draft',t,late,raw);
 const doubled=['on-time','target','double'];
 await write(p,mode,[doubled[0],null,doubled[2]]);
 await grade(p,mode,[true,true,false],'retry');await trace(p,t,doubled);
 const doubleId=await reviewDraft(p,mode,'draft',t,doubled,raw);
 await reviewDraft(p,mode,'demonstrator',t,doubled,raw);
 await choose(p,mode,'support','withdraw');
 const focused=await $(p,'choice-support-withdraw').evaluate(e=>e===document.activeElement&&getComputedStyle(e).outlineStyle!=='none');
 assert.ok(focused,'no visible native focus after choosing support');
 await grade(p,mode,[true,true,true],'retry');await trace(p,t,correct);
 const ok=await reviewDraft(p,mode,'draft',t,correct,raw,true);
 const frame=12*180*48,end=24*180*48,beat=180*48;
 const shift=await diff(p,lateId,ok,frame,frame+beat);
 const doubledBefore=await diff(p,doubleId,ok,0,frame);
 const doubledAfter=await diff(p,doubleId,ok,frame,end);
 assert.ok(shift.changes>5500&&shift.max>.07,'late cue did not remove first expected student onset');
 assert.equal(doubledBefore.changes,0,'different support changed the preparation');
 assert.ok(doubledAfter.changes>20000&&doubledAfter.max>.05,'double is not distinguishable in independent period');
 assert.ok(raw[3].tailPeak>.05,'isolated demonstrator does not expose the leak');
 await activate(p,mode,'reset',{focus:false});await beforeSubmit(p,t,true);
 const c=await counts(p);
 return {viewport:320,canvasAbsent:true,trustedKeyboardActivations:c.keys,starts:c.starts,shift,doubledBefore,doubledAfter,
  noEarlyTransferHelp:true,lateCancellationNoReceipt:true,resetClearsEvidence:true,...report(raw)};
}
(async()=>{
 const app=await serve();let browser;
 try{
  browser=await playwright[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,
   args:engine==='chromium'?['--no-sandbox']:[]});
  const display=await run(browser,app,false,canvasFlow),keyboard=await run(browser,app,true,keyboardFlow);
  console.log(JSON.stringify({engine,version:browser.version(),built,display,keyboard,physical:false,
   limitation:'Browser gameplay and original synthetic PCM, not real learners or physical input/audio.'}));
 }finally{try{await browser?.close();}finally{await app.close();}}
})().catch(e=>{console.error(e);process.exitCode=1;});
