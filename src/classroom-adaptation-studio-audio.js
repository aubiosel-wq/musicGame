import {scheduleChoralRepertoire} from './choral-repertoire-hall-audio.js';

const STAFF=Object.freeze({reference:'lower',classroom:'upper'});

// Neutral reference and original classroom tracks share a single clock. None
// of these signals recreates the source performance or loads external audio.
export function scheduleClassroomAdaptation(context,plan,options={}){
 if(!plan||!Array.isArray(plan.events)||!plan.events.length||
  !plan.events.every(e=>e&&Object.hasOwn(STAFF,e.role)))return null;
 return scheduleChoralRepertoire(context,{
  durationMs:plan.durationMs,
  events:plan.events.map(event=>({...event,voice:STAFF[event.role]})),
 },options);
}
