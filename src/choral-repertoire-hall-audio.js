const voices=['upper','lower'];
const finite=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max;
export function scheduleChoralRepertoire(context,plan,{destination=context?.destination,start=Number(context?.currentTime)+0.06,onEnd=null}={}){
 const now=context?.currentTime,limit=(context?.sampleRate??0)/2;
 if(!destination||!finite(now,0,1e9)||!finite(start,now,1e9)||!finite(plan?.durationMs,160,8000)
  ||!Array.isArray(plan.events)||!plan.events.length||plan.events.length>48
  ||(onEnd!==null&&typeof onEnd!=='function'))return null;
 for(const e of plan.events){
  if(!e||!voices.includes(e.voice)||e.wave!=='sine'||!finite(e.atMs,0,plan.durationMs)
    ||!finite(e.endMs,e.atMs+20,plan.durationMs)||!finite(e.hz,65,1200)||e.hz>=limit
    ||!finite(e.gain,0,.18)||!finite(e.attackMs,0,140)||!finite(e.releaseMs,0,180)
    ||e.attackMs+e.releaseMs>e.endMs-e.atMs)return null;
 }
 for(const voice of voices){
  const subset=plan.events.filter(e=>e.voice===voice).sort((a,b)=>a.atMs-b.atMs);
  if(subset.some((e,i)=>i>0&&subset[i-1].endMs>e.atMs))return null;
 }
 const end=start+plan.durationMs/1000, master=context.createGain(), nodes=[];
 let active=true;
 master.gain.setValueAtTime(1,now);master.connect(destination);
 const finish=reason=>{
  if(!active)return;
  active=false;
  for(const {source,envelope} of nodes){source.onended=null;source.disconnect();envelope?.disconnect();}
  master.disconnect();onEnd?.(reason);
 };
 const stop=()=>{
  if(!active)return false;
  const at=context.currentTime;
  master.gain.cancelScheduledValues(at);master.gain.setValueAtTime(0,at);
  for(const {source} of nodes)try{source.stop(at);}catch{}
  finish('stop');return true;
 };
 for(const e of plan.events){
  const on=start+e.atMs/1000,off=start+e.endMs/1000;
  const source=context.createOscillator(),envelope=context.createGain();
  source.type='sine';source.frequency.value=e.hz;source.frequency.setValueAtTime(e.hz,on);
  envelope.gain.value=0;envelope.gain.setValueAtTime(0,on);
  if(e.attackMs>0)envelope.gain.linearRampToValueAtTime(e.gain,on+e.attackMs/1000);
  else envelope.gain.setValueAtTime(e.gain,on);
  envelope.gain.setValueAtTime(e.gain,off-e.releaseMs/1000);
  if(e.releaseMs>0)envelope.gain.linearRampToValueAtTime(0,off);
  else envelope.gain.setValueAtTime(0,off);
  source.connect(envelope);envelope.connect(master);nodes.push({source,envelope,on,off});
 }
 const clock=context.createConstantSource();clock.offset.value=0;clock.connect(master);
 nodes.push({source:clock,on:start,off:end});clock.onended=()=>finish('ended');
 for(const n of nodes){n.source.start(n.on);n.source.stop(n.off);}
 return Object.freeze({start,end,stop,isActive:()=>active});
}
