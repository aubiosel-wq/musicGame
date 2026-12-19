// Original teaching cues only. Never reads or plays linked source assets.
const stems=['pluck','line','bed'],hz=m=>440*2**((m-69)/12);
export function japaneseDeskTone(ctx,stem,midi,durationMs){
 if(!stems.includes(stem)||!Number.isInteger(midi)||midi<24||midi>94||!Number.isFinite(durationMs)||durationMs<15||durationMs>4000)
  throw new TypeError('Invalid modeled listening cue');
 const rate=ctx.sampleRate,len=Math.max(1,Math.round(rate*durationMs/1000)),out=ctx.createBuffer(1,len,rate),
  d=out.getChannelData(0),f=2*Math.PI*hz(midi),atk=stem==='pluck'?.0027:stem==='line'?.008:.024;
 for(let i=0;i<len;i++){
  const t=i/rate,left=(len-1-i)/rate,aa=Math.min(1,t/atk)*Math.min(1,left/(stem==='pluck'?.018:.027)),p=f*t;
  let s;
  if(stem==='pluck')s=Math.exp(-8.3*t)*(.68*Math.sin(p)+.23*Math.exp(-3.7*t)*Math.sin(2.003*p)+.14*Math.exp(-10*t)*Math.sin(3.041*p));
  else if(stem==='line')s=.72*Math.sin(p)+.18*Math.sin(p*2)+.068*Math.sin(p*3)+.024*Math.sin(p*5);
  else s=.65*Math.sin(p)+.34*Math.sin(p*2)+.10*Math.sin(p*3);
  d[i]=aa*s;
 }
 return out;
}
export function renderJapaneseScoreDesk(ctx,plan,origin=0,target=ctx.destination){
 if(!plan||!Array.isArray(plan.events)||!plan.events.length||plan.events.length>48||
    !Number.isFinite(plan.durationMs)||plan.durationMs<120||plan.durationMs>16000||
    !Number.isFinite(origin)||origin<0)throw new TypeError('Invalid listening desk model');
 const ids=new Set();
 for(const e of plan.events){
  if(!e||ids.has(e.id)||typeof e.id!=='string'||!stems.includes(e.stem)||!Number.isInteger(e.midi)||e.midi<24||e.midi>94||
    !Number.isFinite(e.atMs)||e.atMs<0||!Number.isFinite(e.durationMs)||e.durationMs<15||e.durationMs>4000||e.atMs+e.durationMs>plan.durationMs+.001||
    !Number.isFinite(e.gain)||e.gain<0||e.gain>.55||!Number.isFinite(e.pan)||Math.abs(e.pan)>1)
   throw new TypeError('Invalid original cue');
  ids.add(e.id);
 }
 const bus=ctx.createGain(),all=[],links=[],cache=new Map();let disposed=false;bus.gain.value=.77;bus.connect(target);
 function cut(early=false){
  if(disposed)return;disposed=true;
  for(const n of all){if(early)try{n.stop();}catch{}n.disconnect();}
  for(const n of links)n.disconnect();
  bus.disconnect();
 }
 try{
  for(const e of plan.events){
   const id=e.stem+'|'+e.midi+'|'+e.durationMs;
   if(!cache.has(id))cache.set(id,japaneseDeskTone(ctx,e.stem,e.midi,e.durationMs));
   const n=ctx.createBufferSource(),level=ctx.createGain();all.push(n);links.push(level);
   n.buffer=cache.get(id);level.gain.value=e.gain;n.connect(level);
   if(typeof ctx.createStereoPanner==='function'){
    const space=ctx.createStereoPanner();links.push(space);space.pan.value=e.pan;level.connect(space).connect(bus);
   }else{
    const left=ctx.createGain(),right=ctx.createGain(),stereo=ctx.createChannelMerger(2),theta=(e.pan+1)*Math.PI/4;
    links.push(left,right,stereo);left.gain.value=Math.cos(theta);right.gain.value=Math.sin(theta);
    level.connect(left);level.connect(right);left.connect(stereo,0,0);right.connect(stereo,0,1);stereo.connect(bus);
   }
   const t=origin+e.atMs/1000;n.start(t);n.stop(t+e.durationMs/1000);
  }
 }catch(error){cut(true);throw error;}
 return {end:origin+plan.durationMs/1000,release:cut};
}
export function createJapaneseScoreDeskAudio(factory=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx=null,playing=null,serial=0;
 function stop(){
  serial++;if(playing){clearTimeout(playing.timer);playing.graph.release(true);playing=null;}
 }
 async function play(plan,done){
  stop();const token=serial;
  if(!ctx||ctx.state==='closed'){
   const own=ctx=factory();own.addEventListener?.('statechange',()=>{if(ctx===own&&own.state!=='running')playing?.finish(false);});
  }
  if(ctx.state!=='running')await ctx.resume();
  if(token!==serial)return null;
  if(ctx.state!=='running')throw new Error('Audio unavailable');
  const start=ctx.currentTime+.055,graph=renderJapaneseScoreDesk(ctx,plan,start),run={graph,timer:0,finish:null};playing=run;
  run.finish=complete=>{
   if(playing!==run||serial!==token)return;
   playing=null;clearTimeout(run.timer);graph.release(!complete);done?.({completed:complete});
  };
  const poll=()=>{
   if(playing!==run||serial!==token)return;
   if(ctx.state!=='running'){run.finish(false);return;}
   const left=(graph.end-ctx.currentTime)*1000;
   if(left<=0)run.finish(true);else run.timer=setTimeout(poll,Math.max(10,left+4));
  };
  poll();return {now:()=>playing===run&&ctx.state==='running'?(ctx.currentTime-start)*1000:null};
 }
 return {stop,play};
}
