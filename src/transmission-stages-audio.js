import {renderKangen} from './kangen-winds-audio.js';
import {renderNoh} from './noh-phrase-weave-audio.js';
const renderers=Object.freeze({kangen:renderKangen,noh:renderNoh});
export function wingSound(create=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx,revision=0,active=null;
 function stop(){
  ++revision;
  if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}
 }
 async function play(kind,plan,end){
  stop();const here=revision;
  if(!Object.hasOwn(renderers,kind)||!Number.isFinite(plan?.seconds)||plan.seconds<=0||plan.seconds>15)throw new TypeError('Choose a complete original preview');
  ctx??=create();
  try{if(ctx.state!=='running')await ctx.resume();}catch(e){if(here!==revision)return false;throw e;}
  if(here!==revision)return false;
  if(ctx.state!=='running')throw Error('Audio is unavailable');
  const origin=ctx.currentTime+.055,deadline=origin+plan.seconds,run={graph:renderers[kind](ctx,plan,origin),timer:0};
  active=run;
  const finish=()=>{
   if(here!==revision||active!==run)return;
   const remain=deadline-ctx.currentTime;
   if(remain>.002){run.timer=setTimeout(finish,Math.max(16,remain*1000+8));return;}
   run.graph.release();active=null;end?.();
  };
  run.timer=setTimeout(finish,(plan.seconds+.075)*1000);
  return true;
 }
 return {play,stop};
}
