// Two independently authored miniature expositions. Local constraints illustrate
// choosing a real/tonal answer; they do not model every kind of historical fugue.
const freeze=value=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    Object.values(value).forEach(freeze);Object.freeze(value);
  }
  return value;
};
const NAMES=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pc=n=>((n%12)+12)%12;
export const noteName=m=>NAMES[pc(m)]+(Math.floor(m/12)-1);
export const midiHz=m=>440*2**((m-69)/12);
export const EVIDENCE=freeze(['playback-comparison','notated']);
export const KINDS=freeze(['real','tonal']);
export const PARTS=freeze(['all','a','b','c','answer','counter','carry']);
const MOTION=new Set([1,2,3,4,5,7]),CONSONANT=new Set([3,4,7,8,9,12,15,16,19]),PERFECT=new Set([7,12,19]);
const SECONDS=1000;
const GAIN=freeze({subject:.094,answer:.091,counter:.077,carry:.077,return:.088});
const options=freeze(Array.from({length:24},(_,n)=>60+n));
const SHIFTS=freeze([-7,0,5,7,12]);
function make(id,title,key,meter,eighthMs,notes,pattern,counterRange,scale) {
  const frame=meter*2,tickCount=3*frame,firstCounter=pattern[0],durationMs=tickCount*eighthMs;
  const subject=notes.map(([at,end,midi],i)=>({id:'s'+i,at,end,midi,note:noteName(midi)}));
  const last=subject.at(-1);
  const support={at:frame,end:frame+firstCounter,midi:last.midi,note:last.note,tieFrom:last.id};
  const returnSubject=subject.map(n=>({id:'r'+n.id.slice(1),sourceId:n.id,
    at:2*frame+n.at,end:2*frame+n.end,midi:n.midi+12,note:noteName(n.midi+12)}));
  const answerSlots=subject.map((n,index)=>({id:'b'+index,index,offset:n.at,length:n.end-n.at}));
  const counterSlots=pattern.map((offset,index)=>({id:'q'+index,index,offset,length:(pattern[index+1]??frame)-offset}));
  const answerEntries=[frame-1,frame,frame+1],carryEntries=[2*frame+firstCounter-1,2*frame+firstCounter,2*frame+firstCounter+1];
  return {id,title,key,meter,barCount:3,frameTicks:frame,tickCount,eighthMs,durationMs,seconds:durationMs/SECONDS,
    subject,returnSubject,support,answerSlots,counterSlots,answerEntries,carryEntries,carryShifts:SHIFTS,
    answerPitches:options,counterPitches:Array.from({length:counterRange[1]-counterRange[0]+1},(_,i)=>counterRange[0]+i)
      .filter(p=>scale.includes(pc(p)))};
}
export const CASES=freeze({
  guide:make('guide','第一声部的回信','C 大调',4,250,[[0,2,67],[2,3,64],[3,4,65],[4,6,62],[6,8,60]],
    [2,3,5,6],[55,67],[0,2,4,6,7,9,11]),
  transfer:make('transfer','三拍里的第三次入口','G 大调',3,300,[[0,1,67],[1,2,71],[2,3,69],[3,4,66],[4,6,67]],
    [1,2,3,5],[55,71],[1,2,4,6,7,9,11]),
});
const LOCALS=freeze({guide:{kind:'tonal',adjusted:0},transfer:{kind:'real',adjusted:null}});
function resolve(which) {
  if(which==='guide'||which===CASES.guide)return CASES.guide;
  if(which==='transfer'||which===CASES.transfer)return CASES.transfer;
  throw new TypeError('Unknown original fugue entry study');
}
export const publicMeta=which=>resolve(which);
export function newDraft(which) {
  const c=resolve(which);
  return freeze({caseId:c.id,answerAt:null,answer:c.answerSlots.map(()=>null),counter:c.counterSlots.map(()=>null),
    carryAt:null,carryShift:null,answerKind:null,witness:null});
}
export const clear=which=>newDraft(which);
const has=(v,choices)=>v===null||choices.includes(v);
const shape=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&
  keys.every(k=>Object.hasOwn(o,k));
const KEYS=['caseId','answerAt','answer','counter','carryAt','carryShift','answerKind','witness'];
const bank=(c,lane)=>lane==='answer'?c.answerPitches:c.counterPitches;
const rowKeys=(c,lane)=>lane==='answer'?c.answerSlots:c.counterSlots;
const marker=(c,value)=>value===null||value==='none'||Number.isInteger(value)&&!!c.answerSlots[value];
function valid(c,d){
  return Boolean(shape(d,KEYS)&&d.caseId===c.id&&has(d.answerAt,c.answerEntries)&&has(d.carryAt,c.carryEntries)&&
    has(d.carryShift,c.carryShifts)&&has(d.answerKind,KINDS)&&marker(c,d.witness)&&['answer','counter'].every(lane=>
      Array.isArray(d[lane])&&d[lane].length===rowKeys(c,lane).length&&rowKeys(c,lane).every((_,i)=>
        Object.hasOwn(d[lane],i)&&has(d[lane][i],bank(c,lane)))));
}
const set=(d,k,v)=>d[k]===v?d:freeze({...d,[k]:v});
export function put(which,draft,action){
  const c=resolve(which),d=valid(c,draft)?draft:newDraft(c);
  switch(action?.kind){
    case 'pitch': {
      const {lane,slot,midi}=action;
      if(!['answer','counter'].includes(lane)||!Number.isInteger(slot)||!rowKeys(c,lane)[slot]||!has(midi,bank(c,lane))||
         d[lane][slot]===midi)return d;
      const next=[...d[lane]];next[slot]=midi;return set(d,lane,next);
    }
    case 'entry':
      if(action.lane==='answer'&&has(action.at,c.answerEntries))return set(d,'answerAt',action.at);
      if(action.lane==='carry'&&has(action.at,c.carryEntries))return set(d,'carryAt',action.at);
      return d;
    case 'carry-shift':return has(action.semitones,c.carryShifts)?set(d,'carryShift',action.semitones):d;
    case 'answer-kind':return has(action.answerKind,KINDS)?set(d,'answerKind',action.answerKind):d;
    case 'witness':return marker(c,action.witness)?set(d,'witness',action.witness):d;
    default:return d;
  }
}
function tone(c,{id,sourceId,line,role,midi,at,endTick}){
  const startMs=at*c.eighthMs,endMs=endTick*c.eighthMs;
  return {id,sourceId,line,role,midi,note:noteName(midi),hz:midiHz(midi),at,endTick,length:endTick-at,
    startMs,endMs,start:startMs/1000,end:endMs/1000,gain:GAIN[role]};
}
function scheduled(c,d){
  const fixed=c.subject.map(n=>tone(c,{id:n.id,sourceId:n.id,line:'a',role:'subject',midi:n.midi,at:n.at,
    endTick:n.id===c.support.tieFrom?c.support.end:n.end}));
  const third=c.returnSubject.map(n=>tone(c,{id:n.id,sourceId:n.sourceId,line:'c',role:'return',midi:n.midi,at:n.at,endTick:n.end}));
  const answer=d.answerAt===null?[]:c.answerSlots.flatMap(s=>{
    const m=d.answer[s.index],start=d.answerAt+s.offset;
    return m===null?[]:[tone(c,{id:s.id,sourceId:c.subject[s.index].id,line:'b',role:'answer',midi:m,at:start,endTick:start+s.length})];
  });
  const counter=c.counterSlots.flatMap(s=>{
    const m=d.counter[s.index],start=c.frameTicks+s.offset;
    return m===null?[]:[tone(c,{id:s.id,sourceId:s.id,line:'a',role:'counter',midi:m,at:start,endTick:start+s.length})];
  });
  const carry=d.carryAt===null||d.carryShift===null?[]:c.counterSlots.flatMap(s=>{
    const m=d.counter[s.index],start=d.carryAt+s.offset-c.counterSlots[0].offset;
    return m===null?[]:[tone(c,{id:'c'+s.id,sourceId:s.id,line:'b',role:'carry',midi:m+d.carryShift,at:start,endTick:start+s.length})];
  });
  return {fixed,answer,counter,carry,third};
}
const allEvents=p=>[...p.fixed,...p.answer,...p.counter,...p.carry,...p.third];
const playable=(c,e)=>e.at>=0&&e.endTick>e.at&&e.endTick<=c.tickCount;
export function auditionPlan(which,draft=null,{part='all'}={}){
  if(!PARTS.includes(part))throw new TypeError('Unknown original fugue playback role');
  const c=resolve(which),d=valid(c,draft)?draft:newDraft(c),all=allEvents(scheduled(c,d));
  const events=all.filter(e=>playable(c,e)&&(part==='all'||e.line===part||e.role===part))
    .sort((a,b)=>a.at-b.at||a.line.localeCompare(b.line,'en')||a.id.localeCompare(b.id,'en'));
  return freeze({caseId:c.id,part,stepMs:c.eighthMs,durationMs:c.durationMs,seconds:c.seconds,events});
}
// Neutral stage/printing only: current actual draft schedule without a scoring
// ideal, hidden expected flags, or changes to the fixed source voices.
export const draftScore=(which,draft)=>auditionPlan(which,draft).events;
const active=(line,t)=>line.filter(n=>n.at<=t&&t<n.endTick);
const points=(lo,hi,start,end)=>[...new Set([start,end,...[...lo,...hi].flatMap(e=>[e.at,e.endTick])
  .filter(t=>start<t&&t<end)])].sort((a,b)=>a-b);
function checkTogether(lo,hi,start,end){
  const boundaries=points(lo,hi,start,end),rows=[],issues=[];
  let prev=null;
  for(let i=0;i<boundaries.length-1;i++){
    const tick=boundaries[i],until=boundaries[i+1],l=active(lo,tick),h=active(hi,tick);
    if(l.length!==1||h.length!==1){
      issues.push({code:'missing-or-overlapping-note',tick});prev=null;
      rows.push({tick,end:until,bassMidi:l[0]?.midi??null,upperMidi:h[0]?.midi??null,semitones:null});continue;
    }
    const bassMidi=l[0].midi,upperMidi=h[0].midi,semitones=upperMidi-bassMidi;
    if(!CONSONANT.has(semitones))issues.push({code:'local-dissonance',tick});
    if(prev&&PERFECT.has(semitones)){
      const a=bassMidi-prev.bassMidi,b=upperMidi-prev.upperMidi;
      if(a!==0&&b!==0&&Math.sign(a)===Math.sign(b))
        issues.push({code:prev.semitones===semitones?'parallel-perfect':'similar-into-perfect',tick});
    }
    prev={tick,end:until,bassMidi,upperMidi,semitones};rows.push(prev);
  }
  return {ok:issues.length===0,rows,issues};
}
function motifOK(counter){
  return counter.every(Number.isInteger)&&new Set(counter).size>=3&&
    counter.slice(1).every((m,i)=>MOTION.has(Math.abs(m-counter[i])));
}
function lineSafe(c,events){
  for(const line of ['a','b','c']){
    const row=events.filter(n=>n.line===line).sort((a,b)=>a.at-b.at);
    if(row.some((n,i)=>!playable(c,n)||(i>0&&row[i-1].endTick>n.at)))return false;
  }
  return true;
}
export function grade(which,draft,{evidence='notated'}={}){
  const c=resolve(which);
  if(!EVIDENCE.includes(evidence))throw new TypeError('Unknown local exercise evidence route');
  const integrity=valid(c,draft),d=integrity?draft:newDraft(c),local=LOCALS[c.id],plan=scheduled(c,d);
  const normal=c.subject.map(n=>n.midi+7);
  const altered=d.answer.flatMap((m,i)=>m!==null&&m!==normal[i]?[i]:[]);
  const exactAnswer=d.answer.map((m,i)=>m===normal[i]-(i===local.adjusted?2:0));
  const atSecond=c.frameTicks,atThird=2*c.frameTicks,carryAt=atThird+c.counterSlots[0].offset;
  const entryBass=active(plan.fixed,atSecond),entryTop=active(plan.answer,atSecond);
  const onsetInterval=entryBass.length===1&&entryTop.length===1?entryTop[0].midi-entryBass[0].midi:null;
  const second=checkTogether([...plan.fixed,...plan.counter],plan.answer,atSecond,atThird);
  const third=checkTogether(plan.carry,plan.third,carryAt,c.tickCount);
  const witness=local.adjusted===null?
    d.witness==='none'&&d.answer.every(Number.isInteger)&&altered.length===0:
    d.witness===local.adjusted&&d.answer.every(Number.isInteger)&&altered.length===1&&exactAnswer[local.adjusted];
  const checks={integrity,complete:d.answerAt!==null&&d.carryAt!==null&&d.carryShift!==null&&d.answerKind!==null&&
      d.witness!==null&&[...d.answer,...d.counter].every(Number.isInteger),
    answerEntry:d.answerAt===atSecond,answerKind:d.answerKind===local.kind,answerPitches:exactAnswer.every(Boolean),
    adjustmentWitness:witness,tonicHandoff:CONSONANT.has(onsetInterval),
    counterMotif:motifOK(d.counter),counterpoint:second.ok,carryTiming:d.carryAt===carryAt,
    carryRegister:d.carryShift===5,carryCounterpoint:third.ok,voiceContinuity:lineSafe(c,allEvents(plan))};
  const issues=[...Object.keys(checks).filter(k=>!checks[k]).map(code=>({code,layer:null,tick:null})),
    ...second.issues.map(issue=>({...issue,layer:'second'})),...third.issues.map(issue=>({...issue,layer:'third'}))];
  return freeze({pass:Object.values(checks).every(Boolean),checks,issues,evidence,
    answer:{exactNotes:exactAnswer,actualAlteredSlots:altered,kind:d.answerKind,witness:d.witness,entryBassMidi:entryBass[0]?.midi??null,
      entryTopMidi:entryTop[0]?.midi??null,onsetInterval},second,third,hearingVerified:false,performanceMeasured:false});
}
