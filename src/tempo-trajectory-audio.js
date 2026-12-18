import {createAudioEventClock} from './timing-calibration-model.js';

const hertz=(midi)=>440*2**((midi-69)/12);
export function tempoTransport(){
  let context,master,generation=0,nodes=[];
  const clock=createAudioEventClock(()=>context);
  function stop(){
    generation++;
    for(const oscillator of nodes){try{oscillator.stop();}catch{/* already finished */}}
    nodes=[];
  }
  function synth(event,start){
    const at=start+event.at,end=at+event.length,osc=context.createOscillator(),gain=context.createGain();
    const [type,pitch,peak]=({
      count:['sine',198,.16],pulse:['sine',152,.165],downbeat:['sine',116,.233],
      bass:['triangle',hertz(event.note),.124],pad:['sine',hertz(event.note),.082],
      cue:['triangle',hertz(event.note),.23],entry:['triangle',329.62756,.084],
    })[event.kind];
    osc.type=type;osc.frequency.value=pitch;osc.connect(gain);gain.connect(master);
    gain.gain.setValueAtTime(.0001,at);
    gain.gain.exponentialRampToValueAtTime(peak,at+.008);
    gain.gain.exponentialRampToValueAtTime(.0001,end);
    osc.start(at);osc.stop(end+.004);nodes.push(osc);
  }
  async function play(plan){
    stop();
    const stamp=generation,Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!Audio)throw new Error('Web Audio unavailable');
    if(!context){
      context=new Audio();master=context.createGain();master.gain.value=.76;master.connect(context.destination);
    }
    if(context.state!=='running'){await context.resume();clock.markResume(context);}
    if(stamp!==generation)return null;
    if(context.state!=='running')throw new Error('Web Audio not running');
    const start=context.currentTime+.19;
    for(const event of plan.events)synth(event,start);
    return {start,duration:plan.duration};
  }
  function entry(){
    if(context?.state==='running')synth({at:.012,kind:'entry',length:.18},context.currentTime);
  }
  function time(event){return clock.read(event);}
  return {play,stop,entry,time};
}
