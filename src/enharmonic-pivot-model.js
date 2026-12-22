// Original SATB examples; the preceding key is stated, not established by audio.
// The result assesses the requested writing/rehearsal, not whole-score analysis.
export const AXES=Object.freeze(['spelling','path','confirmation']);
export const VOICES=Object.freeze(['bass','tenor','alto','soprano']);
const STAGES=Object.freeze(['pivot','path-a','path-b','arrival','confirm-a','confirm-b','close']);
const AMPS=Object.freeze([.092,.071,.076,.094]);
const SEMITONES=Object.freeze({C:0,D:2,E:4,F:5,G:7,A:9,B:11});
const ACCIDENTALS=Object.freeze({'':0,'♯':1,'♭':-1});
const freeze=value=>{
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  for(const item of Object.values(value))freeze(item);
  Object.freeze(value);
 }
 return value;
};
function readStack(text){
 return text.split(' ').map((note,i)=>{
  const parts=note.match(/^([A-G])([♯♭]?)([2-4])$/u);
  if(!parts)throw new Error('Invalid authored pitch: '+note);
  const [,letter,accidental,octave]=parts;
  return {voice:VOICES[i],note,midi:(Number(octave)+1)*12+SEMITONES[letter]+ACCIDENTALS[accidental]};
 });
}
const cases=freeze([
 {
  id:'guide',title:'引导工单 · C 小调到 D♭ 大调',key:'C 小调',destination:'D♭ 大调',
  task:'工单已给定旧调为 C 小调。将同一组四声部解释成通往 D♭ 大调的和弦，接上第一次落点后再做一次独立的确认收束。',
  edges:[0,640,1060,1440,1960,2380,2800,3480],
  augmented:'A♭2 E♭3 C4 F♯4',dominant:'A♭2 E♭3 C4 G♭4',
  stay:['G2 E♭3 C4 G4','G2 D3 B3 G4','C3 E♭3 C4 G4'],
  arrival:'D♭2 A♭3 D♭4 F4',
  confirmNew:['G♭2 B♭3 E♭4 G♭4','A♭2 A♭3 C4 G♭4','D♭2 A♭3 D♭4 F4'],
  confirmLocal:['F2 D3 A♭3 F4','G2 G3 B3 F4','C3 G3 C4 E♭4'],
 },
 {
  id:'transfer',title:'迁移工单 · D 小调到 E♭ 大调',key:'D 小调',destination:'E♭ 大调',
  task:'旧调改为 D 小调，音区和格长都已更换。让这个同音枢纽通往 E♭ 大调；第一次到达并不代替后面独立的确认收束。',
  edges:[0,720,1180,1560,2120,2580,3040,3800],
  augmented:'B♭2 F3 D4 G♯4',dominant:'B♭2 F3 D4 A♭4',
  stay:['A2 F3 D4 A4','A2 E3 C♯4 A4','D3 F3 D4 A4'],
  arrival:'E♭2 B♭3 E♭4 G4',
  confirmNew:['A♭2 C4 F4 A♭4','B♭2 B♭3 D4 A♭4','E♭2 B♭3 E♭4 G4'],
  confirmLocal:['G2 E3 B♭3 G4','A2 A3 C♯4 G4','D3 A3 D4 F4'],
 },
]);
const opt=(id,label)=>({id,label});
const parts=s=>s.split(' ');
const rail=(voicings,i)=>voicings.map(s=>parts(s)[i]).join(' → ');
const choicesFor=c=>{
 const a=parts(c.augmented),d=parts(c.dominant),t=parts(c.arrival);
 const spelling=[opt('augmented-sixth',a.join(' · ')),opt('dominant-seventh',d.join(' · '))];
 const path=[opt('stay','外轨先到 '+parts(c.stay[0])[0]+' / '+parts(c.stay[0])[3]+'，再走两格'),
  opt('turn','外轨先到 '+t[0]+' / '+t[3]+'，保持到落点')];
 const confirmation=[opt('arrival-only','只保留第一次落点，后面留空'),
  opt('new-cadence','确认段最低轨：'+rail(c.confirmNew,0)),
  opt('local-cadence','确认段最低轨：'+rail(c.confirmLocal,0))];
 // Different choice positions on the transfer ticket, not a fixed-position password.
 if(c.id==='transfer'){
  spelling.reverse();path.reverse();
  confirmation.unshift(confirmation.pop());
 }
 return {spelling,path,confirmation};
};
export const CASES=freeze(cases.map(c=>({id:c.id,title:c.title,key:c.key,destination:c.destination,task:c.task,choices:choicesFor(c)})));
export const getCase=id=>CASES.find(c=>c.id===id)??null;
export const emptyDraft=()=>({spelling:null,path:null,confirmation:null});
const caseById=id=>cases.find(c=>c.id===id)??null;
function valid(id,draft){
 const c=getCase(id);
 return Boolean(c&&draft&&typeof draft==='object'&&!Array.isArray(draft)&&
  Object.keys(draft).length===AXES.length&&AXES.every(axis=>Object.hasOwn(draft,axis)&&
   c.choices[axis].some(choice=>choice.id===draft[axis])));
}
export function grade(id,draft){
 const axes={spelling:false,path:false,confirmation:false};
 if(!valid(id,draft))return freeze({ready:false,passed:false,axes,feedback:{}});
 const c=caseById(id);
 axes.spelling=draft.spelling==='dominant-seventh';
 axes.path=draft.path==='turn';
 axes.confirmation=draft.confirmation==='new-cadence';
 const aug=parts(c.augmented),dom=parts(c.dominant),stay=parts(c.stay[0]),turn=parts(c.arrival);
 return freeze({ready:true,passed:AXES.every(a=>axes[a]),axes,feedback:{
  spelling:axes.spelling
   ? dom[0]+' 到 '+dom[3]+' 写为小七度，可以作为 '+c.destination+' 的属七；上轨实音没有变化。'
   : aug[0]+' 到 '+aug[3]+' 写为增六度，支持 '+c.key+' 中的增六趋向，不是本工单要求的属七写法。',
  path:axes.path
   ? dom[3]+' 下行到 '+turn[3]+'，并与其他轨一起抵达 '+c.destination+' 的主和弦。'
   : aug[3]+' 上行到 '+stay[3]+'，外轨半音移向旧调属音，再回 '+c.key+'。这个对照并非通往目标调的路线。',
  confirmation:axes.confirmation
   ? '第一次落点后，重新走目标调的 ii⁶ → V7 → I，可以单独核对导音上行与七音下行。'
   : draft.confirmation==='local-cadence'
    ? '确认段写成 '+c.key+' 的 ii°⁶ → V7 → i，不能代替目标调的收束。'
    : '第一次落点与其后的调性确认并不等同；草稿未写确认段。',
 }});
}

function build(c,stacks){
 const stages=stacks.map((stack,i)=>({id:STAGES[i],startMs:c.edges[i],endMs:c.edges[i+1],notes:stack?readStack(stack):[]}));
 const events=[];
 for(const [k,voice] of VOICES.entries()){
  let previous=null;
  for(const [i,stage] of stages.entries()){
   const pitch=stage.notes[k];
   if(!pitch){previous=null;continue;}
   // Use independent audition windows at the pivot exit and confirmation entrance.
   // Later adjacent same-pitch cells within one window can share an envelope.
   if(i!==1&&i!==4&&previous&&previous.midi===pitch.midi&&previous.endMs===stage.startMs){
    previous.endMs=stage.endMs;
   }else{
    previous={voice,midi:pitch.midi,note:pitch.note,startMs:stage.startMs,endMs:stage.endMs,amp:AMPS[k]};
    events.push(previous);
   }
  }
 }
 events.sort((a,b)=>a.startMs-b.startMs||VOICES.indexOf(a.voice)-VOICES.indexOf(b.voice));
 return freeze({id:c.id,durationMs:stages.at(-1).endMs,events,stages});
}

export function makePlan(id,draft){
 if(!valid(id,draft))return null;
 const c=caseById(id);
 const pivot=draft.spelling==='dominant-seventh'?c.dominant:c.augmented;
 const route=draft.path==='turn'?[c.arrival,c.arrival,c.arrival]:c.stay;
 const closing=draft.confirmation==='new-cadence'?c.confirmNew:
  draft.confirmation==='local-cadence'?c.confirmLocal:[null,null,null];
 return build(c,[pivot,...route,...closing]);
}

export function makePivotPlan(id){
 const c=caseById(id);
 return c?build(c,[c.augmented]):null;
}

export function renderPcm(plan,sampleRate=48000,voice='all'){
 if(!Number.isInteger(sampleRate)||sampleRate<8000||sampleRate>192000||
  (voice!=='all'&&!VOICES.includes(voice)))throw new RangeError('Unsupported enharmonic pivot audio configuration');
 if(plan===null)return new Float32Array(0);
 const c=plan&&caseById(plan.id);
 if(!c||![c.edges[1],c.edges.at(-1)].includes(plan.durationMs)||
  !Array.isArray(plan.events)||plan.events.length<4||plan.events.length>28)throw new TypeError('Invalid pivot audition plan');
 const frame=ms=>Math.round(ms*sampleRate/1000);
 const out=new Float32Array(frame(plan.durationMs));
 const rise=frame(12),fall=frame(40);
 for(const event of plan.events){
  const {voice:part,midi,startMs,endMs,amp}=event;
  if(!VOICES.includes(part)||!Number.isInteger(midi)||midi<0||midi>127||
   !Number.isFinite(startMs)||!Number.isFinite(endMs)||!(0<=startMs&&startMs<endMs&&endMs<=plan.durationMs)||
   amp!==AMPS[VOICES.indexOf(part)])throw new TypeError('Invalid pivot tone');
  if(voice!=='all'&&part!==voice)continue;
  const first=frame(startMs),last=frame(endMs);
  const step=2*Math.PI*(440*2**((midi-69)/12))/sampleRate;
  for(let i=first;i<last;i++){
   const offset=i-first,p=offset*step;
   const envelope=Math.min(1,offset/rise,(last-1-i)/fall);
   out[i]+=(Math.sin(p)+.18*Math.sin(2*p)+.065*Math.sin(3*p))*amp*envelope;
  }
 }
 return out;
}
