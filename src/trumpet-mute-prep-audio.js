// A nominal harmonic palette for comparison, not a trumpet or mute simulation.
const MIN=.0001, LEAD_SECONDS=.100;
export function validateTrumpetMutePrepPlan(plan){
 if(!Number.isFinite(plan?.durationMs)||plan.durationMs<75||plan.durationMs>15000||
   !Array.isArray(plan.events)||plan.events.length<1||plan.events.length>12)return false;
 const validHarmonics=h=>Array.isArray(h)&&h.length===5&&([...h].every(v=>Number.isFinite(v)&&Math.abs(v)<=1))
   &&h[0]>.05&&Math.abs(h.reduce((n,x)=>n+x*x,0)-1)<1e-9;
 return [...plan.events].every(e=>{
  if(!e||![e.atMs,e.endMs,e.hz,e.gain,e.pan,e.attackMs,e.releaseMs].every(Number.isFinite)||
   e.atMs<0||e.endMs>plan.durationMs||e.hz<40||e.hz>1800||e.pan< -1||e.pan>1||
   e.gain<.008||e.gain>.2||e.attackMs<3||e.attackMs>75||e.releaseMs<5||e.releaseMs>120||
   e.endMs-e.atMs<=e.attackMs+e.releaseMs+4)return false;
  return e.wave==='periodic'?validHarmonics(e.harmonics):e.wave==='sine'&&e.harmonics===null;
 });
}

export function renderTrumpetMutePrep(context,plan,origin,dest=context.destination){
 if(!validateTrumpetMutePrepPlan(plan)||!Number.isFinite(origin)||origin<context.currentTime)throw Error('Invalid mute-study schedule');
 const bus=context.createGain();bus.gain.value=.75;const voices=[];
 const cancel=()=>{
  try{bus.disconnect();}catch{}
  for(const {source,level,panner} of voices){
   try{source.stop();}catch{}
   try{source.disconnect();}catch{}
   try{level.disconnect();}catch{}
   try{panner?.disconnect();}catch{}
  }
 };
 try{
  bus.connect(dest);
  const waves=new Map();
  for(const e of plan.events){
   const source=context.createOscillator(),level=context.createGain();
   const start=origin+e.atMs/1000,end=origin+e.endMs/1000;
   let record={source,level,panner:null};voices.push(record);
   if(e.wave==='periodic'){
    const key=e.harmonics.join(',');
    if(!waves.has(key)){
     const real=new Float32Array(6),imag=Float32Array.from([0,...e.harmonics]);
     waves.set(key,context.createPeriodicWave(real,imag,{disableNormalization:true}));
    }
    source.setPeriodicWave(waves.get(key));
   }else source.type='sine';
   source.frequency.value=e.hz;
   source.frequency.setValueAtTime(e.hz,start);
   const g=level.gain;
   g.setValueAtTime(MIN,start);
   g.exponentialRampToValueAtTime(e.gain,start+e.attackMs/1000);
   g.setValueAtTime(e.gain,end-e.releaseMs/1000);
   g.exponentialRampToValueAtTime(MIN,end);
   source.connect(level);
   if(e.pan!==0&&typeof context.createStereoPanner==='function'){
    const panner=record.panner=context.createStereoPanner();
    panner.pan.setValueAtTime(e.pan,start);
    level.connect(panner).connect(bus);
   }else level.connect(bus);
   source.start(start);source.stop(end);
  }
  return {cancel};
 }catch(error){cancel();throw error;}
}

export function createTrumpetMutePrepTransport(onInterrupted=()=>{}){
 let context,current,epoch=0;
 function stop(){++epoch;const v=current;current=null;v?.voice.cancel();}
 async function start(plan){
  stop();const ticket=epoch;
  if(!validateTrumpetMutePrepPlan(plan))return null;
  const durationMs=plan.durationMs;
  const stable={...plan,events:plan.events.map(e=>({...e,harmonics:e.harmonics?.slice()??null}))};
  const C=globalThis.AudioContext??globalThis.webkitAudioContext;
  if(!C)throw Error('Audio unavailable');
  if(!context||context.state==='closed'){
   const fresh=context=new C({latencyHint:'interactive'});
   fresh.addEventListener('statechange',()=>{
    if(context===fresh&&current&&fresh.state!=='running'){stop();onInterrupted();}
   });
  }
  const c=context;
  if(c.state!=='running')await c.resume();
  if(ticket!==epoch||context!==c)return null;
  if(c.state!=='running')throw Error('Audio unavailable');
  const origin=c.currentTime+LEAD_SECONDS;
  const item=current={voice:renderTrumpetMutePrep(c,stable,origin),origin};
  return {durationMs,elapsedMs:()=>item===current&&c.state==='running'?(c.currentTime-origin)*1000:null};
 }
 return {start,stop};
}
