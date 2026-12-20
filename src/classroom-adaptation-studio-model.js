// Original classroom tones and label choices; no traditional recording, choreography, or tune transcription.
const freeze=x=>{
 if(x&&typeof x==='object'&&!Object.isFrozen(x)){
  Object.values(x).forEach(freeze);Object.freeze(x);
 }
 return x;
};
const SLOTS=['first','second','third'], SCOPES=['reference','classroom','mix'], LEAD=80;
const READINGS={
 son:{id:'son',title:'Smithsonian Folkways · 古巴 son 的 clave 教学说明',
  url:'https://folkways-media.si.edu/docs/folkways/lessons/SFLN069_teacher_guide.pdf#page=14',
  context:'资料介绍古巴 son 里的两小节 clave。击点可以在音乐中被暗示，不一定由木棒实际敲出。',
  rule:'本题选用先三击、后二击。原创句的三个音分别与第一小节末击、第二小节首击前一格、末击后一格相照应。'},
 racenica:{id:'racenica',title:'Henrik Norbeck 记谱 · Bulchenska Rachenitsa',
  url:'https://abcnotation.com/tunePage?a=www.norbeck.nu%2Fabc%2Fm%2Fhnrachenitsa0%2F0009',
  context:'这一保加利亚曲目的记谱条目标注 2+2+3/16。这里只取这一版的分组，不转录旋律或模仿舞步。',
  rule:'本题把七个等长小脉冲分成短、短、长三组；让三枚原创音分别落在每组开头。'}
};
const SOURCES={
 son:'参考 Smithsonian Folkways 古巴 son 的两小节 clave 说明。',
 racenica:'参考 Henrik Norbeck 所记 Bulchenska Rachenitsa 这一版的分组。',
 uncredited:'这份练习没有参考任何文化材料。'
};
const CLAIMS={
 original:'本课堂音型和声音是原创示意，只保留说明中的一个结构特征。',
 authentic:'这段合成声音复现了该传统的完整表演。',
 universal:'这段音型证明该传统的所有作品都用这一种节奏。'
};
function choices(order,labels){return order.map(id=>({id,label:labels[id]}));}
function make(id,title,ticks,tickMs,boundaries,referenceTicks,reading,labels,positions,hz,sourceOrder,scopeOrder){
 return {study:{id,title,ticks,tickMs,durationMs:2*LEAD+ticks*tickMs,reading:READINGS[reading],boundaries,referenceTicks,
  slots:SLOTS.map((id,i)=>({id,label:labels[i],choices:positions[i]})),
  labelOptions:{source:choices(sourceOrder,SOURCES),scope:choices(scopeOrder,CLAIMS)}},hz};
}
const groups=[2,2,3], groupHeads=groups.map((_,i)=>groups.slice(0,i).reduce((n,x)=>n+x,0));
const CASES=freeze({
 guide:make('guide','导练 · 两小节之间的原创句',16,150,[0,8,16],[0,3,6,10,12],'son',
  ['第一小节末击','第二小节首击前一格','第二小节末击后一格'],[[2,6,4],[10,11,9],[13,12,14]],
  [480,600,720],['racenica','son','uncredited'],['authentic','original','universal']),
 transfer:make('transfer','迁移 · 七格中的三组',7,220,[0,7],groupHeads,'racenica',
  ['第一组开头','第二组开头','第三组开头'],[[1,0],[3,2],[4,5,6]],
  [400,520,640],['son','uncredited','racenica'],['original','universal','authentic'])
});
const lookup=id=>typeof id==='string'&&Object.hasOwn(CASES,id)?CASES[id]:null;
export const getStudy=id=>lookup(id)?.study??null;
const owned=new WeakSet();
function wrap(d){freeze(d);owned.add(d);return d;}
const same=(id,d)=>owned.has(d)&&d.caseId===id;
export function emptyDraft(id){
 return lookup(id)?wrap({caseId:id,positions:Object.fromEntries(SLOTS.map(k=>[k,null])),source:null,scope:null}):null;
}
function shape(a,keys){
 if(!a||typeof a!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(a)))return false;
 const p=Object.getOwnPropertyDescriptors(a);
 return Reflect.ownKeys(p).length===keys.length&&keys.every(k=>Object.hasOwn(p,k)&&Object.hasOwn(p[k],'value'));
}
export function update(id,d,a){
 if(!same(id,d)||!a||!Object.hasOwn(a,'type'))return null;
 const type=Object.getOwnPropertyDescriptor(a,'type').value,s=getStudy(id);
 if(type==='place'){
  if(!shape(a,['type','slot','value']))return null;
  const {slot,value}=a,k=s.slots.find(t=>t.id===slot);
  if(!k||(value!==null&&!k.choices.includes(value)))return null;
  return d.positions[slot]===value?d:wrap({...d,positions:{...d.positions,[slot]:value}});
 }
 if(!['source','scope'].includes(type)||!shape(a,['type','value']))return null;
 const {value}=a;
 if(value!==null&&!s.labelOptions[type].some(x=>x.id===value))return null;
 return d[type]===value?d:wrap({...d,[type]:value});
}
function target(s){
 if(s.reading.id==='racenica')return s.referenceTicks;
 const boundary=s.boundaries[1],before=s.referenceTicks.filter(t=>t<boundary),after=s.referenceTicks.filter(t=>t>=boundary);
 return [before.at(-1),after[0]-1,after.at(-1)+1];
}
export function grade(id,d){
 if(!same(id,d))return null;
 const s=getStudy(id),t=target(s);
 const placements=Object.fromEntries(SLOTS.map((k,i)=>[k,d.positions[k]===t[i]]));
 const placement=SLOTS.every(k=>placements[k]),source=d.source===s.reading.id,scope=d.scope==='original';
 const complete=SLOTS.every(k=>d.positions[k]!==null)&&d.source!==null&&d.scope!==null;
 return freeze({complete,placements,placement,source,scope,passed:complete&&placement&&source&&scope});
}
export function auditionPlan(id,d,scope='mix'){
 const c=lookup(id);
 if(!c||!SCOPES.includes(scope)||(d!==null&&!same(id,d)))return null;
 const s=c.study;
 const event=(role,tick,hz,gain,length)=>{
  const atMs=LEAD+tick*s.tickMs;
  return {role,tick,atMs,endMs:atMs+length,hz,gain,attackMs:8,releaseMs:18,wave:'sine'};
 };
 const reference=scope==='classroom'?[]:s.referenceTicks.map(t=>event('reference',t,300,.075,60));
 const classroom=scope==='reference'||d===null?[]:SLOTS.flatMap((slot,i)=>{
  const t=d.positions[slot];
  return t===null?[]:[event('classroom',t,c.hz[i],.105,92)];
 });
 if(scope==='classroom'&&!classroom.length)return null;
 return freeze({id,scope,durationMs:s.durationMs,events:[...reference,...classroom].sort((a,b)=>a.atMs-b.atMs)});
}
