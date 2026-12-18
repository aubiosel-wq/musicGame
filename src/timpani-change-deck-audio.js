// Original classroom synthesis; sizes and written pitch behavior only, not actual performance timbre or technique.
const pans=Object.freeze({'32':-.32,'29':-.10,'26':.10,'23':.32});
const partials=Object.freeze([[1,1],[1.502,.40],[2.011,.18],[2.457,.077]]);
const hz=e=>Number.isFinite(e.hz)?e.hz:440*2**((e.midi-69)/12);
export function renderTimpani(ctx,plan,start=ctx.currentTime,out=ctx.destination){
 if(!Number.isFinite(plan?.seconds)||plan.seconds<=0||plan.seconds>35||!Array.isArray(plan.events)||plan.events.length>100)throw new TypeError('Invalid timpani rehearsal');
 if(plan.events.some(e=>(e.drum!==null&&!Object.hasOwn(pans,e.drum))||!['strike','roll'].includes(e.kind)||![e.start,e.end,hz(e)].every(Number.isFinite)||
   e.end<=e.start||e.start<0||e.end>plan.seconds+.00001||hz(e)<60||hz(e)>400))throw new TypeError('Invalid original timpani event');
 const edges=[],tones=[],channels=new Map();let done=false;
 function release(cut=false){
  if(done)return;done=true;
  if(cut)for(const o of tones)try{o.stop();}catch{/* already ended */}
  for(const n of edges)try{n.disconnect();}catch{/* detached */}
  edges.length=0;tones.length=0;channels.clear();
 }
 function envelope(e,node,a,b){
  const time=b-a,g=node.gain,max=e.kind==='roll'?.088:.168;
  g.setValueAtTime(0,a);g.linearRampToValueAtTime(max,a+Math.min(.012,time*.14));
  if(e.kind==='strike'){
   g.linearRampToValueAtTime(max*.44,a+time*.30);
   g.linearRampToValueAtTime(max*.12,a+time*.70);
  }else{
   const interval=.114,tail=Math.min(.035,time*.12);
   for(let t=a+interval;t<b-tail;t+=interval){
    g.linearRampToValueAtTime(max*.60,t-.014);
    g.linearRampToValueAtTime(max*.81,t);
   }
  }
  g.linearRampToValueAtTime(0,b);
 }
 try{
  const master=ctx.createGain();edges.push(master);master.gain.value=.86;master.connect(out);
  for(const e of plan.events){
   let route=channels.get(e.drum);
   if(!route){
    route=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():master;
    if(route!==master){edges.push(route);route.pan.value=pans[e.drum]??0;route.connect(master);}
    channels.set(e.drum,route);
   }
   const a=start+e.start,b=start+e.end,env=ctx.createGain();edges.push(env);env.connect(route);envelope(e,env,a,b);
   for(const [ratio,A] of partials){
    const o=ctx.createOscillator(),g=ctx.createGain();tones.push(o);edges.push(o,g);
    o.type='sine';o.frequency.value=ratio*hz(e);g.gain.value=A;
    o.connect(g);g.connect(env);o.start(a);o.stop(b);
   }
  }
  return {release};
 }catch(e){release(true);throw e;}
}
export function timpaniAudio(create=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx,rev=0,active=null;
 function stop(){++rev;if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}}
 async function play(plan,end){
  stop();const here=rev;
  if(!Number.isFinite(plan?.seconds)||plan.seconds<=0||plan.seconds>35)throw new TypeError('Invalid timpani rehearsal');
  ctx??=create();
  try{if(ctx.state!=='running')await ctx.resume();}catch(e){if(here!==rev)return false;throw e;}
  if(here!==rev)return false;
  if(ctx.state!=='running')throw Error('Audio unavailable');
  const origin=ctx.currentTime+.055,deadline=origin+plan.seconds,run={graph:renderTimpani(ctx,plan,origin),timer:0};
  active=run;
  const finish=()=>{
   if(here!==rev||active!==run)return;
   const rest=deadline-ctx.currentTime;
   if(rest>.002){run.timer=setTimeout(finish,Math.max(16,rest*1000+8));return;}
   run.graph.release();active=null;end?.();
  };
  run.timer=setTimeout(finish,(plan.seconds+.075)*1000);
  return true;
 }
 return {play,stop};
}
