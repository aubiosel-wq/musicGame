// Render an authored melody and click rail on exactly the same sample clock.
// Rests do not schedule melody events. They may contain the separate reference click.
const RATE=48000;
const sample=ms=>Math.round(ms*RATE/1000);
const ii=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const scalar=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;

export function renderRhythmicScalingSamples(plan){
  if(plan?.sampleRate!==RATE||!ii(plan.durationSamples,1,RATE*20)||
    !scalar(plan.durationMs,1,20000)||sample(plan.durationMs)!==plan.durationSamples||
    !Array.isArray(plan.events)||plan.events.length<1||plan.events.length>80)return null;
  const last={note:0,click:0};
  const out=new Float32Array(plan.durationSamples);
  for(const e of plan.events){
    if(!e||!['note','click'].includes(e.role)||e.wave!=='sine'||
      !ii(e.startSample,last[e.role],plan.durationSamples-1)||
      !ii(e.endSample,e.startSample+1,plan.durationSamples)||
      !scalar(e.atMs,0,plan.durationMs)||!scalar(e.endMs,e.atMs,plan.durationMs)||
      sample(e.atMs)!==e.startSample||sample(e.endMs)!==e.endSample||
      !scalar(e.attackMs,0,40)||!scalar(e.releaseMs,0,60)||
      !scalar(e.hz,25,4000)||!scalar(e.gain,0,.25))return null;
    const n=e.endSample-e.startSample,a=sample(e.attackMs),r=sample(e.releaseMs);
    if(a+r>=n)return null;
    last[e.role]=e.endSample;
    const phase=2*Math.PI*e.hz/RATE;
    for(let i=0;i<n;i++){
      const env=Math.min(1,a?i/a:1,r?(n-1-i)/r:1);
      out[e.startSample+i]+=e.gain*env*Math.sin(phase*i);
    }
  }
  return out;
}

export function scheduleRhythmicScalingSamples(context,plan,{
  destination=context.destination,origin=context.currentTime+.075,
}={}){
  const pcm=renderRhythmicScalingSamples(plan);
  if(!pcm||!Number.isFinite(origin)||origin<0)return null;
  const buffer=context.createBuffer(1,pcm.length,RATE);
  buffer.getChannelData(0).set(pcm);
  const source=context.createBufferSource();source.buffer=buffer;source.connect(destination);
  let completed=false,cancelled=false;
  source.addEventListener('ended',()=>{
    completed=!cancelled;
    source.disconnect();
  },{once:true});
  try{source.start(origin);}catch(error){source.disconnect();throw error;}
  return{
    origin,durationSamples:pcm.length,
    elapsedMs:()=>completed?1000*pcm.length/RATE:1000*(context.currentTime-origin),
    completed:()=>completed&&!cancelled,
    stop(){cancelled=true;try{source.stop();}catch{}try{source.disconnect();}catch{}},
  };
}

export function createRhythmicScalingTransport(onInterrupted=()=>{}){
  let current=null,ctx=null,epoch=0;
  function stop(){epoch++;const run=current;current=null;run?.stop();}
  async function start(plan){
    stop();const token=epoch;
    const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!Audio)throw Error('Web Audio unavailable');
    if(!ctx||ctx.state==='closed'){
      const fresh=ctx=new Audio({latencyHint:'interactive'});
      fresh.addEventListener('statechange',()=>{
        if(fresh===ctx&&current&&fresh.state!=='running'){stop();onInterrupted();}
      });
    }
    const c=ctx;
    if(c.state!=='running')await c.resume();
    if(token!==epoch||ctx!==c||c.state!=='running')return null;
    const run=current=scheduleRhythmicScalingSamples(c,plan);
    return run?{
      elapsedMs:()=>current===run&&c.state==='running'?run.elapsedMs():null,
      completed:()=>current===run&&c.state==='running'&&run.completed(),
    }:null;
  }
  return {start,stop};
}
