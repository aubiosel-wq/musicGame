import {renderArc} from './jins-listening-arc-audio.js';
export function renderSpecies(ctx,plan,start=ctx.currentTime,out=ctx.destination){
 if(!Array.isArray(plan?.events)||plan.events.some(e=>e.voice!=='cantus'&&e.voice!=='counterpoint'))throw new TypeError('Invalid two-voice plan');
 const master=ctx.createGain();master.gain.value=.80;master.connect(out);
 const edges=[master],graphs=[];
 let cleaned=false;
 function release(cut=false){
  if(cleaned)return;cleaned=true;
  for(const g of graphs)g.release(cut);
  for(const node of edges)try{node.disconnect();}catch{/* already stopped */}
 }
 try{
  for(const [voice,pan] of [['cantus',-.25],['counterpoint',.25]]){
   const events=plan.events.filter(n=>n.voice===voice);
   if(!events.length)continue;
   let target=master;
   if(typeof ctx.createStereoPanner==='function'){
    target=ctx.createStereoPanner();target.pan.value=pan;target.connect(master);edges.push(target);
   }
   graphs.push(renderArc(ctx,{seconds:plan.seconds,events},start,target));
  }
  return {release};
 }catch(e){release(true);throw e;}
}
export function speciesTone(create=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let revision=0,active=null,ctx;
 function stop(){
  ++revision;
  if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}
 }
 async function play(plan,end){
  stop();const rev=revision;
  if(!Number.isFinite(plan?.seconds)||plan.seconds<=0||plan.seconds>60)throw new TypeError('Invalid two-voice duration');
  ctx??=create();
  try{if(ctx.state!=='running')await ctx.resume();}catch(e){if(rev!==revision)return false;throw e;}
  if(rev!==revision)return false;
  if(ctx.state!=='running')throw Error('Audio is unavailable');
  const start=ctx.currentTime+.055,deadline=start+plan.seconds,state={graph:renderSpecies(ctx,plan,start),timer:0};
  active=state;
  function finish(){
   if(rev!==revision||active!==state)return;
   const remain=deadline-ctx.currentTime;
   if(remain>.002){state.timer=setTimeout(finish,Math.max(16,remain*1000+8));return;}
   state.graph.release();active=null;end?.();
  }
  state.timer=setTimeout(finish,(plan.seconds+.075)*1000);
  return true;
 }
 return {play,stop};
}
