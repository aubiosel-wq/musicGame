// Original pedagogic harmonic pluck synthesis, not a sampled instrument.
// One envelope and phase-continuous oscillator bank per modeled attack.
export const KOTO_PRESS_HARMONICS=Object.freeze([1,2,3,4,5]);
const weight=[1,.46,.29,.145,.071],decay=[1.42,3.1,4.55,6.1,8.0];
const hz=(midi,cents=0)=>440*2**((midi-69)/12+cents/1200);
export function kotoPressPitchAt(event,ms){
 if(!event||!Number.isFinite(ms)||ms<event.atMs||ms>=event.atMs+event.durationMs||!event.knots?.length)return null;
 let first=event.knots[0];
 for(const second of event.knots.slice(1)){
  if(ms<=second.atMs){
   const f=(ms-first.atMs)/(second.atMs-first.atMs);
   return {cents:first.cents+(second.cents-first.cents)*f,hz:first.hz*(second.hz/first.hz)**f};
  }
  first=second;
 }
 return {cents:first.cents,hz:first.hz};
}
export function renderKotoPress(ctx,plan,origin=ctx.currentTime,target=ctx.destination){
 const duration=plan?.durationMs,events=plan?.events;
 if(!Number.isFinite(origin)||origin<0||!Number.isFinite(duration)||duration<200||duration>6000||
    !Array.isArray(events)||!events.length||events.length>3)throw new TypeError('Invalid pressed-string plan');
 const seen=new Set();
 for(const e of events){
  if(!e||!['pluck','repluck','reference'].includes(e.id)||seen.has(e.id)||
     !['main','reference'].includes(e.voice)||(e.id==='reference')!==(e.voice==='reference')||
     !Number.isInteger(e.string)||e.string<1||e.string>13||!Number.isInteger(e.midi)||e.midi<43||e.midi>91||
     !Number.isFinite(e.atMs)||!Number.isFinite(e.durationMs)||e.atMs<0||e.durationMs<50||e.atMs+e.durationMs>duration||
     !Array.isArray(e.knots)||!e.knots.length||e.knots.length>8||e.knots[0]?.atMs!==e.atMs||
     e.knots.some((k,i)=>!k||!Number.isFinite(k.atMs)||!Number.isFinite(k.cents)||
      k.cents<0||k.cents>200||!Number.isFinite(k.hz)||Math.abs(k.hz-hz(e.midi,k.cents))>.025||
      k.atMs<e.atMs||k.atMs>e.atMs+e.durationMs||(i>0&&k.atMs<=e.knots[i-1].atMs)))
   throw new RangeError('Invalid pressed-string event');
  if(e.voice==='reference'&&e.knots.some(k=>k.cents!==0))throw new RangeError('Fixed reference string must not bend');
  seen.add(e.id);
 }
 for(const a of events)for(const b of events)
  if(a!==b&&a.string===b.string&&a.atMs<b.atMs+b.durationMs&&b.atMs<a.atMs+a.durationMs)
   throw new RangeError('Two scheduled plucks overlap on one physical string');
 const bus=ctx.createGain();bus.gain.value=.75;bus.connect(target);
 const active=new Set(),lanes=new Map();let released=false;
 function disconnect(pair){if(!active.delete(pair))return;pair.osc.disconnect();pair.env.disconnect();}
 function release(cut=false){
  if(released)return;released=true;
  for(const p of active){if(cut)try{p.osc.stop();}catch{}disconnect(p);}
  for(const lane of lanes.values())lane.disconnect();bus.disconnect();
 }
 try{
  for(const e of events){
   if(!lanes.has(e.voice)){
    const lane=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():ctx.createGain();
    if(lane.pan)lane.pan.value=e.voice==='reference'?.24:-.11;
    lane.connect(bus);lanes.set(e.voice,lane);
   }
   const on=origin+e.atMs/1000,off=on+e.durationMs/1000,tail=Math.min(.026,e.durationMs*.00016);
   for(const [i,ratio] of KOTO_PRESS_HARMONICS.entries()){
    const osc=ctx.createOscillator(),env=ctx.createGain(),pair={osc,env},peak=.20*weight[i],g=env.gain;
    osc.type='sine';osc.frequency.setValueAtTime(e.knots[0].hz*ratio,on);
    // Exponential Hz means straight cents. Identical adjacent knots hold pitch,
    // preserving phase and leaving the gain envelope completely untouched.
    for(const k of e.knots.slice(1))osc.frequency.exponentialRampToValueAtTime(k.hz*ratio,origin+k.atMs/1000);
    g.setValueAtTime(0,on);g.linearRampToValueAtTime(peak,on+.005);
    g.exponentialRampToValueAtTime(peak*Math.exp(-decay[i]*(off-tail-on-.005)),off-tail);
    g.linearRampToValueAtTime(0,off);
    active.add(pair);osc.connect(env).connect(lanes.get(e.voice));
    osc.addEventListener('ended',()=>disconnect(pair),{once:true});osc.start(on);osc.stop(off);
   }
  }
 }catch(error){release(true);throw error;}
 return {end:origin+duration/1000,release};
}
export function createKotoPressAudio(factory=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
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
  if(token!==version)return null;
  if(context.state!=='running')throw Error('Plucked audio unavailable');
  const origin=context.currentTime+.055,graph=renderKotoPress(context,plan,origin),take={graph,timer:0,interrupt:null};active=take;
  function finish(completed){
   if(active!==take||version!==token)return;
   clearTimeout(take.timer);active=null;graph.release(!completed);done?.({completed});
  }
  const now=()=>active===take&&context.state==='running'?(context.currentTime-origin)*1000:null;
  take.interrupt=()=>finish(false);
  const poll=()=>{
   if(active!==take||version!==token)return;
   if(context.state!=='running'){finish(false);return;}
   const left=(graph.end-context.currentTime)*1000;
   if(left<=0)finish(true);else take.timer=setTimeout(poll,Math.max(10,left+4));
  };
  poll();return {now};
 }
 return {play,stop};
}
