// Original written split→unison transitions. A cue is a visual plan, not an
// acoustic onset. Roles are assignment/evidence, not real-player capability.
// Open Music Theory, lengthening an identical adjacent pitch with a tie:
// https://openmusictheory.github.io/rhythmicValues.html
// Philharmonia/Andrew Hugill, string-section texture:
// https://www.andrewhugill.com/OrchestraManual/section_strings.html
import {getStudy as divisiStudy} from './violin-divisi-studio-model.js';

const PLAYERS=divisiStudy('guide').players;
const LABELS=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pitch=m=>LABELS[m%12]+(Math.floor(m/12)-1);
const ROLES=[{id:'low',label:'分奏 · 低声部'},{id:'high',label:'分奏 · 高声部'}];
const MODES=[{id:'carry',label:'维持原音，无新起音'},{id:'fresh',label:'在写入刻重新起音'}];
const LEAD=[1,2];
const BASE_SPLIT=['low','low','high','high'];
const member=(items,id)=>items.some(x=>x.id===id);
const note=(id,midi,startTick,endTick)=>({id,midi,pitch:pitch(midi),startTick,endTick});

function make(id,title,meter,tickMs,seamTick,unisonEndTick,totalTicks,commonMidi,carryPlayer,carryRole,low,high,tail){
  const pre={low:low.map(([m,a,z],i)=>note('pre-low-'+(i+1),m,a,z)),
    high:high.map(([m,a,z],i)=>note('pre-high-'+(i+1),m,a,z))};
  return {
    id,title,meter,tickMs,seamTick,unisonEndTick,totalTicks,durationMs:totalTicks*tickMs+180,
    carryPlayer,carryRole,commonMidi,commonPitch:pitch(commonMidi),
    onsetSlots:[seamTick-1,seamTick,seamTick+1],cueSlots:[seamTick-2,seamTick-1,seamTick,seamTick+1],
    pre,unison:note('unis',commonMidi,seamTick,unisonEndTick),post:tail.map(([m,a,z],i)=>note('tail-'+(i+1),m,a,z)),
  };
}
const CASES={
  guide:make('guide','同一个 D，谁要接住它？','4/4',260,8,12,16,62,'p2','low',
    [[55,0,4],[62,6,8]],[[69,0,3],[66,4,7]],[[64,12,14]]),
  transfer:make('transfer','换拍号、换担任连线的席位','3/4',230,6,10,12,69,'p3','high',
    [[62,0,2],[66,3,5]],[[76,0,2],[69,4,6]],[[67,10,12]]),
};
const find=id=>id==='guide'||id==='transfer'?CASES[id]:null;

export function getStudy(id){
  const s=find(id);
  if(!s)return null;
  return {
    ...s,players:PLAYERS.map(p=>({...p})),
    onsetSlots:[...s.onsetSlots],cueSlots:[...s.cueSlots],cueLeadTicks:[...LEAD],
    pre:{low:s.pre.low.map(n=>({...n})),high:s.pre.high.map(n=>({...n}))},
    unison:{...s.unison},post:s.post.map(n=>({...n})),
    splitRoles:ROLES.map(r=>({...r})),entryModes:MODES.map(m=>({...m})),
    simulatedOnly:true,
  };
}

export function emptyDraft(id){
  return find(id)?{study:id,split:PLAYERS.map(()=>null),entries:PLAYERS.map(()=>({mode:null,tick:null})),cueTick:null}:null;
}

function readDraft(study,draft){
  const state=emptyDraft(study.id);
  if(draft?.study!==study.id)return state;
  if(Array.isArray(draft.split)&&draft.split.length===PLAYERS.length)
    state.split=Array.from(draft.split,role=>member(ROLES,role)?role:null);
  if(Array.isArray(draft.entries)&&draft.entries.length===PLAYERS.length)
    state.entries=Array.from(draft.entries,r=>({
      mode:member(MODES,r?.mode)?r.mode:null,tick:study.onsetSlots.includes(r?.tick)?r.tick:null,
    }));
  if(study.cueSlots.includes(draft.cueTick))state.cueTick=draft.cueTick;
  return state;
}

export function update(id,draft,action){
  const study=find(id);
  if(!study)return null;
  const d=readDraft(study,draft);
  const {kind,player,value}=action??{};
  if(kind==='cue'){
    if(value===null||study.cueSlots.includes(value))d.cueTick=value;
    return d;
  }
  const i=PLAYERS.findIndex(p=>p.id===player);
  if(i<0)return d;
  if(kind==='split'&&(value===null||member(ROLES,value)))d.split[i]=value;
  if(kind==='entry'&&(value===null||member(MODES,value))){
    d.entries[i].mode=value;
    if(value!=='fresh')d.entries[i].tick=null;
  }
  if(kind==='onset'&&(value===null||d.entries[i].mode==='fresh'&&study.onsetSlots.includes(value)))d.entries[i].tick=value;
  return d;
}

function fixedDraft(study){
  return {study:study.id,split:[...BASE_SPLIT],cueTick:null,entries:PLAYERS.map(p=>
    p.id===study.carryPlayer?{mode:'carry',tick:null}:{mode:'fresh',tick:study.seamTick})};
}

function makeEvent(study,p,n,phase,part,voice){
  return {id:n.id+'-'+p.id,sourceId:n.id,player:p.id,desk:p.desk,phase,part,voice,
    midi:n.midi,pitch:n.pitch,startTick:n.startTick,endTick:n.endTick,
    atMs:n.startTick*study.tickMs,durationMs:(n.endTick-n.startTick)*study.tickMs,tiedAcross:false};
}

function realize(study,d,voice){
  const events=[],issues=[];
  for(const p of PLAYERS){
    const role=d.split[p.index],entry=d.entries[p.index];
    const phrase=(study.pre[role]??[]).map(n=>makeEvent(study,p,n,'pre',role,voice));
    const previous=phrase.at(-1);
    if(entry.mode==='carry'&&entry.tick===null){
      if(previous?.midi===study.commonMidi&&previous.endTick===study.seamTick){
        previous.endTick=study.unisonEndTick;
        previous.durationMs=(previous.endTick-previous.startTick)*study.tickMs;
        previous.tiedAcross=true;
      }else{
        issues.push({player:p.id,id:previous?.id??study.unison.id+'-'+p.id,reason:'carry-without-common-note'});
      }
    }else if(entry.mode==='fresh'&&entry.tick!==null){
      if(previous&&previous.endTick>entry.tick){
        previous.endTick=entry.tick;
        previous.durationMs=(previous.endTick-previous.startTick)*study.tickMs;
        issues.push({player:p.id,id:previous.id,reason:'fresh-cuts-preceding-note'});
      }
      phrase.push(makeEvent(study,p,{...study.unison,startTick:entry.tick},'unis','unison',voice));
    }else if(entry.mode!==null){
      issues.push({player:p.id,id:study.unison.id+'-'+p.id,reason:entry.mode==='carry'?'carry-has-onset':'missing-fresh-onset'});
    }
    events.push(...phrase);
    events.push(...study.post.map(n=>makeEvent(study,p,n,'tail','unison',voice)));
  }
  events.sort((a,b)=>a.startTick-b.startTick||PLAYERS.findIndex(p=>p.id===a.player)-PLAYERS.findIndex(p=>p.id===b.player));
  return {events,issues};
}

function describeCue(study,d){
  const cueTick=d.cueTick,lead=cueTick===null?null:study.seamTick-cueTick;
  return {cueTick,cueAtMs:cueTick===null?null:cueTick*study.tickMs,seamTick:study.seamTick,
    seamAtMs:study.seamTick*study.tickMs,leadMs:lead===null?null:lead*study.tickMs,pass:LEAD.includes(lead)};
}
export function cuePlan(id,draft){
  const study=find(id);
  return study?describeCue(study,readDraft(study,draft)):null;
}

export function grade(id,draft){
  const study=find(id);
  if(!study)return null;
  const d=readDraft(study,draft),{events}=realize(study,d,'violin');
  const chairs=PLAYERS.map(p=>{
    const role=d.split[p.index],{mode,tick}=d.entries[p.index];
    const isCarrier=p.id===study.carryPlayer,expectedMode=isCarrier?'carry':'fresh';
    const played=events.filter(e=>e.player===p.id);
    const tied=played.find(e=>e.tiedAcross),newAttack=played.find(e=>e.phase==='unis');
    const start=study.pre[study.carryRole].at(-1).startTick;
    const tiePass=isCarrier?!!tied&&tied.midi===study.commonMidi&&tied.startTick===start&&tied.endTick===study.unisonEndTick:!tied;
    const onsetPass=isCarrier?!newAttack:!!newAttack&&newAttack.midi===study.commonMidi&&
      newAttack.startTick===study.seamTick&&newAttack.endTick===study.unisonEndTick;
    const original=study.pre[role]??[],before=played.filter(e=>e.phase==='pre');
    const prePass=role!==null&&before.length===original.length&&original.every((note,i)=>
      before[i].sourceId===note.id&&before[i].midi===note.midi&&before[i].startTick===note.startTick&&
      Math.min(before[i].endTick,study.seamTick)===note.endTick);
    const modePass=mode===expectedMode&&(expectedMode==='fresh'||tick===null);
    const splitPass=role!==null&&(!isCarrier||role===study.carryRole);
    return {...p,role,expectedMode,mode,tick,tiePass,onsetPass,modePass,splitPass,prePass,
      actualFreshTick:newAttack?.startTick??null,actualTieStartTick:tied?.startTick??null,
      pass:tiePass&&onsetPass&&modePass&&splitPass&&prePass};
  });
  const splitPass=ROLES.every(r=>d.split.filter(x=>x===r.id).length===2);
  const carrierPass=chairs.every(c=>c.modePass&&c.splitPass);
  const tiePass=chairs.every(c=>c.tiePass),onsetPass=chairs.every(c=>c.onsetPass),prePass=chairs.every(c=>c.prePass);
  const acousticPass=tiePass&&onsetPass&&prePass;
  const cue=describeCue(study,d),cuePass=cue.pass;
  const complete=d.cueTick!==null&&d.split.every(role=>role!==null)&&d.entries.every(entry=>
    entry.mode==='carry'&&entry.tick===null||entry.mode==='fresh'&&entry.tick!==null);
  return {id,complete,pass:complete&&splitPass&&carrierPass&&acousticPass&&cuePass,
    splitPass,carrierPass,tiePass,onsetPass,cuePass,prePass,acousticPass,chairs,cue};
}

export function auditionPlan(id,mode='fixed',draft=null){
  const study=find(id);
  if(!study||(mode!=='fixed'&&mode!=='draft'))return null;
  const material=mode==='fixed'?fixedDraft(study):readDraft(study,draft);
  return {id,mode,durationMs:study.durationMs,...realize(study,material,mode==='fixed'?'reference':'violin')};
}
