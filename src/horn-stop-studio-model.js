// Fixed middle-register F-side worksheet. This is a nominal-pitch model,
// not an acoustic instrument simulation or a list of physical fingerings.
export const AXES=Object.freeze(['hand','finger','prediction']);
const OFFSETS=Object.freeze({open:0,half:-1,full:1});
const FINGERS=Object.freeze({lower:-1,written:0,higher:1});
const RELATION=Object.freeze({below:'低于参考音',match:'与参考音同高',above:'高于参考音'});
const REFERENCE_AMP=.16, INSTRUMENT_AMP=.145;
const freeze=value=>{
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  for(const child of Object.values(value))freeze(child);
  Object.freeze(value);
 }
 return value;
};
const tone=(midi,note)=>({midi,note});
const cases=freeze([
 {
  id:'guide',title:'引导工单 · 谱面 G4',key:'F 圆号 · 中音区',
  task:'谱面上的 G4 标有「+」，需要完全手塞的音色，并与乐队参考实音 C4 对齐。先摆手位、再预置指法对应的开音，最后判断收到的实音。',
  written:tone(67,'G4'),concert:tone(60,'C4'),requiredHand:'full',
  fingerNotes:['F♯4','G4','A♭4'],concertNotes:['B♭3','B3','C4','D♭4','D4'],
  time:{reference:[80,720],instrument:[1000,1640],durationMs:1760},
 },
 {
  id:'transfer',title:'迁移工单 · 谱面 C5',key:'F 圆号 · 中音区',
  task:'换到谱面 C5，这次标记「écho（回声）」。按本课约定保留回声式的半手塞音色，与乐队参考实音 F4 对齐；不要沿用上一张工单的补偿方向。',
  written:tone(72,'C5'),concert:tone(65,'F4'),requiredHand:'half',
  fingerNotes:['B4','C5','D♭5'],concertNotes:['E♭4','E4','F4','G♭4','G4'],
  time:{reference:[80,800],instrument:[1120,1840],durationMs:1960},
 },
]);
const HAND_LABEL={open:'常规开音',half:'半手塞（回声音）',full:'完全手塞'};
const opt=(id,label)=>({id,label});
const choices=c=>({
 hand:Object.keys(OFFSETS).map(id=>opt(id,HAND_LABEL[id])),
 finger:Object.keys(FINGERS).map((id,i)=>opt(id,['比谱面低半音 · ','与谱面同音 · ','比谱面高半音 · '][i]+c.fingerNotes[i])),
 prediction:Object.keys(RELATION).map(id=>opt(id,RELATION[id])),
});
export const CASES=freeze(cases.map(c=>({id:c.id,title:c.title,key:c.key,task:c.task,
 written:c.written,concert:c.concert,choices:choices(c)})));
export const getCase=id=>CASES.find(c=>c.id===id)??null;
export const emptyDraft=()=>({hand:null,finger:null,prediction:null});
const checked=(id,draft,complete)=>{
 const c=cases.find(row=>row.id===id);
 if(!c||!draft||typeof draft!=='object'||Array.isArray(draft)||
  Object.keys(draft).length!==AXES.length||!AXES.every(k=>Object.hasOwn(draft,k))||
  typeof draft.hand!=='string'||typeof draft.finger!=='string'||
  !Object.hasOwn(OFFSETS,draft.hand)||!Object.hasOwn(FINGERS,draft.finger)||
  !(draft.prediction===null&&!complete ||
    typeof draft.prediction==='string'&&Object.hasOwn(RELATION,draft.prediction)))return null;
 return c;
};
function result(c,draft){
 const relative=FINGERS[draft.finger],handOffset=OFFSETS[draft.hand],offset=relative+handOffset;
 const fingered=tone(c.written.midi+relative,c.fingerNotes[relative+1]);
 const output={...tone(fingered.midi-7+handOffset,c.concertNotes[offset+2]),
  relation:offset<0?'below':offset>0?'above':'match'};
 return {fingered,output,handOffset};
}
const distance=n=>n===0?'不移高低':n<0?'下降一半音':'上升一半音';
export function grade(id,draft){
 const c=checked(id,draft,true);
 if(!c)return freeze({ready:false,passed:false,axes:{hand:false,finger:false,prediction:false},feedback:{}});
 const {fingered,output,handOffset}=result(c,draft);
 const axes={hand:draft.hand===c.requiredHand,finger:output.midi===c.concert.midi,
  prediction:draft.prediction===output.relation};
 return freeze({ready:true,passed:AXES.every(k=>axes[k]),axes,feedback:{
  hand:axes.hand?'手位符合这张工单所要的音色。':'这张工单要求'+HAND_LABEL[c.requiredHand]+'；音高对齐本身不代表音色符合要求。',
  finger:'预置 '+fingered.note+'；F 圆号低纯五度，再按这格手位'+distance(handOffset)+'，模型实音为 '+output.note+'，'+(axes.finger?'与参考 '+c.concert.note+' 对齐。':'未与参考 '+c.concert.note+' 对齐。'),
  prediction:'这个草稿的实音 '+output.note+' '+RELATION[output.relation]+'。'+(axes.prediction?'关系判断正确。':'请区分谱面音和接收端实际听到的音。'),
 }});
}
function event(role,notes,hand,window,amp){
 return {role,...notes,hand,startMs:window[0],endMs:window[1],amp};
}
function referenceEvent(c){
 return event('reference',c.concert,'reference',c.time.reference,REFERENCE_AMP);
}
export function makeReferencePlan(id){
 const c=cases.find(row=>row.id===id);
 if(!c)return null;
 return freeze({id,durationMs:c.time.durationMs,events:[referenceEvent(c)],
  output:null,fingered:null,handOffset:null});
}
export function makePlan(id,draft){
 const c=checked(id,draft,false);
 if(!c)return null;
 const data=result(c,draft);
 return freeze({id,durationMs:c.time.durationMs,events:[referenceEvent(c),
  event('instrument',tone(data.output.midi,data.output.note),draft.hand,c.time.instrument,INSTRUMENT_AMP)],...data});
}

// These envelopes and partials are illustrative authored sounds. Coefficients
// are energy-normalized so levels alone are not a proxy for hand selection.
const wave=(attack,release,partials)=>({
 attack,release,partials,norm:Math.sqrt(partials.reduce((energy,p)=>energy+p*p,0)),
});
const timbres=freeze({
 reference:wave(24,60,[1]),
 open:wave(28,60,[1,.38,.14,.05]),
 half:wave(45,85,[1,.18,.055]),
 full:wave(19,72,[1,.62,.38,.21,.12]),
});
export function renderPcm(plan,sampleRate=48000,scope='all'){
 if(!Number.isInteger(sampleRate)||sampleRate<8000||sampleRate>192000||
  !['all','reference','instrument'].includes(scope))throw new RangeError('Unsupported horn audition configuration');
 if(plan===null)return new Float32Array(0);
 const c=plan&&cases.find(row=>row.id===plan.id);
 if(!c||plan.durationMs!==c.time.durationMs||!Array.isArray(plan.events)||
  plan.events.length<1||plan.events.length>2)throw new TypeError('Invalid horn audition plan');
 const frame=ms=>Math.round(ms*sampleRate/1000);
 const out=new Float32Array(frame(plan.durationMs));
 for(const [row,e] of plan.events.entries()){
  const role=row===0?'reference':'instrument';
  const window=c.time[role], expectedAmp=row===0?REFERENCE_AMP:INSTRUMENT_AMP;
  if(!e||e.role!==role||e.startMs!==window[0]||e.endMs!==window[1]||e.amp!==expectedAmp||
   !Number.isInteger(e.midi)||Math.abs(e.midi-c.concert.midi)>(row===0?0:2)||
   e.note!==c.concertNotes[e.midi-c.concert.midi+2]||
   !(row===0?e.hand==='reference':typeof e.hand==='string'&&Object.hasOwn(OFFSETS,e.hand)))
    throw new TypeError('Invalid horn audition event');
  if(scope!=='all'&&scope!==role)continue;
  const w=timbres[e.hand],attack=frame(w.attack),release=frame(w.release);
  const start=frame(e.startMs),end=frame(e.endMs),frequency=440*2**((e.midi-69)/12);
  const angular=2*Math.PI*frequency,amp=e.amp/w.norm;
  for(let i=start;i<end;i++){
   const k=i-start,t=k/sampleRate,phase=angular*t;
   const envelope=Math.max(0,Math.min(1,k/attack,(end-1-i)/release));
   let sum=0;
   for(let j=0;j<w.partials.length;j++)sum+=w.partials[j]*Math.sin((j+1)*phase);
   out[i]=sum*amp*envelope;
  }
 }
 return out;
}
