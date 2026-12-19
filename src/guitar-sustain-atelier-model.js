// Original two-voice study, not a proof of acoustic damping or human technique.
// Christopher Berg, The Classical Guitar Companion, ch. 8: Counterpoint:
// https://academic.oup.com/book/35262/chapter-abstract/299832051
// Berklee: Lyle Brewer clinic on fingerpicking and bass/melody independence:
// https://college.berklee.edu/events/guitar-sessions-lyle-brewer-clinic
import {fretToMidi,getStudy as voicingStudy} from './guitar-voicing-workshop-model.js';

const STRINGS=voicingStudy('guide').strings;
const STRING_IDS=new Set(STRINGS.map(s=>s.id));
const REST_MS=200;
const SPELLINGS=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const midiName=midi=>SPELLINGS[midi%12]+(Math.floor(midi/12)-1);
const integer=(n,low,high)=>Number.isInteger(n)&&n>=low&&n<=high;
const fretOK=fret=>fretToMidi(6,fret)!==null;

function makeStudy(id,title,tickMs,kind,minFret,maxFret,source){
  const notes=source.map(([midi,startTick,endTick],index)=>({
    id:'n'+(index+1),index,part:index===0?'bass':'melody',midi,pitch:midiName(midi),startTick,endTick,
    atMs:startTick*tickMs,durationMs:(endTick-startTick)*tickMs
  }));
  const maxTick=Math.max(...notes.map(n=>n.endTick));
  return {id,title,tickMs,maxTick,durationMs:maxTick*tickMs+REST_MS,
    window:{id:kind,minFret,maxFret,maxSpan:4},notes};
}
const CASES={
  guide:makeStudy('guide','低音延续：听清上声部的两次换音',250,'low',0,5,[
    [48,0,6],[52,2,4],[53,4,6],[55,6,8],
  ]),
  transfer:makeStudy('transfer','高把位：错开换弦，不提前截断低音',230,'high',5,15,[
    [55,0,5],[58,1,3],[57,3,5],[62,5,9],
  ]),
};
const find=id=>id==='guide'||id==='transfer'?CASES[id]:null;

export function getStudy(id){
  const study=find(id);
  if(!study)return null;
  return {
    ...study,window:{...study.window},notes:study.notes.map(n=>({...n})),strings:STRINGS.map(s=>({...s})),
    releaseTicks:Array.from({length:study.maxTick},(_,i)=>i+1),
    openFretCountsTowardSpan:false,physicalTechniqueAssessed:false,
  };
}

export function emptyDraft(id){
  const study=find(id);
  return study?{study:id,notes:study.notes.map(()=>({string:null,fret:null,releaseTick:null}))}:null;
}

function readDraft(study,draft){
  const result=emptyDraft(study.id);
  if(draft?.study!==study.id||!Array.isArray(draft.notes)||draft.notes.length!==study.notes.length)return result;
  result.notes=Array.from(draft.notes,entry=>({
    string:STRING_IDS.has(entry?.string)?entry.string:null,
    fret:fretOK(entry?.fret)?entry.fret:null,
    releaseTick:integer(entry?.releaseTick,1,study.maxTick)?entry.releaseTick:null,
  }));
  return result;
}

export function update(id,draft,action){
  const study=find(id);
  if(!study)return null;
  const result=readDraft(study,draft);
  const {kind,note,value}=action??{};
  if(!integer(note,0,study.notes.length-1))return result;
  const row=result.notes[note];
  if(kind==='string'&&(value===null||STRING_IDS.has(value)))row.string=value;
  if(kind==='fret'&&(value===null||fretOK(value)))row.fret=value;
  if(kind==='release'&&(value===null||integer(value,1,study.maxTick)))row.releaseTick=value;
  return result;
}

// Pure string schedule. A new completed attack on a string ends any
// still-held earlier note there. Equal end/start does not count as clipping.
// If two attacks compete at an identical tick, suppress both conflicting
// attacks rather than inventing a winner or two simultaneous fundamentals.
export function realizeStringTimeline(raw){
  if(!Array.isArray(raw)||raw.length>32)return null;
  const candidates=Array.from(raw);
  if(!candidates.every(n=>n&&typeof n.id==='string'&&n.id.length>0&&n.id.length<=64&&
    integer(n.index,0,31)&&fretToMidi(n.string,n.fret)!==null&&
    integer(n.startTick,0,999)&&integer(n.intendedEndTick,n.startTick+1,1000)))return null;
  if(new Set(candidates.map(n=>n.id)).size!==candidates.length||new Set(candidates.map(n=>n.index)).size!==candidates.length)
    return null;
  const events=[],clips=[],collisions=[];
  for(const {id:string} of STRINGS){
    const local=candidates.filter(n=>n.string===string).sort((a,b)=>a.startTick-b.startTick||a.index-b.index);
    let previous=null;
    for(let i=0;i<local.length;){
      const {startTick}=local[i];
      let j=i+1;
      while(j<local.length&&local[j].startTick===startTick)j++;
      const same=local.slice(i,j),byIds=same.map(n=>n.id);
      if(previous&&previous.endTick>startTick){
        previous.endTick=startTick;
        clips.push({
          id:previous.id,index:previous.index,string,tick:startTick,intendedEndTick:previous.intendedEndTick,
          actualEndTick:startTick,clippedBy:same.length===1?same[0].id:null,byIds,
        });
      }
      if(same.length>1){
        collisions.push({tick:startTick,string,ids:byIds});
        previous=null;
      }else{
        const n=same[0];
        previous={id:n.id,index:n.index,string,fret:n.fret,midi:fretToMidi(string,n.fret),
          startTick,intendedEndTick:n.intendedEndTick,endTick:n.intendedEndTick};
        events.push(previous);
      }
      i=j;
    }
  }
  events.sort((a,b)=>a.startTick-b.startTick||a.index-b.index);
  clips.sort((a,b)=>a.tick-b.tick||a.index-b.index);
  collisions.sort((a,b)=>a.tick-b.tick||b.string-a.string);
  return {events,clips,collisions};
}

function schedule(study,entries){
  const candidates=study.notes.flatMap((note,index)=>{
    const {string,fret,releaseTick}=entries[index];
    return fretToMidi(string,fret)!==null&&releaseTick!==null&&releaseTick>note.startTick
      ? [{id:note.id,index,string,fret,startTick:note.startTick,intendedEndTick:releaseTick}]
      : [];
  });
  return realizeStringTimeline(candidates);
}

function spanOfSoundingVoices(study,events){
  const spans=[];
  for(let tick=0;tick<study.maxTick;tick++){
    const sounding=events.filter(e=>e.startTick<=tick&&e.endTick>tick&&e.fret>0);
    const frets=sounding.map(e=>e.fret);
    const span=frets.length?Math.max(...frets)-Math.min(...frets):0;
    if(span>study.window.maxSpan)spans.push({tick,span,ids:sounding.map(e=>e.id)});
  }
  return spans;
}

export function grade(id,draft){
  const study=find(id);
  if(!study)return null;
  const entries=readDraft(study,draft).notes;
  const {events,clips,collisions}=schedule(study,entries);
  const spanViolations=spanOfSoundingVoices(study,events),spanPass=spanViolations.length===0;
  const notes=study.notes.map((score,index)=>{
    const {string,fret,releaseTick}=entries[index];
    const event=events.find(x=>x.id===score.id), clip=clips.find(x=>x.id===score.id);
    const soundingMidi=fretToMidi(string,fret),intendedEndTick=releaseTick,actualEndTick=event?.endTick??null;
    const pitchMatch=soundingMidi===score.midi;
    const intendedPass=intendedEndTick===score.endTick;
    const actualPass=actualEndTick===score.endTick;
    const inWindow=soundingMidi!==null&&fret>=study.window.minFret&&fret<=study.window.maxFret;
    const complete=soundingMidi!==null&&releaseTick!==null;
    return {
      ...score,string,fret,releaseTick,intendedEndTick,actualEndTick,soundingMidi,
      soundingPitch:soundingMidi===null?null:midiName(soundingMidi),
      pitchMatch,intendedPass,intentPass:intendedPass,actualPass,inWindow,complete,
      clipped:!!clip,clippedBy:clip?.clippedBy??null,collision:collisions.some(c=>c.ids.includes(score.id)),
      pass:complete&&pitchMatch&&intendedPass&&actualPass&&inWindow,
    };
  });
  const complete=notes.every(n=>n.complete);
  const pitchPass=notes.every(n=>n.pitchMatch), intentPass=notes.every(n=>n.intendedPass);
  const actualPass=notes.every(n=>n.actualPass), windowPass=notes.every(n=>n.inWindow);
  const positionPass=windowPass&&spanPass;
  return {id,complete,pass:complete&&pitchPass&&intentPass&&actualPass&&positionPass,
    pitchPass,intentPass,intendedPass:intentPass,actualPass,positionPass,windowPass,spanPass,spanViolations,notes,clips,collisions};
}

export function auditionPlan(id,mode='fixed',draft=null){
  const study=find(id);
  if(!study||(mode!=='fixed'&&mode!=='draft'))return null;
  if(mode==='fixed')return {
    id,mode,durationMs:study.durationMs,clips:[],collisions:[],
    events:study.notes.map(({id,index,part,midi,startTick,endTick,atMs,durationMs})=>({
      id,index,voice:'reference',part,midi,string:null,fret:null,startTick,endTick,
      intendedEndTick:endTick,actualEndTick:endTick,atMs,durationMs
    }))
  };
  const {events,clips,collisions}=schedule(study,readDraft(study,draft).notes);
  return {
    id,mode,durationMs:study.durationMs,clips,collisions,
    events:events.map(e=>({
      ...e,voice:'guitar',part:study.notes[e.index].part,actualEndTick:e.endTick,
      atMs:e.startTick*study.tickMs,durationMs:(e.endTick-e.startTick)*study.tickMs
    }))
  };
}
