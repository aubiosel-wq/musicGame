// Original instrument-role synthesis, not sampled or presented as authentic instruments.
const PROFILE=Object.freeze({
 flute:Object.freeze({partials:[1,.20,.075],attack:.033,release:.074,gain:.96}),
 reed:Object.freeze({partials:[1,.44,.29,.12],attack:.041,release:.068,gain:.75}),
 cluster:Object.freeze({partials:[1,.12,.045],attack:.088,release:.110,gain:.81}),
});
const PAN=Object.freeze({A:-.27,B:0,C:.27});
const allowedFocus=f=>f!==null&&Object.hasOwn(PAN,f);
const lensGain=(station,focus)=>allowedFocus(focus)?(station===focus?1.17:.73):1;
export function renderKangen(ctx,plan,start=ctx.currentTime,out=ctx.destination,focus=null){
 if(!Number.isFinite(plan?.seconds)||plan.seconds<=0||plan.seconds>40||!Array.isArray(plan.events)||plan.events.length>220)throw new TypeError('Invalid chamber plan');
 if(plan.events.some(e=>!Object.hasOwn(PROFILE,e.voice)||!Object.hasOwn(PAN,e.station)||
  ![e.start,e.end,e.hz,e.level].every(Number.isFinite)||e.start<0||e.end<=e.start||e.end>plan.seconds+.000001||e.hz<90||e.hz>1400||e.level<0||e.level>.30))throw TypeError('Invalid chamber note');
 const edges=[],sources=[],pans=new Map();
 let destroyed=false;
 function release(cut=false){
  if(destroyed)return;destroyed=true;
  if(cut)for(const o of sources)try{o.stop();}catch{/* ended */}
  for(const n of edges)try{n.disconnect();}catch{/* already disconnected */}
  sources.length=0;edges.length=0;pans.clear();
 }
 try{
  const master=ctx.createGain();edges.push(master);master.gain.value=.88;master.connect(out);
  for(const e of plan.events){
   const p=PROFILE[e.voice],a=start+e.start,b=start+e.end,len=b-a,amp=p.gain*e.level;
   if(amp===0)continue;
   let channel=pans.get(e.station);
   if(!channel){
    channel=ctx.createGain();edges.push(channel);channel.gain.value=lensGain(e.station,focus);
    const pan=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():master;
    if(pan!==master){edges.push(pan);pan.pan.value=PAN[e.station];pan.connect(master);}
    channel.connect(pan);pans.set(e.station,channel);
   }
   const env=ctx.createGain();edges.push(env);env.connect(channel);
   env.gain.setValueAtTime(0,a);env.gain.linearRampToValueAtTime(amp,a+Math.min(p.attack,len*.22));
   env.gain.setValueAtTime(amp,b-Math.min(p.release,len*.26));env.gain.linearRampToValueAtTime(0,b);
   for(const [i,amount] of p.partials.entries()){
    const o=ctx.createOscillator(),g=ctx.createGain();sources.push(o);edges.push(o,g);
    o.type='sine';o.frequency.value=(i+1)*e.hz;g.gain.value=amount;
    o.connect(g);g.connect(env);o.start(a);o.stop(b);
   }
  }
  return {release,focus(station){
   if(destroyed)return;
   for(const [key,channel] of pans){
    const t=ctx.currentTime,gain=channel.gain;
    if(typeof gain.cancelAndHoldAtTime==='function')gain.cancelAndHoldAtTime(t);
    else{gain.cancelScheduledValues(t);gain.setValueAtTime(gain.value,t);}
    gain.setTargetAtTime(lensGain(key,station),t,.043);
   }
  }};
 }catch(e){release(true);throw e;}
}
export function kangenAudio(create=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx,active=null,rev=0;
 function stop(){++rev;if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}}
 async function play(plan,end,focus=null){
  stop();const here=rev;
  if(!Number.isFinite(plan?.seconds)||plan.seconds<=0||plan.seconds>40)throw new TypeError('Invalid chamber duration');
  ctx??=create();
  try{if(ctx.state!=='running')await ctx.resume();}catch(e){if(here!==rev)return false;throw e;}
  if(here!==rev)return false;
  if(ctx.state!=='running')throw Error('Audio is unavailable');
  const origin=ctx.currentTime+.055,deadline=origin+plan.seconds,run={timer:0,graph:renderKangen(ctx,plan,origin,ctx.destination,focus)};
  active=run;
  const finish=()=>{
   if(here!==rev||active!==run)return;
   const remain=deadline-ctx.currentTime;
   if(remain>.002){run.timer=setTimeout(finish,Math.max(16,remain*1000+8));return;}
   run.graph.release();active=null;end?.();
  };
  run.timer=setTimeout(finish,(plan.seconds+.075)*1000);
  return true;
 }
 return {play,stop,focus(station){active?.graph.focus(station);}};
}
