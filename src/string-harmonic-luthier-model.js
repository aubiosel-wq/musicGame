// Original classroom score, fixed A4=440, ideal perfectly flexible string.
// Physics: UNSW Music Acoustics, Strings, standing waves and harmonics:
// https://phys.unsw.edu.au/jw/strings.html
// Natural open-string vs stopped/artificial context: Vienna Symphonic Library Academy
// https://www.vsl.co.at/academy/strings/violin/  https://www.vsl.co.at/academy/strings/viola
// Base/touching/sounding pitch are distinct representations (MusicXML 4.0):
// https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/harmonic/
// No imported scores, audio, measurements, calibrated device/ears, or physical technique grade.
const freeze=value=>{
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  Object.values(value).forEach(freeze);Object.freeze(value);
 }
 return value;
};
const NAMES=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
export const noteName=midi=>Number.isInteger(midi)&&midi>=0&&midi<=127?NAMES[midi%12]+(Math.floor(midi/12)-1):'—';
export const pitchHz=midi=>440*2**((midi-69)/12);
const nearestMidi=hz=>Math.round(69+12*Math.log2(hz/440));
const cents=(ratio)=>1200*Math.log2(ratio);
const toPart=(p,q)=>p===0?q:toPart(q%p,p);
export const TOLERANCE_CENTS=3;
const fromNut=(id,num,den)=>({id,label:id,num,den,x:num/den});
export const DETENTS=freeze([
 fromNut('0',0,1),fromNut('1/4',1,4),fromNut('1/3',1,3),fromNut('1/2',1,2),
 fromNut('2/4',2,4),fromNut('2/3',2,3),fromNut('3/4',3,4)
]);
export const METHODS=freeze([{id:'touch',label:'轻触空弦泛音'},{id:'stop',label:'按实／空弦对照'}]);
const detents=new Map(DETENTS.map(p=>[p.id,p]));
const methodIds=new Set(METHODS.map(m=>m.id));
const LABELS=['IV','III','II','I'];
const makeStrings=pitches=>pitches.map((midi,order)=>({id:LABELS[order],midi,note:noteName(midi),order,baseHz:pitchHz(midi)}));
export const STRINGS=freeze({violin:makeStrings([55,62,69,76]),viola:makeStrings([48,55,62,69])});
function scoreCase(id,title,key,instrument,instrumentLabel,bpm,num,barCount,printed,accompaniment){
 const beats=num*barCount,seconds=beats*60/bpm,meter={num,den:4};
 const bars=Array.from({length:barCount},(_,i)=>({id:i+1,start:i*num,end:(i+1)*num,meter}));
 const locate=at=>({bar:Math.floor(at/num)+1,beat:at%num+1});
 const notes=printed.map(([at,duration,midi],i)=>({
  id:'n'+(i+1),...locate(at),at,duration,midi,note:noteName(midi),rest:false,pitchKind:'sounding'
 }));
 const score=[];
 let cursor=0,restId=0;
 function gap(a,b){
  while(a<b){
   const end=Math.min(b,(Math.floor(a/num)+1)*num);
   score.push({id:'rest-'+(++restId),...locate(a),at:a,duration:end-a,midi:null,note:'休止',rest:true,pitchKind:null});
   a=end;
  }
 }
 for(const n of notes){gap(cursor,n.at);score.push(n);cursor=n.at+n.duration;}
 gap(cursor,beats);
 return freeze({id,title,key,instrument,instrumentLabel,bpm,meter,barBeats:num,beats,seconds,bars,
  slots:notes,score,strings:STRINGS[instrument],detents:DETENTS,methods:METHODS,toleranceCents:TOLERANCE_CENTS,origin:'nut',
  accompaniment:accompaniment.map(([at,duration,midi],i)=>({id:'support-'+(i+1),...locate(at),at,duration,midi,note:noteName(midi)}))
 });
}
export const CASES=freeze({
 guide:scoreCase('guide','小提琴 · 同音的两条弦','D大调','violin','小提琴',96,4,2,
  [[0,1.5,81],[2,1,86],[3,1,88],[4,1,74],[5,2,81],[7,1,86]],
  [[0,1.5,50],[2,1,57],[3,1,57],[4,2,50],[6,1,54],[7,1,50]]),
 transfer:scoreCase('transfer','中提琴 · 换弦换拍','G大调','viola','中提琴',80,3,3,
  [[0,1.5,74],[2,1,67],[3,1.5,81],[5,1,72],[6,1,67],[7,1.5,74]],
  [[0,1,55],[1.5,1.5,55],[3,2,62],[5,1,48],[6,1,55],[7,1.5,50]])
});
function resolve(c){
 if(c==='guide'||c===CASES.guide)return CASES.guide;
 if(c==='transfer'||c===CASES.transfer)return CASES.transfer;
 throw new TypeError('Unknown original string-harmonics score');
}
export const publicMeta=c=>resolve(c);
const getString=(c,id)=>c.strings.find(s=>s.id===id);
// x is the nut→bridge fraction. Open standing-wave modes sin(n*pi*x)
// vanish at x=p/q iff n*p is divisible by q; the smallest positive such n
// is the reduced denominator. At x=0 touching an existing fixed end is
// not an induced harmonic. A firm stop instead keeps length L*(1-x).
export function stringTone(c,string,detent,method){
 const source=resolve(c),s=getString(source,string),p=detents.get(detent);
 if(!s||!p||!methodIds.has(method))return null;
 const divisor=toPart(p.num,p.den),n=p.den/divisor,baseHz=s.baseHz,stoppedHz=baseHz*(p.den/(p.den-p.num));
 const node={num:p.num/divisor,den:n,x:p.x};
 if(method==='touch'&&p.num===0)return freeze({ok:false,reason:'endpoint',string,detent,method,baseHz,node,
  partial:null,multiplier:null,hz:null,midi:null,note:null,touchingHz:stoppedHz});
 const partial=method==='touch'?n:null;
 const multiplier=method==='touch'?n:(p.den/(p.den-p.num));
 const hz=baseHz*multiplier,midi=nearestMidi(hz);
 return freeze({ok:true,reason:null,string,detent,method,baseHz,node,partial,multiplier,hz,midi,
  note:noteName(midi),touchingHz:stoppedHz});
}
export const newDraft=c=>freeze({caseId:resolve(c).id,rows:[]});
function sanitizeRow(c,row){
 if(!row||!c.slots.some(n=>n.id===row.slot)||!getString(c,row.string)||
  !detents.has(row.detent)||!methodIds.has(row.method))return null;
 const {slot,string,detent,method}=row;
 return {slot,string,detent,method};
}
// One authored decision per fixed onset. Incoming Hz, labels, durations and claims
// are deliberately not accepted/forwarded. Native and projected input have one path.
export function put(c,draft,action){
 const source=resolve(c),row=sanitizeRow(source,action);
 if(!row)return draft?.caseId===source.id?draft:newDraft(source);
 const rows=sourceRows(source,draft).rows;
 rows.set(row.slot,row);
 return freeze({caseId:source.id,rows:source.slots.flatMap(n=>rows.has(n.id)?[rows.get(n.id)]:[])});
}
export function clear(c,draft,slot){
 const source=resolve(c);
 if(slot==null)return newDraft(source);
 const rows=sourceRows(source,draft).rows;
 rows.delete(slot);
 return freeze({caseId:source.id,rows:source.slots.flatMap(n=>rows.has(n.id)?[rows.get(n.id)]:[])});
}
function sourceRows(source,draft){
 const rows=new Map(),faults=[];
 if(draft==null)return {rows,faults};
 if(draft.caseId!==source.id||!Array.isArray(draft.rows)||draft.rows.length>source.slots.length*2){
  faults.push({code:'invalid-draft',slot:null});return {rows,faults};
 }
 const seen=new Set();
 for(const incoming of draft.rows){
  const row=sanitizeRow(source,incoming);
  if(!row){faults.push({code:'invalid-row',slot:null});continue;}
  if(seen.has(row.slot)){
   faults.push({code:'duplicate-slot',slot:row.slot});rows.delete(row.slot);continue;
  }
  seen.add(row.slot);rows.set(row.slot,row);
 }
 return {rows,faults};
}
export function grade(c,draft){
 const source=resolve(c),authored=sourceRows(source,draft),issues=[...authored.faults];
 const results=source.slots.map(n=>{
  const row=authored.rows.get(n.id);
  const tone=row?stringTone(source,row.string,row.detent,row.method):null;
  const targetHz=pitchHz(n.midi),delta=tone?.ok?cents(tone.hz/targetHz):null;
  const pitch=delta!==null&&Math.abs(delta)<=TOLERANCE_CENTS+1e-9;
  const method=Boolean(tone?.ok&&row.method==='touch');
  const noteIssues=!row?['missing-slot']:(tone?.ok?
   [...(pitch?[]:['wrong-pitch']),...(method?[]:['wrong-method'])]:
   ['not-an-interior-node']);
  for(const code of noteIssues)issues.push({code,slot:n.id,bar:n.bar,beat:n.beat});
  return {slot:n.id,bar:n.bar,beat:n.beat,authored:row??null,tone,targetMidi:n.midi,targetHz,deltaCents:delta,
   pitch,method,pass:pitch&&method};
 });
 const checks={complete:authored.rows.size===source.slots.length,integrity:!authored.faults.length,
  pitch:results.every(n=>n.pitch),method:results.every(n=>n.method)};
 return freeze({pass:Object.values(checks).every(Boolean),checks,results,issues});
}
const referenceEvent=(c,score,stem,hz,method,midi)=>({
 id:score.id,stem,start:score.at*60/c.bpm,end:(score.at+score.duration)*60/c.bpm,
 hz,midi,targetMidi:score.midi,method,gain:stem==='lead'?.16:.05
});
// Only the fixed source knows note times and accompaniment. The score-only guide
// and comparison are centred target pitches; they do not encode string/position.
// A draft sounds its actual authored octave, including a wrong but playable one.
export function auditionPlan(c,draft=null,{mode='reference',stem='both'}={}){
 const source=resolve(c);
 if(!['reference','draft'].includes(mode)||!['both','lead','accompaniment'].includes(stem))
  throw new TypeError('Unknown string harmonics audition');
 const events=[],rows=mode==='draft'?sourceRows(source,draft).rows:null;
 if(stem!=='lead')for(const n of source.accompaniment){
  events.push(referenceEvent(source,n,'accompaniment',pitchHz(n.midi),'support',n.midi));
 }
 if(stem!=='accompaniment')for(const n of source.slots){
  if(mode==='reference'){events.push(referenceEvent(source,n,'lead',pitchHz(n.midi),'reference',n.midi));continue;}
  const row=rows.get(n.id),tone=row?stringTone(source,row.string,row.detent,row.method):null;
  if(tone?.ok)events.push(referenceEvent(source,n,'lead',tone.hz,tone.method,tone.midi));
 }
 events.sort((a,b)=>a.start-b.start||Number(a.stem==='accompaniment')-Number(b.stem==='accompaniment'));
 return freeze({seconds:source.seconds,mode,stem,events});
}
