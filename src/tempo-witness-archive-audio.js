// Temporary synthetic clock and separately decoded exact, credited performance.
const midiHz=n=>440*2**((n-69)/12);
function atom(ctx,midi,kind,duration){
 const length=Math.max(1,Math.round(duration*ctx.sampleRate)),buffer=ctx.createBuffer(1,length,ctx.sampleRate),data=buffer.getChannelData(0);
 const hz=midiHz(midi),attack=kind==='pulse'?.0016:.0033,release=kind==='pulse'?.012:.019;
 for(let i=0;i<length;i++){
  const t=i/ctx.sampleRate,tail=Math.max(0,(length-1-i)/ctx.sampleRate);
  const shape=Math.min(1,t/attack)*Math.min(1,tail/release)*Math.exp(-t*(kind==='pulse'?28:12));
  const fundamental=Math.sin(2*Math.PI*t*hz),edge=Math.sin(2*Math.PI*t*hz*(kind==='pulse'?2.04:2));
  data[i]=shape*(fundamental+.26*edge)*(kind==='pulse'?.19:.14);
 }
 return buffer;
}
export function renderTempoWitnessPulse(ctx,plan,origin=0,target=ctx.destination){
 if(plan?.kind!=='synthetic'||!Array.isArray(plan.events)||!plan.events.length||plan.events.length>36||
    !Number.isFinite(plan.durationMs)||plan.durationMs<100||plan.durationMs>12000||!Number.isFinite(origin)||origin<0)
  throw new TypeError('Invalid study pulse plan');
 const signature=new Set();
 for(const e of plan.events){
  if(!e||typeof e.id!=='string'||signature.has(e.id)||!['pulse','phrase'].includes(e.voice)||
     !Number.isInteger(e.midi)||e.midi<24||e.midi>108||!Number.isFinite(e.atMs)||e.atMs<0||
     !Number.isFinite(e.durationMs)||e.durationMs<=0||e.atMs+e.durationMs>plan.durationMs+.002)
    throw new TypeError('Invalid study pulse event');
  signature.add(e.id);
 }
 const master=ctx.createGain(),nodes=[],cache=new Map();let released=false;
 master.gain.value=.86;master.connect(target);
 function release(cut=false){
  if(released)return;released=true;
  for(const n of nodes){if(cut)try{n.stop();}catch{}n.disconnect();}
  master.disconnect();
 }
 try{
  for(const e of plan.events){
   const duration=e.durationMs/1000,key=e.voice+'|'+e.midi+'|'+duration;
   if(!cache.has(key))cache.set(key,atom(ctx,e.midi,e.voice,duration));
   const start=origin+e.atMs/1000,source=ctx.createBufferSource();
   nodes.push(source);source.buffer=cache.get(key);source.connect(master);source.start(start);source.stop(start+duration);
  }
 }catch(e){release(true);throw e;}
 return {end:origin+plan.durationMs/1000,release};
}
async function checkedRecording(response,descriptor,hash){
 if(!response.ok)throw new Error('Recording request failed');
 const bytes=await response.arrayBuffer();
 if(bytes.byteLength!==descriptor.byteLength||!hash?.digest)throw new Error('Recording integrity unavailable');
 const digest=await hash.digest('SHA-256',bytes);
 const actual=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
 if(actual!==descriptor.sha256)throw new Error('Recording integrity mismatch');
 return bytes;
}
export function createTempoWitnessAudio({
 recording,factory=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)(),
 fetcher=(...a)=>globalThis.fetch(...a),hash=globalThis.crypto?.subtle
 }={}){
 let ctx=null,active=null,pending=null,decoded=null,serial=0;
 function stop(){
  serial++;if(pending){pending.abort();pending=null;}
  if(active){const a=active;active=null;clearTimeout(a.timer);a.release(true);}
 }
 function ensure(){
  if(ctx&&ctx.state!=='closed')return ctx;
  const born=ctx=factory();decoded=null;
  born.addEventListener?.('statechange',()=>{if(ctx===born&&born.state!=='running')active?.finish(false);});
  return born;
 }
 async function play(plan,done){
  stop();const token=serial,c=ensure();
  // In Safari a user-gesture-bound resume must start before network/decode work.
  if(c.state!=='running')await c.resume();
  if(serial!==token)return null;
  if(c.state!=='running')throw new Error('Playback unavailable');
  const real=plan?.kind==='recording';
  if(real&&!decoded){
   if(!recording?.path||!Number.isFinite(recording.seconds))throw new Error('No scoped recording');
   const job=pending=new AbortController();
   try{
    const bytes=await checkedRecording(await fetcher(recording.path,{signal:job.signal,mode:'same-origin',credentials:'same-origin',redirect:'error',cache:'force-cache'}),recording,hash);
    if(serial!==token)return null;
    const buffer=await c.decodeAudioData(bytes);
    if(serial!==token||ctx!==c)return null;
    const [min,max]=recording.playableSecondsRange??[recording.seconds-.06,recording.seconds+.09];
    if(!(buffer.duration>=min&&buffer.duration<=max&&buffer.numberOfChannels===2&&Number.isFinite(buffer.sampleRate)&&buffer.sampleRate>0))throw new Error('Decoded clip length mismatch');
    decoded=buffer;
   }catch(error){if(serial!==token)return null;throw error;}
   finally{if(pending===job)pending=null;}
  }
  if(serial!==token||c.state!=='running')return null;
  const when=c.currentTime+.055;let graph,source=null,release;
  if(real){
   source=c.createBufferSource();source.buffer=decoded;source.playbackRate.value=1;source.detune.value=0;source.loop=false;
   source.connect(c.destination);
   release=cut=>{source.onended=null;if(cut)try{source.stop();}catch{}source.disconnect();};
   graph={end:when+decoded.duration,release};
  }else graph=renderTempoWitnessPulse(c,plan,when);
  const run={end:graph.end,release:graph.release,timer:0,finish:null};
  active=run;
  const finish=completed=>{
   if(active!==run||serial!==token)return;
   active=null;clearTimeout(run.timer);run.release(!completed);done?.({completed});
  };
  run.finish=finish;
  if(real){
   source.onended=()=>finish(c.state==='running'&&c.currentTime+128/c.sampleRate>=run.end);
   try{source.start(when);}catch(error){if(active===run)active=null;run.release(true);throw error;}
  }else{
   const poll=()=>{
    if(active!==run||serial!==token)return;
    if(c.state!=='running'){finish(false);return;}
    const left=(run.end-c.currentTime)*1000;
    if(left<=0)finish(true);else run.timer=setTimeout(poll,Math.max(10,left+3));
   };
   poll();
  }
  return {durationMs:(run.end-when)*1000,now:()=>active===run&&c.state==='running'?(c.currentTime-when)*1000:null};
 }
 return {play,stop};
}
