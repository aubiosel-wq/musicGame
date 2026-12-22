// Fictional same-player rehearsal: oboe at concert pitch; F English horn
// sounds one perfect fifth below its written part. All clocks are ideal
// 48 kHz frames, not recommendations for a real doubling player's timing.
export const REED_HORN_RATE=48000;
const letters='CDEFGAB',semitones=[0,2,4,5,7,9,11],accidentals=['𝄫','♭','','♯','𝄪'];
const fifth=7;
const freeze=x=>{
  if(x&&typeof x==='object'&&!Object.isFrozen(x)){
    for(const value of Object.values(x))freeze(value);
    Object.freeze(x);
  }
  return x;
};
const basis=(letter,octave)=>(octave+1)*12+semitones[letters.indexOf(letter)];
function pitch(letter,accidental,octave){
  return {letter,accidental,octave,label:letter+accidentals[accidental+2]+octave,
    midi:basis(letter,octave)+accidental};
}
const choice=(id,letter,accidental,octave)=>({id,...pitch(letter,accidental,octave)});
function makeCase(id,title,oboe,concert,exchangeFrames,starts,notes,frames){
  const slotIds=['early','start','latest','late'];
  return {id,title,oboe,concert,gap:{start:oboe.end,end:concert.start},exchangeFrames,notes,frames,
    slots:starts.map((start,i)=>({id:slotIds[i],label:(start/REED_HORN_RATE).toFixed(3)+' 秒起',start}))};
}
export const REED_HORN_CASES=freeze({
  guide:makeCase('guide','引导 · 同一支旋律，换一支管',
    {...pitch('A',0,4),start:4800,end:48000},
    {...pitch('C',0,5),start:96000,end:120000},
    36000,[36000,48000,60000,72000],[
      choice('c5','C',0,5),choice('f-double-sharp5','F',2,5),choice('g5','G',0,5),choice('g4','G',0,4),
    ],124800),
  transfer:makeCase('transfer','迁移 · 换一段旋律和等待窗',
    {...pitch('E',0,4),start:4800,end:38400},
    {...pitch('F',1,4),start:76800,end:105600},
    28800,[28800,38400,48000,57600],[
      choice('c-sharp4','C',1,4),choice('c-sharp5','C',1,5),choice('f-sharp4','F',1,4),choice('d-flat5','D',-1,5),
    ],110400),
});
function resolve(work){
  const c=typeof work==='string'&&Object.hasOwn(REED_HORN_CASES,work)?REED_HORN_CASES[work]:work;
  if(c!==REED_HORN_CASES.guide&&c!==REED_HORN_CASES.transfer)throw new RangeError('Unknown double-reed handoff case');
  return c;
}
export const blankReedHornDraft=()=>({note:null,slot:null});
const noteOf=(c,draft)=>c.notes.find(n=>n.id===draft?.note);
const slotOf=(c,draft)=>c.slots.find(s=>s.id===draft?.slot);
export function writeReedHornDraft(work,draft,field,id){
  const c=resolve(work),valid={note:noteOf(c,draft)?.id??null,slot:slotOf(c,draft)?.id??null};
  if(field!=='note'&&field!=='slot')return valid;
  const options=field==='note'?c.notes:c.slots;
  return id===null||options.some(option=>option.id===id)?{...valid,[field]:id}:valid;
}
function fifthAbove(concert){
  const degree=letters.indexOf(concert.letter)+4;
  const letter=letters[degree%7],octave=concert.octave+Math.floor(degree/7);
  return pitch(letter,concert.midi+fifth-basis(letter,octave),octave);
}
export function gradeReedHornDraft(work,draft){
  const c=resolve(work),note=noteOf(c,draft),slot=slotOf(c,draft);
  const target=fifthAbove(c.concert);
  const actualMidi=note?note.midi-fifth:null;
  const exchangeSpan=slot?{start:slot.start,end:slot.start+c.exchangeFrames}:null;
  const written=!!note&&note.letter===target.letter&&note.accidental===target.accidental&&note.octave===target.octave;
  const sounding=actualMidi===c.concert.midi;
  // A complete modeled exchange can touch either edge of the half-open rest
  // interval, but must never extend into either note played by this person.
  const exchange=!!exchangeSpan&&exchangeSpan.start>=c.gap.start&&exchangeSpan.end<=c.gap.end;
  return {written,sounding,exchange,accepted:written&&sounding&&exchange,complete:!!note&&!!slot,actualMidi,exchangeSpan};
}
export function reedHornAudioPlan(work,draft,kind='draft'){
  const c=resolve(work);
  if(kind!=='reference'&&kind!=='draft')throw new RangeError('Unknown handoff listening view');
  const notes=[{instrument:'oboe',midi:c.oboe.midi,start:c.oboe.start,end:c.oboe.end}];
  const note=noteOf(c,draft),second=kind==='reference'?c.concert.midi:note?note.midi-fifth:null;
  if(second!==null)notes.push({instrument:'english-horn',midi:second,start:c.concert.start,end:c.concert.end});
  // The switch span is a rehearsal-planning answer, not an oscillator event.
  // It neither fills the rest nor shifts/rescues an already locked entrance.
  return {rate:REED_HORN_RATE,frames:c.frames,notes};
}
