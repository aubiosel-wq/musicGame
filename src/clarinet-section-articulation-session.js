import { getStudy, emptyDraft, update, grade, auditionPlan } from './clarinet-section-articulation-model.js';

const keys=['anchor','headGate','runGate','shift'];
const ready=draft=>draft.every(row=>keys.every(key=>row[key]!==null));
const validBar=(bar,row)=>[0,1].includes(bar)&&row&&typeof row==='object'&&
  Reflect.ownKeys(row).length===keys.length&&keys.every(key=>Object.hasOwn(row,key));

// Receipts describe completed program playback only. The runner supplies the
// measured native audio evidence; a visual or interrupted preview grants none.
export function createClarinetSectionSession(initial='guide'){
 let study=getStudy(initial);
 if(!study)throw new TypeError('Unknown study');
 let draft=emptyDraft(study.id), epoch=0, revision=0, serial=0, active=null, reviewed=null, mixed=null;
 let references=new Set();
 const completeRefs=()=>references.has('guides')||['flute','principal'].every(role=>references.has(role));
 const canCheck=()=>active===null&&completeRefs()&&mixed===revision&&ready(draft);
 const view=()=>Object.freeze({study,draft,revision,active,checkAvailable:canCheck(),reviewed,
  referenceReceipts:Object.freeze([...references]),currentDraftPresented:mixed===revision});
 const cancel=()=>{active=null;};
 function reset(next=study.id){
  const s=getStudy(next);
  if(!s)return false;
  cancel();epoch++;revision=0;study=s;draft=emptyDraft(study.id);references=new Set();mixed=null;reviewed=null;
  return true;
 }
 function writeBar(bar,row){
  if(!validBar(bar,row))return 'invalid';
  if(keys.every(k=>Object.is(draft[bar][k],row[k])))return 'unchanged';
  let proposed=draft;
  for(const field of keys){
   proposed=update(study.id,proposed,{bar,field,value:row[field]});
   if(!proposed)return 'invalid';
  }
  cancel();draft=proposed;revision++;mixed=null;reviewed=null;
  return 'written';
 }
 function request(scope,{audible=true}={}){
  if(typeof audible!=='boolean')return null;
  const plan=auditionPlan(study.id,draft,scope);
  if(!plan||(!plan.events.length&&audible))return null;
  active=Object.freeze({serial:++serial,epoch,revision,scope,audible,plan,completeAtStart:ready(draft)});
  return active;
 }
 function finish(ticket,witness){
  if(ticket!==active||active===null||ticket.epoch!==epoch||ticket.revision!==revision)return false;
  active=null;
  if(!ticket.audible||witness?.sameNativeClock!==true||witness.playedNaturally!==true||
      !Number.isFinite(witness.elapsedMs)||witness.elapsedMs<ticket.plan.durationMs||
      witness.eventsScheduled!==ticket.plan.events.length)return false;
  if(['guides','flute','principal'].includes(ticket.scope)){
   references.add(ticket.scope);return true;
  }
  if(ticket.scope==='all'&&ticket.completeAtStart){
   mixed=revision;return true;
  }
  return false;
 }
 function check(){
  if(!canCheck())return null;
  reviewed=grade(study.id,draft);
  return reviewed;
 }
 return Object.freeze({view,cancel,reset,writeBar,request,finish,check});
}
