// Original exercises on a named classroom tuning, not a force/string-mechanics
// simulator, human performance assessment, repertoire or uniform school style.
// Nishiguchi, Ando & Kochi, JASJ 77(10), doi:10.20697/jasj.77.10_634:
// https://www.jstage.jst.go.jp/article/jasj/77/10/77_634/_article/-char/ja
// Pro Musica Nipponia, Koto, left hand ("Oshi-de", "Oshi-hibiki"):
// https://www.promusica.or.jp/english/koto.html
import {HIRA,STRINGS as STRING_LABELS,name as noteName,frequency} from './koto-room-model.js';

const STRINGS=HIRA.map((midi,i)=>({id:i+1,label:STRING_LABELS[i],midi,pitch:noteName(midi)}));
const TAKES=['a','b'];
const AMOUNTS=[
 {cents:100,label:'弱押し · +100 音分'},
 {cents:200,label:'強押し · +200 音分'},
];
const RUBRIC={minBendTicks:2,minTargetHoldTicks:2,preReachedStrictlyBefore:true,postStartsStrictlyAfter:true};
const hasString=value=>STRINGS.some(s=>s.id===value);
const hasAmount=value=>AMOUNTS.some(a=>a.cents===value);
const integers=(first,last)=>Array.from({length:Math.max(0,last-first+1)},(_,i)=>first+i);

function note(string,startTick,endTick,tickMs){
 const {midi,pitch}=STRINGS[string-1];
 return {string,midi,pitch,startTick,endTick,atMs:startTick*tickMs,durationMs:(endTick-startTick)*tickMs};
}
function make(id,title,meter,tickMs,string,start,end,ref,from,to,totalTicks){
 const plucked=note(string,start,end,tickMs),reference=note(ref,from,to,tickMs);
 const target={cents:(reference.midi-plucked.midi)*100,midi:reference.midi,pitch:reference.pitch,hz:frequency(reference.midi)};
 return {id,title,meter,tickMs,totalTicks,durationMs:totalTicks*tickMs,plucked,reference,target,
  pressSlots:integers(0,end-1),repluckSlots:integers(start+1,end-1)};
}
const CASES={
 guide:make('guide','先到升高音，还是拨后连上去？','4/4',125,5,4,12,6,14,19,20),
 transfer:make('transfer','换弦换拍：同一目标，两条起音路','3/4',145,7,3,13,8,15,21,22),
};
const find=id=>id==='guide'||id==='transfer'?CASES[id]:null;
export function getStudy(id){
 const s=find(id);
 return s?{...s,plucked:{...s.plucked},reference:{...s.reference},target:{...s.target},
  pressSlots:[...s.pressSlots],repluckSlots:[...s.repluckSlots],strings:STRINGS.map(x=>({...x})),
  amountOptions:AMOUNTS.map(x=>({...x})),rubric:{...RUBRIC},
  grid:'sixteenth',physicalTechniqueAssessed:false,syntheticOnly:true}:null;
}
const blank=id=>({id,string:null,cents:null,startTick:null,reachTick:null,repluckTick:null});
export function emptyDraft(id){
 return find(id)?{study:id,takes:TAKES.map(blank)}:null;
}
function read(study,draft){
 const out=emptyDraft(study.id);
 if(draft?.study!==study.id||!Array.isArray(draft.takes)||draft.takes.length!==TAKES.length)return out;
 out.takes=out.takes.map((expected,i)=>{
  const a=draft.takes[i];
  if(a?.id!==expected.id)return expected;
  return {id:expected.id,string:hasString(a.string)?a.string:null,cents:hasAmount(a.cents)?a.cents:null,
   startTick:study.pressSlots.includes(a.startTick)?a.startTick:null,reachTick:study.pressSlots.includes(a.reachTick)?a.reachTick:null,
   repluckTick:study.repluckSlots.includes(a.repluckTick)?a.repluckTick:null};
 });
 return out;
}
export function update(id,draft,action){
 const study=find(id);
 if(!study)return null;
 const out=read(study,draft),{kind,take,value}=action??{},row=out.takes.find(t=>t.id===take);
 if(!row)return out;
 if(kind==='string'&&(value===null||hasString(value)))row.string=value;
 if(kind==='cents'&&(value===null||hasAmount(value)))row.cents=value;
 if(kind==='start'&&(value===null||study.pressSlots.includes(value)))row.startTick=value;
 if(kind==='reach'&&(value===null||study.pressSlots.includes(value)))row.reachTick=value;
 if(kind==='repluck'&&(value===null||study.repluckSlots.includes(value)))row.repluckTick=value;
 return out;
}
const complete=row=>row.string!==null&&row.cents!==null&&row.startTick!==null&&row.reachTick!==null;
function physicalSchedule(study,row){
 return complete(row)&&row.startTick<row.reachTick
  ? {string:row.string,cents:row.cents,startTick:row.startTick,reachTick:row.reachTick,releaseTick:study.plucked.endTick}
  : null;
}
function centsAt(press,tick){
 if(!press||tick<=press.startTick)return 0;
 if(tick>=press.reachTick)return press.cents;
 return press.cents*(tick-press.startTick)/(press.reachTick-press.startTick);
}
function event(study,n,id,voice,startTick=n.startTick,endTick=n.endTick,press=null){
 // Deliberately ignore the action on any other string. The independent
 // reference note occurs after the fixed pressure release and is immutable.
 const revision=voice==='main'&&press?.string===n.string?press:null;
 const ticks=[startTick,...(revision?[revision.startTick,revision.reachTick].filter(t=>startTick<t&&t<endTick):[]),endTick];
 const knots=ticks.map(tick=>{
  const cents=centsAt(revision,tick);
  return {atMs:tick*study.tickMs,cents,hz:frequency(n.midi+cents/100)};
 });
 return {id,voice,string:n.string,midi:n.midi,pitch:n.pitch,startTick,endTick,atMs:startTick*study.tickMs,
  durationMs:(endTick-startTick)*study.tickMs,knots};
}
function realize(study,row){
 const press=physicalSchedule(study,row),main=study.plucked,cut=row.repluckTick;
 const events=[event(study,main,'pluck','main',main.startTick,cut??main.endTick,press)];
 if(cut!==null)events.push(event(study,main,'repluck','main',cut,main.endTick,press));
 events.push(event(study,study.reference,'reference','reference'));
 return {press,events};
}

export function auditionPlan(id,mode='fixed',draft=null){
 const study=find(id);
 if(!study||(mode!=='fixed'&&!TAKES.includes(mode)))return null;
 const row=mode==='fixed'?blank('fixed'):read(study,draft).takes.find(t=>t.id===mode);
 return {id,mode,durationMs:study.durationMs,...realize(study,row)};
}
function check(study,row){
 const {press,events}=realize(study,row),notes=events.filter(e=>e.voice==='main');
 const knots=notes.flatMap(e=>e.knots),startCents=knots[0].cents,endCents=knots.at(-1).cents;
 const hasRise=knots.some(({cents},i)=>i>0&&knots[i-1].cents<cents);
 const orderedPass=press!==null;
 const stringPass=row.string===study.plucked.string,amountPass=row.cents===study.target.cents;
 const timingPass=orderedPass&&(row.id==='a'?press.reachTick<study.plucked.startTick:
  press.startTick>study.plucked.startTick&&press.reachTick-press.startTick>=RUBRIC.minBendTicks&&
  study.plucked.endTick-press.reachTick>=RUBRIC.minTargetHoldTicks);
 const contourPass=row.id==='a'?!hasRise&&startCents>0:startCents===0&&hasRise;
 const targetPass=endCents===study.target.cents,attackCount=notes.length,attackPass=attackCount===1;
 const done=complete(row);
 return {id:row.id,complete:done,pass:done&&stringPass&&amountPass&&orderedPass&&timingPass&&contourPass&&targetPass&&attackPass,
  stringPass,amountPass,orderedPass,timingPass,contourPass,targetPass,attackPass,startCents,endCents,attackCount};
}
export function grade(id,draft){
 const study=find(id);
 if(!study)return null;
 const takes=read(study,draft).takes.map(row=>check(study,row));
 return {id,complete:takes.every(t=>t.complete),pass:takes.every(t=>t.pass),takes};
}
