// Synthetic, authored percussion proxies. A cymbal's samples and end time do
// not depend on where the avatar walks, handles a beater, or chooses a cue.
const clamps = {cymbal:[307,509,779,1211,1831,2789],snare:[176,359,487]};
const K = (n,lo,hi) => Number.isFinite(n) && n>=lo && n<=hi;
const types = new Set(['sine','triangle','square']);
const scopeNames = new Set(['score','draft','sources']);
function validate(plan, start) {
 if(!scopeNames.has(plan?.scope)||!K(start,0,Number.MAX_SAFE_INTEGER)||plan.durationMs!==6000||
    !Array.isArray(plan.events)||plan.events.length>24) throw new RangeError('Invalid percussion exchange plan');
 let edges=[];
 for(const n of plan.events){
  if(!n || !K(n.startMs,0,6000) || !K(n.endMs,n.startMs+25,6000) ||
     !K(n.gain,.002,.19) || !K(n.attackMs,1,30) || !K(n.releaseMs,2,2600) ||
     n.attackMs+n.releaseMs>n.endMs-n.startMs ||
     (n.soundKey==='tone' ? n.role!=='source'||!K(n.hz,80,900)||!types.has(n.wave) :
      !Object.hasOwn(clamps,n.soundKey)||n.role!==n.soundKey||n.hz!==null||n.wave!==null)){
   throw new RangeError('Invalid original event');
  }
  edges.push([n.startMs,n.gain],[n.endMs,-n.gain]);
 }
 let gain=0;
 for(const [ , delta ] of edges.sort((a,b)=>a[0]-b[0]||a[1]-b[1])){
  gain+=delta;if(gain>.56)throw new RangeError('Composite gain unsafe');
 }
}
const cache=new WeakMap();
function bank(ctx,key,ms){
 let made=cache.get(ctx);
 if(!made){made=new Map();cache.set(ctx,made);}
 const k=key+':'+ms;
 if(made.has(k))return made.get(k);
 const rate=ctx.sampleRate, total=Math.ceil(rate*ms/1000), b=ctx.createBuffer(1,total,rate), out=b.getChannelData(0);
 const modes=clamps[key], snare=key==='snare';
 let seed=snare?0x2468ace1:0x9e37b99a, prev=0;
 for(let i=0;i<out.length;i++){
  const t=i/rate;
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const raw=seed/2147483648-1, noise=(raw-prev)*.5;
  prev=raw;
  const modal = modes.reduce((sum,hz,j)=>sum+Math.sin(t*2*Math.PI*hz)*(1-.6*j/modes.length),0)/modes.length;
  out[i]=snare?(.57*raw+.43*modal)*Math.exp(-t*7):(.21*noise*Math.exp(-t*8.1)+.79*modal)*Math.exp(-t*1.06);
 }
 made.set(k,b);return b;
}
export function renderPercussionChangeWalk(ctx,plan,origin=ctx.currentTime,target=ctx.destination){
 validate(plan,origin);
 const master=ctx.createGain(), nodes=new Set();
 master.connect(target);
 const time=ms=>origin+ms/1000;
 let dead=false;
 function detach(n){
  if(!nodes.delete(n))return;
  try{n.source.disconnect();n.gain.disconnect();}catch{/* ended */}
 }
 function close(cut=true){
  if(dead)return;dead=true;
  for(const n of nodes){
   if(cut)try{n.source.stop();}catch{/* ended */}
   detach(n);
  }
  try{master.disconnect();}catch{/* ended */}
 }
 try{
  for(const e of plan.events){
   const a=time(e.startMs),b=time(e.endMs),pitched=e.soundKey==='tone';
   const source=pitched?ctx.createOscillator():ctx.createBufferSource(),gain=ctx.createGain();
   const n={source,gain};nodes.add(n);
   if(pitched){source.type=e.wave;source.frequency.setValueAtTime(e.hz,a);}
   else source.buffer=bank(ctx,e.soundKey,e.endMs-e.startMs);
   gain.gain.setValueAtTime(0,a);
   gain.gain.linearRampToValueAtTime(e.gain,time(e.startMs+e.attackMs));
   if(e.startMs+e.attackMs<e.endMs-e.releaseMs)gain.gain.setValueAtTime(e.gain,time(e.endMs-e.releaseMs));
   gain.gain.linearRampToValueAtTime(0,b);
   source.connect(gain).connect(master);
   source.addEventListener?.('ended',()=>detach(n),{once:true});
   source.start(a);source.stop(b);
  }
 } catch (error) { close();throw error; }
 return {durationMs:plan.durationMs,close};
}
export function makePercussionWalkTransport(create=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let context=null,playing=null,version=0;
 function stop(){
  version++;
  const active=playing;playing=null;
  if(active){clearTimeout(active.timer);active.native.close();}
 }
 async function start(plan,complete){
  stop();const k=version;
  if(!context||context.state==='closed'){
   context=create();const own=context;
   own.addEventListener?.('statechange',()=>{if(own===context&&own.state!=='running')playing?.finish(false);});
  }
  const own=context;
  if(own.state!=='running')await own.resume();
  if(k!==version)return null;
  if(own.state!=='running')throw Error('Audio context not ready');
  const origin=own.currentTime+.100,native=renderPercussionChangeWalk(own,plan,origin);
  const active={native,timer:0,finish(ok){
   if(playing!==active||k!==version)return;
   playing=null;clearTimeout(active.timer);native.close(!ok);complete?.(ok===true);
  }};
  playing=active;
  const clock=()=>{
   if(playing!==active||k!==version)return;
   if(own.state!=='running'){active.finish(false);return;}
   const left=origin+plan.durationMs/1000-own.currentTime;
   if(left<=0)active.finish(true);else active.timer=setTimeout(clock,Math.max(12,left*1000+6));
  };
  active.timer=setTimeout(clock,plan.durationMs+110);
  return {elapsed:()=>playing===active&&own.state==='running'?(own.currentTime-origin)*1000:null};
 }
 return {start,stop};
}
