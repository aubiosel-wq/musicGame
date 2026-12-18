const LIMIT=.42;
/** Renders original synthetic gestures; no audio samples, external media, or pronunciation. */
export function renderIqa(ctx,plan,at=ctx.currentTime,out=ctx.destination){
 const owns=[],sources=[];
 const keep=(a,s=false)=>{owns.push(a);if(s)sources.push(a);return a;};
 const bus=keep(ctx.createGain());bus.gain.value=LIMIT;bus.connect(out);
 makeNoise.extra=null;
 function makeNoise(){
  if(makeNoise.extra)return makeNoise.extra;
  const t=.08,n=Math.ceil(ctx.sampleRate*t),b=ctx.createBuffer(1,n,ctx.sampleRate),x=b.getChannelData(0);
  let p=0x82e81;
  for(let i=0;i<n;i++){p=(Math.imul(p,1664525)+1013904223)|0;x[i]=((p>>>9)/0x800000)*2-1;}
  return makeNoise.extra=b;
 }
 function tone(f,fall,when,span,gain,type='sine'){
  const o=keep(ctx.createOscillator(),true),g=keep(ctx.createGain());
  o.type=type;o.frequency.setValueAtTime(f,when);
  if(fall!==f)o.frequency.exponentialRampToValueAtTime(fall,when+span*.38);
  g.gain.setValueAtTime(0,when);g.gain.linearRampToValueAtTime(gain,when+.004);
  g.gain.exponentialRampToValueAtTime(.00005,when+span-.002);g.gain.linearRampToValueAtTime(0,when+span);
  o.connect(g);g.connect(bus);o.start(when);o.stop(when+span);
 }
 function edge(when,span,gain,f){
  const play=keep(ctx.createBufferSource(),true),filter=keep(ctx.createBiquadFilter()),g=keep(ctx.createGain());
  play.buffer=makeNoise();filter.type='bandpass';filter.frequency.value=f;filter.Q.value=.7;
  g.gain.setValueAtTime(0,when);g.gain.linearRampToValueAtTime(gain,when+.003);
  g.gain.exponentialRampToValueAtTime(.00005,when+span-.002);g.gain.linearRampToValueAtTime(0,when+span);
  play.connect(filter);filter.connect(g);g.connect(bus);play.start(when);play.stop(when+span);
 }
 function clean(cut=false){
  if(cut)for(const s of sources)try{s.stop(ctx.currentTime);}catch{/* ended */}
  for(const e of owns)try{e.disconnect();}catch{/* detached */}
 }
 try{
  for(const event of plan.events){
   const when=at+event.when;
   if(event.mark==='dum'){
    tone(111,65,when,.15,.72);
    tone(186,120,when,.075,.19);
    edge(when,.029,.13,920);
   }else if(event.mark==='tak'){
    edge(when,.052,.83,2200);
    tone(515,430,when,.043,.26);
   }else if(event.mark==='ornament'){
    edge(when,.039,.29,2640);
    tone(585,482,when,.026,.07);
   }else if(event.mark==='click'){tone(1050,1050,when,.032,.16);}
  }
  return {dispose:clean};
 }catch(e){clean(true);throw e;}
}
export function courtyardAudio(create=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx,active=null,gen=0;
 function stop(){
  ++gen;
  if(active){clearTimeout(active.timer);active.graph.dispose(true);active=null;}
 }
 async function play(plan,ended){
  stop();const id=gen;ctx??=create();
  try{if(ctx.state!=='running')await ctx.resume();}catch(e){if(id!==gen)return false;throw e;}
  if(id!==gen)return false;
  if(ctx.state!=='running')throw Error('Audio is unavailable');
  const at=ctx.currentTime+.058,graph=renderIqa(ctx,plan,at),until=at+plan.duration;
  const state={graph,timer:0};active=state;
  const finish=()=>{
   if(id!==gen||state!==active)return;
   if(ctx.currentTime<until-.002){state.timer=setTimeout(finish,Math.max(18,(until-ctx.currentTime)*1000+10));return;}
   graph.dispose();active=null;ended?.();
  };
  state.timer=setTimeout(finish,1000*(plan.duration+.085));
  return true;
 }
 return {play,stop};
}
