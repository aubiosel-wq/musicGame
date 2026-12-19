import {renderCadence} from './cadence-workshop-audio.js';

const patch=Object.freeze({
 pulse:{role:'inner',gain:.077},
 phrase:{role:'soprano',gain:.127},
 'draft-clap':{role:'alto',gain:.105},
});

export function adiTalaAudioPlan(plan){
 return {seconds:plan.durationMs/1000,events:plan.events.map(item=>{
  if(!Object.hasOwn(patch,item.voice))throw new Error('Unknown court voice: '+item.voice);
  return {id:item.id,voice:item.voice,...patch[item.voice],hz:440*2**((item.midi-69)/12),
   start:item.atMs/1000,end:(item.atMs+item.durationMs)/1000};
 })};
}

const pulses=new WeakMap();
function pulseBuffer(ctx,pitch,seconds,gain){
 const key=pitch+':'+seconds.toFixed(9)+':'+gain;
 let byKey=pulses.get(ctx);
 if(!byKey){byKey=new Map();pulses.set(ctx,byKey);}
 if(byKey.has(key))return byKey.get(key);
 const rate=ctx.sampleRate,buffer=ctx.createBuffer(2,Math.ceil(seconds*rate),rate);
 const left=buffer.getChannelData(0),right=buffer.getChannelData(1);
 const attack=Math.min(.018,seconds*.15),release=Math.min(.034,seconds*.24),plateau=seconds-release;
 for(let i=0;i<left.length;i++){
  const t=i/rate,angle=2*Math.PI*pitch*t;
  const envelope=t<=attack?t/attack:t<=plateau?1-.21*(t-attack)/(plateau-attack):.79*Math.max(0,(seconds-t)/release);
  // Both channels and all pulse starts use these exact PCM frames and phase;
  // no computed accents, rescaled samples, or oscillator phase differences.
  left[i]=right[i]=gain*.82*Math.SQRT1_2*envelope*(.80*Math.sin(angle)+.16*Math.sin(2*angle)+.04*Math.sin(3*angle));
 }
 byKey.set(key,buffer);return buffer;
}
export function renderAdiTalaCourt(ctx,plan,origin=ctx.currentTime,target=ctx.destination){
 const audio=adiTalaAudioPlan(plan);
 if(!Number.isFinite(origin)||origin<0||!Number.isFinite(audio.seconds)||audio.seconds<.04||audio.seconds>40||
    !audio.events.length||audio.events.length>256)throw new RangeError('Invalid court plan');
 const melodic=audio.events.filter(e=>e.voice!=='pulse'),pulseEvents=audio.events.filter(e=>e.voice==='pulse');
 const scheduled=new Set();
 let voices;
 function drop(source){if(scheduled.delete(source))source.disconnect();}
 function release(cut=false){
  if(cut)for(const source of scheduled)try{source.stop();}catch{}
  for(const source of scheduled)drop(source);
  voices?.release(cut);
 }
 try{
  if(melodic.length)voices=renderCadence(ctx,{seconds:audio.seconds,events:melodic},origin,target);
  for(const pulse of pulseEvents){
   const duration=pulse.end-pulse.start;
   if(duration<.034999||duration>.035001||pulse.start<0||pulse.end>audio.seconds+1e-7)throw new RangeError('Invalid court pulse');
   const src=ctx.createBufferSource();src.buffer=pulseBuffer(ctx,pulse.hz,.035,pulse.gain);
   scheduled.add(src);src.connect(target);
   src.addEventListener('ended',()=>drop(src),{once:true});
   src.start(origin+pulse.start,0,.035);
  }
 }catch(error){release(true);throw error;}
 return {end:origin+audio.seconds,release};
}
export function createAdiTalaAudio(factory=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let context,active=null,version=0;
 function stop(){version++;if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}}
 async function play(plan,done){
  stop();const token=version;
  if(!context||context.state==='closed'){
   const own=context=factory();
   own.addEventListener?.('statechange',()=>{if(context===own&&own.state!=='running')active?.interrupt();});
  }
  if(context.state!=='running')await context.resume();
  if(token!==version)return false;
  if(context.state!=='running')throw Error('Court audio unavailable');
  const graph=renderAdiTalaCourt(context,plan,context.currentTime+.055),run={graph,timer:0,interrupt:null};active=run;
  function finish(completed){
   if(active!==run||version!==token)return;
   clearTimeout(run.timer);active=null;graph.release(!completed);done?.({completed});
  }
  run.interrupt=()=>finish(false);
  function check(){
   if(active!==run||version!==token)return;
   if(context.state!=='running'){finish(false);return;}
   const remain=(graph.end-context.currentTime)*1000;
   if(remain<=0)finish(true);else run.timer=setTimeout(check,Math.max(8,remain+3));
  }
  check();return true;
 }
 return {play,stop};
}
