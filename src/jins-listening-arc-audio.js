const safe=(n)=>Number.isFinite(n)&&n>=0;
function validate(plan){
 if(!safe(plan?.seconds)||plan.seconds===0||plan.seconds>60||!Array.isArray(plan?.events)||plan.events.length>128)throw new TypeError('Invalid listening plan');
 for(const e of plan.events){
  if(!safe(e?.start)||!safe(e?.end)||e.start>=e.end||e.end>plan.seconds+1e-9||
   !Number.isFinite(e.hz)||e.hz<35||e.hz>12000||!['tone','count'].includes(e.kind))throw new TypeError('Invalid tone');
 }
}
export function renderArc(ctx,plan,origin=ctx.currentTime,destination=ctx.destination){
 validate(plan);
 if(!safe(origin))throw new TypeError('Invalid scheduled origin');
 const nodes=[],sources=[];
 const keep=(n,source=false)=>{nodes.push(n);if(source)sources.push(n);return n;};
 let disposed=false;
 const release=(cut=false)=>{
  if(disposed)return;
  disposed=true;
  if(cut)for(const n of sources)try{n.stop(ctx.currentTime);}catch{/* ended or failed start */}
  for(const n of nodes)try{n.disconnect();}catch{/* disconnected */}
 };
 try{
  const bus=keep(ctx.createGain());bus.gain.value=.29;bus.connect(destination);
  for(const n of plan.events){
   const start=n.start+origin,end=n.end+origin,span=end-start;
   const contour=keep(ctx.createGain()),amplitude=n.kind==='count'?.16:.52;
   contour.gain.value=0;contour.gain.setValueAtTime(0,start);
   contour.gain.linearRampToValueAtTime(amplitude,start+Math.min(.023,span*.20));
   contour.gain.setValueAtTime(amplitude,end-Math.min(.044,span*.23));
   contour.gain.linearRampToValueAtTime(0,end);contour.connect(bus);
   for(const [partial,weight] of n.kind==='count'?[[1,1]]:[[1,1],[2,.15],[3,.048]]){
    if(n.hz*partial>=ctx.sampleRate*.47)continue;
    const osc=keep(ctx.createOscillator(),true),g=keep(ctx.createGain());
    osc.type='sine';osc.frequency.setValueAtTime(n.hz*partial,start);
    g.gain.value=weight;osc.connect(g);g.connect(contour);
    osc.start(start);osc.stop(end);
   }
  }
  return {release};
 }catch(e){release(true);throw e;}
}
export function arcPlayback(create=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx,active=null,revisions=0;
 function stop(){
  ++revisions;
  if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}
 }
 async function play(plan,done){
  stop();validate(plan);
  const latest=revisions;
  ctx??=create();
  try{if(ctx.state!=='running')await ctx.resume();}catch(e){if(latest!==revisions)return false;throw e;}
  if(latest!==revisions)return false;
  if(ctx.state!=='running')throw Error('浏览器未启用音频');
  const start=ctx.currentTime+.060,end=start+plan.seconds,state={graph:renderArc(ctx,plan,start),timer:0};
  active=state;
  function finish(){
   if(latest!==revisions||active!==state)return;
   const left=end-ctx.currentTime;
   if(left>.002){state.timer=setTimeout(finish,Math.max(16,left*1000+5));return;}
   state.graph.release();active=null;done?.();
  }
  state.timer=setTimeout(finish,1000*(plan.seconds+.081));
  return true;
 }
 return {play,stop};
}
