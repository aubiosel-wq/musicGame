export function meterAudio(){
  let audio,generation=0,voices=[],master;
  function stop(){
    generation++;
    for(const node of voices){try{node.stop();}catch{/* already ended */}}
    voices=[];
  }
  function sound(event,start){
    const at=start+event.when,width=event.length,kind=event.kind;
    const oscillator=audio.createOscillator(),envelope=audio.createGain();
    const style={
      motif:['triangle',440*2**((event.pitch-69)/12),.198],
      downbeat:['sine',121,.29],
      beat:['sine',198,.203],
      subdivision:['triangle',980,.028],
      accent:['triangle',780,.18],
    }[kind];
    oscillator.type=style[0];oscillator.frequency.value=style[1];
    oscillator.connect(envelope);envelope.connect(master);
    envelope.gain.setValueAtTime(.0001,at);
    envelope.gain.exponentialRampToValueAtTime(style[2],at+.008);
    if(kind==='motif')envelope.gain.exponentialRampToValueAtTime(.12,at+Math.max(.018,width-.04));
    envelope.gain.exponentialRampToValueAtTime(.0001,at+width);
    oscillator.start(at);oscillator.stop(at+width+.005);
    voices.push(oscillator);
  }
  async function play(plan){
    stop();const version=generation;
    const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!Audio)throw new Error('Web Audio unavailable');
    if(!audio){
      audio=new Audio();master=audio.createGain();master.gain.value=.72;master.connect(audio.destination);
    }
    if(audio.state!=='running')await audio.resume();
    if(version!==generation)return false;
    if(audio.state!=='running')throw new Error('Audio unavailable');
    const start=audio.currentTime+.06;
    for(const event of plan.events)sound(event,start);
    return {reached(seconds){return audio.currentTime>=start+seconds;}};
  }
  return {play,stop};
}
