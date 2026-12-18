const hz=m=>440*2**((m-69)/12);
export function makeTransport(){
  let context,bus,voices=[],generation=0;
  function stop(){
    generation++;
    for(const voice of voices){try{voice.stop();}catch{/* ended */}}
    voices=[];
  }
  async function play(plan){
    stop();const key=generation;
    const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!Audio)throw new Error('Web Audio unavailable');
    if(!context){context=new Audio();bus=context.createGain();bus.gain.value=.74;bus.connect(context.destination);}
    if(context.state!=='running')await context.resume();
    if(key!==generation)return null;
    if(context.state!=='running')throw new Error('No running audio clock');
    const begin=context.currentTime+.074;
    for(const note of plan.voices){
      const at=begin+note.at,end=at+note.length;
      for(const [mult,shape,peak] of [[1,note.waveform,.132],[note.harmonic,'sine',note.undertone]]){
        const o=context.createOscillator(),g=context.createGain();o.type=shape;o.frequency.value=hz(note.pitch)*mult;
        g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(peak,at+.015);
        g.gain.exponentialRampToValueAtTime(peak*.34,Math.min(at+.082,end-.020));
        g.gain.setValueAtTime(peak*.34,end-.013);g.gain.exponentialRampToValueAtTime(.0001,end);
        o.connect(g);g.connect(bus);o.start(at);o.stop(end);voices.push(o);
      }
    }
    return {begin};
  }
  return {play,stop,now:()=>context?.currentTime??0};
}
