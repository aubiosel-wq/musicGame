// Synthetic ringing-key approximation, not an acoustic/acoustic-pedal emulator.
// Carrier, attack and decay are the same in every audition before release.
const hz=m=>440*2**((m-69)/12);
function valid(plan){
 return Number.isFinite(plan?.durationMs)&&plan.durationMs>0&&plan.durationMs<30_000&&
  Array.isArray(plan.events)&&plan.events.length>0&&plan.events.length<32&&
  plan.events.every(e=>Number.isInteger(e.midi)&&e.midi>=0&&e.midi<=127&&
   Number.isFinite(e.atMs)&&e.atMs>=0&&Number.isFinite(e.endMs)&&e.endMs-e.atMs>=60&&e.endMs<=plan.durationMs);
}

export function createSostenutoTransport(interrupted=()=>{}){
 let context,active,epoch=0;
 function stop(){
  epoch++;const prior=active;active=null;
  if(!prior)return;
  try{prior.master.disconnect();}catch{/* detached */}
  for(const n of prior.nodes){try{n.stop();}catch{/* ended */}}
 }
 function replay(run,e){
  const onset=run.start+e.atMs/1000,end=run.start+e.endMs/1000;
  const noteSeconds=end-onset,attack=.008,release=Math.min(.031,noteSeconds*.30);
  const releaseAt=end-release, steady=onset+attack,floor=.00012;
  const place=context.createStereoPanner?.(),chan=context.createGain();
  if(place){
   const value=Number.isFinite(e.pan)?e.pan:(e.role==='low'?-.18:.18);
   place.pan.value=Math.max(-1,Math.min(1,value));chan.connect(place).connect(run.master);
  }else chan.connect(run.master);
  // A note's partials share one gain curve. Safe independent stop/disconnect
  // so no old chord can restart if a suspended clock resumes.
  for(const [factor,wave,scale] of [[1,'triangle',1],[3,'sine',.16]]){
   const osc=context.createOscillator(),amp=context.createGain();
   const gain=Number.isFinite(e.gain)?Math.max(.025,Math.min(.24,e.gain)):.125;
   const peak=gain*scale, decay=(e.role==='low'?1.55:.93)/factor,aged=floor+(peak-floor)*Math.exp(-(releaseAt-steady)/decay);
   osc.type=wave;osc.frequency.value=hz(e.midi)*factor;
   amp.gain.setValueAtTime(floor,onset);
   amp.gain.exponentialRampToValueAtTime(peak,steady);
   amp.gain.setTargetAtTime(floor,steady,decay);
   amp.gain.setValueAtTime(aged,releaseAt);
   amp.gain.exponentialRampToValueAtTime(floor,end);
   osc.connect(amp).connect(chan);
   run.nodes.push(osc);
   osc.addEventListener('ended',()=>{osc.disconnect();amp.disconnect();},{once:true});
   osc.start(onset);osc.stop(end);
  }
 }
 async function start(plan){
  stop();const t=epoch;
  if(!valid(plan))return null;
  const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
  if(!Audio)throw Error('Audio unavailable');
  if(!context||context.state==='closed'){
   const c=new Audio({latencyHint:'interactive'});
   context=c;
   c.addEventListener('statechange',()=>{
    if(c!==context||!active||c.state==='running')return;
    stop();interrupted();
   });
  }
  const c=context;
  if(c.state!=='running')await c.resume();
  if(t!==epoch||c!==context)return null;
  if(c.state!=='running')throw Error('Audio unavailable');
  const master=c.createGain();master.gain.value=.64;master.connect(c.destination);
  const run=active={start:c.currentTime+.105,master,nodes:[]};
  try{
   for(const event of plan.events)replay(run,event);
   return {elapsedMs:()=>active===run&&c.state==='running'?Math.max(0,(c.currentTime-run.start)*1000):null};
  }catch(err){if(active===run)stop();throw err;}
 }
 return {start,stop};
}
