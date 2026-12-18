export function loftAudio(create=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx,revision=0,active=null;
 const release=(session,interrupt=false)=>{
  if(!session)return;
  clearTimeout(session.timer);session.nodes.forEach(({node,stops})=>{
   if(stops&&interrupt)try{node.stop(ctx.currentTime);}catch{/* already stopped */}
   try{node.disconnect();}catch{/* already detached */}
  });
 };
 const stop=()=>{++revision;release(active,true);active=null;};
 async function play(plan,ended){
  stop();const id=revision;
  ctx??=create();
  if(ctx.state!=='running')await ctx.resume();
  if(id!==revision)return false;
  if(ctx.state!=='running')throw Error('Audio context not running');
  const session={nodes:[],timer:0};active=session;
  const now=ctx.currentTime+.065,d=plan.duration,end=now+d;
  const track=(node,stops=false)=>{session.nodes.push({node,stops});return node;};
  try{
   const mix=track(ctx.createGain());mix.gain.value=.57;mix.connect(ctx.destination);
   for(const voice of plan.events){
    const g=track(ctx.createGain());
    g.gain.setValueAtTime(0,now);g.gain.linearRampToValueAtTime(1,now+.12);
    g.gain.setValueAtTime(1,end-.16);g.gain.linearRampToValueAtTime(0,end);
    if(typeof ctx.createStereoPanner==='function'){
     const p=track(ctx.createStereoPanner());p.pan.value=voice.pan;g.connect(p);p.connect(mix);
    }else g.connect(mix);
    for(const component of voice.partials){
     const tone=track(ctx.createOscillator(),true),a=track(ctx.createGain());
     tone.type='sine';tone.frequency.value=component.f;a.gain.value=component.amp;
     tone.connect(a);a.connect(g);tone.start(now);tone.stop(end);
    }
   }
   session.timer=setTimeout(()=>{
    if(id!==revision)return;
    release(session);active=null;ended?.();
   },(d+.10)*1000);
   return true;
  }catch(e){if(id===revision)stop();throw e;}
 }
 return {play,stop};
}
