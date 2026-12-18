// Original score material. Scope: a fixed four-bowl Yamaha TP-4300R example;
// https://usa.yamaha.com/products/musical_instruments/percussion/timpani/tp-4300r/lineup.html
// and the manufacturer's 2025 English manual, Usable Tonal Ranges chart.
// Don Freund and David Cutler, Extreme Orchestration / Drums, Timpani & Roto-Toms:
// https://timbreandorchestration.org/isfee/extreme-orchestration/percussion/drums
// support instrument/range, roll and retuning context. The single station,
// five-second practice reservation and explicit hard damping below are local
// scoring choices, not physical limits, technique or a ban on real glissandi.
const freeze=value=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    for(const inner of Object.values(value))freeze(inner);
    Object.freeze(value);
  }
  return value;
};
export const DRUM_IDS=freeze(['32','29','26','23']);
export const DRUMS=freeze(Object.fromEntries([
  ['32',38,46],['29',41,49],['26',45,53],['23',48,56],
].map(([id,lo,hi])=>{
  const model='TP-43'+id+'R';
  return [id,{id,inches:Number(id),model,label:id+'″ · TP‑43'+id+'R',range:[lo,hi]}];
})));
export const MIN_RETUNE_MILLIS=5000;
export const MAX_CHANGES=12;
const NAMES=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const int=(v,a,b)=>Number.isInteger(v)&&a<=v&&v<=b;
export const nameOf=midi=>int(midi,0,127)?NAMES[midi%12]+(Math.floor(midi/12)-1):'—';
export const midiHz=midi=>440*2**((midi-69)/12);
const knownDrum=id=>typeof id==='string'&&DRUM_IDS.includes(id);
const within=(id,midi)=>knownDrum(id)&&int(midi,...DRUMS[id].range);
const spans=(a,b)=>a.start<b.end&&b.start<a.end;
const caseFor=(id,title,meter,bpm,tickMillis,barTicks,initial,notes)=>{
  const ticks=48;
  return freeze({id,title,bpm,meter,tickMillis,tickSeconds:tickMillis/1000,ticks,barTicks,
    bars:Array.from({length:ticks/barTicks},(_,i)=>({id:String(i+1),start:i*barTicks,end:(i+1)*barTicks,meter})),
    seconds:ticks*tickMillis/1000,minRetuneMillis:MIN_RETUNE_MILLIS,minRetuneTicks:Math.ceil(MIN_RETUNE_MILLIS/tickMillis),
    maxChanges:MAX_CHANGES,initial,
    score:notes.map(([sid,start,end,midi,kind])=>({id:sid,start,end,midi,kind,note:nameOf(midi)})),
  });
};
export const CASES=freeze({
  guide:caseFor('guide','导练 · 两鼓同响','4/4',60,500,8,{'32':38,'29':43,'26':48,'23':53},[
    ['g1',0,3,38,'strike'],['g2',4,7,43,'strike'],['g3',8,14,48,'roll'],['g4',16,18,53,'strike'],
    ['g5',28,30,46,'strike'],['g6',28,30,49,'strike'],['g7',34,37,53,'strike'],['g8',44,46,46,'strike'],
  ]),
  transfer:caseFor('transfer','独立场 · 三拍换鼓','3/4',75,400,6,{'32':40,'29':45,'26':50,'23':55},[
    ['t1',0,2,40,'strike'],['t2',4,7,45,'strike'],['t3',10,14,50,'roll'],['t4',18,22,55,'strike'],
    ['t5',40,43,48,'strike'],['t6',40,43,51,'strike'],['t7',44,47,40,'strike'],
  ]),
});
const scoreCase=which=>{
  if(which===CASES.guide||which===CASES.transfer)return which;
  if(which==='guide'||which==='transfer')return CASES[which];
  throw new TypeError('Unknown timpani exercise');
};
export const publicMeta=which=>scoreCase(which);
const OPTIONS=freeze(Object.fromEntries(DRUM_IDS.map(id=>{
  const [lo,hi]=DRUMS[id].range;
  return [id,Array.from({length:hi-lo+1},(_,i)=>({midi:lo+i,note:nameOf(lo+i)}))];
})));
export const pitchOptions=drum=>knownDrum(drum)?OPTIONS[drum]:[];
export const emptyDraft=()=>({assignments:{},changes:[]});
const isRecord=v=>Boolean(v&&typeof v==='object'&&!Array.isArray(v));
const usableId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,32}$/.test(x);
const byTime=(a,b)=>a.start-b.start||a.end-b.end||a.index-b.index;
const via=(c,changes,drum,tick)=>{
  let ready=null;
  for(const p of changes)if(p.drum===drum&&p.end<=tick&&(!ready||ready.end<=p.end))ready=p;
  return ready?.midi??c.initial[drum];
};

// Grades intended per-bowl pitch separately from resource/timing; the actual
// audio projection accepts just feasible retunes, never rewrites the master.
// The source order gives a stable preview for an illegal same-bowl collision.
function evaluate(which,draft){
  const c=scoreCase(which),issues=[];
  const push=(section,code,fields={})=>issues.push({section,code,...fields});
  if(!isRecord(draft))push('input','draft-invalid');
  const assignments=isRecord(draft?.assignments)?draft.assignments:{};
  if(!isRecord(draft?.assignments))push('input','assignments-invalid');
  const ids=new Set(c.score.map(n=>n.id));
  for(const id of Object.keys(assignments))if(!ids.has(id))push('input','assignment-unknown',{id});
  const reservations=c.score.map(n=>{
    const value=Object.hasOwn(assignments,n.id)?assignments[n.id]:null;
    return {...n,drum:knownDrum(value)?value:null};
  });
  const byNote=new Map(reservations.map(n=>[n.id,[]]));
  const byChange=new Map();
  const noteIssue=(n,section,code,fields={})=>{
    byNote.get(n.id).push(code);
    push(section,code,{id:n.id,drum:n.drum,tick:n.start,...fields});
  };
  const changeIssue=(p,section,code,fields={})=>{
    byChange.get(p.index).push(code);
    push(section,code,{id:p.id,drum:p.drum,tick:p.start,...fields});
  };
  const raw=Array.isArray(draft?.changes)?draft.changes:[];
  if(!Array.isArray(draft?.changes))push('input','changes-invalid');
  if(raw.length>MAX_CHANGES)push('input','changes-too-many',{max:MAX_CHANGES});
  const rows=Array.from(raw.slice(0,MAX_CHANGES),(p,index)=>{
    const id=usableId(p?.id)?p.id:null;
    const drum=knownDrum(p?.drum)?p.drum:null;
    return {id,drum,start:int(p?.start,0,c.ticks-1)?p.start:null,
      end:int(p?.end,1,c.ticks)?p.end:null,midi:int(p?.midi,0,127)?p.midi:null,index};
  });
  const counts=new Map();
  for(const p of rows)counts.set(p.id,(counts.get(p.id)||0)+1);
  const local=[];
  for(const p of rows){
    byChange.set(p.index,[]);
    if(!p.id)changeIssue(p,'input','retune-id');
    else if(counts.get(p.id)>1)changeIssue(p,'input','retune-duplicate');
    if(!p.drum)changeIssue(p,'input','retune-drum');
    if(p.start===null||p.end===null||p.end<=p.start)changeIssue(p,'positions','retune-clock');
    else if((p.end-p.start)*c.tickMillis<MIN_RETUNE_MILLIS)
      changeIssue(p,'positions','retune-too-short',{durationMillis:(p.end-p.start)*c.tickMillis,minMillis:MIN_RETUNE_MILLIS});
    if(!within(p.drum,p.midi))changeIssue(p,'pitches','retune-range',{actualMidi:p.midi,range:p.drum?DRUMS[p.drum].range:null});
    if(!byChange.get(p.index).length)local.push(p);
  }
  local.sort(byTime);
  for(const [i,p] of local.entries()){
    for(const q of local.slice(i+1)){
      if(!spans(p,q))continue;
      changeIssue(p,'resources','retune-concurrency',{other:q.id});
      changeIssue(q,'resources','retune-concurrency',{other:p.id});
    }
    for(const n of reservations){
      if(p.drum!==n.drum||!spans(p,n))continue;
      changeIssue(p,'resources','protected-retune',{scoreId:n.id,protected:[n.start,n.end]});
      noteIssue(n,'resources','protected-retune',{changeId:p.id,window:[p.start,p.end]});
      if(p.start<=n.start&&n.start<p.end)
        noteIssue(n,'positions','attack-unready',{changeId:p.id,readyTick:p.end});
    }
  }
  const collisions=new Set();
  for(const [i,n] of reservations.entries()){
    if(!n.drum){
      const unknown=Object.hasOwn(assignments,n.id)&&assignments[n.id]!==null&&assignments[n.id]!=='';
      noteIssue(n,'positions',unknown?'score-drum-unknown':'score-drum-missing');
      continue;
    }
    if(!within(n.drum,n.midi))noteIssue(n,'pitches','score-range',{expectedMidi:n.midi,range:DRUMS[n.drum].range});
    for(const q of reservations.slice(i+1)){
      if(n.drum!==q.drum||!spans(n,q))continue;
      noteIssue(n,'resources','simultaneous-bowl',{other:q.id});
      noteIssue(q,'resources','simultaneous-bowl',{other:n.id});
      collisions.add(n.id);
      collisions.add(q.id);
    }
    const pitch=via(c,local,n.drum,n.start);
    if(pitch!==n.midi)noteIssue(n,'pitches','meeting-pitch',{expectedMidi:n.midi,actualMidi:pitch});
  }
  const applied=[];
  // Preview prefers the earlier compatible edit. A blocked change does not
  // displace or retune an already printed sounding note, or alter another drum.
  for(const p of local){
    if(byChange.get(p.index).includes('protected-retune'))continue;
    if(applied.some(q=>spans(p,q)))continue;
    applied.push(p);
  }
  const sounds=[],omissions=[],audible=[];
  for(const n of reservations){
    if(!n.drum){omissions.push({id:n.id,code:'no-drum'});continue;}
    const prior=audible.find(q=>q.drum===n.drum&&spans(q,n));
    if(prior){omissions.push({id:n.id,code:'busy-drum',other:prior.id});continue;}
    audible.push(n);
    sounds.push({...n,midi:via(c,applied,n.drum,n.start)});
  }
  const rendered=new Map(sounds.map(n=>[n.id,n.midi]));
  const checks=Object.fromEntries(['input','pitches','positions','resources'].map(s=>[s,!issues.some(i=>i.section===s)]));
  const notes=reservations.map(n=>{
    const problems=byNote.get(n.id);
    const plannedMidi=n.drum?via(c,local,n.drum,n.start):null;
    const rangeOk=within(n.drum,n.midi);
    return {id:n.id,drum:n.drum,requestedMidi:n.midi,plannedMidi,actualMidi:rendered.get(n.id)??null,
      rangeOk,positionOk:Boolean(n.drum&&!collisions.has(n.id)&&!problems.includes('attack-unready')),
      pitchOk:rangeOk&&n.midi===plannedMidi,issues:[...problems]};
  });
  const changes=rows.map(({index,...p})=>({...p,
    status:applied.some(q=>q.index===index)?'applied':'blocked',issues:[...byChange.get(index)]}));
  return {grade:{pass:Object.values(checks).every(Boolean),checks,issues,notes,changes},sounds,omissions};
}

export const grade=(which,draft)=>evaluate(which,draft).grade;

export function auditionPlan(which,draft,{mode='draft',drum=null}={}){
  const c=scoreCase(which);
  let sound,omissions=[];
  if(mode==='reference'){
    if(drum!==null)throw new TypeError('A reference has no bowl assignment');
    sound=c.score.map(n=>({...n,drum:null}));
  }else if(mode==='draft'){
    if(drum!==null&&!knownDrum(drum))throw new TypeError('Unknown timpani bowl');
    const rendered=evaluate(c,draft);
    const chosen=drum===null?rendered.sounds:rendered.sounds.filter(n=>n.drum===drum);
    sound=chosen;
    omissions=drum===null?rendered.omissions:rendered.omissions.filter(o=>draft?.assignments?.[o.id]===drum);
  }else throw new TypeError('Unknown timpani preview mode');
  return {mode,seconds:c.seconds,events:sound.map(n=>({
    id:n.id,kind:n.kind,drum:n.drum,midi:n.midi,note:nameOf(n.midi),hz:midiHz(n.midi),
    startTick:n.start,endTick:n.end,start:n.start*c.tickMillis/1000,end:n.end*c.tickMillis/1000,
  })),omissions};
}
