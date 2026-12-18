// Fixed fundamental grid + typed harmonic shape. No mic/device access, no sample or voice classifier.
export function renderResonanceBridge(ctx,plan,start=ctx.currentTime,target=ctx.destination){
 const events=plan?.events;
 if(!Number.isFinite(start)||!Number.isFinite(plan?.seconds)||plan.seconds<.05||plan.seconds>30||
  !Array.isArray(events)||events.length>48)throw new TypeError('Invalid local resonance plan');
 const edges=[];
 for(const row of events){
  if(!row||!Number.isFinite(row.hz)||row.hz<75||row.hz>600||
   !Number.isFinite(row.start)||row.start<0||!Number.isFinite(row.end)||row.end-row.start<.06||row.end>plan.seconds+.001||
   !Number.isFinite(row.gain)||row.gain<=0||row.gain>.09||
   !(Array.isArray(row.amp)||row.amp instanceof Float32Array)||row.amp.length<3||
   row.amp.length>192||row.amp[0]!==0||
   row.amp.some(n=>!Number.isFinite(n)||Math.abs(n)>1))throw new RangeError('Invalid partial coefficients');
  const bound=row.amp.reduce((sum,n)=>sum+Math.abs(n),0)*row.gain;
  if(bound>.68)throw new RangeError('Resonance monitor bound exceeded');
  edges.push([row.start,bound],[row.end,-bound]);
 }
 edges.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);let instantaneous=0;
 for(const e of edges){instantaneous+=e[1];if(instantaneous>.72)throw new RangeError('Too many overlapping notes');}
 const bus=ctx.createGain(),nodes=new Set();bus.gain.value=1;bus.connect(target);let closed=false;
 function detach(entry){
  if(!nodes.delete(entry))return;
  try{entry.osc.disconnect();entry.gain.disconnect();}catch{/* disconnected */}
 }
 function release(cut=false){
  if(closed)return;closed=true;
  for(const n of nodes){if(cut)try{n.osc.stop();}catch{/* ended */}detach(n);}
  try{bus.disconnect();}catch{/* disconnected */}
 }
 try{
  for(const row of events){
   // With normalization disabled, a unit-L2 sine coefficient vector really is RMS 1/sqrt(2).
   const imag=new Float32Array(row.amp),real=new Float32Array(imag.length);
   const osc=ctx.createOscillator(),gain=ctx.createGain(),entry={osc,gain};
   const t=start+row.start,e=start+row.end,L=e-t;
   osc.frequency.setValueAtTime(row.hz,t);
   osc.setPeriodicWave(ctx.createPeriodicWave(real,imag,{disableNormalization:true}));
   const p=gain.gain;p.setValueAtTime(0,t);
   p.linearRampToValueAtTime(row.gain,t+Math.min(.028,L*.2));
   p.setValueAtTime(row.gain,e-Math.min(.039,L*.23));
   p.linearRampToValueAtTime(0,e);
   osc.connect(gain).connect(bus);nodes.add(entry);
   osc.addEventListener('ended',()=>detach(entry),{once:true});
   osc.start(t);osc.stop(e+.002);
  }
 }catch(e){release(true);throw e;}
 return {seconds:plan.seconds,release};
}
export function resonanceBridgeAudio(create=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx,active,revision=0;
 function stop(){revision++;if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}}
 async function play(plan,ended){
  stop();const token=revision;
  if(!ctx||ctx.state==='closed'){
   ctx=create();const local=ctx;
   local.addEventListener?.('statechange',()=>{
    if(ctx===local&&local.state!=='running'&&active)active.interrupt();
   });
  }
  if(ctx.state!=='running')await ctx.resume();
  if(revision!==token)return false;
  if(ctx.state!=='running')throw Error('Local audio could not start');
  const time=ctx.currentTime+.055,graph=renderResonanceBridge(ctx,plan,time),run={graph,timer:0,interrupt:null};
  const end=time+graph.seconds;
  const finalize=completed=>{
   if(active!==run||revision!==token)return;
   clearTimeout(run.timer);graph.release(!completed);active=null;ended?.({completed});
  };
  run.interrupt=()=>finalize(ctx.currentTime>=end-.004);
  active=run;
  const check=()=>{
   if(active!==run||revision!==token)return;
   const remaining=end-ctx.currentTime;
   if(remaining>.004&&ctx.state==='running'){run.timer=setTimeout(check,Math.max(16,remaining*1000+6));return;}
   finalize(remaining<=.004);
  };
  run.timer=setTimeout(check,(graph.seconds+.07)*1000);
  return true;
 }
 return {play,stop};
}
