// Tonal anticipation as an authored reattack exercise, not a universal rule
// about what a performer must do or what every text calls an anticipation.
const freeze=Object.freeze;
const entryOptions=freeze([3,3.25,3.5,3.75,4]);
const chord=(symbol,notes)=>freeze({symbol,notes:freeze(notes)});
const makeCase=({choices,pitchNames,prior,...definition})=>freeze({
  ...definition,choices:freeze(choices),pitchNames:freeze(pitchNames),prior:freeze(prior),
  entryOptions,boundaryBeat:4,endBeat:8,
});
export const ANTICIPATION_CASES=freeze({
  guided:makeCase({id:'guided',name:'白桦桥前的先现音',tonic:'C 大调',tempo:96,
    initial:chord('G7',[43,47,50,53]),next:chord('C',[48,52,55]),
    choices:[62,64,65,67],pitchNames:{62:'D4',64:'E4',65:'F4',67:'G4'},
    prior:{midi:65,atBeat:2.5,label:'F4'},entryBeat:3.5,releaseBeat:5.5}),
  transfer:makeCase({id:'transfer',name:'晚钟桥前的先现音',tonic:'D 小调',tempo:108,
    initial:chord('A7',[45,49,52,55]),next:chord('Dm',[50,53,57]),
    choices:[64,65,66,67],pitchNames:{64:'E4',65:'F4',66:'F♯4',67:'G4'},
    prior:{midi:64,atBeat:2.25,label:'E4'},entryBeat:3.25,releaseBeat:5.75}),
});
export const ANTICIPATION_JOINS=freeze(['rearticulate','hold','late']);
const scopes=freeze(['together','line','harmony']);
const pc=(midi)=>((midi%12)+12)%12;
function exercise(which){
  if(typeof which==='string'&&Object.hasOwn(ANTICIPATION_CASES,which))return ANTICIPATION_CASES[which];
  if(Object.values(ANTICIPATION_CASES).includes(which))return which;
  throw new RangeError('Unknown anticipation exercise');
}
const inChord=(midi,chord)=>chord.notes.some((note)=>pc(note)===pc(midi));
const isUpcoming=(midi,work)=>!inChord(midi,work.initial)&&inChord(midi,work.next);
const validMidi=(midi,work)=>work.choices.includes(midi);
const validEntry=(at,work)=>work.entryOptions.includes(at);

export const blankAnticipationDraft=()=>({entryMidi:null,landingMidi:null,entryBeat:null,join:null});
export function referenceAnticipationDraft(which,join='rearticulate'){
  const work=exercise(which);
  if(!ANTICIPATION_JOINS.includes(join))throw new RangeError('Unknown anticipation connection');
  const midi=work.choices.find((note)=>isUpcoming(note,work));
  return {
    entryMidi:join==='late'?null:midi,
    landingMidi:join==='hold'?null:midi,
    entryBeat:join==='late'?null:work.entryBeat,join,
  };
}

// Pitch and onset are independently writable. A previously entered unused cell
// is ignored after changing articulation; it cannot create a phantom attack.
function selected(work,draft){
  const join=ANTICIPATION_JOINS.includes(draft?.join)?draft.join:null;
  return {
    join,
    entryMidi:join!=='late'&&validMidi(draft?.entryMidi,work)?draft.entryMidi:null,
    landingMidi:join!=='hold'&&validMidi(draft?.landingMidi,work)?draft.landingMidi:null,
    entryBeat:join!=='late'&&validEntry(draft?.entryBeat,work)?draft.entryBeat:null,
  };
}
export function anticipationPlan(which,draft=blankAnticipationDraft(),scope='together'){
  const work=exercise(which);
  if(!scopes.includes(scope))throw new RangeError('Unknown anticipation playback scope');
  const {join,entryMidi,landingMidi,entryBeat}=selected(work,draft);
  const {tempo,boundaryBeat,releaseBeat,endBeat}=work;
  const events=[],beatSeconds=60/tempo;
  const add=(role,segment,midi,start,end)=>{
    if(midi===null||start===null||end<=start)return;
    const lengthBeats=end-start;
    events.push(freeze({role,segment,midi,atBeat:start,lengthBeats,at:start*beatSeconds,duration:lengthBeats*beatSeconds}));
  };
  if(scope!=='line'){
    for(const midi of work.initial.notes)add('harmony','initial',midi,0,boundaryBeat);
    for(const midi of work.next.notes)add('harmony','next',midi,boundaryBeat,endBeat);
  }
  if(scope!=='harmony'){
    const priorEnd=entryMidi!==null&&entryBeat!==null&&join?entryBeat:work.entryBeat;
    add('line','prior',work.prior.midi,work.prior.atBeat,priorEnd);
    if(join==='rearticulate'){
      add('line','early',entryMidi,entryBeat,boundaryBeat);
      add('line','landing',landingMidi,boundaryBeat,releaseBeat);
    }else if(join==='hold'){
      add('line','carry',entryMidi,entryBeat,releaseBeat);
    }else if(join==='late'){
      add('line','landing',landingMidi,boundaryBeat,releaseBeat);
    }
  }
  events.sort((a,b)=>a.atBeat-b.atBeat);
  return freeze({tempo,beatSeconds,duration:endBeat*beatSeconds,events:freeze(events)});
}
export function gradeAnticipation(which,draft=blankAnticipationDraft()){
  const work=exercise(which),{join,entryMidi,landingMidi,entryBeat}=selected(work,draft);
  const ready=Boolean(join&&(join==='late'||entryMidi!==null&&entryBeat!==null)&&
    (join==='hold'||landingMidi!==null));
  const heard=anticipationPlan(work,draft,'line').events.filter(({segment})=>segment!=='prior');
  const er=heard.find(({segment,atBeat})=>
    (segment==='early'||segment==='carry')&&atBeat<work.boundaryBeat);
  const landing=heard.find(({segment,atBeat,lengthBeats})=>
    segment==='landing'||(segment==='carry'&&atBeat+lengthBeats>work.boundaryBeat));
  const actives=join==='late'?[landingMidi]:join==='hold'?[entryMidi]:
    join==='rearticulate'?[entryMidi,landingMidi]:[];
  const checks=[
    {id:'harmonic',pass:actives.length>0&&actives.every((midi)=>midi!==null&&isUpcoming(midi,work)),
      label:'所选音不在原和弦内，却属于下一和弦',
      detail:'两个和弦共有的音不是本题的先现外音。核对谱架上的实际和弦音。'},
    {id:'identity',pass:Boolean(er&&landing&&er.midi===landing.midi),
      label:'先写的音与下一和弦中的音保持同一实际音高',
      detail:'只有在变更前与变更后都出现相同音高，才能核对本题要求。'},
    {id:'anticipation',pass:Boolean(er),
      label:'本题音在换和弦之前确实开始',
      detail:'交界才第一次起奏，不是提前进入。'},
    {id:'placement',pass:Boolean(er&&er.atBeat===work.entryBeat),
      label:'提前起奏对齐本轮指定的细分位置',
      detail:'更早或更晚仍可能是有效写法，但不符合这张工单指定的时点。'},
    {id:'seam',pass:Boolean(landing?.segment==='landing'&&landing.atBeat===work.boundaryBeat),
      label:'在和弦交界处另一次起奏',
      detail:'持续跨过分界不产生新的起奏。本题只考查在交界重复起奏的写法。'},
  ].map(freeze);
  return freeze({ready,passed:ready&&checks.every(({pass})=>pass),checks:freeze(checks)});
}
