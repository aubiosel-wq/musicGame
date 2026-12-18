// Two neutral synthetic score parts, with an optional fixed meter tap; not an interpretation or an archival recording.
const channels=Object.freeze({upper:.22,lower:-.22,click:0});
const spectrum=Object.freeze({upper:[1,.27,.08],lower:[1,.27,.08],click:[1,.13]});
const lane=e=>e.kind==='click'?'click':e.part;
export function renderRoadmap(ctx,plan,start=ctx.currentTime,out=ctx.destination){
 if(!Number.isFinite(plan?.seconds)||plan.seconds<=0||plan.seconds>55||!Array.isArray(plan.events)||plan.events.length>360)throw new TypeError('Invalid written score route');
 if(plan.events.some(e=>!['tone','click'].includes(e.kind)||!Object.hasOwn(channels,lane(e))||
 ![e.start,e.end,e.hz].every(Number.isFinite)||e.start<0||e.end<=e.start||e.end>plan.seconds+.000001||e.hz<35||e.hz>1800))throw new TypeError('Invalid authored score event');
 const edges=[],oscs=[],targets=new Map();let closed=false;
 function release(cut=false){
  if(closed)return;closed=true;
  if(cut)for(const o of oscs)try{o.stop();}catch{/* ended */}
  for(const n of edges)try{n.disconnect();}catch{/* detached */}
  edges.length=0;oscs.length=0;targets.clear();
 }
 try{
  const master=ctx.createGain();edges.push(master);master.gain.value=.87;master.connect(out);
  for(const e of plan.events){
   const key=lane(e);let route=targets.get(key);
   if(!route){
    route=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():master;
    if(route!==master){edges.push(route);route.pan.value=channels[key];route.connect(master);}
    targets.set(key,route);
   }
   const env=ctx.createGain(),a=start+e.start,b=start+e.end,len=b-a;
   const amp=key==='click'?(e.accent ? .055 : .038):.119;
   edges.push(env);env.connect(route);env.gain.setValueAtTime(0,a);
   env.gain.linearRampToValueAtTime(amp,a+Math.min(key==='click'?.004:.020,len*.18));
   if(key!=='click')env.gain.setValueAtTime(amp,b-Math.min(.053,len*.24));
   env.gain.linearRampToValueAtTime(0,b);
   for(const [i,amount] of spectrum[key].entries()){
    const o=ctx.createOscillator(),g=ctx.createGain();oscs.push(o);edges.push(o,g);
    o.type='sine';o.frequency.value=e.hz*(i+1);g.gain.value=amount;
    o.connect(g);g.connect(env);o.start(a);o.stop(b);
   }
  }
  return {release};
 }catch(e){release(true);throw e;}
}
export function roadmapAudio(create=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx,rev=0,active=null;
 function stop(){++rev;if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}}
 async function play(plan,end){
  stop();const here=rev;
  if(!Number.isFinite(plan?.seconds)||plan.seconds<=0||plan.seconds>55)throw new TypeError('Invalid score route selection');
  ctx??=create();
  try{if(ctx.state!=='running')await ctx.resume();}catch(e){if(here!==rev)return false;throw e;}
  if(here!==rev)return false;
  if(ctx.state!=='running')throw Error('Audio unavailable');
  const origin=ctx.currentTime+.055,deadline=origin+plan.seconds,run={graph:renderRoadmap(ctx,plan,origin),timer:0};
  active=run;
  const finish=()=>{
   if(here!==rev||active!==run)return;
   const left=deadline-ctx.currentTime;
   if(left>.002){run.timer=setTimeout(finish,Math.max(16,left*1000+8));return;}
   run.graph.release();active=null;end?.();
  };
  run.timer=setTimeout(finish,(plan.seconds+.075)*1000);
  return true;
 }
 return {play,stop};
}
