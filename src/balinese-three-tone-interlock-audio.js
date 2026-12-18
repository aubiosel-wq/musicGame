// Original pitched synthetic pulse, never an instrument/tuning or an archival sound sample.
const upper=new Set(['A','B','composite']);
export function renderInterlock(ctx,plan,start=ctx.currentTime,target=ctx.destination){
 if(!Number.isFinite(start)||!Number.isFinite(plan?.seconds)||plan.seconds<=0||plan.seconds>30||
  !Array.isArray(plan.events)||plan.events.length>96)throw new TypeError('Invalid interlocking transport');
 const edges=[];
 for(const n of plan.events){
  if(!n||!Number.isFinite(n.hz)||n.hz<60||n.hz>1100||
    (!upper.has(n.voice)&&n.voice!=='lower')||!Number.isFinite(n.start)||!Number.isFinite(n.end)||
    n.start<0||n.end-n.start<.02||n.end>plan.seconds+.001||
    !Number.isFinite(n.gain)||n.gain<0||n.gain>.40)throw new RangeError('Invalid original sound event');
  edges.push([n.start,n.gain],[n.end,-n.gain]);
 }
 edges.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);let amp=0;
 for(const [t,y] of edges){amp+=y;if(amp>.72)throw new RangeError('Too many simultaneous synthetic attacks');}
 const nodeBus=ctx.createGain(),active=new Set();nodeBus.gain.value=.73;nodeBus.connect(target);
 let released=false;
 const remove=x=>{
  if(!active.delete(x))return;
  try{x.osc.disconnect();x.gain.disconnect();}catch{/* already detached */}
 };
 function release(cut=false){
  if(released)return;released=true;
  for(const x of active){if(cut)try{x.osc.stop();}catch{/* ended */}remove(x);}
  try{nodeBus.disconnect();}catch{/* detached */}
 }
 try{
  for(const e of plan.events){
   const a=start+e.start,z=start+e.end,L=z-a;
   // Equal upper tone for either authored part; audible composite cannot certify the part assignment.
   const partials=e.voice==='lower'?[[1,.91],[2,.09]]:[[1,.75],[2,.19],[3,.06]];
   for(const [n,mix] of partials){
    const osc=ctx.createOscillator(),gain=ctx.createGain(),x={osc,gain},peak=e.gain*mix;
    osc.type='sine';osc.frequency.setValueAtTime(e.hz*n,a);
    const g=gain.gain;
    g.setValueAtTime(0,a);g.linearRampToValueAtTime(peak,a+Math.min(.010,L*.2));
    g.linearRampToValueAtTime(peak*.37,a+L*.51);g.linearRampToValueAtTime(0,z);
    osc.connect(gain).connect(nodeBus);active.add(x);
    osc.addEventListener('ended',()=>remove(x),{once:true});osc.start(a);osc.stop(z+.001);
   }
  }
 }catch(e){release(true);throw e;}
 return {release,seconds:plan.seconds};
}
export function interlockAudio(factory=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx,run=null,seq=0;
 function stop(){seq++;if(run){clearTimeout(run.timer);run.graph.release(true);run=null;}}
 async function play(plan,ended){
  stop();const id=seq;
  if(!ctx||ctx.state==='closed'){
   ctx=factory();const saved=ctx;
   saved.addEventListener?.('statechange',()=>{if(saved===ctx&&run&&ctx.state!=='running')run.interrupt();});
  }
  if(ctx.state!=='running')await ctx.resume();
  if(id!==seq)return false;
  if(ctx.state!=='running')throw Error('Local audio is not running');
  const origin=ctx.currentTime+.055,graph=renderInterlock(ctx,plan,origin),end=origin+graph.seconds;
  const r={graph,timer:0,interrupt:null};run=r;
  function finish(completed){
   if(run!==r||id!==seq)return;
   clearTimeout(r.timer);graph.release(!completed);run=null;ended?.({completed});
  }
  r.interrupt=()=>finish(ctx.currentTime>=end-.004);
  function check(){
   if(run!==r||id!==seq)return;
   const time=end-ctx.currentTime;
   if(time>.004&&ctx.state==='running'){r.timer=setTimeout(check,Math.max(16,time*1000+5));return;}
   finish(time<=.004);
  }
  r.timer=setTimeout(check,(graph.seconds+.075)*1000);
  return true;
 }
 return {play,stop};
}
