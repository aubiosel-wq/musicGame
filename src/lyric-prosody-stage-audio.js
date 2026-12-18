const frequency = midi => 440 * 2**((midi-69)/12);
export function prosodyTransport() {
  let context, bus, voices=[], generation=0;
  function stop() {
    generation++;
    for (const o of voices) { try { o.stop(); } catch { /* already stopped */ } }
    voices=[];
  }
  async function play(plan){
    stop();
    const tag=generation, Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
    if (!Audio) throw new Error('Web Audio unavailable');
    if (!context) {
      context=new Audio();
      bus=context.createGain();bus.gain.value=.78;bus.connect(context.destination);
    }
    if(context.state!=='running') await context.resume();
    if(tag!==generation) return null;
    if(context.state!=='running') throw new Error('No active audio clock');
    const begin=context.currentTime+.075;
    for(const g of plan.voices){
      const on=begin+g.at, end=on+g.length;
      for(const [ harmonic,type,peak ] of [[1,'triangle',.118],[2,'sine',.021]]){
        const osc=context.createOscillator(), envelope=context.createGain();osc.type=type;
        osc.connect(envelope);envelope.connect(bus);
        for(const note of g.notes) osc.frequency.setValueAtTime(frequency(note.pitch)*harmonic,begin+note.at);
        envelope.gain.setValueAtTime(.0001,on);
        envelope.gain.exponentialRampToValueAtTime(peak,on+.027);
        envelope.gain.exponentialRampToValueAtTime(peak*.50,on+.095);
        envelope.gain.setValueAtTime(peak*.50,end-.036);
        envelope.gain.exponentialRampToValueAtTime(.0001,end);
        osc.start(on);osc.stop(end);voices.push(osc);
      }
    }
    return {begin,duration:plan.duration};
  }
  return {play,stop,now:()=>context?.currentTime??0};
}
