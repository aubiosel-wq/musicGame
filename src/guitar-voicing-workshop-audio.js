import {fretToMidi} from './guitar-voicing-workshop-model.js';

const profiles=Object.freeze({
 1:[1,.48,.34,.20],2:[1,.57,.29,.15],3:[1,.61,.24,.08],
 4:[1,.28,.37,.13],5:[1,.39,.19,.17],6:[1,.22,.26,.079],
});
const reference=[1,.36,.24,.11];
const frequency=midi=>440*2**((midi-69)/12);
export function guitarSpectralWeights(event){
 const profile=event.voice==='reference'?reference:profiles[event.string];
 if(!profile)throw new RangeError('Unknown guitar voice');
 const fretted=event.voice==='reference'?0:event.fret;
 const tinted=profile.map((p,i)=>p*(1+.018*fretted*i));
 const rms=Math.hypot(...tinted);
 return tinted.map(x=>x/rms);
}
export function renderGuitarVoicing(ctx,plan,origin=ctx.currentTime,target=ctx.destination){
 const seconds=plan?.durationMs/1000;
 if(!Number.isFinite(origin)||origin<0||!Number.isFinite(seconds)||seconds<.04||seconds>8||
    !Array.isArray(plan.events)||!plan.events.length||plan.events.length>12)throw new TypeError('Invalid guitar plan');
 const used=new Set();
 for(const event of plan.events){
  if(!event||!['reference','guitar'].includes(event.voice)||!Number.isInteger(event.midi)||event.midi<33||event.midi>95||
     !Number.isFinite(event.atMs)||!Number.isFinite(event.durationMs)||event.atMs<0||event.durationMs<60||
     event.atMs+event.durationMs>plan.durationMs+1e-6)throw new RangeError('Invalid guitar event');
  if(event.voice==='guitar'){
   if(!Number.isInteger(event.string)||fretToMidi(event.string,event.fret)!==event.midi||used.has(event.string))
    throw new RangeError('Invalid or repeated guitar string');
   used.add(event.string);
  }else if(event.string!==null||event.fret!==null)throw new RangeError('Reference does not claim a guitar position');
 }
 const master=ctx.createGain();master.gain.value=.68;master.connect(target);
 const active=new Set();let released=false;
 function disconnect(pair){
  if(!active.delete(pair))return;pair.osc.disconnect();pair.env.disconnect();
 }
 function release(cut=false){
  if(released)return;released=true;
  for(const pair of active){if(cut)try{pair.osc.stop();}catch{}disconnect(pair);}
  master.disconnect();
 }
 try{
  for(const e of plan.events){
   const on=origin+e.atMs/1000,off=on+e.durationMs/1000,duration=off-on;
   const source=e.voice==='reference',hz=frequency(e.midi);
   const weights=guitarSpectralWeights(e);
   for(const [i,weight] of weights.entries()){
    const osc=ctx.createOscillator(),env=ctx.createGain(),pair={osc,env};
    const attack=Math.min(.006+i*.0017,duration*.11),releaseTime=Math.min(.052,duration*.2);
    const volume=.151*weight,g=env.gain;
    // Oscillator pitch, start and end stay exact. Only partial balance and the
    // shaped decay approximate a different string/fretting position.
    osc.type='sine';osc.frequency.setValueAtTime(hz*(i+1),on);
    g.setValueAtTime(0,on);g.linearRampToValueAtTime(volume,on+attack);
    g.exponentialRampToValueAtTime(volume*(source ? .59 : Math.max(.31,.61-.04*i-.013*e.string)),on+duration*.24);
    g.exponentialRampToValueAtTime(volume*Math.max(.025,.20-i*.044),off-releaseTime);
    g.linearRampToValueAtTime(0,off);
    osc.connect(env).connect(master);active.add(pair);
    osc.addEventListener('ended',()=>disconnect(pair),{once:true});
    osc.start(on);osc.stop(off);
   }
  }
 }catch(error){release(true);throw error;}
 return {end:origin+seconds,release};
}
export function createGuitarVoicingAudio(factory=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let context,active=null,version=0;
 function stop(){
  version++;if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}
 }
 async function play(plan,done){
  stop();const token=version;
  if(!context||context.state==='closed'){
   const created=context=factory();
   created.addEventListener?.('statechange',()=>{if(context===created&&created.state!=='running')active?.interrupt();});
  }
  if(context.state!=='running')await context.resume();
  if(token!==version)return false;
  if(context.state!=='running')throw Error('Guitar audio unavailable');
  const graph=renderGuitarVoicing(context,plan,context.currentTime+.055),run={graph,timer:0,interrupt:null};active=run;
  function finish(completed){
   if(active!==run||version!==token)return;
   clearTimeout(run.timer);active=null;graph.release(!completed);done?.({completed});
  }
  run.interrupt=()=>finish(false);
  const poll=()=>{
   if(active!==run||version!==token)return;
   if(context.state!=='running'){finish(false);return;}
   const left=(graph.end-context.currentTime)*1000;
   if(left<=0)finish(true);else run.timer=setTimeout(poll,Math.max(10,left+4));
  };
  poll();return true;
 }
 return {play,stop};
}
