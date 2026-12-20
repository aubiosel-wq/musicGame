import {getStudy,emptyDraft,update,grade,auditionPlan} from './arcade-graphic-score-model.js';
const versions=['a','b'], modes=['audio','visual'], keys=['midi','startTick','endTick'];
const full=v=>v.direction!==null&&Object.values(v.notes).every(row=>keys.every(k=>row[k]!==null));

// Track playback provenance per version, not per camera. A direction-only edit
// is still a semantic revision even if its notes and all sound remain unchanged.
export function createGraphicScoreSession(initial='guide'){
 let s=getStudy(initial);
 if(!s)throw Error('Unknown graphic score');
 let draft=emptyDraft(s.id),revision={a:0,b:0},receipts={a:null,b:null},active=null,marked=null,serial=0,epoch=0;
 const cancel=()=>{active=null;};
 const canCheck=mode=>modes.includes(mode)&&!active&&versions.every(v=>full(draft[v])&&receipts[v]?.revision===revision[v]&&receipts[v]?.mode===mode);
 function view(mode='audio'){
  return Object.freeze({study:s,draft,marked,active,receipts:Object.freeze({...receipts}),canCheck:canCheck(mode)});
 }
 function reset(id=s.id){
  const next=getStudy(id);if(!next)return false;
  cancel();epoch++;s=next;draft=emptyDraft(s.id);revision={a:0,b:0};receipts={a:null,b:null};marked=null;return true;
 }
 function commit(action){
  const next=update(s.id,draft,action);if(!next)return 'invalid';
  const version=action.version,old=draft[version],n=next[version];
  const same=action.type==='read'?old.direction===n.direction:keys.every(k=>old.notes[action.plate][k]===n.notes[action.plate][k]);
  if(same)return 'unchanged';
  cancel();draft=next;revision[version]++;receipts[version]=null;marked=null;return 'written';
 }
 function request(version,scope,mode){
  if(!modes.includes(mode))return null;
  const plan=auditionPlan(s.id,draft,{version,scope});
  if(!plan||!plan.events.length)return null;
  active=Object.freeze({serial:++serial,epoch,version,revision:revision[version],mode,plan,full:full(draft[version])});
  return active;
 }
 function finish(ticket, evidence){
  if(!ticket||ticket!==active||ticket.epoch!==epoch||ticket.revision!==revision[ticket.version])return false;
  active=null;
  if(!ticket.full||ticket.plan.scope!=='all'||evidence?.natural!==true||!Number.isFinite(evidence.elapsedMs)||
     evidence.elapsedMs<ticket.plan.durationMs||
     (ticket.mode==='audio'&&(evidence.nativeClock!==true||evidence.nativeCount!==ticket.plan.events.length))||
     (ticket.mode==='visual'&&(evidence.nativeClock!==false||evidence.nativeCount!==0||evidence.completeView!==true)))return false;
  // Keep independent receipts per version and mode; replacing a mode never converts it.
  receipts[ticket.version]=Object.freeze({revision:ticket.revision,mode:ticket.mode});
  return true;
 }
 function check(mode){
  if(!canCheck(mode))return null;
  marked=Object.freeze({mode,assessment:grade(s.id,draft)});
  return marked;
 }
 return Object.freeze({view,reset,cancel,commit,request,finish,check});
}
