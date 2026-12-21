/* M350 production viewport, trusted observation choices, and scoped playback. */
const A=require('node:assert/strict');
const {open,rate,recipes,sampleAt,answers}=require('./evidence-transfer-pcm.cjs');

const q=(p,id)=>p.locator('#et-'+id);
const stationButton=(p,id)=>p.locator('button[data-et-station="'+id+'"]');
const caseButton=(p,id)=>p.locator('button[data-et-case="'+id+'"]');
const receipt=(p,id)=>p.locator('[data-et-receipt="'+id+'"]');
const panels=['rhythm','flute','interval'];
const indices=[0,3839,3851,4109,4751,4865,5181,6943,13011,16021,19791,20197,29591,33613,37821,41821,47209,53097,60487,81321,102787,154021,171283];
const key=async loc=>await loc.press('Enter');

async function noGrade(p){
 A.equal(await q(p,'result').getAttribute('data-passed'),null,'grade disclosed before explicit check');
 A.equal(await p.locator('main [data-answer],main [data-solution],main [data-et-correct]').count(),0,'answer exposed in pre-grade DOM');
}
async function activeStation(p,id){
 await p.waitForFunction(id=>{
  const el=document.querySelector('#et-stage');
  return el?.dataset.station===id&&el.dataset.walking==='false';
 },id,{timeout:5000});
}
async function navigate(p,id){
 await key(stationButton(p,id));
 await activeStation(p,id);
}
async function stripHidden(p){
 A.equal(await q(p,'strip').isVisible(),false,'evidence strip visible before explicit opening');
}
async function cleanStation(p){
 for(const c of ['a','b'])A.notEqual(await receipt(p,c).getAttribute('data-completed'),'true','received a stale/or unstarted clip');
 A.ok(await q(p,'open-evidence').isDisabled(),'strip can be opened without both observations');
 A.ok(await q(p,'write').isDisabled(),'write available without evidence');
 A.ok(await q(p,'check').isDisabled(),'check available without evidence');
 await stripHidden(p);
 await noGrade(p);
}
async function begin(p,id){
 await key(q(p,'play-'+id));
 await p.waitForFunction(()=>document.querySelector('#et-stage')?.dataset.playing==='true',null,{timeout:5000});
}
async function play(p,id,presentation){
 await begin(p,id);
 await p.waitForFunction(id=>document.querySelector('[data-et-receipt="'+id+'"]')?.dataset.completed==='true',id,{timeout:9000});
 A.equal(await receipt(p,id).getAttribute('data-mode'),presentation,id+' wrong receipt modality');
 A.ok(await q(p,'stop').isDisabled(),'transport still active after completion');
 await noGrade(p);
}
async function writeAndCheck(p,claim,want){
 await q(p,'claim').selectOption(claim);
 await noGrade(p);
 A.ok(await q(p,'check').isDisabled(),'result unlocked before writing a record');
 A.ok(await q(p,'write').isEnabled(),'write not available after required observation');
 await key(q(p,'write'));
 await noGrade(p);
 A.ok(await q(p,'check').isEnabled(),'cannot check a written record');
 await key(q(p,'check'));
 A.equal(await q(p,'result').getAttribute('data-passed'),String(want),'unexpected grade for '+claim);
}
async function setup(run,native,errors,external){
 const p=await run.browser.newPage({viewport:{width:320,height:680},hasTouch:true,reducedMotion:native?'reduce':'no-preference'});
 p.on('pageerror',e=>errors.push(String(e.stack??e)));
 p.on('response',r=>{if(r.url().startsWith(run.origin+'/')&&r.status()>=400)errors.push(String(r.status())+' '+r.url());});
 await p.route('**/*',r=>{
  const u=r.request().url();
  if(u.startsWith(run.origin+'/')||u.startsWith('data:')||u.startsWith('blob:'))return r.continue();
  external.push(u);return r.abort();
 });
 await p.addInitScript(({native,indices})=>{
  const d=window.__etQA={starts:[],trustedTouches:0,trustedKeys:0,writes:0};
  if(native)HTMLCanvasElement.prototype.getContext=()=>null;
  for(const method of ['setItem','removeItem','clear']){
   const original=Storage.prototype[method];
   Storage.prototype[method]=function(...args){d.writes++;return original.apply(this,args);};
  }
  document.addEventListener('touchstart',e=>{if(e.isTrusted&&e.target.id==='et-canvas')d.trustedTouches++;},true);
  document.addEventListener('keydown',e=>{if(e.isTrusted&&(e.key==='Enter'||e.key===' '))d.trustedKeys++;},true);
  const Audio=window.AudioContext??window.webkitAudioContext;
  if(!Audio)return;
  const original=Audio.prototype.createBufferSource;
  Audio.prototype.createBufferSource=function(...args){
   const node=original.apply(this,args),start=node.start.bind(node),stop=node.stop.bind(node);
   let row;
   node.start=(...params)=>{
    const b=node.buffer;
    const channel=b?.getChannelData(0);
    d.context=this;
    row={rate:b?.sampleRate,length:b?.length,origin:params[0],state:this.state,called:this.currentTime,
     closed:null,stopped:null,witness:channel?indices.map(i=>Number.isFinite(channel[i])?channel[i]:null):null};
    d.starts.push(row);
    return start(...params);
   };
   node.stop=(...params)=>{
    if(row&&row.closed===null)row.stopped=this.currentTime;
    return stop(...params);
   };
   node.addEventListener('ended',()=>{if(row)row.closed=this.currentTime;});
   return node;
  };
 },{native,indices});
 A.equal((await p.goto(run.origin+'/evidence-transfer.html')).status(),200);
 await p.waitForFunction(renderer=>{
  const el=document.querySelector('#et-stage');
  return el?.dataset.ready==='true'&&el.dataset.renderer===renderer;
 },native?'native':'canvas',{timeout:7000});
 A.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320,'horizontal overflow at 320px');
 A.equal(await q(p,'canvas').isVisible(),!native,'incorrect noCanvas visibility');
 A.equal(await p.evaluate(()=>__etQA.starts.length),0,'playback started without user intent');
 return p;
}
async function measureTargets(p){
 const sizes=[];
 const controls=[...panels.map(id=>[id,stationButton(p,id)]),
  ...['play-a','play-b','stop','evidence','open-evidence','claim','write','check','reset'].map(id=>[id,q(p,id)])];
 for(const [id,loc] of controls){
  const b=await loc.boundingBox();
  A.ok(b&&Math.min(b.width,b.height)>=44,id+' interactive target below 44 CSS px: '+JSON.stringify(b));
  sizes.push([id,Math.round(b.width*10)/10,Math.round(b.height*10)/10]);
 }
 return sizes;
}
async function natural(p,number,recipe){
 const row=await p.evaluate(i=>__etQA.starts[i],number);
 A.equal(row.rate,rate);
 A.equal(row.length,recipe.length);
 A.equal(row.state,'running');
 A.equal(row.stopped,null,'receipt credited stopped clip');
 A.ok(Number.isFinite(row.origin)&&row.origin>=row.called&&row.closed>=row.origin+recipe.length/rate-.017,
  'receipt issued before native source end '+JSON.stringify(row));
 for(const [j,index] of indices.entries()){
  if(index<recipe.length)A.ok(Math.abs(row.witness[j]-sampleAt(recipe,index))<2e-6,'wrong live clip sample at '+index);
 }
 return row;
}
const wrongEvidence={rhythm:'melody-clock',flute:'upper-strength',interval:'sounding-pitches'};
const wrongClaim={rhythm:'same-clock',flute:'both-octave',interval:'same-interval-name'};
const stripRows={
 guide:{
  rhythm:['拍点间隔','440 ms','880 ms'],flute:['最低非零位置','2f','f'],interval:['上音原谱','E5','F♭5'],
 },
 transfer:{
  rhythm:['拍点间隔','185 ms','370 ms'],flute:['最低非零位置','f','2f'],interval:['上音原谱','E♯5','F5'],
 },
};
async function projectTap(p,id){
 const c=q(p,'canvas');
 await c.scrollIntoViewIfNeeded();
 const area=await c.evaluate(async(canvas,id)=>{
  const {projectEvidenceTransfer}=await import('/src/evidence-transfer-scene.js');
  const stage=document.querySelector('#et-stage');
  const p=projectEvidenceTransfer(canvas.clientWidth,canvas.clientHeight,{station:stage.dataset.station});
  const target=p?.targets.find(t=>t.id===id);
  if(!target)return null;
  const b=canvas.getBoundingClientRect(),{data}=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
  const palette=new Set();
  for(let i=0;i<data.length;i+=4*127)if(data[i+3])palette.add([data[i],data[i+1],data[i+2]].join(','));
  return {width:target.w,height:target.h,x:b.left+target.x+target.w/2,y:b.top+target.y+target.h/2,palette:palette.size};
 },id);
 A.ok(area&&Math.min(area.width,area.height)>=44&&area.palette>=10,'invalid drawn scene evidence/target '+JSON.stringify(area));
 await p.touchscreen.tap(area.x,area.y);
 await activeStation(p,id);
 A.ok(await p.evaluate(()=>__etQA.trustedTouches)>0,'not a real touchscreen event');
 return area;
}
async function openStrip(p,id,expected){
 await q(p,'evidence').selectOption(id);
 A.ok(await q(p,'open-evidence').isEnabled(),'cannot deliberately open supported evidence');
 await stripHidden(p);
 A.ok(await q(p,'write').isDisabled(),'claim became writable before opening evidence');
 await key(q(p,'open-evidence'));
 A.ok(await q(p,'strip').isVisible(),'observation did not open the strip');
 A.equal(await q(p,'strip').getAttribute('data-evidence'),id);
 const rows=await q(p,'strip').locator('tbody tr').evaluateAll(trs=>trs.map(tr=>Array.from(tr.cells,c=>c.textContent.trim())));
 A.ok(rows.length>0&&rows.every(c=>c.length===3),'not an accessible A/B evidence table '+JSON.stringify(rows));
 if(expected)A.ok(rows.some(r=>JSON.stringify(r)===JSON.stringify(expected)),'incorrect evidence window '+JSON.stringify(rows));
 await noGrade(p);
 return rows;
}
async function stopped(p,i,timeout=5000){
 await p.waitForFunction(i=>Number.isFinite(__etQA.starts[i]?.stopped),i,{timeout});
 const row=await p.evaluate(i=>__etQA.starts[i],i);
 A.ok(row&&Number.isFinite(row.stopped)&&row.stopped<row.origin+row.length/rate,
  'native graph did not stop while incomplete '+JSON.stringify(row));
 return row;
}
(async()=>{
 const run=await open(),errors=[],external=[];
 try{
  const p=await setup(run,false,errors,external),nativeControls=await measureTargets(p);
  await cleanStation(p);
  // Crossing to a real projected station during playback is an abort,
  // not a read, playback of that station, or transfer of a prior receipt.
  await navigate(p,'rhythm');
  await begin(p,'a');
  await p.waitForFunction(()=>__etQA.starts.length===1,null,{timeout:5000});
  const projected=await projectTap(p,'flute');
  await stopped(p,0);
  await cleanStation(p);
  A.equal(await p.evaluate(()=>__etQA.starts.length),1,'switching stations started a fresh clip');
  await navigate(p,'rhythm');
  await cleanStation(p);
  await navigate(p,'interval');
  await cleanStation(p);
  // Distinguish explicit stop and engine suspension from natural endings.
  await begin(p,'b');
  await p.waitForFunction(()=>__etQA.starts.length===2,null,{timeout:5000});
  await key(q(p,'stop'));
  await stopped(p,1);
  await cleanStation(p);
  await begin(p,'b');
  await p.waitForFunction(()=>__etQA.starts.length===3,null,{timeout:5000});
  await p.evaluate(()=>__etQA.context.suspend());
  await p.waitForFunction(()=>document.querySelector('#et-stage')?.dataset.playing==='false',null,{timeout:5000});
  await stopped(p,2);
  await cleanStation(p);

  const witnesses={guide:{},transfer:{}};
  let n=3;
  for(const station of panels){
   await navigate(p,station);
   await cleanStation(p);
   for(const side of ['a','b']){
    await play(p,side,'audio');
    await natural(p,n++,recipes.guide[station][side]);
    await stripHidden(p);
    if(side==='a')A.ok(await q(p,'open-evidence').isDisabled(),'one attempt bought access to strip');
   }
   const [rightEvidence,rightClaim]=answers.guide[station];
   await openStrip(p,wrongEvidence[station]);
   await writeAndCheck(p,rightClaim,false);
   witnesses.guide[station]=await openStrip(p,rightEvidence,stripRows.guide[station]);
   await writeAndCheck(p,wrongClaim[station],false);
   await writeAndCheck(p,rightClaim,true);
  }
  A.equal(await p.evaluate(()=>__etQA.starts.length),n,'unexpected audio start without play press');
  for(const station of panels){
   await navigate(p,station);
   for(const c of ['a','b']){
    A.equal(await receipt(p,c).getAttribute('data-completed'),'true',station+' lost independent completed receipt');
    A.equal(await receipt(p,c).getAttribute('data-mode'),'audio');
   }
  }
  // In the very same session switching presentation discards provenance.
  await q(p,'visual').press('Space');
  A.ok(await q(p,'visual').isChecked(),'keyboard could not change presentation');
  await cleanStation(p);
  await navigate(p,'rhythm');
  await cleanStation(p);

  const fallback=await setup(run,true,errors,external);
  await key(caseButton(fallback,'transfer'));
  await q(fallback,'visual').press('Space');
  A.ok(await q(fallback,'visual').isChecked(),'noCanvas keyboard alternative missing');
  const fallbackControls=await measureTargets(fallback);
  for(const station of panels){
   await navigate(fallback,station);
   await cleanStation(fallback);
   for(const side of ['a','b']){
    await play(fallback,side,'visual');
    await stripHidden(fallback);
   }
   const [rightEvidence,rightClaim]=answers.transfer[station];
   witnesses.transfer[station]=await openStrip(fallback,rightEvidence,stripRows.transfer[station]);
   if(station!=='interval')await writeAndCheck(fallback,answers.guide[station][1],false);
   await writeAndCheck(fallback,rightClaim,true);
  }
  A.equal(await fallback.evaluate(()=>__etQA.starts.length),0,'visual presentation was silently counted as audio');
  A.ok(await fallback.evaluate(()=>__etQA.trustedKeys)>=15,'keyboard-only route not measured end to end');
  await key(caseButton(fallback,'guide'));
  await cleanStation(fallback);
  await navigate(fallback,'interval');
  await key(q(fallback,'reset'));
  await cleanStation(fallback);
  A.equal(await p.evaluate(()=>__etQA.writes),0,'unexpected persistent activity');
  A.equal(await fallback.evaluate(()=>__etQA.writes),0,'unexpected persistence on fallback');
  A.deepEqual(errors,[]);
  A.deepEqual(external,[]);
  console.log(JSON.stringify({engine:run.engine,browserVersion:run.browser.version(),nativeControls,fallbackControls,projected,
   witnessedNativeClipCount:n-3,witnesses,crossRoomCancel:true,explicitStop:true,interruptedContext:true,
   wrongEvidenceRejected:true,wrongClaimRejected:true,modeAndCaseInvalidated:true,visualNeverStartedAudio:true,
   scope:'software only; 320px Linux browser trusted inputs, no learner or device outcomes'},null,2));
 }finally{await run.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
