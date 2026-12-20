// Original synthetic score and local gesture clocks, not an archive recording.
// Direction only comes from the documented meri/kari contrast. The two modeled
// pitch offsets are illustrative audio parameters, not physical degrees or tuning.
const freeze=value=>{
 if(value&&typeof value==='object'&&!Object.isFrozen(value)){
  Object.values(value).forEach(freeze);
  Object.freeze(value);
 }
 return value;
};
const TICKS=12;
const KEYS=freeze(['depart','reach','leave','home']);
const GESTURES=freeze(['meri','kari']);
const BREATHS=freeze(['continuous','reattack']);
const SCOPES=['mix','tube','reference','neutral'];
const OFFSET=freeze({meri:-90,kari:70});
const RENDER=freeze({tube:{wave:'triangle',gain:.108,attackMs:22,releaseMs:36},
 reference:{wave:'sine',gain:.045,attackMs:8,releaseMs:35}});
const hz=(midi,cents)=>440*2**((midi-69)/12+cents/1200);

function makeEvent(tickMs,id,role,midi,mask,atTick,endTick,points){
 const startMs=atTick*tickMs,endMs=endTick*tickMs;
 return {id,role,midi,mask,atTick,endTick,startMs,endMs,durationMs:endMs-startMs,
  ...RENDER[role],knots:points.map(([at,cents])=>({atTick:at,atMs:at*tickMs,cents,hz:hz(midi,cents)}))};
}
function study(id,title,tickMs,glyph,mask,baseMidi,tone,window,homeBy,seamTick,basal){
 const [atTick,endTick]=tone;
 const reference=basal.map(([a,b],i)=>makeEvent(tickMs,'reference-'+i,'reference',baseMidi-12,null,a,b,[[a,0],[b,0]]));
 return {id,title,ticks:TICKS,tickMs,durationMs:TICKS*tickMs,
  fingering:{glyph,mask,baseMidi,open:Array.from({length:5},(_,i)=>Boolean(mask&(1<<i)))},
  tone:{atTick,endTick,atMs:atTick*tickMs,endMs:endTick*tickMs},
  window:{atTick:window[0],endTick:window[1],goal:window[2]},homeBy,seamTick,
  tickOptions:Array.from({length:endTick-atTick+1},(_,i)=>atTick+i),
  gestures:GESTURES,breaths:BREATHS,reference};
}
const STUDIES=freeze({
 guide:study('guide','导练 · 竹下回声',220,'ロ',0,62,[1,10],[4,6,'lower'],9,5,
  [[0,1],[4,5],[6,7],[10,11]]),
 transfer:study('transfer','迁移 · 暮光水纹',270,'チ',7,69,[2,11],[6,8,'higher'],10,7,
  [[0,1],[6,7],[8,9],[11,12]]),
});
export const getStudy=id=>typeof id==='string'&&Object.hasOwn(STUDIES,id)?STUDIES[id]:null;
const exact=(obj,keys)=>Boolean(obj&&typeof obj==='object'
 &&(Object.getPrototypeOf(obj)===Object.prototype||Object.getPrototypeOf(obj)===null)
 &&Reflect.ownKeys(obj).length===keys.length&&keys.every(key=>Object.hasOwn(obj,key)));
const allowed=(value,options)=>value===null||options.includes(value);
const brands=new WeakSet();
function draftOf(caseId,gesture,breath,knots){
 const result=freeze({caseId,gesture,breath,knots});
 brands.add(result);
 return result;
}
export function emptyDraft(id){
 return getStudy(id)?draftOf(id,null,null,{depart:null,reach:null,leave:null,home:null}):null;
}
const matches=(id,draft)=>brands.has(draft)&&draft.caseId===id;
export function update(id,draft,action){
 const s=getStudy(id);
 if(!s||!matches(id,draft)||!action||typeof action!=='object')return null;
 const {type,value,key}=action;
 if(type==='gesture'&&exact(action,['type','value'])&&allowed(value,GESTURES))
  return value===draft.gesture?draft:draftOf(id,value,draft.breath,draft.knots);
 if(type==='breath'&&exact(action,['type','value'])&&allowed(value,BREATHS))
  return value===draft.breath?draft:draftOf(id,draft.gesture,value,draft.knots);
 if(type==='knot'&&exact(action,['type','key','value'])&&KEYS.includes(key)&&allowed(value,s.tickOptions))
  return value===draft.knots[key]?draft:draftOf(id,draft.gesture,draft.breath,{...draft.knots,[key]:value});
 return null;
}

export function grade(id,draft){
 const s=getStudy(id);
 if(!s||!matches(id,draft))return null;
 const {knots,gesture,breath:written}=draft,{depart,reach,leave,home:neutralAt}=knots;
 const filled=KEYS.every(k=>knots[k]!==null);
 const complete=filled&&gesture!==null&&written!==null;
 const ordered=filled&&depart<reach&&reach<leave&&leave<neutralAt;
 const neutralAttack=ordered&&depart>s.tone.atTick;
 const window=ordered&&reach<=s.window.atTick&&leave>=s.window.endTick;
 const home=ordered&&neutralAt<=s.homeBy;
 const timing=ordered&&neutralAttack&&window&&home;
 const direction=gesture===(s.window.goal==='lower'?'meri':'kari');
 const breath=written==='continuous';
 return freeze({complete,direction,timing,breath,ordered,neutralAttack,window,home,
  passed:complete&&direction&&timing&&breath});
}
const phasePoints=(s,draft)=>{
 const {atTick,endTick}=s.tone;
 if(!draft)return [[atTick,0],[endTick,0]];
 const {depart,reach,leave,home}=draft.knots,off=OFFSET[draft.gesture];
 return [...new Map([[atTick,0],[depart,0],[reach,off],[leave,off],[home,0],[endTick,0]])];
};
function centsAt(points,tick){
 if(tick<=points[0][0])return points[0][1];
 for(let i=1;i<points.length;i++){
  const [a,x]=points[i-1],[b,y]=points[i];
  if(tick<=b)return x+(y-x)*(tick-a)/(b-a);
 }
 return points.at(-1)[1];
}
function segment(points,start,end){
 return [[start,centsAt(points,start)],...points.filter(([t])=>start<t&&t<end),[end,centsAt(points,end)]];
}

export function poseAt(id,draft,absoluteMs){
 const s=getStudy(id),g=grade(id,draft);
 if(!s||!g||!Number.isFinite(absoluteMs)||absoluteMs<0||absoluteMs>s.durationMs)return null;
 const tick=absoluteMs/s.tickMs;
 if(tick<s.tone.atTick)return freeze({phase:'before',amount:0,active:false});
 if(tick>=s.tone.endTick)return freeze({phase:'after',amount:0,active:false});
 if(!g.complete||!g.ordered)return freeze({phase:'unwritten',amount:0,active:false});
 const {depart,reach,leave,home}=draft.knots;
 const phase=tick<depart||tick>=home?'neutral':tick<reach?'out':tick<leave?'hold':'return';
 const delta=centsAt(phasePoints(s,draft),tick);
 return freeze({phase,amount:delta/Math.abs(OFFSET[draft.gesture]),active:true});
}

export function auditionPlan(id,draft=null,scope='mix'){
 const s=getStudy(id);
 if(!s||!SCOPES.includes(scope)||(draft!==null&&!matches(id,draft)))return null;
 const g=draft?grade(id,draft):null;
 const events=scope==='tube'?[]:[...s.reference];
 const canSound=scope==='neutral'||((scope==='tube'||scope==='mix')&&g?.complete&&g.ordered);
 let tubeAttacks=0;
 if(canSound){
  const written=scope==='neutral'?null:draft,points=phasePoints(s,written);
  const {atTick,endTick}=s.tone,{baseMidi,mask}=s.fingering;
  const boundaries=written?.breath==='reattack'?[atTick,s.seamTick,endTick]:[atTick,endTick];
  for(let i=1;i<boundaries.length;i++){
   const a=boundaries[i-1],b=boundaries[i];
   events.push(makeEvent(s.tickMs,'tube-'+tubeAttacks,'tube',baseMidi,mask,a,b,segment(points,a,b)));
   tubeAttacks++;
  }
 }
 events.sort((a,b)=>a.atTick-b.atTick||a.id.localeCompare(b.id));
 return freeze({id,scope,durationMs:s.durationMs,tickMs:s.tickMs,events,tubeAttacks});
}
