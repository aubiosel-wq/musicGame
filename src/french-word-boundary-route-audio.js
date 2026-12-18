// Original neutral pitched cues and a synthetic timeline token, never an authentic French voice sample.
// Different arbitrary synthetic colors identify score cells, not vowel phonetics.
const colors={a:[.78,.15,.07],i:[.76,.06,.18],e:[.69,.23,.08],o:[.87,.10,.03],
 'open-o':[.84,.13,.03],'open-e':[.72,.20,.08],u:[.91,.07,.02],neutral:[.80,.14,.06]};
const stems=new Set(['vowel','piano','bridge']);
export function renderFrenchBoundary(ctx,plan,origin=ctx.currentTime,target=ctx.destination){
 if(!Number.isFinite(origin)||!Number.isFinite(plan?.seconds)||plan.seconds<.05||plan.seconds>30||
  !Array.isArray(plan?.events)||plan.events.length>80)throw new TypeError('Invalid bounded word-boundary plan');
 const edges=[];
 for(const n of plan.events){
  if(!n||!stems.has(n.stem)||!Number.isFinite(n.start)||!Number.isFinite(n.end)||
   n.start<0||n.end-n.start<.016||n.end>plan.seconds+.001)throw new RangeError('Invalid score timeline');
  if(n.stem==='bridge'){
   if(n.kind!=='voiced-frication'||!Number.isFinite(n.carrierHz)||n.carrierHz<80||n.carrierHz>500||
    !Number.isFinite(n.noiseLoHz)||!Number.isFinite(n.noiseHiHz)||n.noiseLoHz<1200||n.noiseHiHz>7500||
    n.noiseLoHz>=n.noiseHiHz||!Number.isInteger(n.seed)||
    !Number.isFinite(n.carrierGain)||n.carrierGain<0||n.carrierGain>.08||
    !Number.isFinite(n.noiseGain)||n.noiseGain<0||n.noiseGain>.08||
    !Number.isFinite(n.fadeMs)||n.fadeMs<1||n.fadeMs>15)throw new RangeError('Invalid local connector design');
  }else if(!Number.isFinite(n.hz)||n.hz<55||n.hz>1800||!Number.isFinite(n.gain)||n.gain<0||n.gain>.30)
   throw new RangeError('Invalid score frequency or level');
  const amp=n.stem==='bridge'?n.carrierGain+n.noiseGain*Math.sqrt(14):n.gain;
  edges.push([n.start,amp],[n.end,-amp]);
 }
 edges.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);let compound=0;
 for(const e of edges){compound+=e[1];if(compound>.62)throw new RangeError('Too much simultaneous marker energy');}
 const master=ctx.createGain(),nodes=new Set();
 master.gain.value=.77;master.connect(target);
 let dead=false;
 function detach(n){if(!nodes.delete(n))return;try{n.osc.disconnect();n.gain.disconnect();}catch{/* already disconnected */}}
 function release(cut=false){
  if(dead)return;dead=true;
  for(const n of nodes){if(cut)try{n.osc.stop();}catch{/* ended */}detach(n);}
  try{master.disconnect();}catch{/* already disconnected */}
 }
 function oscAt(hz,amplitude,start,end,instrument,fade=0){
  const osc=ctx.createOscillator(),gain=ctx.createGain(),n={osc,gain},p=gain.gain,L=end-start;
  osc.type='sine';osc.frequency.setValueAtTime(hz,start);
  p.setValueAtTime(0,start);
  p.linearRampToValueAtTime(amplitude,start+Math.min(instrument==='token'?fade:.017,L*.22));
  if(instrument==='keys')p.linearRampToValueAtTime(amplitude*.38,start+L*.59);
  else p.setValueAtTime(amplitude,end-Math.min(instrument==='token'?fade:.018,L*.21));
  p.linearRampToValueAtTime(0,end);
  osc.connect(gain).connect(master);nodes.add(n);
  osc.addEventListener('ended',()=>detach(n),{once:true});
  osc.start(start);osc.stop(end+.001);
 }
 try{
  for(const n of plan.events){
   const a=origin+n.start,b=origin+n.end;
   if(n.stem==='bridge'){
    // Deterministic inharmonic component bank represents a timing marker.
    // It isn't a physiological or phonetic speech synthesizer.
    let seed=n.seed>>>0;
    const take=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
    const fade=n.fadeMs/1000;
    oscAt(n.carrierHz,.72*n.carrierGain,a,b,'token',fade);
    oscAt(n.carrierHz*2,.28*n.carrierGain,a,b,'token',fade);
    for(let j=0;j<7;j++){
     const frequency=n.noiseLoHz+(n.noiseHiHz-n.noiseLoHz)*((j+.1+.7*take())/7);
     oscAt(frequency,n.noiseGain*Math.sqrt(2/7),a,b,'token',fade);
    }
   }else{
    const weights=n.stem==='piano'?[.67,.24,.09]:(colors[n.color]??colors.neutral);
    for(const [i,v] of weights.entries())oscAt(n.hz*(i+1),n.gain*v,a,b,n.stem==='piano'?'keys':'vowel');
   }
  }
 }catch(e){release(true);throw e;}
 return {seconds:plan.seconds,release};
}
export function frenchBoundaryAudio(create=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let context=null,active=null,revision=0;
 function stop(){revision++;if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}}
 async function play(plan,ended){
  stop();const key=revision;
  if(!context||context.state==='closed'){
   context=create();const own=context;
   own.addEventListener?.('statechange',()=>{if(context===own&&active&&own.state!=='running')active.interrupt();});
  }
  if(context.state!=='running')await context.resume();
  if(key!==revision)return false;
  if(context.state!=='running')throw Error('Local word-boundary audio unavailable');
  const t=context.currentTime+.055,graph=renderFrenchBoundary(context,plan,t),end=t+graph.seconds,run={graph,timer:0,interrupt:null};active=run;
  const finish=completed=>{
   if(active!==run||key!==revision)return;
   clearTimeout(run.timer);active=null;graph.release(!completed);ended?.({completed});
  };
  run.interrupt=()=>finish(context.currentTime>=end-.004);
  const check=()=>{
   if(active!==run||key!==revision)return;
   const rem=end-context.currentTime;
   if(rem>.004&&context.state==='running'){run.timer=setTimeout(check,Math.max(16,rem*1000+5));return;}
   finish(rem<=.004);
  };
  run.timer=setTimeout(check,(graph.seconds+.075)*1000);
  return true;
 }
 return {play,stop};
}
