const hz=midi=>440*2**((midi-69)/12);
const midiOK=n=>Number.isInteger(n)&&n>=0&&n<=127;

// A deliberately plain membrane proxy: each voiced strike is one oscillator
// with one attack and its own decay. Changing pitch never generates an attack.
export function scheduleTimpaniGliss(ctx,plan,t0=0,output=ctx.destination){
  if(!Number.isFinite(t0)||t0<0||!Array.isArray(plan?.voices)||!Number.isFinite(plan.duration)||plan.duration<=0)
    throw new RangeError('Invalid glissando plan');
  for(const v of plan.voices){
    const {at,end,startMidi,changes,accent,tail}=v;
    if(!Number.isFinite(at)||!Number.isFinite(end)||at<0||end<=at||end>plan.duration||!midiOK(startMidi)||
       !['strike','reattack'].includes(accent)||!['ring','damp'].includes(tail)||!Array.isArray(changes))
      throw new RangeError('Invalid glissando voice');
    let last=at;
    for(const point of changes){
      if(!Number.isFinite(point.at)||point.at<last||point.at>end||
         !midiOK(point.midi)||!['set','exponential'].includes(point.curve)) throw new RangeError('Invalid pedal curve');
      last=point.at;
    }
  }
  return plan.voices.map(({at,end,startMidi,changes,tail})=>{
    const oscillator=ctx.createOscillator(), envelope=ctx.createGain(),from=t0+at,to=t0+end,length=end-at;
    const attack=Math.min(.010,length*.19),release=Math.min(tail==='damp'?.031:.12,length*.30);
    oscillator.type='sine';
    oscillator.frequency.setValueAtTime(hz(startMidi),from);
    for(const {at:time,midi,curve} of changes){
      if(curve==='exponential')oscillator.frequency.exponentialRampToValueAtTime(hz(midi),t0+time);
      else oscillator.frequency.setValueAtTime(hz(midi),t0+time);
    }
    envelope.gain.setValueAtTime(0,from);
    envelope.gain.linearRampToValueAtTime(.25,from+attack);
    envelope.gain.exponentialRampToValueAtTime(.25*Math.exp(-1.0*(length-release-attack)),to-release);
    envelope.gain.linearRampToValueAtTime(0,to);
    oscillator.connect(envelope);envelope.connect(output);
    oscillator.start(from);oscillator.stop(to);
    oscillator.addEventListener('ended',()=>{oscillator.disconnect();envelope.disconnect();},{once:true});
    return oscillator;
  });
}

export function timpaniGlissAudio(onInterrupted=()=>{}){
  let ctx,session,epoch=0;
  function stop(){
    epoch++;
    if(!session)return;
    const {voices,bus}=session;session=null;
    bus.disconnect();
    for(const voice of voices){try{voice.stop();}catch{/* already ended */}}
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
    bus.gain.value=.88;bus.connect(ctx.destination);
    try{session={voices:scheduleTimpaniGliss(ctx,plan,start,bus),bus};}
    catch(error){bus.disconnect();throw error;}
    return {start};
  }
  return {play,stop,time:()=>ctx?.currentTime??0};
}
