import {hz} from './japanese-genre-cue-archive-model.js';
const synth={
 reed:[.082,.039,'triangle',2],wrap:[.047,.014,'sine',2],frame:[.112,.025,'triangle',3],
 song:[.079,.024,'sine',2],sangen:[.108,.031,'triangle',3],koto:[.077,.026,'sine',2],inference:[.071,.019,'sine',2],
};
export function schedule(ctx,bus,plan,start){
 const tones=[];
 for(const e of plan.events){
  const [vol,upper,shape,h]=synth[e.voice],plucked=['frame','sangen','koto','inference'].includes(e.voice);
  const a=start+e.on,b=start+e.off,d=b-a;
  for(const partial of [0,1]){
   const osc=ctx.createOscillator(),amp=ctx.createGain(),level=partial?upper:vol;
   osc.type=partial?'sine':shape;osc.frequency.value=hz(e.pitch)*(partial?h:1);
   const attack=Math.min(d*.21,plucked?.008:e.voice==='wrap'?.041:.024),rel=Math.min(d*.27,plucked?.043:.033);
   amp.gain.setValueAtTime(0,a);amp.gain.linearRampToValueAtTime(level,a+attack);
   if(plucked)amp.gain.exponentialRampToValueAtTime(level*.06,b-rel);
   else amp.gain.setValueAtTime(level*.88,b-rel);
   amp.gain.linearRampToValueAtTime(0,b);
   osc.connect(amp);amp.connect(bus);osc.start(a);osc.stop(b);
   osc.onended=()=>{osc.disconnect();amp.disconnect();};tones.push(osc);
  }
 }
 return tones;
}
export function player(){
 let ac,bus,osc=[],epoch=0;
 function stop(){
  ++epoch;if(bus){bus.disconnect();bus=null;}
  for(const o of osc)try{o.stop();}catch{}
  osc=[];
 }
 async function play(plan){
  stop();const tag=epoch;
  const C=window.AudioContext??window.webkitAudioContext;if(!C)throw Error('Audio not supported');
  ac??=new C();if(ac.state!=='running')await ac.resume();
  if(tag!==epoch)return null;
  if(ac.state!=='running')throw Error('Audio blocked');
  const start=ac.currentTime+.052;
  bus=ac.createGain();bus.gain.value=.73;bus.connect(ac.destination);osc=schedule(ac,bus,plan,start);
  return start;
 }
 return {play,stop,now:()=>ac?.currentTime??0};
}
