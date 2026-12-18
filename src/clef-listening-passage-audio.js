export function clefListeningAudio(create=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx,run=null,generation=0;
 function retire(state,cut=false){
  if(!state)return;
  clearTimeout(state.timer);
  for(const n of state.tone){
   if(cut)try{n.stop(ctx.currentTime);}catch{/* oscillator is an optional failure */}
  }
  for(const a of state.nodes)try{a.disconnect();}catch{/* already detached */}
 }
 function stop(){++generation;retire(run,true);run=null;}
 async function play(plan,finish){
  stop();const ticket=generation;
  ctx??=create();
  try{if(ctx.state!=='running')await ctx.resume();}catch(e){if(ticket!==generation)return false;throw e;}
  if(ticket!==generation)return false;
  if(ctx.state!=='running')throw Error('Audio not enabled');
  const st={nodes:[],tone:[],timer:0};run=st;
  const add=(n,synthesis=false)=>{st.nodes.push(n);if(synthesis)st.tone.push(n);return n;};
  const now=ctx.currentTime+.06,end=now+plan.duration;
  try{
   const bus=add(ctx.createGain());bus.gain.value=.27;bus.connect(ctx.destination);
   function voice(f,start,off,amplitude,rise,fall){
    const o=add(ctx.createOscillator(),true),gain=add(ctx.createGain()),d=off-start;
    o.frequency.value=f;o.type='sine';
    gain.gain.setValueAtTime(0,start);
    gain.gain.linearRampToValueAtTime(amplitude,start+Math.min(rise,d*.22));
    gain.gain.setValueAtTime(amplitude,off-Math.min(fall,d*.24));
    gain.gain.linearRampToValueAtTime(0,off);
    o.connect(gain);gain.connect(bus);o.start(start);o.stop(off);
   }
   for(const a of plan.clicks)voice(a.accent?880:660,now+a.when,now+a.when+.035,a.accent?.13:.075,.004,.017);
   // Identical timbre, stereo placement and amplitude on both lines.
   for(const e of plan.events){
    const f=440*2**((e.midi-69)/12);
    voice(f,now+e.when,now+e.end,.38,.018,.037);
    voice(f*2,now+e.when,now+e.end,.075,.018,.037);
   }
   const finishWhenActualClockDoes=()=>{
    if(ticket!==generation||run!==st)return;
    const remaining=end-ctx.currentTime;
    if(remaining>.002){st.timer=setTimeout(finishWhenActualClockDoes,Math.max(16,remaining*1000+6));return;}
    retire(st);run=null;finish?.();
   };
   st.timer=setTimeout(finishWhenActualClockDoes,(plan.duration+.085)*1000);
   return true;
  }catch(e){if(ticket===generation)stop();throw e;}
 }
 return {play,stop};
}
