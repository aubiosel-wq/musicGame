// A fixed articulation exposes the written order rather than "performing" a
// correct sequence. Each non-empty written slot contributes one oscillator.
export function createRowMirrorTransport(onInterruption=()=>{}){
 let context,active,epoch=0;
 function stop(){
  epoch++;const old=active;active=null;
  if(old){try{old.master.disconnect();}catch{}for(const node of old.nodes){try{node.stop();}catch{}}}
 }
 async function start(plan){
  stop();const token=epoch;
  if(!Number.isFinite(plan?.durationMs)||plan.durationMs<=0||plan.durationMs>30_000||
     !Array.isArray(plan?.events)||!plan.events.length||plan.events.length>12||
     plan.events.some(e=>!Number.isInteger(e.midi)||e.midi<0||e.midi>127||!Number.isFinite(e.atMs)||e.atMs<0||
       !Number.isFinite(e.durationMs)||e.durationMs<44||e.atMs+e.durationMs>plan.durationMs))return null;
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
  const master=c.createGain();master.gain.value=.66;master.connect(c.destination);
  const r=active={master,start:c.currentTime+.095,nodes:[]};
  try{
   for(const e of plan.events){
    const node=c.createOscillator(),env=c.createGain(),n=r.start+e.atMs/1000,end=n+e.durationMs/1000;
    node.type='triangle';node.frequency.value=440*2**((e.midi-69)/12);
    const level=Number.isFinite(e.gain)?Math.max(.012,Math.min(.22,e.gain)):.17;
    env.gain.setValueAtTime(.0001,n);
    env.gain.exponentialRampToValueAtTime(level,n+.008);
    env.gain.exponentialRampToValueAtTime(level*.54,end-.024);
    env.gain.exponentialRampToValueAtTime(.0001,end);
    node.connect(env).connect(master);r.nodes.push(node);
    node.addEventListener('ended',()=>{node.disconnect();env.disconnect();},{once:true});
    node.start(n);node.stop(end);
   }
   return {elapsedMs:()=>active===r&&c.state==='running'?(c.currentTime-r.start)*1000:null};
  }catch(error){if(active===r)stop();throw error;}
 }
 return {start,stop};
}
