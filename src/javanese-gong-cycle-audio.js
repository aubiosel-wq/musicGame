const RATE = 48000;
const frame = ms => Math.round(ms * RATE / 1000);
const roleOk = new Set(['pulse','marker','gong']);
export function renderJavaneseGongCycleSamples(plan) {
  if (!Number.isSafeInteger(plan?.durationSamples) || plan.durationSamples <= 0 || plan.durationSamples > RATE*8 ||
      !Number.isFinite(plan.durationMs) || frame(plan.durationMs)!==plan.durationSamples ||
      !Array.isArray(plan.events) || plan.events.length<1 || plan.events.length>80) return null;
  const valid = e => e && roleOk.has(e.role) && e.wave==='sine' && Number.isFinite(e.hz) && e.hz>=30 && e.hz<=4000 &&
    Number.isInteger(e.startSample) && Number.isInteger(e.endSample) && e.startSample>=0 &&
    e.endSample<=plan.durationSamples && e.endSample>e.startSample &&
    e.startSample===frame(e.atMs) && e.endSample===frame(e.endMs) &&
    Number.isFinite(e.gain) && e.gain>0 && e.gain<=.15 &&
    Number.isFinite(e.attackMs) && e.attackMs>=0 && Number.isFinite(e.releaseMs) && e.releaseMs>=0 &&
    frame(e.attackMs)+frame(e.releaseMs)<=e.endSample-e.startSample;
  if (!plan.events.every(valid)) return null;
  const out = new Float32Array(plan.durationSamples);
  for (const e of plan.events) {
    const count=e.endSample-e.startSample, rise=frame(e.attackMs), fall=frame(e.releaseMs), angle=2*Math.PI*e.hz/RATE;
    for(let i=0;i<count;i++){
      const env=Math.min(1,rise?i/rise:1,fall?(count-1-i)/fall:1);
      out[e.startSample+i]+=e.gain*env*Math.sin(angle*i);
    }
  }
  return out;
}
export function scheduleJavaneseGongCycleSamples(context,plan,{destination=context.destination,origin=context.currentTime+.085}={}){
  const pcm=renderJavaneseGongCycleSamples(plan);
  if(!pcm || !Number.isFinite(origin) || origin<0)return null;
  const buffer=context.createBuffer(1,pcm.length,RATE);
  buffer.getChannelData(0).set(pcm);
  const source=context.createBufferSource();
  source.buffer=buffer;
  source.connect(destination);
  let ended=false, stopped=false;
  source.addEventListener('ended',()=>{if(!stopped)ended=true;source.disconnect();},{once:true});
  try{source.start(origin);}catch(error){source.disconnect();throw error;}
  return {origin,durationSamples:pcm.length,
    elapsedMs:()=>ended?1000*pcm.length/RATE:(context.currentTime-origin)*1000, completed:()=>ended&&!stopped,
    stop(){stopped=true;try{source.stop();}catch{}try{source.disconnect();}catch{}}};
}
export function createJavaneseGongCycleTransport(onInterrupted=()=>{}){
  let context,active=null,epoch=0;
  function stop(){epoch++;const previous=active;active=null;previous?.stop();}
  async function start(plan){
    stop();
    const token=epoch;
    const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!Audio)throw Error('Audio unavailable');
    if(!context||context.state==='closed'){
      const c=context=new Audio({latencyHint:'interactive'});
      c.addEventListener('statechange',()=>{if(context===c&&active&&c.state!=='running'){stop();onInterrupted();}});
    }
    const c=context;
    if(c.state!=='running')await c.resume();
    if(c!==context||token!==epoch||c.state!=='running')return null;
    const scheduled=active=scheduleJavaneseGongCycleSamples(c,plan);
    return scheduled?{elapsedMs:()=>active===scheduled&&c.state==='running'?scheduled.elapsedMs():null,
      completed:()=>active===scheduled&&c.state==='running'&&scheduled.completed()}:null;
  }
  return {start,stop};
}
