// A two-partial musical demonstrator, not a voice synthesizer: the
// fundamental stays fixed within each score note, while a single upper
// partial changes level to make an authored color transition audible.
const RATE=48000, roles={nucleus:.022,offglide:.075};
export function scheduleEnglishDiphthongTail(context,target,plan,at){
  if(plan?.rate!==RATE||!Number.isInteger(plan.frames)||plan.frames<=0||
    !Number.isFinite(at)||at<0||!Array.isArray(plan.notes)||!plan.notes.length||
    !plan.notes.every((n,i,a)=>Number.isInteger(n.midi)&&n.midi>=0&&n.midi<=127&&
      Number.isInteger(n.start)&&Number.isInteger(n.end)&&n.start>=0&&n.end>n.start&&n.end<=plan.frames&&
      (!i||n.start>=a[i-1].end)))throw new RangeError('Invalid vowel studio note schedule');
  const glide=plan.glide, attack=plan.reattackAt;
  if(glide!==null&&(!glide||!Number.isInteger(glide.start)||!Number.isInteger(glide.end)||
    glide.start<plan.notes[0].start||glide.end>plan.notes.at(-1).end||glide.end<=glide.start||
    !Object.hasOwn(roles,glide.from)||!Object.hasOwn(roles,glide.to)||glide.from===glide.to)){
    throw new RangeError('Invalid vowel studio color ramp');
  }
  if(attack!==null&&(!Number.isInteger(attack)||!plan.notes.some(n=>attack>n.start&&attack<n.end))){
    throw new RangeError('Extra attack must occur inside an existing note');
  }
  const time=f=>at+f/RATE;
  function upper(f){
    if(!glide)return roles.nucleus;
    const position=Math.max(0,Math.min(1,(f-glide.start)/(glide.end-glide.start)));
    return roles[glide.from]+(roles[glide.to]-roles[glide.from])*position;
  }
  const sources=[],gains=[];
  let stopped=false;
  function stop(){
    if(stopped)return;
    stopped=true;
    for(const n of sources){try{n.stop();}catch{/* already naturally finished */}n.disconnect();}
    for(const n of gains)n.disconnect();
  }
  function tone(midi,start,end){
    const edge=Math.min(384,(end-start)/4);
    const anchors=[start,start+edge,end-edge,end];
    if(glide)anchors.push(glide.start,glide.end);
    const knots=[...new Set(anchors.filter(f=>f>=start&&f<=end))].sort((a,b)=>a-b);
    const env=f=>Math.min(1,(f-start)/edge,(end-f)/edge);
    for(const factor of [1,2]){
      const osc=context.createOscillator();
      sources.push(osc);
      const gain=context.createGain();
      gains.push(gain);
      osc.type='sine';
      osc.frequency.value=440*2**((midi-69)/12)*factor;
      gain.gain.setValueAtTime(0,time(start));
      for(const f of knots.slice(1)){
        gain.gain.linearRampToValueAtTime(env(f)*(factor===1?.105:upper(f)),time(f));
      }
      osc.connect(gain);gain.connect(target);osc.start(time(start));osc.stop(time(end));
    }
  }
  try{
    for(const note of plan.notes){
      if(attack!==null&&attack>note.start&&attack<note.end){
        tone(note.midi,note.start,attack);
        tone(note.midi,attack,note.end);
      }else tone(note.midi,note.start,note.end);
    }
  }catch(error){stop();throw error;}
  return {sources,gains,stop,endTime:time(plan.frames)};
}
