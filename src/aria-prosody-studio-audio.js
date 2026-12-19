// Original formant-like markers, not speech synthesis, sampled voice or measurements.
const formants=Object.freeze({
 a:[.80,.44,.51,.25,.17,.11],
 e:[.73,.33,.38,.53,.30,.15],
 i:[.83,.24,.17,.42,.42,.22],
 o:[.87,.48,.27,.13,.07,.048],
 u:[.89,.34,.15,.076,.062,.047],
});
const piano=[1,.33,.11],isVowel=v=>Object.hasOwn(formants,v),f0=m=>440*2**((m-69)/12);
export const ARIA_VOWEL_PARTIAL_COUNT=6,ARIA_PIANO_PARTIAL_COUNT=3;
export function renderAriaProsodyStudio(ctx,plan,origin=0,target=ctx.destination){
 if(!Array.isArray(plan?.events)||!plan.events.length||plan.events.length>48||!Number.isFinite(plan.durationMs)||plan.durationMs<150||plan.durationMs>16000||!Number.isFinite(origin)||origin<0)
  throw new TypeError('Invalid aria rehearsal plan');
 const seen=new Set();
 for(const e of plan.events){
  if(!e||typeof e.id!=='string'||seen.has(e.id)||!['vowel','piano'].includes(e.voice)||!Number.isInteger(e.midi)||e.midi<30||e.midi>90||!Number.isFinite(e.atMs)||e.atMs<0||
    !Number.isFinite(e.durationMs)||e.durationMs<14||e.atMs+e.durationMs>plan.durationMs+.002||
    !Number.isFinite(e.gain)||e.gain<=0||e.gain>.25)
   throw new TypeError('Invalid aria rehearsal event');
  if(e.voice==='vowel'){
   if(!Array.isArray(e.segments)||e.segments.length<1||e.segments.length>2)throw new TypeError('No vowel marker');
   let expected=e.atMs;
   for(const s of e.segments){
    if(!s||!isVowel(s.vowel)||!Number.isFinite(s.atMs)||Math.abs(s.atMs-expected)>.002||
     !Number.isFinite(s.durationMs)||s.durationMs<9)throw new TypeError('Invalid marker boundary');
    expected=s.atMs+s.durationMs;
   }
   if(Math.abs(expected-(e.atMs+e.durationMs))>.002)throw new TypeError('Marker changes note duration');
  }
  seen.add(e.id);
 }
 const out=ctx.createGain(),nodes=[],tails=[];let released=false;
 out.gain.value=.81;out.connect(target);
 function release(cut=false){
  if(released)return;released=true;
  for(const n of nodes){if(cut)try{n.stop();}catch{}n.disconnect();}
  for(const n of tails)n.disconnect();
  out.disconnect();
 }
 try{
  for(const e of plan.events){
   const vowel=e.voice==='vowel',start=origin+e.atMs/1000,end=start+e.durationMs/1000,
    attack=Math.min(vowel?.008:.004,(end-start)*.2),tail=Math.min(vowel?.016:.021,(end-start)*.28);
   const stack=vowel?formants[e.segments[0].vowel]:piano,envelope=ctx.createGain(),gain=envelope.gain;
   tails.push(envelope);envelope.connect(out);
   gain.setValueAtTime(0,start);
   gain.linearRampToValueAtTime(e.gain,start+attack);
   if(vowel)gain.setValueAtTime(e.gain,end-tail);
   else gain.exponentialRampToValueAtTime(e.gain*.40,end-tail);
   gain.linearRampToValueAtTime(0,end);
   for(const [i,coef] of stack.entries()){
    const osc=ctx.createOscillator(),shade=ctx.createGain();nodes.push(osc);tails.push(shade);
    osc.type='sine';osc.frequency.setValueAtTime(f0(e.midi)*(i+1),start);
    shade.gain.setValueAtTime(coef,start);
    if(vowel&&e.segments.length===2){
     const seg=e.segments[1],junction=origin+seg.atMs/1000,
      blend=Math.min(.006,seg.durationMs/2000);
     // Oscillator and envelope never retrigger. Only the harmonic mix moves.
     shade.gain.setValueAtTime(coef,junction);
     shade.gain.linearRampToValueAtTime(formants[seg.vowel][i],junction+blend);
    }
    osc.connect(shade).connect(envelope);osc.start(start);osc.stop(end);
   }
  }
 }catch(err){release(true);throw err;}
 return {end:origin+plan.durationMs/1000,release};
}
export function createAriaProsodyAudio(factory=()=>new(globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx=null,active=null,version=0;
 function stop(){
  version++;if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}
 }
 async function play(plan,done){
  stop();const token=version;
  if(!ctx||ctx.state==='closed'){
   const owner=ctx=factory();owner.addEventListener?.('statechange',()=>{if(ctx===owner&&owner.state!=='running')active?.finish(false);});
  }
  if(ctx.state!=='running')await ctx.resume();
  if(token!==version)return null;
  if(ctx.state!=='running')throw new Error('Rehearsal playback denied');
  const origin=ctx.currentTime+.055,graph=renderAriaProsodyStudio(ctx,plan,origin),run={graph,timer:0,finish:null};active=run;
  run.finish=complete=>{
   if(active!==run||token!==version)return;
   active=null;clearTimeout(run.timer);run.graph.release(!complete);done?.({completed:complete});
  };
  const poll=()=>{
   if(active!==run||token!==version)return;
   if(ctx.state!=='running'){run.finish(false);return;}
   const left=(graph.end-ctx.currentTime)*1000;
   if(left<=0)run.finish(true);else run.timer=setTimeout(poll,Math.max(10,left+4));
  };
  poll();return {now:()=>active===run&&ctx.state==='running'?(ctx.currentTime-origin)*1000:null,durationMs:plan.durationMs};
 }
 return {stop,play};
}
