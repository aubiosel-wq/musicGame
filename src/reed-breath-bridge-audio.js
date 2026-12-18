// Two explicitly synthetic reeds. Both retain the written fundamental;
// different harmonic weights are not evidence of real playing technique.
const STEMS=Object.freeze([
 Object.freeze({partials:Object.freeze([1,.025,.36,0,.14,0,.057]),pan:-.18,attack:.029,release:.042,settle:.87}),
 Object.freeze({partials:Object.freeze([1,.080,.235,0,.105,0,.039]),pan:.18,attack:.034,release:.049,settle:.91}),
]);
const hz=midi=>440*2**((midi-69)/12);
function validate(plan){
 if(!Number.isFinite(plan?.duration)||plan.duration<=0||!Array.isArray(plan.segments))throw new TypeError('Invalid reed plan');
 for(const n of plan.segments){
  if(!n||(n.i!==0&&n.i!==1)||!Number.isInteger(n.midi)||n.midi<0||n.midi>127||
   !Number.isFinite(n.when)||!Number.isFinite(n.stop)||n.when<0||n.stop<=n.when||
   n.stop>plan.duration+1e-9)throw new TypeError('Invalid reed segment');
 }
}
/** Build the same graph for live and offline playback. No envelope extends beyond a score window. */
export function renderReedPlan(ctx,plan,startedAt=ctx.currentTime,destination=ctx.destination){
 validate(plan);
 if(!Number.isFinite(startedAt)||startedAt<0)throw new TypeError('Invalid start time');
 const tracked=[],oscillators=[];
 const track=node=>(tracked.push(node),node);
 let disconnected=false;
 function disconnect(){
  if(disconnected)return;disconnected=true;
  for(const node of tracked)try{node.disconnect();}catch{/* context may already be closed */}
 }
 function cancel(){
  if(disconnected)return;
  for(const node of oscillators)try{node.stop(ctx.currentTime);}catch{/* node failed to start or has ended */}
  disconnect();
 }
 try{
  // Bus is deliberately below clipping even for a two-stem unison.
  const mix=track(ctx.createGain());mix.gain.value=.118;mix.connect(destination);
  const buses=new Map();
  for(const n of plan.segments){
   const color=STEMS[n.i];
   if(!buses.has(n.i)){
    if(typeof ctx.createStereoPanner==='function'){
     const bus=track(ctx.createStereoPanner());bus.pan.value=color.pan;bus.connect(mix);buses.set(n.i,bus);
    }else buses.set(n.i,mix);
   }
   const from=startedAt+n.when,to=startedAt+n.stop,d=to-from;
   const attack=Math.min(color.attack,d*.24),release=Math.min(color.release,d*.24),settle=Math.min(.053,d*.16);
   const env=track(ctx.createGain());env.connect(buses.get(n.i));
   env.gain.value=0;
   env.gain.setValueAtTime(0,from);
   env.gain.linearRampToValueAtTime(1,from+attack);
   env.gain.linearRampToValueAtTime(color.settle,from+attack+settle);
   env.gain.setValueAtTime(color.settle,to-release);
   env.gain.linearRampToValueAtTime(0,to);
   const f=hz(n.midi);
   color.partials.forEach((a,h)=>{
    if(a===0||f*(h+1)>=ctx.sampleRate*.46)return;
    const oscillator=track(ctx.createOscillator());oscillators.push(oscillator);
    const harmonic=track(ctx.createGain());harmonic.gain.value=a;
    oscillator.type='sine';oscillator.frequency.value=f*(h+1);
    oscillator.connect(harmonic);harmonic.connect(env);
    oscillator.start(from);oscillator.stop(to);
   });
  }
  return {cancel,disconnect};
 }catch(e){cancel();throw e;}
}

/** Room-owned transport. Return an AudioContext-clock receipt or false for a canceled start. */
export function reedBridgeAudio(create=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx,revision=0,active=null;
 function stop(){
  revision++;
  if(!active)return;
  clearTimeout(active.timer);active.graph.cancel();active=null;
 }
 async function play(plan,ended){
  stop();const ticket=revision;
  validate(plan);ctx??=create();
  if(ctx.state!=='running')try{await ctx.resume();}
  catch(error){if(ticket!==revision)return false;throw error;}
  if(ticket!==revision)return false;
  if(ctx.state!=='running')throw new Error('Audio context is not running');
  const startedAt=ctx.currentTime+.055,duration=plan.duration,end=startedAt+duration;
  const graph=renderReedPlan(ctx,plan,startedAt);
  const session={graph,timer:0};active=session;
  function finish(){
   if(ticket!==revision||active!==session)return;
   const remaining=end-ctx.currentTime;
   if(remaining>0){session.timer=setTimeout(finish,Math.max(16,remaining*1000+8));return;}
   graph.disconnect();active=null;ended?.();
  }
  session.timer=setTimeout(finish,(.075+duration)*1000);
  return {startedAt,duration,elapsed:()=>Math.min(duration,Math.max(0,ctx.currentTime-startedAt))};
 }
 return {play,stop};
}
