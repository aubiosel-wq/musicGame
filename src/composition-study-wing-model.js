import {FIELD_STUDIES} from './field-studies.js';
import {CAMPUS_REFERENCE_FILES} from './campus-reference-files.js';

export const COMPOSITION_GALLERIES=Object.freeze([
 Object.freeze({id:'structure',title:'结构与对位'}),
 Object.freeze({id:'orchestration',title:'音色与配器'}),
 Object.freeze({id:'portfolio',title:'写作与作品集'}),
]);
export const COMPOSITION_STATES=Object.freeze({
 'software-slice':'软件已验证的局部练习',partial:'有练习，证据不完整',next:'尚待开发',external:'需真人导师或课外验证',
});
const SLOTS=new Set(COMPOSITION_GALLERIES.map(g=>g.id));
const ROOMS=new Map(FIELD_STUDIES.map(r=>[r.id,r]));
const GRAPHIC_ACTIVITY=Object.freeze({
 activityId:'arcade-graphic-score-plinth',file:'composition-practice-arcade.html',
 label:'去作曲工坊长廊练图形谱',
 instruction:'在长廊选北向，到中庭后自己打开「图形谱交接台」。让作者指定的方向决定时间，写两份实际发声不同的短实现。这个局部练习不替代独立创作及试排。',
});
const GRID='https://college.berklee.edu/sites/default/files/2026-05/2026f-composition-degree-grid.pdf#page=1';
const SAFE_BLOCKS=['major','major-specific-core'];
const MAJOR_COURSES=Object.freeze({
 'ISKB-211':1,'ISKB-212':1,'CM-221':2,'CP-215':2,'CM-231':2,'MLAN-311':2,'CM-311':2,'CM-312':2,'CM-441':2,
 'MLAN-312':2,'CM-398':1,'CM-497':1,'CM-498':2,'CM-490':2,'MAJOR-ELECTIVES':8,'COMPOSITION-PORTFOLIO':0,
});
const SUPPORT_COURSES=Object.freeze({
 'ET-231':2,'ET-232':2,'COND-211-OR-COND-216':1,'COND-212-OR-COND-217':1,'LMSC-LEVEL-200-PLUS':3,
 'LSOC-OR-ASOC':3,'MHIS-251':2,'MHIS-252':2,'LIBERAL-ARTS-AFRICANA-ELECTIVES':6,
});
const isText=(x,m=500)=>typeof x==='string'&&x.trim().length>0&&x.length<=m;
const isId=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,75}$/.test(x);
const isRecord=x=>Boolean(x&&typeof x==='object'&&!Array.isArray(x));
function sourceLink(raw){
 if(!isText(raw,512))return null;
 try{
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.hostname!=='college.berklee.edu'||u.port||u.username||u.password)return null;
  if(!/^\/(academics\/|courses\/|composition\/|liberal-arts\/|sites\/default\/files\/)/.test(u.pathname))return null;
  return u.href;
 }catch{return null;}
}
export function readCompositionStudyWing(payload){
 if(!isRecord(payload)||payload.version!=='2026F'||!Array.isArray(payload.slots)||payload.slots.length!==25)return null;
 const grid=typeof payload.source==='string'?payload.source:payload.source?.url;
 if(grid!==GRID)return null;
 const ids=new Set(),evidenceIds=new Set(),slots=[];
 for(const slot of payload.slots){
  if(!isRecord(slot)||!isId(slot.id)||ids.has(slot.id)||!SLOTS.has(slot.gallery)||!SAFE_BLOCKS.includes(slot.block)||
     !Number.isInteger(slot.credits)||slot.credits<0||slot.credits>12||!isText(slot.title,240)||!isText(slot.scopeNote,900)||!Array.isArray(slot.targets)||slot.targets.length===0||slot.targets.length>20)return null;
  ids.add(slot.id);
  const targets=[];
  for(const t of slot.targets){
   if(!isRecord(t)||!isId(t.id)||evidenceIds.has(t.id)||!Object.hasOwn(COMPOSITION_STATES,t.status)||
      !isText(t.action,800)||!isText(t.limit,900)||!Array.isArray(t.evidence)||t.evidence.length>12)return null;
   evidenceIds.add(t.id);
   const seen=new Set(),evidence=[];
   for(const e of t.evidence){
    const room=ROOMS.get(e?.roomId);
    if(!room||!isText(e?.criterion,900)||seen.has(room.id)||Object.hasOwn(e,'activityId')||Object.hasOwn(e,'preparationActivity'))return null;
    seen.add(room.id);evidence.push({roomId:room.id,title:room.title,href:'/'+room.file,criterion:e.criterion});
   }
   if(t.status==='software-slice'&&!evidence.length)return null;
   let preparationActivity;
   if(Object.hasOwn(t,'preparationActivity')){
    const a=t.preparationActivity;
    if(slot.id!=='CM-312'||slot.code!=='CM-312'||t.id!=='composing-workshop'||t.status!=='next'||evidence.length||
       !isRecord(a)||![Object.prototype,null].includes(Object.getPrototypeOf(a))||
       Reflect.ownKeys(a).length!==1||!Object.hasOwn(a,'activityId')||a.activityId!==GRAPHIC_ACTIVITY.activityId||
       !CAMPUS_REFERENCE_FILES.includes(GRAPHIC_ACTIVITY.file)||ROOMS.has(GRAPHIC_ACTIVITY.file.slice(0,-5)))return null;
    const {activityId,label,instruction,file}=GRAPHIC_ACTIVITY;
    preparationActivity={activityId,label,instruction,href:'/'+file};
   }
   targets.push({id:t.id,action:t.action,limit:t.limit,status:t.status,evidence,...preparationActivity&&{preparationActivity}});
  }
  slots.push({id:slot.id,code:isText(slot.code,96)?slot.code:null,title:slot.title,gallery:slot.gallery,block:slot.block,
   term:isText(slot.term,100)?slot.term:null,credits:slot.credits,scopeNote:slot.scopeNote,courseHref:sourceLink(slot.courseHref),targets});
 }
 const major=slots.filter(x=>x.block==='major'),support=slots.filter(x=>x.block==='major-specific-core');
 const equalsPlan=(rows,expected)=>rows.length===Object.keys(expected).length&&
  Object.entries(expected).every(([code,credits])=>rows.some(x=>x.id===code&&x.code===code&&x.credits===credits));
 if(!equalsPlan(major,MAJOR_COURSES)||!equalsPlan(support,SUPPORT_COURSES))return null;
 return {source:GRID,scopeNote:isText(payload.scopeNote,1200)?payload.scopeNote:null,slots};
}
export function selectCompositionGallery(record,id){
 if(!SLOTS.has(id)||!Array.isArray(record?.slots))return [];
 return record.slots.filter(s=>s.gallery===id);
}
