// Literal native transport for the original fixed call and an authored answer.
const roleSpecs=Object.freeze({count:Object.freeze(['sine',.06]),call:Object.freeze(['triangle',.16]),answer:Object.freeze(['triangle',.16])});
function valid(plan){
 if(!plan||!['call','a','b'].includes(plan.scope)||!Number.isFinite(plan.durationMs)||
  plan.durationMs<900||plan.durationMs>5800||!Number.isFinite(plan.countMs)||plan.countMs<900||
  !Array.isArray(plan.events)||plan.events.length===0||plan.events.length>16)return false;
 const seen=new Set();
 for(const e of plan.events){
  if(!e||!Object.hasOwn(roleSpecs,e.role)||!Number.isInteger(e.midi)||e.midi<60||e.midi>84||!Number.isInteger(e.atTick)||
   e.id!==e.role+':'+e.atTick||seen.has(e.id)||e.hz!==440*2**((e.midi-69)/12)||
   !Number.isFinite(e.startMs)||e.startMs<0||!Number.isFinite(e.durationMs)||e.durationMs<40||
   e.endMs!==e.startMs+e.durationMs||e.endMs>plan.durationMs||
   e.wave!==roleSpecs[e.role][0]||e.gain!==roleSpecs[e.role][1])return false;
  if(e.role==='count'){if(e.atTick>=0||e.startMs>=plan.countMs||e.midi!==84)return false;}
  else if(e.atTick<0||e.startMs<plan.countMs||!['call','answer'].includes(e.role)||
   (e.role==='answer'&&plan.scope==='call'))return false;
  seen.add(e.id);
 }
 return true;
}
export function createEchoAnswerTransport(onInterruption=()=>{}){
 let ctx,active,version=0;
 function stop(){
  version++;const old=active;active=null;
  if(!old)return;
  try{old.master.disconnect();}catch{}
  for(const osc of old.nodes){try{osc.stop();}catch{}}
 }
 async function start(plan){
  stop();const stamp=version;
  if(!valid(plan))return null;
  const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
  if(!Audio)throw Error('Audio unavailable');
  if(!ctx||ctx.state==='closed'){
   const source=new Audio({latencyHint:'interactive'});ctx=source;
   source.addEventListener('statechange',()=>{
    if(source===ctx&&active&&source.state!=='running'){stop();onInterruption();}
   });
  }
  const c=ctx;
  if(c.state!=='running')await c.resume();
  if(c!==ctx||stamp!==version)return null;
  if(c.state!=='running')throw Error('Audio clock unavailable');
  const master=c.createGain();master.gain.value=.46;master.connect(c.destination);
  const run={master,origin:c.currentTime+.10,nodes:[]};active=run;
  try{
   for(const e of plan.events){
    const o=c.createOscillator(),g=c.createGain(),a=run.origin+e.startMs/1000,b=run.origin+e.endMs/1000;
    o.type=e.wave;o.frequency.value=e.hz;
    g.gain.setValueAtTime(.0001,a);g.gain.exponentialRampToValueAtTime(e.gain,a+(e.role==='count'?.004:.010));
    g.gain.exponentialRampToValueAtTime(e.gain*.60,b-(e.role==='count'?.014:.022));
    g.gain.exponentialRampToValueAtTime(.0001,b);
    o.connect(g).connect(master);run.nodes.push(o);
    o.addEventListener('ended',()=>{o.disconnect();g.disconnect();},{once:true});
    o.start(a);o.stop(b);
   }
   return {elapsedMs:()=>active===run&&c.state==='running'?(c.currentTime-run.origin)*1000:null};
  }catch(e){if(active===run)stop();throw e;}
 }
 return {start,stop};
}
