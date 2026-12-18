const hz=m=>440*2**((m-69)/12);
export function exchangeAudio(){
 let context,output,voices=[],epoch=0;
 function stop(){
  epoch++;
  for(const o of voices){try{o.stop();}catch{/* already ended */}}
  voices=[];
 }
 async function play(plan){
  stop();const tag=epoch,Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
  if(!Audio)throw Error('Web Audio unavailable');
  if(!context){context=new Audio();output=context.createGain();output.gain.value=.75;output.connect(context.destination);}
  if(context.state!=='running')await context.resume();
  if(tag!==epoch)return null;
  if(context.state!=='running')throw Error('No audio clock');
  const start=context.currentTime+.074;
  for(const note of plan.events){
   const on=start+note.at,end=on+note.length,koto=note.lane==='koto';
   const layers=koto?[[1,'triangle',.115],[3,'sine',.028]]:[[1,'sine',.127],[2,'sine',.019]];
   for(const [mult,shape,peak] of layers){
    const osc=context.createOscillator(),gain=context.createGain();
    osc.type=shape;osc.frequency.value=hz(note.midi)*mult;
    osc.connect(gain);gain.connect(output);
    gain.gain.setValueAtTime(.0001,on);
    gain.gain.exponentialRampToValueAtTime(peak,on+(koto?.008:.034));
    gain.gain.exponentialRampToValueAtTime(peak*(koto?.14:.68),Math.min(end-.022,on+(koto?.19:.16)));
    gain.gain.exponentialRampToValueAtTime(.0001,end);
    osc.start(on);osc.stop(end);voices.push(osc);
   }
  }
  return {start};
 }
 return {play,stop,now:()=>context?.currentTime??0};
}
