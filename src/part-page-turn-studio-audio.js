import {renderCadence} from './cadence-workshop-audio.js';

// The independent printed layout and page markers are never passed to the
// renderer. Immutable synthesized part and cue voices share the audio clock.
export function pageTurnAudioPlan(plan){
 const parameters={part:{role:'soprano',gain:.139},cue:{role:'inner',gain:.078}};
 return {seconds:plan.durationMs/1000,events:plan.events.map(v=>({
  id:v.id,...parameters[v.voice],hz:440*2**((v.midi-69)/12),
  start:v.atMs/1000,end:(v.atMs+v.durationMs)/1000,
 }))};
}
export function renderPageTurnPart(ctx,plan,origin=ctx.currentTime,target=ctx.destination){
 return renderCadence(ctx,pageTurnAudioPlan(plan),origin,target);
}

export function createPageTurnAudio(factory=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let context,active=null,version=0;
 function stop(){
  version++;
  if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}
 }
 async function play(plan,{markers=[],onMarker,finished}={}){
  stop();const token=version;
  if(!context||context.state==='closed'){
   const own=context=factory();
   own.addEventListener?.('statechange',()=>{if(context===own&&own.state!=='running')active?.interrupt();});
  }
  if(context.state!=='running')await context.resume();
  if(token!==version)return false;
  if(context.state!=='running')throw Error('Page-turn audio unavailable');
  const origin=context.currentTime+.055,graph=renderPageTurnPart(context,plan,origin);
  const milestones=markers.filter(m=>Number.isFinite(m.atMs)&&m.atMs>=0&&m.atMs<=plan.durationMs+1e-6)
   .slice().sort((a,b)=>a.atMs-b.atMs||a.order-b.order);
  const run={graph,timer:0,interrupt:null};active=run;let pointer=0;
  const live=()=>active===run&&token===version;
  function finish(completed){
   if(!live())return;clearTimeout(run.timer);active=null;graph.release(!completed);finished?.(completed);
  }
  run.interrupt=()=>finish(false);
  function check(){
   if(!live())return;
   if(context.state!=='running'){finish(false);return;}
   const now=context.currentTime;
   while(pointer<milestones.length&&origin+milestones[pointer].atMs/1000<=now){
    onMarker?.(milestones[pointer++]);
    if(!live())return;
   }
   if(now>=graph.end){finish(true);return;}
   const next=pointer<milestones.length?origin+milestones[pointer].atMs/1000:graph.end;
   run.timer=setTimeout(check,Math.max(7,(Math.min(next,graph.end)-now)*1000+2));
  }
  check();return true;
 }
 return {play,stop};
}
