// Local transfer of four chair roles only, not a stored assessment, score, or
// authority. The controller owns valid input intent, storage consumption and time.
import {grade as gradeDivisi} from './violin-divisi-studio-model.js';
import {emptyDraft as emptyUnison} from './violin-unison-handoff-model.js';

export const CHAIR_HANDOFF_KEY='overtone-violin-chair-handoff-v1';
export const CHAIR_HANDOFF_TTL_MS=600000;
const PREFIX='#chair-handoff=';
const TOKEN_LENGTH=32;
const MAX_BYTES=160;
const PLAYERS=['p1','p2','p3','p4'];
const SOURCE_TAKES=['a','b'];
const SOURCE_METHODS=['double','divisi','blocked'];
const SOURCE_ASSIGNMENTS=['both','low','high'];
const RECEIPT_KEYS=['v','token','expiresAt','roles'];
const checks=new WeakMap();

const concrete=(o,key)=>{
 const d=Object.getOwnPropertyDescriptor(o,key);
 return !!d&&d.enumerable===true&&Object.hasOwn(d,'value');
};
function exact(o,keys){
 return !!o&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&
  Object.getOwnPropertyNames(o).length===keys.length&&Object.getOwnPropertySymbols(o).length===0&&
  keys.every(key=>concrete(o,key));
}
function sequence(a,n){
 return Array.isArray(a)&&Object.getPrototypeOf(a)===Array.prototype&&a.length===n&&
  Object.getOwnPropertyNames(a).length===n+1&&Object.getOwnPropertySymbols(a).length===0&&
  Array.from({length:n},(_,i)=>i).every(i=>concrete(a,i));
}
function readRoles(value){
 if(!sequence(value,4)||value.some(role=>role!=='low'&&role!=='high')||
  value.filter(role=>role==='low').length!==2)return null;
 return [...value];
}
function canonicalSource(id,draft){
 if(id!=='guide'||!exact(draft,['study','takes'])||draft.study!==id||!sequence(draft.takes,2))return null;
 for(const [i,take] of draft.takes.entries()){
  if(!exact(take,['id','slots'])||take.id!==SOURCE_TAKES[i]||!sequence(take.slots,2))return null;
  for(const slot of take.slots){
   if(!exact(slot,['method','players'])||!SOURCE_METHODS.includes(slot.method)||!sequence(slot.players,4)||
    slot.players.some(assignment=>!SOURCE_ASSIGNMENTS.includes(assignment)))return null;
  }
 }
 const grade=gradeDivisi(id,draft);
 if(!grade?.complete||!grade.pass)return null;
 const take=grade.takes.find(t=>t.id==='b'),slot=take?.slots[0];
 if(!take?.pass||!slot?.pass||slot.id!=='s1'||slot.method!=='divisi'||
  !slot.players.every((player,i)=>player.id===PLAYERS[i]&&player.physical===true))return null;
 const roles=readRoles(slot.players.map(p=>p.assignment));
 if(!roles)return null;
 // Include every graded choice, not just the handed-off B slot. This snapshot is
 // process-only, never serialized into the storage ticket or URL.
 const signature=JSON.stringify(draft.takes.map(t=>t.slots.map(s=>[s.method,[...s.players]])));
 return {roles,signature};
}

export function createSourceCheck(id,draft){
 const checked=canonicalSource(id,draft);
 if(!checked)return null;
 const proof=Object.freeze({});
 checks.set(proof,{draft,signature:checked.signature});
 return proof;
}
export function sourceHandoffRoles(id,draft,proof){
 const receipt=checks.get(proof);
 if(!receipt||receipt.draft!==draft)return null;
 const next=canonicalSource(id,draft);
 return next&&next.signature===receipt.signature?next.roles:null;
}
const safeTime=ms=>Number.isSafeInteger(ms)&&ms>=0;
const validToken=token=>typeof token==='string'&&token.length===TOKEN_LENGTH&&/^[0-9a-f]{32}$/.test(token);
export function handoffHash(token){
 return validToken(token)?PREFIX+token:null;
}
export function parseHandoffToken(hash){
 if(typeof hash!=='string'||hash.length!==PREFIX.length+TOKEN_LENGTH||!hash.startsWith(PREFIX))return null;
 const token=hash.slice(PREFIX.length);
 return validToken(token)?token:null;
}
const encode=(token,expiresAt,roles)=>JSON.stringify({v:1,token,expiresAt,roles});

export function createHandoffTicket(id,draft,proof,token,nowMs){
 if(!validToken(token)||!safeTime(nowMs))return null;
 const expiresAt=nowMs+CHAIR_HANDOFF_TTL_MS;
 if(!safeTime(expiresAt))return null;
 const roles=sourceHandoffRoles(id,draft,proof);
 return roles?encode(token,expiresAt,roles):null;
}
export function readHandoffTicket(raw,token,nowMs){
 if(typeof raw!=='string'||raw.length>MAX_BYTES||!validToken(token)||!safeTime(nowMs))return null;
 let ticket;
 try{ticket=JSON.parse(raw);}catch{return null;}
 if(!exact(ticket,RECEIPT_KEYS)||ticket.v!==1||ticket.token!==token||!safeTime(ticket.expiresAt)||
  ticket.expiresAt<=nowMs||ticket.expiresAt-nowMs>CHAIR_HANDOFF_TTL_MS)return null;
 const roles=readRoles(ticket.roles);
 // Canonical bytes also reject duplicate JSON keys, extra whitespace, alternate
 // encodings and implementation-dependent key order; our own writer is exact.
 return roles&&raw===encode(token,ticket.expiresAt,roles)?roles:null;
}

export function canApplyHandoffRoles(id,take,draft){
 return id==='guide'&&take==='a'&&exact(draft,['study','split','entries','cueTick'])&&
  draft.study===id&&draft.cueTick===null&&sequence(draft.split,4)&&draft.split.every(role=>role===null)&&
  sequence(draft.entries,4)&&draft.entries.every(entry=>exact(entry,['mode','tick'])&&entry.mode===null&&entry.tick===null);
}
export function applyHandoffRoles(id,take,draft,value){
 if(!canApplyHandoffRoles(id,take,draft))return null;
 const roles=readRoles(value);
 if(!roles)return null;
 const next=emptyUnison(id);
 next.split=roles;
 return next;
}
