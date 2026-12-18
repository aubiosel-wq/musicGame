const frequency=(midi)=>440*2**((midi-69)/12);
const VOICES=Object.freeze({
  melody:{amp:.12,attack:.013,partial:[1,2,3],mix:[1,.29,.09],wave:'sine'},
  harmony:{amp:.055,attack:.047,partial:[1,2],mix:[1,.19],wave:'sine'},
  bass:{amp:.16,attack:.009,partial:[1,2,3],mix:[1,.32,.11],wave:'triangle'},
  count:{amp:.055,attack:.005,partial:[1],mix:[1],wave:'sine'},
});

export function functionalAudio(){
  let context,master,track=[],monitor=[],token=0;
  const off=(voices)=>{for(const oscillator of voices){try{oscillator.stop();}catch{/* already ended */}}};
  function stop(){token++;off(track);off(monitor);track=[];monitor=[];}
  async function ready(){
    const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!Audio)throw new Error('Web Audio not available');
    if(!context){
      context=new Audio();master=context.createGain();master.gain.value=.72;master.connect(context.destination);
    }
    if(context.state!=='running')await context.resume();
    if(context.state!=='running')throw new Error('Web Audio not running');
  }
  function voice({pitch,kind,length},at,list){
    const spec=VOICES[kind],base=frequency(pitch);
    for(const [i,partial] of spec.partial.entries()){
      const osc=context.createOscillator(),gain=context.createGain(),peak=spec.amp*spec.mix[i];
      osc.type=i===0?spec.wave:'sine';osc.frequency.value=base*partial;osc.connect(gain);gain.connect(master);
      gain.gain.setValueAtTime(.0001,at);
      gain.gain.exponentialRampToValueAtTime(peak,at+spec.attack);
      if(length>spec.attack+.07)gain.gain.exponentialRampToValueAtTime(peak*.32,at+length*.75);
      gain.gain.exponentialRampToValueAtTime(.0001,at+length);
      osc.start(at);osc.stop(at+length+.006);list.push(osc);
    }
  }
  async function play(plan){
    stop();const version=token;await ready();
    if(version!==token)return null;
    const start=context.currentTime+.075;
    for(const event of plan.events)voice(event,start+event.at,track);
    return {start,plan};
  }
  async function audition(pitch){
    off(monitor);monitor=[];const version=++token;
    await ready();if(version!==token)return false;
    voice({pitch,kind:'bass',length:.42},context.currentTime+.017,monitor);return true;
  }
  return {play,audition,stop,time:()=>context?.currentTime??0};
}
