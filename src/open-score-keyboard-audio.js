// Intentional keyboard proxy: hand assignments never alter source timing,
// envelope or pitch. A tied voice is one oscillator in the authored plan.
export function scheduleOpenScore(context,destination,plan,at) {
  if(!Number.isFinite(at)||at<0||!Number.isFinite(plan?.duration)||plan.duration<=0||
    !Array.isArray(plan?.notes)||!plan.notes.length||
    !plan.notes.every(n=>Number.isInteger(n.midi)&&n.midi>=0&&n.midi<=127&&
      Number.isFinite(n.second)&&n.second>=0&&Number.isFinite(n.length)&&n.length>0&&
      n.second+n.length<=plan.duration+1e-9))throw new RangeError('Invalid keyboard timing plan');
  const graph=[];
  let stopped=false;
  function stop(){
    if(stopped)return;
    stopped=true;
    for(const {source,gain} of graph){
      try{source.stop(context.currentTime);}catch{/* already ended or unscheduled */}
      source.disconnect();if(gain)gain.disconnect();
    }
  }
  try{
    for(const {midi,second,length} of plan.notes){
      const source=context.createOscillator(),node={source,gain:null};
      graph.push(node);
      const gain=context.createGain();node.gain=gain;
      const start=at+second,end=start+length,edge=Math.min(.012,length*.16);
      source.type='triangle';source.frequency.value=440*2**((midi-69)/12);
      gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime(.112,start+edge);
      gain.gain.linearRampToValueAtTime(.068,end-edge);
      gain.gain.linearRampToValueAtTime(0,end);
      source.connect(gain);gain.connect(destination);
      source.start(start);source.stop(end);
    }
  }catch(error){stop();throw error;}
  return {endTime:at+plan.duration,stop};
}
