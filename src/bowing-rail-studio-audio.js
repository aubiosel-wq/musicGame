// Original synthetic reading aid: these voices represent contact envelopes, not a violin instrument or physical technique.
const boundedPitch=p=>p&&[p.start,p.end,p.hz].every(Number.isFinite)&&p.start>=0&&p.end>p.start&&p.hz>=45&&p.hz<=1500;
const eq=(a,b)=>Math.abs(a-b)<1e-7;
function islands(rows){
 const out=[];
 for(const p of rows){
  const prior=out.at(-1);
  if(prior&&p.start<prior.at(-1).end-1e-7)throw new TypeError('Overlapping score pitches are not one bow envelope');
  if(prior&&eq(prior.at(-1).end,p.start))prior.push(p);
  else out.push([p]);
 }
 return out;
}
export function renderBowing(ctx,plan,start=ctx.currentTime,out=ctx.destination){
 if(!Number.isFinite(plan?.seconds)||plan.seconds<=0||plan.seconds>30||!Array.isArray(plan.segments)||!Array.isArray(plan.support)||
 plan.segments.length>32||plan.support.length>48)throw new TypeError('Invalid score contact plan');
 const sound=[];
 for(const s of plan.segments){
  if(![s?.start,s?.end].every(Number.isFinite)||s.start<0||s.end<=s.start||s.end>plan.seconds+.000001||
    !Array.isArray(s.pitches)||s.pitches.length>42||s.pitches.some(p=>!boundedPitch(p)||p.start<s.start-.000001||p.end>s.end+.000001))
    throw new TypeError('Invalid written pitches for one stroke');
  for(const rows of islands(s.pitches))sound.push({part:'bow',rows});
 }
 for(const p of plan.support){
  if(!boundedPitch(p)||p.end>plan.seconds+.000001)throw new TypeError('Invalid support pitch');
  sound.push({part:'support',rows:[p]});
 }
 const edges=[],oscillators=[],lanes=new Map();let closed=false;
 function release(cut=false){
  if(closed)return;closed=true;
  if(cut)for(const o of oscillators)try{o.stop();}catch{/* ended */}
  for(const n of edges)try{n.disconnect();}catch{/* detached */}
  edges.length=0;oscillators.length=0;lanes.clear();
 }
 try{
  const master=ctx.createGain();edges.push(master);master.gain.value=.87;master.connect(out);
  for(const soundGroup of sound){
   const {part,rows}=soundGroup;
   let lane=lanes.get(part);
   if(!lane){
    lane=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():master;
    if(lane!==master){edges.push(lane);lane.pan.value=part==='bow'?-.19:.19;lane.connect(master);}
    lanes.set(part,lane);
   }
   const a=start+rows[0].start,b=start+rows.at(-1).end,len=b-a;
   const env=ctx.createGain(),amp=part==='bow' ? .145 : .105;edges.push(env);env.connect(lane);
   env.gain.setValueAtTime(0,a);
   env.gain.linearRampToValueAtTime(amp,a+Math.min(part==='bow' ? .049 : .019,len*.26));
   env.gain.setValueAtTime(amp,b-Math.min(part==='bow' ? .055 : .033,len*.24));
   env.gain.linearRampToValueAtTime(0,b);
   for(const [i,amount] of (part==='bow'?[1,.35,.17,.065]:[1,.18,.057]).entries()){
    const o=ctx.createOscillator(),g=ctx.createGain();oscillators.push(o);edges.push(o,g);
    o.type='sine';g.gain.value=amount;
    for(const p of rows)o.frequency.setValueAtTime((i+1)*p.hz,start+p.start);
    o.connect(g);g.connect(env);o.start(a);o.stop(b);
   }
  }
  return {release};
 }catch(e){release(true);throw e;}
}
export function bowingAudio(create=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()){
 let ctx,rev=0,active=null;
 function stop(){++rev;if(active){clearTimeout(active.timer);active.graph.release(true);active=null;}}
 async function play(plan,end){
  stop();const here=rev;
  if(!Number.isFinite(plan?.seconds)||plan.seconds<=0||plan.seconds>30)throw new TypeError('Invalid score contact plan');
  ctx??=create();
  try{if(ctx.state!=='running')await ctx.resume();}catch(e){if(here!==rev)return false;throw e;}
  if(here!==rev)return false;
  if(ctx.state!=='running')throw Error('Audio unavailable');
  const origin=ctx.currentTime+.055,deadline=origin+plan.seconds,run={graph:renderBowing(ctx,plan,origin),timer:0};
  active=run;
  const finish=()=>{
   if(here!==rev||active!==run)return;
   const remaining=deadline-ctx.currentTime;
   if(remaining>.002){run.timer=setTimeout(finish,Math.max(16,remaining*1000+8));return;}
   run.graph.release();active=null;end?.();
  };
  run.timer=setTimeout(finish,(plan.seconds+.075)*1000);
  return true;
 }
 return {play,stop};
}
