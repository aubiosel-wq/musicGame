'use strict';
// Native browser behavior of composing/comparing evidence; no claim about historical tempo from audio.
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path'),{readFileSync}=require('node:fs');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6481),root=process.env.QA_TREE||resolve(__dirname,'..');
const origin='http://127.0.0.1:'+port,route='/tempo-witness-archive.html',q=p=>id=>p.locator('#twa-'+id);
async function open(browser,{width=1440,deny=false,corrupt=false}={}){
 const p=await browser.newPage({viewport:{width,height:width===320?570:850},hasTouch:width<550,reducedMotion:'reduce',forcedColors:deny?'active':'none'});
 p.setDefaultTimeout(10000);const external=[],errors=[],audioRequests=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',async r=>{
  const u=r.request().url();
  if(!u.startsWith(origin+'/')){external.push(u);return r.abort();}
  if(u.endsWith('/assets/tempo-witness-papalin-presto.mp3')){
   audioRequests.push(r.request().method());
   if(corrupt){const body=readFileSync(resolve(root,'assets/tempo-witness-papalin-presto.mp3'));body[body.length-11]^=1;return r.fulfill({contentType:'audio/mpeg',status:200,body});}
  }
  return r.continue();
 });
 await p.addInitScript(deny=>{
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  const trace=window.__tempoWitness={contexts:0,buffer:[],oscillators:[],touches:0};
  document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.closest?.('#twa-canvas'))trace.touches++;},true);
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
  function hook(node,rows){
   const music={};const start=node.start.bind(node),stop=node.stop.bind(node);
   node.start=(t,...a)=>{
    music.time=t;music.duration=node.buffer?.duration??null;music.channels=node.buffer?.numberOfChannels??null;
    music.rate=node.playbackRate?.value??null;music.detune=node.detune?.value??null;music.args=a;music.stops=[];rows.push(music);
    return start(t,...a);
   };
   node.stop=(t,...a)=>{music.stops?.push(t??null);return stop(t,...a);};return node;
  }
  class Probe extends C{
   constructor(...a){super(...a);trace.contexts++;}
   createBufferSource(){return hook(super.createBufferSource(),trace.buffer);}
   createOscillator(){return hook(super.createOscillator(),trace.oscillators);}
  }
  if(window.AudioContext)window.AudioContext=Probe;if(window.webkitAudioContext)window.webkitAudioContext=Probe;
 },deny);
 await p.goto(origin+route);await q(p)('guide').waitFor({state:'visible'});
 A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 A.equal(await p.evaluate(()=>window.__tempoWitness.contexts),0);
 A.equal(audioRequests.length,0,'no recording fetch before the explicit learner action');
 return {p,external,errors,audioRequests};
}
const counts=()=>({buf:window.__tempoWitness.buffer.length,osc:window.__tempoWitness.oscillators.length});
async function play(p,mode,wait=true){
 const r=q(p),n=await p.evaluate(counts);await r(mode).press('Enter');
 await p.waitForFunction(n=>window.__tempoWitness.buffer.length+window.__tempoWitness.oscillators.length>n.buf+n.osc,n,{polling:20,timeout:8000});
 const live=await p.evaluate(n=>({buffer:window.__tempoWitness.buffer.slice(n.buf),oscillators:window.__tempoWitness.oscillators.slice(n.osc)}),n);
 if(wait)await p.waitForFunction(()=>document.querySelector('#twa-audio').dataset.active==='false',null,{polling:20,timeout:12000});
 return live;
}
async function classify(p,card,role){
 const r=q(p);await r('study-source').selectOption(card);await r('role').selectOption(role);await r('commit').press('Enter');
}
async function readings(p,rows){
 const r=q(p);for(const [i,k]of ['a','b'].entries()){
  const [source,bpm,unit]=rows[i];await r(k+'-source').selectOption(source);await r(k+'-number').selectOption(String(bpm));await r(k+'-unit').selectOption(unit);
 }
 await r('write-comparison').press('Enter');
}
async function claim(p,values){
 const r=q(p);for(const [i,k]of ['observation','scope','recording','limit'].entries())await r(k).selectOption(values[i]);
 await r('write-claim').press('Enter');
}
async function expect(p,expected){
 const r=q(p);await r('check').press('Enter');
 A.equal(await r('result').getAttribute('data-pass'),expected,await r('result').innerText());
}
function exactRecording(x){
 A.equal(x.oscillators.length,0);A.equal(x.buffer.length,1);
 const y=x.buffer[0];A.ok(y.duration>8.50&&y.duration<8.65);A.equal(y.channels,2);
 A.equal(y.rate,1,'recording must actually play at its original rate');A.equal(y.detune,0,'no pitch changes');
 A.ok(y.args.length===0||y.args[0]===0,'stored clip starts at its default sample, not arbitrary in-app crop');
 return y.duration;
}
const solved={
 guide:{roles:[['g-book','written'],['g-letter','written'],['g-caecilia','written'],['g-baensch','proposal'],['g-noorduin','proposal'],['g-papalin','recording'],['g-march','other-section']],
  readings:[['g-book',66,'dotted-half'],['g-caecilia',96,'dotted-half']],
  wrong:['g-papalin',96,'dotted-half'],
  claims:['different-number','documented-not-intent','this-performance-only','dependency-unknown'],
  timing:[[66,6,14],[96,6,14]]},
 transfer:{roles:[['t-book','missing'],['t-letter','written'],['t-caecilia','written'],['t-noorduin','proposal'],['t-papalin','other-section'],['t-presto','other-section']],
  readings:[['t-letter',84,'dotted-quarter'],['t-noorduin',84,'dotted-half']],
  wrong:['t-book',84,'dotted-half'],
  claims:['different-unit','documented-not-intent','not-this-passage','blank-unit-unresolved'],
  timing:[[84,3,16],[84,6,14]]}
};
function synthetic(x,[bpm,unit,expected]){
 A.equal(x.buffer.length,expected);A.equal(x.oscillators.length,0);
 A.ok(x.buffer.every(n=>n.channels===1&&n.rate===1&&n.detune===0));
 const start=Math.min(...x.buffer.map(n=>n.time)),tick=60/bpm/unit;
 const clocks=x.buffer.map(n=>Math.round((n.time-start)/tick));
 A.deepEqual([...new Set(clocks)].sort((a,b)=>a-b),Array.from({length:12},(_,i)=>i));
 for (const n of x.buffer)A.ok(Math.abs((n.time-start)-Math.round((n.time-start)/tick)*tick)<.002);
 A.deepEqual(clocks.filter((n,i)=>clocks.indexOf(n)!==i).sort((a,b)=>a-b),Array.from({length:12/unit},(_,i)=>i*unit));
 return tick*1000;
}
async function conduct(browser,opts){
 const {p,external,errors,audioRequests}=await open(browser,opts),r=q(p);
 try{
  if(opts.deny)A.equal(await r('canvas').isVisible(),false);
  const proof=[];
  for(const key of opts.deny?['guide']:['guide','transfer']){
   const s=solved[key];
   if(key==='transfer'){await r('transfer').press('Enter');A.equal(await r('play-recording').isDisabled(),true);}
   for(const [card,role]of s.roles)await classify(p,card,role);
   if(key==='guide'&&!opts.deny){
    const stopped=await play(p,'play-recording',false);exactRecording(stopped);
    await r('guide').press('Enter');
    A.equal(await r('audio').getAttribute('data-mode'),'recording');
    await r('stop').press('Enter');A.equal(await r('audio').getAttribute('data-active'),'false');
    A.equal(await r('play-proof').getAttribute('data-recording-complete'),'false');
   }
   const wrong=opts.deny?s.readings:[s.readings[0],s.wrong];
   await readings(p,wrong);await claim(p,s.claims);
   if(!opts.deny){
    const row=p.locator('#twa-comparison [data-reading="b"]');A.match(await row.innerText(),/试算.*未核对/);
    A.equal(await row.getAttribute('data-source'),s.wrong[0]);
   }
   const ticks=[synthetic(await play(p,'play-a'),s.timing[0]),synthetic(await play(p,'play-b'),s.timing[1])];
   if(key==='guide')exactRecording(await play(p,'play-recording'));
   if(!opts.deny){
    await expect(p,'false');
    await readings(p,s.readings);
    A.equal(await r('play-proof').getAttribute('data-a-complete'),'true');
    A.equal(await r('play-proof').getAttribute('data-b-complete'),'false');
    await expect(p,'');
    await play(p,'play-b');
   }
   await expect(p,'true');
   if(key==='transfer'){
    await claim(p,['different-unit','documented-not-intent','recording-proves-history','blank-unit-unresolved']);await expect(p,'false');
    await claim(p,s.claims);await expect(p,'true');
   }
   proof.push({key,ticks,nativeFallback:!!opts.deny});
  }
  A.ok(audioRequests.length>=1&&audioRequests.every(x=>x==='GET'));A.deepEqual(errors,[]);A.deepEqual(external,[]);
  return proof;
 }finally{await p.close();}
}
async function corrupt(browser){
 const {p,audioRequests,errors}=await open(browser,{width:390,corrupt:true}),r=q(p);
 try{
  await r('play-recording').press('Enter');
  await p.waitForFunction(()=>document.querySelector('#twa-audio').textContent.includes('无法'),null,{polling:20,timeout:6000});
  A.ok(audioRequests.length>0);A.equal(await p.evaluate(()=>window.__tempoWitness.buffer.length),0);
  A.equal(await r('play-proof').getAttribute('data-recording-complete'),'false');
  A.deepEqual(errors,[]);
 }finally{await p.close();}
}
async function spatial(browser){
 const {p,errors,external,audioRequests}=await open(browser,{width:390}),r=q(p),c=r('canvas');
 async function tap(kind,value){
  await c.scrollIntoViewIfNeeded();
  const locate=()=>c.evaluate(async(canvas,{kind,value})=>{
   const {getStudy}=await import('/src/tempo-witness-archive-model.js');
   const {projectTempoWitnessArchive}=await import('/src/tempo-witness-archive-scene.js');
   const view=projectTempoWitnessArchive(canvas.clientWidth,canvas.clientHeight,{study:getStudy('guide')});
   const t=view.targets.find(t=>t.kind===kind&&t.value===value),a=canvas.getBoundingClientRect();
   if(!t)throw Error('missing target '+kind+':'+value);
   const x=a.left+canvas.clientLeft+t.x,y=a.top+canvas.clientTop+t.y;return {x,y,w:t.w,h:t.h,visible:document.elementFromPoint(x,y)===canvas};
  },{kind,value});
  let box=await locate();if(!box.visible){await p.evaluate(y=>window.scrollBy(0,y-innerHeight*.60),box.y);box=await locate();}
  A.ok(box.visible&&box.w>=44&&box.h>=44,JSON.stringify(box));
  await p.touchscreen.tap(box.x,box.y);
 }
 try{
  await tap('card','g-papalin');A.equal(await r('study-source').inputValue(),'g-papalin');
  await tap('role','recording');A.equal(await r('role').inputValue(),'recording');
  await c.press('Enter');A.equal(await p.evaluate(()=>document.activeElement.id),'twa-commit');
  await r('commit').press('Enter');
  A.equal(await p.locator('#twa-draft [data-card="g-papalin"]').getAttribute('data-role'),'recording');
  await tap('reading','b');A.equal(await r('reading-slot').inputValue(),'b');
  await tap('unit','dotted-half');A.equal(await r('b-unit').inputValue(),'dotted-half');
  A.equal(await p.evaluate(()=>window.__tempoWitness.touches),4);
  A.equal(await p.evaluate(()=>window.__tempoWitness.contexts),0);
  A.deepEqual(audioRequests,[]);A.deepEqual(external,[]);A.deepEqual(errors,[]);
 }finally{await p.close();}
}
async function run(){
 const s=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'});let b;
 try{
  A.ok(await Promise.race([once(s.stdout,'data').then(([x])=>String(x).includes(origin)),once(s,'exit').then(()=>false)]));
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined);
  await spatial(b);
  const [main,fallback]=[await conduct(b,{width:1440}),await conduct(b,{width:320,deny:true})];await corrupt(b);
  console.log(JSON.stringify({engine,version:b.version(),main,fallback,trustedProjectedInputs:4,corruptRecordingRejected:true,historicalTempoInferred:false,physicalDeviceAcceptance:false}));
 }finally{if(b)await b.close();if(s.exitCode===null){s.kill();await once(s,'exit');}}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
