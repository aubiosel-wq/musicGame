// Adult classroom preparation: render what was actually routed. No audio engine
// exists until an explicit non-empty audition. A score preview is not a sound.
const panFor = Object.freeze({ pulse: 0, backing: -.19, answer: .21 });
const waves = new Set(['sine','triangle']);
export function usableTeachingLoopAudio(plan) {
  return ['teacher','learner'].includes(plan?.station) && Number.isFinite(plan.durationMs) &&
    plan.durationMs > 100 && plan.durationMs < 45_000 && Array.isArray(plan.events) &&
    plan.events.length > 0 && plan.events.length <= 256 && Array.from(plan.events).every(e => e != null &&
      Object.hasOwn(panFor,e.track) && Number.isFinite(e.startMs) && Number.isFinite(e.endMs) &&
      e.startMs >= 0 && e.endMs > e.startMs && e.endMs <= plan.durationMs &&
      Number.isFinite(e.hz) && e.hz >= 16 && e.hz <= 16_000 &&
      Number.isFinite(e.gain) && e.gain > 0 && e.gain <= .3 && waves.has(e.wave));
}

export function createTeachingLoopTransport({interrupted = () => {}, audio = () =>
  globalThis.AudioContext ?? globalThis.webkitAudioContext} = {}) {
  let context, active, epoch = 0;
  function stop() {
    epoch++;
    const prior=active; active=null;
    if(!prior)return;
    try { prior.output.disconnect(); } catch { /* already detached */ }
    for(const n of prior.nodes) try { n.stop(); } catch { /* ended */ }
  }
  async function start(plan, owns=()=>true) {
    stop();
    const generation=epoch;
    if(!usableTeachingLoopAudio(plan)||!owns())return null;
    if(!context||context.state==='closed'){
      const Audio=audio();
      if(typeof Audio!=='function')throw Error('Audio unavailable');
      const c=new Audio({latencyHint:'interactive'});
      context=c;
      c.addEventListener('statechange',()=>{
        if(active&&context===c&&c.state!=='running'){stop();interrupted();}
      });
    }
    const c=context;
    if(c.state!=='running')await c.resume();
    if(epoch!==generation||c!==context||!owns())return null;
    if(c.state!=='running')throw Error('Audio unavailable');
    const output=c.createGain();
    output.gain.value=.72;output.connect(c.destination);
    const run=active={output,nodes:[],origin:c.currentTime+.1};
    try {
      for(const event of plan.events){
        const start=run.origin+event.startMs/1000,end=run.origin+event.endMs/1000;
        const d=end-start,fadeIn=Math.min(.006,d*.25),fadeOut=Math.min(.024,d*.30);
        const o=c.createOscillator(),g=c.createGain();
        run.nodes.push(o);o.type=event.wave;o.frequency.value=event.hz;
        g.gain.setValueAtTime(0,start);
        g.gain.linearRampToValueAtTime(event.gain,start+fadeIn);
        g.gain.setValueAtTime(event.gain,end-fadeOut);
        g.gain.linearRampToValueAtTime(0,end);
        o.connect(g);
        const pan=c.createStereoPanner?.();
        if(pan){pan.pan.value=panFor[event.track];g.connect(pan).connect(output);}else g.connect(output);
        o.start(start);o.stop(end);
      }
      return {elapsedMs:()=>active===run&&c.state==='running'?(c.currentTime-run.origin)*1000:null};
    } catch(error){if(active===run)stop();throw error;}
  }
  return {start,stop};
}
