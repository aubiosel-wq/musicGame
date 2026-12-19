// Ideal sine components at the exact written frequencies. Comparison tones
// share the same mono bus: near matches really beat instead of splitting ears.
export function createSpectralVoicingTransport(onInterruption=()=>{}){
 let context,active,epoch=0;
 function stop(){
  epoch++;const old=active;active=null;
  if(old){
   try{old.master.disconnect();}catch{}
   for(const node of old.nodes){try{node.stop();}catch{}}
  }
 }
 function valid(plan){
  return Number.isFinite(plan?.durationMs)&&plan.durationMs>0&&plan.durationMs<24000&&
   Array.isArray(plan.events)&&plan.events.length>0&&plan.events.length<=12&&
   plan.events.every(e=>Number.isFinite(e.hz)&&e.hz>=28&&e.hz<=2600&&Number.isFinite(e.atMs)&&e.atMs>=0&&
    Number.isFinite(e.endMs)&&e.endMs-e.atMs>=60&&e.endMs<=plan.durationMs);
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
  const master=c.createGain();master.gain.value=.36;master.connect(c.destination);
  const run=active={master,start:c.currentTime+.10,nodes:[]};
  try{
   for(const e of plan.events){
    const osc=c.createOscillator(),shape=c.createGain(),at=run.start+e.atMs/1000,end=run.start+e.endMs/1000;
    osc.type='sine';osc.frequency.value=e.hz;
    const peak=Number.isFinite(e.gain)?Math.min(.19,Math.max(.025,e.gain)):.13;
    shape.gain.setValueAtTime(.0001,at);shape.gain.exponentialRampToValueAtTime(peak,at+.025);
    shape.gain.setValueAtTime(peak,end-.025);shape.gain.exponentialRampToValueAtTime(.0001,end);
    let spread=null;
    if((plan.scope==='reference'||plan.scope==='draft')&&typeof c.createStereoPanner==='function'&&Number.isFinite(e.pan)){
     spread=c.createStereoPanner();spread.pan.value=Math.max(-.4,Math.min(.4,e.pan));spread.connect(master);
    }
    osc.connect(shape).connect(spread??master);run.nodes.push(osc);
    osc.addEventListener('ended',()=>{osc.disconnect();shape.disconnect();spread?.disconnect();},{once:true});
    osc.start(at);osc.stop(end);
   }
   return {elapsedMs:()=>active===run&&c.state==='running'?(c.currentTime-run.start)*1000:null};
  }catch(error){if(active===run)stop();throw error;}
 }
 return {start,stop};
}
