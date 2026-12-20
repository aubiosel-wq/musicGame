// Deliberately synthetic tones: single-source phase continuity versus a fresh
// start over the same frequency path, without historical recordings or samples.
import {getStudy} from './shakuhachi-pitch-gesture-model.js';
const scopes=new Set(['mix','tube','reference','neutral']);
const waves={tube:'triangle',reference:'sine'};
const settings={tube:[.108,22,36],reference:[.045,8,35]};
const finite=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
function validate(plan,origin){
 const study=getStudy(plan?.id);
 if(!study||!scopes.has(plan.scope)||plan.durationMs!==study.durationMs||plan.tickMs!==study.tickMs||
    !Number.isFinite(origin)||origin<0||!Array.isArray(plan.events)||plan.events.length>6){
  throw new RangeError('Invalid synthetic gesture plan');
 }
 const ids=new Set(),lanes={tube:[],reference:[]};
 for(const e of plan.events){
  if(!e||!Object.hasOwn(waves,e.role)||ids.has(e.id)||
    (plan.scope==='tube'&&e.role!=='tube')||(plan.scope==='reference'&&e.role!=='reference')||
    e.wave!==waves[e.role]||![e.gain,e.attackMs,e.releaseMs].every((x,i)=>x===settings[e.role][i])||
    !Number.isInteger(e.atTick)||!Number.isInteger(e.endTick)||e.atTick<0||e.endTick>study.ticks||e.atTick>=e.endTick||
    e.startMs!==e.atTick*study.tickMs||e.endMs!==e.endTick*study.tickMs||e.durationMs!==e.endMs-e.startMs||
    e.durationMs<e.attackMs+e.releaseMs||!Array.isArray(e.knots)||e.knots.length<2||e.knots.length>10||
    e.knots[0]?.atMs!==e.startMs||e.knots.at(-1)?.atMs!==e.endMs){
   throw new RangeError('Invalid synthetic tone span');
  }
  const base=440*2**((e.midi-69)/12);
  if(e.midi!==(e.role==='tube'?study.fingering.baseMidi:study.fingering.baseMidi-12))throw new RangeError('Unexpected pitch anchor');
  for(const [i,k] of e.knots.entries()){
   if(!k||!finite(k.atMs,e.startMs,e.endMs)||k.atMs!==k.atTick*study.tickMs||
      (i&&k.atMs<=e.knots[i-1].atMs)||!finite(k.cents,-130,130)||
      ((e.role==='reference'||plan.scope==='neutral')&&k.cents!==0)||
      !finite(k.hz,80,600)||Math.abs(k.hz-base*2**(k.cents/1200))>2e-7){
    throw new RangeError('Invalid synthetic tone controls');
   }
  }
  ids.add(e.id);lanes[e.role].push(e);
 }
 for(const events of Object.values(lanes)){
  const row=[...events].sort((a,b)=>a.startMs-b.startMs);
  if(row.some((e,i)=>i&&row[i-1].endMs>e.startMs))throw new RangeError('Synthetic source overlaps itself');
 }
}
export function renderShakuhachiPitchGesture(ctx,plan,origin=ctx.currentTime,out=ctx.destination){
 validate(plan,origin);
 const seconds=plan.durationMs/1000;
 if(!plan.events.length)return {seconds,stop(){}};
 const bus=ctx.createGain(),nodes=new Set();
 bus.connect(out);
 const time=ms=>origin+ms/1000;
 let closed=false;
 function detach(n){
  if(!nodes.delete(n))return;
  try{n.osc.disconnect();}catch{}
  try{n.gain.disconnect();}catch{}
 }
 function stop(cut=true){
  if(closed)return;
  closed=true;
  for(const n of nodes){
   if(cut)try{n.osc.stop();}catch{}
   detach(n);
  }
  try{bus.disconnect();}catch{}
 }
 try{
  for(const e of plan.events){
   const osc=ctx.createOscillator(),gain=ctx.createGain(),n={osc,gain};
   nodes.add(n);osc.type=e.wave;
   const first=e.knots[0];
   osc.frequency.setValueAtTime(first.hz,time(first.atMs));
   for(const k of e.knots.slice(1))osc.frequency.exponentialRampToValueAtTime(k.hz,time(k.atMs));
   gain.gain.setValueAtTime(0,time(e.startMs));
   gain.gain.linearRampToValueAtTime(e.gain,time(e.startMs+e.attackMs));
   gain.gain.setValueAtTime(e.gain,time(e.endMs-e.releaseMs));
   gain.gain.linearRampToValueAtTime(0,time(e.endMs));
   osc.connect(gain).connect(bus);
   osc.addEventListener?.('ended',()=>detach(n),{once:true});
   osc.start(time(e.startMs));osc.stop(time(e.endMs));
  }
 }catch(error){stop();throw error;}
 return {seconds,stop};
}
export function makeShakuhachiPitchGestureTransport(factory=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()){
  let context=null,active=null,version=0;
  function stop(){
    version++;
    if(!active)return;
    const own=active;active=null;
    clearTimeout(own.timer);own.graph.stop();
  }
  async function start(plan,done){
    stop();
    validate(plan,0.1);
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
    const origin=ctx.currentTime+.100,graph=renderShakuhachiPitchGesture(ctx,plan,origin);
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
