import {hz} from './interpretation-pleading-room-model.js';
export function schedule(ctx,out,plan,zero){
 const sources=[];
 for(const e of plan.events){
  const partials=e.voice==='upper'?[[1,.82,'triangle'],[2,.17,'sine']]:[[1,1,'sine'],[3,.21,'sine']];
  const t=zero+e.at,end=zero+e.off,d=end-t;
  const attack=Math.min(.026,d*.18),release=Math.min(.037,d*.23);
  for(const [ratio,scale,wave] of partials){
   const osc=ctx.createOscillator(),amp=ctx.createGain(),peak=scale*e.gain;
   osc.frequency.value=hz(e.pitch)*ratio;osc.type=wave;
   amp.gain.setValueAtTime(0,t);
   amp.gain.linearRampToValueAtTime(peak,t+attack);
   amp.gain.setValueAtTime(peak,end-release);
   amp.gain.linearRampToValueAtTime(0,end);
   osc.connect(amp);amp.connect(out);osc.start(t);osc.stop(end);
   osc.onended=()=>{osc.disconnect();amp.disconnect();};sources.push(osc);
  }
 }
 return sources;
}
export function audition(){
 let ctx,bus,sources=[],epoch=0;
 function stop(){
  ++epoch;
  if(bus){bus.disconnect();bus=null;}
  for(const n of sources)try{n.stop();}catch{}
  sources=[];
 }
 async function play(plan){
  stop();const gen=epoch;
  const Audio=window.AudioContext??window.webkitAudioContext;
  if(!Audio)throw Error('Audio unsupported');
  ctx??=new Audio();
  if(ctx.state!=='running')await ctx.resume();
  if(gen!==epoch)return null;
  if(ctx.state!=='running')throw Error('Audio blocked');
  const zero=ctx.currentTime+.05;
  bus=ctx.createGain();bus.gain.value=.70;bus.connect(ctx.destination);
  sources=schedule(ctx,bus,plan,zero);
  return zero;
 }
 return {play,stop,now:()=>ctx?.currentTime??0};
}
