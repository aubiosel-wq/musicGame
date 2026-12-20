const finite=(x,min,max)=>Number.isFinite(x)&&min<=x&&x<=max;

// This synthesizes score timing. A printed slur keeps one envelope while
// frequencies step; it is not a measured acoustic clarinet gesture.
export function scheduleClarinetBreak(context,plan,{destination=context?.destination,start=Number(context?.currentTime)+0.06,onEnd=null}={}){
 const now=context?.currentTime,nyquist=(context?.sampleRate??0)/2, duration=plan?.durationMs;
 if(!destination||!finite(now,0,1e9)||!finite(start,now,1e9)||!finite(duration,160,8000)
  ||!Array.isArray(plan.events)||!plan.events.length||plan.events.length>24||(onEnd!==null&&typeof onEnd!=='function'))return null;
 let previous=-Infinity;
 for(const e of plan.events){
  if(!e||e.wave!=='sine'||!finite(e.atMs,0,duration)||e.atMs<previous||!finite(e.endMs,e.atMs+20,duration)
   ||!finite(e.gain,0,.18)||!finite(e.attackMs,0,140)||!finite(e.releaseMs,0,180)||e.attackMs+e.releaseMs>e.endMs-e.atMs
   ||!Array.isArray(e.points)||!e.points.length||e.points.length>10||e.points[0]?.atMs!==e.atMs)return null;
  let prior=-Infinity;
  for(const p of e.points){
   if(!p||!finite(p.atMs,e.atMs,e.endMs)||p.atMs<=prior||p.atMs>=e.endMs||!finite(p.hz,65,1200)||p.hz>=nyquist)return null;
   prior=p.atMs;
  }
  previous=e.endMs;
 }
 const end=start+duration/1000;
 const bus=context.createGain(),nodes=[];
 let active=true;
 bus.gain.setValueAtTime(1,now);bus.connect(destination);
 function finish(reason){
  if(!active)return;
  active=false;
  for(const {source,amp} of nodes){source.onended=null;source.disconnect();amp?.disconnect();}
  bus.disconnect();onEnd?.(reason);
 }
 function stop(){
  if(!active)return false;
  const when=context.currentTime;
  bus.gain.cancelScheduledValues(when);bus.gain.setValueAtTime(0,when);
  for(const {source} of nodes)try{source.stop(when);}catch{}
  finish('stop');return true;
 }
 for(const e of plan.events){
  const source=context.createOscillator(),amp=context.createGain();
  const on=start+e.atMs/1000,off=start+e.endMs/1000;
  source.type='sine';source.frequency.value=e.points[0].hz;
  for(const p of e.points)source.frequency.setValueAtTime(p.hz,start+p.atMs/1000);
  amp.gain.value=0;amp.gain.setValueAtTime(0,on);
  if(e.attackMs)amp.gain.linearRampToValueAtTime(e.gain,on+e.attackMs/1000);
  else amp.gain.setValueAtTime(e.gain,on);
  amp.gain.setValueAtTime(e.gain,off-e.releaseMs/1000);
  if(e.releaseMs)amp.gain.linearRampToValueAtTime(0,off);
  else amp.gain.setValueAtTime(0,off);
  source.connect(amp);amp.connect(bus);
  nodes.push({source,amp,on,off});
 }
 const marker=context.createConstantSource();marker.offset.value=0;marker.connect(bus);marker.onended=()=>finish('ended');
 nodes.push({source:marker,on:start,off:end});
 for(const n of nodes){n.source.start(n.on);n.source.stop(n.off);}
 return Object.freeze({start,end,stop,isActive:()=>active});
}
