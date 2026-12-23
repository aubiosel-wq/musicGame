import {TRILL_SAMPLE_RATE} from './trill-notation-model.js';

const attack = 144, release = 240;
const twoPi = 2 * Math.PI;

function mixPlan(samples, events) {
  for (const {midi, at, length, track} of events) {
    const frequency = 440 * 2 ** ((midi - 69) / 12);
    const amplitude = track === 'cue' ? .12 : .18;
    for (let i = 0; i < length; i++) {
      const taper = Math.min(1, i / attack, (length - i) / release);
      samples[at + i] += amplitude * taper * Math.sin(twoPi * frequency * i / TRILL_SAMPLE_RATE);
    }
  }
}

export function playTrill(ctx, plan, {at=ctx.currentTime, destination=ctx.destination, onEnded}={}) {
  if (!plan || !Number.isSafeInteger(plan.frames) || plan.frames < 1 || !Array.isArray(plan.events) ||
      !Number.isFinite(at) || at < 0 || !plan.events.every(e => e && Number.isSafeInteger(e.at) && e.at >= 0 &&
       Number.isSafeInteger(e.length) && e.length > 0 && e.at <= plan.frames - e.length &&
       Number.isInteger(e.midi) && e.midi >= 0 && e.midi <= 127 && ['trill','cue'].includes(e.track))) {
    throw new TypeError('Expected an in-bounds trill plan at a finite audio time.');
  }
  const buffer = ctx.createBuffer(1, plan.frames, TRILL_SAMPLE_RATE);
  mixPlan(buffer.getChannelData(0), plan.events);
  const source = ctx.createBufferSource();
  const master = ctx.createGain();
  source.buffer = buffer;
  source.connect(master);
  master.connect(destination);
  let stopped = false;
  function disconnect() {source.disconnect(); master.disconnect();}
  function ended() {
    if (stopped) return;
    stopped = true;
    disconnect();
    onEnded();
  }
  // Offline renders need no lifecycle callback and attach no ended handler.
  if (typeof onEnded === 'function') source.addEventListener('ended', ended, {once:true});
  function stop() {
    if (stopped) return;
    stopped = true;
    if (typeof onEnded === 'function') source.removeEventListener('ended', ended);
    try {source.stop();} finally {disconnect();}
  }
  try {source.start(at);}
  catch (error) {
    stopped = true;
    if (typeof onEnded === 'function') source.removeEventListener('ended', ended);
    disconnect();
    throw error;
  }
  return {stop};
}
