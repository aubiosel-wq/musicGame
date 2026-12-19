// Original synthetic tone labels for the exhibition model. Never a library recording.
const voices=['koto','shakuhachi','violin','score'];
const TAU=2*Math.PI,midiHz=m=>440*2**((m-69)/12);
export function kotoLineageTone(ctx,voice,midi,durationMs){
 if(!voices.includes(voice)||!Number.isInteger(midi)||midi<30||midi>95||!Number.isFinite(durationMs)||durationMs<30||durationMs>1200)
  throw new TypeError('Invalid model voice');
 const rate=ctx.sampleRate,length=Math.max(1,Math.round(durationMs*rate/1000)),buf=ctx.createBuffer(1,length,rate),
  data=buf.getChannelData(0),hz=midiHz(midi);
 let rnd=(midi+712)<<8,prev=0;
 for(let i=0;i<length;i++){
  const t=i/rate,phase=TAU*hz*t,left=(length-1-i)/rate;
  const rndStep=()=>{rnd^=rnd<<13;rnd^=rnd>>>17;rnd^=rnd<<5;return (rnd>>>0)/2147483648-1;};
  let v,a,r;
  if(voice==='koto'){
   a=.0027;r=.022;v=Math.exp(-9*t)*(Math.sin(phase)+.35*Math.exp(-7*t)*Math.sin(phase*2.006)+.16*Math.exp(-16*t)*Math.sin(phase*3.972));
   v+=.036*rndStep()*Math.exp(-70*t);
  }else if(voice==='shakuhachi'){
   a=.022;r=.028;const raw=rndStep();prev=prev*.77+raw*.23;
   v=.78*Math.sin(phase)+.10*Math.sin(phase*2)+.052*Math.sin(phase*3)+.18*prev;
  }else if(voice==='violin'){
   a=.014;r=.031;const wobble=.07*Math.sin(TAU*5.2*t),p=phase+wobble;
   v=.75*Math.sin(p)+.21*Math.sin(p*2)+.17*Math.sin(p*3)+.11*Math.sin(p*4)+.06*Math.sin(p*5);
  }else{
   a=.006;r=.016;v=Math.exp(-6*t)*(.75*Math.sin(phase)+.24*Math.exp(-6*t)*Math.sin(phase*2));
  }
  data[i]=.17*v*Math.min(1,t/a)*Math.min(1,left/r);
 }
 return buf;
}
export function renderKotoLineageGallery(ctx,plan,origin=0,target=ctx.destination){
 if(plan?.kind!=='synthetic'||!Number.isFinite(plan.durationMs)||plan.durationMs<100||plan.durationMs>5000||
    !Number.isFinite(origin)||origin<0||!Array.isArray(plan.events)||!plan.events.length||plan.events.length>20)
  throw new TypeError('Invalid exhibit plan');
 const keys=new Set();
 for(const e of plan.events){
  if(!e||typeof e.id!=='string'||keys.has(e.id)||!voices.includes(e.voice)||!Number.isInteger(e.midi)||e.midi<30||e.midi>95||
    !Number.isFinite(e.atMs)||e.atMs<0||!Number.isFinite(e.durationMs)||e.durationMs<30||e.durationMs>1200||
    e.atMs+e.durationMs>plan.durationMs+.001)throw new TypeError('Invalid exhibit cue');
  keys.add(e.id);
 }
 const gain=ctx.createGain(),sources=[],buffers=new Map();let released=false;
 gain.gain.value=.90;gain.connect(target);
 function release(cut=false){
  if(released)return;released=true;
  for(const n of sources){if(cut)try{n.stop();}catch{}n.disconnect();}
  gain.disconnect();
 }
 try{
  for(const e of plan.events){
   const tag=e.voice+'|'+e.midi+'|'+e.durationMs,a=origin+e.atMs/1000;
   if(!buffers.has(tag))buffers.set(tag,kotoLineageTone(ctx,e.voice,e.midi,e.durationMs));
   const n=ctx.createBufferSource();n.buffer=buffers.get(tag);n.connect(gain);sources.push(n);n.start(a);n.stop(a+e.durationMs/1000);
  }
 }catch(error){release(true);throw error;}
 return {end:origin+plan.durationMs/1000,release};
}
export function createKotoLineageGalleryAudio(factory=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx=null,current=null,seq=0;
 const stop=()=>{seq++;if(current){clearTimeout(current.timer);current.graph.release(true);current=null;}};
 async function play(plan,done){
  stop();const token=seq;
  if(!ctx||ctx.state==='closed'){
   const own=ctx=factory();own.addEventListener?.('statechange',()=>{if(ctx===own&&own.state!=='running')current?.done(false);});
  }
  if(ctx.state!=='running')await ctx.resume();
  if(seq!==token)return null;
  if(ctx.state!=='running')throw new Error('Playback unavailable');
  const origin=ctx.currentTime+.055,graph=renderKotoLineageGallery(ctx,plan,origin),run={graph,timer:0,done:null};current=run;
  run.done=completed=>{
   if(current!==run||seq!==token)return;
   clearTimeout(run.timer);current=null;graph.release(!completed);done?.({completed});
  };
  const tick=()=>{
   if(current!==run||seq!==token)return;
   if(ctx.state!=='running'){run.done(false);return;}
   const left=(graph.end-ctx.currentTime)*1000;
   if(left<=0)run.done(true);else run.timer=setTimeout(tick,Math.max(10,left+4));
  };
  tick();
  return {now:()=>current===run&&ctx.state==='running'?(ctx.currentTime-origin)*1000:null};
 }
 return {stop,play};
}
