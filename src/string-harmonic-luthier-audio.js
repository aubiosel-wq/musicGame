// Idealized pitch audition; this is not a bowed/struck-string sample, acoustic model, or microphone.
// All lead events with the same frequency/level share the same timbre regardless of touch/stop.
const m={lead:{scale:.23,upper:.24},accompaniment:{scale:.16,upper:.12}};
export function renderHarmonicLuthier(ctx, plan, start=ctx.currentTime, target=ctx.destination){
 const events=plan?.events;
 if(!Number.isFinite(start)||!Number.isFinite(plan?.seconds)||plan.seconds<.05||plan.seconds>45||
  !Array.isArray(events)||events.length>96)
  throw new TypeError('Invalid bounded string audition');
 for(const n of events){
  if(!n||!Object.hasOwn(m,n.stem)||!Number.isFinite(n.hz)||n.hz<40||n.hz>2200||
   !Number.isFinite(n.start)||n.start<0||!Number.isFinite(n.end)||n.end-n.start<.025||n.end>plan.seconds+.001||
   !Number.isFinite(n.gain)||n.gain<0||n.gain>1)throw new RangeError('Unsafe audition event');
 }
 const points=events.flatMap(n=>[[n.start,m[n.stem].scale*n.gain],[n.end,-m[n.stem].scale*n.gain]]);
 points.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);let sum=0;
 for(const point of points){sum+=point[1];if(sum>.63)throw new RangeError('Too much simultaneous simulated energy');}
 const bus=ctx.createGain(),nodes=new Set();
 bus.gain.value=.90;bus.connect(target);
 let disconnected=false;
 function release(cut=false){
  if(disconnected)return;disconnected=true;
  for(const n of nodes){
   if(cut)try{n.osc.stop();}catch{/* already ended */}
   try{n.osc.disconnect();n.gain.disconnect();}catch{/* disconnected */}
  }
  nodes.clear();try{bus.disconnect();}catch{/* disconnected */}
 }
 try{
  for(const n of events){
   const t=start+n.start,e=start+n.end,L=e-t,flavor=m[n.stem];
   for(const [partial,balance,shape] of [[1,1-flavor.upper,'sine'],[2,flavor.upper,'sine']]){
    const osc=ctx.createOscillator(),g=ctx.createGain(),amp=flavor.scale*n.gain*balance,entry={osc,gain:g};
    osc.type=shape;osc.frequency.setValueAtTime(partial*n.hz,t);
    g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(amp,t+Math.min(.025,L*.18));
    g.gain.setValueAtTime(amp*.80,e-Math.min(.042,L*.28));
    g.gain.linearRampToValueAtTime(0,e);
    osc.connect(g).connect(bus);nodes.add(entry);
    osc.addEventListener('ended',()=>{if(nodes.delete(entry)){osc.disconnect();g.disconnect();}},{once:true});
    osc.start(t);osc.stop(e+.002);
   }
  }
 }catch(e){release(true);throw e;}
 return {release,seconds:plan.seconds};
}
export function harmonicLuthierAudio(make=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx=null,active=null,version=0;
 function stop(){
  version++;
  if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}
 }
 async function play(plan,ended){
  stop();const id=version;
  if(!ctx||ctx.state==='closed')ctx=make();
  if(ctx.state!=='running')await ctx.resume();
  if(id!==version)return false;
  if(ctx.state!=='running')throw Error('Local audio unavailable');
  const start=ctx.currentTime+.06,graph=renderHarmonicLuthier(ctx,plan,start);
  const state={graph,timer:0},deadline=start+graph.seconds;active=state;
  const finish=()=>{
   if(active!==state||id!==version)return;
   const remaining=deadline-ctx.currentTime;
   if(remaining>.004&&ctx.state==='running'){state.timer=setTimeout(finish,Math.max(17,remaining*1000+5));return;}
   graph.release(remaining>.004);active=null;ended?.();
  };
  state.timer=setTimeout(finish,graph.seconds*1000+76);
  return true;
 }
 return {play,stop};
}
