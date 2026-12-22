import {BLOCKS, BRIEFS, CARRIERS, SUPPORT, VERSIONS} from './large-form-rehearsal-model.js';

// A slot stores editable orchestration only. Listening, answers and unlocks
// belong to a live session, not a browser-storage record.
const VERSION=1, LIMIT=1024;
const envelopeKeys=['version','caseId','draft'];
const slotKeys=['carrier','density','support','octave'];
const blockKeys=BLOCKS.map((_,i)=>String(i));
const fieldCount=envelopeKeys.length+VERSIONS.length*(1+BLOCKS.length*slotKeys.length);
const own=(o,key)=>typeof key==='string'&&Object.hasOwn(o,key);

export function largeFormDraftKey(caseId){
 return own(BRIEFS,caseId)?`overtone:large-form-draft:v${VERSION}:${caseId}`:null;
}

function readFields(value,keys,extra=0){
 if(Reflect.ownKeys(value).length!==keys.length+extra)return null;
 const fields=Object.fromEntries(keys.map(key=>[key,Object.getOwnPropertyDescriptor(value,key)]));
 if(!keys.every(key=>fields[key]?.enumerable&&Object.hasOwn(fields[key],'value')))return null;
 return Object.fromEntries(keys.map(key=>[key,fields[key].value]));
}

function readRecord(value,keys){
 if(!value||typeof value!=='object')return null;
 const proto=Object.getPrototypeOf(value);
 return proto===Object.prototype||proto===null?readFields(value,keys):null;
}

function copyDraft(value){
 const versions=readRecord(value,VERSIONS);
 if(!versions)return null;
 const draft={};
 for(const version of VERSIONS){
  const blocks=versions[version];
  if(!Array.isArray(blocks)||blocks.length!==BLOCKS.length)return null;
  const rows=readFields(blocks,blockKeys,1); // Array also has its own non-enumerable length.
  if(!rows)return null;
  draft[version]=[];
  for(const key of blockKeys){
   const row=readRecord(rows[key],slotKeys);
   if(!row||!own(CARRIERS,row.carrier)||!own(SUPPORT,row.support)||
      !['space','pulse'].includes(row.density)||![0,12].includes(row.octave))return null;
   draft[version].push(row);
  }
 }
 return draft;
}

// JSON.parse retains only the last spelling of a repeated field. Count
// member separators outside quoted strings after parsing to reject duplicates
// without depending on whitespace, field order, or key escape spelling.
function countFields(json){
 let count=0,quoted=false;
 for(let i=0;i<json.length;i++){
  const ch=json[i];
  if(quoted&&ch==='\\')i++;
  else if(ch==='"')quoted=!quoted;
  else if(!quoted&&ch===':')count++;
 }
 return count;
}

export function encodeLargeFormDraft(caseId,value){
 if(!largeFormDraftKey(caseId))return null;
 try{
  const draft=copyDraft(value);
  if(!draft)return null;
  const raw=JSON.stringify({version:VERSION,caseId,draft});
  return raw.length<=LIMIT?raw:null;
 }catch{return null;}
}

export function decodeLargeFormDraft(caseId,raw){
 if(!largeFormDraftKey(caseId)||typeof raw!=='string'||raw.length>LIMIT)return null;
 try{
  const packet=readRecord(JSON.parse(raw),envelopeKeys);
  if(!packet||packet.version!==VERSION||packet.caseId!==caseId||countFields(raw)!==fieldCount)return null;
  return copyDraft(packet.draft);
 }catch{return null;}
}
