const mainRate=48000;
// One fixed, bounded, original excitation. Every reflection replays the same
// sample, rather than changing pitch or accidentally generating a fresh note.
export function excitation(rate=mainRate){
  const length=Math.ceil(.031*rate),wave=new Float32Array(length);
  let random=91949;
  for(let i=1;i<length-1;i++){
    const t=i/rate;
    random=(Math.imul(1664525,random)+1013904223)|0;
    const noise=(random>>>0)/2147483648-1;
    const hit=.55*Math.sin(2*Math.PI*900*t)+.29*Math.sin(2*Math.PI*1740*t)+.20*Math.sin(2*Math.PI*310*t);
    const gate=Math.min(1,t/.00085)*Math.min(1,(length-1-i)/rate/.004);
    wave[i]=gate*(hit*.74*Math.exp(-t*110)+.26*noise*Math.exp(-t*650));
  }
  return wave;
}
export function scheduleField(context,plan,start){
  const output=context.createGain(),nodes=[],pulse=excitation();
  const buffer=context.createBuffer(1,pulse.length,mainRate);
  buffer.copyToChannel(pulse,0);
  output.gain.value=.74;output.connect(context.destination);
  for(const e of plan.events){
    const voice=context.createBufferSource(),gain=context.createGain();
    const pan=context.createStereoPanner?.();
    voice.buffer=buffer;gain.gain.value=e.gain;voice.connect(gain);
    if(pan){
      // Stylized lateral cue only, not a head or microphone array simulation.
      pan.pan.value=e.pan;gain.connect(pan);pan.connect(output);
    }else gain.connect(output);
    voice.onended=()=>{voice.disconnect();gain.disconnect();pan?.disconnect();};
    nodes.push(voice);voice.start(start+e.at);
  }
  return {stop(){
    for(const voice of nodes)try{voice.stop();}catch{}
    output.disconnect();
  },count:nodes.length,pulse};
}
