const LENGTH=0.72, OPEN=60, CLOSE=660, ATTACK=30, RELEASE=50, PEAK=0.12;
export const OCCLUSION_AUDITION_SECONDS=LENGTH;

export function scheduleOcclusion(context,plan,{destination=context?.destination,start=Number(context?.currentTime)+0.045,onEnd=null}={}){
 const now=context?.currentTime,nyquist=(context?.sampleRate??0)/2;
 const lo=plan?.events?.[0],hi=plan?.events?.[1];
 const valid=e=>e?.wave==='sine'&&e.atMs===OPEN&&e.endMs===CLOSE&&e.attackMs===ATTACK&&e.releaseMs===RELEASE
  &&Number.isFinite(e.hz)&&e.hz>=80&&e.hz<=6000&&e.hz<nyquist&&Number.isFinite(e.gain)&&e.gain>=0&&e.gain<=1;
 if(!Number.isFinite(now)||!Number.isFinite(start)||start<now||!destination
   ||plan?.durationMs!==720||!Array.isArray(plan.events)||plan.events.length!==2||!valid(lo)||!valid(hi)
   ||lo.band!=='low'||hi.band!=='high'||lo.hz>=hi.hz|| (onEnd!==null&&typeof onEnd!=='function'))return null;
 const end=start+LENGTH, bus=context.createGain(), nodes=[];
 let active=true;
 const finish=reason=>{
  if(!active)return;
  active=false;
  for(const row of nodes){row.osc.onended=null;row.osc.disconnect();row.envelope.disconnect();}
  bus.disconnect();
  if(onEnd)onEnd(reason);
 };
 const stop=()=>{
  if(!active)return false;
  const when=context.currentTime;
  bus.gain.cancelScheduledValues(when);bus.gain.setValueAtTime(0,when);
  for(const row of nodes)try{row.osc.stop(when);}catch{}
  finish('stop');
  return true;
 };
 bus.connect(destination);bus.gain.setValueAtTime(1,now);
 for(const {hz,gain,atMs,endMs,attackMs,releaseMs} of [lo,hi]){
  const osc=context.createOscillator(),envelope=context.createGain(),level=PEAK*gain;
  const on=start+atMs/1000,off=start+endMs/1000;
  osc.type='sine';
  osc.frequency.value=hz;
  osc.frequency.setValueAtTime(hz,on);
  envelope.gain.value=0;
  envelope.gain.setValueAtTime(0,on);
  envelope.gain.linearRampToValueAtTime(level,on+attackMs/1000);
  envelope.gain.setValueAtTime(level,off-releaseMs/1000);
  envelope.gain.linearRampToValueAtTime(0,off);
  osc.connect(envelope);envelope.connect(bus);
  nodes.push({osc,envelope,on,off});
 }
 // Keep completion anchored to the common silent tail rather than either partial.
 const clock=context.createConstantSource();
 clock.offset.value=0;
 clock.connect(bus);
 nodes.push({osc:clock,envelope:{disconnect(){}},on:start,off:end});
 clock.onended=()=>finish('ended');
 for(const row of nodes){row.osc.start(row.on);row.osc.stop(row.off);}
 return Object.freeze({start,end,stop,isActive:()=>active});
}
