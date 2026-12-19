'use strict';
// Exercise absolute Browser input, actual native schedules and current scope receipts.
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6471),root=process.env.QA_TREE||resolve(__dirname,'..');
const origin='http://127.0.0.1:'+port,route='/interpretation-rehearsal-pair.html',q=p=>id=>p.locator('#irp-'+id);
const near=(l,r,eps=.002)=>Math.abs(l-r)<eps;
async function open(browser,opts={}){
 const {width=1440,deny=false}=opts;
 const page=await browser.newPage({viewport:{width,height:width===320?568:880},hasTouch:width<500,reducedMotion:'reduce',forcedColors:deny?'active':'none'});
 page.setDefaultTimeout(10000);const issues=[],external=[];
 page.on('pageerror',e=>issues.push(e.message));
 await page.route('**/*',r=>{
  if(r.request().method()==='GET'&&r.request().url().startsWith(origin+'/'))return r.continue();
  external.push(r.request().url());return r.abort();
 });
 await page.addInitScript(deny=>{
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  const m=window.__irp={contexts:0,sources:[],oscillators:[],delays:[],touches:0};
  addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.closest?.('#irp-canvas'))m.touches++;},true);
  function record(n,start,stop,out,key){const row={key,times:[],len:n.buffer?.duration??null};
   n.start=(t,...a)=>{row.start=t;row.len=n.buffer?.duration??null;row.midiGuess=n.frequency?.value??null;out.push(row);return start(t,...a);};
   n.stop=(t,...a)=>{row.times.push(t??null);return stop(t,...a);};return n;
  }
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
  class Probe extends C{
   constructor(...a){super(...a);m.contexts++;}
   createBufferSource(){const n=super.createBufferSource();return record(n,n.start.bind(n),n.stop.bind(n),m.sources,'buffer');}
   createOscillator(){const n=super.createOscillator();return record(n,n.start.bind(n),n.stop.bind(n),m.oscillators,'osc');}
   createDelay(...a){const n=super.createDelay(...a),connect=n.connect.bind(n);n.connect=(...x)=>{m.delays.push({v:n.delayTime.value});return connect(...x);};return n;}
  }
  if(window.AudioContext)window.AudioContext=Probe;if(window.webkitAudioContext)window.webkitAudioContext=Probe;
 },deny);
 await page.goto(origin+route);
 await q(page)('guide').waitFor({state:'visible'});
 A.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 A.equal(await page.evaluate(()=>window.__irp.contexts),0);
 return {page,issues,external};
}
async function edit(page,room,note,field,value){
 const r=q(page);await r('room').selectOption(room);await r('note').selectOption(note);
 await r('field').selectOption(field);await r('value').selectOption(String(value));
 await r('commit').press('Enter');
}
function audioCount(){const o=window.__irp;return {s:o.sources.length,n:o.oscillators.length,d:o.delays.length};}
async function audition(page,control,final=true){
 const r=q(page),before=await page.evaluate(audioCount);await r(control).press('Enter');
 await page.waitForFunction(x=>window.__irp.sources.length+window.__irp.oscillators.length>x.s+x.n,before,{polling:20,timeout:6000});
 const snap=await page.evaluate(x=>({sources:window.__irp.sources.slice(x.s),oscillators:window.__irp.oscillators.slice(x.n),delays:window.__irp.delays.slice(x.d)}),before);
 if(final)await page.waitForFunction(()=>document.querySelector('#irp-audio').dataset.active==='false',null,{polling:20,timeout:9000});
 return snap;
}
async function rationale(page,room,reason,witness){
 const r=q(page);await r('room').selectOption(room);await r('reason').selectOption(reason);
 await r('witness').selectOption(witness);
 await r('reason-commit').press('Enter');
}
async function check(page,pass){
 const r=q(page);await r('check').press('Enter');A.equal(await r('result').getAttribute('data-pass'),pass==='pending'?'':String(pass),await r('result').innerText());
 return r('result').getAttribute('data-reason');
}
const authored={
 guide:{timing:'n3',accent:'n4',gate:'n5',dry:[25,70,250],hall:[45,70,110],masked:210},
 transfer:{timing:'x2',accent:'x4',gate:'x5',dry:[-25,60,165],hall:[-45,60,75],masked:190}
};
async function drafts(p,k){
 const c=authored[k];
 for(const m of ['dry','hall']) {
  for(const [i,f]of ['timing','accent','gate'].entries())await edit(p,m,c[f],f,c[m][i]);
 }
}
async function invoke(verify){
 const s=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'});
 let b;
 try{
  A.ok(await Promise.race([once(s.stdout,'data').then(([x])=>String(x).includes(origin)),once(s,'exit').then(()=>false)]));
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined);
  const proof=await verify(b);
  console.log(JSON.stringify({engine,version:b.version(),proof,physicalDeviceAcceptance:false}));
 }finally{if(b)await b.close();if(s.exitCode===null){s.kill();await once(s,'exit');}}
}
const signatures={
 guide:{quiet:[1.640,1.760],gateOn:1.320,delays:[.065,.190],dryWitness:['louder','n4','lower','exchange'],hallWitness:['clears-reflection','n5','upper','pause']},
 transfer:{quiet:[1.410,1.500],gateOn:1.200,delays:[.048,.125],dryWitness:['softer','x4','upper','exchange'],hallWitness:['clears-reflection','x5','lower','pause']}
};
async function reason(p,station,[direction,note,part,window]){
 const r=q(p);await r('room').selectOption(station);
 const parts=r('reason-part'),windows=r('reason-window');
 if(await parts.count())await parts.selectOption(part);
 if(await windows.count())await windows.selectOption(window);
 await rationale(p,station,direction,note);
}
function assertRoom(record,delays){
 A.equal(record.sources.length,7,'one immutable note means one native active source');
 A.equal(record.oscillators.length,0,'reflected energy is not a new pitched note attack');
 for(const delta of delays)A.equal(record.delays.filter(r=>near(r.v,delta)).length,7,'each noted sound has its own routed reflection');
}
function gateSpan(record,t){
 const zero=Math.min(...record.sources.map(e=>e.start));
 const e=record.sources.find(e=>near(e.start-zero,t));
 A.ok(e,'planned gate note scheduled at its fixed score onset');
 return {start:e.start-zero,length:e.len,end:e.times[0]-zero};
}
async function hearBoth(p,key,{fullOnly=false}={}){
 const r=q(p),c=authored[key],x=signatures[key],out={};
 for(const station of ['dry','hall']){
  await r('room').selectOption(station);
  const full=await audition(p,'play-room');
  if(station==='hall')assertRoom(full,x.delays);else A.equal(full.sources.length,7);
  if(fullOnly)continue;
  await r('note').selectOption(station==='dry'?c.accent:c.gate);
  await r('field').selectOption(station==='dry'?'accent':'gate');
  const control=await audition(p,'play-contrast');
  if(station==='hall')assertRoom(control,x.delays);else A.equal(control.sources.length,7);
  out[station]={full,control};
 }
 return out;
}
async function productCycle(browser,opts){
 const {page:p,issues,external}=await open(browser,opts),r=q(p);
 try{
  if(opts.deny)A.equal(await r('canvas').isVisible(),false);
  const results=[];
  for(const key of opts.deny?['guide']:['guide','transfer']){
   const c=authored[key],x=signatures[key];
   if(key==='transfer'){
    await r('transfer').press('Enter');
    A.equal(await p.locator('[data-guide-scaffold]').count(),0,'fresh held-out UI removes the numeric guide bands');
    A.match(await r('brief').innerText(),/独立|换谱/);
   }else{
    A.equal(await p.locator('[data-guide-scaffold]').count(),1,'numeric guidance available in Guide');
   }
   await drafts(p,key);
   await reason(p,'dry',x.dryWitness);await reason(p,'hall',x.hallWitness);
   await check(p,'pending');
   if(key==='guide'&&!opts.deny){
    await hearBoth(p,key,{fullOnly:true});
    await check(p,'pending');
   }
   const observed=await hearBoth(p,key);
   const live=gateSpan(observed.hall.full,x.gateOn),controlled=gateSpan(observed.hall.control,x.gateOn);
   A.ok(near(live.length,c.hall[2]/1000)&&near(live.end,x.gateOn+c.hall[2]/1000));
   A.ok(live.end+x.delays[1]<x.quiet[0]);
   A.ok(controlled.end+x.delays[1]>x.quiet[0],'actual gate contrast introduces reflected signal into the quiet interval');
   await check(p,true);
   if(!opts.deny&&key==='guide'){
    // Reusing good room receipts with a choice at the wrong written anchor must fail the rationale but not erase other drafts.
    await reason(p,'dry',[x.dryWitness[0],c.timing,x.dryWitness[2],x.dryWitness[3]]);
    await check(p,false);
    A.equal(await r('result').getAttribute('data-dry'),'false');
    A.equal(await r('result').getAttribute('data-hall'),'true');
    await reason(p,'dry',x.dryWitness);await check(p,true);
    // A seemingly acceptable dry ending, but actual reflection masks the intended handoff.
    await edit(p,'hall',c.gate,'gate',c.masked);
    await check(p,'pending');
    await r('room').selectOption('hall');
    const falseFull=await audition(p,'play-room');assertRoom(falseFull,x.delays);
    const falseSpan=gateSpan(falseFull,x.gateOn);
    A.ok(falseSpan.end<x.quiet[0]&&falseSpan.end+x.delays[1]>x.quiet[0]);
    await audition(p,'play-contrast');await check(p,false);
    A.match(await r('feedback').innerText(),/实际静区/);
    A.equal(await r('result').getAttribute('data-dry'),'true');
    A.equal(await r('result').getAttribute('data-hall'),'false');
    await edit(p,'hall',c.gate,'gate',c.hall[2]);
    const interrupted=await audition(p,'play-room',false);A.equal(interrupted.sources.length,7);
    await r('guide').press('Enter');
    A.equal(await r('room').inputValue(),'hall','reselecting the current guide keeps active Hall controls scoped');
    A.equal(await r('audio').getAttribute('data-station'),'hall');
    await r('stop').press('Enter');A.equal(await r('audio').getAttribute('data-active'),'false');
    await check(p,'pending');
    await audition(p,'play-room');await audition(p,'play-direct');await check(p,'pending');
    await audition(p,'play-contrast');await check(p,true);
   }
   results.push({key,fullGateEndMs:Math.round(live.end*1000),controlGateEndMs:Math.round(controlled.end*1000),latePathMs:Math.round(x.delays[1]*1000),nativeFallback:!!opts.deny});
  }
  A.deepEqual(issues,[]);A.deepEqual(external,[]);return results;
 }finally{await p.close();}
}
async function spatial(browser){
 const {page:p,issues,external}=await open(browser,{width:390}),r=q(p),c=r('canvas');
 async function tap(kind,value){
  await c.scrollIntoViewIfNeeded();
  const locate=()=>c.evaluate(async(canvas,{kind,value})=>{
   const {getStudy}=await import('/src/interpretation-rehearsal-pair-model.js');
   const {projectInterpretationRehearsal}=await import('/src/interpretation-rehearsal-pair-scene.js');
   const valueOf=id=>document.querySelector('#irp-'+id).value;
   const study=getStudy('guide'),key={timing:'timingMs',accent:'levels',gate:'gateMs'}[valueOf('field')];
   const roster=new Set([...document.querySelector('#irp-note').options].map(o=>o.value));
   const view=projectInterpretationRehearsal(canvas.clientWidth,canvas.clientHeight,{study:{...study,notes:study.notes.filter(n=>roster.has(n.id))},
    noteBank:Number(valueOf('note-bank')),valueBank:Number(valueOf('value-bank')),values:study.choices[key]});
   const t=view.targets.find(t=>t.kind===kind&&String(t.value)===String(value)),a=canvas.getBoundingClientRect();
   if(!t)throw Error('missing projected target '+kind+':'+value);
   const x=a.left+canvas.clientLeft+t.x,y=a.top+canvas.clientTop+t.y;return {x,y,w:t.w,h:t.h,hit:document.elementFromPoint(x,y)===canvas};
  },{kind,value});
  let box=await locate();if(!box.hit){await p.evaluate(y=>window.scrollBy(0,y-innerHeight*.62),box.y);box=await locate();}
  A.ok(box.hit&&box.w>=44&&box.h>=44,JSON.stringify(box));
  await p.touchscreen.tap(box.x,box.y);
 }
 try{
  await tap('room','hall');A.equal(await r('room').inputValue(),'hall');
  await tap('note','n3');A.equal(await r('note').inputValue(),'n3');
  await r('field').selectOption('timing');await r('value-bank').selectOption('1');
  await tap('value',45);A.equal(await r('value').inputValue(),'45');
  await r('commit').press('Enter');await c.press('1');A.equal(await r('room').inputValue(),'dry');
  A.equal(await p.evaluate(()=>window.__irp.touches),3);
  A.equal(await p.evaluate(()=>window.__irp.contexts),0);
  A.deepEqual(issues,[]);A.deepEqual(external,[]);
  return {trustedTouch:true,keyboardStation:true};
 }finally{await p.close();}
}
if(require.main===module)invoke(async b=>({
 spatial:await spatial(b), desktop:await productCycle(b,{width:1440}), native:await productCycle(b,{width:320,deny:true})
})).catch(e=>{console.error(e);process.exitCode=1;});
