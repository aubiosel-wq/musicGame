// Playback of literal matched-clock Tide study events, separate from old Tide.
const TICK_MS=250,DURATION_MS=3000;
function snapshot(plan){
 const scopes={mix:20,melody:8,lower:12};
 if(!plan||!Object.hasOwn(scopes,plan.scope)||!['a','b'].includes(plan.take)||
    plan.durationMs!==DURATION_MS||!Array.isArray(plan.events)||plan.events.length!==scopes[plan.scope])return null;
 const seen=new Set(),out=[];
 for(const e of plan.events){
  if(!e||!['lower','melody'].includes(e.role)||plan.scope!=='mix'&&e.role!==plan.scope||
     !Number.isInteger(e.tick)||e.tick<0||e.tick>11||e.startMs!==e.tick*TICK_MS||!Number.isFinite(e.endMs)||
     e.endMs<=e.startMs||e.endMs>DURATION_MS||e.durationMs!==e.endMs-e.startMs||
     !Number.isFinite(e.hz)||e.hz<100||e.hz>4000||!Number.isFinite(e.gain)||e.gain<=0||e.gain>.2||
     !['sine','triangle'].includes(e.wave)||!Number.isInteger(e.attackMs)||!Number.isInteger(e.releaseMs)||
     Math.min(e.attackMs,e.releaseMs)<1||e.attackMs+e.releaseMs>=e.durationMs)return null;
  const key=e.role+':'+e.tick;
  if(seen.has(key))return null;
  seen.add(key);
  const {wave,hz,gain,startMs,endMs,attackMs,releaseMs}=e;
  out.push({wave,hz,gain,startMs,endMs,attackMs,releaseMs,pan:0});
 }
 if(plan.scope==='mix'&&out.length!==20)return null;
 return out;
}

export function createTideMetricContrastTransport({
  audio=()=>globalThis.AudioContext??globalThis.webkitAudioContext, interrupted=()=>{},
}={}) {
  let ctx, live=null, epoch=0;
  function release(cut) {
    epoch++;
    const run=live;live=null;
    if(!run)return;
    const marker=run.marker;
    // stop() also dispatches 'ended': detach completion before aborting the graph.
    if(marker)marker.onended=null;
    try{run.master.disconnect();}catch{/* the output is already detached */}
    if(marker){
      marker.disconnect();
      if(cut)try{marker.stop();}catch{/* ended or not started */}
    }
    for(const {o,g} of run.nodes){
      if(cut)try{o.stop();}catch{/* ended or not started */}
      o.disconnect();g.disconnect();
    }
  }
  const stop=()=>release(true);
  async function start(plan,owns=()=>true,onNaturalEnd=null) {
    stop();
    const token=epoch, events=snapshot(plan);
    if(!events||!owns()||(onNaturalEnd!==null&&typeof onNaturalEnd!=='function'))return null;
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
    const run=live={master,nodes:[],origin:c.currentTime+.10,marker:null};
    try {
      for(const e of events){
        const o=c.createOscillator(), g=c.createGain();run.nodes.push({o,g});
        o.type=e.wave;o.frequency.value=e.hz;
        const a=run.origin+e.startMs/1000,b=run.origin+e.endMs/1000;
        g.gain.setValueAtTime(0,a);
        g.gain.linearRampToValueAtTime(e.gain,a+e.attackMs/1000);
        g.gain.setValueAtTime(e.gain,b-e.releaseMs/1000);
        g.gain.linearRampToValueAtTime(0,b);
        o.connect(g);
        g.connect(master);
        o.start(a);o.stop(b);
      }
      if(onNaturalEnd){
        // The last audible voice stops before 3 s. A zero source on the same
        // clock covers the silent tail without adding a note or counting as one.
        const marker=run.marker=c.createBufferSource(),end=run.origin+DURATION_MS/1000;
        marker.buffer=c.createBuffer(1,1,c.sampleRate);marker.loop=true;
        marker.connect(master);
        marker.onended=event=>{
          if(!event.isTrusted||live!==run||ctx!==c||epoch!==token)return;
          const now=c.currentTime;
          // A trusted end is delivered at the stop frame; the observable
          // context time can still be at that render quantum's leading edge.
          if(c.state!=='running'||!Number.isFinite(now)||!Number.isFinite(c.sampleRate)||
             c.sampleRate<=0||now+128/c.sampleRate<end){stop();interrupted();return;}
          const witness=Object.freeze({natural:true,nativeClock:true,
            // The owned native end witnesses the full 3 s even if the
            // control-thread clock is still reporting its leading edge.
            elapsedMs:Math.max(DURATION_MS,(now-run.origin)*1000),eventsScheduled:run.nodes.length});
          release(false);onNaturalEnd(witness);
        };
        marker.start(run.origin);marker.stop(end);
      }
      return Object.freeze({
        eventsScheduled:run.nodes.length,
        elapsedMs:()=>live===run&&c.state==='running' ? (c.currentTime-run.origin)*1000 : null,
      });
    } catch(error) {if(live===run)stop();throw error;}
  }
  return Object.freeze({start,stop});
}
