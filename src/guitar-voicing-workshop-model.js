// Standard-tuned six-string fret geometry and major-triad bass intervals.
// Yamaha ordinary classical-guitar tuning:
// https://www.yamaha.com/en/musical_instrument_guide/classical_guitar/play/play002.html
// Open Music Theory, bass position and triads:
// https://openmusictheory.github.io/triads.html
// Local fret windows and span are exercise rules, not a human playing or
// technique certification. Original synthetic fixtures, no sampled instrument.
const ONSET_MS=0, NOTE_MS=1250, DURATION_MS=1450;
const NOTES=3, MAX_FRET=15;
const SPELLINGS=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pc=n=>((n%12)+12)%12;
const named=midi=>SPELLINGS[pc(midi)]+(Math.floor(midi/12)-1);
const midiOK=m=>Number.isInteger(m)&&m>=0&&m<=127;
const STRINGS=[
  [6,40],[5,45],[4,50],[3,55],[2,59],[1,64],
].map(([id,openMidi])=>({id,openMidi,pitch:named(openMidi),label:id+' 弦 · '+named(openMidi)}));
const OPEN=new Map(STRINGS.map(({id,openMidi})=>[id,openMidi]));
const WINDOWS=[
  {id:'low',label:'低把位',minFret:0,maxFret:5,maxSpan:4},
  {id:'high',label:'高把位',minFret:5,maxFret:15,maxSpan:4},
];
const INVERSIONS=[
  {id:'root',label:'原位'},
  {id:'first',label:'第一转位'},
  {id:'second',label:'第二转位'},
];
const CASES=Object.freeze({
  guide:{id:'guide',title:'C 大三和弦 · 同音异位',chordLabel:'C 大三和弦',rootClass:0,pitches:[48,52,55]},
  transfer:{id:'transfer',title:'E♭ 大三和弦 · 保留低音',chordLabel:'E♭ 大三和弦',rootClass:3,pitches:[55,58,63]},
});
const find=id=>id==='guide'||id==='transfer'?CASES[id]:null;
const fretOK=f=>Number.isInteger(f)&&f>=0&&f<=MAX_FRET;
const noteIndexOK=i=>Number.isInteger(i)&&i>=0&&i<NOTES;
const inversionOK=v=>INVERSIONS.some(x=>x.id===v);
const windowIndex=id=>WINDOWS.findIndex(w=>w.id===id);

export function fretToMidi(string,fret){
  return OPEN.has(string)&&fretOK(fret)?OPEN.get(string)+fret:null;
}

function scoreNotes(study){
  return study.pitches.map((midi,index)=>({
    id:'n'+(index+1),index,midi,pitch:named(midi),atMs:ONSET_MS,durationMs:NOTE_MS,
  }));
}

export function getStudy(id){
  const study=find(id);
  if(!study)return null;
  return {
    id,title:study.title,chordLabel:study.chordLabel,tuning:'standard',
    notes:scoreNotes(study),strings:STRINGS.map(s=>({...s})),
    windows:WINDOWS.map(w=>({...w})),inversions:INVERSIONS.map(inv=>({...inv})),
    onsetMs:ONSET_MS,noteDurationMs:NOTE_MS,durationMs:DURATION_MS,simultaneous:true,
    openFretCountsTowardSpan:false,physicalTechniqueAssessed:false,
  };
}

export function emptyDraft(id){
  if(!find(id))return null;
  return {study:id,inversion:null,voicings:WINDOWS.map(({id:window})=>({
    window,notes:Array.from({length:NOTES},()=>({string:null,fret:null}))
  }))};
}

function readDraft(study,draft){
  const out=emptyDraft(study.id);
  if(draft?.study!==study.id)return out;
  if(inversionOK(draft.inversion))out.inversion=draft.inversion;
  if(!Array.isArray(draft.voicings)||draft.voicings.length!==WINDOWS.length)return out;
  out.voicings=out.voicings.map((voicing,i)=>{
    const source=draft.voicings[i];
    if(source?.window!==voicing.window||!Array.isArray(source.notes)||source.notes.length!==NOTES)return voicing;
    return {...voicing,notes:Array.from(source.notes,entry=>({
      string:OPEN.has(entry?.string)?entry.string:null,
      fret:fretOK(entry?.fret)?entry.fret:null,
    }))};
  });
  return out;
}

export function update(id,draft,action){
  const study=find(id);
  if(!study)return null;
  const out=readDraft(study,draft);
  const {kind,window,note,value}=action??{};
  if(kind==='inversion'){
    if(value===null||inversionOK(value))out.inversion=value;
    return out;
  }
  const group=windowIndex(window);
  if(group<0||!noteIndexOK(note))return out;
  const entry=out.voicings[group].notes[note];
  if(kind==='string'&&(value===null||OPEN.has(value)))entry.string=value;
  if(kind==='fret'&&(value===null||fretOK(value)))entry.fret=value;
  return out;
}

// Major triads only: a different octave still shares a pitch class, but
// a different lowest sounding MIDI note can genuinely change the inversion.
export function majorTriadInversion(rootClass,notes){
  if(!Number.isInteger(rootClass)||rootClass<0||rootClass>11||!Array.isArray(notes)||
    notes.length!==NOTES||!Array.from(notes).every(midiOK))return null;
  const roles=new Set(notes.map(m=>pc(m-rootClass)));
  if(roles.size!==3||![0,4,7].every(x=>roles.has(x)))return null;
  const bass=pc(Math.min(...notes)-rootClass);
  return bass===0?'root':bass===4?'first':'second';
}

function rowReport(study,voicing,w){
  const uses=new Map();
  const rows=voicing.notes.map(({string,fret},index)=>{
    const soundingMidi=fretToMidi(string,fret);
    const assigned=soundingMidi!==null;
    const expectedMidi=study.pitches[index];
    if(assigned)uses.set(string,(uses.get(string)??0)+1);
    return {
      id:'n'+(index+1),index,string,fret,assigned,expectedMidi,soundingMidi,
      soundingPitch:assigned?named(soundingMidi):null,pitchMatch:assigned&&soundingMidi===expectedMidi,
      inWindow:assigned&&fret>=w.minFret&&fret<=w.maxFret,
    };
  });
  const conflicts=STRINGS.map(({id})=>id).filter(string=>(uses.get(string)??0)>1);
  const notes=rows.map(row=>{
    const conflicting=row.assigned&&conflicts.includes(row.string);
    return {...row,conflicting,pass:row.pitchMatch&&row.inWindow&&!conflicting};
  });
  const complete=notes.every(n=>n.assigned), noDoubleString=conflicts.length===0;
  const pitchPass=complete&&notes.every(n=>n.pitchMatch);
  const windowPass=complete&&notes.every(n=>n.inWindow);
  const positions=notes.filter(n=>n.assigned&&n.fret>0).map(n=>n.fret);
  const span=positions.length?Math.max(...positions)-Math.min(...positions):notes.some(n=>n.assigned)?0:null;
  const spanPass=complete&&span!==null&&span<=w.maxSpan;
  const heard=noDoubleString?notes.filter(n=>n.assigned).map(n=>n.soundingMidi):[];
  return {
    window:w.id,notes,conflicts,complete,noDoubleString,pitchPass,windowPass,span,spanPass,maxSpan:w.maxSpan,
    bassMidi:heard.length?Math.min(...heard):null,renderedInversion:majorTriadInversion(study.rootClass,heard),
    pass:complete&&pitchPass&&windowPass&&noDoubleString&&spanPass
  };
}

export function grade(id,draft){
  const study=find(id);
  if(!study)return null;
  const value=readDraft(study,draft);
  const voicings=value.voicings.map((v,i)=>rowReport(study,v,WINDOWS[i]));
  const expectedInversion=majorTriadInversion(study.rootClass,study.pitches);
  const inversionPass=value.inversion===expectedInversion;
  const complete=value.inversion!==null&&voicings.every(v=>v.complete);
  return {
    id,complete,pass:complete&&inversionPass&&voicings.every(v=>v.pass),voicings,
    voicingPass:voicings.every(v=>v.pass),inversion:value.inversion,inversionPass,expectedInversion,
    targetBassMidi:Math.min(...study.pitches),
  };
}

export function auditionPlan(id,mode='fixed',draft=null){
  const study=find(id), group=windowIndex(mode);
  if(!study||(mode!=='fixed'&&group<0))return null;
  if(mode==='fixed')return {
    id,mode,durationMs:DURATION_MS,conflicts:[],
    events:scoreNotes(study).map(({id,midi,atMs,durationMs})=>({
      id,voice:'reference',midi,string:null,fret:null,atMs,durationMs
    })),
  };
  const v=readDraft(study,draft).voicings[group], r=rowReport(study,v,WINDOWS[group]);
  return {
    id,mode,durationMs:DURATION_MS,conflicts:r.conflicts,
    // Preserve each valid coordinate's true pitch even if wrong for the
    // score/window. Block the whole take if simultaneous string use is impossible.
    events:r.conflicts.length?[]:r.notes.filter(n=>n.assigned).map(n=>({
      id:n.id,voice:'guitar',midi:n.soundingMidi,string:n.string,fret:n.fret,atMs:ONSET_MS,durationMs:NOTE_MS
    })),
  };
}
