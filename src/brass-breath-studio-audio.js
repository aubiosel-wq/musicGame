const hz=(m)=>440*2**((m-69)/12);
export function brassAudio(onEnd){
  let ctx,main,voices=[],generation=0,timer;
  function stop(){generation++;clearTimeout(timer);for(const osc of voices){try{osc.stop();}catch{/* ended */}}voices=[];}
  async function play(plan){
    stop();const gate=generation,API=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!API)throw Error('No Web Audio');
    if(!ctx){ctx=new API();main=ctx.createGain();main.gain.value=.73;main.connect(ctx.destination);}
    if(ctx.state!=='running')await ctx.resume();
    if(gate!==generation)return false;
    if(ctx.state!=='running')throw Error('Audio context inactive');
    const start=ctx.currentTime+.079;
    for(const e of plan.events){
      const br=e.part==='brass',body=e.part==='cello',partials=br?[1,2,3]:body?[1,2]:[1],pitch=hz(e.pitch),at=start+e.at,end=at+e.duration;
      for(const [i,mul] of partials.entries()){
        const o=ctx.createOscillator(),g=ctx.createGain();
        const peak=(br?(e.entry?.175:.13):body?.078:.06)*(i===0?1:i===1?.28:.10);
        o.type=br&&i===0?'triangle':'sine';o.frequency.value=pitch*mul;o.connect(g);g.connect(main);
        g.gain.setValueAtTime(.0001,at);
        g.gain.exponentialRampToValueAtTime(peak,at+Math.min(e.duration*.24,br?.026:.014));
        g.gain.exponentialRampToValueAtTime(peak*.52,end-Math.min(e.duration*.24,.053));
        g.gain.exponentialRampToValueAtTime(.0001,end);
        o.start(at);o.stop(end+.006);voices.push(o);
      }
    }
    const check=()=>{if(gate!==generation)return;if(ctx.currentTime>=start+plan.duration)onEnd();else timer=setTimeout(check,60);};
    timer=setTimeout(check,1000*(plan.duration+.08));return true;
  }
  return {play,stop};
}
