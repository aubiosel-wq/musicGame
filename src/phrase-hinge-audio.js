import {PHRASE_HINGE_RATE, isPhraseHingeTrack} from './phrase-hinge-model.js';

const RATE=PHRASE_HINGE_RATE;
const PEAK=Object.freeze({melody:.14,bass:.085,accompaniment:.047});
function bounded(n,lo,hi) { return Number.isSafeInteger(n)&&n>=lo&&n<=hi; }
function assertPlan(plan) {
  if(plan?.rate!==RATE||!bounded(plan.frames,1,RATE*6)||!Array.isArray(plan.events)||
    !bounded(plan.events.length,1,96))throw new RangeError('Invalid phrase-hinge audio plan');
  const ids=new Set();
  for(const e of plan.events){
    if(!e||typeof e.id!=='string'||!e.id.length||ids.has(e.id)||!isPhraseHingeTrack(e.track)||
      !bounded(e.midi,0,127)||!bounded(e.start,0,plan.frames-1)||
      !bounded(e.end,e.start+2,plan.frames))throw new RangeError('Invalid phrase-hinge audio event');
    ids.add(e.id);
  }
}
function tone(track,phase) {
  const a=Math.sin(phase);
  if(track==='bass')return a;
  const b=Math.sin(2*phase);
  if(track==='melody')return .84*a+.16*b;
  return .65*a+.24*b+.11*Math.sin(3*phase);
}
export function renderPhraseHingeTimeline(plan) {
  assertPlan(plan);
  const signal=new Float32Array(plan.frames);
  for(const {track,midi,start,end} of plan.events){
    const phaseStep=2*Math.PI*(440*2**((midi-69)/12))/RATE;
    const length=end-start, peak=PEAK[track];
    for(let k=1;k<length-1;k++){
      const shape=Math.min(1,k/192,(length-1-k)/480);
      signal[start+k]+=peak*tone(track,k*phaseStep)*shape;
    }
  }
  return signal;
}

// Analytic roles are annotation only. Pack authored pitches and onsets in
// one buffer so placing two labels on a single event can't re-trigger it.
export function schedulePhraseHinge(context,destination,plan,at,onEnded) {
  if(!Number.isFinite(at)||at<0)throw new RangeError('Invalid phrase-hinge launch time');
  const signal=renderPhraseHingeTimeline(plan);
  let source,master,closed=false;
  function release(cut) {
    if(closed)return;
    closed=true;
    if(cut)try{source?.stop(context.currentTime);}catch{/* ended or only partially scheduled */}
    try{source?.disconnect();}catch{/* partially connected */}
    try{master?.disconnect();}catch{/* partially connected */}
  }
  try{
    const buffer=context.createBuffer(1,signal.length,RATE);
    buffer.getChannelData(0).set(signal);
    master=context.createGain();
    master.gain.value=1;
    master.connect(destination);
    source=context.createBufferSource();
    source.buffer=buffer;
    source.connect(master);
    // Live listens request ended observation. An offline caller can let its
    // native render promise complete without registering a live graph change.
    if(typeof onEnded==='function')source.addEventListener('ended',event=>{
      if(closed||event.isTrusted===false)return;
      release(false);
      onEnded();
    });
    source.start(at);
  }catch(error){release(true);throw error;}
  return {endTime:at+signal.length/RATE,stop:()=>release(true)};
}
