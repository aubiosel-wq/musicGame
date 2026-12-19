// Scoped, deliberately idealized pitch transport, not a physical trombone simulation.
export function createTromboneSlideTransport(onInterruption=()=>{}){
 let context,active,epoch=0;
 function stop(){
  epoch++;const old=active;active=null;
  if(old){try{old.master.disconnect();}catch{}for(const node of old.nodes){try{node.stop();}catch{}}}
 }
 function valid(plan){
  if(!Number.isFinite(plan?.durationMs)||plan.durationMs<=0||plan.durationMs>15000||
     !Array.isArray(plan.events)||plan.events.length===0||plan.events.length>8)return false;
  return plan.events.every(e=>Number.isFinite(e.atMs)&&Number.isFinite(e.endMs)&&e.atMs>=0&&e.endMs-e.atMs>=45&&
   e.endMs<=plan.durationMs&&Array.isArray(e.points)&&e.points.length>0&&e.points.length<=8&&
   e.points[0].atMs===e.atMs&&e.points.every((p,i)=>Number.isFinite(p.atMs)&&Number.isFinite(p.hz)&&p.hz>=35&&p.hz<=2000&&
    ['set','exponential'].includes(p.curve)&&(!i?p.curve==='set':p.atMs>e.points[i-1].atMs)&&p.atMs>=e.atMs&&p.atMs<=e.endMs));
 }
 async function start(plan){
  stop();const token=epoch;
  if(!valid(plan))return null;
  const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
  if(!Audio)throw Error('Audio unavailable');
  if(!context||context.state==='closed'){
   const fresh=new Audio({latencyHint:'interactive'});context=fresh;
   fresh.addEventListener('statechange',()=>{if(context===fresh&&active&&fresh.state!=='running'){stop();onInterruption();}});
  }
  const c=context;
  if(c.state!=='running')await c.resume();
  if(c!==context||token!==epoch)return null;
  if(c.state!=='running')throw Error('Audio not running');
  const master=c.createGain();master.gain.value=.48;master.connect(c.destination);
  const run=active={master,start:c.currentTime+.095,nodes:[]};
  try{
   for(const e of plan.events){
    const osc=c.createOscillator(),env=c.createGain();
    const at=run.start+e.atMs/1000, end=run.start+e.endMs/1000;
    osc.type='triangle';
    for(const [i,p] of e.points.entries()){
     const t=run.start+p.atMs/1000;
     if(i===0||p.curve==='set')osc.frequency.setValueAtTime(p.hz,t);
     else osc.frequency.exponentialRampToValueAtTime(p.hz,t);
    }
    env.gain.setValueAtTime(.0001,at);
    env.gain.exponentialRampToValueAtTime(.24,at+.013);
    env.gain.exponentialRampToValueAtTime(.20,end-.020);
    env.gain.exponentialRampToValueAtTime(.0001,end);
    osc.connect(env).connect(master);run.nodes.push(osc);
    osc.addEventListener('ended',()=>{osc.disconnect();env.disconnect();},{once:true});
    osc.start(at);osc.stop(end);
   }
   return {elapsedMs:()=>active===run&&c.state==='running'?(c.currentTime-run.start)*1000:null};
  }catch(error){if(active===run)stop();throw error;}
 }
 return {start,stop};
}
