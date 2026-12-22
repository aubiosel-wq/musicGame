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
const ids=['middle','upper','probe'],strings=['one','two','three'];
const variants={middle:['home','up-half','up-whole'],upper:['home','down-half','down-whole'],probe:strings};
const cases={
 guide:{home:[60,65,72],windows:[[80,480],[560,960],[1040,1440]],duration:1560},
 transfer:{home:[62,67,74],windows:[[80,520],[600,1040],[1120,1560]],duration:1680}
};
const el=(p,id)=>p.locator('#st-'+id),stage=p=>p.locator('canvas#st-stage');
const poll={polling:20,timeout:6500};
const emptyDraft=['','',''];
const goodGuide=['up-whole','home','two'],goodTransfer=['home','down-whole','three'];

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
 const q=window.shamisenQA={touch:[],click:[],key:[],starts:[],stops:[],ends:[],contexts:0,
  race:null,paint:null};
 if(noCanvas)HTMLCanvasElement.prototype.getContext=()=>null;
 // An inline language span may be the hit node inside the native button.
 const controlId=e=>e.target.matches('button > span[lang="ja"]')?e.target.parentElement.id:e.target.id;
 document.addEventListener('pointerdown',e=>{
  if(e.isTrusted&&e.pointerType==='touch')q.touch.push(controlId(e));
 },true);
 document.addEventListener('click',e=>{if(e.isTrusted)q.click.push(controlId(e));},true);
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
  assert.equal((await page.goto(app.origin+'/shamisen-tuning-studio.html')).status(),200);
  await page.waitForFunction(()=>document.querySelector('#st-app')?.dataset.case==='guide'&&
    !!document.querySelector('#st-choice-middle-home'),null,poll);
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
  const q=id=>document.getElementById('st-'+id),a=q('app').dataset,b=q('audio').dataset,
   r=q('receipt').dataset;
  return {caseId:a.case,station:a.station,anchor:q('anchor').textContent,draft:axes.map(x=>a[x]??''),
   audio:{state:b.state,scope:b.scope??'',reference:b.heardReference,draft:b.heardDraft,probe:b.heardProbe},
   grade:{state:r.state,first:r.first??'',axes:axes.map(x=>q('grade-'+x).dataset.correct??'')}};
 },ids);
}
const counters=p=>p.evaluate(()=>{
 const q=shamisenQA;return {touch:q.touch.length,click:q.click.length,key:q.key.length,
  starts:q.starts.length,ends:q.ends.length,stops:q.stops.length,contexts:q.contexts};
});
async function native(p,id,{key='Enter',focused=true,target=44}={}){
 const l=el(p,id),before=await counters(p),n=await l.evaluate(e=>e.tagName);
 const box=await l.boundingBox();
 assert.ok(box&&box.width>=target&&box.height>=target,id+' is clipped or undersized: '+JSON.stringify(box));
 assert.ok(n==='BUTTON'||n==='INPUT',id+' is not a native control');
 await l.press(key);
 const a=await p.evaluate(v=>[shamisenQA.key.slice(v.key),shamisenQA.click.slice(v.click)],before);
 assert.deepEqual(a,[[[key==='Space'?' ':key,key,'st-'+id]],['st-'+id]],'trusted native activation '+id);
 if(focused)assert.equal(await l.evaluate(e=>document.activeElement===e),true,'lost keyboard focus '+id);
}
async function tapButton(p,id,options={}){
 const l=el(p,id),before=await counters(p);
 const box=await l.boundingBox();assert.ok(box&&box.width>=44&&box.height>=44,id+' undersized');
 await l.tap(options);
 const a=await p.evaluate(v=>[shamisenQA.touch.slice(v.touch),shamisenQA.click.slice(v.click)],before);
 assert.deepEqual(a,[['st-'+id],['st-'+id]],'trusted button touch '+id);
}
async function targets(p,station){
 const expected=ids.map(x=>'station-'+x).concat(variants[station].map(x=>'choice-'+station+'-'+x));
 await stage(p).waitFor();
 await p.waitForFunction(x=>{
  const c=document.querySelector('canvas#st-stage');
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
 assert.deepEqual(await p.evaluate(v=>[shamisenQA.touch.slice(v.touch),shamisenQA.click.slice(v.click)],before),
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
   window.shamisenQA.race={oldWidth:old.width,newWidth:now.width,
    stable:old.x===now.x&&old.y===now.y&&old.height===now.height&&stored===n.dataset.targets,
    x:e.clientX-now.x,y:e.clientY-now.y};
  }
  n.addEventListener('pointerdown',shrink,{once:true,capture:true});
 },null);
 const t=await tapScene(p,target,true),w=await p.evaluate(()=>shamisenQA.race);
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



// Independent exact oscillator reference. Windows and pitches here are
// curriculum fixtures, never read from the room or its model exports.
async function readPCM(p,index,caseId,draft,{scope='all',paired=false}={}){
 const c=cases[caseId],expected=paired?[c.home,draft]:[draft];
 const proof=await p.evaluate(({index,c,expected,scope,strings})=>{
  const row=shamisenQA.starts[index];if(!row?.pcm)return null;
  const {pcm,rate,frames,channels}=row,n=Math.round(c.duration*rate/1000);
  const expectedFrames=n*expected.length,part=[[1,.34,.18,.07],[1,.39,.17,.08],[1,.42,.14,.06]];
  const amp=[.22,.20,.19],decay=[.265,.235,.205],attack=Math.round(.008*rate),release=Math.round(.052*rate);
  const toFrame=t=>Math.round(t*rate/1000);
  const output=new Float64Array(expectedFrames),mask=new Uint8Array(expectedFrames),tones=[];
  for(const [j,group] of expected.entries()){
   for(const [s,midi] of group.entries()){
    if(scope!=='all'&&strings[s]!==scope)continue;
    const [start,end]=c.windows[s].map(toFrame),hz=440*Math.pow(2,(midi-69)/12);
    const a=j*n+start,b=j*n+end;
    for(let sample=a;sample<b;sample++){
     const k=sample-a,t=k/rate,phase=2*Math.PI*hz*t;
     const sum=part[s].reduce((v,h,i)=>v+h*Math.sin((i+1)*phase),0);
     output[sample]=amp[s]*Math.exp(-t/decay[s])*Math.min(1,k/attack,(b-1-sample)/release)*sum;
     mask[sample]=1;
    }
    // A Hann projection tests the independently authored fundamental in
    // the steady segment, separate from a sample-by-sample signal match.
    const settled=a+toFrame(38),len=b-settled-toFrame(60);
    function magnitude(f){
     const w=2*Math.PI*f/rate;let sin=0,cos=0;
     for(let i=0;i<len;i++){
      const v=pcm[settled+i]*(.5-.5*Math.cos(2*Math.PI*i/(len-1)));
      sin+=v*Math.sin(w*i);cos+=v*Math.cos(w*i);
     }
     return Math.hypot(sin,cos);
    }
    const probe=[midi-2,midi-1,midi,midi+1,midi+2].map(m=>[m,magnitude(440*Math.pow(2,(m-69)/12))]);
    probe.sort((a,b)=>b[1]-a[1]);
    tones.push({string:strings[s],midi:probe[0][0],target:midi,dominance:probe[0][1]/probe[1][1]});
   }
  }
  let max=0,nonFinite=0,peak=0,expectedSilent=0,actualSilent=0;
  for(let i=0;i<pcm.length;i++){
   if(!Number.isFinite(pcm[i]))nonFinite++;
   peak=Math.max(peak,Math.abs(pcm[i]));
   max=Math.max(max,Math.abs(pcm[i]-output[i]));
   if(!mask[i]){expectedSilent++;if(pcm[i]===0)actualSilent++;}
  }
  return {rate,frames,expectedFrames,channels,max,nonFinite,peak,expectedSilent,actualSilent,tones,scope,paired:expected.length===2};
 },{index,c,expected,scope,strings});
 assert.ok(proof,'native buffer source was not captured');
 assert.deepEqual([proof.rate,proof.channels,proof.frames],[48000,1,proof.expectedFrames]);
 assert.equal(proof.nonFinite,0);assert.equal(proof.actualSilent,proof.expectedSilent);
 assert.ok(proof.peak>.08&&proof.peak<.5,JSON.stringify(proof));
 assert.ok(proof.max<1.5e-7,'actual PCM not equal to frozen string/pitch/slot oracle '+JSON.stringify(proof));
 for(const t of proof.tones){assert.equal(t.midi,t.target);assert.ok(t.dominance>2,JSON.stringify(t));}
 return {case:caseId,...proof};
}
async function compareWindow(p,one,two,caseId,string,{equal=true,firstPass=0,secondPass=0}={}){
 const row=cases[caseId],s=caseId&&strings.indexOf(string);
 const proof=await p.evaluate(({one,two,window,duration,firstPass,secondPass})=>{
  const a=shamisenQA.starts[one]?.pcm,b=shamisenQA.starts[two]?.pcm;
  if(!a||!b)return null;
  const start=window[0]*48,count=(window[1]-window[0])*48;
  const x=new Uint32Array(a.buffer,a.byteOffset,a.length),y=new Uint32Array(b.buffer,b.byteOffset,b.length);
  let changes=0;
  for(let k=0;k<count;k++)if(x[firstPass*duration*48+start+k]!==y[secondPass*duration*48+start+k])changes++;
  return {count,changes};
 },{one,two,window:row.windows[s],duration:row.duration,firstPass,secondPass});
 assert.ok(proof&&proof.count>0);
 if(equal)assert.equal(proof.changes,0,'unchanged string changed PCM bits '+string);
 else assert.ok(proof.changes>proof.count/2,'changed string did not alter the requested window '+string);
 return {string,...proof};
}
async function blank(p,which,audioState='idle'){
 const s=await snap(p);
 assert.equal(s.caseId,which);assert.deepEqual(s.draft,emptyDraft);
 assert.equal(s.anchor,which==='guide'?'C4':'D4');
 assert.ok(await el(p,'result').isHidden(),'revealed an unsubmitted real pitch');
 assert.deepEqual(s.grade,{state:'idle',first:'',axes:emptyDraft});
 assert.deepEqual([s.audio.reference,s.audio.draft,s.audio.probe],['0','0','0']);
 assert.equal(s.audio.state,audioState);
 for(const id of ['assess','play-draft','play-probe','stop'])assert.ok(await el(p,id).isDisabled(),id+' enabled at blank draft');
 assert.ok(await el(p,'play-reference').isEnabled(),'reference unavailable on entry');
}
const activate=(mode,area)=>mode==='canvas'?(area==='board'?tapScene:tapButton):native;
async function station(p,mode,axis){
 const before=await snap(p);
 if(before.station===axis)return;
 await activate(mode,'board')(p,'station-'+axis);
 const after=await snap(p);
 assert.equal(after.station,axis);
 assert.deepEqual(after.draft,before.draft,'station browse wrote one of the scored choices');
 assert.deepEqual(after.grade,before.grade,'station browse graded or reset');
}
async function choose(p,mode,axis,value){
 const index=ids.indexOf(axis);assert.ok(index>=0);
 await station(p,mode,axis);
 const before=await snap(p);
 await activate(mode,'board')(p,'choice-'+axis+'-'+value,true);
 const now=await snap(p);
 assert.deepEqual(now.draft,before.draft.map((x,i)=>i===index?value:x),'choice changed another station');
 assert.equal(now.anchor,before.anchor,'one peg altered the fixed first string');
 if(before.draft[index]!==value)
  assert.deepEqual(now.grade,{state:'idle',first:before.grade.first,axes:emptyDraft},'edit retained an old grade');
}
async function write(p,mode,row){
 for(const [i,axis] of ids.entries())if(row[i]!==undefined)await choose(p,mode,axis,row[i]);
}
async function assess(p,mode,state,axes,first=state){
 const before=await snap(p),count=(await counters(p)).starts;
 await activate(mode)(p,'assess',{focused:false});
 const s=await snap(p);
 assert.deepEqual(s.grade,{state,first,axes:axes.map(x=>x?'1':'0')});
 assert.deepEqual(s.draft,before.draft,'grade rewrote draft');
 const result=el(p,'result');
 assert.ok(await result.isVisible());
 const midi=[...cases[s.caseId].home];
 midi[1]+={home:0,'up-half':1,'up-whole':2}[s.draft[0]];
 midi[2]+={home:0,'down-half':-1,'down-whole':-2}[s.draft[1]];
 assert.equal(await result.getAttribute('data-midi'),midi.join(','));
 assert.equal(await result.getAttribute('data-intervals'),[midi[1]-midi[0],midi[2]-midi[1]].join(','));
 assert.equal((await counters(p)).starts,count,'grade autoplayed');
}
async function begin(p,mode,scope){
 const before=await snap(p),counts=await counters(p);
 await activate(mode)(p,'play-'+scope,{focused:false});
 await p.waitForFunction(n=>shamisenQA.starts.length>n,counts.starts,poll);
 const now=await snap(p),fresh=await counters(p);
 assert.equal(fresh.starts,counts.starts+1,'trusted play did not schedule exactly one buffer');
 assert.deepEqual([now.audio.state,now.audio.scope],['playing',scope]);
 assert.deepEqual(now.grade,before.grade,'playback auto-assessed');
 return counts.starts;
}
async function complete(p,id,scope){
 await p.waitForFunction(({id,scope})=>
  shamisenQA.ends.some(x=>x.id===id&&x.trusted)&&document.querySelector('#st-audio').dataset.state==='ended'&&
  document.querySelector('#st-audio').dataset.scope===scope,{id,scope},poll);
 assert.equal((await snap(p)).audio[scope],'1');
 const end=await p.evaluate(id=>shamisenQA.ends.filter(x=>x.id===id),id);
 assert.equal(end.length,1);assert.equal(end[0].state,'running');
 assert.ok(await el(p,'stop').isDisabled(),'natural end left an active Stop');
}
async function stopped(p,id,scope,why){
 await p.waitForFunction(id=>shamisenQA.stops.includes(id),id,poll);
 assert.equal((await snap(p)).audio[scope],'0',why+' credited incomplete listening');
}
async function instrumentPatch(p){
 return stage(p).evaluate(c=>{
  const w=Math.floor(c.width*.8),h=Math.floor(c.height*.38);
  const a=c.getContext('2d').getImageData(Math.floor(c.width*.10),Math.floor(c.height*.33),w,h).data;
  return Array.from(a);
 });
}

async function canvasFlow(p){
 assert.equal((await counters(p)).contexts+(await counters(p)).starts,0,'entry initialized audio');
 await blank(p,'guide');assert.ok(await el(p,'fallback').isHidden());
 const mode='canvas',raw=[];
 const firstLayout=await targets(p,'middle'),raceWidths=await race(p,'choice-middle-up-whole');
 let id=await begin(p,mode,'reference');
 await station(p,mode,'upper');await complete(p,id,'reference');
 const guideReference=id;
 assert.deepEqual([(await snap(p)).audio.draft,(await snap(p)).audio.probe],['0','0']);
 raw.push(await readPCM(p,id,'guide',cases.guide.home));

 await write(p,mode,['up-half','home',undefined]);
 assert.ok(await el(p,'assess').isDisabled(),'peg settings did not wait for evidence choice before grading');
 assert.ok(await el(p,'play-draft').isEnabled(),'comparison requires an answer to the probe');
 await choose(p,mode,'probe','two');
 await assess(p,mode,'retry',[false,true,true]);
 id=await begin(p,mode,'draft');await tapButton(p,'stop');await stopped(p,id,'draft','manual Stop');
 raw.push(await readPCM(p,id,'guide',[60,66,72],{paired:true}));

 await station(p,mode,'middle');
 const before=await instrumentPatch(p);
 await choose(p,mode,'middle','up-whole');
 assert.notDeepEqual(await instrumentPatch(p),before,'physical instrument drawing did not respond to retuning');
 await choose(p,mode,'upper','down-whole');
 await assess(p,mode,'retry',[true,false,true]);
 id=await begin(p,mode,'draft');
 await choose(p,mode,'upper','home');await stopped(p,id,'draft','changing the upper peg');
 raw.push(await readPCM(p,id,'guide',[60,67,70],{paired:true}));
 await choose(p,mode,'probe','one');await assess(p,mode,'retry',[true,true,false]);
 await choose(p,mode,'probe','three');await assess(p,mode,'retry',[true,true,false]);

 const guideDraft=await begin(p,mode,'draft'),stopsBefore=(await counters(p)).stops;
 await station(p,mode,'middle');
 await choose(p,mode,'probe','one');
 assert.equal((await counters(p)).stops,stopsBefore,'a browse or probe-only decision cut unchanged draft audio');
 await complete(p,guideDraft,'draft');
 raw.push(await readPCM(p,guideDraft,'guide',[60,67,72],{paired:true}));
 const guideEquality=await Promise.all([
  compareWindow(p,guideReference,guideDraft,'guide','one',{secondPass:1}),
  compareWindow(p,guideReference,guideDraft,'guide','three',{secondPass:1}),
  compareWindow(p,guideReference,guideDraft,'guide','two',{equal:false,secondPass:1})
 ]);

 const guideUnchangedProbe=await begin(p,mode,'probe');await complete(p,guideUnchangedProbe,'probe');
 raw.push(await readPCM(p,guideUnchangedProbe,'guide',[60,67,72],{paired:true,scope:'one'}));
 const unchangedProbe=await compareWindow(p,guideUnchangedProbe,guideUnchangedProbe,'guide','one',{secondPass:1});
 await choose(p,mode,'probe','two');await assess(p,mode,'pass',[true,true,true],'retry');
 const guideChangedProbe=await begin(p,mode,'probe');await complete(p,guideChangedProbe,'probe');
 raw.push(await readPCM(p,guideChangedProbe,'guide',[60,67,72],{paired:true,scope:'two'}));
 const changedProbe=await compareWindow(p,guideChangedProbe,guideChangedProbe,'guide','two',{equal:false,secondPass:1});

 id=await begin(p,mode,'draft');
 const n=(await counters(p)).starts;
 await tapButton(p,'transfer');await stopped(p,id,'draft','switching a case');
 assert.equal((await counters(p)).starts,n,'switching case autoplayed');
 await blank(p,'transfer','stopped');
 await write(p,mode,['home','down-half','three']);
 await assess(p,mode,'retry',[true,false,true]);
 id=await begin(p,mode,'draft');await tapButton(p,'stop');await stopped(p,id,'draft','stopping transfer comparison');
 raw.push(await readPCM(p,id,'transfer',[62,67,73],{paired:true}));
 await choose(p,mode,'upper','down-whole');
 await choose(p,mode,'probe','two');await assess(p,mode,'retry',[true,true,false]);
 await choose(p,mode,'probe','one');await assess(p,mode,'retry',[true,true,false]);
 await choose(p,mode,'probe','three');await assess(p,mode,'pass',[true,true,true],'retry');

 await p.setViewportSize({width:365,height:760});await assertWidth(p,365);
 const next=await targets(p,'probe');assert.ok(next.w>firstLayout.w,'canvas did not resize');
 await station(p,mode,'middle');assert.deepEqual((await snap(p)).draft,goodTransfer);
 await p.setViewportSize({width:320,height:760});await assertWidth(p,320);
 const transferDraft=await begin(p,mode,'draft');await complete(p,transferDraft,'draft');
 raw.push(await readPCM(p,transferDraft,'transfer',[62,67,72],{paired:true}));
 const transferEquality=await Promise.all([
  compareWindow(p,transferDraft,transferDraft,'transfer','one',{secondPass:1}),
  compareWindow(p,transferDraft,transferDraft,'transfer','two',{secondPass:1}),
  compareWindow(p,transferDraft,transferDraft,'transfer','three',{equal:false,secondPass:1})
 ]);
 const transferProbe=await begin(p,mode,'probe');
 await choose(p,mode,'probe','two');await stopped(p,transferProbe,'probe','changing an isolated probe');
 await choose(p,mode,'probe','three');
 id=await begin(p,mode,'probe');await complete(p,id,'probe');
 raw.push(await readPCM(p,id,'transfer',[62,67,72],{paired:true,scope:'three'}));

 await tapButton(p,'guide');
 const returned=await snap(p);
 assert.deepEqual(returned.draft,goodGuide,'case roundtrip discarded original draft');
 assert.equal(returned.grade.first,'retry','case roundtrip overwrote original first grade');
 assert.deepEqual([returned.audio.reference,returned.audio.draft,returned.audio.probe],['0','0','0']);
 assert.equal(await el(p,'transfer').getAttribute('aria-pressed'),'false');

 const counts=await counters(p);
 return {viewport:320,raceWidths,staleWriteRejected:true,trustedTouches:counts.touch,nativeAudioStarts:counts.starts,
  independentFoils:['middle-half-not-whole','both-pegs-moved','guide-anchor-probe-insufficient','guide-other-peg-insufficient','upper-half-not-whole','transfer-middle-probe-insufficient','transfer-anchor-probe-insufficient'],
  firstStringImmutable:true,guideEquality,transferEquality,unchangedProbe,changedProbe,
  stationAndNonSonicProbePreserveDraftPlayback:true,probeChangeCancelsOnlyIsolatedPlayback:true,separateCaseFirstReceipt:true,
  raw,checkedSamples:raw.reduce((n,x)=>n+x.frames,0),maxPcmResidual:Math.max(...raw.map(x=>x.max))};
}

async function keyboardFlow(p){
 const mode='native';await blank(p,'guide');
 assert.ok(await stage(p).isHidden());assert.ok(await el(p,'fallback').isVisible());
 await native(p,'transfer',{focused:false});await blank(p,'transfer');
 assert.ok(await el(p,'hint').isHidden(),'guide evidence hint leaked into transfer');
 await write(p,mode,goodTransfer);
 const focus=await el(p,'choice-probe-three').evaluate(n=>({active:document.activeElement===n,outline:getComputedStyle(n).outlineStyle}));
 assert.ok(focus.active&&focus.outline!=='none','no visible native choice focus');
 await assess(p,mode,'pass',[true,true,true]);
 let id=await begin(p,mode,'probe');await native(p,'mute',{key:'Space',target:1});
 await stopped(p,id,'probe','muting');
 const n=(await counters(p)).starts;
 if(await el(p,'play-probe').isEnabled())await native(p,'play-probe',{focused:false});
 assert.equal((await counters(p)).starts,n,'muted play scheduled a buffer');
 await native(p,'mute',{key:'Space',target:1});
 id=await begin(p,mode,'probe');await complete(p,id,'probe');
 const raw=await readPCM(p,id,'transfer',[62,67,72],{paired:true,scope:'three'});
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
   limitation:'48 kHz synthesized PCM and trusted browser input; not a physical instrument, real hearing, teacher evaluation, or Safari/iPhone evidence.'}));
 }finally{try{await browser?.close();}finally{await app.close();}}
})().catch(e=>{console.error(e);process.exitCode=1;});
