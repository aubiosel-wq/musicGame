// Four deterministic bowed-sound approximations, not sampled instruments.
export const VIOLIN_PARTIAL_RATIOS=Object.freeze([1,2,3,4]);
const profiles={
 reference:[1,.23,.11,.05],
 p1:[1,.32,.20,.085],p2:[1,.28,.23,.052],
 p3:[1,.39,.13,.096],p4:[1,.25,.19,.10],
};
const pan={reference:0,p1:-.48,p2:-.18,p3:.18,p4:.48};
const instrumentDesk={p1:1,p2:1,p3:2,p4:2};
const opens={G:55,D:62,A:69,E:76};
const hz=midi=>440*2**((midi-69)/12);

export function renderViolinDivisi(ctx,plan,origin=ctx.currentTime,target=ctx.destination){
 const seconds=plan?.durationMs/1000;
 if(!Number.isFinite(origin)||origin<0||!Number.isFinite(seconds)||seconds<.1||seconds>12||
    !Array.isArray(plan.events)||!plan.events.length||plan.events.length>40)throw new TypeError('Invalid violin plan');
 const sounding=new Map();
 for(const e of plan.events){
  if(!e||!['reference','violin'].includes(e.voice)||!['low','high'].includes(e.role)||
     !Number.isInteger(e.midi)||e.midi<52||e.midi>90||
     !Number.isFinite(e.atMs)||!Number.isFinite(e.durationMs)||e.atMs<0||e.durationMs<60||e.atMs+e.durationMs>plan.durationMs+1e-6)
   throw new RangeError('Invalid violin event');
  if(e.voice==='violin'){
   if(!Object.hasOwn(instrumentDesk,e.player)||instrumentDesk[e.player]!==e.desk||
      !Object.hasOwn(opens,e.string)||!Number.isInteger(e.offset)||e.offset<0||e.offset>5||opens[e.string]+e.offset!==e.midi)
    throw new RangeError('Invalid violin string coordinate');
   const key=e.player,from=e.atMs,to=from+e.durationMs,current=sounding.get(key)??[],order='GDAE';
   const overlap=current.filter(x=>from<x.to&&x.from<to);
   if(overlap.some(x=>Math.abs(order.indexOf(x.string)-order.indexOf(e.string))!==1))
    throw new RangeError('Overlapping violin pitches require two distinct adjacent strings');
   for(const [i,a] of overlap.entries())for(const b of overlap.slice(i+1)){
    if(Math.max(a.from,b.from,from)<Math.min(a.to,b.to,to))throw new RangeError('Three simultaneous strings outside this model');
   }
   current.push({from,to,string:e.string});sounding.set(key,current);
  }else if(e.player!==null||e.desk!==null||e.string!==null||e.offset!==null){
   throw new RangeError('Fixed score reference must not claim a player or string');
  }
 }
 const bus=ctx.createGain();bus.gain.value=.72;bus.connect(target);
 const active=new Set(),outlets=new Map();let released=false;
 function detach(pair){if(!active.delete(pair))return;pair.osc.disconnect();pair.env.disconnect();}
 function release(cut=false){
  if(released)return;released=true;
  for(const pair of active){if(cut)try{pair.osc.stop();}catch{}detach(pair);}
  for(const outlet of outlets.values())outlet.disconnect();
  bus.disconnect();
 }
 try{
  for(const e of plan.events){
   const owner=e.voice==='reference'?'reference':e.player,weights=profiles[owner];
   if(!outlets.has(owner)){
    const out=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():ctx.createGain();
    if(out.pan)out.pan.value=pan[owner];out.connect(bus);outlets.set(owner,out);
   }
   const on=origin+e.atMs/1000,off=on+e.durationMs/1000,duration=off-on,attack=Math.min(.039,duration*.19),releaseAt=Math.min(.046,duration*.22);
   for(const [i,ratio] of VIOLIN_PARTIAL_RATIOS.entries()){
    const osc=ctx.createOscillator(),env=ctx.createGain(),pair={osc,env},gain=env.gain;
    const peak=weights[i]*(owner==='reference' ? .125 : .081);
    osc.type='sine';osc.frequency.setValueAtTime(hz(e.midi)*ratio,on);
    gain.setValueAtTime(0,on);gain.linearRampToValueAtTime(peak,on+attack);
    gain.linearRampToValueAtTime(peak*.75,off-releaseAt);gain.linearRampToValueAtTime(0,off);
    osc.connect(env).connect(outlets.get(owner));active.add(pair);
    osc.addEventListener('ended',()=>detach(pair),{once:true});osc.start(on);osc.stop(off);
   }
  }
 }catch(error){release(true);throw error;}
 return {end:origin+seconds,release};
}

export function createViolinDivisiAudio(factory=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let context,active=null,version=0;
 function stop(){
  version++;if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}
 }
 async function play(plan,done){
  stop();const token=version;
  if(!context||context.state==='closed'){
   const created=context=factory();
   created.addEventListener?.('statechange',()=>{if(context===created&&created.state!=='running')active?.interrupt();});
  }
  if(context.state!=='running')await context.resume();
  if(token!==version)return false;
  if(context.state!=='running')throw Error('Violin audio unavailable');
  const graph=renderViolinDivisi(context,plan,context.currentTime+.055),run={graph,timer:0,interrupt:null};active=run;
  function finish(completed){
   if(active!==run||version!==token)return;
   clearTimeout(run.timer);active=null;graph.release(!completed);done?.({completed});
  }
  run.interrupt=()=>finish(false);
  const poll=()=>{
   if(active!==run||version!==token)return;
   if(context.state!=='running'){finish(false);return;}
   const left=(graph.end-context.currentTime)*1000;
   if(left<=0)finish(true);else run.timer=setTimeout(poll,Math.max(10,left+4));
  };
  poll();return true;
 }
 return {play,stop};
}
