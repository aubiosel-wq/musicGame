// Original wordless voices and synthetic knocks, not human/archival audio or instrument modeling.
const layer=Object.freeze({
 token:Object.freeze({partial:[1,.38,.42,.18,.075],attack:.024,release:.060,level:.85,pan:.14}),
 knock:Object.freeze({partial:[1,.52,.16],attack:.005,release:.043,level:.71,pan:-.15}),
 marker:Object.freeze({partial:[1,.08],attack:.004,release:.018,level:.38,pan:0}),
});
export function localPlan(plan,t){
 if(!Number.isFinite(t)||t<0||t>=plan?.seconds||!Array.isArray(plan?.events))return null;
 const left=Math.max(0,t-.40),right=Math.min(plan.seconds,t+.49),offset=.12,mark=(t-left)+offset;
 const events=plan.events.filter(e=>e.start>=left&&e.start<right).map(e=>({...e,start:e.start-left+offset,end:e.end-left+offset}));
 // The candidate's reference ping is not a source onset and cannot be treated as proof.
 events.push({kind:'marker',voice:'marker',start:mark,end:mark+.034,hz:1123,level:.065});
 return {seconds:Math.max(right-left+offset+.12,mark+.09,...events.map(e=>e.end+.035)),events};
}
export function renderNoh(ctx,plan,start=ctx.currentTime,out=ctx.destination){
 if(!Number.isFinite(plan?.seconds)||plan.seconds<=0||plan.seconds>25||!Array.isArray(plan.events)||plan.events.length>100)throw new TypeError('Invalid original take');
 if(plan.events.some(e=>!Object.hasOwn(layer,e.kind)||![e.start,e.end,e.hz,e.level].every(Number.isFinite)||
 e.start<0||e.end>plan.seconds+.00001||e.end<=e.start||e.hz<30||e.hz>1700||e.level<0||e.level>.40))throw new TypeError('Invalid planned note');
 const edges=[],oscs=[],pans=new Map();let ended=false;
 function release(cut=false){
  if(ended)return;ended=true;
  if(cut)for(const o of oscs)try{o.stop();}catch{/* already ended */}
  for(const n of edges)try{n.disconnect();}catch{/* already detached */}
  oscs.length=0;edges.length=0;pans.clear();
 }
 try{
  const master=ctx.createGain();edges.push(master);master.gain.value=.86;master.connect(out);
  for(const e of plan.events){
   let lane=pans.get(e.kind),f=layer[e.kind];
   if(!lane){
    lane=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():master;
    if(lane!==master){edges.push(lane);lane.pan.value=f.pan;lane.connect(master);}
    pans.set(e.kind,lane);
   }
   const a=start+e.start,b=start+e.end,d=b-a,v=e.level*f.level;
   const env=ctx.createGain();edges.push(env);env.connect(lane);
   env.gain.setValueAtTime(0,a);
   env.gain.linearRampToValueAtTime(v,a+Math.min(f.attack,d*.28));
   const tail=b-Math.min(f.release,d*.25);
   if(e.kind==='knock')env.gain.linearRampToValueAtTime(v*.42,tail);
   else env.gain.setValueAtTime(v,tail);
   env.gain.linearRampToValueAtTime(0,b);
   for(const [i,gain] of f.partial.entries()){
    const o=ctx.createOscillator(),g=ctx.createGain();edges.push(o,g);oscs.push(o);
    o.type='sine';o.frequency.value=(i+1)*e.hz;
    g.gain.value=gain;g.connect(env);o.connect(g);o.start(a);o.stop(b);
   }
  }
  return {release};
 }catch(e){release(true);throw e;}
}
export function nohAudio(create=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx,rev=0,active=null;
 function stop(){++rev;if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}}
 async function play(plan,end){
  stop();const here=rev;
  if(!Number.isFinite(plan?.seconds)||plan.seconds<=0||plan.seconds>25)throw new TypeError('Invalid original take');
  ctx??=create();
  try{if(ctx.state!=='running')await ctx.resume();}catch(e){if(here!==rev)return false;throw e;}
  if(here!==rev)return false;
  if(ctx.state!=='running')throw Error('Audio is unavailable');
  const origin=ctx.currentTime+.05,deadline=origin+plan.seconds,run={timer:0,graph:renderNoh(ctx,plan,origin)};
  active=run;
  const finish=()=>{
   if(here!==rev||active!==run)return;
   const remain=deadline-ctx.currentTime;
   if(remain>.002){run.timer=setTimeout(finish,Math.max(16,remain*1000+8));return;}
   run.graph.release();active=null;end?.();
  };
  run.timer=setTimeout(finish,(plan.seconds+.070)*1000);
  return true;
 }
 return {play,stop};
}
