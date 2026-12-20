// Native playback for the exact authored voicing ledger. A and B share timbre,
// a fixed bass pedal and onset grid; choosing a solo omits the other lanes.
const TONES=Object.freeze({low:['warm','triangle'],middle:['air','sine'],top:['edge','triangle'],pedal:['floor','sine']});
const SCOPES=new Set(['all','low','middle','top','pedal']);
const finite=Number.isFinite;
function valid(plan){
 if(!finite(plan?.durationMs)||plan.durationMs<150||plan.durationMs>20000||!['strict','scale'].includes(plan.take)||!SCOPES.has(plan.scope)||
   !Array.isArray(plan.events)||plan.events.length===0||plan.events.length>13)return false;
 const ids=new Set();
 return plan.events.every(e=>{
  if(!e||!Object.hasOwn(TONES,e.voice)||e.take!==plan.take||e.instrument!==TONES[e.voice][0]||(plan.scope!=='all'&&e.voice!==plan.scope))return false;
  const pedal=e.voice==='pedal';
  const id=pedal?'pedal':e.voice+'-'+e.index;
  if(e.id!==id||ids.has(id)||!(pedal?e.index===null:Number.isInteger(e.index)&&e.index>=0&&e.index<=3))return false;
  ids.add(id);
  return Number.isInteger(e.midi)&&e.midi>=35&&e.midi<=92&&finite(e.atMs)&&e.atMs>=0&&finite(e.durationMs)&&e.durationMs>=72&&
   e.atMs+e.durationMs<=plan.durationMs+1e-5&&finite(e.gain)&&e.gain>=.03&&e.gain<=.25&&finite(e.pan)&&Math.abs(e.pan)<=.42&&
   (!pedal||(e.atMs===0&&e.durationMs===plan.durationMs));
 });
}

export function createHarmonyPlaningTransport(onInterruption=()=>{}){
 let context,active,epoch=0;
 function stop(){
  epoch++;const old=active;active=null;
  if(old){
   try{old.master.disconnect();}catch{}
   for(const node of old.nodes){try{node.stop();}catch{}}
   for(const bus of old.buses.values()){if(bus!==old.master){try{bus.disconnect();}catch{}}}
  }
 }
 async function start(plan){
  stop();const token=epoch;
  if(!valid(plan))return null;
  const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
  if(!Audio)throw Error('Audio unavailable');
  if(!context||context.state==='closed'){
   const fresh=new Audio({latencyHint:'interactive'});context=fresh;
   fresh.addEventListener('statechange',()=>{
    if(context===fresh&&active&&fresh.state!=='running'){stop();onInterruption();}
   });
  }
  const ctx=context;
  if(ctx.state!=='running')await ctx.resume();
  if(ctx!==context||token!==epoch)return null;
  if(ctx.state!=='running')throw Error('Audio not running');
  const master=ctx.createGain();master.gain.value=.45;master.connect(ctx.destination);
  const run={master,start:ctx.currentTime+.10,nodes:[],buses:new Map()};active=run;
  try{
   for(const e of plan.events){
    if(!run.buses.has(e.voice)){
     if(typeof ctx.createStereoPanner==='function'){
      const bus=ctx.createStereoPanner();bus.pan.value=e.pan;bus.connect(master);run.buses.set(e.voice,bus);
     }else run.buses.set(e.voice,master);
    }
    const o=ctx.createOscillator(),g=ctx.createGain(),begin=run.start+e.atMs/1000,end=begin+e.durationMs/1000;
    const isPedal=e.voice==='pedal';
    o.type=TONES[e.voice][1];o.frequency.value=440*2**((e.midi-69)/12);
    g.gain.setValueAtTime(.0001,begin);
    g.gain.exponentialRampToValueAtTime(e.gain,begin+(isPedal?.032:.015));
    g.gain.exponentialRampToValueAtTime(e.gain*(isPedal?.92:.62),end-.024);
    g.gain.exponentialRampToValueAtTime(.0001,end);
    o.connect(g).connect(run.buses.get(e.voice));run.nodes.push(o);
    o.addEventListener('ended',()=>{o.disconnect();g.disconnect();},{once:true});o.start(begin);o.stop(end);
   }
   return {elapsedMs:()=>active===run&&ctx.state==='running'?(ctx.currentTime-run.start)*1000:null};
  }catch(error){if(active===run)stop();throw error;}
 }
 return {start,stop};
}
