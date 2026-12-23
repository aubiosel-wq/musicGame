const PART=/^P(?:0[1-9]|1[0-9]|2[0-3])$/;
const finite=Number.isFinite;
function validate(plan){
 if(!plan||!finite(plan.durationMs)||plan.durationMs<70||plan.durationMs>42000||
  !Array.isArray(plan.events)||plan.events.length>512)return false;
 const ids=new Set();
 for(const e of plan.events){
  if(!e||!PART.test(e.partId)||typeof e.id!=='string'||e.silent===true||e.kind==='cue')return false;
  const token=e.partId+':'+e.id;
  if(ids.has(token)||!finite(e.atMs)||e.atMs<0||!finite(e.durationMs)||e.durationMs<10||
   e.atMs+e.durationMs>plan.durationMs+1e-5||!finite(e.gain)||e.gain<=0||e.gain>.55||!finite(e.pan)||Math.abs(e.pan)>1)return false;
  if(e.kind==='pitched'){
   if(!Number.isInteger(e.concertMidi)||e.concertMidi<20||e.concertMidi>104)return false;
  }else if(e.kind==='unpitched'){
   if(e.partId!=='P18'||e.concertMidi!==null||e.written!==null)return false;
  }else return false;
  ids.add(token);
 }
 return true;
}
// An original deterministic stylized cymbal proxy, never a sample or MIDI pitch.
function noise(context){
 const sampleRate=context.sampleRate,buffer=context.createBuffer(1,Math.ceil(sampleRate*2.1),sampleRate),data=buffer.getChannelData(0);
 let rng=197779,previous=0;
 for(let i=0;i<data.length;i++){
  rng=(Math.imul(1664525,rng)+1013904223)>>>0;
  const x=rng/2147483648-1;data[i]=(x-previous*.76)*.54;previous=x;
 }
 return buffer;
}
function tone(partId){
 const i=Number(partId.slice(1));
 if(i<=2||i===17)return 'sine';
 if(i<=8||i>=19)return 'triangle';
 return 'sawtooth';
}
export function createOrchestraScoreTransport(onInterruption=()=>{}){
 let context,active,token=0,noiseBuffer=null;
 function stop(){
  token++;
  const old=active;active=null;
  if(!old)return;
  try{old.master.disconnect();}catch{}
  for(const source of old.nodes){try{source.stop();}catch{}}
  for(const bus of old.buses.values()){if(bus!==old.master){try{bus.disconnect();}catch{}}}
 }
 async function start(plan){
  stop();const epoch=token;
  if(!validate(plan))return null;
  const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
  if(!Audio)throw Error('Audio unavailable');
  if(!context||context.state==='closed'){
   const fresh=new Audio({latencyHint:'interactive'});context=fresh;noiseBuffer=null;
   fresh.addEventListener('statechange',()=>{
    if(context===fresh&&active&&fresh.state!=='running'){stop();onInterruption();}
   });
  }
  const ctx=context;
  if(ctx.state!=='running')await ctx.resume();
  if(ctx!==context||token!==epoch)return null;
  if(ctx.state!=='running')throw Error('Audio not running');
  const master=ctx.createGain();master.gain.value=.30;master.connect(ctx.destination);
  const run={master,origin:ctx.currentTime+.12,nodes:[],buses:new Map()};active=run;
  try{
   for(const e of plan.events){
    if(!run.buses.has(e.partId)){
     if(typeof ctx.createStereoPanner==='function'){
      const bus=ctx.createStereoPanner();bus.pan.value=e.pan;bus.connect(master);run.buses.set(e.partId,bus);
     }else run.buses.set(e.partId,master);
    }
    const percussive=e.kind==='unpitched',o=percussive?ctx.createBufferSource():ctx.createOscillator(),g=ctx.createGain();
    const begin=run.origin+e.atMs/1000,len=e.durationMs/1000,end=begin+len;
    const attack=Math.min(len*.24,e.continuesAtStart?.022:percussive?.008:.016);
    const release=Math.min(len*.30,e.continuesAtEnd?.020:.042);
    let filter=null,cutoff=null;
    if(percussive){
     noiseBuffer??=noise(ctx);o.buffer=noiseBuffer;o.loop=true;
     if(typeof ctx.createBiquadFilter==='function'){
      filter=ctx.createBiquadFilter();filter.type='highpass';filter.frequency.value=2500;
     }
    }else{
     o.type=tone(e.partId);o.frequency.value=440*2**((e.concertMidi-69)/12);
    }
    g.gain.setValueAtTime(.0001,begin);
    const peak=e.gain*(e.continuesAtStart?.66:1);
    g.gain.exponentialRampToValueAtTime(peak,begin+attack);
    g.gain.exponentialRampToValueAtTime(Math.max(.00011,e.gain*(percussive?.13:.70)),end-release);
    g.gain.exponentialRampToValueAtTime(.0001,end);
    const bus=run.buses.get(e.partId);
    if(filter){
     // A highpass retains energy after its source stops. Mute that residual
     // on the audio clock; main-thread ended is only graph cleanup.
     cutoff=ctx.createGain();
     cutoff.gain.setValueAtTime(0,end);
     o.connect(filter).connect(g).connect(cutoff).connect(bus);
    }else{
     o.connect(g);g.connect(bus);
    }
    run.nodes.push(o);
    o.addEventListener('ended',()=>{o.disconnect();filter?.disconnect();g.disconnect();cutoff?.disconnect();},{once:true});o.start(begin);o.stop(end);
   }
   return {elapsedMs:()=>active===run&&ctx.state==='running'?(ctx.currentTime-run.origin)*1000:null};
  }catch(error){if(active===run)stop();throw error;}
 }
 return Object.freeze({start,stop});
}
