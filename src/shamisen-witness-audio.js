// Controlled demonstration signals; not a representation of a real shamisen.
const roles=new Set(['core','strike','tail','reference']);
export function validateShamisenWitnessPlan(plan){
 if(!Number.isFinite(plan?.durationMs)||plan.durationMs<50||plan.durationMs>15000||
    !Array.isArray(plan.events)||plan.events.length>24)return false;
 return [...plan.events].every(e=>e&&roles.has(e.role)&&e.wave==='sine'&&
   [e.atMs,e.endMs,e.hz,e.gain,e.floorGain,e.attackMs,e.releaseMs].every(Number.isFinite)&&
   e.atMs>=0&&e.endMs<=plan.durationMs&&e.attackMs>0&&e.releaseMs>0&&
   e.endMs-e.atMs>e.attackMs+e.releaseMs&&e.hz>25&&e.hz<6000&&
   e.gain>0&&e.gain<=.35&&e.floorGain>=0&&e.floorGain<=e.gain);
}
export function renderShamisenWitness(context,plan,origin,destination=context.destination){
 if(!validateShamisenWitnessPlan(plan)||!Number.isFinite(origin)||origin<context.currentTime)throw Error('Invalid study signal schedule');
 if(!plan.events.length)return {stop(){}};
 const bus=context.createGain(),live=new Set();let terminated=false;
 function drop(record){
  if(!live.delete(record))return;
  try{record.source.disconnect();}catch{}try{record.envelope.disconnect();}catch{}
 }
 function stop(cut=true){
  if(terminated)return;terminated=true;
  for(const record of live){
   if(cut)try{record.source.stop();}catch{}
   drop(record);
  }
  try{bus.disconnect();}catch{}
 }
 try{
  bus.connect(destination);
  for(const e of plan.events){
   const source=context.createOscillator(),envelope=context.createGain();
   const at=origin+e.atMs/1000,end=origin+e.endMs/1000;
   const record={source,envelope};live.add(record);
   source.type=e.wave;source.frequency.value=e.hz;
   source.frequency.setValueAtTime(e.hz,at);
   envelope.gain.setValueAtTime(0,at);
   envelope.gain.linearRampToValueAtTime(e.gain,at+e.attackMs/1000);
   envelope.gain.linearRampToValueAtTime(e.floorGain,end-e.releaseMs/1000);
   envelope.gain.linearRampToValueAtTime(0,end);
   source.connect(envelope).connect(bus);
   source.addEventListener?.('ended',()=>drop(record),{once:true});
   source.start(at);source.stop(end);
  }
 }catch(e){stop();throw e;}
 return {stop};
}
export function createShamisenWitnessTransport(onInterrupted=()=>{}){
 let context,current=null,generation=0;
 function stop(){generation++;const run=current;current=null;run?.graph.stop();}
 async function start(plan){
  stop();const ticket=generation;
  if(!validateShamisenWitnessPlan(plan)||!plan.events.length)return null;
  const exact={durationMs:plan.durationMs,events:plan.events.map(e=>({...e}))};
  const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
  if(!Audio)throw Error('Audio not available');
  if(!context||context.state==='closed'){
   const opened=context=new Audio({latencyHint:'interactive'});
   opened.addEventListener('statechange',()=>{
    if(opened===context&&current&&opened.state!=='running'){stop();onInterrupted();}
   });
  }
  const c=context;
  if(c.state!=='running')await c.resume();
  if(context!==c||ticket!==generation)return null;
  if(c.state!=='running')throw Error('Audio not running');
  const origin=c.currentTime+.100,run=current={graph:renderShamisenWitness(c,exact,origin),origin};
  return {durationMs:exact.durationMs,elapsedMs:()=>run===current&&c.state==='running'?(c.currentTime-origin)*1000:null};
 }
 return {start,stop};
}
