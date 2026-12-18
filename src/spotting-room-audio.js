export function scheduleMix(ctx,plan,base=0){
  const output=ctx.createGain(),sources=[],cueGain=new Map();
  output.gain.value=.78;output.connect(ctx.destination);
  for(const c of plan.parts){
    const bus=ctx.createGain();
    const lo=base+c.start*plan.tickSeconds,hi=base+c.end*plan.tickSeconds;
    const fade=Math.min((c.fade||.03)*plan.tickSeconds,(hi-lo)/2);
    bus.gain.setValueAtTime(0,lo);bus.gain.linearRampToValueAtTime(1,lo+fade);
    bus.gain.setValueAtTime(1,hi-fade);bus.gain.linearRampToValueAtTime(0,hi);
    bus.connect(output);cueGain.set(c.i,bus);
  }
  for(const e of plan.events){
    const at=base+e.at,end=at+e.duration,osc=ctx.createOscillator(),voice=ctx.createGain();
    const attack=Math.min(e.duration*.25,e.role==='bed'||e.role==='low'?.08:.009);
    const release=Math.min(e.duration*.30,e.role==='bed'||e.role==='low'?.08:.04);
    const p=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():null;
    voice.gain.setValueAtTime(0,at);voice.gain.linearRampToValueAtTime(e.volume,at+attack);
    voice.gain.setValueAtTime(e.volume,end-release);voice.gain.linearRampToValueAtTime(0,end);
    osc.frequency.value=440*2**((e.midi-69)/12);osc.type=e.wave;
    osc.connect(voice);
    if(p){p.pan.value=e.pan;voice.connect(p);p.connect(cueGain.get(e.i));}
    else voice.connect(cueGain.get(e.i));
    osc.onended=()=>{osc.disconnect();voice.disconnect();p?.disconnect();};
    sources.push(osc);osc.start(at);osc.stop(end);
  }
  return {stop(){
    for(const source of sources)try{source.stop();}catch{}
    for(const bus of cueGain.values())bus.disconnect();
    output.disconnect();
  }};
}

export function waveBytes(buffer){
  const channels=buffer.numberOfChannels,len=buffer.length,sampleRate=buffer.sampleRate,frameSize=channels*2,size=len*frameSize;
  const out=new Uint8Array(44+size),view=new DataView(out.buffer);
  const four=(at,s)=>{for(let i=0;i<4;i++)out[at+i]=s.charCodeAt(i);};
  four(0,'RIFF');view.setUint32(4,36+size,true);four(8,'WAVE');four(12,'fmt ');view.setUint32(16,16,true);
  view.setUint16(20,1,true);view.setUint16(22,channels,true);view.setUint32(24,sampleRate,true);
  view.setUint32(28,sampleRate*frameSize,true);view.setUint16(32,frameSize,true);view.setUint16(34,16,true);
  four(36,'data');view.setUint32(40,size,true);
  const pcm=Array.from({length:channels},(_,channel)=>buffer.getChannelData(channel));
  for(let i=0;i<len;i++)for(let c=0;c<channels;c++){
    const n=Math.max(-1,Math.min(pcm[c][i],1));
    view.setInt16(44+i*frameSize+c*2,Math.round(n*(n<0?32768:32767)),true);
  }
  return out;
}

export async function exportWav(plan,sampleRate=32000){
  const Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
  if(!Offline)throw Error('Offline audio unavailable');
  const ctx=new Offline(2,Math.ceil(plan.duration*sampleRate),sampleRate);
  scheduleMix(ctx,plan);
  return waveBytes(await ctx.startRendering());
}
