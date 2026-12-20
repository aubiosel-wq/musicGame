import {scheduleChoralRepertoire} from './choral-repertoire-hall-audio.js';

const SCOPES=Object.freeze(['diagnostic','observed','exercise']);

// The fresh written test has no renderer route. Each study playback shares
// the trusted clock/envelope and never writes an educational result.
export function scheduleClassroomEvidence(context,plan,options={}){
 if(!plan||!SCOPES.includes(plan.scope)||!Array.isArray(plan.events)||!plan.events.length)return null;
 return scheduleChoralRepertoire(context,{
  durationMs:plan.durationMs,
  events:plan.events.map(event=>({...event,voice:'upper'})),
 },options);
}
