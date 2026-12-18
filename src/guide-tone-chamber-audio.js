const frequency=(midi)=>440*2**((midi-69)/12);
const settings={
  bass:{wave:'sine',amp:.22,pan:0,partials:[1,2],weights:[1,.21]},
  low:{wave:'triangle',amp:.145,pan:-.33,partials:[1,2],weights:[1,.20]},
  high:{wave:'sine',amp:.15,pan:.33,partials:[1,3],weights:[1,.19]},
};
export function chamberAudio(){
  let context,main,token=0,nodes=[];
  function stop(){token++;for(const node of nodes){try{node.stop();}catch{/* already stopped */}}nodes=[];}
  async function ensure(){
    const API=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!API)throw new Error('No Web Audio');
    if(!context){context=new API();main=context.createGain();main.gain.value=.77;main.connect(context.destination);}
    if(context.state!=='running')await context.resume();
    if(context.state!=='running')throw new Error('Audio inactive');
  }
  function create(event,at){
    const spec=settings[event.voice],f=frequency(event.pitch),last=at+event.len;
    for(const [i,overtone] of spec.partials.entries()){
      const osc=context.createOscillator(),gain=context.createGain(),peak=spec.amp*spec.weights[i];
      osc.type=i?'sine':spec.wave;osc.frequency.value=f*overtone;osc.connect(gain);
      if(typeof context.createStereoPanner==='function'){
        const pan=context.createStereoPanner();pan.pan.value=spec.pan;gain.connect(pan);pan.connect(main);
      }else gain.connect(main);
      gain.gain.setValueAtTime(.0001,at);
      gain.gain.exponentialRampToValueAtTime(peak,at+.02);
      gain.gain.exponentialRampToValueAtTime(peak*.48,last-.055);
      gain.gain.exponentialRampToValueAtTime(.0001,last);
      osc.start(at);osc.stop(last+.005);nodes.push(osc);
    }
  }
  async function play(plan){
    stop();const seq=token;await ensure();
    if(seq!==token)return null;
    const start=context.currentTime+.08;
    for(const note of plan.events)create(note,start+note.at);
    return {start,duration:plan.duration};
  }
  return {play,stop,now:()=>context?.currentTime??0};
}
