// Plays the actual guarded two-channel PCM. No browser/OS downmix, implicit gain or external media.
const RATE=48000,MAX_FRAMES=360000,MAX_PEAK=.250001;
export function renderMidSide(ctx,plan,start=ctx.currentTime,out=ctx.destination){
 const inputs=plan?.channels;
 // Named mono auditions are put unchanged into both output channels explicitly.
 const channels=Array.isArray(inputs)&&inputs.length===1?[inputs[0],inputs[0]]:inputs;
 const left=channels?.[0],right=channels?.[1];
 if(plan?.sampleRate!==RATE||!Array.isArray(channels)||channels.length!==2||
 !(left instanceof Float32Array)||!(right instanceof Float32Array)||left.length!==right.length||
 left.length<1||left.length>MAX_FRAMES)throw TypeError('Invalid bounded stereo preview');
 const buffer=ctx.createBuffer(2,left.length,RATE);
 for(const [lane,samples] of channels.entries()){
  const owned=buffer.getChannelData(lane);
  for(let i=0;i<samples.length;i++){
   const x=samples[i];if(!Number.isFinite(x)||Math.abs(x)>MAX_PEAK)throw RangeError('Monitor peak was not guarded');
   owned[i]=x;
  }
 }
 const source=ctx.createBufferSource();let released=false;source.buffer=buffer;
 function release(cut=false){
  if(released)return;released=true;
  if(cut)try{source.stop();}catch{/* already ended */}
  source.onended=null;try{source.disconnect();}catch{/* already detached */}
 }
 try{source.connect(out);source.start(start);}catch(e){release(true);throw e;}
 return {release,seconds:left.length/RATE};
}
export function midSideAudio(create=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx,active=null,revision=0;
 function stop(){++revision;if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}}
 async function play(plan,completed){
  stop();const rev=revision;
  ctx??=create();
  try{if(ctx.state!=='running')await ctx.resume();}catch(e){if(rev!==revision)return false;throw e;}
  if(rev!==revision)return false;
  if(ctx.state!=='running')throw Error('Audio unavailable');
  const origin=ctx.currentTime+.055,graph=renderMidSide(ctx,plan,origin),deadline=origin+graph.seconds,run={graph,timer:0};active=run;
  const finish=()=>{
   if(rev!==revision||active!==run)return;
   const remaining=deadline-ctx.currentTime;
   if(remaining>.002){run.timer=setTimeout(finish,Math.max(16,remaining*1000+8));return;}
   run.graph.release();active=null;completed?.();
  };
  run.timer=setTimeout(finish,(graph.seconds+.075)*1000);
  return true;
 }
 return {play,stop};
}
