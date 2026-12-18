import {hz} from './reed-clef-rehearsal-model.js';
// Original additive models with smoother/darker low registers. Not instrument samples or a loudness model.
const partials={
 oboe:[[1,.085],[2,.042],[3,.029],[4,.016]],
 clarinet:[[1,.082],[2,.011],[3,.036],[5,.016]],
 bassoon:[[1,.096],[2,.043],[3,.021],[4,.014]],
};
export function schedule(ctx,out,plan,zero){
 const os=[];
 for(const {pitch,at,end,part} of plan.events){
  const t=zero+at,stop=zero+end,d=stop-t;
  for(const [h,amp] of partials[part]){
   const o=ctx.createOscillator(),g=ctx.createGain();
   const bright=part==='bassoon'&&pitch>=59?1.17:part==='clarinet'&&pitch<=58?.73:1;
   const peak=amp*(h>1?bright:1);
   o.frequency.value=hz(pitch)*h;o.type='sine';
   const rise=Math.min(d*.2,part==='bassoon'?.040:part==='oboe'?.024:.031),fall=Math.min(d*.24,.041);
   g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(peak,t+rise);
   g.gain.setValueAtTime(peak*.81,stop-fall);g.gain.linearRampToValueAtTime(0,stop);
   o.connect(g);g.connect(out);o.start(t);o.stop(stop);o.onended=()=>{o.disconnect();g.disconnect();};os.push(o);
  }
 }
 return os;
}
export function session(){
 let ctx,bus,tones=[],epoch=0;
 function stop(){
  ++epoch;if(bus){bus.disconnect();bus=null;}
  for(const osc of tones)try{osc.stop();}catch{}
  tones=[];
 }
 async function play(plan){
  stop();const token=epoch;
  const Native=window.AudioContext??window.webkitAudioContext;
  if(!Native)throw Error('No audio');
  ctx??=new Native();if(ctx.state!=='running')await ctx.resume();
  if(token!==epoch)return null;
  if(ctx.state!=='running')throw Error('Audio blocked');
  const zero=ctx.currentTime+.055;
  bus=ctx.createGain();bus.gain.value=.72;bus.connect(ctx.destination);
  tones=schedule(ctx,bus,plan,zero);return zero;
 }
 return {play,stop,now:()=>ctx?.currentTime??0};
}
