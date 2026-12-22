'use strict';
// Continuation on the already-calibrated first-player page. Observe native
// audio scheduling and completion, never import grading models or drive clocks.
const A=require('node:assert/strict');
const tide='/compound-tide.html',hemiola='/hemiola-bridge.html',marker='#rhythm-route';
const witnessed=new WeakMap();
const stage=(p,id)=>p.locator('#ct-'+id),blind=(p,id)=>p.locator('#ctb-'+id),bridge=(p,id)=>p.locator('#hb-'+id);
const baseCell=(p,i)=>p.locator('[data-tick="'+i+'"]');
const blindCell=(p,i)=>p.locator('[data-ctb-cell="'+i+'"]');
const playback=(p,id)=>p.locator('[data-hb-play="'+id+'"]'),proof=(p,id)=>p.locator('[data-hb-proof="'+id+'"]');
const tapKey=loc=>loc.press('Enter');
const focus=(p,id)=>p.waitForFunction(id=>document.activeElement?.id===id,id);
const settle=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const guideMarks=[0,3,6,9];
const altMarks=[0,2,4,6,8,10];
const required=['score','a','b'];

function observeTail(){
 if(!['/compound-tide.html','/hemiola-bridge.html'].includes(location.pathname))return;
 const q=window.__rhythmTail={constants:[],buffers:[],ramps:[],actions:[],storage:[],history:[]};
 const path=location.pathname;
 const trackedLinks=new Set(['ctb-next-hemiola','hb-return-tide']);
 for(const event of ['keydown','click'])document.addEventListener(event,e=>{
  if(!e.isTrusted||(event==='keydown'&&e.key!=='Enter'))return;
  const n=e.target.closest('#ctb-next-hemiola,#hb-return-tide'),id=n?.id||e.target.id;
  if(!id)return;
  q.actions.push([event,id]);
  if(trackedLinks.has(id))console.debug('rhythm-tail-link:'+JSON.stringify([path,id,event]));
 },true);
 for(const [klass,log,names] of [[Storage,q.storage,['setItem','removeItem','clear']],[History,q.history,['pushState','replaceState']]]){
  for(const name of names){const native=klass.prototype[name];
   klass.prototype[name]=function(...args){log.push(name);return native.apply(this,args);};
  }
 }
 // The old probe alone owns oscillator starts and AudioContext. The additional
 // base transport clock is installed on ConstantSourceNode (not its supertype).
 const contexts=new WeakMap();let nextContext=0;
 const idOf=c=>{if(!contexts.has(c))contexts.set(c,++nextContext);return contexts.get(c);};
 for(const [P,rows] of [[window.ConstantSourceNode?.prototype,q.constants],[AudioBufferSourceNode.prototype,q.buffers]]){
  if(!P)continue; // absence is caught by the base receipt assertion, not polyfilled
  const start=P.start,stop=P.stop,receipts=new WeakMap();
  P.start=function(when,...args){
   const result=start.call(this,when,...args);
   const c=this.context,buffer=this.buffer;
   const row={when,ctx:idOf(c),rate:c.sampleRate,loop:this.loop,frames:buffer?.length,
    duration:buffer?.duration,stops:[],end:null};
   this.addEventListener('ended',e=>{row.end={clock:c.currentTime,trusted:e.isTrusted};},{once:true});
   receipts.set(this,row);rows.push(row);return result;
  };
  P.stop=function(when,...args){
   const result=stop.call(this,when,...args);
   receipts.get(this)?.stops.push({when:when??null,clock:this.context.currentTime});return result;
  };
 }
 if(path==='/compound-tide.html'){
  const ramp=AudioParam.prototype.linearRampToValueAtTime;
  AudioParam.prototype.linearRampToValueAtTime=function(value,when){
   const result=ramp.call(this,value,when);q.ramps.push({value,when});return result;
  };
 }
}

async function installRhythmContinuationProbe(p,origin){
 A.ok(!witnessed.has(p),'continuation probe must be installed once on the first-player page');
 const receipt={origin,documents:[],trusted:[],failures:[]};
 witnessed.set(p,receipt);
 p.on('request',req=>{
  if(!req.isNavigationRequest()||req.frame()!==p.mainFrame())return;
  const url=new URL(req.url());
  if(url.origin!==origin)receipt.failures.push('off-origin document '+req.url());
  receipt.documents.push(url.pathname+url.search);
 });
 p.on('response',res=>{if(res.status()>=400)receipt.failures.push(res.status()+' '+res.url());});
 p.on('console',msg=>{
  if(msg.type()==='error')receipt.failures.push(msg.text());
  if(msg.text().startsWith('rhythm-tail-link:'))receipt.trusted.push(JSON.parse(msg.text().slice('rhythm-tail-link:'.length)));
 });
 await p.addInitScript(observeTail);
}

const storage=p=>p.evaluate(()=>[localStorage,sessionStorage].map(s=>Object.keys(s).sort().map(k=>[k,s.getItem(k)])));
async function noWrites(p,baseline){
 A.deepEqual(await p.evaluate(()=>[__rhythmTail.storage,__rhythmTail.history]),[[],[]]);
 A.deepEqual(await storage(p),baseline);
}
const sameViewport=async p=>A.deepEqual(await p.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth]),[320,568,320]);
const counters=p=>p.evaluate(()=>[__firstRouteProbe.starts.length,__firstRouteProbe.created,
 __rhythmTail.constants.length,__rhythmTail.buffers.length]);
const activeMarks=(p,attr)=>p.locator('['+attr+'][aria-pressed="true"]').evaluateAll((ns,a)=>ns.map(n=>+n.getAttribute(a)),attr);
const targetAbsent=async p=>A.equal(await blind(p,'next-hemiola').count(),0,'unexpected room continuation before a successful current comparison');
const contextualAbsent=async p=>A.ok(await stage(p,'blind-continue').isHidden(),'contextual handoff revealed before current final pass');
async function pressMarks(p,cell,marks){for(const i of marks)await tapKey(cell(p,i));}

async function completeTideTransfer(p){
 const cases=[
  {name:/独立标记 1\/3.*钢片浪涌.*92/,bpm:92,voices:27},
  {name:/独立标记 2\/3.*暗湾木笛.*66/,bpm:66,voices:26},
  {name:/独立标记 3\/3.*岛屿回声.*105/,bpm:105,voices:26}
 ];
 const observations=[];
 for(const [i,{name,bpm,voices}] of cases.entries()){
  const before=await counters(p);
  await tapKey(stage(p,i===0?'transfer':'next'));
  A.match(await stage(p,'case').textContent(),name);
  A.ok(await stage(p,'submit').isDisabled());
  A.deepEqual(await activeMarks(p,'data-tick'),[]);
  await contextualAbsent(p);
  A.deepEqual(await counters(p),before,'entering a new candidate created audio');
  await tapKey(stage(p,'phrase'));
  await p.waitForFunction(()=>document.querySelector('#ct-progress')?.textContent.includes('已完整听过素材')&&
   document.querySelector('#ct-audio')?.textContent==='播放结束。',null,{timeout:8500});
  const native=await p.evaluate(([s,,c,b])=>({osc:__firstRouteProbe.starts.slice(s),
   clock:__rhythmTail.constants.slice(c),buffers:__rhythmTail.buffers.length-b}),before);
  A.equal(native.osc.length,voices);
  A.equal(native.buffers,0);
  const grid=native.osc.filter(n=>n.hz===1480),bass=native.osc.filter(n=>n.hz<300);
  const start=grid[0].when,step=20/bpm,end=start+step*12;
  A.equal(grid.length,12);
  A.ok(grid.every((n,i)=>Math.abs(n.when-start-i*step)<1e-6));
  A.deepEqual(bass.map(n=>Math.round((n.when-start)/step)),guideMarks);
  A.equal(native.clock.length,1);
  const clock=native.clock[0];
  A.ok(clock.end?.trusted&&Math.abs(clock.when-start)<1e-6&&Math.abs(clock.stops[0]?.when-end)<1e-6&&
   clock.end.clock+128/clock.rate>=end-.000001,'original Tide audio clock did not witness a natural completion');
  if(i===2){
   // Equal quantity, offset phase: not credit-worthy, and no contextual route.
   await pressMarks(p,baseCell,[1,4,7,10]);await tapKey(stage(p,'submit'));
   A.match(await stage(p,'proof').textContent(),/数量对了，但落点/);
   A.match(await stage(p,'result').textContent(),/再分开听/);
   await contextualAbsent(p);
   await tapKey(stage(p,'clear'));
  }
  await pressMarks(p,baseCell,guideMarks);await tapKey(stage(p,'submit'));
  await focus(p,'ct-result');
  A.match(await stage(p,'result').textContent(),/两小节都找到 3\+3/);
  const final=i===2;
  if(!final)await contextualAbsent(p);
  A.equal(await stage(p,'next').isVisible(),!final);
  observations.push({bpm,oscillators:voices,lowerAccents:guideMarks,naturalClock:true,wrongPhaseRejected:final});
 }
 A.ok(await stage(p,'blind-continue').isVisible());
 A.equal(await stage(p,'blind-continue').getAttribute('aria-expanded'),'false');
 return observations;
}

async function blankBench(p){
 await focus(p,'ctb-controls');
 await targetAbsent(p);
 A.deepEqual(await activeMarks(p,'data-ctb-cell'),[]);
 for(const k of ['commit','compare','stop'])A.ok(await blind(p,k).isDisabled(),k+' enabled without new audio');
 A.ok(await blind(p,'feedback').isHidden());
 const text=await blind(p,'own').textContent();
 A.equal((text.match(/尚无完整试听/g)||[]).length,2);
 A.equal((text.match(/尚未提交/g)||[]).length,2);
}
async function completeComparisons(p){
 const beforeOpen=await counters(p);
 await tapKey(stage(p,'blind-continue'));await blankBench(p);await settle(p);
 A.ok(await stage(p,'base').isHidden());
 A.equal(await stage(p,'blind-continue').getAttribute('aria-expanded'),'true');
 A.deepEqual(await counters(p),beforeOpen,'base handoff caused autoplay');
 const receipts=[];
 for(const key of ['a','b']){
  if(key==='b')await tapKey(p.locator('[data-ctb-take="b"]'));
  await targetAbsent(p);
  A.deepEqual(await activeMarks(p,'data-ctb-cell'),[]);
  A.ok(await blind(p,'commit').isDisabled());
  const before=await p.evaluate(()=>[__firstRouteProbe.starts.length,__rhythmTail.ramps.length,__rhythmTail.buffers.length]);
  await tapKey(blind(p,'play'));
  await p.waitForFunction(()=>document.querySelector('#ctb-status')?.textContent.includes('已完整播放'),null,{timeout:8500});
  const native=await p.evaluate(([s,r,b])=>({osc:__firstRouteProbe.starts.slice(s),
   ramps:__rhythmTail.ramps.slice(r),buffers:__rhythmTail.buffers.slice(b)}),before);
  A.equal(native.osc.length,20);
  const lower=native.osc.filter(n=>n.hz===180),upper=native.osc.filter(n=>n.hz!==180);
  A.equal(lower.length,12);A.equal(upper.length,8);
  const start=lower[0].when,end=start+3;
  A.ok(lower.every((x,i)=>Math.abs(x.when-start-.25*i)<1e-6));
  const marks=native.ramps.filter(n=>n.value===.15).map(g=>lower.findIndex(n=>Math.abs(g.when-n.when-.006)<1e-6));
  A.deepEqual(marks,marks.length===4?guideMarks:altMarks);
  A.equal(native.buffers.length,1);
  const m=native.buffers[0];
  A.ok(m.loop&&m.frames===1&&m.end?.trusted&&Math.abs(m.when-start)<1e-6&&m.stops.length===1&&
   Math.abs(m.stops[0].when-end)<1e-6&&m.end.clock+128/m.rate>=end-.000001,'anonymous take did not end naturally');
  await pressMarks(p,blindCell,marks);
  A.deepEqual(await activeMarks(p,'data-ctb-cell'),marks);
  await targetAbsent(p);
  await tapKey(blind(p,'commit'));
  await targetAbsent(p);
  A.equal(await blind(p,'compare').isEnabled(),key==='b');
  receipts.push({marks,upper:upper.map(x=>[Math.round((x.when-start)*48000),x.hz]),context:m.ctx});
 }
 A.notDeepEqual(receipts[0].marks,receipts[1].marks);
 A.deepEqual(receipts[0].upper,receipts[1].upper);
 A.equal(receipts[0].context,receipts[1].context);
 const baseContext=await p.evaluate(()=>__rhythmTail.constants.at(-1)?.ctx);
 A.notEqual(receipts[0].context,baseContext,'base and anonymous actions shared one native transport');
 await tapKey(blind(p,'compare'));await focus(p,'ctb-feedback');
 A.match(await blind(p,'feedback').textContent(),/两种听法都标对了/);
 return {nativeNaturalTakes:2,lowerPulseCounts:receipts.map(r=>r.marks.length).sort((a,b)=>a-b),sharedUpperNotes:receipts[0].upper.length};
}

async function completeBridge(p){
 await p.waitForFunction(()=>document.querySelector('#hb-stage-shell')?.dataset.ready==='true');
 await focus(p,'rhythm-route');
 await settle(p);await sameViewport(p);
 A.ok(await p.locator('#rhythm-route').isVisible());
 A.ok(await bridge(p,'open').isEnabled());
 A.ok(await bridge(p,'score-head').isHidden());
 A.equal(await bridge(p,'score').locator('li').count(),0);
 A.equal(await bridge(p,'draft').getAttribute('data-marks'),'');
 A.equal(await bridge(p,'feedback').getAttribute('data-passed'),null);
 A.ok(await bridge(p,'check').isDisabled());
 for(const id of required){
  A.equal(await proof(p,id).getAttribute('data-complete'),'false');
  A.ok(await playback(p,id).isDisabled());
 }
 A.deepEqual(await counters(p),[0,0,0,0]);
 await p.keyboard.press('Tab');await focus(p,'hb-open');
 await p.keyboard.press('Enter');
 A.ok(await bridge(p,'score-head').isVisible());
 A.ok(await bridge(p,'check').isDisabled());
 A.deepEqual(await counters(p),[0,0,0,0]);
 const score=await bridge(p,'score').locator('[data-beat]').evaluateAll(ns=>ns.map(n=>[+n.dataset.beat,+n.dataset.bar,+n.dataset.barBeat]));
 A.deepEqual(score,[[1,1,1],[2,1,2],[3,1,3],[4,2,1],[5,2,2],[6,2,3],[7,3,1],[8,3,2]]);
 for(const id of required){
  const before=await p.evaluate(()=>__rhythmTail.buffers.length);
  await tapKey(playback(p,id));
  await p.waitForFunction(id=>document.querySelector('[data-hb-proof="'+id+'"]')?.dataset.complete==='true',id,{timeout:9500});
  const rows=await p.evaluate(n=>__rhythmTail.buffers.slice(n),before);
  A.equal(rows.length,1);
  const r=rows[0];
  A.ok(!r.loop&&r.frames>1000&&r.duration>1&&r.end?.trusted&&r.end.clock+128/r.rate>=r.when+r.duration-.000001,
   id+' credited without a complete native replay');
 }
 async function draft(wanted,version){
  const pending=await activeMarks(p,'data-hb-beat');
  for(const n of [...pending.filter(x=>!wanted.includes(x)),...wanted.filter(x=>!pending.includes(x))])
   await p.locator('[data-hb-beat="'+n+'"]').press('Space');
  await bridge(p,'take').selectOption(version);
  await bridge(p,'return').selectOption('7');
  await bridge(p,'basis').selectOption('accent-placement');
  A.equal(await bridge(p,'pending').getAttribute('data-marks'),wanted.join(','));
  A.ok(await bridge(p,'check').isDisabled());
  await tapKey(bridge(p,'write'));
  A.equal(await bridge(p,'draft').getAttribute('data-marks'),wanted.join(','));
  A.equal(await bridge(p,'feedback').getAttribute('data-passed'),null);
  await tapKey(bridge(p,'check'));
 }
 await draft([1,4,6],'b');
 A.equal(await bridge(p,'feedback').getAttribute('data-passed'),'false');
 await draft([1,3,5],'a');
 A.equal(await bridge(p,'feedback').getAttribute('data-passed'),'true');
 return {nativeTargetReplays:3,originalBarStarts:score.filter(row=>row[2]===1).map(row=>row[0]),wrongThenPassed:true};
}

async function continueRhythmRooms({p,origin}){
 const receipt=witnessed.get(p);
 A.ok(receipt?.origin===origin);
 // The original fixture uses the real in-document keyboard skip link. Keep
 // that fragment in the same document until the user chooses the next room.
 A.equal(p.url(),origin+tide+'#ct-transport');
 const baseline=await storage(p);
 const trace=async()=>({url:p.url(),started:await p.evaluate(()=>performance.timeOrigin)});
 const fresh=await trace();
 const tideTransfer=await completeTideTransfer(p);
 const blindTide=await completeComparisons(p);
 A.deepEqual(await trace(),fresh,'contextual Tide handoff changed document');
 const next=blind(p,'next-hemiola');
 A.equal(await next.getAttribute('href'),'.'+hemiola+marker);
 A.equal(await next.getAttribute('target'),null);
 await p.keyboard.press('Tab');await focus(p,'ctb-next-hemiola');
 const size=await next.boundingBox();
 A.ok(size&&Math.min(size.width,size.height)>=43.999);
 await noWrites(p,baseline);
 await Promise.all([p.waitForURL(origin+hemiola+marker),p.keyboard.press('Enter')]);
 const bridgeVisit=await trace();
 A.notEqual(bridgeVisit.started,fresh.started);
 const hemiolaBridge=await completeBridge(p);
 const back=bridge(p,'return-tide');
 A.equal(await back.getAttribute('href'),'.'+tide);
 A.equal(await back.getAttribute('target'),null);
 await noWrites(p,baseline);
 await Promise.all([p.waitForURL(origin+tide),tapKey(back)]);
 const returned=await trace();
 A.notEqual(returned.started,bridgeVisit.started);
 A.notEqual(returned.started,fresh.started);
 await p.locator('[data-tick="11"]').waitFor();
 await settle(p);await sameViewport(p);
 A.match(await stage(p,'case').textContent(),/引导听拍.*76/);
 A.deepEqual(await activeMarks(p,'data-tick'),[]);
 A.ok(await blind(p,'root').isHidden());
 A.ok(await stage(p,'transfer').isDisabled());
 A.ok(await stage(p,'submit').isDisabled());
 A.ok(await stage(p,'feedback').isHidden());
 await contextualAbsent(p);
 A.deepEqual(await counters(p),[0,0,0,0]);
 // Explicit ungated reentry verifies a new uncredited blind station, not an
 // old live workbench restored by browser back/forward.
 await tapKey(stage(p,'blind-open'));await blankBench(p);await settle(p);
 A.deepEqual(await counters(p),[0,0,0,0]);
 await noWrites(p,baseline);
 A.deepEqual(receipt.documents,[tide,hemiola,tide]);
 A.deepEqual(receipt.trusted,[[tide,'ctb-next-hemiola','keydown'],[tide,'ctb-next-hemiola','click'],
  [hemiola,'hb-return-tide','keydown'],[hemiola,'hb-return-tide','click']]);
 A.deepEqual(receipt.failures,[]);
 return {tideTransfer,blindTide,hemiolaBridge,contextualOpenWasQuiet:true,landingWasQuiet:true,
  explicitFreshReturn:true,quietUncreditedReopen:true,postHallDocuments:[tide,hemiola,tide],storageWrites:0};
}

module.exports={installRhythmContinuationProbe,continueRhythmRooms};
