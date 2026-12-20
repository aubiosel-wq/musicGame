// Synthesis of exactly written hand events. This is a dry timing aid, not a
// historical instrument, published performance, or measure of expression.
const hands=new Set(['right','left']);
const scopeSet=new Set(['all','right','left']);
const finite=Number.isFinite;
function valid(plan){
 if(!plan||!scopeSet.has(plan.scope)||!finite(plan.durationMs)||plan.durationMs<=0||plan.durationMs>36000||
  !Array.isArray(plan.events)||plan.events.length>512)return false;
 const ids=new Set();
 return plan.events.every(e=>{
  if(!e||typeof e.id!=='string'||ids.has(e.id)||!hands.has(e.staff)||(plan.scope!=='all'&&plan.scope!==e.staff)||
   !Number.isInteger(e.midi)||e.midi<21||e.midi>108||!finite(e.atMs)||e.atMs<0||
   !finite(e.durationMs)||e.durationMs<1||e.atMs+e.durationMs>plan.durationMs+1e-5||
   typeof e.continuesAtStart!=='boolean'||typeof e.continuesAtEnd!=='boolean')return false;
  ids.add(e.id);return true;
 });
}
export function createHistoricalPhraseTransport(onInterruption=()=>{}){
 let context,active,epoch=0;
 function stop(){
  epoch++;const old=active;active=null;
  if(!old)return;
  try{old.master.disconnect();}catch{}
  for(const osc of old.nodes){try{osc.stop();}catch{}}
  for(const bus of old.buses.values()){if(bus!==old.master){try{bus.disconnect();}catch{}}}
 }
 async function start(plan){
  stop();const token=epoch;
  if(!valid(plan))return null;
  const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
  if(!Audio)throw Error('Audio unavailable');
  if(!context||context.state==='closed'){
   const fresh=new Audio({latencyHint:'interactive'});context=fresh;
   fresh.addEventListener('statechange',()=>{
    if(context===fresh&&active&&fresh.state!=='running'){stop();onInterruption();}
   });
  }
  const ctx=context;
  if(ctx.state!=='running')await ctx.resume();
  if(ctx!==context||token!==epoch)return null;
  if(ctx.state!=='running')throw Error('Audio not running');
  const master=ctx.createGain();master.gain.value=.48;master.connect(ctx.destination);
  const run={master,origin:ctx.currentTime+.10,nodes:[],buses:new Map()};active=run;
  try{
   for(const e of plan.events){
    if(!run.buses.has(e.staff)){
     if(typeof ctx.createStereoPanner==='function'){
      const b=ctx.createStereoPanner();b.pan.value=e.staff==='right'?.20:-.20;b.connect(master);run.buses.set(e.staff,b);
     }else run.buses.set(e.staff,master);
    }
    const o=ctx.createOscillator(),g=ctx.createGain();
    const from=run.origin+e.atMs/1000,sec=e.durationMs/1000,to=from+sec;
    const attack=Math.min(e.continuesAtStart?.018:.008,sec*.24);
    const release=Math.min(e.continuesAtEnd?.015:.030,sec*.29);
    const peak=e.continuesAtStart?.050:.100;
    o.type='triangle';o.frequency.value=440*2**((e.midi-69)/12);
    g.gain.setValueAtTime(.0001,from);
    g.gain.exponentialRampToValueAtTime(peak,from+attack);
    g.gain.exponentialRampToValueAtTime(.048,to-release);
    g.gain.exponentialRampToValueAtTime(.0001,to);
    o.connect(g).connect(run.buses.get(e.staff));run.nodes.push(o);
    o.addEventListener('ended',()=>{o.disconnect();g.disconnect();},{once:true});o.start(from);o.stop(to);
   }
   return {elapsedMs:()=>active===run&&ctx.state==='running'?(ctx.currentTime-run.origin)*1000:null};
  }catch(error){if(active===run)stop();throw error;}
 }
 return {start,stop};
}
