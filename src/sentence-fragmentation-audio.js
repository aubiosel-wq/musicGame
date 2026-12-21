// Render all short score events to one bounded buffer. A native source cannot
// trail across its sample-frame end; stopping the transport disconnects its
// bus immediately and never credits the deliberately stopped source.
const peaks={melody:.18,bass:.105,harmony:.035};
const hz=(midi)=>440*2**((midi-69)/12);
const near=(x)=>Math.round(x);
export function renderSentence(ctx,plan){
  const rate=ctx.sampleRate;
  if(!Number.isFinite(rate)||rate<8000||rate>384000||!plan||
    !Number.isFinite(plan.duration)||plan.duration<=0||plan.duration>20||
    !Array.isArray(plan.events)||plan.events.length>128)throw new RangeError('Invalid sentence plan');
  const length=near(plan.duration*rate);
  if(length<1)throw new RangeError('Empty sentence buffer');
  const buffer=ctx.createBuffer(1,length,rate), samples=buffer.getChannelData(0);
  for(const {role,midi,at,duration} of plan.events){
    if(!Object.hasOwn(peaks,role)||!Number.isInteger(midi)||midi<24||midi>103||
      !Number.isFinite(at)||at<0||!Number.isFinite(duration)||duration<=0||
      at+duration>plan.duration+1e-9)throw new RangeError('Invalid score event');
    const start=near(at*rate),end=near((at+duration)*rate),frames=end-start;
    if(frames<2||end>length)throw new RangeError('Invalid sample span');
    const attack=Math.max(1,Math.min(near((role==='melody'?.012:.028)*rate),Math.floor(frames*.25)));
    const release=Math.max(1,Math.min(near((role==='melody'?.025:.034)*rate),Math.floor(frames*.25)));
    const step=2*Math.PI*hz(midi)/rate,peak=peaks[role];
    for(let i=0;i<frames;i++){
      const envelope=Math.min(1,i/attack,(frames-1-i)/release);
      samples[start+i]+=Math.sin(i*step)*peak*envelope;
    }
  }
  return buffer;
}
export function scheduleSentence(ctx,plan,t0=0,output=ctx.destination){
  if(!Number.isFinite(t0)||t0<0)throw new RangeError('Invalid clock');
  const source=ctx.createBufferSource();
  source.buffer=renderSentence(ctx,plan);
  source.connect(output);
  source.addEventListener('ended',()=>source.disconnect(),{once:true});
  try{source.start(t0);}catch(error){source.disconnect();throw error;}
  return source;
}
export function sentenceAudio(onInterrupted=()=>{}){
  let ctx,active,epoch=0;
  function stop(){
    ++epoch;
    if(!active)return;
    const {source,bus}=active;active=null;
    bus.disconnect();
    try{source.stop();}catch{/* naturally finished */}
  }
  async function play(plan,onEnded=()=>{}){
    stop();
    const own=epoch, Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!Audio)throw new Error('Web Audio unavailable');
    if(!ctx){
      ctx=new Audio({latencyHint:'interactive'});
      ctx.addEventListener('statechange',()=>{
        if(ctx.state!=='running'&&active){stop();onInterrupted();}
      });
    }
    if(ctx.state!=='running')await ctx.resume();
    if(own!==epoch)return null;
    if(ctx.state!=='running')throw new Error('Audio clock unavailable');
    const bus=ctx.createGain();bus.gain.value=.84;bus.connect(ctx.destination);
    const start=ctx.currentTime+.085;
    let source;
    try{source=scheduleSentence(ctx,plan,start,bus);}
    catch(error){bus.disconnect();throw error;}
    const end=start+source.buffer.duration;
    active={source,bus};
    source.addEventListener('ended',()=>{
      if(active?.source!==source)return;
      active=null;
      bus.disconnect();
      // Completion comes from this active native source, not an inferred wall
      // or render-quantum timestamp. stop() clears active before stopping it.
      if(ctx.state==='running')onEnded();
      else onInterrupted();
    },{once:true});
    return {start,end};
  }
  return {play,stop,time:()=>ctx?.currentTime??0};
}
