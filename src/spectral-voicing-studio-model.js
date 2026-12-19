// Original bounded harmonic-synthesis study. Berklee CM-312 includes
// spectralism: https://college.berklee.edu/courses/cm-312
// Grisey's program note gives historical context for instrumental synthesis:
// https://brahms.ircam.fr/fr/work/partiels
// No measured spectrum, acoustic instrument, historical score or recording
// is used. The part layers are sine-source recipes on intentionally chosen
// fundamental frequencies and fixed authored clocks.
const partials=[4,5,6,7];
const midiOptions=Array.from({length:45},(_,i)=>48+i);
const centsOptions=Array.from({length:201},(_,i)=>i-100);
const panByIndex=[-.32,-.10,.10,.32];
const gainByPartial={4:.18,5:.145,6:.118,7:.081};
const TOLERANCE_CENTS=.8;
const CENTS_EPS=1e-8;
const noteNames=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const noteName=midi=>noteNames[midi%12]+(Math.floor(midi/12)-1);
const equalHz=(midi,cents=0)=>440*2**((midi-69+cents/100)/12);
const signedCents=(observed,reference)=>1200*Math.log2(observed/reference);

function freezeTree(value){
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    Object.values(value).forEach(freezeTree);
    Object.freeze(value);
  }
  return value;
}

function define(id,title,brief,midi,fundamentalAt,fundamentalEnd,scopeDurationMs,parts,windows,durationMs){
  return {
    id,title,brief,
    fundamental:{midi,pitch:noteName(midi),hz:equalHz(midi),atMs:fundamentalAt,endMs:fundamentalEnd,
      durationMs:fundamentalEnd-fundamentalAt,scopeDurationMs},
    voices:parts.map((targetPartial,index)=>{
      const [atMs,endMs]=windows[index],seat='abcd'[index];
      return {id:seat,label:'声部 '+seat.toUpperCase(),index,targetPartial,atMs,endMs};
    }),
    partials,midiOptions,centsOptions,toleranceCents:TOLERANCE_CENTS,durationMs,
  };
}

const STUDIES=freezeTree({
  guide:define('guide','C 基音：为四个分音写出配音',
    '以给定 C2 为基音，把第 4–7 分音写入指定四声部。每个声部分开写分音编号、最近的十二平均律音（含八度）与有正负号的音分。音名相同不代表频率相同；将目标和你写下的频率叠听。',
    36,180,840,1190,[4,5,6,7],[[720,4290],[880,4450],[1040,4610],[1200,4770]],5100),
  transfer:define('transfer','A 基音：换音域，重新安排声部',
    '这次基音与四声部次序都改变了。按每个声部的分音任务重写最近的十二平均律音及带符号的音分。即便另一种写法碰巧响成近似相同的频率，这题仍把最近音的记法和绝对频率分别核对。',
    45,150,850,1200,[7,4,6,5],[[650,4600],[860,4810],[1070,5020],[1280,5230]],5530),
});

export function getStudy(id){
  return typeof id==='string'&&Object.hasOwn(STUDIES,id)?STUDIES[id]:null;
}

const emptyVoice=()=>({partial:null,midi:null,cents:null});
export function emptyDraft(id){
  return getStudy(id)?freezeTree({voices:Array.from({length:4},emptyVoice)}):null;
}

const fields=['partial','midi','cents'];
const valid=(set,n)=>n===null||set.includes(n);
const fieldOptions={partial:partials,midi:midiOptions,cents:centsOptions};
const exact=(record,fields)=>Boolean(record&&typeof record==='object'&&!Array.isArray(record)&&
  Object.keys(record).length===fields.length&&fields.every((field)=>Object.hasOwn(record,field)));
function validDraft(draft){
  return exact(draft,['voices'])&&Array.isArray(draft.voices)&&draft.voices.length===4&&
    Object.keys(draft.voices).length===4&&[...draft.voices].every((row)=>exact(row,fields)&&
      fields.every((field)=>valid(fieldOptions[field],row[field])));
}

function usefulIndex(index){
  return Number.isInteger(index)&&index>=0&&index<4;
}

export function update(id,draft,action){
  if(!getStudy(id)||!validDraft(draft)||!action)return draft;
  const {type,index,value}=action;
  if(!fields.includes(type)||!usefulIndex(index)||!valid(fieldOptions[type],value)||draft.voices[index][type]===value)
    return draft;
  return freezeTree({voices:draft.voices.map((row,i)=>i===index?
    {...row,[type]:value===0?0:value}:{...row})});
}

function targetOf(study,part){
  const hz=study.fundamental.hz*part.targetPartial;
  const midi=Math.round(69+12*Math.log2(hz/440));
  return {hz,midi,cents:signedCents(hz,equalHz(midi))};
}

const within=(a,b)=>Math.abs(a-b)<=TOLERANCE_CENTS+CENTS_EPS;
const canSound=(row)=>row.midi!==null&&row.cents!==null;

export function grade(id,draft){
  const study=getStudy(id);
  if(!study||!validDraft(draft))return null;
  const voices=study.voices.map((part,index)=>{
    const row=draft.voices[index];
    const target=targetOf(study,part);
    return {
      id:part.id,index,complete:row.partial!==null&&canSound(row),
      partialIdentity:row.partial===part.targetPartial,
      register:row.midi===target.midi,
      detuning:row.cents!==null&&within(row.cents,target.cents),
      frequency:canSound(row)&&within(signedCents(equalHz(row.midi,row.cents),target.hz),0),
    };
  });
  const [complete,partialIdentity,register,detuning,frequency]=
    ['complete','partialIdentity','register','detuning','frequency'].map((key)=>voices.every((row)=>row[key]));
  return freezeTree({complete,partialIdentity,register,detuning,frequency,
    passed:complete&&partialIdentity&&register&&detuning&&frequency,voices});
}

function voiceEvent(study,part,source,row=null,compare=false){
  const sourceTone=source==='reference';
  const hz=sourceTone?targetOf(study,part).hz:equalHz(row.midi,row.cents);
  return {
    id:source+'-'+part.id,source,voice:part.id,index:part.index,
    partial:sourceTone?part.targetPartial:row.partial,
    midi:sourceTone?null:row.midi,cents:sourceTone?null:row.cents,hz,
    atMs:part.atMs,endMs:part.endMs,durationMs:part.endMs-part.atMs,
    gain:compare ? .17 : gainByPartial[part.targetPartial],pan:compare ? 0 : panByIndex[part.index],
  };
}

export function auditionPlan(id,draft=null,scope='draft',index=null){
  const study=getStudy(id);
  if(!study||!['fundamental','reference','draft','compare'].includes(scope))return null;
  let events,voiceIndex=null,durationMs=study.durationMs;
  if(scope==='fundamental'){
    const f=study.fundamental;
    durationMs=f.scopeDurationMs;
    events=[{id:'fundamental',source:'fundamental',voice:'fundamental',index:null,partial:1,
      midi:f.midi,cents:0,hz:f.hz,atMs:f.atMs,endMs:f.endMs,durationMs:f.durationMs,gain:.18,pan:0}];
  }else if(scope==='reference'){
    // Exact Hz intentionally has no nearest-note/cents spelling on this plan.
    events=study.voices.map((part)=>voiceEvent(study,part,'reference'));
  }else{
    if(!validDraft(draft))return null;
    if(scope==='compare'){
      if(!usefulIndex(index)||!canSound(draft.voices[index]))return null;
      voiceIndex=index;
      const part=study.voices[index];
      events=[voiceEvent(study,part,'reference',null,true),voiceEvent(study,part,'draft',draft.voices[index],true)];
    }else{
      events=study.voices.flatMap((part,index)=>canSound(draft.voices[index])?
        [voiceEvent(study,part,'draft',draft.voices[index])]:[]);
    }
  }
  return freezeTree({id,scope,voiceIndex,durationMs,events});
}
