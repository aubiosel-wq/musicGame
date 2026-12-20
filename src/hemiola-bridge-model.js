// M344: two original, bounded 3/4 examples. Written meter, register, event lengths
// and clock stay fixed within a case. Only the six-beat local accent map changes.
const freeze=value=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};
const source=freeze({
  title:'Open Music Theory · Metrical Dissonance',
  url:'https://viva.pressbooks.pub/openmusictheory/chapter/metrical-dissonance/',
  note:'课件只演示两小节三拍子中连续六拍的重新分组。旋律与合成声为原创，不是教材谱例、历史实演或风格评定。'
});
const takes=freeze([{id:'a',label:'版本 A'},{id:'b',label:'版本 B'}]);
const leadMs=80, sampleRate=48000, samplesPerMs=48;
const slots=freeze([1,2,3,4,5,6]),barlines=freeze([1,4,7]);
const basisOptions=freeze([
  {id:'accent-placement',label:'等速等音的脉冲上，强调位置改为二拍一组'},
  {id:'changed-meter',label:'原谱的拍号和小节线已改'},
  {id:'count-only',label:'只数出重音有三个，不看它们的位置'}
]);
const returnOptions=freeze([6,7,8].map(id=>({id,label:'连续第 '+id+' 拍'})));
function study(id,title,brief,tickMs,pickupBeats,pitches){
  const availableBeats=[...pickupBeats,...slots,7,8];
  const score=availableBeats.map((beat,i)=>({
    beat,bar:beat<1?0:Math.floor((beat-1)/3)+1,
    barBeat:beat<1?beat+3:(beat-1)%3+1,pitch:pitches[i]
  }));
  return {id,title,brief,meter:'3/4',tickMs,slots,barlines,pickupBeats,availableBeats,returnOptions,takes,basisOptions,score,source};
}
const cases=freeze({
  guide:study('guide','导练 · 两条并行步道',
    '两小节原谱的拍钟、旋律和小节线固定。比较两个候选，把六拍内的分组起点写在另一条步道，再从实际播放中指出下一小节的接回位置。',
    250,[],[62,65,64,67,65,64,62,60]),
  transfer:study('transfer','迁移 · 有前引的一次交接',
    '前引并不是要重新分组的六拍。新旋律和拍钟沿用各自原谱，两个候选有同样多的局部重音；用位置而非数量解释重组，并写回下一小节的第 1 拍。',
    200,[-1,0],[64,65,67,69,66,74,71,69,67,66])
});
const hemiola=freeze([1,3,5]), scoreMarks=freeze([1,4]);
const patterns=freeze({
  guide:{a:hemiola,b:[1,4,6]},
  transfer:{a:[1,2,5],b:hemiola}
});
const own=(o,k)=>Object.hasOwn(o,k),data=(o,k)=>own(Object.getOwnPropertyDescriptor(o,k)??{},'value');
const exact=(o,keys)=>o!==null&&typeof o==='object'&&
  (Object.getPrototypeOf(o)===null||Object.getPrototypeOf(o)===Object.prototype)&&
  Reflect.ownKeys(o).length===keys.length&&keys.every(key=>data(o,key));
const optionsHave=(rows,id)=>rows.some(row=>row.id===id);
const fields=['caseId','take','marks','returnBeat','basis'];
function validMarks(marks){
  if(!Array.isArray(marks)||Object.getPrototypeOf(marks)!==Array.prototype||marks.length>6||Reflect.ownKeys(marks).length!==marks.length+1)return false;
  for(let i=0;i<marks.length;i++){
    if(!data(marks,String(i))||!slots.includes(marks[i])||(i>0&&marks[i-1]>=marks[i]))return false;
  }
  return true;
}
function validDraft(s,d){
  return s&&exact(d,fields)&&d.caseId===s.id&&validMarks(d.marks)&&
    (d.take===null||optionsHave(s.takes,d.take))&&
    (d.returnBeat===null||optionsHave(s.returnOptions,d.returnBeat))&&
    (d.basis===null||optionsHave(s.basisOptions,d.basis));
}
export const getStudy=id=>typeof id==='string'&&own(cases,id)?cases[id]:null;
export function emptyDraft(id){
  return getStudy(id)?freeze({caseId:id,take:null,marks:[],returnBeat:null,basis:null}):null;
}
export function update(id,d,action){
  const s=getStudy(id);
  if(!validDraft(s,d)||!exact(action,['type','value']))return null;
  const {type,value}=action;
  if(type==='toggleMark'&&slots.includes(value)){
    const marks=d.marks.includes(value)?d.marks.filter(n=>n!==value):[...d.marks,value].sort((a,b)=>a-b);
    return freeze({...d,marks});
  }
  if((type==='take'&&(value===null||optionsHave(s.takes,value)))||
     (type==='returnBeat'&&(value===null||optionsHave(s.returnOptions,value)))||
     (type==='basis'&&(value===null||optionsHave(s.basisOptions,value))))return freeze({...d,marks:[...d.marks],[type]:value});
  return null;
}
const same=(a,b)=>a.length===b.length&&a.every((n,i)=>n===b[i]);
export function grade(id,d){
  const s=getStudy(id);
  if(!validDraft(s,d))return null;
  const complete=d.take!==null&&d.marks.length>0&&d.returnBeat!==null&&d.basis!==null;
  const version=d.take!==null&&same(patterns[id][d.take],hemiola);
  const grouping=same(d.marks,hemiola);
  // Beat 7 is the separately performed first beat of the third written bar,
  // not a seventh editable local grouping mark or an inferred silent cue.
  const returnToBarline=d.returnBeat===7;
  const basis=d.basis==='accent-placement';
  return freeze({complete,version,grouping,returnToBarline,basis,
    passed:complete&&version&&grouping&&returnToBarline&&basis});
}
export function auditionPlan(id,source,draft){
  const s=getStudy(id);
  if(!s||!['score','a','b','draft'].includes(source)||(source==='draft'&&!validDraft(s,draft)))return null;
  const marks=source==='score'?scoreMarks:source==='draft'?draft.marks:patterns[id][source];
  const length=id==='guide'?155:125;
  const events=s.score.map((note,i)=>{
    const {beat,pitch}=note,atMs=leadMs+i*s.tickMs,endMs=atMs+length;
    const role=beat<1?'pickup':beat>6?'return':'study';
    const accent=beat===7||marks.includes(beat);
    return {...note,id:'tone-'+beat,role,accent,atMs,endMs,startSample:atMs*samplesPerMs,endSample:endMs*samplesPerMs,
      hz:440*2**((pitch-69)/12),gain:accent ? .18 : .07,attackMs:7,releaseMs:24,wave:'sine'};
  });
  const durationMs=events.at(-1).atMs+s.tickMs;
  return freeze({caseId:id,source,tickMs:s.tickMs,sampleRate,durationMs,durationSamples:durationMs*samplesPerMs,events});
}
