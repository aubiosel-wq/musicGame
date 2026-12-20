// Native offline/live renderer for the literal player-authored three or four plates.
const TICK_MS=200,DURATION=2400;
const kind={p:'ring',q:'drop',r:'grain',s:'arc'};
const grid=(x,lo,hi)=>Number.isInteger(x)&&x>=lo&&x<=hi;
function snapshot(plan){
 if(!['guide','transfer'].includes(plan?.id)||!['a','b'].includes(plan.version)||!['all',...Object.keys(kind)].includes(plan.scope)||
    plan.durationMs!==DURATION||!Array.isArray(plan.events)||plan.events.length<1||plan.events.length>4)return null;
 const out=[], seen=new Set();
 for(const e of plan.events){
  if(!e||!Object.hasOwn(kind,e.plate)||e.role!==kind[e.plate]||e.version!==plan.version||
     plan.id==='guide'&&e.plate==='s'||plan.scope!=='all'&&plan.scope!==e.plate||
     seen.has(e.plate)||!grid(e.startTick,0,11)||!grid(e.endTick,e.startTick+1,12)||
     e.startMs!==e.startTick*TICK_MS||e.endMs!==e.endTick*TICK_MS||e.durationMs!==e.endMs-e.startMs||
     !grid(e.midi,36,84)||e.hz!==440*2**((e.midi-69)/12)||!Number.isFinite(e.gain)||e.gain<=0||e.gain>.2||
     !Number.isFinite(e.pan)||Math.abs(e.pan)>.4||!['sine','triangle'].includes(e.wave))return null;
  seen.add(e.plate);
  const {wave,hz,pan,gain,startMs,endMs}=e;
  out.push({wave,hz,pan,gain,startMs,endMs});
 }
 return out;
}

export function createGraphicScoreTransport({
  audio=()=>globalThis.AudioContext??globalThis.webkitAudioContext, interrupted=()=>{},
}={}) {
  let ctx, live=null, epoch=0;
  function stop() {
    epoch++;
    const run=live;live=null;
    if(!run)return;
    try{run.master.disconnect();}catch{/* the output is already detached */}
    for (const node of run.nodes)try{node.stop();}catch{/* ended or not started */}
  }
  async function start(plan,owns=()=>true) {
    stop();
    const token=epoch, events=snapshot(plan);
    if(!events || !owns())return null;
    if(!ctx||ctx.state==='closed'){
      const Audio=audio();
      if(typeof Audio!=='function')throw Error('Audio unavailable');
      const newContext=new Audio({latencyHint:'interactive'});ctx=newContext;
      ctx.addEventListener('statechange',()=>{
        if(live&&ctx===newContext&&ctx.state!=='running'){
          stop();interrupted();
        }
      });
    }
    const c=ctx;
    if(c.state!=='running')await c.resume();
    if(token!==epoch||c!==ctx||!owns())return null;
    if(c.state!=='running')throw Error('Audio unavailable');
    const master=c.createGain();master.gain.value=.70;master.connect(c.destination);
    const run=live={master,nodes:[],origin:c.currentTime+.10};
    try {
      for(const e of events){
        const o=c.createOscillator(), g=c.createGain();run.nodes.push(o);
        o.type=e.wave;o.frequency.value=e.hz;
        const a=run.origin+e.startMs/1000,b=run.origin+e.endMs/1000,span=b-a;
        g.gain.setValueAtTime(0,a);
        g.gain.linearRampToValueAtTime(e.gain,a+Math.min(.004,span*.20));
        g.gain.setValueAtTime(e.gain,b-Math.min(.006,span*.25));
        g.gain.linearRampToValueAtTime(0,b);
        o.connect(g);
        const pan=c.createStereoPanner?.();
        if(pan){pan.pan.value=e.pan;g.connect(pan).connect(master);}else g.connect(master);
        o.start(a);o.stop(b);
      }
      return Object.freeze({
        eventsScheduled:run.nodes.length,
        elapsedMs:()=>live===run&&c.state==='running' ? (c.currentTime-run.origin)*1000 : null,
      });
    } catch(error) {if(live===run)stop();throw error;}
  }
  return Object.freeze({start,stop});
}
