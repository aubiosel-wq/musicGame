// Exact integer slots in fictional training terms. No calendar or legal inference.
export const DURATION=6;
export const SLOTS=Object.freeze(Array.from({length:25},(_,i)=>i));
export const STARTS=Object.freeze(SLOTS.slice(0,25-DURATION));
export const CHANNELS=Object.freeze({archive:'公开档案页',class:'封闭课堂'});

function card(id,object,channel,start,end,label){
  return Object.freeze({id,object,channel,start,end,label});
}
function scenario(id,title,caption,prefix,workRange,masterRange,foilRange,proposedStart){
  const tag=prefix.toUpperCase(),work='W-M450-'+tag,master='R-M450-'+tag+'-A';
  const request=Object.freeze({channel:'archive',work,master,duration:DURATION,proposedStart});
  const cards=Object.freeze({
    work:Object.freeze([
      card(prefix+'-work',work,'archive',...workRange,'作品·档案页凭条'),
      card(prefix+'-work-foil',work,'class',...foilRange,'作品·课堂凭条'),
    ]),
    master:Object.freeze([
      card(prefix+'-master',master,'archive',...masterRange,'录音 A·档案页凭条'),
      card(prefix+'-master-foil','R-M450-'+tag+'-B','archive',...foilRange,'录音 B·档案页凭条'),
    ]),
  });
  return Object.freeze({id,title,caption,request,cards});
}
export const CASES=Object.freeze({
  guide:scenario('guide','灯影放映 · 引导',
    '为公开档案页排六格连续放映。沿两条轨选准凭条，再比较候选开场是否落在同一段共同范围内。',
    'g',[2,13],[7,17],[1,20],6),
  transfer:scenario('transfer','折页放映 · 迁移',
    '沿用连续六格的要求，重新核对另一份作品与录音。即使两份文件各自够长，也要核实两条许可范围能否同时覆盖整场。',
    't',[5,14],[9,18],[3,22],9),
});
const LAYERS=Object.freeze(['work','master']);
const CARD_IDS=Object.fromEntries(LAYERS.map(layer=>[layer,
  new Set(Object.values(CASES).flatMap(c=>c.cards[layer].map(d=>d.id)))
]));
const FIELDS=Object.freeze(['work','master','intersectionStart','intersectionEnd','decision','start']);
const matchingCase=id=>typeof id==='string'&&Object.hasOwn(CASES,id)?CASES[id]:null;
const slotOrNull=n=>n===null||SLOTS.includes(n);
const startOrNull=n=>n===null||STARTS.includes(n);
const evidenceOrNull=(layer,id)=>id===null||CARD_IDS[layer].has(id);
const decisionOrNull=v=>v===null||v==='book'||v==='hold';

function supported(draft){
  if(draft===null||typeof draft!=='object'||Array.isArray(draft)
      ||![Object.prototype,null].includes(Object.getPrototypeOf(draft))
      ||Reflect.ownKeys(draft).length!==FIELDS.length
      ||!FIELDS.every(k=>Object.hasOwn(Object.getOwnPropertyDescriptor(draft,k)??{},'value')))return false;
  return evidenceOrNull('work',draft.work)&&evidenceOrNull('master',draft.master)
    &&slotOrNull(draft.intersectionStart)&&slotOrNull(draft.intersectionEnd)
    &&decisionOrNull(draft.decision)&&startOrNull(draft.start)
    &&(draft.decision==='book'||draft.start===null);
}
const update=(draft,patch)=>Object.entries(patch).some(([k,v])=>draft[k]!==v)
  ?Object.freeze({...draft,...patch}):draft;

export function createDraft(caseId){
  return matchingCase(caseId)?Object.freeze({work:null,master:null,intersectionStart:null,intersectionEnd:null,decision:null,start:null}):null;
}
export function setEvidence(draft,layer,cardId){
  if(!supported(draft)||!LAYERS.includes(layer)||!evidenceOrNull(layer,cardId))return draft;
  return update(draft,{[layer]:cardId});
}
export function setIntersection(draft,start,end){
  if(!supported(draft)||!slotOrNull(start)||!slotOrNull(end))return draft;
  return update(draft,{intersectionStart:start,intersectionEnd:end});
}
export function setDecision(draft,decision,start=null){
  if(!supported(draft)||!decisionOrNull(decision)||!startOrNull(start)||(decision!=='book'&&start!==null))return draft;
  return update(draft,{decision,start});
}

const matches=(permission,layer,request)=>Boolean(permission
  &&permission.object===request[layer]&&permission.channel===request.channel);
const interval=(start,end)=>Object.freeze({start,end});
function intersect(a,b){
  if(!a||!b)return null;
  const start=Math.max(a.start,b.start),end=Math.min(a.end,b.end);
  return start<end?interval(start,end):null;
}
const contains=(scope,requested)=>Boolean(scope&&requested
  &&requested.start>=scope.start&&requested.end<=scope.end);

const EMPTY=Object.freeze({complete:false,passed:false,workOK:false,masterOK:false,intersectionOK:false,
  decisionOK:false,workCovers:null,masterCovers:null,workWindowCovers:null,masterWindowCovers:null,
  overlap:null,selectedOverlap:null,requested:null});
export function evaluateDraft(caseId,draft){
  const c=matchingCase(caseId);
  if(!c||!supported(draft))return EMPTY;
  const selected=Object.fromEntries(LAYERS.map(layer=>[layer,c.cards[layer].find(x=>x.id===draft[layer])]));
  const workOK=matches(selected.work,'work',c.request),masterOK=matches(selected.master,'master',c.request);
  const overlap=intersect(...LAYERS.map(layer=>c.cards[layer].find(x=>matches(x,layer,c.request))));
  const selectedOverlap=intersect(selected.work,selected.master);
  const requested=draft.decision==='book'&&draft.start!==null?interval(draft.start,draft.start+c.request.duration):null;
  const workWindowCovers=requested?contains(selected.work,requested):null;
  const masterWindowCovers=requested?contains(selected.master,requested):null;
  const workCovers=requested?workOK&&workWindowCovers:null;
  const masterCovers=requested?masterOK&&masterWindowCovers:null;
  const complete=Boolean(selected.work&&selected.master
    &&draft.intersectionStart!==null&&draft.intersectionEnd!==null
    &&(draft.decision==='hold'||requested));
  const intersectionOK=Boolean(overlap&&draft.intersectionStart===overlap.start&&draft.intersectionEnd===overlap.end);
  // The right endpoint is excluded, so equality at finish preserves all requested slots.
  const fits=Boolean(overlap&&overlap.end-overlap.start>=c.request.duration);
  const decisionOK=fits?contains(overlap,requested):draft.decision==='hold';
  return Object.freeze({complete,passed:complete&&workOK&&masterOK&&intersectionOK&&decisionOK,
    workOK,masterOK,intersectionOK,decisionOK,workCovers,masterCovers,workWindowCovers,masterWindowCovers,
    overlap,selectedOverlap,requested});
}
