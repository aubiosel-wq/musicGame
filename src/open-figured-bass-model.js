// Original short exercises: fixed written bass/figures, no given soprano.
// Complete triads/sevenths and the specified resolutions are local exercise rules,
// not a definition of historical continuo, performance technique, or Juilliard credit.
const freeze=value=>{
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  Object.values(value).forEach(freeze);
  Object.freeze(value);
 }
 return value;
};
export const PARTS=freeze(['bass','tenor','alto','soprano']);
export const WRITABLE=freeze(PARTS.slice(1));
export const RANGES=freeze({tenor:[48,62],alto:[55,72],soprano:[60,79]});
const SCOPES=['all','upper',...PARTS];
const pc=m=>(m%12+12)%12;
const PITCH_NAMES=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const int=(n,lo,hi)=>Number.isInteger(n)&&lo<=n&&n<=hi;
export const noteName=m=>int(m,0,127)?PITCH_NAMES[pc(m)]+(Math.floor(m/12)-1):'—';
const FIGURES=freeze({
 '5/3':{labels:[[5,0],[3,0]],adds:[[3,0],[5,0]]},
 '6':{labels:[[6,0]],adds:[[3,0],[6,0]]},
 '6/5':{labels:[[6,0],[5,0]],adds:[[3,0],[5,0],[6,0]]},
 '7':{labels:[[7,0]],adds:[[3,0],[5,0],[7,0]]},
 '7/#3':{labels:[[7,0],[3,1]],adds:[[3,1],[5,0],[7,0]]},
});
function study(id,title,key,meter,tickMs,scale,rows,tendencies){
 const slots=rows.map(([atTick,length,bassMidi,figure],index)=>{
  const endTick=atTick+length;
  return {id:'s'+index,index,bassMidi,bassName:noteName(bassMidi),atTick,endTick,
   atMs:atTick*tickMs,endMs:endTick*tickMs,figure,
   figures:FIGURES[figure].labels.map(([number,alter])=>({number,alter}))};
 });
 const ticks=slots.at(-1).endTick;
 const pub={id,title,key,meter,tickMs,ticks,durationMs:ticks*tickMs,slots,
  parts:PARTS,writable:WRITABLE,ranges:RANGES};
 return {pub,scale,tendencies};
}
const STUDIES=freeze({
 guide:study('guide','导练 · 石阶灯火','C 大调','4/4',300,[0,2,4,5,7,9,11],[
  [0,2,48,'5/3'],[2,2,52,'6'],[4,4,41,'6/5'],[8,2,43,'7'],[10,6,48,'5/3'],
 ],{2:[['seventh',0,-1]],3:[['leading',11,1],['seventh',5,-1]]}),
 transfer:study('transfer','迁移 · 晨雾低线','g 小调','3/4',270,[7,9,10,0,2,3,5],[
  [0,2,43,'5/3'],[2,1,46,'6'],[3,3,48,'6'],[6,2,50,'7/#3'],[8,4,43,'5/3'],
 ],{3:[['leading',6,1],['seventh',0,-2]]}),
});
const get=id=>typeof id==='string'&&Object.hasOwn(STUDIES,id)?STUDIES[id]:null;
export const getStudy=id=>get(id)?.pub??null;
const own=(o,keys)=>Boolean(o&&typeof o==='object'
 &&(Object.getPrototypeOf(o)===Object.prototype||Object.getPrototypeOf(o)===null)
 &&Reflect.ownKeys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k)));
const blankRow=()=>Object.fromEntries(WRITABLE.map(part=>[part,null]));
const draftBrand=new WeakSet();
function draftFrom(caseId,rows){
 const draft=freeze({caseId,rows});
 draftBrand.add(draft);
 return draft;
}
export function emptyDraft(id){
 const s=get(id);
 return s?draftFrom(id,s.pub.slots.map(blankRow)):null;
}
export function update(id,draft,action){
 const s=get(id);
 if(!s||!draftBrand.has(draft)||draft.caseId!==id||!own(action,['type','slot','part','value']))return null;
 const {type,slot,part,value}=action;
 if(type!=='pitch'||!int(slot,0,s.pub.slots.length-1)||!WRITABLE.includes(part)
  ||!(value===null||int(value,...RANGES[part])))return null;
 if(draft.rows[slot][part]===value)return draft;
 return draftFrom(id,draft.rows.map((row,i)=>i===slot?{...row,[part]:value}:row));
}

function expected(s,slot){
 const baseline=pc(slot.bassMidi),start=s.scale.indexOf(baseline);
 return [baseline,...FIGURES[slot.figure].adds.map(([number,alter])=>
  pc(s.scale[(start+number-1)%s.scale.length]+alter))];
}
const pitches=(slot,draft)=>[slot.bassMidi,...WRITABLE.map(part=>draft?.rows[slot.index][part]??null)];
const getPart=(low,high)=>[PARTS[low],PARTS[high]];
const LIMIT=7;
export function grade(id,draft){
 const s=get(id);
 if(!s||!draftBrand.has(draft)||draft.caseId!==id)return null;
 const {slots}=s.pub;
 const submitted=draft.rows.every(row=>WRITABLE.every(part=>row[part]!==null));
 if(!submitted)return freeze({submitted,figures:false,shape:false,overlap:false,leap:false,
  parallel:false,tendency:false,issues:[],passed:false});
 const rows=slots.map(slot=>pitches(slot,draft)),issues=[];
 const issue=(tag,slot,parts,details={})=>issues.push({tag,slot,parts,...details});
 for(const [i,row] of rows.entries()){
  const actual=row.map(pc),want=expected(s,slots[i]);
  if(!want.every(n=>actual.includes(n))||!actual.every(n=>want.includes(n)))
   issue('figure',i,PARTS,{expectedPitchClasses:want,actualPitchClasses:actual});
  for(let low=0;low<3;low++){
   const high=low+1,gap=row[high]-row[low];
   if(gap<=0)issue('crossing',i,getPart(low,high),{gap});
   else if(low>0&&gap>12)issue('spacing',i,getPart(low,high),{gap});
  }
  if(!i)continue;
  const prev=rows[i-1],deltas=row.map((n,index)=>n-prev[index]);
  for(let j=1;j<4;j++)if(Math.abs(deltas[j])>LIMIT)
   issue('leap',i,[PARTS[j]],{fromMidi:prev[j],toMidi:row[j],limitSemitones:LIMIT});
  for(let low=0;low<3;low++){
   const high=low+1;
   if(row[low]>prev[high]||row[high]<prev[low])
    issue('overlap',i,getPart(low,high));
  }
  for(let low=0;low<3;low++)for(let high=low+1;high<4;high++){
   const a=pc(prev[high]-prev[low]),b=pc(row[high]-row[low]);
   if((a===0||a===7)&&a===b&&deltas[low]!==0&&Math.sign(deltas[low])===Math.sign(deltas[high]))
    issue('parallel',i,getPart(low,high),{semitoneClass:a});
  }
  for(const [tag,pitchClass,delta] of s.tendencies[i-1]??[]){
   for(let j=0;j<4;j++)if(pc(prev[j])===pitchClass&&deltas[j]!==delta)
    issue(tag,i,[PARTS[j]],{fromMidi:prev[j],toMidi:row[j],expectedMidi:prev[j]+delta});
  }
 }
 const good=(...tags)=>!issues.some(i=>tags.includes(i.tag));
 return freeze({submitted,figures:good('figure'),shape:good('crossing','spacing'),overlap:good('overlap'),
  leap:good('leap'),parallel:good('parallel'),tendency:good('leading','seventh'),issues,passed:issues.length===0});
}

export function auditionPlan(id,draft=null,scope='all'){
 const s=get(id);
 if(!s||!SCOPES.includes(scope)||(draft!==null&&(!draftBrand.has(draft)||draft.caseId!==id)))return null;
 const {slots,tickMs,durationMs}=s.pub,events=[];
 for(const frame of slots){
  const midi=pitches(frame,draft);
  for(const [i,part] of PARTS.entries()){
   if(midi[i]===null||!(scope==='all'||scope===part||(scope==='upper'&&part!=='bass')))continue;
   const {index,atTick,endTick,atMs,endMs}=frame;
   events.push({id:part+'-'+index,part,slot:index,midi:midi[i],atTick,endTick,atMs,endMs,durationMs:endMs-atMs,
    hz:440*2**((midi[i]-69)/12)});
  }
 }
 return freeze({id,scope,durationMs,tickMs,events});
}
