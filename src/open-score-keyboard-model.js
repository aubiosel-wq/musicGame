// Two short, original reductions; the one-octave span is this exercise's
// convention, not a claim about any pianist's comfortable reach.
const CLEF_BASE = Object.freeze({treble:37, alto:31, tenor:29, bass:25});
const LETTER = ['C','D','E','F','G','A','B'];
const SEMITONE = [0,2,4,5,7,9,11];
const EDITABLE = ['inner','double'];
const HANDS = ['left','right','omit'];
const voice = (id,label,clef,fixedHand=null,optional=false) => ({id,label,clef,fixedHand,optional});
const VOICES = [
  voice('soprano','高声部','treble','right'),
  voice('inner','骨架内声','alto'),
  voice('double','八度重叠声部','tenor',null,true),
  voice('bass','根音低声部','bass','left'),
];

// step=0 is the bottom line, and each following line or space is +1.
export function openScorePitch(clef,step,accidental=0) {
  if(!Object.hasOwn(CLEF_BASE,clef)||!Number.isInteger(step)||step< -12||step>20||
    ![-1,0,1].includes(accidental))return null;
  const diatonic=CLEF_BASE[clef]+step, letter=diatonic%7, octave=Math.floor(diatonic/7)-1;
  return {midi:(octave+1)*12+SEMITONE[letter]+accidental,
    name:LETTER[letter]+(accidental===1?'♯':accidental===-1?'♭':'')+octave};
}

function sourceSlice(id,label,start,notations) {
  const voices=VOICES.map((part,i)=>{
    const [step,accidental=0,hold=false]=notations[i];
    const {midi,name}=openScorePitch(part.clef,step,accidental);
    const pitchChoices=part.fixedHand?[]:[midi-12,midi,midi+12,midi+1];
    return Object.freeze({...part,step,accidental,hold,midi,name,pitchChoices:Object.freeze(pitchChoices)});
  });
  return Object.freeze({id,label,start,end:start+1,voices:Object.freeze(voices)});
}

function scoreCase(id,title,description,beatMs,slices){
  return Object.freeze({id,title,description,beatMs,maxSpan:12,slices:Object.freeze(slices)});
}
export const OPEN_SCORE_CASES = Object.freeze([
  scoreCase('guide','引导 · 跨拍保留高声','读出中音谱号和次中音谱号的真正八度；高声的 G 跨拍连续。',480,[
    sourceSlice('one','第一拍',0,[[2],[6],[6],[3]]),
    sourceSlice('two','第二拍',1,[[2,0,true],[3],[3],[0]]),
  ]),
  scoreCase('transfer','迁移 · 把内声换手','新谱中有升记号；分手时照顾固定的高声和根音低声。',600,[
    sourceSlice('one','第一拍',0,[[3],[7,1],[7],[4]]),
    sourceSlice('two','第二拍',1,[[4],[1,1],[8],[5]]),
  ]),
]);

const blankVoice=()=>({midi:null,hand:null});
export function blankOpenScoreDraft(score) {
  return Object.fromEntries(score.slices.map(({id})=>[id,{inner:blankVoice(),double:blankVoice()}]));
}
const draftCell=(draft,sliceId,voiceId)=>draft?.[sliceId]?.[voiceId];
const checkMidi=(voice,midi)=>Number.isInteger(midi)&&voice.pitchChoices.includes(midi);
export function setOpenScoreChoice(score,draft,sliceId,voiceId,field,value){
  if(!EDITABLE.includes(voiceId)||!['midi','hand'].includes(field))return draft;
  const part=score.slices.find(s=>s.id===sliceId)?.voices.find(v=>v.id===voiceId);
  if(!part)return draft;
  if(value!==null&&(field==='midi'?!checkMidi(part,value):!HANDS.includes(value)))return draft;
  const old=draftCell(draft,sliceId,voiceId);
  if(old?.[field]===value)return draft;
  return {...draft,[sliceId]:{...draft?.[sliceId],[voiceId]:{...blankVoice(),...old,[field]:value}}};
}

function writtenChoice(part,draft,sliceId){
  if(part.fixedHand)return {midi:part.midi,hand:part.fixedHand};
  const row=draftCell(draft,sliceId,part.id);
  return {midi:checkMidi(part,row?.midi)?row.midi:null,
    hand:HANDS.includes(row?.hand)?row.hand:null};
}

function extent(choices,hand){
  const pitches=choices.filter(x=>x.hand===hand&&x.midi!==null).map(x=>x.midi);
  const min=Math.min(...pitches),max=Math.max(...pitches);
  return [min,max,max-min];
}

function gradeSlice(score,slice,draft){
  const choices=slice.voices.map(part=>({part,...writtenChoice(part,draft,slice.id)}));
  const complete=choices.every(x=>x.midi!==null&&x.hand!==null);
  const reading=choices.every(x=>x.midi===x.part.midi);
  const preservation=choices.every(({part,midi,hand})=>hand==='omit'?part.optional:
    hand!==null&&midi!==null&&(midi-part.midi)%12===0);
  const placed=choices.every(x=>x.hand==='omit'||(x.midi!==null&&x.hand!==null));
  const [leftMin,leftMax,leftSpan]=extent(choices,'left');
  const [rightMin,rightMax,rightSpan]=extent(choices,'right');
  const reach=placed&&leftSpan<=score.maxSpan&&rightSpan<=score.maxSpan;
  return {id:slice.id,reading,preservation,reach,complete,leftSpan,rightSpan,leftMin,leftMax,rightMin,rightMax};
}

export function gradeOpenScore(score,draft){
  const slices=score.slices.map(slice=>gradeSlice(score,slice,draft));
  const flags=Object.fromEntries(['reading','preservation','reach','complete'].map(k=>[k,slices.every(s=>s[k])]));
  return {...flags,passed:flags.complete&&flags.reading&&flags.preservation&&flags.reach,slices};
}

export function planOpenScore(score,draft,mode='draft'){
  if(mode!=='source'&&mode!=='draft')throw new TypeError('Unknown open-score audition');
  // Millisecond boundaries are integers in these cases. Extend a tied note
  // only if the same source voice/pitch is still sounding at that boundary.
  const ms=beat=>beat*score.beatMs, byVoice=new Map(), events=[];
  for(const slice of score.slices)for(const part of slice.voices){
    const {midi,hand}=mode==='source'?{midi:part.midi,hand:null}:writtenChoice(part,draft,slice.id);
    if(midi===null||hand==='omit'||(mode==='draft'&&hand===null)){
      byVoice.delete(part.id);
      continue;
    }
    const prior=byVoice.get(part.id),start=ms(slice.start),end=ms(slice.end);
    if(part.hold&&prior?.midi===midi&&prior.end===start){prior.end=end;continue;}
    const note={voice:part.id,midi,hand,start,end};
    byVoice.set(part.id,note);events.push(note);
  }
  const last=score.slices.at(-1);
  return {duration:ms(last.end)/1000,notes:events.map(({voice,midi,hand,start,end})=>
    ({voice,midi,hand,second:start/1000,length:(end-start)/1000,frequency:440*2**((midi-69)/12)}))};
}
