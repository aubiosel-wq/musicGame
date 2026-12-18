const hz=m=>440*2**((m-69)/12);
export function duetTransport(){
 let context,bus,nodes=[],generation=0;
 function stop(){
  generation++;
  for(const o of nodes){try{o.stop();}catch{/* ended */}}
  nodes=[];
 }
 async function play(plan){
  stop();const ticket=generation,Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
  if(!Audio)throw Error('Web Audio unavailable');
  if(!context){context=new Audio();bus=context.createGain();bus.gain.value=.74;bus.connect(context.destination);}
  if(context.state!=='running')await context.resume();
  if(ticket!==generation)return null;
  if(context.state!=='running')throw Error('No running audio clock');
  const start=context.currentTime+.080;
  for(const n of plan.events){
   const at=start+n.t,end=at+n.seconds;
   for(const [mult,type,ratio] of [[1,n.role==='a'?'triangle':'sine',1],[n.role==='a'?2:3,'sine',.21]]){
    const o=context.createOscillator(),env=context.createGain();
    o.type=type;o.frequency.value=hz(n.pitch)*mult;
    const top=Math.max(.00011,.155*n.gain*ratio);
    env.gain.setValueAtTime(.0001,at);
    env.gain.exponentialRampToValueAtTime(top,at+.020);
    env.gain.exponentialRampToValueAtTime(Math.max(.00011,top*.61),Math.min(at+.16,end-.028));
    env.gain.exponentialRampToValueAtTime(.0001,end);
    o.connect(env);
    // A subtle pan is optional; the primary gain change is equally meaningful in mono.
    if(context.createStereoPanner){const pan=context.createStereoPanner();pan.pan.value=n.pan;env.connect(pan);pan.connect(bus);}
    else env.connect(bus);
    o.start(at);o.stop(end);nodes.push(o);
   }
  }
  return {start};
 }
 return {play,stop,now:()=>context?.currentTime??0};
}
