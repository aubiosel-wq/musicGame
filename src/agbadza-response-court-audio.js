// Original synthetic events representing different functions in a rehearsal.
// No source voice or sample is taken from an ethnographic recording.
import {getStudy} from './agbadza-response-model.js';
const roles=['bell','lead','melody','response'];
const scopes=new Set(['all','source',...roles]);
const hz=m=>440*2**((m-69)/12);
const finite=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
function valid(plan,origin){
 const study=getStudy(plan?.id);
 if(!study||!scopes.has(plan.scope)||!Number.isFinite(origin)||origin<0||
    study.durationMs!==plan.durationMs||study.tickMs!==plan.tickMs||
    !Array.isArray(plan.events)||plan.events.length>46)throw new RangeError('Invalid synthetic court score');
 const ids=new Set();
 for(const e of plan.events){
  if(!e||typeof e.id!=='string'||ids.has(e.id)||!roles.includes(e.role)||
    (plan.scope!=='all'&&(plan.scope==='source'?e.role==='response':e.role!==plan.scope))||
    !Number.isInteger(e.atTick)||e.atTick<0||e.atTick>=study.ticks||
    e.cycle!==Math.floor(e.atTick/study.cycleTicks)||e.phase!==e.atTick%study.cycleTicks||
    e.atMs!==e.atTick*study.tickMs||!finite(e.endMs,e.atMs+30,study.durationMs)||
    e.durationMs!==e.endMs-e.atMs||!Number.isInteger(e.midi)||!finite(e.hz,35,2300)||
    Math.abs(e.hz-hz(e.midi))>1e-7||!['sine','triangle'].includes(e.wave)||
    !finite(e.gain,.001,.18)||!finite(e.attackMs,1,50)||!finite(e.releaseMs,1,100)||
    e.attackMs+e.releaseMs>=e.durationMs)throw new RangeError('Invalid actual synthetic court event');
  ids.add(e.id);
 }
}
export function renderAgbadzaResponseCourt(ctx,plan,origin=ctx.currentTime,output=ctx.destination){
 valid(plan,origin);
 const seconds=plan.durationMs/1000;
 if(!plan.events.length)return {seconds,stop(){}};
 const bus=ctx.createGain(),nodes=new Set(),t=ms=>origin+ms/1000;
 bus.connect(output);let closed=false;
 function detach(n){if(!nodes.delete(n))return;try{n.osc.disconnect();}catch{}try{n.gain.disconnect();}catch{}}
 function stop(cut=true){
  if(closed)return;closed=true;
  for(const n of nodes){if(cut)try{n.osc.stop();}catch{}detach(n);}
  try{bus.disconnect();}catch{}
 }
 try{
  for(const e of plan.events){
   const osc=ctx.createOscillator(),gain=ctx.createGain(),n={osc,gain};nodes.add(n);
   osc.type=e.wave;
   // A source can begin inside an output quantum. Set the intrinsic pitch
   // before start so that quantum cannot begin at the oscillator default.
   osc.frequency.value=e.hz;
   osc.frequency.setValueAtTime(e.hz,t(e.atMs));
   gain.gain.setValueAtTime(0,t(e.atMs));gain.gain.linearRampToValueAtTime(e.gain,t(e.atMs+e.attackMs));
   gain.gain.setValueAtTime(e.gain,t(e.endMs-e.releaseMs));gain.gain.linearRampToValueAtTime(0,t(e.endMs));
   osc.connect(gain).connect(bus);osc.addEventListener?.('ended',()=>detach(n),{once:true});
   osc.start(t(e.atMs));osc.stop(t(e.endMs));
  }
 }catch(error){stop();throw error;}
 return {seconds,stop};
}
export function makeAgbadzaResponseCourtTransport(factory=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()){
  let context=null,active=null,version=0;
  function stop(){
    version++;
    if(!active)return;
    const own=active;active=null;
    clearTimeout(own.timer);own.graph.stop();
  }
  async function start(plan,done){
    stop();
    valid(plan,0.1);
    if(!plan.events.length)return null;
    const token=version;
    if(!context||context.state==='closed'){
      context=factory();
      const watched=context;
      watched.addEventListener?.('statechange',()=>{
        if(context===watched&&active&&watched.state!=='running')active.finish(false);
      });
    }
    const ctx=context;
    if(ctx.state!=='running')await ctx.resume();
    if(version!==token)return null;
    if(ctx.state!=='running')throw new Error('AudioContext not running');
    const origin=ctx.currentTime+.100,graph=renderAgbadzaResponseCourt(ctx,plan,origin);
    const take={origin,graph,timer:0,finish(ok){
      if(active!==take||version!==token)return;
      active=null;clearTimeout(take.timer);graph.stop(!ok);done?.(ok);
    }};
    active=take;
    const tick=()=>{
      if(active!==take||version!==token)return;
      if(ctx.state!=='running'){take.finish(false);return;}
      const left=origin+graph.seconds-ctx.currentTime;
      if(left<=0)take.finish(true);
      else take.timer=setTimeout(tick,Math.max(14,left*1000+7));
    };
    take.timer=setTimeout(tick,(graph.seconds+.113)*1000);
    return {elapsed:()=>active!==take||ctx.state!=='running'? null:(ctx.currentTime-origin)*1000};
  }
  return {start,stop};
}
