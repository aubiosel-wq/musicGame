// Fictional response records and project-authored scores. Not student assessment or observation.
const freeze=x=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){
  Object.values(x).forEach(freeze);Object.freeze(x);
 }
 return x;
};
const MARKS=['attack','sustain','silence'], TICKS=8, LEAD=80;
const [A,H,S]=MARKS;
const rows=notes=>notes.map(([atTick,endTick,midi])=>({atTick,endTick,midi}));
const exercise=(id,label,notes)=>({id,label,ticks:4,notes:rows(notes)});
const EXERCISES=[
 exercise('attack','辨起音 · 同音延续与同音重起',[[0,2,69],[2,3,69],[3,4,69]]),
 exercise('carry','保留长音 · 撑满写出的时值',[[0,3,67],[3,4,72]]),
 exercise('release','守住休止 · 收音、留空、再入',[[0,1,60],[2,4,62]])
];
function classify(notes,ticks){
 return Array.from({length:ticks},(_,t)=>{
  if(notes.some(n=>n.atTick===t))return A;
  return notes.some(n=>n.atTick<t&&t<n.endTick)?H:S;
 });
}
function make(id,title,tickMs,source,observed,fresh,order){
 const diagnostic=rows(source),correct=classify(diagnostic,TICKS),transfer=rows(fresh);
 return {study:{id,title,tickMs,ticks:TICKS,durationMs:2*LEAD+TICKS*tickMs,
  coarse:{matched:correct.filter((v,i)=>v===observed[i]).length,total:TICKS},
  diagnostic,observed,fresh:transfer,exercises:order.map(i=>EXERCISES[i])},
  correct,answer:classify(transfer,TICKS)};
}
const CASES=freeze({
 guide:make('guide','导练 · 同音起点',170,
  [[0,2,60],[3,4,64],[4,6,62],[7,8,65]],[A,A,S,A,A,A,S,A],
  [[1,3,65],[3,5,65],[6,7,69],[7,8,67]],[0,1,2]),
 transfer:make('transfer','迁移 · 留空边界',210,
  [[0,2,55],[3,5,59],[6,8,57]],[A,H,H,A,H,H,A,H],
  [[0,1,62],[2,4,64],[4,5,64],[6,8,66]],[1,2,0])
});
const lookup=id=>typeof id==='string'&&Object.hasOwn(CASES,id)?CASES[id]:null;
export const getStudy=id=>lookup(id)?.study??null;
const validTick=t=>Number.isInteger(t)&&t>=0&&t<TICKS;
const owned=new WeakSet();
function wrap(d){freeze(d);owned.add(d);return d;}
const same=(id,d)=>owned.has(d)&&d.caseId===id;
export function emptyDraft(id){
 return lookup(id)?wrap({caseId:id,evidence:null,exercise:null,responses:Array(TICKS).fill(null),assisted:false}):null;
}
function shape(a,keys){
 if(!a||typeof a!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(a)))return false;
 const desc=Object.getOwnPropertyDescriptors(a);
 return Reflect.ownKeys(desc).length===keys.length&&keys.every(k=>Object.hasOwn(desc,k)&&Object.hasOwn(desc[k],'value'));
}
export function update(id,d,a){
 if(!same(id,d)||!a||!Object.hasOwn(a,'type'))return null;
 const type=Object.getOwnPropertyDescriptor(a,'type').value;
 if(type==='response'){
  if(!shape(a,['type','tick','value'])||!validTick(a.tick)||(a.value!==null&&!MARKS.includes(a.value)))return null;
  if(d.responses[a.tick]===a.value)return d;
  const responses=d.responses.slice();responses[a.tick]=a.value;
  return wrap({...d,responses});
 }
 if(!shape(a,['type','value']))return null;
 const {value}=a;
 if(type==='evidence'&&(value===null||validTick(value))||
    type==='exercise'&&(value===null||getStudy(id).exercises.some(e=>e.id===value))){
  return d[type]===value?d:wrap({...d,[type]:value});
 }
 return null;
}
export function revealWorked(id,d){
 if(!same(id,d))return null;
 return freeze({draft:d.assisted?d:wrap({...d,assisted:true}),answers:lookup(id).answer});
}
function matchesNeed(want,seen,lesson){
 if(!lesson)return false;
 const {notes}=lesson;
 if(want===H&&seen===A){
  return notes.some(n=>n.endTick-n.atTick>=2)&&
   notes.some((n,i)=>i>0&&n.midi===notes[i-1].midi&&n.atTick===notes[i-1].endTick);
 }
 if(want===S&&seen===H)return notes.some((n,i)=>i>0&&notes[i-1].endTick<n.atTick);
 return false;
}
export function grade(id,d){
 if(!same(id,d))return null;
 const c=lookup(id),want=c.correct[d.evidence],seen=c.study.observed[d.evidence];
 const evidence=validTick(d.evidence)&&want!==seen;
 const exercise=evidence&&matchesNeed(want,seen,c.study.exercises.find(x=>x.id===d.exercise));
 const matchedCount=d.responses.filter((v,i)=>v===c.answer[i]).length,freshExact=matchedCount===TICKS;
 const complete=d.evidence!==null&&d.exercise!==null&&d.responses.every(v=>v!==null),independent=!d.assisted;
 return freeze({complete,evidence,exercise,freshExact,independent,matchedCount,
  passed:complete&&evidence&&exercise&&freshExact&&independent});
}
function observedNotes(s){
 const events=[];
 for(const [t,mark] of s.observed.entries()){
  if(mark===A){
   const prior=s.diagnostic.find(n=>n.atTick<=t&&t<n.endTick);
   if(prior)events.push({atTick:t,endTick:t+1,midi:prior.midi});
  }else if(mark===H){
   const n=events.at(-1);
   if(n?.endTick===t)n.endTick=t+1;
  }
 }
 return events;
}
export function auditionPlan(id,scope='diagnostic',exerciseId=null){
 const s=getStudy(id);
 if(!s||!['diagnostic','observed','exercise','fresh'].includes(scope))return null;
 const e=scope==='exercise'?s.exercises.find(x=>x.id===exerciseId):null;
 if(scope==='exercise'&&!e)return null;
 const notes=e?e.notes:scope==='observed'?observedNotes(s):s[scope];
 const events=notes.map(n=>({atMs:LEAD+n.atTick*s.tickMs,endMs:LEAD+n.endTick*s.tickMs,
  midi:n.midi,hz:440*2**((n.midi-69)/12),gain:.10,attackMs:12,releaseMs:32,wave:'sine'}));
 return freeze({id,scope,exerciseId:e?.id??null,durationMs:e?2*LEAD+e.ticks*s.tickMs:s.durationMs,events});
}
