import {CUES} from './picture-conducting-stage-model.js';
const hz=m=>440*2**((m-69)/12);
export function createPictureTransport(){
 let context,master,voices=[],generation=0;
 function stop(){
  generation++;
  for(const voice of voices){try{voice.stop();}catch{/* ended */}}
  voices=[];
 }
 function add({at,duration,frequency,shape,volume}){
  const osc=context.createOscillator(),g=context.createGain(),end=at+duration;
  osc.type=shape;osc.frequency.value=frequency;
  g.gain.setValueAtTime(.0001,at);
  g.gain.exponentialRampToValueAtTime(volume,at+.007);
  g.gain.exponentialRampToValueAtTime(volume*.57,Math.min(end-.023,at+.081));
  g.gain.exponentialRampToValueAtTime(.0001,end);
  osc.connect(g);g.connect(master);osc.start(at);osc.stop(end);voices.push(osc);
 }
 async function start(plan,pictureEnd){
  stop();const epoch=generation,Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
  if(!Audio)throw Error('Web Audio unavailable');
  if(!context){context=new Audio();master=context.createGain();master.gain.value=.72;master.connect(context.destination);}
  if(context.state!=='running')await context.resume();
  if(epoch!==generation)return null;
  if(context.state!=='running')throw Error('No running audio clock');
  const start=context.currentTime+.105;
  for(const beat of plan.beats.filter(b=>b.at<pictureEnd-.007)){
   add({at:start+beat.at,duration:beat.accent?.155:.095,frequency:beat.accent?1190:715,shape:'sine',volume:beat.accent?.192:.115});
  }
  return {start};
 }
 function material(id,deadline){
  if(!context||!Object.hasOwn(CUES,id)||context.state!=='running'||!Number.isFinite(deadline))return false;
  const t=context.currentTime+.012;
  if(t>deadline+1e-7)return false;
  for(const [i,m] of CUES[id].notes.entries()){
   add({at:t+i*.092,duration:i===2?.29:.14,frequency:hz(m),shape:id==='b'?'sine':'triangle',volume:.105});
  }
  return true;
 }
 return {start,stop,material,now:()=>context?.currentTime??0};
}
