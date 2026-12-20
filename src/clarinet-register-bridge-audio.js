// A continuous oscillator models a continuous teaching gate, not reed physics.
const roles=new Set(['clarinet','band','cue']);
function valid(plan){
 if(!['all','clarinet','band'].includes(plan?.scope)||!Number.isFinite(plan.durationMs)||plan.durationMs<=0||plan.durationMs>20000
   ||!Array.isArray(plan.events)||plan.events.length<1||plan.events.length>20)return false;
 return Array.from(plan.events).every(e=>{
  if(!e||!roles.has(e.role)||!Number.isFinite(e.startMs)||!Number.isFinite(e.endMs)||e.startMs<0||e.startMs>=e.endMs||e.endMs>plan.durationMs||
    !Number.isFinite(e.hz)||e.hz<=20||e.hz>=3000||!Number.isFinite(e.gain)||e.gain<=0||e.gain>.25||!Number.isFinite(e.pan)||Math.abs(e.pan)>1||
    !Array.isArray(e.steps)||e.steps.length>20)return false;
  if(e.role!=='clarinet')return plan.scope!=='clarinet'&&e.wave==='sine'&&!e.steps.length;
  if(plan.scope==='band'||e.wave!=='triangle'||e.steps[0]?.atMs!==e.startMs||e.steps[0]?.hz!==e.hz)return false;
  return Array.from(e.steps).every((s,i)=>s&&Number.isFinite(s.atMs)&&Number.isFinite(s.hz)&&s.hz>20&&s.hz<3000&&
   s.atMs>=e.startMs&&s.atMs<e.endMs&&(!i||s.atMs>e.steps[i-1].atMs));
 });
}
export function createClarinetBridgeTransport({audio=()=>globalThis.AudioContext??globalThis.webkitAudioContext,interrupted=()=>{}}={}){
 let ctx,run,epoch=0;
 function stop(){
  epoch++;const old=run;run=null;
  if(!old)return;
  try{old.output.disconnect();}catch{/* already disconnected */}
  for(const o of old.nodes)try{o.stop();}catch{/* already ended */}
 }
 async function start(plan,owns=()=>true){
  stop();const rev=epoch;
  if(!valid(plan)||!owns())return null;
  if(!ctx||ctx.state==='closed'){
   const Audio=audio();if(typeof Audio!=='function')throw Error('Audio unavailable');
   const c=new Audio({latencyHint:'interactive'});ctx=c;
   c.addEventListener('statechange',()=>{if(ctx===c&&run&&c.state!=='running'){stop();interrupted();}});
  }
  const c=ctx;
  if(c.state!=='running')await c.resume();
  if(epoch!==rev||ctx!==c||!owns())return null;
  if(c.state!=='running')throw Error('Audio unavailable');
  const output=c.createGain();output.gain.value=.72;output.connect(c.destination);
  const current=run={output,nodes:[],origin:c.currentTime+.10};
  try{
   for(const e of plan.events){
    const o=c.createOscillator(),amp=c.createGain();
    current.nodes.push(o);o.type=e.wave;
    const start=current.origin+e.startMs/1000,end=current.origin+e.endMs/1000,span=end-start;
    o.frequency.setValueAtTime(e.hz,start);
    // No new oscillator or envelope attack for an internal change.
    for(const s of e.steps.slice(1))o.frequency.setValueAtTime(s.hz,current.origin+s.atMs/1000);
    amp.gain.setValueAtTime(0,start);
    amp.gain.linearRampToValueAtTime(e.gain,start+Math.min(.007,span*.2));
    amp.gain.setValueAtTime(e.gain,end-Math.min(.013,span*.27));
    amp.gain.linearRampToValueAtTime(0,end);
    o.connect(amp);
    const stereo=c.createStereoPanner?.();
    if(stereo){stereo.pan.value=e.pan;amp.connect(stereo).connect(output);}
    else amp.connect(output);
    o.start(start);o.stop(end);
   }
   return {elapsedMs:()=>run===current&&c.state==='running'?(c.currentTime-current.origin)*1000:null};
  }catch(e){if(run===current)stop();throw e;}
 }
 return {start,stop};
}
