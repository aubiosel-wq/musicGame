// Original synthesized, deterministic sounds. A written note owns exactly
// one source buffer; reflections are copies through actual native DelayNodes.
const frequency=m=>440*2**((m-69)/12);
export function interpretationNoteBuffer(ctx,midi,durationMs){
 if(!Number.isInteger(midi)||midi<43||midi>92||!Number.isFinite(durationMs)||durationMs<45||durationMs>650)
  throw new RangeError('Invalid rehearsal buffer');
 const sr=ctx.sampleRate,n=Math.max(2,Math.ceil(sr*durationMs/1000)),b=ctx.createBuffer(1,n,sr),v=b.getChannelData(0),f=frequency(midi),d=durationMs/1000;
 const attack=Math.min(.006,d*.17),fade=Math.min(.017,d*.22);
 for(let i=0;i<n;i++){
  const t=i/sr,p=2*Math.PI*f*t;
  if(t>=d)break;
  const shape=Math.min(1,t/attack,(d-t)/fade),long=Math.exp(-1.22*t),bright=Math.exp(-5*t);
  v[i]=shape*(Math.sin(p)*.78*long+Math.sin(2*p)*.147*bright+Math.sin(3*p)*.061*bright+Math.sin(4*p)*.012*bright);
 }
 v[0]=0;return b;
}
export function renderInterpretationRehearsal(ctx,plan,origin=ctx.currentTime,target=ctx.destination){
 const duration=plan?.durationMs,events=plan?.events;
 if(!Number.isFinite(origin)||origin<0||!Number.isFinite(duration)||duration<150||duration>7500||
  !Array.isArray(events)||!events.length||events.length>36)throw new TypeError('Invalid interpretation plan');
 const byNote=new Map(),ids=new Set();
 for(const e of events){
  if(!e||typeof e.id!=='string'||ids.has(e.id)||typeof e.noteId!=='string'||!e.noteId||
   !['direct','reflection'].includes(e.voice)||!['upper','lower'].includes(e.part)||
   !Number.isInteger(e.midi)||e.midi<43||e.midi>92||
   !Number.isFinite(e.atMs)||!Number.isFinite(e.durationMs)||e.durationMs<45||e.durationMs>650||
   !Number.isFinite(e.gain)||e.gain<=0||e.gain>.5||!Number.isFinite(e.delayMs)||e.delayMs<0||e.delayMs>350||
   (e.voice==='direct')!==(e.delayMs===0)||e.atMs-e.delayMs<0||e.atMs+e.durationMs>duration+1e-6)
   throw new RangeError('Invalid rehearsal route');
  const base=e.atMs-e.delayMs,prior=byNote.get(e.noteId);
  if(prior){
   if(prior.midi!==e.midi||prior.part!==e.part||prior.start!==base||prior.duration!==e.durationMs)throw new RangeError('Reflection differs from its source note');
   prior.routes.push(e);
  }else byNote.set(e.noteId,{midi:e.midi,part:e.part,start:base,duration:e.durationMs,routes:[e]});
  ids.add(e.id);
 }
 if(byNote.size>12)throw new RangeError('Too many rehearsal notes');
 const master=ctx.createGain();master.gain.value=.88;master.connect(target);
 const sources=[],tails=[],lanes=new Map(),buffers=new Map();let released=false;
 function lane(key,part,echo){
  if(!lanes.has(key)){
   const pan=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():ctx.createGain();
   if(pan.pan)pan.pan.value=part==='upper'?(echo?.18:-.26):(echo?-.12:.23);
   pan.connect(master);lanes.set(key,pan);
  }
  return lanes.get(key);
 }
 function release(cut=false){
  if(released)return;released=true;
  for(const s of sources){if(cut)try{s.stop();}catch{}s.disconnect();}
  for(const n of tails)n.disconnect();
  for(const n of lanes.values())n.disconnect();master.disconnect();
 }
 try{
  for(const n of byNote.values()){
   const key=n.midi+'|'+n.duration,source=ctx.createBufferSource();
   if(!buffers.has(key))buffers.set(key,interpretationNoteBuffer(ctx,n.midi,n.duration));
   source.buffer=buffers.get(key);sources.push(source);
   for(const e of n.routes){
    const gain=ctx.createGain(),echo=e.voice==='reflection';tails.push(gain);gain.gain.value=e.gain;
    if(echo){
     const delay=ctx.createDelay(.36);delay.delayTime.value=e.delayMs/1000;tails.push(delay);
     source.connect(delay).connect(gain);
    }else source.connect(gain);
    gain.connect(lane(n.part+'|'+e.voice,n.part,echo));
   }
   const on=origin+n.start/1000;source.start(on);source.stop(on+n.duration/1000);
  }
 }catch(error){release(true);throw error;}
 return {end:origin+duration/1000,release};
}
export function createInterpretationRehearsalAudio(factory=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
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
  if(token!==version)return null;
  if(context.state!=='running')throw Error('Rehearsal audio unavailable');
  const origin=context.currentTime+.055,graph=renderInterpretationRehearsal(context,plan,origin),run={graph,timer:0,interrupt:null};active=run;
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
