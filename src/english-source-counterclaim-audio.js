// Fixed synthetic examples for seeing the limits of a prose claim, not a violin model.
const hz=midi=>440*2**((midi-69)/12);
function eventData(e){
 if(!e)return null;
 const d=e.gainDrop;
 if(!d)return {...e,gainPoints:[]};
 if(!(d.fromMs>=e.atMs+10&&d.toMs>d.fromMs&&d.toMs<e.endMs-20))return null;
 const gainPoints=d.fromMs===e.atMs+10?[[d.toMs,d.gain]]:[[d.fromMs,e.gain],[d.toMs,d.gain]];
 return {...e,gainPoints};
}
export function scheduleEnglishSourceExample(ctx,plan,{origin=ctx.currentTime+.1,destination=ctx.destination}={}){
 if(!Number.isFinite(origin)||origin<0||!Number.isFinite(plan?.durationMs)||plan.durationMs>5000||
    !Array.isArray(plan.events)||plan.events.length===0||plan.events.length>32)return null;
 const events=plan.events.map(eventData);
 if(!events.every(e=>e&&Number.isInteger(e.midi)&&e.midi>=0&&e.midi<=127&&Number.isInteger(e.atMs)&&
    Number.isInteger(e.endMs)&&e.atMs>=0&&e.endMs-e.atMs>=40&&e.endMs<=plan.durationMs&&
    Number.isFinite(e.gain)&&e.gain>0&&e.gain<=.24&&Array.isArray(e.gainPoints??[])&&
    (e.gainPoints??[]).every((k,i,a)=>Array.isArray(k)&&Number.isInteger(k[0])&&k[0]>e.atMs+10&&k[0]<e.endMs-20&&
     (i===0||k[0]>a[i-1][0])&&Number.isFinite(k[1])&&k[1]>0&&k[1]<=.24)))return null;
 const master=ctx.createGain(),nodes=[];
 master.connect(destination);
 function stop(){
  try{master.disconnect();}catch{}
  for(const osc of nodes){try{osc.stop();}catch{}}
 }
 try{
  const time=ms=>origin+ms/1000;
  for(const e of events){
   const osc=ctx.createOscillator(),env=ctx.createGain(),points=e.gainPoints??[];
   nodes.push(osc);osc.type='sine';osc.frequency.value=hz(e.midi);
   env.gain.setValueAtTime(0,time(e.atMs));
   env.gain.linearRampToValueAtTime(e.gain,time(e.atMs+10));
   for(const [at,amp] of points)env.gain.linearRampToValueAtTime(amp,time(at));
   env.gain.setValueAtTime(points.at(-1)?.[1]??e.gain,time(e.endMs-20));
   env.gain.linearRampToValueAtTime(0,time(e.endMs));
   osc.connect(env).connect(master);
   osc.addEventListener('ended',()=>{osc.disconnect();env.disconnect();},{once:true});
   osc.start(time(e.atMs));osc.stop(time(e.endMs));
  }
  return {origin,stop};
 }catch(err){stop();throw err;}
}
export function createEnglishSourceTransport(onInterrupted=()=>{}){
 let ctx,active=null,epoch=0;
 function stop(){
  epoch++;const was=active;active=null;
  was?.stop();
 }
 async function start(plan){
  stop();const token=epoch;
  const Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
  if(!Audio)throw Error('Audio unavailable');
  if(!ctx||ctx.state==='closed'){
   const fresh=ctx=new Audio({latencyHint:'interactive'});
   fresh.addEventListener('statechange',()=>{if(fresh===ctx&&active&&fresh.state!=='running'){stop();onInterrupted();}});
  }
  const c=ctx;if(c.state!=='running')await c.resume();
  if(c!==ctx||epoch!==token)return null;
  if(c.state!=='running')throw Error('Audio not running');
  const run=scheduleEnglishSourceExample(c,plan);
  if(!run)return null;
  active=run;
  return {elapsedMs:()=>active===run&&c.state==='running'?(c.currentTime-run.origin)*1000:null};
 }
 return {start,stop};
}
