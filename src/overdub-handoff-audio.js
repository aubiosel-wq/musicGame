import {OVERDUB_RATE} from './overdub-handoff-model.js';

const TAU=Math.PI*2;
const attack=96;
const release=240;

function verifyPlan(plan) {
  if (!plan || !Number.isSafeInteger(plan.frames) || plan.frames<1 || plan.frames>96000 ||
      !Array.isArray(plan.events) || !plan.events.length || plan.events.length>30 ||
      !plan.events.every(e=>e && ['bed','take'].includes(e.track) &&
        Number.isSafeInteger(e.at) && e.at>=0 &&
        Number.isSafeInteger(e.length) && e.length>0 && e.at<=plan.frames-e.length &&
        Number.isInteger(e.midi) && e.midi>=0 && e.midi<=127)) {
    throw new TypeError('Expected a bounded overdub plan with half-open in-range events.');
  }
}

function renderInto(samples,events) {
  for (const {track,midi,at,length} of events) {
    const step=TAU*(440*2**((midi-69)/12))/OVERDUB_RATE;
    for (let n=0;n<length;n++) {
      const env=Math.min(1,n/attack,(length-n)/release), t=step*n;
      const wave=Math.sin(t);
      samples[at+n] += track==='bed' ? .10*env*wave
        : .14*env*(wave+.28*Math.sin(2*t)+.11*Math.sin(3*t));
    }
  }
}

export function renderOverdubSamples(plan) {
  verifyPlan(plan);
  const samples=new Float32Array(plan.frames);
  renderInto(samples,plan.events);
  return samples;
}

export function playOverdub(ctx, plan, {at=ctx.currentTime,destination=ctx.destination,onEnded}={}) {
  verifyPlan(plan);
  if (!Number.isFinite(at) || at<0) throw new TypeError('Expected a finite nonnegative audio clock time.');
  const buffer=ctx.createBuffer(1,plan.frames,OVERDUB_RATE);
  renderInto(buffer.getChannelData(0),plan.events);
  const source=ctx.createBufferSource();
  const master=ctx.createGain();
  source.buffer=buffer;
  source.connect(master);
  master.connect(destination);
  const hasCallback=typeof onEnded==='function';
  let done=false;
  function disconnect(){source.disconnect();master.disconnect();}
  function finish(event){
    if(done || event.isTrusted!==true)return;
    done=true;
    source.removeEventListener('ended',finish);
    disconnect();
    onEnded();
  }
  // Ignore authored DOM events without consuming the listener. Real native
  // completion removes it; an offline buffer needs no event listener.
  if(hasCallback)source.addEventListener('ended',finish);
  function stop(){
    if(done)return;
    done=true;
    if(hasCallback) source.removeEventListener('ended',finish);
    try{source.stop();}finally{disconnect();}
  }
  try{source.start(at);}
  catch(error){
    done=true;
    if(hasCallback) source.removeEventListener('ended',finish);
    disconnect();
    throw error;
  }
  return Object.freeze({stop});
}
