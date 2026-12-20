import {scheduleChoralRepertoire} from './choral-repertoire-hall-audio.js';

const STAFF=Object.freeze({melody:'upper',bass:'lower'});
export function scheduleAppoggiaturaTime(context,plan,options={}){
 if(!plan||!Array.isArray(plan.events)||!plan.events.length||
  !plan.events.every(e=>e&&Object.hasOwn(STAFF,e.voice)))return null;
 return scheduleChoralRepertoire(context,{
  durationMs:plan.durationMs,
  events:plan.events.map(event=>({...event,voice:STAFF[event.voice]})),
 },options);
}
