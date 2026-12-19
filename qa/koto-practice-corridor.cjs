'use strict';
// Actual stage travel, constrained native fallback and scoped synthetic audio transport.
const A=require('node:assert/strict'),P=require('playwright'),{spawn}=require('node:child_process'),{once}=require('node:events'),{resolve}=require('node:path');
const engine=process.env.QA_BROWSER||'chromium',port=Number(process.env.QA_PORT||6511),root=process.env.QA_TREE||resolve(__dirname,'..');
const origin='http://127.0.0.1:'+port,route='/koto-practice-corridor.html',q=p=>id=>p.locator('#kpc-'+id);
async function open(b,{width=1440,deny=false,reduce=true}={}){
 const p=await b.newPage({viewport:{width,height:width===320?570:850},hasTouch:width<550,reducedMotion:reduce?'reduce':'no-preference',forcedColors:deny?'active':'none'});
 p.setDefaultTimeout(10000);
 const external=[],errors=[],assets=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{
  const u=r.request().url();
  if(!u.startsWith(origin+'/')){external.push(u);return r.abort();}
  if(/\.(wav|mp3|ogg|flac)(?:\?|$)/i.test(u))assets.push(u);
  return r.continue();
 });
 await p.addInitScript(deny=>{
  if(deny)HTMLCanvasElement.prototype.getContext=()=>null;
  const d=window.__kpc={contexts:0,sources:[],osc:[],touches:0,frames:[]};
  const nativeRaf=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=fn=>nativeRaf(t=>{
   if(d.frames.length<560)d.frames.push(t);
   return fn(t);
  });
  document.addEventListener('pointerup',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.closest?.('#kpc-canvas'))d.touches++;},true);
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
  class Probe extends C{
   constructor(...a){super(...a);d.contexts++;}
   createOscillator(){
    const o=super.createOscillator(),n={freq:[],stops:[]},st=o.start.bind(o),end=o.stop.bind(o);
    for(const k of ['setValueAtTime','exponentialRampToValueAtTime','linearRampToValueAtTime']){
     const f=o.frequency[k].bind(o.frequency);o.frequency[k]=(v,t)=>{n.freq.push({kind:k,v,t});return f(v,t);};
    }
    o.start=(t,...a)=>{n.at=t;d.osc.push(n);return st(t,...a);};
    o.stop=(t,...a)=>{n.stops.push(t??null);return end(t,...a);};return o;
   }
   createBufferSource(){
    const x=super.createBufferSource(),n={stops:[]},start=x.start.bind(x),stop=x.stop.bind(x);
    x.start=(t,...a)=>{n.at=t;n.span=x.buffer?.duration;d.sources.push(n);return start(t,...a);};
    x.stop=(t,...a)=>{n.stops.push(t??null);return stop(t,...a);};return x;
   }
  }
  if(window.AudioContext)window.AudioContext=Probe;if(window.webkitAudioContext)window.webkitAudioContext=Probe;
 },deny);
 await p.goto(origin+route);await q(p)('destination').waitFor();
 A.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 A.equal(await p.evaluate(()=>window.__kpc.contexts),0);
 return {p,external,errors,assets};
}
const tally=()=>({s:window.__kpc.sources.length,o:window.__kpc.osc.length});
async function capture(p,id,{wait=false}={}){
 const r=q(p),base=await p.evaluate(tally);await r(id).press('Enter');
 await p.waitForFunction(n=>window.__kpc.sources.length+window.__kpc.osc.length>n.s+n.o,base,{polling:20,timeout:6000});
 const scope=await p.evaluate(n=>({buf:window.__kpc.sources.slice(n.s),osc:window.__kpc.osc.slice(n.o)}),base);
 if(wait)await p.waitForFunction(()=>document.querySelector('#kpc-audio').dataset.active==='false',null,{polling:20,timeout:5000});
 return {scope,base};
}
const near=(a,b,abs=.003)=>Math.abs(a-b)<abs;
function pluck(x,increase,end){
 A.equal(x.buf.length,0);A.equal(x.osc.length,5,'one harmonic bank and only one native onset');
 for(const [i,o]of x.osc.entries()){
  A.ok(near(o.at,x.osc[0].at,.0002));
  const first=o.freq[0].v/(i+1);A.ok(Math.abs(first-(increase?293.6647679:311.1269837))<.04);
  A.ok(near(o.stops[0]-o.at,end-.18,.001));
  A.ok(o.freq.length>=2&&o.freq.every(f=>f.t<=o.stops[0]+.001));
  const direction=o.freq.at(-1).v-o.freq[0].v;A.ok(increase?direction>0:direction<0);
 }
}
const pos=p=>q(p)('position').evaluate(e=>({state:e.dataset.state,at:e.dataset.at,x:Number(e.dataset.x),z:Number(e.dataset.z),target:e.dataset.destination}));
async function arriveBySteps(p,target){
 const r=q(p),start=await pos(p);await r('destination').selectOption(target);
 const requested=await pos(p);A.ok(near(requested.x,start.x,.002)&&near(requested.z,start.z,.002),'choosing a destination is not travel');
 A.equal(await r('enter').isDisabled(),true);
 await r('walk').press('Enter');
 const begun=await pos(p);A.equal(begun.state,'walking');A.equal(await r('enter').isDisabled(),true);
 const steps=[];for(let i=0;i<8&&(await pos(p)).state==='walking';i++){
  await r('step-walk').press('Enter');steps.push(await pos(p));
 }
 const end=await pos(p);
 A.equal(end.state,'arrived');A.equal(end.at,target);A.equal(await r('enter').isDisabled(),false);
 A.ok(steps.length>=2,'at least one actual intermediate point');
 for(const i of steps)A.ok(Number.isFinite(i.x)&&Number.isFinite(i.z));
 return steps;
}
async function roomPath(b,opts){
 const {p,external,errors,assets}=await open(b,opts),r=q(p);
 try{
  if(opts.deny)A.equal(await r('canvas').isVisible(),false);
  const a=await arriveBySteps(p,'press');
  A.deepEqual(a.map(x=>[x.x,x.z]),[[0,3.35],[-2,3.35],[-3.25,1.6]]);
  A.equal(await p.evaluate(()=>window.__kpc.contexts),0);
  const press=await capture(p,'play-reference',{wait:true});pluck(press.scope,true,1.16);
  A.equal(await r('evidence').getAttribute('data-reference-complete'),'true');
  const departing=await capture(p,'play-reference');pluck(departing.scope,true,1.16);
  await r('destination').selectOption('release');
  A.equal(await r('enter').isDisabled(),true);
  await r('walk').press('Enter');
  A.equal(await r('audio').getAttribute('data-active'),'false');const blocked=await pos(p);
  A.notEqual(blocked.state,'arrived');
  A.ok(await p.evaluate(n=>window.__kpc.osc.slice(n.o).some(x=>x.stops.length>1),departing.base),'walk actually stops old authored oscillators');
  A.equal(await r('enter').isDisabled(),true);
  await r('step-walk').press('Enter');const mid=await pos(p);
  A.ok(near(mid.x,-2)&&near(mid.z,3.35));
  await r('stop-walk').press('Enter');A.equal((await pos(p)).state,'paused');
  A.equal(await r('enter').isDisabled(),true);
  await r('cancel-walk').press('Enter');
  A.equal(await r('enter').isDisabled(),true);
  await r('walk').press('Enter');await r('step-walk').press('Enter');
  A.equal((await pos(p)).at,'press','reversal crosses the actual already-travelled segment');
  A.equal(await r('evidence').getAttribute('data-reference-complete'),'false','returning reopens bench but no prior receipt');
  const bb=await arriveBySteps(p,'release');
  A.deepEqual(bb.map(x=>[x.x,x.z]),[[-2,3.35],[0,3.35],[2,3.35],[3.25,1.6]]);
  await r('direction').selectOption('down');await r('damping').selectOption('early');await r('write-choice').press('Enter');
  const release=await capture(p,'play-choice',{wait:true});pluck(release.scope,false,.61);
  A.equal(await r('evidence').getAttribute('data-choice-complete'),'true');
  A.equal(await r('evidence').getAttribute('data-attack-count'),'1');
  const doc=await arriveBySteps(p,'lineage');
  A.deepEqual(doc.map(x=>[x.x,x.z]),[[2,3.35],[0,3.35],[0,1.6],[0,-.4]]);
  const all=await p.evaluate(tally);
  A.equal(all.o,15,'there was no sound on any walk, pause, re-selection or arrival');
  const note=await capture(p,'play-docent',{wait:true});
  A.equal(note.scope.osc.length+note.scope.buf.length,2,'explicit neutral docent audio');
  A.equal(await r('evidence').getAttribute('data-docent-complete'),'true');
  A.deepEqual(external,[]);A.deepEqual(errors,[]);A.deepEqual(assets,[]);
  await r('enter').press('Enter');await p.waitForURL(origin+'/koto-lineage-gallery.html');
  A.equal(p.url(),origin+'/koto-lineage-gallery.html','room link has no activity payload in URL');
  return {nativeFallback:!!opts.deny,pressWaypoints:a.length,releaseWaypoints:bb.length,lineageWaypoints:doc.length,explicitOnly:true};
 }finally{await p.close();}
}
async function stationTouch(b){
 const {p,errors,external,assets}=await open(b,{width:390}),r=q(p),c=r('canvas');
 try{
  await c.scrollIntoViewIfNeeded();
  const locate=()=>c.evaluate(async el=>{
   const {getCorridor}=await import('/src/koto-practice-corridor-model.js');
   const {projectKotoPracticeCorridor}=await import('/src/koto-practice-corridor-scene.js');
   const t=projectKotoPracticeCorridor(el.clientWidth,el.clientHeight,getCorridor()).targets.find(o=>o.value==='press');
   const rect=el.getBoundingClientRect(),x=rect.left+el.clientLeft+t.x,y=rect.top+el.clientTop+t.y;
   return {x,y,w:t.w,h:t.h,visible:document.elementFromPoint(x,y)===el};
  });
  let q=await locate();if(!q.visible){await p.evaluate(y=>scrollBy(0,y-innerHeight*.58),q.y);q=await locate();}
  A.ok(q.visible&&q.w>=44&&q.h>=44,JSON.stringify(q));await p.touchscreen.tap(q.x,q.y);
  A.equal(await r('destination').inputValue(),'press');
  A.equal((await pos(p)).at,'hub');
  A.equal(await r('enter').isDisabled(),true);
  await c.press('Enter');A.equal(await p.evaluate(()=>document.activeElement.id),'kpc-walk');
  A.equal(await p.evaluate(()=>window.__kpc.touches),1);
  A.equal(await p.evaluate(()=>window.__kpc.contexts),0);
  A.deepEqual(errors,[]);A.deepEqual(external,[]);A.deepEqual(assets,[]);
 }finally{await p.close();}
}
async function animatedTrip(b){
 const {p,errors,external}=await open(b,{width:1000,reduce:false}),r=q(p);
 await p.bringToFront();
 try{
  await r('destination').selectOption('lineage');await r('walk').press('Enter');
  try{
   await p.waitForFunction(()=>{const x=document.querySelector('#kpc-position').dataset;return x.state==='walking'&&Number(x.z)<5.55&&Number(x.z)>3.45;},null,{polling:20,timeout:6000});
  }catch(error){
   console.error(JSON.stringify(await p.evaluate(()=>({hidden:document.hidden,reduce:matchMedia('(prefers-reduced-motion: reduce)').matches,
    forced:matchMedia('(forced-colors: active)').matches,canvasHidden:document.querySelector('#kpc-canvas').hidden,
    manual:!document.querySelector('#kpc-step-walk').hidden,position:{...document.querySelector('#kpc-position').dataset},
    nFrames:window.__kpc.frames.length,firstWindow:window.__kpc.frames.slice(0,8),lastWindow:window.__kpc.frames.slice(-8)}))));
   throw error;
  }
  await r('stop-walk').press('Enter');const paused=await pos(p);
  A.equal(paused.state,'paused');A.equal(await r('enter').isDisabled(),true);
  await p.waitForTimeout(160);
  A.deepEqual(await pos(p),paused,'paused regular animation did not silently continue');
  await r('walk').press('Enter');
  await p.waitForFunction(()=>document.querySelector('#kpc-position').dataset.state==='arrived',null,{polling:40,timeout:9000});
  A.equal((await pos(p)).at,'lineage');A.equal(p.url(),origin+route);
  A.equal(await p.evaluate(()=>window.__kpc.contexts),0);
  A.deepEqual(errors,[]);A.deepEqual(external,[]);
 }finally{await p.close();}
}
async function run(){
 const s=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'});let b;
 try{
  A.ok(await Promise.race([once(s.stdout,'data').then(([x])=>String(x).includes(origin)),once(s,'exit').then(()=>false)]));
  b=await P[engine].launch(engine==='chromium'?{executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']}:undefined);
  await stationTouch(b);
  await animatedTrip(b);
  const [primary,native]=[await roomPath(b,{width:1440}),await roomPath(b,{width:320,deny:true})];
  console.log(JSON.stringify({engine,version:b.version(),primary,native,trustedProjectedTouch:true,actualAnimatedPause:true,realDeviceAcceptance:false}));
 }finally{if(b)await b.close();if(s.exitCode===null){s.kill();await once(s,'exit');}}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
