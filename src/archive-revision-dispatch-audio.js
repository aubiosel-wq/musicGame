import {scheduleEnglishSourceExample} from './english-source-counterclaim-audio.js';

const RATE=48000;
export function createArchiveRevisionTransport(onInterrupted=()=>{}){
 let context,active=null,epoch=0;
 const rendered=new WeakMap();
 function stop(){
  epoch++;const run=active;active=null;
  if(run){try{run.source.stop();}catch{}try{run.source.disconnect();}catch{}}
 }
 function sourceBuffer(plan){
  const C=globalThis.OfflineAudioContext??globalThis.webkitOfflineAudioContext;
  if(!C)throw Error('No offline audio context');
  if(rendered.has(plan))return rendered.get(plan);
  const offline=new C(1,Math.ceil(plan.durationMs*RATE/1000),RATE);
  if(!scheduleEnglishSourceExample(offline,plan,{origin:0,destination:offline.destination}))return null;
  const promise=offline.startRendering();
  rendered.set(plan,promise);void promise.catch(()=>{if(rendered.get(plan)===promise)rendered.delete(plan);});
  return promise;
 }
 async function start(sourcePlan,fromMs,toMs){
  stop();const ticket=epoch;
  if(!sourcePlan||!Number.isInteger(fromMs)||!Number.isInteger(toMs)||fromMs<0||toMs<=fromMs||toMs>sourcePlan.durationMs)return null;
  const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
  if(!Audio)throw Error('No audio context');
  if(!context||context.state==='closed'){
   const c=context=new Audio({latencyHint:'interactive'});
   c.addEventListener('statechange',()=>{if(context===c&&active&&c.state!=='running'){stop();onInterrupted();}});
  }
  const ctx=context;
  const resume=ctx.state==='running'?Promise.resolve():ctx.resume();
  const [buffer]=await Promise.all([sourceBuffer(sourcePlan),resume]);
  if(!buffer||ticket!==epoch||ctx!==context||ctx.state!=='running')return null;
  const source=ctx.createBufferSource(),at=ctx.currentTime+.085;
  const startFrame=fromMs*48,endFrame=toMs*48;
  // Give Web Audio a bounded buffer, not an unbounded buffer plus a
  // floating-point duration. Browser playback otherwise can release one
  // extra source sample just outside a nominal half-open cut.
  const size=endFrame-startFrame;
  const Buffer=globalThis.AudioBuffer, Offline=globalThis.OfflineAudioContext??globalThis.webkitOfflineAudioContext;
  const slice=typeof Buffer==='function'?new Buffer({numberOfChannels:1,length:size,sampleRate:RATE}):
   new Offline(1,size,RATE).createBuffer(1,size,RATE);
  slice.getChannelData(0).set(buffer.getChannelData(0).subarray(startFrame,endFrame));
  source.buffer=slice;source.connect(ctx.destination);
  const run=active={source};let ended=false;
  try{
   source.addEventListener('ended',()=>{ended=true;source.disconnect();},{once:true});
   source.start(at);
  }catch(err){if(active===run)stop();throw err;}
  return {
   durationMs:toMs-fromMs,
   elapsedMs:()=>active===run&&ctx.state==='running'?(ended?toMs-fromMs:(ctx.currentTime-at)*1000):null,
   sourceMs:()=>active===run&&ctx.state==='running'?(ended?toMs:fromMs+(ctx.currentTime-at)*1000):null
  };
 }
 return {start,stop};
}
