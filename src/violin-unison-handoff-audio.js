// Pedagogic bowed partials. A tie is one model event, so the graph never inserts
// a seam oscillator or volume attack. Preparing a cue never enters this graph.
export const HANDOFF_PARTIALS=Object.freeze([1,2,3,4]);
const chairs={p1:{desk:1,pan:-.52,tone:[1,.32,.18,.07]},p2:{desk:1,pan:-.19,tone:[1,.27,.20,.055]},p3:{desk:2,pan:.19,tone:[1,.36,.12,.089]},p4:{desk:2,pan:.52,tone:[1,.25,.18,.093]}};
const freq=midi=>440*2**((midi-69)/12);
const scores={guide:{tickMs:260,seam:8},transfer:{tickMs:230,seam:6}};
export function renderViolinUnisonHandoff(ctx,plan,origin=ctx.currentTime,target=ctx.destination){
 const score=plan&&Object.hasOwn(scores,plan.id)?scores[plan.id]:null,seconds=plan?.durationMs/1000;
 if(!score||!Number.isFinite(origin)||origin<0||!Number.isFinite(seconds)||seconds<.2||seconds>8||
   !['fixed','draft'].includes(plan.mode)||!Array.isArray(plan.events)||!plan.events.length||plan.events.length>40)
  throw new TypeError('Invalid unison handoff plan');
 const intervals=new Map();
 for(const e of plan.events){
  const seat=e&&Object.hasOwn(chairs,e.player)?chairs[e.player]:null,tied=e?.tiedAcross;
  if(!seat||seat.desk!==e.desk||e.voice!==(plan.mode==='fixed'?'reference':'violin')||
   !['pre','unis','tail'].includes(e.phase)||!['low','high','unison'].includes(e.part)||
   !Number.isInteger(e.midi)||e.midi<52||e.midi>88||typeof tied!=='boolean'||
   !Number.isInteger(e.startTick)||!Number.isInteger(e.endTick)||e.startTick<0||e.endTick<=e.startTick||
   e.atMs!==e.startTick*score.tickMs||e.durationMs!==(e.endTick-e.startTick)*score.tickMs||
   e.atMs+e.durationMs>plan.durationMs||(tied&&!(e.startTick<score.seam&&e.endTick>score.seam)))
   throw new RangeError('Invalid authored chair event');
  const prior=intervals.get(e.player)??[];
  if(prior.some(x=>e.startTick<x.endTick&&x.startTick<e.endTick))throw new RangeError('A chair cannot sound two unison exercise notes at once');
  prior.push(e);intervals.set(e.player,prior);
 }
 const bus=ctx.createGain();bus.gain.value=.76;bus.connect(target);
 const active=new Set(),outlets=new Map();let released=false;
 function detach(pair){if(!active.delete(pair))return;pair.osc.disconnect();pair.env.disconnect();}
 function release(cut=false){
  if(released)return;released=true;
  for(const pair of active){if(cut)try{pair.osc.stop();}catch{}detach(pair);}
  for(const out of outlets.values())out.disconnect();bus.disconnect();
 }
 try{
  for(const e of plan.events){
   const seat=chairs[e.player];
   if(!outlets.has(e.player)){
    const out=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():ctx.createGain();
    if(out.pan)out.pan.value=seat.pan;
    out.connect(bus);outlets.set(e.player,out);
   }
   const on=origin+e.atMs/1000,off=on+e.durationMs/1000,dur=off-on,attack=Math.min(.032,dur*.18),decay=Math.min(.038,dur*.19);
   for(const [i,ratio] of HANDOFF_PARTIALS.entries()){
    const osc=ctx.createOscillator(),env=ctx.createGain(),pair={osc,env},gain=env.gain,peak=seat.tone[i]*.083;
    osc.type='sine';osc.frequency.setValueAtTime(freq(e.midi)*ratio,on);
    gain.setValueAtTime(0,on);gain.linearRampToValueAtTime(peak,on+attack);
    gain.linearRampToValueAtTime(peak*.8,off-decay);gain.linearRampToValueAtTime(0,off);
    active.add(pair);osc.connect(env).connect(outlets.get(e.player));
    osc.addEventListener('ended',()=>detach(pair),{once:true});osc.start(on);osc.stop(off);
   }
  }
 }catch(error){release(true);throw error;}
 return {end:origin+seconds,release};
}

export function createViolinUnisonHandoffAudio(factory=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let context,active=null,version=0;
 function stop(){
  version++;if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}
 }
 async function play(plan,done){
  stop();const token=version;
  if(!context||context.state==='closed'){
   const created=context=factory();
   created.addEventListener?.('statechange',()=>{if(context===created&&created.state!=='running'&&active)active.interrupt();});
  }
  if(context.state!=='running')await context.resume();
  if(token!==version)return null;
  if(context.state!=='running')throw Error('Unison audio unavailable');
  const origin=context.currentTime+.055,graph=renderViolinUnisonHandoff(context,plan,origin),run={graph,timer:0,interrupt:null};active=run;
  function finish(completed){
   if(active!==run||version!==token)return;
   clearTimeout(run.timer);active=null;graph.release(!completed);done?.({completed});
  }
  const now=()=>active===run&&context.state==='running'?(context.currentTime-origin)*1000:null;
  run.interrupt=()=>finish(false);
  const poll=()=>{
   if(active!==run||version!==token)return;
   if(context.state!=='running'){finish(false);return;}
   const left=(graph.end-context.currentTime)*1000;
   if(left<=0)finish(true);else run.timer=setTimeout(poll,Math.max(10,left+4));
  };
  poll();return {now};
 }
 return {play,stop};
}
