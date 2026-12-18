// Actual fixed original note events with separate neutral synthetic voice/piano colors.
// The adapter never stretches or follows a singer, and never splits an authored piano gate.
const voices={voice:{shape:[.74,.19,.07]},piano:{shape:[.76,.18,.06]}};
export function renderCollaborativePiano(ctx,plan,origin=ctx.currentTime,target=ctx.destination){
 if(!Number.isFinite(origin)||!Number.isFinite(plan?.seconds)||plan.seconds<.06||plan.seconds>30||
  !Array.isArray(plan?.events)||plan.events.length>80)throw new TypeError('Invalid bounded two-take plan');
 const edges=[];
 for(const n of plan.events){
  if(!n||!Object.hasOwn(voices,n.stem)||!Number.isFinite(n.hz)||n.hz<40||n.hz>1600||
   !Number.isFinite(n.start)||!Number.isFinite(n.end)||n.start<0||n.end-n.start<.026||n.end>plan.seconds+.001||
   !Number.isFinite(n.gain)||n.gain<0||n.gain>.17)throw new RangeError('Invalid score note');
  edges.push([n.start,n.gain],[n.end,-n.gain]);
 }
 edges.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);let sum=0;
 for(const edge of edges){sum+=edge[1];if(sum>.49)throw new RangeError('Too much simultaneous modeled energy');}
 const bus=ctx.createGain(),nodes=new Set();bus.gain.value=.78;bus.connect(target);
 let dead=false;
 function remove(n){
  if(!nodes.delete(n))return;
  try{n.osc.disconnect();n.gain.disconnect();}catch{/* detached */}
 }
 function release(kill=false){
  if(dead)return;dead=true;
  for(const n of nodes){if(kill)try{n.osc.stop();}catch{/* ended */}remove(n);}
  try{bus.disconnect();}catch{/* detached */}
 }
 try{
  for(const event of plan.events){
   const t=origin+event.start,end=origin+event.end,length=end-t;
   const piano=event.stem==='piano';
   for(const [n,weight] of voices[event.stem].shape.entries()){
    const osc=ctx.createOscillator(),gain=ctx.createGain(),entry={osc,gain};
    const amp=event.gain*weight,peak=gain.gain;
    osc.type='sine';osc.frequency.setValueAtTime(event.hz*(n+1),t);
    peak.setValueAtTime(0,t);
    peak.linearRampToValueAtTime(amp,t+Math.min(piano?.014:.034,length*.15));
    if(piano)peak.linearRampToValueAtTime(amp*.57,t+Math.min(.19,length*.5));
    peak.setValueAtTime(amp*(piano?.57:1),end-Math.min(.026,length*.22));
    peak.linearRampToValueAtTime(0,end);
    osc.connect(gain).connect(bus);nodes.add(entry);
    osc.addEventListener('ended',()=>remove(entry),{once:true});osc.start(t);osc.stop(end+.001);
   }
  }
 }catch(e){release(true);throw e;}
 return {seconds:plan.seconds,release};
}
export function collaborativePianoAudio(make=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx,active=null,version=0;
 function stop(){version++;if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}}
 async function play(plan,ended){
  stop();const key=version;
  if(!ctx||ctx.state==='closed'){
   ctx=make();const current=ctx;
   current.addEventListener?.('statechange',()=>{if(ctx===current&&ctx.state!=='running')active?.interrupt();});
  }
  if(ctx.state!=='running')await ctx.resume();
  if(key!==version)return false;
  if(ctx.state!=='running')throw Error('Local rehearsal sound unavailable');
  const origin=ctx.currentTime+.06,graph=renderCollaborativePiano(ctx,plan,origin),end=origin+graph.seconds;
  const run={graph,timer:0,interrupt:null};active=run;
  function close(completed){
   if(active!==run||key!==version)return;
   clearTimeout(run.timer);active=null;graph.release(!completed);ended?.({completed});
  }
  run.interrupt=()=>close(ctx.currentTime>=end-.004);
  function finish(){
   if(active!==run||key!==version)return;
   const time=end-ctx.currentTime;
   if(time>.004&&ctx.state==='running'){run.timer=setTimeout(finish,Math.max(16,time*1000+5));return;}
   close(time<=.004);
  }
  run.timer=setTimeout(finish,(graph.seconds+.080)*1000);
  return true;
 }
 return {play,stop};
}
