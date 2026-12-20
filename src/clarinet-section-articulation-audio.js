// Same-origin 48-slot practice plan; this is synthesis, not a recorded clarinet.
import {SCOPES, TICK_MS} from './clarinet-section-articulation-model.js';

const DURATION = 48 * TICK_MS;
const soundRoles = ['self','flute','principal'];
const scopeHas = (scope,role) => scope === 'all' || scope === role || (scope === 'guides' && role !== 'self');
const grid = (x, lo, hi) => Number.isInteger(x) && x>=lo&&x<=hi;
function snapshot(plan) {
  if (!SCOPES.includes(plan?.scope) || plan.durationMs !== DURATION ||
      !Array.isArray(plan.events) || plan.events.length < 1 || plan.events.length > 30) return null;
  const out=[], voices=new Set();
  for(const e of plan.events){
    if(!e || !soundRoles.includes(e.role) || !scopeHas(plan.scope,e.role) ||
       !grid(e.bar,0,1) || !grid(e.slot,0,4) ||
       !grid(e.startTick,e.bar*24,e.bar*24+23) ||
       !grid(e.endTick,e.startTick+1,(e.bar+1)*24) ||
       e.startMs!==e.startTick*TICK_MS || e.endMs!==e.endTick*TICK_MS ||
       e.durationMs!==e.endMs-e.startMs || !Number.isFinite(e.hz) || e.hz<130 || e.hz>1600 ||
       !Number.isFinite(e.gain) || e.gain<=0 || e.gain>.20 ||
       !Number.isFinite(e.pan) || Math.abs(e.pan)>.4 ||
       !['sine','triangle'].includes(e.wave)) return null;
    const id=e.role+':'+e.bar+':'+e.slot;
    if(voices.has(id))return null;
    voices.add(id);
    const {wave,hz,pan,gain,startMs,endMs}=e;
    out.push({wave,hz,pan,gain,startMs,endMs});
  }
  return out;
}

export function createClarinetSectionTransport({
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
