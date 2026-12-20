const roles=new Set(['voice','pit','pit-fixed','number-melody','number-bass']);
const stageRole=r=>r==='voice'||r==='number-melody';
function usable(plan){
 if(!['all','stage','pit'].includes(plan?.scope)||!Number.isFinite(plan.durationMs)||plan.durationMs<4000||plan.durationMs>45000||
   !Array.isArray(plan.events)||!plan.events.length||plan.events.length>96)return false;
 return Array.from(plan.events).every(e=>e&&roles.has(e.role)&&
  (plan.scope==='all'||stageRole(e.role)===(plan.scope==='stage'))&&
  Number.isFinite(e.startMs)&&Number.isFinite(e.endMs)&&e.startMs>=0&&e.startMs<e.endMs&&e.endMs<=plan.durationMs&&
  Number.isFinite(e.hz)&&e.hz>=20&&e.hz<=3000&&Number.isFinite(e.gain)&&e.gain>0&&e.gain<=.25&&Number.isFinite(e.pan)&&
  Math.abs(e.pan)<=1&&['triangle','sine'].includes(e.wave));
}
export function createOperaHandoffTransport({interrupted=()=>{},audio=()=>globalThis.AudioContext??globalThis.webkitAudioContext}={}){
 let context,active=null,version=0;
 function stop(){
  version++;const a=active;active=null;
  if(!a)return;
  try{a.master.disconnect();}catch{/* detached */}
  for(const o of a.nodes)try{o.stop();}catch{/* ended */}
 }
 async function start(plan,owns=()=>true){
  stop();const rev=version;
  if(!usable(plan)||!owns())return null;
  if(!context||context.state==='closed'){
   const Audio=audio();if(typeof Audio!=='function')throw Error('Audio unavailable');
   const c=new Audio({latencyHint:'interactive'});context=c;
   c.addEventListener('statechange',()=>{if(active&&c===context&&c.state!=='running'){stop();interrupted();}});
  }
  const c=context;if(c.state!=='running')await c.resume();
  if(rev!==version||c!==context||!owns())return null;
  if(c.state!=='running')throw Error('Audio unavailable');
  const master=c.createGain();master.gain.value=.64;master.connect(c.destination);
  const a=active={master,nodes:[],origin:c.currentTime+.10};
  try{
   for(const e of plan.events){
    const o=c.createOscillator(),g=c.createGain();a.nodes.push(o);
    o.type=e.wave;o.frequency.value=e.hz;
    const x=a.origin+e.startMs/1000,y=a.origin+e.endMs/1000,span=y-x;
    g.gain.setValueAtTime(0,x);
    g.gain.linearRampToValueAtTime(e.gain,x+Math.min(.012,span*.22));
    g.gain.setValueAtTime(e.gain,y-Math.min(.025,span*.3));
    g.gain.linearRampToValueAtTime(0,y);
    o.connect(g);const pan=c.createStereoPanner?.();
    if(pan){pan.pan.value=e.pan;g.connect(pan).connect(master);}
    else g.connect(master);
    o.start(x);o.stop(y);
   }
   return {elapsedMs:()=>a===active&&c.state==='running'?(c.currentTime-a.origin)*1000:null};
  }catch(error){if(a===active)stop();throw error;}
 }
 return {start,stop};
}
