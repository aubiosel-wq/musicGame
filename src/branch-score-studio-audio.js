import {TICK_SEC,hz} from './branch-score-studio-model.js';

const amp={pulse:.092,motif:.12,cue:.17};
export function scheduleScore(ctx,trace,{anchor=ctx.currentTime+.045,lane=null}={}){
 const master=ctx.createGain(),sources=[];
 master.gain.value=.75;master.connect(ctx.destination);
 const endAt=anchor+trace.end*TICK_SEC;
 for(const n of trace.notes){
  if(lane!==null&&n.lane!==lane)continue;
  const a=anchor+n.t*TICK_SEC,end=a+n.d*TICK_SEC;
  if(a<anchor||end>endAt+1e-9||end<=a)throw new RangeError('note outside audited score window');
  const oscillator=ctx.createOscillator(),gain=ctx.createGain();
  oscillator.type=n.wave;oscillator.frequency.setValueAtTime(hz(n.pitch),a);
  const attack=Math.min(.009,(end-a)*.22),release=Math.min(.023,(end-a)*.35);
  gain.gain.setValueAtTime(0,a);gain.gain.linearRampToValueAtTime(amp[n.lane],a+attack);
  gain.gain.setValueAtTime(amp[n.lane],end-release);gain.gain.linearRampToValueAtTime(0,end);
  oscillator.connect(gain).connect(master);
  oscillator.start(a);oscillator.stop(end);
  oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
  sources.push(oscillator);
 }
 let done=false;
 return {anchor,endAt,stop(){
  if(done)return;done=true;master.disconnect();
  for(const source of sources)try{source.stop(ctx.currentTime);}catch{}
 }};
}
export async function renderCueProof(trace){
 const Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
 if(!Offline)throw new Error('offline Web Audio unavailable');
 const rate=48000;
 const c=new Offline(1,Math.round(trace.end*TICK_SEC*rate),rate);
 scheduleScore(c,trace,{anchor:0,lane:'cue'});
 return c.startRendering();
}
