// An original teaching simulation. The clock, learner, backing and teacher
// are distinguishable program sources, never microphone or real-player audio.
const sounds = Object.freeze({
  kick: ['sine', .004, .35, .12],
  rim: ['triangle', .004, .31, .09],
  hat: ['square', .003, .21, .05],
  bass: ['triangle', .012, .69, .16],
  keys: ['sine', .011, .62, .095],
  click: ['square', .004, .28, .07],
  coach: ['sine', .006, .48, .11],
});
const hz = midi => 440 * 2 ** ((midi - 69) / 12);
const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
function validated(plan) {
  return Number.isFinite(plan?.durationMs) && plan.durationMs>0 && plan.durationMs<=30_000 &&
    Array.isArray(plan.events) && plan.events.length>0 && plan.events.length<=120 &&
    plan.events.every(e=>e && Object.hasOwn(sounds,e.voice) && Number.isInteger(e.midi)&&e.midi>=0&&e.midi<=127 &&
      Number.isFinite(e.atMs)&&e.atMs>=0&&Number.isFinite(e.durationMs)&&e.durationMs>=16 &&
      e.atMs+e.durationMs<=plan.durationMs);
}
export function createBandLessonTransport(onInterruption=()=>{}) {
  let context, active, generation=0;
  function stop(){
    generation++;
    const prior=active;active=null;
    if(!prior)return;
    try{prior.master.disconnect();}catch{/* already removed */}
    for(const node of prior.voices){try{node.stop();}catch{/* already ended */}}
  }
  function add(run, event){
    const [shape,attack,tail,baseGain]=sounds[event.voice];
    const osc=context.createOscillator(), envelope=context.createGain();
    const pan=context.createStereoPanner?.();
    const t=run.start+event.atMs/1000, d=event.durationMs/1000;
    const amplitude=Number.isFinite(event.gain)?clamp(event.gain,.0002,.24):baseGain;
    osc.type=shape;
    osc.frequency.value=hz(event.midi);
    envelope.gain.setValueAtTime(.0001,t);
    envelope.gain.exponentialRampToValueAtTime(amplitude,t+Math.min(attack,d*.26));
    const sustain=Math.max(.00011,amplitude*tail);
    if(['bass','keys','coach'].includes(event.voice)){
      // Keep the written hold audible until its real release. A tail that
      // vanishes too soon hides the collision this room asks players to hear.
      envelope.gain.exponentialRampToValueAtTime(sustain,t+d*.39);
      envelope.gain.setValueAtTime(sustain,t+d-Math.min(.036,d*.29));
    }else envelope.gain.exponentialRampToValueAtTime(sustain,t+d*.52);
    envelope.gain.exponentialRampToValueAtTime(.0001,t+d);
    osc.connect(envelope);
    if(pan){
      pan.pan.value=Number.isFinite(event.pan)?clamp(event.pan,-1,1):0;
      envelope.connect(pan).connect(run.master);
    } else envelope.connect(run.master);
    run.voices.push(osc);
    osc.addEventListener('ended',()=>{
      osc.disconnect();envelope.disconnect();pan?.disconnect();
    },{once:true});
    osc.start(t);osc.stop(t+d);
  }
  async function start(plan){
    stop();
    if(!validated(plan))return null;
    const token=generation,Audio=globalThis.AudioContext??globalThis.webkitAudioContext;
    if(!Audio)throw Error('No browser audio');
    if(!context||context.state==='closed'){
      const fresh=new Audio({latencyHint:'interactive'});
      context=fresh;
      fresh.addEventListener('statechange',()=>{
        if(context!==fresh||!active||fresh.state==='running')return;
        stop();onInterruption();
      });
    }
    const c=context;
    if(c.state!=='running')await c.resume();
    if(token!==generation||c!==context)return null;
    if(c.state!=='running')throw Error('Audio not running');
    const master=c.createGain();master.gain.value=.64;master.connect(c.destination);
    const run=active={master,start:c.currentTime+.115,voices:[]};
    try{
      for(const e of plan.events)add(run,e);
      return {elapsedMs:()=>active===run&&c.state==='running'?Math.max(0,(c.currentTime-run.start)*1000):null};
    }catch(err){if(active===run)stop();throw err;}
  }
  return {start,stop};
}
