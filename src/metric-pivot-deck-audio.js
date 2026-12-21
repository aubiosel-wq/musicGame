import { isMetricPivotPlan, SAMPLE_RATE } from './metric-pivot-deck-model.js';

const START_LEAD = .065;
const ATTACK_FRAMES = 240;
const RELEASE_FRAMES = 360;

export function createMetricPivotBuffer(context, plan) {
  if (!isMetricPivotPlan(plan)) throw new RangeError('Invalid metric-pivot preview');
  const buffer = context.createBuffer(1, plan.totalFrames, SAMPLE_RATE);
  // The old, pivot and new rails retain their exact onset identities. Sum
  // in double precision, then store in the shared mono output buffer.
  const mix = new Float64Array(plan.totalFrames);
  for (const { frame, frames, frequency, amplitude } of plan.events) {
    const angularStep = 2 * Math.PI * frequency / SAMPLE_RATE;
    for (let n = 1; n < frames - 1; n++) {
      const envelope = Math.min(1, n / ATTACK_FRAMES, (frames - 1 - n) / RELEASE_FRAMES);
      mix[frame + n] += amplitude * Math.sin(angularStep * n) * envelope;
    }
  }
  buffer.getChannelData(0).set(mix);
  return buffer;
}

function scheduleBuffer(context, destination, buffer, when) {
  if (!Number.isFinite(when) || when < 0) throw new RangeError('Invalid metric-pivot preview clock');
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(destination);
  source.addEventListener('ended', () => source.disconnect(), { once: true });
  try { source.start(when); }
  catch (error) { source.disconnect(); throw error; }
  return { source, endTime: when + buffer.duration };
}

export function scheduleMetricPivotPreview(context, destination, plan, when = 0) {
  return scheduleBuffer(context, destination, createMetricPivotBuffer(context, plan), when);
}

export function createMetricPivotTransport(onInterrupted = () => {}) {
  let context = null;
  let active = null;
  let epoch = 0;
  function stop() {
    epoch++;
    const source = active;
    active = null; // Old or synchronous ended events must not complete this preview.
    if (source) {
      source.disconnect();
      try { source.stop(); } catch { /* native source may already have ended */ }
    }
  }
  async function play(plan, onEnded = () => {}) {
    stop();
    const token = epoch;
    const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Audio) throw new Error('Web Audio unavailable');
    if (!context || context.state === 'closed') {
      const live = new Audio({ latencyHint: 'interactive' });
      context = live;
      live.addEventListener('statechange', () => {
        if (context === live && live.state !== 'running' && active) {
          stop();
          onInterrupted();
        }
      });
    }
    const live = context;
    if (live.state !== 'running') await live.resume();
    if (token !== epoch) return null;
    if (live.state !== 'running') throw new Error('Audio clock unavailable');
    const buffer = createMetricPivotBuffer(live, plan);
    const start = live.currentTime + START_LEAD;
    const { source, endTime } = scheduleBuffer(live, live.destination, buffer, start);
    active = source;
    source.addEventListener('ended', () => {
      if (active !== source) return;
      active = null;
      // The control thread can read a clock that lags native ended. Do not
      // turn that normal end into a false interruption or an incomplete result.
      if (live.state === 'running') onEnded();
      else onInterrupted();
    }, { once: true });
    return { start, end: endTime };
  }
  return { play, stop, time: () => context?.currentTime ?? 0 };
}
