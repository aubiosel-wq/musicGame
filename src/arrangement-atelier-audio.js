import {SCORE_REFERENCE} from './arrangement-atelier-model.js';
const voices={
  flute:['sine',[1,2],[1,.16],.024],
  clarinet:['triangle',[1,3],[1,.26],.025],
  cello:['triangle',[1,2,3],[1,.32,.107],.046],
  oboe:['triangle',[1,2,4],[1,.24,.11],.019],
  viola:['triangle',[1,2],[1,.31],.038],
  bassoon:['triangle',[1,2,3],[1,.21,.18],.030],
  [SCORE_REFERENCE]:['sine',[1,2],[1,.085],.014],
};
const hz=(note)=>440*2**((note-69)/12);
export function atelierAudio(){
  let context,master,nodes=[],seq=0;
  function stop(){seq++;for(const node of nodes){try{node.stop();}catch{/* even ended nodes are safe */}}nodes=[];}
  async function start(plan,ensemble){
    stop();const sequence=seq,Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!Audio)throw new Error('Web Audio needs a browser');
    if(!context){context=new Audio();master=context.createGain();master.gain.value=.74;master.connect(context.destination);}
    if(context.state!=='running')await context.resume();
    if(sequence!==seq)return null;
    if(context.state!=='running')throw new Error('Web Audio could not start');
    const begin=context.currentTime+.075;
    const spatial=new Map(ensemble.players.map(({id},i)=>[id,[-.42,.06,.4][i]]));
    for(const event of plan.events){
      const [wave,partials,weights,attack]=voices[event.player];
      const start=begin+event.seconds,end=start+event.length,f=hz(event.pitch);
      const gesture=Math.min(attack,event.length*.20);
      for(const [i,partial] of partials.entries()){
        const osc=context.createOscillator(),env=context.createGain();
        const peak=weights[i]*(event.kind==='support'?.086:.148);
        osc.type=i===0?wave:'sine';osc.frequency.value=f*partial;osc.connect(env);
        if(context.createStereoPanner){
          const pan=context.createStereoPanner();pan.pan.value=spatial.get(event.player)??0;env.connect(pan);pan.connect(master);
        }else env.connect(master);
        env.gain.setValueAtTime(.0001,start);
        env.gain.exponentialRampToValueAtTime(peak,start+gesture);
        env.gain.exponentialRampToValueAtTime(peak*.59,end-Math.min(.047,event.length*.28));
        env.gain.exponentialRampToValueAtTime(.0001,end);
        osc.start(start);osc.stop(end+.004);nodes.push(osc);
      }
    }
    return {begin,duration:plan.duration};
  }
  return {start,stop,now:()=>context?.currentTime??0};
}
