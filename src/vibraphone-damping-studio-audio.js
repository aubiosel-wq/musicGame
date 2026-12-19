// Three authored vibraphone-like partials, not measured acoustic spectra.
export const VIBRAPHONE_PARTIAL_RATIOS=Object.freeze([1,4,9.8]);
const weights=Object.freeze([.166,.042,.015]);
const decayPerSecond=Object.freeze([.86,4.8,8.7]);
const hz=midi=>440*2**((midi-69)/12);

export function renderVibraphoneDamping(ctx,plan,origin=ctx.currentTime,target=ctx.destination){
 const seconds=plan?.durationMs/1000;
 if(!Number.isFinite(origin)||origin<0||!Number.isFinite(seconds)||seconds<.1||seconds>12||
    !Array.isArray(plan.events)||!plan.events.length||plan.events.length>16)throw new TypeError('Invalid vibraphone take');
 const sounding=new Map();
 for(const e of plan.events){
  if(!e||!['reference','vibe'].includes(e.voice)||!Number.isInteger(e.midi)||e.midi<42||e.midi>88||e.bar!==e.midi||
     !Number.isFinite(e.atMs)||!Number.isFinite(e.durationMs)||e.atMs<0||e.durationMs<45||e.atMs+e.durationMs>plan.durationMs+1e-6)
   throw new RangeError('Invalid signed bar event');
  const span=[e.atMs,e.atMs+e.durationMs],current=sounding.get(e.bar)??[];
  if(current.some(([a,b])=>span[0]<b&&a<span[1]))throw new RangeError('Overlapping strike on the same bar');
  current.push(span);sounding.set(e.bar,current);
 }
 const bus=ctx.createGain();bus.gain.value=.72;bus.connect(target);
 const active=new Set();let released=false;
 function detach(pair){if(!active.delete(pair))return;pair.osc.disconnect();pair.env.disconnect();}
 function release(cut=false){
  if(released)return;released=true;
  for(const pair of active){if(cut)try{pair.osc.stop();}catch{}detach(pair);}
  bus.disconnect();
 }
 try{
  for(const e of plan.events){
   const on=origin+e.atMs/1000,off=on+e.durationMs/1000,duration=off-on;
   for(const [i,partial] of VIBRAPHONE_PARTIAL_RATIOS.entries()){
    const osc=ctx.createOscillator(),env=ctx.createGain(),pair={osc,env};
    const up=weights[i],ramp=Math.min(.0034,duration*.09),attack=.0024+.0009*i,g=env.gain;
    osc.type='sine';osc.frequency.setValueAtTime(hz(e.midi)*partial,on);
    g.setValueAtTime(0,on);g.linearRampToValueAtTime(up,on+attack);
    // Match one time-based envelope before damping, regardless of when a
    // later action cuts it. Only the final anti-click segment sees the cut.
    g.exponentialRampToValueAtTime(up*Math.exp(-decayPerSecond[i]*(duration-attack-ramp)),off-ramp);
    g.linearRampToValueAtTime(0,off);
    osc.connect(env).connect(bus);active.add(pair);
    osc.addEventListener('ended',()=>detach(pair),{once:true});osc.start(on);osc.stop(off);
   }
  }
 }catch(error){release(true);throw error;}
 return {end:origin+seconds,release};
}

export function createVibraphoneDampingAudio(factory=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let context,active=null,version=0;
 function stop(){
  version++;if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}
 }
 async function play(plan,done){
  stop();const token=version;
  if(!context||context.state==='closed'){
   const created=context=factory();
   created.addEventListener?.('statechange',()=>{if(context===created&&created.state!=='running')active?.interrupt();});
  }
  if(context.state!=='running')await context.resume();
  if(token!==version)return false;
  if(context.state!=='running')throw Error('Vibraphone audio unavailable');
  const graph=renderVibraphoneDamping(context,plan,context.currentTime+.055),run={graph,timer:0,interrupt:null};active=run;
  function finish(completed){
   if(active!==run||version!==token)return;
   clearTimeout(run.timer);active=null;graph.release(!completed);done?.({completed});
  }
  run.interrupt=()=>finish(false);
  const poll=()=>{
   if(active!==run||version!==token)return;
   if(context.state!=='running'){finish(false);return;}
   const left=(graph.end-context.currentTime)*1000;
   if(left<=0)finish(true);else run.timer=setTimeout(poll,Math.max(10,left+4));
  };
  poll();return true;
 }
 return {play,stop};
}
