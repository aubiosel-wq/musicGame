// Optional navigation only. This file never reads or mutates lesson runtime, scores or storage.
const steps=[
 {id:'species-counterpoint',label:'第一类 · 一对一',note:'先听两条声部独立移动，比较相邻的完全音程。到室后选择「一对一」。',anchor:'#sc-species-one'},
 {id:'counterpoint-gallery',label:'第二类 · 二对一',note:'让强拍保持协和，在弱拍写出经过音。'},
 {id:'species-counterpoint',label:'第三类 · 四对一',note:'前段一小节写四个位置，区分强拍和经过运动。到室后选择「四对一」。',anchor:'#sc-species-four'},
 {id:'suspension-workshop',label:'第四类局部 · 写延留音',note:'让准备音越线，在强拍形成不协和，再在同一低音上向下级进解决。'},
 {id:'florid-counterpoint',label:'第五类 · 混合节奏',note:'在同一条对位旋律里结合不同时值、经过音和真正的延留。'},
 {id:'tie-engraving',label:'补练 · 延音记谱',note:'需要先认识延音弧？这里只练时值写法与同音跨接，不是第四类对位。',optional:true},
];
export function counterpointPathEntries(registry,current){
 const rooms=new Map(registry.map(room=>[room.id,room]));
 return steps.flatMap(step=>{
  const room=rooms.get(step.id);if(!room)return [];
  const here=current===step.id;
  const href=here?(step.anchor||null):'./'+room.file+(step.anchor||'');
  return [{...step,title:room.title,here,href}];
 });
}
function element(doc,tag,text){
 const e=doc.createElement(tag);if(text)e.textContent=text;return e;
}
function draw(details,entries){
 const doc=details.ownerDocument,nav=element(doc,'nav'),list=element(doc,'ul');
 nav.setAttribute('aria-label','对位建议路线');
 for(const step of entries){
  const row=element(doc,'li'),item=element(doc,step.href?'a':'div');
  row.dataset.pathStep=step.id;
  if(step.optional)row.dataset.pathOptional='';
  if(step.href)item.href=step.href;
  else item.setAttribute('aria-current','page');
  item.append(element(doc,'strong',step.label),element(doc,'span',step.title+(step.here?' · 当前房间':'')),element(doc,'small',step.note));
  row.append(item);list.append(row);
 }
 nav.append(list);details.querySelector('[data-path-content]').replaceChildren(nav);
}
function attach(details){
 async function populate(){
  if(!details.open||details.dataset.pathState==='ready'||details.dataset.pathState==='loading')return;
  details.dataset.pathState='loading';
  const content=details.querySelector('[data-path-content]');
  try{
   const {FIELD_STUDIES}=await import('./field-studies.js');
   const entries=counterpointPathEntries(FIELD_STUDIES,details.dataset.counterpointPath);
   if(entries.length)draw(details,entries);
   else content.textContent='本版本没有已登记的对位房间。';
   details.dataset.pathState='ready';
  }catch{
   content.textContent='对位路线暂未载入。可关闭后再打开，或从学院图谱找房间。';
   details.dataset.pathState='error';
  }
 }
 details.addEventListener('toggle',populate);
 if(details.open)populate();
}
if(typeof document!=='undefined')document.querySelectorAll('details[data-counterpoint-path]').forEach(attach);
