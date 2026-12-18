const hz=(midi)=>440*2**((midi-69)/12);
export function pivotAudio(){
  let context,master,voices=[],token=0;
  function stop(){token++;for(const node of voices){try{node.stop();}catch{/* natural end */}}voices=[];}
  async function play(plan){
    stop();const call=token,API=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!API)throw new Error('Web Audio unavailable');
    if(!context){context=new API();master=context.createGain();master.gain.value=.73;master.connect(context.destination);}
    if(context.state!=='running')await context.resume();
    if(call!==token)return null;
    if(context.state!=='running')throw new Error('No active audio clock');
    const begin=context.currentTime+.086;
    for(const e of plan.events){
      const at=begin+e.at,end=at+e.length,low=e.part==='bass';
      for(const [i,harmonic] of (low?[1,2]:[1,3]).entries()){
        const osc=context.createOscillator(),env=context.createGain(),vel=(low?.171:.091)*(i?.19:1);
        osc.type=low||i?'sine':'triangle';osc.frequency.value=hz(e.pitch)*harmonic;osc.connect(env);
        if(context.createStereoPanner){
          const pan=context.createStereoPanner(),voice=Number(e.part.at(-1));
          pan.pan.value=low?0:[-.31,.08,.34][voice];env.connect(pan);pan.connect(master);
        }else env.connect(master);
        env.gain.setValueAtTime(.0001,at);
        env.gain.exponentialRampToValueAtTime(vel,at+Math.min(.022,e.length*.19));
        env.gain.exponentialRampToValueAtTime(vel*.65,end-Math.min(.071,e.length*.26));
        env.gain.exponentialRampToValueAtTime(.0001,end);
        osc.start(at);osc.stop(end+.005);voices.push(osc);
      }
    }
    return {begin,duration:plan.duration};
  }
  return {play,stop,now:()=>context?.currentTime??0};
}
