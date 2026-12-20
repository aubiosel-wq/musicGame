const RATE=48000,frame=ms=>Math.round(ms*48);
const neutral=(a,b)=>a.atMs-b.atMs||a.endMs-b.endMs||a.midi-b.midi||a.gain-b.gain;
export function renderOrganCouplerSamples(plan){
 if(!Number.isFinite(plan?.durationMs)||plan.durationMs<=0||plan.durationMs>10000||
    !Array.isArray(plan.events)||plan.events.length>128)return null;
 const n=frame(plan.durationMs), ok=e=>e&&e.wave==='sine'&&Number.isInteger(e.midi)&&e.midi>=0&&e.midi<=127&&
  Number.isFinite(e.atMs)&&Number.isFinite(e.endMs)&&e.atMs>=0&&e.endMs>e.atMs&&e.endMs<=plan.durationMs&&
  Number.isFinite(e.gain)&&e.gain>0&&e.gain<=.14&&Number.isFinite(e.attackMs)&&e.attackMs>=0&&
  Number.isFinite(e.releaseMs)&&e.releaseMs>=0&&e.attackMs+e.releaseMs<=e.endMs-e.atMs;
 if(!plan.events.every(ok))return null;
 const out=new Float32Array(n);
 // No rank-specific timbre or pan: equal sound multisets deliberately null.
 for(const e of [...plan.events].sort(neutral)){
  const a=frame(e.atMs),z=frame(e.endMs),u=frame(e.attackMs),d=frame(e.releaseMs),dphi=2*Math.PI*440*2**((e.midi-69)/12)/RATE;
  for(let j=0;j<z-a;j++)out[a+j]+=e.gain*Math.min(u?j/u:1,d?(z-a-1-j)/d:1,1)*Math.sin(dphi*j);
 }
 return out;
}
export function scheduleOrganCouplerSamples(context,plan,{origin=context.currentTime+.085,destination=context.destination}={}){
 const data=renderOrganCouplerSamples(plan);
 if(!data?.length||!Number.isFinite(origin)||origin<0)return null;
 const b=context.createBuffer(1,data.length,RATE);b.getChannelData(0).set(data);
 const s=context.createBufferSource();s.buffer=b;s.connect(destination);let ended=false;
 s.addEventListener('ended',()=>{ended=true;s.disconnect();},{once:true});
 try{s.start(origin);}catch(e){s.disconnect();throw e;}
 return {durationSamples:data.length,origin,elapsedMs:()=>ended?1000*data.length/RATE:(context.currentTime-origin)*1000,
   stop(){try{s.stop();}catch{}try{s.disconnect();}catch{}}};
}
export function createOrganCouplerTransport(onInterrupted=()=>{}){
 let ctx,active,epoch=0;
 function stop(){epoch++;const x=active;active=null;x?.stop();}
 async function start(plan){
  stop();const token=epoch;
  const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
  if(!Audio)throw Error('Unavailable');
  if(!ctx||ctx.state==='closed'){
   const fresh=ctx=new Audio({latencyHint:'interactive'});
   fresh.addEventListener('statechange',()=>{if(ctx===fresh&&active&&fresh.state!=='running'){stop();onInterrupted();}});
  }
  const c=ctx;if(c.state!=='running')await c.resume();
  if(ctx!==c||epoch!==token||c.state!=='running')return null;
  const r=active=scheduleOrganCouplerSamples(c,plan);
  return r?{elapsedMs:()=>r===active&&c.state==='running'?r.elapsedMs():null}:null;
 }
 return {start,stop};
}
