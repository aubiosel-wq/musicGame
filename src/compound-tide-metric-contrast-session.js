import {createTrial,getStudy,emptyDraft,update,grade,auditionPlan} from './compound-tide-metric-contrast-model.js';

const takes=['a','b'];

// The immutable trial stores directions. Before a deliberate comparison this
// view exports only the anonymous exercise, the player's own marks and receipts.
export function createTideMetricContrastSession(initial='guide',order=0){
 let trial=createTrial(initial,order);
 if(!trial)throw Error('Unknown Tide study');
 let draft=emptyDraft(trial),heard=new Set(),active=null,revealed=null;
 const ready=()=>!active&&takes.every(take=>heard.has(take)&&draft[take].committed);
 const view=()=>Object.freeze({study:getStudy(trial),draft,audibleReceipts:Object.freeze([...heard]),
  busy:active!==null,ready:ready(),revealed});
 function reset(id,nextOrder){
  const next=createTrial(id,nextOrder);if(!next)return false;
  active=null;trial=next;draft=emptyDraft(trial);heard=new Set();revealed=null;return true;
 }
 function cancel(){active=null;}
 function action(type,take,index=null){
  if(type==='commit'&&(!heard.has(take)||active))return false;
  const next=update(trial,draft,type==='toggle'?{type,take,index}:{type,take});
  if(!next)return false;
  draft=next;revealed=null;return true;
 }
 function start(take,{audible=true,scope='mix'}={}){
  if(!audible)return null;
  const plan=auditionPlan(trial,{take,scope});
  if(!plan)return null;
  active=Object.freeze({trial,plan});
  return active;
 }
 function finish(ticket,witness){
  if(!ticket||ticket!==active||ticket.trial!==trial)return false;
  active=null;
  if(ticket.plan.scope!=='mix'||witness?.natural!==true||witness?.nativeClock!==true||
    !Number.isFinite(witness.elapsedMs)||witness.elapsedMs<ticket.plan.durationMs||
    witness.eventsScheduled!==ticket.plan.events.length)return false;
  heard.add(ticket.plan.take);return true;
 }
 function compare(){
  if(!ready())return null;
  const result=grade(trial,draft);
  if(!result?.ready)return null;
  revealed=result;return result;
 }
 return Object.freeze({view,reset,cancel,action,start,finish,compare});
}
