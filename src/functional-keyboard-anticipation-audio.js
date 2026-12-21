// One native Web Audio oscillator per authored event. A carried note is one
// oscillator/envelope; a rearticulation creates two at separate start times.
const hz=midi=>440*2**((midi-69)/12);
export function scheduleAnticipation(ctx,plan,t0,output=ctx.destination){
  const voices=[];
  if(!Number.isFinite(t0)||t0<0)throw new RangeError('Invalid anticipation clock');
  for(const {role,midi,at,duration} of plan.events){
    if(!['line','harmony'].includes(role)||!Number.isInteger(midi)||!Number.isFinite(at)||at<0||
       !Number.isFinite(duration)||duration<=0)throw new RangeError('Invalid musical event');
    const line=role==='line',start=t0+at,end=start+duration;
    const oscillator=ctx.createOscillator(),envelope=ctx.createGain(),a=Math.min(duration*.22,line ? .010 : .021);
    const r=Math.min(duration*.25,line ? .018 : .048);
    oscillator.type=line?'sine':'triangle';oscillator.frequency.value=hz(midi);
    envelope.gain.setValueAtTime(0,start);
    envelope.gain.linearRampToValueAtTime(line ? .20 : .027,start+a);
    envelope.gain.setValueAtTime(line ? .20 : .027,end-r);
    envelope.gain.linearRampToValueAtTime(0,end);
    oscillator.connect(envelope);envelope.connect(output);
    oscillator.start(start);oscillator.stop(end);
    oscillator.addEventListener('ended',()=>{oscillator.disconnect();envelope.disconnect();},{once:true});
    voices.push(oscillator);
  }
  return voices;
}

export function anticipationAudio(onInterrupted=()=>{}){
  let ctx,session,epoch=0;
  function stop(){
    epoch++;
    if(!session)return;
    const {voices,bus}=session;session=null;
    // Disconnect synchronously: cancel genuinely future nodes without leaving a
    // ramp or unsettled audio callback to be mistaken for the other clip.
    bus.disconnect();
    for(const oscillator of voices){try{oscillator.stop();}catch{/* already ended */}}
  }
  async function play(plan){
    stop();
    const own=epoch,Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!Audio)throw Error('Web Audio unavailable');
    if(!ctx){
      ctx=new Audio({latencyHint:'interactive'});
      ctx.addEventListener('statechange',()=>{if(ctx.state!=='running'&&session){stop();onInterrupted();}});
    }
    if(ctx.state!=='running')await ctx.resume();
    if(own!==epoch)return null;
    if(ctx.state!=='running')throw Error('Audio clock not running');
    const bus=ctx.createGain(),start=ctx.currentTime+.10;
    bus.gain.value=.84;bus.connect(ctx.destination);
    try{session={voices:scheduleAnticipation(ctx,plan,start,bus),bus};}
    catch(error){bus.disconnect();throw error;}
    return {start};
  }
  return {play,stop,time:()=>ctx?.currentTime??0};
}
