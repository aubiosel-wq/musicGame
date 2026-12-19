// The same bounded pitches and articulation sound at each authored actual
// onset. A/B can be heard alone or with modest opposite pan; no auto-fill.
export function createPhaseWalkTransport(onInterruption=()=>{}){
 let context,active,epoch=0;
 function stop(){
  epoch++;const old=active;active=null;
  if(old){
   try{old.master.disconnect();}catch{}
   for(const node of old.nodes){try{node.stop();}catch{}}
  }
 }
 function valid(plan){
  return Number.isFinite(plan?.durationMs)&&plan.durationMs>0&&plan.durationMs<20000&&
   Array.isArray(plan.events)&&plan.events.length>0&&plan.events.length<=100&&
   plan.events.every(e=>['reference','moving'].includes(e.voice)&&Number.isInteger(e.midi)&&e.midi>=0&&e.midi<=127&&
    Number.isFinite(e.atMs)&&e.atMs>=0&&Number.isFinite(e.endMs)&&e.endMs-e.atMs>=32&&e.endMs<=plan.durationMs);
 }
 async function start(plan){
  stop();const token=epoch;
  if(!valid(plan))return null;
  const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
  if(!Audio)throw Error('Audio unavailable');
  if(!context||context.state==='closed'){
   const fresh=new Audio({latencyHint:'interactive'});context=fresh;
   fresh.addEventListener('statechange',()=>{if(context===fresh&&active&&fresh.state!=='running'){stop();onInterruption();}});
  }
  const c=context;
  if(c.state!=='running')await c.resume();
  if(c!==context||token!==epoch)return null;
  if(c.state!=='running')throw Error('Audio not running');
  const master=c.createGain();master.gain.value=.54;master.connect(c.destination);
  const run=active={master,start:c.currentTime+.100,nodes:[]};
  try{
   function stage(pan){
    if(typeof c.createStereoPanner!=='function')return master;
    const bus=c.createStereoPanner();bus.pan.value=pan;bus.connect(master);return bus;
   }
   const buses={reference:stage(-.32),moving:stage(.32)};
   for(const e of plan.events){
    const osc=c.createOscillator(),env=c.createGain(),at=run.start+e.atMs/1000,end=run.start+e.endMs/1000;
    const amp=Number.isFinite(e.gain)?Math.min(.24,Math.max(.03,e.gain)):.17;
    osc.type='triangle';osc.frequency.value=440*2**((e.midi-69)/12);
    env.gain.setValueAtTime(.0001,at);env.gain.exponentialRampToValueAtTime(amp,at+.012);
    env.gain.exponentialRampToValueAtTime(amp*.56,end-.018);env.gain.exponentialRampToValueAtTime(.0001,end);
    osc.connect(env).connect(buses[e.voice]);run.nodes.push(osc);
    osc.addEventListener('ended',()=>{osc.disconnect();env.disconnect();},{once:true});osc.start(at);osc.stop(end);
   }
   return {elapsedMs:()=>active===run&&c.state==='running'?(c.currentTime-run.start)*1000:null};
  }catch(error){if(active===run)stop();throw error;}
 }
 return {start,stop};
}
