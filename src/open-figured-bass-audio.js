// Synthetic keyboard color. The score keeps voice identity even when two
// drafts contain the same sounding pitch set; solo follows the written role.
import {getStudy,PARTS,RANGES} from './open-figured-bass-model.js';
const keys = new Set(['all','upper',...PARTS]);
const hz = midi => 440 * 2 ** ((midi - 69) / 12);
function validate(plan, origin) {
  const study=getStudy(plan?.id);
  if (!Number.isFinite(origin) || origin < 0 || !study || plan.durationMs!==study.durationMs || !keys.has(plan?.scope) ||
      !Array.isArray(plan.events) || plan.events.length > 20) {
    throw new RangeError('Invalid realization audition plan');
  }
  const visited = new Set();
  for (const note of plan.events) {
    const key = note && note.slot + ':' + note.part;
    const score = Number.isInteger(note?.slot) ? study.slots[note.slot] : null;
    const range = RANGES[note?.part];
    if (!note || !PARTS.includes(note.part) || !score || visited.has(key) ||
        (plan.scope!=='all' && (plan.scope==='upper' ? note.part==='bass' : plan.scope!==note.part)) ||
        !Number.isInteger(note.midi) || (note.part==='bass' ? note.midi!==score.bassMidi :
          note.midi<range[0] || note.midi>range[1]) ||
        note.atMs!==score.atMs || note.endMs!==score.endMs) {
      throw new RangeError('Invalid written note');
    }
    visited.add(key);
  }
}
export function renderOpenFiguredBass(context, plan, origin=context.currentTime, output=context.destination) {
  validate(plan,origin);
  const seconds=plan.durationMs/1000;
  if(!plan.events.length)return {seconds,stop(){}};
  const bus=context.createGain(), nodes=new Set();
  bus.connect(output);
  let closed=false;
  function detach(node){
    if(!nodes.delete(node))return;
    try{node.osc.disconnect();}catch{}
    try{node.gain.disconnect();}catch{}
  }
  function stop(cut=true){
    if(closed)return;
    closed=true;
    for(const node of nodes){
      if(cut)try{node.osc.stop();}catch{}
      detach(node);
    }
    try{bus.disconnect();}catch{}
  }
  try{
    for(const note of plan.events){
      const osc=context.createOscillator(), gain=context.createGain(), node={osc,gain};
      nodes.add(node);
      const start=origin+note.atMs/1000,end=origin+note.endMs/1000;
      const level=note.part==='bass'? .124:.092;
      osc.type='triangle';
      osc.frequency.setValueAtTime(hz(note.midi),start);
      gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime(level,start+.009);
      gain.gain.linearRampToValueAtTime(level*.48,end-.034);
      gain.gain.linearRampToValueAtTime(0,end);
      osc.connect(gain).connect(bus);
      osc.addEventListener?.('ended',()=>detach(node),{once:true});
      osc.start(start);osc.stop(end);
    }
  }catch(error){stop();throw error;}
  return {seconds,stop};
}
export function makeOpenFiguredBassTransport(factory=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)()){
  let context=null,active=null,version=0;
  function stop(){
    version++;
    if(!active)return;
    const own=active;active=null;
    clearTimeout(own.timer);own.graph.stop();
  }
  async function start(plan,done){
    stop();
    validate(plan,0.1);
    if(!plan.events.length)return null;
    const token=version;
    if(!context||context.state==='closed'){
      context=factory();
      const watched=context;
      watched.addEventListener?.('statechange',()=>{
        if(context===watched&&active&&watched.state!=='running')active.finish(false);
      });
    }
    const ctx=context;
    if(ctx.state!=='running')await ctx.resume();
    if(version!==token)return null;
    if(ctx.state!=='running')throw new Error('AudioContext not running');
    const origin=ctx.currentTime+.100,graph=renderOpenFiguredBass(ctx,plan,origin);
    const take={origin,graph,timer:0,finish(ok){
      if(active!==take||version!==token)return;
      active=null;clearTimeout(take.timer);graph.stop(!ok);done?.(ok);
    }};
    active=take;
    const tick=()=>{
      if(active!==take||version!==token)return;
      if(ctx.state!=='running'){take.finish(false);return;}
      const left=origin+graph.seconds-ctx.currentTime;
      if(left<=0)take.finish(true);
      else take.timer=setTimeout(tick,Math.max(14,left*1000+7));
    };
    take.timer=setTimeout(tick,(graph.seconds+.113)*1000);
    return {elapsed:()=>active!==take||ctx.state!=='running'? null:(ctx.currentTime-origin)*1000};
  }
  return {start,stop};
}
