import {seconds,hz} from './large-form-rehearsal-model.js';
const level={lead:.17,root:.11,support:.055};
export function playScore(ctx,brief,score,{anchor=ctx.currentTime+.035,lane=null}={}){
 const bus=ctx.createGain(),nodes=[];
 const end=anchor+seconds(brief,score.end);
 bus.gain.value=.76;bus.connect(ctx.destination);
 try{
  for(const n of score.notes){
   if(lane!==null&&lane!==n.lane)continue;
   const a=anchor+seconds(brief,n.t),z=anchor+seconds(brief,n.t+n.d);
   if(a<anchor||z>end+1e-8||z<=a)throw RangeError('score sound outside rehearsal');
   const osc=ctx.createOscillator(),gain=ctx.createGain(),width=z-a;
   osc.type=n.wave;osc.frequency.setValueAtTime(hz(n.pitch),a);
   const atk=Math.min(.023,width*.18),rel=Math.min(.044,width*.25);
   gain.gain.setValueAtTime(0,a);gain.gain.linearRampToValueAtTime(level[n.lane],a+atk);
   gain.gain.setValueAtTime(level[n.lane],z-rel);gain.gain.linearRampToValueAtTime(0,z);
   osc.connect(gain).connect(bus);
   osc.onended=()=>{try{osc.disconnect();gain.disconnect();}catch{}};
   osc.start(a);osc.stop(z);nodes.push(osc);
  }
 }catch(e){bus.disconnect();for(const n of nodes)try{n.stop(ctx.currentTime);}catch{}throw e;}
 let dead=false;
 return {anchor,end,stop(){
  if(dead)return;dead=true;bus.disconnect();
  for(const n of nodes)try{n.stop(ctx.currentTime);}catch{}
 }};
}
export async function renderReference(brief,score,lane=null){
 const C=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
 if(!C)throw new Error('Offline Web Audio unavailable');
 const rate=48000,ctx=new C(1,Math.round(seconds(brief,score.end)*rate),rate);
 playScore(ctx,brief,score,{anchor:0,lane});
 return ctx.startRendering();
}
