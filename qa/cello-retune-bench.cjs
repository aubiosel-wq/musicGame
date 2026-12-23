'use strict';

// Native acceptance of bounded mechanics, not a listening, fingering, or
// device test. Literal witnesses here never derive pitches, roles or frame
// ranges from CASES, TUNINGS, readNote, or the game's own grader.
const A=require('node:assert/strict'), F=require('node:fs/promises');
const P=require('node:path'), PW=require('playwright');
const {createServer}=require('node:http'), {createHash}=require('node:crypto');
const engine=process.env.QA_BROWSER||process.env.QA_ENGINE||'chromium';
const route='/string-harmonic-luthier.html';
const RATE=48000, PAD=4096;
const cases=Object.freeze({
 guide:{frames:72000,ranges:[[4800,16800],[24000,39000],[47040,63120]],written:[57,59,55],actual:[55,57,55],
  correct:[['I',0],['I',2],['II',5]]},
 transfer:{frames:86400,ranges:[[3600,16320],[21840,39120],[50760,75000]],written:[57,55,60],actual:[55,55,58],
  correct:[['I',0],['II',5],['I',3]],swap:[['II',5],['I',0],['I',3]]}
});
const knownAssets=['/src/cello-retune-bench-model.js','/src/cello-retune-bench.css','/src/cello-retune-bench.js'].sort();
const widths={standard:320,fallback:264};
const MIME={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8',
 '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const paths=a=>[...new Set(a.filter(x=>x.startsWith('/src/cello-retune-bench')))].sort();

async function serve(){
 const root=await F.realpath(process.env.QA_STATIC_DIR||process.env.QA_APP_ROOT||P.resolve(__dirname,'..'));
 const roomBytes=await F.readFile(P.join(root,route));
 const n=process.env.QA_PORT||'0';
 A.match(n,/^\d{1,5}$/); const port=Number(n); A.ok(port<=65535);
 const s=createServer(async(req,res)=>{
  try{
   if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end();
   let x=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
   if(x==='/favicon.ico')return res.writeHead(204).end();
   if(x==='/')x='/index.html';
   if(x!==route&&x!=='/index.html'&&x!=='/styles.css'&&!/^\/(?:src|assets)\//.test(x))
    return res.writeHead(404).end();
   const f=await F.realpath(P.resolve(root,'.'+x)), type=MIME[P.extname(f)];
   if(!f.startsWith(root+P.sep)||!type)return res.writeHead(404).end();
   const bytes=await F.readFile(f);
   return res.writeHead(200,{'Content-Type':type,'Content-Length':bytes.length,'Cache-Control':'no-store'})
    .end(req.method==='HEAD'?undefined:bytes);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise((ok,no)=>s.once('error',no).listen(port,'127.0.0.1',ok));
 return {s,origin:'http://127.0.0.1:'+s.address().port,roomSha256:hash(roomBytes)};
}

function instrumentation({noCanvas}){
 const q=window.__crbQA={starts:[],ends:[],stops:[],forgedEnds:[],nodes:[],contexts:0,inputs:[],effects:[]};
 if(noCanvas){
  const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...a){return this.id==='crb-scene'?null:get.apply(this,a);};
 }
 for(const event of ['click','keydown','touchstart']){
  document.addEventListener(event,e=>{
   const el=e.target?.closest?.('button,summary,a,canvas'), id=el?.id;
   if(id?.startsWith('crb-')||el?.hasAttribute('data-crb-string')||el?.hasAttribute('data-crb-stop'))
    q.inputs.push([event,id||el?.outerHTML.slice(0,120),e.isTrusted,e.key||'']);
  },{passive:true,capture:true});
 }
 const Audio=window.AudioContext||window.webkitAudioContext;
 if(typeof Audio==='function'){
  const traced=new Proxy(Audio,{construct(target,args,newTarget){q.contexts++;return Reflect.construct(target,args,newTarget);}});
  if(window.AudioContext)window.AudioContext=traced;
  else window.webkitAudioContext=traced;
 }
 const track=(proto,keys)=>{
  for(const key of keys){const native=proto?.[key];if(typeof native==='function'){
   proto[key]=function(...args){q.effects.push(key);return native.apply(this,args);};
  }}
 };
 track(Storage.prototype,['setItem','removeItem','clear']);
 track(History.prototype,['pushState','replaceState']);
 track(window.IDBFactory?.prototype,['open','deleteDatabase']);
 track(HTMLMediaElement.prototype,['play']);
 track(window.Navigator?.prototype,['sendBeacon']);
 if(navigator.mediaDevices&&typeof navigator.mediaDevices.getUserMedia==='function'){
  navigator.mediaDevices.getUserMedia=()=>{q.effects.push('getUserMedia');return Promise.reject(Error('No physical device needed'));};
 }
 const create=BaseAudioContext.prototype.createBufferSource;
 const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
 BaseAudioContext.prototype.createBufferSource=function(...args){
  const node=create.apply(this,args);
  if(Offline&&this instanceof Offline)return node;
  let id;
  const start=node.start.bind(node),stop=node.stop.bind(node);
  node.start=function(...params){
   const result=start(...params);id=q.starts.length;
   q.starts.push({args:params,contextRate:this.context?.sampleRate,rate:node.buffer?.sampleRate,
    channels:node.buffer?.numberOfChannels,samples:node.buffer?.getChannelData(0).slice()});
   q.nodes[id]=node;
   node.addEventListener('ended',e=>(e.isTrusted?q.ends:q.forgedEnds).push(id));
   return result;
  };
  node.stop=function(...params){q.stops.push(id);return stop(...params);};
  return node;
 };
}

// Compute precise expected data from independently listed note witnesses.
function expectedPcm(brief,pitches){
 const pcm=new Float32Array(brief.frames);
 for(const [slot,[start,end]] of brief.ranges.entries()){
  const midi=pitches[slot];
  if(midi===null)continue;
  const ang=2*Math.PI*440*Math.pow(2,(midi-69)/12)/48000, last=end-start-1;
  for(let t=1;t<last;t++){
   const envelope=Math.min(t/720,1,(last-t)/1440);
   pcm[start+t]=envelope*(.21*Math.sin(ang*t)+.045*Math.sin(2*ang*t));
  }
 }
 return pcm;
}
function compare(actual,expected,pad=0){
 if(!actual||actual.length!==expected.length+2*pad)throw Error('Incorrect PCM frame count');
 let error=0,bleed=0,energy=0;
 for(let i=0;i<actual.length;i++){
  const value=actual[i],want=expected[i-pad]??0;
  if(!Number.isFinite(value))throw Error('Unexpected nonfinite PCM at '+i);
  error=Math.max(error,Math.abs(value-want));
  if(want===0&&value!==0)bleed++;
  energy+=value*value;
 }
 return {frames:actual.length,max:error,bleed,energy};
}
function assertPcm(x,label,nonzero=true){
 A.ok(x.max<2e-7&&x.bleed===0&&(!nonzero||x.energy>5),label+' '+JSON.stringify(x));
}
function equalPcm(a,b){return a.length===b.length&&a.every((x,i)=>Object.is(x,b[i]));}

const el=(p,id)=>p.locator('#crb-'+id);
const click=(l,touch=false)=>touch?l.tap():l.press('Enter');
const state=p=>el(p,'preview-proof').getAttribute('data-state');
const valid=p=>el(p,'result').getAttribute('data-passed');
const count=(p,k)=>p.evaluate(k=>window.__crbQA[k].length,k);
const wait=(p,f,a)=>p.waitForFunction(f,a,{timeout:8500});
const sync=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const absent=v=>v!=='true'&&v!=='false';

async function selectAction(p,string,stop,touch){
 if(touch){
  const canvas=el(p,'scene');
  await canvas.scrollIntoViewIfNeeded();await sync(p);
  const zones=await canvas.evaluate(e=>JSON.parse(e.dataset.hitZones));
  const chosen=zones.find(z=>z.string===string&&z.stop===stop);
  A.ok(chosen&&chosen.w>=43.99&&chosen.h>=43.99,'No compliant hit target '+string+'/'+stop);
  await canvas.tap({position:{x:chosen.x+chosen.w/2,y:chosen.y+chosen.h/2}});
 }else{
  await click(p.locator('[data-crb-string="'+string+'"]'));
  await click(p.locator('[data-crb-stop="'+stop+'"]'));
 }
 A.equal(await el(p,'selection').getAttribute('data-string'),string);
 A.equal(await el(p,'selection').getAttribute('data-stop'),String(stop));
}
async function readRow(p,i){
 return p.locator('#crb-rows [data-crb-note="'+i+'"]').evaluate(e=>{
  const {string,stop,writtenMidi,soundingMidi}=e.dataset;
  return [string,stop,writtenMidi,soundingMidi];
 });
}
async function assign(p,i,string,stop,touch){
 await click(el(p,'cue-'+i),touch);
 const before=await readRow(p,i);
 await selectAction(p,string,stop,touch);
 A.deepEqual(await readRow(p,i),before,'Choosing position silently wrote score');
 if(i===0){
  await p.evaluate(()=>document.querySelector('#crb-write').click());
  A.deepEqual(await readRow(p,i),before,'Synthetic write changed score');
 }
 await click(el(p,'write'),touch);
}
async function verifyRows(p,entries){
 for(const [i,row] of entries.entries())A.deepEqual(await readRow(p,i),row.map(String),'Written/sounding row '+i);
}
async function verifyScore(p,lens,midis){
 const rows=await p.locator('#crb-score li').evaluateAll(nodes=>nodes.map(e=>[e.dataset.lens,Number(e.dataset.midi)]));
 A.deepEqual(rows,midis.map(midi=>[lens,midi]));
}
async function sequence(p,notes,touch){
 for(const [i,[string,stop]] of notes.entries())await assign(p,i,string,stop,touch);
}
async function check(p,expected,touch){
 await click(el(p,'check'),touch);
 A.equal(await valid(p),String(expected.pass));
 A.equal(await el(p,'result').getAttribute('data-modality'),'notation');
 for(const [key,value] of Object.entries(expected))if(key!=='pass'){
  const criterion=el(p,'result').locator('[data-crb-criterion="'+key+'"]');
  A.equal(await criterion.getAttribute('data-pass'),String(value),'Criterion '+key);
 }
}
async function testLayout(p,{width,forced,noCanvas}){
 await sync(p);
 const info=await p.evaluate(()=>{
  const rect=e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height];};
  const canvas=document.querySelector('#crb-scene'), fallback=document.querySelector('#crb-fallback');
  return {width:innerWidth,content:document.documentElement.scrollWidth,
   showsCanvas:!!canvas?.getClientRects().length,showsFallback:!!fallback?.getClientRects().length,
   c:rect(canvas),hits:canvas.dataset.hitZones?JSON.parse(canvas.dataset.hitZones):[],
   controls:[...document.querySelectorAll('#crb-door :is(button,summary,select,a[href])')]
    .filter(e=>e.getClientRects().length).map(e=>[e.id||e.textContent,...rect(e)])};
 });
 A.equal(info.width,width);A.equal(info.content,width);
 A.equal(info.showsCanvas,!forced&&!noCanvas);A.equal(info.showsFallback,!!(forced||noCanvas));
 A.ok(info.controls.length>=12,'Not enough measured native targets');
 for(const [id,x,y,w,h] of info.controls)
  A.ok(w>=43.99&&h>=43.99&&x>=-.1&&x+w<=width+.1,'Native target size or overflow: '+id+' '+[x,y,w,h]);
 if(info.showsCanvas){
  A.deepEqual(info.hits.map(z=>z.string+'/'+z.stop).sort(),['I','II'].flatMap(k=>[0,2,3,5].map(v=>k+'/'+v)).sort());
  for(const z of info.hits)
   A.ok(z.w>=43.99&&z.h>=43.99&&z.x>=-.1&&z.y>=-.1&&z.x+z.w<=info.c[2]+.2&&z.y+z.h<=info.c[3]+.2,JSON.stringify(z));
 }
 return {min:Math.min(...info.controls.map(c=>Math.min(c[3],c[4]))),
  minZone:info.showsCanvas?Math.min(...info.hits.map(z=>Math.min(z.w,z.h))):null};
}
async function preview(p,id,kind,pitches,{stop=false,forged=false,touch=true}={}){
 const at=await count(p,'starts');
 await click(el(p,'play-'+kind),touch);
 await wait(p,at=>window.__crbQA?.starts.length===at+1,at);
 A.equal(await state(p),'playing');
 if(forged){
  await p.evaluate(at=>window.__crbQA.nodes[at].dispatchEvent(new Event('ended')),at);
  A.equal(await count(p,'forgedEnds'),1);A.equal(await state(p),'playing','Synthetic ended granted completion');
 }
 if(stop){
  await click(el(p,'stop'),touch);
  await wait(p,at=>window.__crbQA.stops.includes(at),at);
  A.equal(await state(p),'stopped');
 }else{
  await wait(p,at=>window.__crbQA.ends.includes(at)&&document.querySelector('#crb-preview-proof')?.dataset.state==='complete',at);
  A.equal(await el(p,'preview-proof').getAttribute('data-kind'),kind);
  A.equal(await p.evaluate(at=>window.__crbQA.stops.includes(at),at),false);
 }
 const copy=await p.evaluate(({at,brief,pitches,expected,cmp})=>{
  const data=window.__crbQA.starts[at], render=(0,eval)('('+expected+')'), compare=(0,eval)('('+cmp+')');
  return {rate:data.rate,channels:data.channels,args:data.args,pcm:compare(data.samples,render(brief,pitches))};
 },{at,brief:cases[id],pitches,expected:expectedPcm.toString(),cmp:compare.toString()});
 A.equal(copy.rate,RATE);A.equal(copy.channels,1);
 A.ok(copy.args.length===1&&copy.args.every(Number.isFinite),'Not a single hard-bounded native source');
 assertPcm(copy.pcm,id+'/'+kind);return {index:at,...copy.pcm};
}

async function exhaustiveAndOffline(p){
 const report=await p.evaluate(async({cases,PAD,expected,cmp,equal})=>{
  const renderer=(0,eval)('('+expected+')'), compare=(0,eval)('('+cmp+')'), same=(0,eval)('('+equal+')');
  const M=await import('/src/cello-retune-bench-model.js');
  const check=(value,reason)=>{if(!value)throw Error(reason);};
  const options=['I','II'].flatMap(k=>[0,2,3,5].map(v=>[k,v]));
  let drafts=0,passes=0,samePitchWrongActions=0;
  for(const [id,book] of Object.entries(cases))for(const tuning of ['standard','drop'])
   for(const a of options)for(const b of options)for(const c of options){
    const notes=[a,b,c],d={tuning,notes:notes.map(([string,stop])=>({string,stop}))};
    const grade=M.evaluateDraft(id,d),pitch=notes.map(([string,stop])=>(string==='II'?50:tuning==='drop'?55:57)+stop);
    const written=notes.map(([string,stop])=>(string==='II'?50:57)+stop);
    const soundingOK=pitch.every((m,i)=>m===book.actual[i]), writtenOK=id==='transfer'?null:written.every((m,i)=>m===book.written[i]);
    const actionOK=notes.every(([k,s],i)=>k===book.correct[i][0]&&s===book.correct[i][1]);
    const passed=tuning==='drop'&&soundingOK&&writtenOK!==false&&actionOK;
    check(grade.complete&&grade.tuningOK===(tuning==='drop')&&grade.soundingOK===soundingOK&&grade.writtenOK===writtenOK&&
     grade.actionOK===actionOK&&grade.passed===passed,'Incorrect draft grade '+JSON.stringify({id,tuning,notes,grade}));
    drafts++;if(passed)passes++;if(tuning==='drop'&&soundingOK&&!actionOK)samePitchWrongActions++;
   }
  const vectors=[
   ['guide','drop','reference',cases.guide.correct,[55,57,55]],
   ['guide','drop','draft',cases.guide.correct,[55,57,55]],
   ['guide','standard','draft',cases.guide.correct,[57,59,55]],
   ['guide','drop','draft',[['I',0],null,['II',5]],[55,null,55]],
   ['guide','standard','draft',[null,null,null],[null,null,null]],
   ['transfer','drop','reference',cases.transfer.correct,[55,55,58]],
   ['transfer','drop','draft',cases.transfer.correct,[55,55,58]],
   ['transfer','drop','draft',cases.transfer.swap,[55,55,58]],
   ['transfer','standard','draft',cases.transfer.correct,[57,55,60]],
  ];
  const C=window.OfflineAudioContext||window.webkitOfflineAudioContext,rows=[],captures=[];
  for(const [id,tuning,kind,notes,pitches] of vectors){
   const d={tuning,notes:notes.map(x=>x&&{string:x[0],stop:x[1]})};
   const plan=M.createPlan(id,d,kind),book=cases[id];
   check(plan.sampleRate===48000&&plan.frameCount===book.frames,'Wrong plan extent');
   check(JSON.stringify(plan.events.map(e=>[e.midi,e.startFrame,e.endFrame]))===
    JSON.stringify(pitches.flatMap((m,i)=>m===null?[]:[[m,...book.ranges[i]]])),'Model moved pitch, gap, or absolute cue');
   const ctx=new C(1,book.frames+2*PAD,48000);
   const samples=M.renderPCM(plan),buf=ctx.createBuffer(1,book.frames,48000);
   buf.copyToChannel(samples,0);
   const src=ctx.createBufferSource();src.buffer=buf;src.connect(ctx.destination);src.start(PAD/48000);
   const native=(await ctx.startRendering()).getChannelData(0);
   rows.push(compare(native,renderer(book,pitches),PAD));
   captures.push(native);
  }
  return {drafts,passes,samePitchWrongActions,rows,identical:same(captures[6],captures[7])};
 },{cases,PAD,expected:expectedPcm.toString(),cmp:compare.toString(),equal:equalPcm.toString()});
 A.equal(report.drafts,2048);A.equal(report.passes,2);A.ok(report.samePitchWrongActions>=2);A.equal(report.identical,true);
 A.equal(report.rows.length,9);
 for(const [i,x] of report.rows.entries())assertPcm(x,'offline '+i,i!==4);
 A.equal(report.rows[4].energy,0);
 return {drafts:report.drafts,passes:report.passes,foilDrafts:report.samePitchWrongActions,
  renders:report.rows.length,frames:report.rows.reduce((n,x)=>n+x.frames,0),max:Math.max(...report.rows.map(x=>x.max)),
  sameSoundFoil:report.identical};
}

async function legacy(p){
 return p.evaluate(()=>['shl-guide','shl-transfer','shl-rows','shl-check'].map(id=>{
  const el=document.getElementById(id);return [id,el?.getAttribute('aria-pressed'),el?.disabled??null,el?.textContent];
 }));
}
async function open(p,touch){
 await click(el(p,'open'),touch);await el(p,'mode-guide').waitFor({state:'visible'});
}
async function testCase(browser,origin,roomSha256,o){
 const p=await browser.newPage({viewport:{width:o.width,height:700},hasTouch:!!o.touch,
  forcedColors:o.forced?'active':'none',reducedMotion:o.touch?'no-preference':'reduce'});
 const requests=[],errors=[],external=[];
 p.setDefaultTimeout(8500);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+new URL(r.url()).pathname);});
 p.on('request',r=>requests.push(new URL(r.url()).pathname));
 try{
  await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();external.push(u.href);return r.abort();});
  await p.addInitScript(instrumentation,{noCanvas:!!o.noCanvas});
  const doc=await p.goto(origin+route); A.equal(doc?.status(),200);A.equal(hash(await doc.body()),roomSha256);
  const ua=await p.evaluate(()=>navigator.userAgent);
  A.ok(engine==='chromium'?/\b(?:Headless)?Chrome\//.test(ua):/\bVersion\/[\d.]+.*\bSafari\//.test(ua)&&!/\b(?:Headless)?Chrome\//.test(ua));
  if(o.forced)A.equal(await p.evaluate(()=>matchMedia('(forced-colors: active)').matches),true);
  await wait(p,()=>document.querySelectorAll('#shl-rows li').length>0);
  const prior=await legacy(p),effects=await count(p,'effects');
  A.equal(await el(p,'door').getAttribute('open'),null);A.deepEqual(paths(requests),[]);
  await p.evaluate(()=>{document.querySelector('#crb-open').click();document.querySelector('#crb-door').open=true;});await sync(p);
  A.deepEqual(paths(requests),[],'Synthetic door loaded assets');
  A.equal(await el(p,'scene').count(),0);
  await p.evaluate(()=>{document.querySelector('#crb-door').open=false;});
  await click(el(p,'jump'),o.touch);
  A.equal(await el(p,'door').getAttribute('open'),null);A.deepEqual(paths(requests),[]);
  await open(p,o.touch);
  A.deepEqual(paths(requests),knownAssets);
  A.equal(await p.evaluate(()=>window.__crbQA.contexts),0,'Open initialized audio without preview');
  A.equal(await state(p),'idle');A.ok(absent(await valid(p)));
  A.equal(await el(p,'tuning-standard').getAttribute('aria-pressed'),'true');
  A.match(await el(p,'open-pitches').innerText(),/I A3.*II D3/);
  A.equal(await el(p,'check').isDisabled(),true);
  await verifyScore(p,'written',[57,59,55]);
  const layout=await testLayout(p,o);
  const G=cases.guide,T=cases.transfer;
  const rows=(data,w,s)=>data.map(([k,t],i)=>[k,t,w[i],s[i]]);
  let offline=null, liveFrames=0;
  await p.evaluate(()=>{document.querySelector('#crb-tuning-drop').click();document.querySelector('#crb-play-reference').click();});
  A.equal(await el(p,'tuning-standard').getAttribute('aria-pressed'),'true');A.equal(await count(p,'starts'),0);
  await sequence(p,G.correct,o.touch);
  await verifyRows(p,rows(G.correct,[57,59,55],[57,59,55]));
  await check(p,{pass:false,tuning:false,written:true,sounding:false,action:true},o.touch);
  await click(el(p,'tuning-drop'),o.touch);
  A.match(await el(p,'open-pitches').innerText(),/I G3.*II D3/);
  await verifyScore(p,'written',[57,59,55]);
  A.ok(absent(await valid(p)),'Retune kept stale assessment');
  await verifyRows(p,rows(G.correct,[57,59,55],[55,57,55]));
  if(o.touch){
   const reference=await preview(p,'guide','reference',G.actual,{stop:true,forged:true});liveFrames+=reference.frames;
   const guide=await preview(p,'guide','draft',G.actual);liveFrames+=guide.frames;
   A.ok(absent(await valid(p)),'Audio completion substituted for explicit grading');
  }
  await check(p,{pass:true,tuning:true,written:true,sounding:true,action:true},o.touch);
  await click(el(p,'mode-transfer'),o.touch);
  A.ok(absent(await valid(p)));A.equal(await el(p,'mode-transfer').getAttribute('aria-pressed'),'true');
  await verifyScore(p,'concert',[55,55,58]);
  await click(el(p,'tuning-drop'),o.touch);
  await sequence(p,T.swap,o.touch);
  await verifyRows(p,rows(T.swap,[55,57,60],[55,55,58]));
  let swap,correct;
  if(o.touch){swap=await preview(p,'transfer','draft',T.actual);liveFrames+=swap.frames;}
  await p.evaluate(()=>document.querySelector('#crb-check').click());
  A.ok(absent(await valid(p)),'Synthetic check granted a grade');
  await check(p,{pass:false,tuning:true,sounding:true,action:false},o.touch);
  A.equal(await el(p,'result').locator('[data-crb-criterion=written]').count(),0,'Concert score imposed a written score requirement');
  await assign(p,0,'I',0,o.touch);A.ok(absent(await valid(p)),'New action kept old failed assessment');
  await assign(p,1,'II',5,o.touch);
  await verifyRows(p,rows(T.correct,[57,55,60],[55,55,58]));
  if(o.touch){
   correct=await preview(p,'transfer','draft',T.actual);liveFrames+=correct.frames;
   A.equal(await p.evaluate(([a,b])=>{
    const x=window.__crbQA.starts[a].samples,y=window.__crbQA.starts[b].samples;
    return x.length===y.length&&x.every((v,i)=>Object.is(v,y[i]));
   },[swap.index,correct.index]),true,'Native correct and swapped takes must sound exactly the same');
  }
  await check(p,{pass:true,tuning:true,sounding:true,action:true},o.touch);
  if(o.touch){
   const idx=await count(p,'starts');
   await click(el(p,'play-draft'),true);await wait(p,x=>window.__crbQA.starts.length===x+1,idx);
   await click(el(p,'close'),true);await wait(p,x=>window.__crbQA.stops.includes(x),idx);
   A.equal(await el(p,'door').getAttribute('open'),null);
   await open(p,true);A.equal(await count(p,'starts'),idx+1);
  }else{
   await click(el(p,'open'));
   A.equal(await el(p,'door').getAttribute('open'),null);
   await open(p,false);
   A.equal(await count(p,'starts'),0);A.equal(await p.evaluate(()=>window.__crbQA.contexts),0);
   await click(el(p,'close'));await wait(p,()=>document.activeElement?.id==='crb-open');
  }
  A.equal(await el(p,'mode-guide').getAttribute('aria-pressed'),'true');
  A.equal(await el(p,'tuning-standard').getAttribute('aria-pressed'),'true');A.ok(absent(await valid(p)));
  A.equal(await state(p),'idle');
  for(let i=0;i<3;i++)A.ok(!(await readRow(p,i))[0],'Closed deck retained string role');
  if(o.touch)offline=await exhaustiveAndOffline(p);
  const trace=await p.evaluate(()=>window.__crbQA.inputs);
  if(o.touch)A.ok(trace.filter(x=>x[0]==='touchstart'&&x[1]==='crb-scene'&&x[2]).length>=8,'No genuine projected touch sequence observed');
  else A.ok(trace.some(x=>x[0]==='keydown'&&x[1]==='crb-check'&&x[2]&&x[3]==='Enter'),'No genuine keyboard grading observed');
  A.equal(await count(p,'effects'),effects,'Optional annex wrote local history, storage or media state');
  A.deepEqual(await legacy(p),prior,'Annex altered existing harmonics lesson');
  A.deepEqual(errors,[]);A.deepEqual(external,[]);
  return {engine,version:browser.version(),package:process.env.QA_STATIC_DIR?'static':'source',roomSha256,width:o.width,
   touch:!!o.touch,noCanvas:!!o.noCanvas,forced:!!o.forced,...layout,liveFrames,
   nativeStarts:await count(p,'starts'),nativeStops:await count(p,'stops'),nativeForgedEnds:await count(p,'forgedEnds'),
   distinctActionGate:true,privateColdOpen:true,legacyUnchanged:true,offline};
 }finally{await p.close();}
}

(async()=>{
 A.ok(['chromium','webkit'].includes(engine));
 const {s,origin,roomSha256}=await serve();
 let browser;
 try{
  browser=await PW[engine].launch({executablePath:process.env.BROWSER_EXECUTABLE||process.env.BROWSER_EXECUTABLE_PATH||undefined,
   ...(engine==='chromium'?{args:['--no-sandbox','--disable-dev-shm-usage']}: {})});
  A.equal(browser.browserType().name(),engine);
  for(const o of [{width:widths.standard,touch:true},{width:widths.fallback,noCanvas:true},{width:widths.fallback,forced:true}]){
   const result=await testCase(browser,origin,roomSha256,o);
   console.log(JSON.stringify({suite:'M449 cello retune bench',...result}));
  }
 }finally{try{await browser?.close();}finally{await new Promise((ok,no)=>s.close(e=>e?no(e):ok()));}}
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
