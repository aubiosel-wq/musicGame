// Both contexts use the same sounding diminished seventh. Only the written
// destination and the high lane's join determine this limited exercise.
const freeze=value=>{
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  Object.values(value).forEach(freeze);Object.freeze(value);
 }
 return value;
};
const ids=['low','lower','upper','high'];
const labels=['低声部','内声部一','内声部二','高声部'];
const continuity=freeze([
 {id:'hold',label:'保持最高声部原音，跨过接缝'},
 {id:'attack',label:'最高声部在接缝重新起音'},
]);
const notes=[
 [50,'D3'],[51,'D♯3'],[52,'E3'],[53,'F3'],[54,'F♯3'],[55,'G3'],[56,'G♯3'],
 [57,'A3'],[58,'B♭3'],[59,'B3'],[60,'C4'],[61,'C♯4'],[62,'D4'],[63,'E♭4'],[64,'E4'],
 [65,'F4'],[66,'F♯4'],[67,'G4'],[68,'A♭4'],[70,'B♭4'],[71,'B4'],[72,'C5'],
 [73,'D♭5'],[74,'D5'],[76,'E5'],[77,'F5'],[78,'F♯5'],
];
const pitchNames=new Map(notes);
const pitch=midi=>({midi,name:pitchNames.get(midi)});
const choose=(values)=>values.map(midi=>({id:String(midi),...pitch(midi)}));
const cases=freeze({
 guide:{
  id:'guide',title:'铜桥 · C 大调／E 小调',bpm:100,centerMs:1200,targetMs:1200,
  center:[51,57,66,72],choices:[[53,52,50],[58,55,56],[65,67,68],[71,73,72]],
  contexts:[
   {id:'common',label:'原和声 C/E · 共同音返回',target:'C/E',brief:'这一份谱回到 C 大调主三和弦第一转位（C/E）。最高声部连接同一个实音，不重起；按写定的相邻音域，让两个内声部各回到本音区的 G。'},
   {id:'applied',label:'目标 Em · 导七和弦解决',target:'Em',brief:'这一份谱用 D♯°7 导向 E 小调主三和弦。低声部的 D♯ 上行到主音；最高声部的和弦七音下行到下一和弦的相邻音，内声部在各自音区解决。'},
  ],
  targets:{common:{pitches:[52,55,67,72],continuity:'hold'},applied:{pitches:[52,55,67,71],continuity:'attack'}},
 },
 transfer:{
  id:'transfer',title:'石桥 · F 大调／A 小调',bpm:125,centerMs:960,targetMs:960,
  center:[56,62,71,77],choices:[[57,54,58],[61,63,60],[72,73,70],[78,77,76]],
  contexts:[
   {id:'applied',label:'目标 Am · 导七和弦解决',target:'Am',brief:'这一份谱用 G♯°7 导向 A 小调主三和弦。低声部的 G♯ 上行到主音；最高声部的和弦七音下行到下一和弦的相邻音，内声部在各自音区解决。'},
   {id:'common',label:'原和声 F/A · 共同音返回',target:'F/A',brief:'这一份谱回到 F 大调主三和弦第一转位（F/A）。最高声部连接同一个实音，不重起；按写定的相邻音域，让两个内声部各回到本音区的 C。'},
  ],
  targets:{common:{pitches:[57,60,72,77],continuity:'hold'},applied:{pitches:[57,60,72,76],continuity:'attack'}},
 },
});
const publicCases=freeze(Object.fromEntries(Object.entries(cases).map(([key,c])=>[
 key,{
  id:c.id,title:c.title,bpm:c.bpm,centerMs:c.centerMs,targetMs:c.targetMs,
  contexts:c.contexts,contextOrder:c.contexts.map(context=>context.id),continuities:continuity,
  voices:ids.map((id,i)=>({id,label:labels[i],center:pitch(c.center[i]),choices:choose(c.choices[i])})),
 },
])));
const allDrafts=new WeakSet();
const draftOf=draft=>{const copy=freeze(draft);allDrafts.add(copy);return copy;};
const sourceCase=id=>typeof id==='string'&&Object.hasOwn(cases,id)?cases[id]:null;
const supportsContext=(c,id)=>!!c&&typeof id==='string'&&Object.hasOwn(c.targets,id);

export function getDiminishedCase(id){
 return sourceCase(id)?publicCases[id]:null;
}
export function createDiminishedDraft(caseId,contextId){
 if(!supportsContext(sourceCase(caseId),contextId))return null;
 return draftOf({caseId,contextId,route:Object.fromEntries(ids.map(v=>[v,null])),continuity:null});
}
export function updateDiminishedDraft(draft,action){
 if(!allDrafts.has(draft))return null;
 const {field,voice,value}=action??{};
 if(field==='pitch'){
  const related=getDiminishedCase(draft.caseId).voices.find(v=>v.id===voice);
  if(!related||(value!==null&&!related.choices.some(p=>p.id===value))||draft.route[voice]===value)return draft;
  return draftOf({...draft,route:{...draft.route,[voice]:value}});
 }
 if(field==='continuity'&&(value===null||continuity.some(c=>c.id===value))&&value!==draft.continuity)
  return draftOf({...draft,continuity:value});
 return draft;
}
export function gradeDiminishedDraft(draft){
 if(!allDrafts.has(draft))return null;
 const c=cases[draft.caseId],target=c.targets[draft.contextId];
 const complete=draft.continuity!==null&&ids.every(id=>draft.route[id]!==null);
 const pitches=Object.fromEntries(ids.map((id,i)=>[id,draft.route[id]===String(target.pitches[i])]));
 const retainsHighPitch=draft.route.high===String(c.center[3]);
 const playable=complete&&(draft.continuity!=='hold'||retainsHighPitch);
 const joins=draft.continuity===target.continuity&&(draft.continuity!=='hold'||retainsHighPitch);
 return freeze({
  complete,playable,pass:complete&&playable&&joins&&Object.values(pitches).every(Boolean),
  pitches,continuity:joins,retainsHighPitch,
  commonMidi:draft.contextId==='common'?c.center[3]:null,
 });
}

export function getDiminishedPlan(caseId,contextId,mode,draft){
 const c=sourceCase(caseId);
 if(!supportsContext(c,contextId)||!['center','reference','draft'].includes(mode))return null;
 const {bpm,centerMs,targetMs}=c,centerOnly=mode==='center';
 let route=c.targets[contextId];
 if(mode==='draft'){
  if(!allDrafts.has(draft)||draft.caseId!==caseId||draft.contextId!==contextId||!gradeDiminishedDraft(draft).playable)return null;
  route={pitches:ids.map(v=>Number(draft.route[v])),continuity:draft.continuity};
 }
 const durationMs=centerOnly?centerMs:centerMs+targetMs;
 const events=[];
 ids.forEach((voice,i)=>{
  const held=!centerOnly&&voice==='high'&&route.continuity==='hold';
  events.push({voice,midi:c.center[i],startMs:0,endMs:held?durationMs:centerMs});
  if(!centerOnly&&!held)events.push({voice,midi:route.pitches[i],startMs:centerMs,endMs:durationMs});
 });
 return freeze({caseId,contextId,mode,bpm,centerMs,durationMs,events});
}
