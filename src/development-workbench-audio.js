const hz=(midi)=>440*2**((midi-69)/12);
const settings={
  melody:['triangle',[1,2,3],[1,.19,.072],.013,.16],
  pedal:['sine',[1,2],[1,.19],.065,.09],
  tick:['sine',[1],[1],.004,.035],
};
export function workbenchAudio(){
  let ctx,master,ticket=0,nodes=[];
  function stop(){ticket++;for(const node of nodes){try{node.stop();}catch{/* already stopped */}}nodes=[];}
  async function play(plan){
    stop();const call=ticket,Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!Audio)throw new Error('AudioContext unavailable');
    if(!ctx){ctx=new Audio();master=ctx.createGain();master.gain.value=.76;master.connect(ctx.destination);}
    if(ctx.state!=='running')await ctx.resume();
    if(call!==ticket)return null;
    if(ctx.state!=='running')throw new Error('AudioContext inactive');
    const begin=ctx.currentTime+.076;
    for(const event of plan.events){
      const [wave,partials,weights,attack,amp]=settings[event.voice],at=begin+event.when,end=at+event.span,f=hz(event.pitch);
      for(const [i,partial] of partials.entries()){
        const oscillator=ctx.createOscillator(),envelope=ctx.createGain(),peak=amp*weights[i];
        oscillator.type=i?'sine':wave;oscillator.frequency.value=f*partial;
        oscillator.connect(envelope);envelope.connect(master);
        envelope.gain.setValueAtTime(.0001,at);
        const up=at+Math.min(event.span*.34,attack),down=end-Math.min(event.span*.25,.055);
        envelope.gain.exponentialRampToValueAtTime(peak,up);
        envelope.gain.exponentialRampToValueAtTime(peak*.58,down);
        envelope.gain.exponentialRampToValueAtTime(.0001,end);
        oscillator.start(at);oscillator.stop(end+.005);nodes.push(oscillator);
      }
    }
    return {begin,duration:plan.duration};
  }
  return {play,stop,now:()=>ctx?.currentTime??0};
}
