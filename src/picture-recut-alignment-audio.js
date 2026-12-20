const RATE=48000;
const envelopes=(n,ms)=>Math.min(n,Math.round(ms*RATE/1000));
export function renderPictureRecutSamples(plan){
 const total=plan?.durationSamples,fps=plan?.fps,events=plan?.events,frame=RATE/fps;
 if(![24,30].includes(fps)||!Number.isSafeInteger(total)||total<1||total>RATE*7||
  !Number.isInteger(plan.totalFrames)||total!==frame*plan.totalFrames||
  !Array.isArray(events)||events.length>16)return null;
 const ok=e=>e&&['hit','bed'].includes(e.voice)&&e.wave==='sine'&&Number.isInteger(e.startFrame)&&Number.isInteger(e.endFrame)&&
  e.startSample===e.startFrame*frame&&e.endSample===e.endFrame*frame&&e.startSample>=0&&e.endSample>e.startSample&&e.endSample<=total&&
  Number.isFinite(e.hz)&&e.hz>0&&e.hz<4000&&Number.isFinite(e.gain)&&e.gain>0&&e.gain<=.25&&
  Number.isFinite(e.attackMs)&&e.attackMs>=0&&e.attackMs<=100&&Number.isFinite(e.releaseMs)&&e.releaseMs>=0&&e.releaseMs<=100;
 if(!events.every(ok))return null;
 const pcm=new Float32Array(total);
 for(const e of events){
  const n=e.endSample-e.startSample,attack=envelopes(n,e.attackMs),release=envelopes(n,e.releaseMs),turn=2*Math.PI*e.hz/RATE;
  for(let j=0;j<n;j++){
   const amplitude=e.gain*Math.min(attack?j/attack:1,release?(n-1-j)/release:1,1);
   pcm[e.startSample+j]+=amplitude*Math.sin(turn*j);
  }
 }
 return pcm;
}
export function schedulePictureRecutSamples(context,plan,{destination=context.destination,origin=context.currentTime+.085}={}){
 const pcm=renderPictureRecutSamples(plan);
 if(!pcm?.length||!Number.isFinite(origin)||origin<0)return null;
 const buffer=context.createBuffer(1,pcm.length,RATE);buffer.getChannelData(0).set(pcm);
 const source=context.createBufferSource();source.buffer=buffer;source.connect(destination);
 let ended=false;source.addEventListener('ended',()=>{ended=true;source.disconnect();},{once:true});
 try{source.start(origin);}catch(err){source.disconnect();throw err;}
 return {origin,durationSamples:pcm.length,elapsedMs:()=>ended?1000*pcm.length/RATE:(context.currentTime-origin)*1000,
   stop(){try{source.stop();}catch{}try{source.disconnect();}catch{}}};
}
export function createPictureRecutTransport(onInterrupted=()=>{}){
 let context,active,epoch=0;
 function stop(){epoch++;const was=active;active=null;was?.stop();}
 async function start(plan){
  stop();const token=epoch;
  const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;if(!Audio)throw Error('Audio unavailable');
  if(!context||context.state==='closed'){
   const x=context=new Audio({latencyHint:'interactive'});
   x.addEventListener('statechange',()=>{if(x===context&&active&&x.state!=='running'){stop();onInterrupted();}});
  }
  const c=context;if(c.state!=='running')await c.resume();
  if(token!==epoch||c!==context||c.state!=='running')return null;
  const run=active=schedulePictureRecutSamples(c,plan);
  if(!run)return null;
  return {elapsedMs:()=>active===run&&c.state==='running'?run.elapsedMs():null};
 }
 return {start,stop};
}
