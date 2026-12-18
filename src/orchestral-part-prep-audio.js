// Original synthesized playback only. Timbres indicate source identity, not instrumental fidelity.
const mixes={Bb:[.92,.035,.24,0,.09],bassBb:[.92,.04,.32,0,.075],A:[.94,.03,.18,0,.07],
 flute:[1,.16,.038],oboe:[.86,.36,.25,.09],bassoon:[.93,.29,.14,.04],strings:[.94,.23,.08],horn:[.90,.24,.054]};
const levels={own:.094,source:.068,bed:.043},pans={own:0,source:-.18,bed:.17};
export const partHz=midi=>440*2**((midi-69)/12);
export function renderPartSound(context,plan,at=context.currentTime,destination=context.destination){
 if(!Number.isFinite(at)||at<0||!Array.isArray(plan?.events)||!(plan.duration>0))throw new TypeError('Invalid score playback');
 const nodes=[],tones=[];let disconnected=false;
 const keep=n=>(nodes.push(n),n);
 function disconnect(){if(disconnected)return;disconnected=true;for(const n of nodes)try{n.disconnect();}catch{/* already disposed */}}
 function stop(){if(disconnected)return;for(const n of tones)try{n.stop(context.currentTime);}catch{/* already stopped */}disconnect();}
 try{
  const roleBus={};
  for(const e of plan.events){
   if(!Number.isFinite(e.when)||!Number.isFinite(e.stop)||e.when<0||e.stop<=e.when||e.stop>plan.duration+1e-9||
      !Number.isInteger(e.midi)||e.midi<0||e.midi>127||!mixes[e.voice]||!levels[e.role])throw new TypeError('Invalid score event');
   if(!roleBus[e.role]){
    const g=keep(context.createGain());g.gain.value=levels[e.role];
    if(typeof context.createStereoPanner==='function'){
     const p=keep(context.createStereoPanner());p.pan.value=pans[e.role];g.connect(p);p.connect(destination);
    }else g.connect(destination);
    roleBus[e.role]=g;
   }
   const from=at+e.when,to=at+e.stop,len=to-from,g=keep(context.createGain());g.connect(roleBus[e.role]);g.gain.value=0;
   g.gain.setValueAtTime(0,from);g.gain.linearRampToValueAtTime(1,from+Math.min(.031,len*.20));
   g.gain.setValueAtTime(1,to-Math.min(.043,len*.20));g.gain.linearRampToValueAtTime(0,to);
   const f=partHz(e.midi);
   mixes[e.voice].forEach((level,i)=>{
    if(!level||f*(i+1)>=context.sampleRate*.46)return;
    const n=keep(context.createOscillator()),a=keep(context.createGain());tones.push(n);
    n.type='sine';n.frequency.value=f*(i+1);a.gain.value=level;
    n.connect(a);a.connect(g);n.start(from);n.stop(to);
   });
  }
  return {stop,disconnect};
 }catch(e){stop();throw e;}
}
export function partPrepAudio(create=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx,session=null,revision=0;
 function stop(){revision++;if(session){clearTimeout(session.timer);session.graph.stop();session=null;}}
 async function play(plan,ended){
  stop();const mine=revision;ctx??=create();
  if(ctx.state!=='running')try{await ctx.resume();}catch(e){if(mine!==revision)return false;throw e;}
  if(mine!==revision)return false;
  if(ctx.state!=='running')throw new Error('Audio context not running');
  const start=ctx.currentTime+.055,end=start+plan.duration;
  const graph=renderPartSound(ctx,plan,start),s={graph,timer:0};session=s;
  function finish(){
   if(mine!==revision||session!==s)return;
   const left=end-ctx.currentTime;
   if(left>0){s.timer=setTimeout(finish,Math.max(16,8+left*1000));return;}
   graph.disconnect();session=null;ended?.();
  }
  s.timer=setTimeout(finish,1000*(plan.duration+.07));
  return {elapsed:()=>Math.max(0,Math.min(plan.duration,ctx.currentTime-start))};
 }
 return {play,stop};
}
