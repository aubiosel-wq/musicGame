// Original synthetic rendition of actual source IDs at actual onsets (never quantizes to the reduction windows).
const colors={upper:{side:.24,wave:'triangle',level:.45},inner:{side:0,wave:'sine',level:.33},bass:{side:-.23,wave:'sine',level:.52}};
export function renderForeground(ctx,plan,when=ctx.currentTime,target=ctx.destination){
 if(!Number.isFinite(when)||!Number.isFinite(plan?.seconds)||plan.seconds<.05||plan.seconds>60||
  !Array.isArray(plan?.events)||plan.events.length>160)throw new TypeError('Invalid reduction transport');
 const occupied=[];
 for(const event of plan.events){
  if(!event||!Object.hasOwn(colors,event.voice)||!Number.isFinite(event.start)||!Number.isFinite(event.end)||
   event.start<0||event.end-event.start<.025||event.end>plan.seconds+.001||
   !Number.isFinite(event.hz)||event.hz<28||event.hz>2300||
   !Number.isFinite(event.gain)||event.gain<0||event.gain>1)
   throw new RangeError('Invalid original reduction event');
  const amp=colors[event.voice].level*event.gain;
  occupied.push([event.start,amp],[event.end,-amp]);
 }
 occupied.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 let sum=0;for(const x of occupied){sum+=x[1];if(sum>.90)throw new RangeError('Excessive simultaneous reduction level');}
 const bus=ctx.createGain(),tracks={},nodes=new Set();
 bus.gain.value=.72;bus.connect(target);
 for(const [id,color] of Object.entries(colors)){
  const channel=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():ctx.createGain();
  if(channel.pan)channel.pan.value=color.side;channel.connect(bus);tracks[id]=channel;
 }
 let closed=false;
 const dispose=n=>{
  if(!nodes.delete(n))return;
  try{n.osc.disconnect();n.gain.disconnect();}catch{/* disconnected */}
 };
 const release=(abort=false)=>{
  if(closed)return;closed=true;
  for(const n of nodes){if(abort)try{n.osc.stop();}catch{/* ended */}dispose(n);}
  for(const t of Object.values(tracks))try{t.disconnect();}catch{/* disconnected */}
  try{bus.disconnect();}catch{/* disconnected */}
 };
 try{
  for(const event of plan.events){
   const a=when+event.start,b=when+event.end,length=b-a;
   const color=colors[event.voice],osc=ctx.createOscillator(),gain=ctx.createGain(),node={osc,gain};
   osc.type=color.wave;osc.frequency.setValueAtTime(event.hz,a);
   const amp=color.level*event.gain,p=gain.gain;
   p.setValueAtTime(0,a);p.linearRampToValueAtTime(amp,a+Math.min(.022,length*.16));
   p.setValueAtTime(amp*.73,b-Math.min(.042,length*.24));p.linearRampToValueAtTime(0,b);
   osc.connect(gain).connect(tracks[event.voice]);nodes.add(node);
   osc.addEventListener('ended',()=>dispose(node),{once:true});osc.start(a);osc.stop(b+.001);
  }
 }catch(e){release(true);throw e;}
 return {seconds:plan.seconds,release};
}
export function foregroundAudio(factory=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx,active,rev=0;
 function stop(){rev++;if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}}
 async function play(plan,ended){
  stop();const key=rev;
  if(!ctx||ctx.state==='closed')ctx=factory();
  if(ctx.state!=='running')await ctx.resume();
  if(key!==rev)return false;
  if(ctx.state!=='running')throw Error('Local audio not running');
  const start=ctx.currentTime+.065,graph=renderForeground(ctx,plan,start);
  const run={graph,timer:0},deadline=start+graph.seconds;active=run;
  const finish=()=>{
   if(active!==run||rev!==key)return;
   const rem=deadline-ctx.currentTime;
   if(rem>.002&&ctx.state==='running'){run.timer=setTimeout(finish,Math.max(16,rem*1000+6));return;}
   graph.release(rem>.002);active=null;ended?.();
  };
  run.timer=setTimeout(finish,(graph.seconds+.085)*1000);
  return true;
 }
 return {play,stop};
}
