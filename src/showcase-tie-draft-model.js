import {STOPS,readShowcase,tokenOK} from './showcase-journey-model.js';
import {CASES,assess,validDraft} from './tie-engraving-model.js';

// Separate, bounded sessionStorage document. The route's done envelope is
// never rewritten by this module; nothing here is a grade or audio receipt.
export const TIE_DRAFT_KEY='overtone-showcase-tie-draft-v1';
const ROOM='tie-engraving', VERSION=1, LIMIT=4096;
const fields=['version','room','token','mode','guideRows','transferRows'];
const indexOf = mode => mode==='guide' ? 0 : mode==='transfer' ? 1 : -1;
const object = value => !!value && typeof value==='object' && !Array.isArray(value);
const exact = (value,names) => object(value) && Object.keys(value).length===names.length &&
  names.every(k=>Object.hasOwn(value,k));

export function canUseTieDraft(routeState,token){
  if(!tokenOK(token))return false;
  const route=readShowcase(routeState);
  return route?.token===token && STOPS[route.done.length]?.id===ROOM;
}

const blank=token=>({version:VERSION,room:ROOM,token,mode:'guide',guideRows:[],transferRows:[]});
export function emptyTieDraft(routeState,token){
  return canUseTieDraft(routeState,token)?blank(token):null;
}

function parse(raw){
  try{
    if(typeof raw==='string')return raw.length<=LIMIT?JSON.parse(raw):null;
    return object(raw)?raw:null;
  }catch{return null;}
}

export function belongsToTieDraft(raw,token){
  if(!tokenOK(token))return false;
  const draft=parse(raw);
  return object(draft) && draft.version===VERSION && draft.room===ROOM && draft.token===token;
}

function copyRows(mode,list){
  const c=CASES[indexOf(mode)];
  if(!c||!Array.isArray(list)||list.length>2*c.bar)return null;
  // Array.from visits holes, unlike Array#every, so malformed sparse rows
  // cannot become an apparently valid draft by skipping validation paths.
  const rows=Array.from(list);
  if(!rows.every(r=>exact(r,['at','length','tie'])&&typeof r.tie==='boolean')||!validDraft(c,rows))return null;
  return rows.map(({at,length,tie})=>({at,length,tie})).sort((a,b)=>a.at-b.at);
}
const gate=(mode,guideRows)=>mode==='transfer'&&assess(CASES[0],guideRows).passed?'transfer':'guide';

export function readTieDraft(raw,routeState,token){
  if(!canUseTieDraft(routeState,token))return null;
  const x=parse(raw);
  if(!exact(x,fields)||x.version!==VERSION||x.room!==ROOM||x.token!==token||indexOf(x.mode)<0)return null;
  const guideRows=copyRows('guide',x.guideRows),transferRows=copyRows('transfer',x.transferRows);
  if(!guideRows||!transferRows)return null;
  return {version:VERSION,room:ROOM,token,mode:gate(x.mode,guideRows),guideRows,transferRows};
}

export function updateTieDraft(draft,routeState,token,action){
  if(!canUseTieDraft(routeState,token))return null;
  const next=readTieDraft(draft,routeState,token)??blank(token);
  const {kind,mode,rows}=action??{};
  if(indexOf(mode)<0)return next;
  if(kind==='mode'){
    next.mode=gate(mode,next.guideRows);
  }else if(kind==='rows'&&mode===next.mode){
    const material=copyRows(mode,rows);
    if(material){
      next[mode+'Rows']=material;
      next.mode=gate(next.mode,next.guideRows);
    }
  }
  return next;
}

export function encodeTieDraft(draft,routeState,token){
  const safe=readTieDraft(draft,routeState,token);
  return safe?JSON.stringify(safe):null;
}
