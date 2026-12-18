const POS=Object.freeze({bass:-.30,tenor:-.10,alto:.10,soprano:.30});
const PARTIALS=Object.freeze([1,.34,.12]);
export function renderAugmented(ctx,plan,start=ctx.currentTime,out=ctx.destination){
 if(!Number.isFinite(plan?.seconds)||plan.seconds<=0||plan.seconds>25||!Array.isArray(plan.events)||plan.events.length>100)throw new TypeError('Invalid progression');
 const getHz=e=>Number.isFinite(e.hz)?e.hz:440*2**((e.midi-69)/12);
 if(plan.events.some(e=>!Object.hasOwn(POS,e.voice)||![e.start,e.end,getHz(e)].every(Number.isFinite)||
 e.start<0||e.end<=e.start||e.end>plan.seconds+.000001||getHz(e)<45||getHz(e)>1750))throw new TypeError('Invalid independent voice note');
 const edges=[],oscs=[],panMap=new Map();let ended=false;
 function release(cut=false){
  if(ended)return;ended=true;
  if(cut)for(const o of oscs)try{o.stop();}catch{/* stopped */}
  for(const node of edges)try{node.disconnect();}catch{/* detached */}
  oscs.length=0;edges.length=0;panMap.clear();
 }
 try{
  const master=ctx.createGain();edges.push(master);master.gain.value=.85;master.connect(out);
  for(const e of plan.events){
   let p=panMap.get(e.voice);
   if(!p){
    p=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():master;
    if(p!==master){edges.push(p);p.pan.value=POS[e.voice];p.connect(master);}
    panMap.set(e.voice,p);
   }
   const env=ctx.createGain();edges.push(env);env.connect(p);
   const a=start+e.start,b=start+e.end,d=b-a,gain=.108;
   env.gain.setValueAtTime(0,a);
   env.gain.linearRampToValueAtTime(gain,a+Math.min(.025,d*.18));
   env.gain.setValueAtTime(gain,b-Math.min(.059,d*.24));
   env.gain.linearRampToValueAtTime(0,b);
   for(const [i,level] of PARTIALS.entries()){
    const o=ctx.createOscillator(),g=ctx.createGain();edges.push(o,g);oscs.push(o);
    o.type='sine';o.frequency.value=(i+1)*getHz(e);g.gain.value=level;
    o.connect(g);g.connect(env);o.start(a);o.stop(b);
   }
  }
  return {release};
 }catch(e){release(true);throw e;}
}
export function augmentedAudio(create=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx,active=null,rev=0;
 function stop(){++rev;if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}}
 async function play(plan,end){
  stop();const here=rev;
  if(!Number.isFinite(plan?.seconds)||plan.seconds<=0||plan.seconds>25)throw new TypeError('Invalid progression');
  ctx??=create();
  try{if(ctx.state!=='running')await ctx.resume();}catch(e){if(here!==rev)return false;throw e;}
  if(here!==rev)return false;
  if(ctx.state!=='running')throw Error('Audio is unavailable');
  const origin=ctx.currentTime+.055,deadline=origin+plan.seconds,run={graph:renderAugmented(ctx,plan,origin),timer:0};active=run;
  function finish(){
   if(here!==rev||active!==run)return;
   const left=deadline-ctx.currentTime;
   if(left>.002){run.timer=setTimeout(finish,Math.max(16,left*1000+8));return;}
   run.graph.release();active=null;end?.();
  }
  run.timer=setTimeout(finish,(plan.seconds+.075)*1000);
  return true;
 }
 return {play,stop};
}
