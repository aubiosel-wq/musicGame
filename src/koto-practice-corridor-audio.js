import {renderKotoPress,kotoPressPitchAt} from './koto-press-studio-audio.js';
import {renderKotoLineageGallery} from './koto-lineage-gallery-audio.js';
export {kotoPressPitchAt};
// Each local voiced demonstration shares the original single attack renderer;
// the two documentary beeps are entirely separate synthetic playback.
export function renderKotoPracticeCorridor(ctx,plan,origin=0,target=ctx.destination){
 if(plan?.kind!=='synthetic')throw new TypeError('Invalid corridor demo');
 if(plan.scope==='pitch'&&['press','release'].includes(plan.station)&&plan.events?.length===1&&plan.events[0].id==='pluck')
  return renderKotoPress(ctx,plan,origin,target);
 if(plan.scope==='doc'&&plan.station==='lineage'&&plan.events?.length===2&&plan.events.every(e=>e.voice==='score'))
  return renderKotoLineageGallery(ctx,plan,origin,target);
 throw new TypeError('Invalid corridor audition scope');
}
export function createKotoPracticeCorridorAudio(factory=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx=null,serial=0,playing=null;
 function stop(){
  serial++;if(playing){clearTimeout(playing.timer);playing.graph.release(true);playing=null;}
 }
 async function play(plan,done){
  stop();const token=serial;
  if(!ctx||ctx.state==='closed'){
   const own=ctx=factory();
   own.addEventListener?.('statechange',()=>{if(ctx===own&&own.state!=='running')playing?.finish(false);});
  }
  if(ctx.state!=='running')await ctx.resume();
  if(serial!==token)return null;
  if(ctx.state!=='running')throw new Error('Audio unavailable');
  const start=ctx.currentTime+.055,graph=renderKotoPracticeCorridor(ctx,plan,start),run={graph,timer:0,finish:null};playing=run;
  run.finish=completed=>{
   if(playing!==run||token!==serial)return;
   playing=null;clearTimeout(run.timer);graph.release(!completed);done?.({completed});
  };
  const tick=()=>{
   if(playing!==run||token!==serial)return;
   if(ctx.state!=='running'){run.finish(false);return;}
   const rest=(graph.end-ctx.currentTime)*1000;
   if(rest<=0)run.finish(true);else run.timer=setTimeout(tick,Math.max(10,rest+4));
  };
  tick();
  return {now:()=>playing===run&&ctx.state==='running'?(ctx.currentTime-start)*1000:null};
 }
 return {stop,play};
}
