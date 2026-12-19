// The learner hears the exact model PCM at one independently fixed, reduced
// monitor gain. The measured project is never run through this output gain.
export const BOOTH_MONITOR_GAIN=.35;
export function makeBoothBuffer(ctx,plan){
 const c=plan?.channels;
 if(plan?.safeToPlay!==true||plan.sampleRate!==48000||!Array.isArray(c)||c.length!==2||
    c.some(ch=>!(ch instanceof Float32Array)||ch.length!==Math.round(plan.seconds*plan.sampleRate))||
    !Number.isFinite(plan.seconds)||plan.seconds<=0||plan.seconds>20)throw new TypeError('Unsafe or invalid booth PCM');
 const buffer=ctx.createBuffer(2,c[0].length,plan.sampleRate);
 for(let channel=0;channel<c.length;channel++)buffer.copyToChannel(c[channel],channel);
 return buffer;
}
export function createBoothAudio(make=()=>new(window.AudioContext||window.webkitAudioContext)()){
 let context,active,rev=0;
 function disconnect(run){
  run.source.onended=null;run.source.disconnect();run.output.disconnect();
 }
 function stop(){
  rev++;
  if(!active)return;
  const r=active;active=null;r.source.onended=null;
  try{r.source.stop();}catch{}
  disconnect(r);
 }
 async function play(plan,{offset=0,duration=plan.seconds,finished}={}){
  stop();const order=rev;
  if(!Number.isFinite(offset)||!Number.isFinite(duration)||offset<0||duration<=0||offset+duration>plan.seconds+1e-9)
    throw new RangeError('Invalid audition range');
  if(plan.safeToPlay!==true)return false;
  if(!context||context.state==='closed'){
   const own=context=make();
   own.addEventListener('statechange',()=>{
    if(context===own&&active&&own.state!=='running'){const callback=active.finished;stop();callback?.(false);}
   });
  }
  if(context.state!=='running')await context.resume();
  if(order!==rev)return false;
  if(context.state!=='running')throw Error('AudioContext could not start');
  const buffer=makeBoothBuffer(context,plan),source=context.createBufferSource(),output=context.createGain();
  const run={source,output,finished};source.buffer=buffer;output.gain.value=BOOTH_MONITOR_GAIN;
  try{
   source.connect(output);output.connect(context.destination);
   active=run;source.onended=()=>{
    if(active!==run||order!==rev)return;
    active=null;disconnect(run);finished?.(true);
   };
   source.start(0,offset,duration);
  }catch(error){if(active===run)active=null;disconnect(run);throw error;}
  return true;
 }
 return {play,stop};
}
