export const LETTERS=['C','D','E','F','G','A','B'];
const BASE=[0,2,4,5,7,9,11], SHARPS=['F','C','G','D','A','E','B'], FLATS=['B','E','A','D','G','C','F'];
const keyed=(tonic,sign)=>{
  const table=Object.fromEntries(LETTERS.map(l=>[l,0]));
  (sign>=0?SHARPS:FLATS).slice(0,Math.abs(sign)).forEach(l=>table[l]=Math.sign(sign));
  return {tonic,sign,table};
};
export const KEYS={
  C:keyed('C',0),D:keyed('D',2),Eb:keyed('E♭',-3),Bb:keyed('B♭',-2),
  Gb:keyed('G♭',-6),Ab:keyed('A♭',-4),B:keyed('B',5),Cs:keyed('C♯',7),
  Db:keyed('D♭',-5),A:keyed('A',3),F:keyed('F',-1),Fs:keyed('F♯',6),G:keyed('G',1),
};
export const PARTS={clarinet:{name:'B♭ 单簧管',steps:1,semitones:2,interval:'大二度'},
  horn:{name:'F 圆号',steps:4,semitones:7,interval:'纯五度'}};
export const ACCIDENTALS=['𝄫','♭','♮','♯','𝄪'];
const note=(letter,alt,octave)=>({letter,alt,octave});
const phrases=(slots)=>slots.map(([at,dur,letter,alt,octave])=>({at,dur,pitch:note(letter,alt,octave)}));
export const TRIALS=[
  {id:'coach',title:'升降号的第一份分谱',part:'clarinet',concert:'C',written:'D',pace:.56,
    notes:phrases([[0,1,'C',0,4],[1,1,'E',0,4],[2,.5,'F',1,4],[2.5,.5,'F',0,4],[3,1,'B',0,4],[4,1,'C',0,4]])},
  {id:'horn',title:'圆号的临时还原',part:'horn',concert:'Eb',written:'Bb',pace:.60,
    notes:phrases([[0,1,'E',-1,4],[1,.5,'E',0,4],[1.5,.5,'E',-1,4],[2,1,'A',-1,4],[3,1,'G',0,4],[4,1,'C',0,5]])},
  {id:'flats',title:'降号接力',part:'clarinet',concert:'Gb',written:'Ab',pace:.54,
    notes:phrases([[0,1,'G',-1,4],[1,1,'A',-1,4],[2,1,'B',-1,4],[3,1,'C',-1,5],[4,1,'D',-1,5],[5,1,'E',-1,5]])},
  {id:'double',title:'重升号与八度边界',part:'clarinet',concert:'B',written:'Cs',pace:.52,
    notes:phrases([[0,1,'B',0,4],[1,.5,'E',1,4],[1.5,.5,'E',0,4],[2,1,'A',1,4],[3,1,'F',1,4],[4,1,'D',1,5]])},
];
export const hz=n=>440*2**((n-69)/12);
export function diatonic(p){return p.octave*7+LETTERS.indexOf(p.letter);}
export function naturalAt(d){return note(LETTERS[((d%7)+7)%7],0,Math.floor(d/7));}
export function midi(p){
  if(!p||!LETTERS.includes(p.letter)||!Number.isInteger(p.octave)||!Number.isInteger(p.alt)||Math.abs(p.alt)>2)return null;
  return (p.octave+1)*12+BASE[LETTERS.indexOf(p.letter)]+p.alt;
}
export function spell(p){
  return p? p.letter+(p.alt===0?'':ACCIDENTALS[p.alt+2])+p.octave:'—';
}
export const keyText=id=>KEYS[id]?KEYS[id].tonic+' 大调':'未选调号';
export function transpose(p,part){
  const direction=PARTS[part],target=naturalAt(diatonic(p)+direction.steps);
  target.alt=midi(p)+direction.semitones-midi(target);
  return target;
}
export const solution=t=>t.notes.map(n=>transpose(n.pitch,t.part));
export function signature(id){
  const n=KEYS[id]?.sign??0;
  return (n>=0?SHARPS:FLATS).slice(0,Math.abs(n)).map(letter=>({letter,alt:Math.sign(n)}));
}
export function toWrittenInput(letter,octave,selected,key){
  const alt=selected==='key'?KEYS[key]?.table[letter]??0:Number(selected);
  const p=note(letter,alt,Number(octave));
  return midi(p)===null||p.octave<4||p.octave>5?null:p;
}
export function marksFor(events,key){
  const last=new Map();let measure=null;
  return events.map(({at,pitch})=>{
    const bar=Math.floor(at/4);
    if(bar!==measure){last.clear();measure=bar;}
    if(!pitch)return null;
    const pos=diatonic(pitch),prev=last.get(pos)??KEYS[key]?.table[pitch.letter]??0;
    last.set(pos,pitch.alt);
    return pitch.alt===prev?null:ACCIDENTALS[pitch.alt+2];
  });
}
export function assess(t,attempt,key){
  const expected=solution(t);
  const cells=expected.map((p,i)=>{
    const act=attempt[i]??null;
    return {expected:p,actual:act,sound:midi(act)===midi(p),spelling:!!act&&p.letter===act.letter&&p.alt===act.alt&&p.octave===act.octave};
  });
  const sound=cells.filter(c=>c.sound).length,spelling=cells.filter(c=>c.spelling).length,keyCorrect=key===t.written;
  return {sound,spelling,keyCorrect,cells,passed:sound===cells.length&&spelling===cells.length&&keyCorrect};
}
export function audioTake(t,attempt=null){
  return t.notes.map(({pitch,at,dur},i)=>{
    const entered=attempt?midi(attempt[i]):midi(pitch);
    const sounding=entered==null?null:entered-(attempt?PARTS[t.part].semitones:0);
    return {at:at*t.pace,dur:dur*t.pace,sounding,hz:sounding==null?null:hz(sounding)};
  });
}
