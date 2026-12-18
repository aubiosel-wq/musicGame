#!/usr/bin/env node
'use strict';
const {readFileSync,lstatSync}=require('node:fs');
const MARK='OVT-REVIEW-LOCAL-v1',MAX=32*1024;
const STATES=['complete','blocked','incorrect','not-run','interrupted','audio-unavailable'];
const CATEGORIES=['core-rhythm','score-and-sound','showcase','portfolio'];
const ACCESS=['touch','keyboard','pointer','native-no-canvas'];
const PHASE=['guide','transfer'];
const SEVERITY=['none','minor','high','blocker'];
const CODES=['none','learn','render','timing','focus','feedback','file','unknown'];
const SOCIETIES=['phone','tablet','desktop','laptop'];
const BROWSERS=['chromium','firefox','webkit','safari','edge'];
const ROLES=['instructor','player','facilitator','software'];
const MODES=['synthetic','local-opt-in'];
const topology={
 'core-rhythm':['concert-hall'],
 'score-and-sound':['tie-engraving','quartet-expression-room'],
 showcase:['showcase-journey','showcase-soundcheck'],
 portfolio:['development-editor','release-handoff'],
};
function need(c,m){if(!c)throw Error(m);}
const sha=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
function keys(x,names,k){
 need(x!==null&&typeof x==='object'&&!Array.isArray(x),k+': expected object');
 const given=Object.keys(x).sort().join('|');
 need(given===names.slice().sort().join('|'),k+': unexpected or missing fields');
}
function one(v,domain,k){need(domain.includes(v),k+': invalid category');}

function validate(doc,expected,mode='synthetic'){
 need(sha(expected),'expected full commit required');
 one(mode,MODES,'argument mode');
 keys(doc,['schema','commit','rubric','mode','attestation','observations'],'document');
 need(doc.schema===MARK,'unknown review protocol');
 need(doc.commit===expected,'review does not belong to expected commit');
 need(doc.rubric==='formative-v1','unknown learning rubric');
 need(doc.mode===mode,'review mode must match the explicit command mode');
 need(doc.attestation===(mode==='synthetic'?'synthetic-test-only':'consented-local-only'),'wrong data attestation');
 need(Array.isArray(doc.observations)&&doc.observations.length<=80,'too many observations');
 const unique=new Set();
 const rows=doc.observations.map((x,i)=>{
  const k='observation '+(i+1);
  keys(x,['slot','category','room','variant','phase','input','device','browser','status','help','problem','severity','role'],k);
  need(Number.isInteger(x.slot)&&x.slot>=1&&x.slot<=12,k+': must use an ordinary numeric slot');
  one(x.category,CATEGORIES,k+' category');one(x.room,topology[x.category],k+' room');
  need(Number.isInteger(x.variant)&&x.variant>=1&&x.variant<=3,k+': invalid predefined variant');
  one(x.phase,PHASE,k+' phase');one(x.input,ACCESS,k+' input');one(x.device,SOCIETIES,k+' device');
  keys(x.browser,['family','major'],k+' browser');
  one(x.browser.family,BROWSERS,k+' browser family');
  need(Number.isInteger(x.browser.major)&&x.browser.major>=1&&x.browser.major<=500,k+': invalid browser major version');
  one(x.status,STATES,k+' status');one(x.problem,CODES,k+' problem');one(x.severity,SEVERITY,k+' severity');one(x.role,ROLES,k+' role');
  need(mode==='synthetic'?x.role==='software':x.role!=='software',k+': keep synthetic and human roles separate');
  need(x.help===null||typeof x.help==='boolean',k+': invalid help observation');
  const substantive=!['not-run','interrupted','audio-unavailable'].includes(x.status);
  if(!substantive)need(x.help===null&&x.problem==='none'&&x.severity==='none',k+': missing outcome cannot be coded as an observed fault');
  if(substantive){
   need(x.help!==null,k+': observed task needs explicit help state');
   need((x.problem==='none')===(x.severity==='none'),k+': problem and severity inconsistent');
   if(x.status==='blocked')need(x.severity==='blocker',k+': blocked status requires blocker severity');
   if(x.status==='incorrect')need(x.problem!=='none',k+': incorrect needs a reason code');
   if(x.severity==='blocker')need(x.status==='blocked',k+': blocker cannot coexist with completed or incorrect status');
  }
  const key=[x.slot,x.room,x.variant,x.phase,x.input].join('|');
  need(!unique.has(key),k+': duplicate observation for one task/slot');
  unique.add(key);return x;
 });
 return rows;
}
function summarize(doc,expected,mode){
 const rows=validate(doc,expected,mode);
 const groups=new Map();
 const make=()=>Object.fromEntries(STATES.map(s=>[s,0]));
 const counts=make(),serious=new Map();
 for(const row of rows){
  const key=row.category+':'+row.phase;
  if(!groups.has(key))groups.set(key,make());
  groups.get(key)[row.status]++;counts[row.status]++;
  if(row.severity==='blocker'||row.severity==='high'){
   const key=row.room+':'+row.problem+':'+row.severity;
   serious.set(key,(serious.get(key)||0)+1);
  }
 }
 const toObject=(m)=>Object.fromEntries([...m.entries()].sort(([a],[b])=>a.localeCompare(b,'en')));
 return {schema:MARK,commit:expected,mode,observations:rows.length,counts,byPhase:toObject(groups),seriousByRoomAndCode:toObject(serious),
  classroomLearningGain:null,degreeCoverage:null,deviceQualification:null,releaseApproval:null};
}
function cli(args){
 // Human mode is opt-in, local, with a separate manual protocol; no writes, uploads or online lookups.
 const [mode,file,commit]=args;
 need(args.length===3&&MODES.includes(mode)&&sha(commit),'Usage: learner-evidence.cjs synthetic|local-opt-in FILE FULL_COMMIT_SHA');
 const st=lstatSync(file);need(st.isFile()&&st.size<=MAX,'input must be a regular local file <= 32 KB');
 const json=JSON.parse(readFileSync(file,'utf8'));
 console.log(JSON.stringify(summarize(json,commit,mode),null,2));
}
if(require.main===module){try{cli(process.argv.slice(2));}catch(err){
 // Never echo the contents of malformed input; controlled field diagnostics only.
 console.error(err instanceof SyntaxError?'Invalid JSON input.':err.code?'Cannot read local evidence file.':err.message);
 process.exitCode=1;
}}
module.exports={validate,summarize,MARK};
