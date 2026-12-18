import {freq} from './jazz-comping-stand-model.js';
const shapes={
 lead:{wave:'triangle',attack:.027,end:.03,over:2,brightness:.18},
 bass:{wave:'triangle',attack:.012,end:.026,over:2,brightness:.14},
 piano:{wave:'sine',attack:.008,end:.035,over:2,brightness:.23},
 tick:{wave:'sine',attack:.004,end:.014,over:2.73,brightness:.27},
 kick:{wave:'sine',attack:.005,end:.027,over:1.6,brightness:.15},
};
// The editable gate is the END of rendered sound. Release occurs INSIDE it.
// Both partials and their dedicated gain are zero/stopped at exactly that cutoff.
export function scheduleTake(ctx,bus,plan,start){
 const sources=[];
 for(const e of plan.events){
  const from=start+e.at*plan.step,to=start+e.end*plan.step,d=to-from;
  const shape=shapes[e.voice];
  const a=Math.min(shape.attack,d*.22),r=Math.min(shape.end,d*.28);
  for(const partial of [0,1]){
   const osc=ctx.createOscillator(),g=ctx.createGain(),v=e.amp*(partial?shape.brightness:1);
   osc.type=partial?'sine':shape.wave;
   const hz=freq(e.midi)*(partial?shape.over:1);
   osc.frequency.value=hz;
   if(e.voice==='kick')osc.frequency.exponentialRampToValueAtTime(hz*.64,from+d*.74);
   g.gain.setValueAtTime(0,from);
   g.gain.linearRampToValueAtTime(v,from+a);
   g.gain.linearRampToValueAtTime(v*(e.voice==='piano'?.47:.75),to-r);
   g.gain.linearRampToValueAtTime(0,to);
   osc.connect(g);g.connect(bus);osc.start(from);osc.stop(to);
   osc.onended=()=>{osc.disconnect();g.disconnect();};
   sources.push(osc);
  }
 }
 return sources;
}
export function compingAudio(){
 let ctx=null,bus=null,sources=[],epoch=0;
 function stop(){
  ++epoch;
  if(bus){bus.disconnect();bus=null;}
  for(const s of sources)try{s.stop();}catch{}
  sources=[];
 }
 async function play(plan){
  stop();const token=epoch;
  const Audio=window.AudioContext??window.webkitAudioContext;
  if(!Audio)throw Error('No Web Audio');
  ctx??=new Audio();
  if(ctx.state!=='running')await ctx.resume();
  if(token!==epoch)return null;
  if(ctx.state!=='running')throw Error('Audio not running');
  const start=ctx.currentTime+.052;
  bus=ctx.createGain();bus.gain.value=.75;bus.connect(ctx.destination);
  sources=scheduleTake(ctx,bus,plan,start);
  return start;
 }
 return {play,stop,now:()=>ctx?.currentTime??0};
}
