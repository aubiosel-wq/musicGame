import {ATTACK,RELEASE} from './temperament-tribunal-model.js';
export function schedule(ctx,destination,plan,base){
 const sources=[];
 for(const {hz,amp,on,off} of plan.events){
  const osc=ctx.createOscillator(),v=ctx.createGain();
  osc.type='sine';osc.frequency.value=hz;
  const a=base+on,b=base+off;
  // Identical per-partial gain, same phase start. No modulation source / panning / harmonizer.
  v.gain.setValueAtTime(0,a);
  v.gain.linearRampToValueAtTime(amp,a+ATTACK);
  v.gain.setValueAtTime(amp,b-RELEASE);
  v.gain.linearRampToValueAtTime(0,b);
  osc.connect(v);v.connect(destination);osc.start(a);osc.stop(b);
  osc.onended=()=>{osc.disconnect();v.disconnect();};sources.push(osc);
 }
 return sources;
}
export function audioBench(){
 let ctx,bus,sources=[],epoch=0;
 function stop(){
  ++epoch;
  if(bus){bus.disconnect();bus=null;}
  for(const source of sources)try{source.stop();}catch{}
  sources=[];
 }
 async function play(plan){
  stop();const token=epoch;
  const Audio=window.AudioContext??window.webkitAudioContext;
  if(!Audio)throw Error('No audio');ctx??=new Audio();
  if(ctx.state!=='running')await ctx.resume();
  if(token!==epoch)return null;
  if(ctx.state!=='running')throw Error('Audio blocked');
  const at=ctx.currentTime+.055;
  bus=ctx.createGain();bus.gain.value=.84;bus.connect(ctx.destination);
  sources=schedule(ctx,bus,plan,at);
  return at;
 }
 return {play,stop,now:()=>ctx?.currentTime??0};
}
