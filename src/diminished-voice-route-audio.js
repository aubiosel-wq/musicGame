// Render one bounded buffer. All center notes cross zero at the hinge, so the
// center prefix is bit-identical without pre-fading the held high voice.
const peaks={low:.105,lower:.08,upper:.082,high:.095};
const hz=midi=>440*2**((midi-69)/12);
export function renderDiminished(ctx,plan){
 const rate=ctx.sampleRate;
 if(!Number.isFinite(rate)||rate<8000||rate>384000||!plan||
  !Number.isFinite(plan.centerMs)||plan.centerMs<=0||
  !Number.isFinite(plan.durationMs)||plan.durationMs<plan.centerMs||plan.durationMs>6000||
  !Array.isArray(plan.events)||plan.events.length<1||plan.events.length>8)
  throw new RangeError('Invalid diminished-voice plan');
 const frame=ms=>Math.round(ms/1000*rate),hinge=frame(plan.centerMs),length=frame(plan.durationMs);
 if(hinge<2||length<hinge)throw new RangeError('Invalid duration frames');
 const buffer=ctx.createBuffer(1,length,rate), samples=buffer.getChannelData(0);
 for(const {voice,midi,startMs,endMs} of plan.events){
  if(!Object.hasOwn(peaks,voice)||!Number.isInteger(midi)||midi<24||midi>103||
   (startMs!==0&&startMs!==plan.centerMs)||!Number.isFinite(endMs)||endMs>plan.durationMs||
   endMs<=startMs)throw new RangeError('Invalid diminished-voice event');
  const start=frame(startMs),end=frame(endMs),size=end-start;
  if(size<2||end>length)throw new RangeError('Invalid diminished-voice window');
  const attack=Math.max(1,Math.min(Math.round(.012*rate),Math.floor((start===0?Math.min(hinge,end):size)/4)));
  const release=end>hinge?Math.max(1,Math.min(Math.round(.022*rate),Math.floor((end-hinge)/4))):0;
  // Center and newly attacked notes each have a deterministic phase witness.
  const anchor=start===0?hinge:start, step=2*Math.PI*hz(midi)/rate,peak=peaks[voice];
  for(let i=start;i<end;i++){
   const envelope=Math.min(1,(i-start)/attack,release?(end-1-i)/release:1);
   samples[i]+=Math.sin((i-anchor)*step)*peak*envelope;
  }
 }
 return buffer;
}
function scheduleBuffer(ctx,buffer,start,output){
 if(!Number.isFinite(start)||start<0)throw new RangeError('Invalid clock');
 const node=ctx.createBufferSource();node.buffer=buffer;node.connect(output);
 node.addEventListener('ended',()=>node.disconnect(),{once:true});
 try{node.start(start);}catch(error){node.disconnect();throw error;}
 return node;
}
export function scheduleDiminished(ctx,plan,t0=0,output=ctx.destination){
 return scheduleBuffer(ctx,renderDiminished(ctx,plan),t0,output);
}
export function createDiminishedTransport(onInterrupted=()=>{}){
 let ctx=null, active=null, epoch=0;
 function stop(){
  ++epoch;
  if(!active)return;
  const {node,bus}=active;active=null;
  bus.disconnect();
  try{node.stop();}catch{/* already ended */}
 }
 async function play(plan,onEnded=()=>{}){
  stop();
  const token=epoch,Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
  if(!Audio)throw new Error('Web Audio unavailable');
  if(!ctx){
   ctx=new Audio({latencyHint:'interactive'});
   ctx.addEventListener('statechange',()=>{
    if(ctx.state!=='running'&&active){stop();onInterrupted();}
   });
  }
  if(ctx.state!=='running')await ctx.resume();
  if(token!==epoch)return null;
  if(ctx.state!=='running')throw new Error('Audio clock unavailable');
  const buffer=renderDiminished(ctx,plan),bus=ctx.createGain();
  bus.gain.value=.84;bus.connect(ctx.destination);
  // The live advance starts after PCM compilation so a slow device cannot
  // consume the scheduling lead before its buffer exists.
  const start=ctx.currentTime+.085,end=start+buffer.duration;
  let node;
  try{node=scheduleBuffer(ctx,buffer,start,bus);}
  catch(error){bus.disconnect();throw error;}
  active={node,bus};
  node.addEventListener('ended',()=>{
   if(active?.node!==node)return;
   active=null;bus.disconnect();
   if(ctx.state==='running'&&ctx.currentTime+1/ctx.sampleRate>=end)onEnded();
   else onInterrupted();
  },{once:true});
  return {start,end};
 }
 return {play,stop,time:()=>ctx?.currentTime??0};
}
