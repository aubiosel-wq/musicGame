// Stage material, notes and clicks are original synthesis, not Ewe recordings,
// speech, drum strokes or dance notation. Context: David Locke's own analyses:
// https://academic.oup.com/book/35097/chapter-abstract/299162674
// https://doi.org/10.1017/9781108631730.019
// https://sites.tufts.edu/davidlocke/files/2012/01/Agbadza-Critical-Edition-final-DL1.pdf#page=4
const freeze=value=>{
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  Object.values(value).forEach(freeze);Object.freeze(value);
 }
 return value;
};
const CYCLE=12, CYCLES=2;
const EARLY='early', LATE='late';
const OPEN='open', RIM='rim';
const windows=freeze([
 {id:EARLY,label:'前窗',startPhase:3,endPhase:8},
 {id:LATE,label:'后窗',startPhase:8,endPhase:12}
]);
const choices=freeze([{id:OPEN,label:'圆音（模型）'},{id:RIM,label:'边音（模型）'}]);
const cues=freeze([
 {sound:'bright',label:'较高的第二击',window:EARLY,withBell:OPEN,inGap:RIM},
 {sound:'dark',label:'较低的第二击',window:LATE,withBell:RIM,inGap:OPEN}
]);
const phases=freeze(Array.from({length:CYCLE},(_,i)=>i));
const scopes=['all','source','response','lead','bell','melody'];
const roles=['bell','lead','melody','response'];
const sounds=freeze({
 bell:{midi:88,wave:'sine',gain:.06,durationMs:63,attackMs:4,releaseMs:20},
 primer:{midi:45,wave:'triangle',gain:.12,durationMs:115,attackMs:8,releaseMs:36},
 bright:{midi:58,wave:'triangle',gain:.12,durationMs:115,attackMs:8,releaseMs:36},
 dark:{midi:39,wave:'triangle',gain:.12,durationMs:115,attackMs:8,releaseMs:36},
 open:{midi:60,wave:'triangle',gain:.115,durationMs:95,attackMs:6,releaseMs:34},
 rim:{midi:75,wave:'sine',gain:.095,durationMs:55,attackMs:4,releaseMs:17}
});
const freq=midi=>440*2**((midi-69)/12);
function event(tickMs,cycle,phase,role,id,{midi,wave,gain,durationMs,attackMs,releaseMs}){
 const atTick=cycle*CYCLE+phase,atMs=atTick*tickMs;
 return {id,role,cycle,phase,atTick,atMs,endMs:atMs+durationMs,durationMs,
  midi,hz:freq(midi),wave,gain,attackMs,releaseMs};
}
const sortEvents=(one,two)=>one.atMs-two.atMs
 ||roles.indexOf(one.role)-roles.indexOf(two.role)||one.id.localeCompare(two.id);
function setup(id,title,tickMs,bellPhases,stepPhases,called,melody){
 const steps=[],base=[];
 for(let cycle=0;cycle<CYCLES;cycle++){
  for(const phase of stepPhases){
   const atTick=cycle*CYCLE+phase;
   steps.push({id:'step-'+cycle+'-'+phase,cycle,phase,atTick,atMs:atTick*tickMs,direction:'forward'});
  }
  for(const phase of bellPhases)base.push(event(tickMs,cycle,phase,'bell','bell-'+cycle+'-'+phase,sounds.bell));
  base.push(event(tickMs,cycle,1,'lead','lead-'+cycle+'-first',sounds.primer));
  base.push(event(tickMs,cycle,2,'lead','lead-'+cycle+'-second',sounds[called[cycle]]));
  for(const [i,[start,end,midi]] of melody.entries()){
   base.push(event(tickMs,cycle,start,'melody','melody-'+cycle+'-'+i,
    {midi,wave:'sine',gain:.05,durationMs:(end-start)*tickMs,attackMs:20,releaseMs:60}));
  }
 }
 const publicStudy={id,title,tickMs,cycleTicks:CYCLE,cycles:CYCLES,ticks:CYCLE*CYCLES,
  durationMs:CYCLE*CYCLES*tickMs,bellPhases,stepPhases,steps,phases,
  windowOptions:windows,strokeOptions:choices,cueRules:cues};
 return freeze({publicStudy,base:base.sort(sortEvents)});
}
const studies=freeze({
 guide:setup('guide','导练 · 同一条钟线，两次回应',250,
  [0,2,4,8,10],[0,3,6,9],['bright','dark'],[[1,5,67],[7,10,65]]),
 transfer:setup('transfer','迁移 · 换一组钟点与提示',220,
  [0,2,3,5,8,9],[1,4,7,10],['dark','bright'],[[2,6,69],[8,11,64]])
});
const find=id=>typeof id==='string'&&Object.hasOwn(studies,id)?studies[id]:null;
export const getStudy=id=>find(id)?.publicStudy??null;
const keys=(value,expected)=>Boolean(value&&typeof value==='object'
 &&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null)
 &&Reflect.ownKeys(value).length===expected.length&&expected.every(key=>Object.hasOwn(value,key)));
const index=(i,max)=>Number.isInteger(i)&&i>=0&&i<max;
const drafts=new WeakSet();
function wrap(caseId,rows){
 const o=freeze({caseId,rows});drafts.add(o);return o;
}
const validDraft=(id,draft)=>drafts.has(draft)&&draft.caseId===id;
export const emptyDraft=id=>getStudy(id)?wrap(id,Array.from({length:CYCLES},()=>({window:null,hits:[]}))):null;
export function update(id,draft,action){
 if(!validDraft(id,draft)||!action||typeof action!=='object'||!index(action.cycle,CYCLES))return null;
 const {type,cycle,phase,value}=action,old=draft.rows[cycle];
 let next=null;
 if(type==='window'&&keys(action,['type','cycle','value'])){
  if(value!==null&&!windows.some(option=>option.id===value))return null;
  if(old.window===value)return draft;
  next={...old,window:value};
 }
 if(type==='hit'&&keys(action,['type','cycle','phase','value'])){
  if(!index(phase,CYCLE)||(value!==null&&!choices.some(option=>option.id===value)))return null;
  const current=old.hits.find(h=>h.phase===phase);
  if((current?.tone??null)===value)return draft;
  if(value!==null&&!current&&old.hits.length===2)return null;
  const rest=old.hits.filter(h=>h.phase!==phase);
  if(value!==null)rest.push({phase,tone:value});
  next={...old,hits:rest.sort((a,b)=>a.phase-b.phase)};
 }
 return next?wrap(id,draft.rows.map((row,i)=>i===cycle?next:row)):null;
}

function leadEventPair(t,cycle){
 const lead=t.base.filter(e=>e.role==='lead'&&e.cycle===cycle);
 if(lead.length!==2||lead[0].hz===lead[1].hz)return null;
 return {cycle,firstAtMs:lead[0].atMs,secondAtMs:lead[1].atMs,
  relative:lead[1].hz>lead[0].hz?'higher':'lower'};
}
// Intentional text equivalent. Do not reflect it in the cold/normal view.
export function leadWitness(id){
 const t=find(id);
 return t?freeze(Array.from({length:CYCLES},(_,i)=>leadEventPair(t,i))):null;
}

export function grade(id,draft){
 const t=find(id);
 if(!t||!validDraft(id,draft))return null;
 const {bellPhases,stepPhases}=t.publicStudy;
 const rows=draft.rows.map(({hits,window},cycle)=>{
  const slab=windows.find(x=>x.id===window),rule=cues.find(x=>x.window===window);
  // The lead receipt comes from the fixed *sounding* second event, not from
  // row position, bell or start pulse. The first event is intentionally shared.
  const lead=leadEventPair(t,cycle);
  const enough=hits.length===2;
  const complete=enough&&Boolean(slab);
  const cue=Boolean(rule&&lead?.relative===(rule.sound==='bright'?'higher':'lower'));
  const placement=complete&&hits.every(h=>h.phase>=slab.startPhase&&h.phase<slab.endPhase);
  const relation=complete&&hits[0].tone===rule.withBell&&bellPhases.includes(hits[0].phase)
    &&hits[1].tone===rule.inGap&&!bellPhases.includes(hits[1].phase);
  const stepClear=enough&&hits.every(h=>!stepPhases.includes(h.phase));
  return {cycle,complete,cue,placement,relation,stepClear,passed:complete&&cue&&placement&&relation&&stepClear};
 });
 const result={rows};
 for(const field of ['complete','cue','placement','relation','stepClear','passed'])
  result[field]=rows.every(row=>row[field]);
 return freeze(result);
}

export function auditionPlan(id,draft=null,scope='all'){
 const t=find(id);
 if(!t||!scopes.includes(scope)||(draft!==null&&!validDraft(id,draft)))return null;
 const {tickMs,durationMs}=t.publicStudy;
 const base=scope==='all'||scope==='source'?t.base:
  scope==='response'?[]:t.base.filter(e=>e.role===scope);
 const applied=(scope==='all'||scope==='response')&&draft
  ?draft.rows.flatMap(({hits},cycle)=>hits.map(h=>{
   const r=event(tickMs,cycle,h.phase,'response','response-'+cycle+'-'+h.phase,sounds[h.tone]);
   return {...r,tone:h.tone};
  })):[];
 return freeze({id,scope,tickMs,durationMs,events:[...base,...applied].sort(sortEvents)});
}
