const hz=m=>440*2**((m-69)/12);
export function makeBassTransport(){
 let context,bus,nodes=[],version=0;
 function stop(){
  version++;
  for(const osc of nodes){try{osc.stop();}catch{/* natural end */}}
  nodes=[];
 }
 async function play(plan){
  stop();const token=version,Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
  if(!Audio)throw Error('Web Audio unavailable');
  if(!context){context=new Audio();bus=context.createGain();bus.gain.value=.74;bus.connect(context.destination);}
  if(context.state!=='running')await context.resume();
  if(token!==version)return null;
  if(context.state!=='running')throw Error('No audio clock');
  const started=context.currentTime+.075;
  const layer={bass:[1,2,.090],tenor:[1,2,.063],alto:[1,3,.066],soprano:[1,2,.076]};
  for(const e of plan.events){
   const [root,color,volume]=layer[e.part],on=started+e.at,end=on+e.length;
   for(const [m,level] of [[root,volume],[color,volume*.19]]){
    const osc=context.createOscillator(),gain=context.createGain();osc.type=m===1&&e.part!=='alto'?'triangle':'sine';
    osc.frequency.value=hz(e.pitch)*m;osc.connect(gain);gain.connect(bus);
    gain.gain.setValueAtTime(.0001,on);
    gain.gain.exponentialRampToValueAtTime(level,on+.020);
    gain.gain.exponentialRampToValueAtTime(level*.61,Math.min(end-.039,on+.21));
    gain.gain.setValueAtTime(level*.61,end-.034);
    gain.gain.exponentialRampToValueAtTime(.0001,end);
    osc.start(on);osc.stop(end);nodes.push(osc);
   }
  }
  return {started};
 }
 return {play,stop,now:()=>context?.currentTime??0};
}
