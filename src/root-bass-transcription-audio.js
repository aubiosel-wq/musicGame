// One neutral passive timbre; source, reference and both written pins have no hidden pan cue.
const shape=[.76,.19,.05];
const colors={source:{shape,side:0},bass:{shape,side:0},root:{shape,side:0},reference:{shape,side:0}};
export function renderRootBass(ctx,plan,origin=ctx.currentTime,target=ctx.destination){
 if(!Number.isFinite(origin)||!Number.isFinite(plan?.seconds)||plan.seconds<.05||plan.seconds>30||
  !Array.isArray(plan?.events)||plan.events.length>24)throw new TypeError('Invalid transcription draft');
 const edges=[];
 for(const n of plan.events){
  if(!n||!Object.hasOwn(colors,n.role)||!Number.isFinite(n.hz)||n.hz<35||n.hz>1900||
   !Number.isFinite(n.start)||!Number.isFinite(n.end)||n.start<0||n.end-n.start<.026||n.end>plan.seconds+.001||
   !Number.isFinite(n.gain)||n.gain<0||n.gain>.29)throw new RangeError('Invalid transcription score event');
  edges.push([n.start,n.gain],[n.end,-n.gain]);
 }
 edges.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);let peak=0;
 for(const point of edges){peak+=point[1];if(peak>.62)throw new RangeError('Too many simultaneous draft sounds');}
 const bus=ctx.createGain(),nodes=new Set(),tracks={};
 bus.gain.value=.75;bus.connect(target);
 for(const [line,style] of Object.entries(colors)){
  const channel=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():ctx.createGain();
  if(channel.pan)channel.pan.value=style.side;channel.connect(bus);tracks[line]=channel;
 }
 let dead=false;
 function detach(n){if(!nodes.delete(n))return;try{n.osc.disconnect();n.gain.disconnect();}catch{/* detached */}}
 function release(cut=false){
  if(dead)return;dead=true;
  for(const n of nodes){if(cut)try{n.osc.stop();}catch{/* ended */}detach(n);}
  for(const n of Object.values(tracks))try{n.disconnect();}catch{/* detached */}
  try{bus.disconnect();}catch{/* detached */}
 }
 try{
  for(const n of plan.events){
   const a=origin+n.start,b=origin+n.end,L=b-a;
   for(const [partial,weight] of colors[n.role].shape.entries()){
    const o=ctx.createOscillator(),g=ctx.createGain(),entry={osc:o,gain:g};
    const p=g.gain,amp=n.gain*weight;
    o.type='sine';o.frequency.setValueAtTime(n.hz*(partial+1),a);
    p.setValueAtTime(0,a);p.linearRampToValueAtTime(amp,a+Math.min(.022,L*.16));
    p.setValueAtTime(amp*.82,b-Math.min(.027,L*.22));p.linearRampToValueAtTime(0,b);
    o.connect(g).connect(tracks[n.role]);nodes.add(entry);
    o.addEventListener('ended',()=>detach(entry),{once:true});o.start(a);o.stop(b+.001);
   }
  }
 }catch(e){release(true);throw e;}
 return {seconds:plan.seconds,release};
}
export function rootBassAudio(factory=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let context,active=null,rev=0;
 function stop(){rev++;if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}}
 async function play(plan,ended){
  stop();const id=rev;
  if(!context||context.state==='closed'){
   context=factory();const own=context;
   own.addEventListener?.('statechange',()=>{if(context===own&&own.state!=='running')active?.interrupt();});
  }
  if(context.state!=='running')await context.resume();
  if(id!==rev)return false;
  if(context.state!=='running')throw Error('Local transcription audio unavailable');
  const origin=context.currentTime+.062,graph=renderRootBass(context,plan,origin),end=origin+graph.seconds,run={graph,timer:0,interrupt:null};active=run;
  const finalize=completed=>{
   if(active!==run||id!==rev)return;
   clearTimeout(run.timer);active=null;graph.release(!completed);ended?.({completed});
  };
  run.interrupt=()=>finalize(context.currentTime>=end-.004);
  const finish=()=>{
   if(active!==run||id!==rev)return;
   const time=end-context.currentTime;
   if(time>.004&&context.state==='running'){run.timer=setTimeout(finish,Math.max(16,time*1000+6));return;}
   finalize(time<=.004);
  };
  run.timer=setTimeout(finish,(graph.seconds+.082)*1000);
  return true;
 }
 return {play,stop};
}
