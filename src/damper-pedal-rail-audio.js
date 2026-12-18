const hz=m=>440*2**((m-69)/12);
export function damperAudio(){
 let context,output,nodes=[],generation=0;
 function stop(){
  generation++;
  for(const node of nodes){try{node.stop();}catch{/* ended */}}
  nodes=[];
 }
 async function play(plan){
  stop();const tag=generation,Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
  if(!Audio)throw Error('Web Audio unavailable');
  if(!context){context=new Audio();output=context.createGain();output.gain.value=.67;output.connect(context.destination);}
  if(context.state!=='running')await context.resume();
  if(tag!==generation)return null;
  if(context.state!=='running')throw Error('No live audio clock');
  const start=context.currentTime+.076;
  for(const n of plan.events){
   const onset=start+n.at,end=onset+n.length;
   for(const [mult,wave,peak] of [[1,'triangle',n.midi<56?.133:.105],[3,'sine',.027]]){
    const o=context.createOscillator(),env=context.createGain();o.type=wave;o.frequency.value=hz(n.midi)*mult;
    o.connect(env);env.connect(output);
    const decayTime=Math.min(n.length-.028,.28);
    const decay=Math.max(.004,peak*Math.exp(-1.63*decayTime));
    const tail=Math.max(.00016,peak*Math.exp(-1.63*Math.max(decayTime,n.length-.024)));
    env.gain.setValueAtTime(.0001,onset);
    env.gain.exponentialRampToValueAtTime(peak,onset+.011);
    env.gain.exponentialRampToValueAtTime(decay,onset+decayTime);
    env.gain.exponentialRampToValueAtTime(tail,end-.024);
    env.gain.exponentialRampToValueAtTime(.0001,end);
    o.start(onset);o.stop(end);nodes.push(o);
   }
  }
  return {start};
 }
 return {play,stop,now:()=>context?.currentTime??0};
}
