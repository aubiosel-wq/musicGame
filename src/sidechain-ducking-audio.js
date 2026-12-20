// Monitor the same 48 kHz digital samples used by the localized signal model.
// The sound is original synthesis, not a recording or a hardware measurement.
const RATE=48000, lengths=new Set([172800,201600]);
function valid(samples){
 if(!(samples instanceof Float32Array)||!lengths.has(samples.length))throw new RangeError('Invalid synthetic sidechain packet');
 let peak=0;
 for(const x of samples){
  if(!Number.isFinite(x)||Math.abs(x)>1)throw new RangeError('Invalid calibrated sample');
  peak=Math.max(peak,Math.abs(x));
 }
 return peak>0;
}
export function renderSidechainDucking(ctx,samples,origin=ctx.currentTime,out=ctx.destination){
 if(!Number.isFinite(origin)||origin<0)throw new RangeError('Invalid monitoring clock');
 if(!valid(samples))return {seconds:samples.length/RATE,stop(){}};
 const buffer=ctx.createBuffer(1,samples.length,RATE);buffer.copyToChannel(samples,0);
 const src=ctx.createBufferSource();src.buffer=buffer;src.connect(out);
 let closed=false;
 function stop(cut=true){
  if(closed)return;
  closed=true;
  if(cut)try{src.stop();}catch{}
  try{src.disconnect();}catch{}
 }
 src.addEventListener?.('ended',()=>stop(false),{once:true});
 try{src.start(origin);}catch(error){stop();throw error;}
 return {seconds:samples.length/RATE,stop};
}
export function makeSidechainDuckingTransport(factory=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx=null,active=null,serial=0;
 function stop(){
  serial++;
  if(!active)return;
  const old=active;active=null;clearTimeout(old.timer);old.graph.stop();
 }
 async function start(samples,finished){
  stop();
  if(!valid(samples))return null;
  const key=serial;
  if(!ctx||ctx.state==='closed'){
   ctx=factory();const watching=ctx;
   watching.addEventListener?.('statechange',()=>{
    if(ctx===watching&&active&&watching.state!=='running')active.done(false);
   });
  }
  const owned=ctx;
  if(owned.state!=='running')await owned.resume();
  if(key!==serial)return null;
  if(owned.state!=='running')throw Error('AudioContext not running');
  const origin=owned.currentTime+.100,graph=renderSidechainDucking(owned,samples,origin);
  const v={graph,timer:0,done(ok){
   if(active!==v||key!==serial)return;
   active=null;clearTimeout(v.timer);graph.stop(!ok);finished?.(ok);
  }};
  active=v;
  function tick(){
   if(active!==v||key!==serial)return;
   if(owned.state!=='running'){v.done(false);return;}
   const left=origin+graph.seconds-owned.currentTime;
   if(left<=0)v.done(true);
   else v.timer=setTimeout(tick,Math.max(14,left*1000+8));
  }
  v.timer=setTimeout(tick,(graph.seconds+.115)*1000);
  return {elapsed:()=>key===serial&&active===v&&owned.state==='running'?(owned.currentTime-origin)*1000:null};
 }
 return {start,stop};
}
