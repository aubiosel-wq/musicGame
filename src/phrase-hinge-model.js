// Owned analysis of two original tonal miniatures, not a universal
// rule that every tonic onset starts a new phrase.
export const PHRASE_HINGE_RATE = 48000;
export const PHRASE_HINGE_CHOICES = Object.freeze({
  relation: Object.freeze(['shared', 'support-only']),
});
const fields=Object.freeze(['cadence','theme','relation']);
const tracks=Object.freeze(['melody','bass','accompaniment']);
const pitchNames=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
function pitch(midi) {
  return pitchNames[midi%12]+(Math.floor(midi/12)-1);
}
function chord(name,bass,first,tail=[]) {
  return {name,bass,first,tail};
}
const C=chord('C',48,[55,64],[64]);
const G7=chord('G7',43,[53,62]);
const G=chord('G',43,[59,62],[62]);
const D=chord('D',50,[57,66]);
const D7=chord('D7',50,[57,60]);
const answers=new Map();
function makeScore(id,label,key,pulseFrames,lead,harmonies,ostinatoAt,cadence,theme) {
  const events=[];
  const slots=lead.map((midi,index)=>{
    const at=index*pulseFrames,h=harmonies[index],pattern=index>=ostinatoAt;
    function emit(track, notes, offset, length, segment) {
      for(const [n,p] of notes.entries()){
        events.push(Object.freeze({
          id:track+'-'+index+'-'+segment+'-'+n,track,index,midi:p,
          start:at+offset,end:at+offset+length,
        }));
      }
    }
    if(midi!==null)emit('melody',[midi],0,pulseFrames*7/8,'head');
    emit('bass',[h.bass],0,pulseFrames*7/8,'head');
    emit('accompaniment',h.first,0,pulseFrames*(pattern?3/8:3/4),'head');
    if(pattern)emit('accompaniment',h.tail,pulseFrames/2,pulseFrames/4,'tail');
    const accompaniment=h.first.map(pitch).join(' + ')+(pattern&&h.tail.length?' · '+h.tail.map(pitch).join(' + '):'');
    return Object.freeze({index,melody:midi===null?null:pitch(midi),bass:pitch(h.bass),harmony:h.name,accompaniment});
  });
  const relation=cadence===theme?'shared':'support-only';
  answers.set(id,Object.freeze({cadence,theme,relation}));
  return Object.freeze({
    id,label,key,pulseFrames,frames:slots.length*pulseFrames,
    cell:Object.freeze(lead.slice(0,3).map(pitch)),
    slots:Object.freeze(slots),
    events:Object.freeze(events),
  });
}

export const PHRASE_HINGE_CASES=Object.freeze([
  makeScore('guide','引导 · 两句交接','C 大调',9600,
    [72,74,76,71,72,74,76,72],
    [C,C,C,G7,C,C,C,C],4,4,4),
  makeScore('transfer','迁移 · 重访同音','G 大调',10800,
    [67,69,71,74,66,67,null,67,69,71],
    [G,G,G,D,D7,G,G,G,G,G],5,5,7),
]);
const byId=new Map(PHRASE_HINGE_CASES.map(score=>[score.id,score]));
function readScore(input) {
  const score=byId.get(typeof input==='string'?input:input?.id);
  if(!score)throw new RangeError('Unknown phrase-hinge score');
  return score;
}

export function blankPhraseHingeDraft() {
  return {cadence:null,theme:null,relation:null};
}
const typed=(field,value)=>field==='relation'?PHRASE_HINGE_CHOICES.relation.includes(value):
  Number.isSafeInteger(value)&&value>=0&&value<=15;
function accepted(score,field,value) {
  return typed(field,value)&&(field==='relation'||value<score.slots.length);
}
export function setPhraseHingeChoice(draft,field,value) {
  if(!fields.includes(field)||(value!==null&&!typed(field,value))||draft?.[field]===value)return draft;
  return {...blankPhraseHingeDraft(),...draft,[field]:value};
}
export function gradePhraseHinge(input,draft) {
  const score=readScore(input), rubric=answers.get(score.id);
  const selected=Object.fromEntries(fields.map(field=>[field,accepted(score,field,draft?.[field])?draft[field]:null]));
  const complete=fields.every(field=>selected[field]!==null);
  const cadence=selected.cadence===rubric.cadence;
  const theme=selected.theme===rubric.theme;
  const relation=selected.relation===rubric.relation;
  return {cadence,theme,relation,complete,passed:complete&&cadence&&theme&&relation};
}
export function planPhraseHinge(input,draft,mode='source') {
  const score=readScore(input);
  if(!['source','draft'].includes(mode))throw new RangeError('Unknown phrase-hinge audition mode');
  const marks=mode==='draft'?Object.fromEntries(fields.map(field=>[
    field,accepted(score,field,draft?.[field])?draft[field]:null,
  ])):null;
  return {
    rate:PHRASE_HINGE_RATE,frames:score.frames,
    // These marks explain the listener's annotations. Audio uses only events.
    marks,
    scoreId:score.id,
    events:score.events,
  };
}
export function isPhraseHingeTrack(track) { return tracks.includes(track); }
