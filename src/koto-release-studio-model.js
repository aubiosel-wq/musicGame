// An original synthetic exercise in releasing an already raised koto string.
// Pro Musica Nipponia distinguishes loosening the earlier press (Oshi-hanashi)
// and damping a ringing string: https://www.promusica.or.jp/english/koto.html
// Neither force, exact hand technique nor a universal tuning is modeled.
import {HIRA,STRINGS as STRING_LABELS,name as noteName,frequency} from './koto-room-model.js';

const TAKES=['a','b'];
const RUBRIC={minReleaseTicks:2,minBaseHoldTicks:2,preReachedStrictlyBefore:true,postStartsStrictlyAfter:true};
const isString=value=>Number.isInteger(value)&&value>=1&&value<=STRING_LABELS.length;
const range=(first,last)=>Array.from({length:Math.max(0,last-first+1)},(_,i)=>first+i);

function note(string,strings,startTick,endTick,tickMs){
 const {midi,pitch}=strings[string-1];
 return {string,midi,pitch,startTick,endTick,atMs:startTick*tickMs,durationMs:(endTick-startTick)*tickMs};
}
function make(id,title,meter,tickMs,string,cents,start,end,ref,refStart,refEnd,totalTicks){
 // The later separate reference string is deliberately tuned to the main
 // string's *open* pitch for comparison, not an alternative named tradition.
 const strings=HIRA.map((base,i)=>{
  const referenceTuned=i+1===ref,midi=referenceTuned?HIRA[string-1]:base;
  return {id:i+1,label:STRING_LABELS[i],midi,pitch:noteName(midi),referenceTuned};
 });
 const plucked=note(string,strings,start,end,tickMs),reference=note(ref,strings,refStart,refEnd,tickMs);
 const raised=plucked.midi+cents/100;
 const initial={string,cents,midi:raised,pitch:noteName(raised),hz:frequency(raised)};
 const target={cents:0,midi:plucked.midi,pitch:plucked.pitch,hz:frequency(plucked.midi)};
 return {id,title,meter,tickMs,totalTicks,durationMs:totalTicks*tickMs,strings,plucked,reference,initial,target,
  releaseSlots:range(0,end-1),muteSlots:range(start+1,end-1)};
}
const CASES={
 guide:make('guide','同一底音：拨前已松，还是余音回落？','2/4',135,6,100,4,12,5,14,19,21),
 transfer:make('transfer','换弦换拍：让升高的全音在余音中返回','3/4',150,9,200,5,15,10,17,23,24),
};
const find=id=>id==='guide'||id==='transfer'?CASES[id]:null;
export function getStudy(id){
 const s=find(id);
 return s?{...s,strings:s.strings.map(a=>({...a})),plucked:{...s.plucked},reference:{...s.reference},
  initial:{...s.initial},target:{...s.target},releaseSlots:[...s.releaseSlots],muteSlots:[...s.muteSlots],
  rubric:{...RUBRIC},grid:'sixteenth',physicalTechniqueAssessed:false,syntheticOnly:true}:null;
}

const blank=id=>({id,string:null,startTick:null,reachTick:null,muteTick:null});
export function emptyDraft(id){
 return find(id)?{study:id,takes:TAKES.map(blank)}:null;
}
function read(study,draft){
 const out=emptyDraft(study.id);
 if(draft?.study!==study.id||!Array.isArray(draft.takes)||draft.takes.length!==TAKES.length)return out;
 out.takes=out.takes.map((expected,i)=>{
  const a=draft.takes[i];
  return a?.id===expected.id?{id:expected.id,string:isString(a.string)?a.string:null,
   startTick:study.releaseSlots.includes(a.startTick)?a.startTick:null,reachTick:study.releaseSlots.includes(a.reachTick)?a.reachTick:null,
   muteTick:study.muteSlots.includes(a.muteTick)?a.muteTick:null}:expected;
 });
 return out;
}
export function update(id,draft,action){
 const study=find(id);
 if(!study)return null;
 const out=read(study,draft),{kind,take,value}=action??{},row=out.takes.find(t=>t.id===take);
 if(!row)return out;
 if(kind==='string'&&(value===null||isString(value)))row.string=value;
 if(kind==='start'&&(value===null||study.releaseSlots.includes(value)))row.startTick=value;
 if(kind==='reach'&&(value===null||study.releaseSlots.includes(value)))row.reachTick=value;
 if(kind==='mute'&&(value===null||study.muteSlots.includes(value)))row.muteTick=value;
 return out;
}
const complete=row=>row.string!==null&&row.startTick!==null&&row.reachTick!==null;
function releaseAt(study,row){
 return complete(row)&&row.startTick<row.reachTick
  ? {string:row.string,startTick:row.startTick,reachTick:row.reachTick,affectsMain:row.string===study.plucked.string} : null;
}
function centsAt(initial,release,tick){
 if(!release?.affectsMain||tick<=release.startTick)return initial;
 if(tick>=release.reachTick)return 0;
 return initial*(release.reachTick-tick)/(release.reachTick-release.startTick);
}
function event(study,n,id,voice,endTick,release){
 const startTick=n.startTick,initial=voice==='main'?study.initial.cents:0;
 const middle=release?.affectsMain?[release.startTick,release.reachTick].filter(t=>startTick<t&&t<endTick):[];
 const knots=[startTick,...middle,endTick].map(tick=>{
  const cents=centsAt(initial,release,tick);
  return {atMs:tick*study.tickMs,cents,hz:frequency(n.midi+cents/100)};
 });
 return {id,voice,string:n.string,midi:n.midi,pitch:n.pitch,startTick,endTick,atMs:n.atMs,
  durationMs:(endTick-startTick)*study.tickMs,knots};
}
function realize(study,row){
 const release=releaseAt(study,row),main=study.plucked,ref=study.reference;
 return {initial:{...study.initial},release,muteTick:row.muteTick,events:[
  event(study,main,'pluck','main',row.muteTick??main.endTick,release),
  event(study,ref,'reference','reference',ref.endTick,null),
 ]};
}
export function auditionPlan(id,mode='fixed',draft=null){
 const study=find(id);
 if(!study||(mode!=='fixed'&&!TAKES.includes(mode)))return null;
 const row=mode==='fixed'?blank('fixed'):read(study,draft).takes.find(t=>t.id===mode);
 return {id,mode,durationMs:study.durationMs,...realize(study,row)};
}
function check(study,row){
 const {release,events}=realize(study,row),notes=events.filter(e=>e.voice==='main');
 const main=notes[0],knots=main.knots,startCents=knots[0].cents,endCents=knots.at(-1).cents;
 const hasFall=knots.some(({cents},i)=>i>0&&knots[i-1].cents>cents);
 const done=complete(row),orderedPass=release!==null,stringPass=row.string===study.plucked.string;
 const timingPass=orderedPass&&(row.id==='a'?release.reachTick<study.plucked.startTick:
  release.startTick>study.plucked.startTick&&release.reachTick-release.startTick>=RUBRIC.minReleaseTicks&&
  study.plucked.endTick-release.reachTick>=RUBRIC.minBaseHoldTicks);
 const contourPass=row.id==='a'?startCents===0&&!hasFall:startCents===study.initial.cents&&hasFall;
 const targetPass=endCents===0,durationPass=main.endTick===study.plucked.endTick,attackCount=notes.length,attackPass=attackCount===1;
 return {id:row.id,complete:done,pass:done&&orderedPass&&stringPass&&timingPass&&contourPass&&targetPass&&durationPass&&attackPass,
  orderedPass,stringPass,timingPass,contourPass,targetPass,durationPass,attackPass,attackCount,startCents,endCents,
  actualEndTick:main.endTick,actualEndMs:main.atMs+main.durationMs};
}
export function grade(id,draft){
 const study=find(id);
 if(!study)return null;
 const takes=read(study,draft).takes.map(row=>check(study,row));
 return {id,complete:takes.every(t=>t.complete),pass:takes.every(t=>t.pass),takes};
}
