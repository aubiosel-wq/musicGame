import {scheduleChoralRepertoire} from './choral-repertoire-hall-audio.js';
const roles={melody:'upper',bass:'lower'};

export function scheduleScoreCoverage(context,plan,options={}){
 if(!plan||!Array.isArray(plan.events)||!plan.events.every(e=>e&&Object.hasOwn(roles,e.role)))return null;
 if(plan.events.length)return scheduleChoralRepertoire(context,{durationMs:plan.durationMs,events:plan.events.map(e=>({...e,voice:roles[e.role]}))},options);
 // A printed melody cue is not an audio source. A legitimately empty selected
 // stream still traverses the same clock without inventing a supporting note.
 const {destination=context?.destination,start=Number(context?.currentTime)+0.06,onEnd=null}=options;
 if(plan.mode!=='absent'||plan.scope!=='melody'||!Number.isFinite(plan.durationMs)||plan.durationMs<160||plan.durationMs>8000
  ||!destination||!Number.isFinite(context?.currentTime)||!Number.isFinite(start)||start<context.currentTime
  ||(onEnd!==null&&typeof onEnd!=='function'))return null;
 const end=start+plan.durationMs/1000,marker=context.createConstantSource();
 let active=true;
 marker.offset.value=0;marker.connect(destination);
 function done(reason){
  if(!active)return;
  active=false;marker.onended=null;marker.disconnect();onEnd?.(reason);
 }
 marker.onended=()=>done('ended');marker.start(start);marker.stop(end);
 return Object.freeze({start,end,isActive:()=>active,stop(){
  if(!active)return false;
  try{marker.stop(context.currentTime);}catch{}
  done('stop');return true;
 }});
}
