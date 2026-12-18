import {CHANNELS,FRAMES,RATE} from './restoration-bench-model.js';

export function restorationAudio(done){
  let ctx,master,source,token=0;
  function stop(){
    token++;
    if(source){source.onended=null;try{source.stop();}catch{/* natural end */}source.disconnect();source=null;}
  }
  async function play(channels,{offset=0,length=FRAMES/RATE}={}){
    stop();const call=token,Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!Audio)throw new Error('Web Audio is not available');
    if(!ctx){ctx=new Audio();master=ctx.createGain();master.gain.value=.76;master.connect(ctx.destination);}
    if(ctx.state!=='running')await ctx.resume();
    if(call!==token)return false;
    if(ctx.state!=='running')throw new Error('Web Audio could not start');
    const buffer=ctx.createBuffer(CHANNELS,FRAMES,RATE);
    for(const [i,raw] of channels.entries())buffer.copyToChannel(raw,i);
    const next=ctx.createBufferSource();next.buffer=buffer;next.connect(master);source=next;
    next.onended=()=>{if(source===next){source.disconnect();source=null;done();}};
    next.start(ctx.currentTime+.055,offset,length);return true;
  }
  return {stop,play};
}
