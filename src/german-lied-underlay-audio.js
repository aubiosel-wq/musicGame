// No speech or pronunciation signal: one fixed score timbre, one separate
// annotation timbre. Both output the exact explicit schedule supplied by the model.
import {cadenceAudio,renderCadence} from './cadence-workshop-audio.js';
const roles=Object.freeze({score:'soprano',mark:'inner'});
export function liedAudioPlan(plan){
 return {...plan,events:plan.events.map(event=>({...event,role:roles[event.line]}))};
}
export function renderLied(ctx,plan,origin=ctx.currentTime,target=ctx.destination){
 return renderCadence(ctx,liedAudioPlan(plan),origin,target);
}
export function liedAudio(){
 const audio=cadenceAudio();
 return {stop:audio.stop,play:(plan,finished)=>audio.play(liedAudioPlan(plan),finished)};
}
