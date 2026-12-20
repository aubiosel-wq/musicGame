const RATE=48000;
const frames=ms=>Math.round(ms*RATE/1000);

export function renderBassPedalPointSamples(plan){
  if(plan?.sampleRate!==RATE||!Number.isSafeInteger(plan.durationSamples)||plan.durationSamples<=0||
     plan.durationSamples>RATE*8||!Number.isFinite(plan.durationMs)||frames(plan.durationMs)!==plan.durationSamples||
     !Array.isArray(plan.events)||!plan.events.length||plan.events.length>28)return null;
  for(const e of plan.events){
    if(!e||e.wave!=='sine'||!['pedal','upper'].includes(e.role)||
       !Number.isSafeInteger(e.startSample)||!Number.isSafeInteger(e.endSample)||e.startSample<0||
       e.endSample<=e.startSample||e.endSample>plan.durationSamples||
       !Number.isFinite(e.atMs)||!Number.isFinite(e.endMs)||frames(e.atMs)!==e.startSample||frames(e.endMs)!==e.endSample||
       !Number.isFinite(e.hz)||e.hz<30||e.hz>4000||!Number.isFinite(e.gain)||e.gain<0||e.gain>.25||
       !Number.isFinite(e.attackMs)||e.attackMs<0||!Number.isFinite(e.releaseMs)||e.releaseMs<0||
       frames(e.attackMs)+frames(e.releaseMs)>=e.endSample-e.startSample)return null;
  }
  const pcm=new Float32Array(plan.durationSamples);
  for(const e of plan.events){
    const n=e.endSample-e.startSample,a=frames(e.attackMs),r=frames(e.releaseMs),phase=2*Math.PI*e.hz/RATE;
    for(let i=0;i<n;i++){
      const envelope=Math.min(1,a?i/a:1,r?(n-1-i)/r:1);
      pcm[e.startSample+i]+=e.gain*envelope*Math.sin(phase*i);
    }
  }
  return pcm;
}

export function scheduleBassPedalPointSamples(context,plan,{destination=context.destination,origin=context.currentTime+.085}={}){
  const pcm=renderBassPedalPointSamples(plan);
  if(!pcm||!Number.isFinite(origin)||origin<0)return null;
  const buffer=context.createBuffer(1,pcm.length,RATE);
  buffer.getChannelData(0).set(pcm);
  const source=context.createBufferSource();
  source.buffer=buffer;source.connect(destination);
  let ended=false,cancelled=false;
  source.addEventListener('ended',()=>{
    ended=!cancelled;
    source.disconnect();
  },{once:true});
  try{source.start(origin);}catch(error){source.disconnect();throw error;}
  return {origin,durationSamples:pcm.length,
    elapsedMs:()=>ended?1000*pcm.length/RATE:(context.currentTime-origin)*1000,
    completed:()=>ended&&!cancelled,
    stop(){cancelled=true;try{source.stop();}catch{}try{source.disconnect();}catch{}}};
}

export function createBassPedalPointTransport(onInterrupted=()=>{}){
  let context,active=null,epoch=0;
  function stop(){epoch++;const old=active;active=null;old?.stop();}
  async function start(plan){
    stop();
    const token=epoch,Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!Audio)throw Error('Web Audio unavailable');
    if(!context||context.state==='closed'){
      const c=context=new Audio({latencyHint:'interactive'});
      c.addEventListener('statechange',()=>{
        if(context===c&&active&&c.state!=='running'){stop();onInterrupted();}
      });
    }
    const c=context;
    if(c.state!=='running')await c.resume();
    if(c!==context||token!==epoch||c.state!=='running')return null;
    const run=active=scheduleBassPedalPointSamples(c,plan);
    return run?{
      elapsedMs:()=>active===run&&c.state==='running'?run.elapsedMs():null,
      completed:()=>active===run&&c.state==='running'&&run.completed()
    }:null;
  }
  return {start,stop};
}
