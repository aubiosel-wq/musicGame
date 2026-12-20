// Two deliberately distinct synthesized desks share a single native clock.
// Solo/tutti reuses written entrances and pitches; no reference melody is added.
export function createDualTonicTransport(onInterruption=()=>{}){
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
   Array.isArray(plan.events)&&plan.events.length>0&&plan.events.length<=16&&
   plan.events.every(e=>['a','b'].includes(e.layer)&&Number.isInteger(e.midi)&&e.midi>=35&&e.midi<=88&&
    Number.isFinite(e.atMs)&&e.atMs>=0&&Number.isFinite(e.durationMs)&&e.durationMs>=72&&
    e.atMs+e.durationMs<=plan.durationMs+1e-5);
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
  const ctx=context;
  if(ctx.state!=='running')await ctx.resume();
  if(ctx!==context||token!==epoch)return null;
  if(ctx.state!=='running')throw Error('Audio not running');
  const master=ctx.createGain();master.gain.value=.46;master.connect(ctx.destination);
  const run=active={master,start:ctx.currentTime+.10,nodes:[]};
  try{
   const buses={};
   for(const e of plan.events)if(!buses[e.layer]){
    if(typeof ctx.createStereoPanner==='function'&&Number.isFinite(e.pan)){
     const bus=ctx.createStereoPanner();bus.pan.value=Math.min(.42,Math.max(-.42,e.pan));bus.connect(master);buses[e.layer]=bus;
    }else buses[e.layer]=master;
   }
   for(const e of plan.events){
    const o=ctx.createOscillator(),g=ctx.createGain(),start=run.start+e.atMs/1000,end=start+e.durationMs/1000;
    const base=440*2**((e.midi-69)/12);
    const amp=Number.isFinite(e.gain)?Math.min(.25,Math.max(.035,e.gain)):.16;
    const tone=e.layer==='a'?'triangle':'sine';
    o.type=tone;o.frequency.value=base;
    g.gain.setValueAtTime(.0001,start);
    g.gain.exponentialRampToValueAtTime(amp,start+(tone==='triangle'?.010:.027));
    g.gain.exponentialRampToValueAtTime(amp*.55,end-.020);
    g.gain.exponentialRampToValueAtTime(.0001,end);
    o.connect(g).connect(buses[e.layer]);run.nodes.push(o);
    o.addEventListener('ended',()=>{o.disconnect();g.disconnect();},{once:true});o.start(start);o.stop(end);
   }
   return {elapsedMs:()=>active===run&&ctx.state==='running'?(ctx.currentTime-run.start)*1000:null};
  }catch(error){if(active===run)stop();throw error;}
 }
 return {start,stop};
}
