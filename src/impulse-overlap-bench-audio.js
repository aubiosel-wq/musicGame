import { TICK_MS } from './impulse-overlap-bench-model.js';

// Render one deterministic, short, synthetic burst per nonzero arrival. This
// is not a general acoustics simulator nor an implementation of a room IR.
export function renderImpulseBuffer(context, plan) {
  const rate = context.sampleRate;
  if (!Number.isInteger(rate) || rate < 8000 || rate > 384000 ||
      !Number.isFinite(plan?.durationMs) || plan.durationMs <= 0 || plan.durationMs > 3000 ||
      !Array.isArray(plan.arrivals) || plan.arrivals.length === 0 || plan.arrivals.length > 6)
    throw new RangeError('Invalid impulse preview');
  const frames = millis => Math.round(millis * rate / 1000);
  const length = frames(plan.durationMs);
  const samplesPerTick = frames(TICK_MS);
  const attack = Math.max(1, Math.round(.0015 * rate));
  const release = Math.max(1, Math.round(.007 * rate));
  const buffer = context.createBuffer(1, length, rate);
  const samples = buffer.getChannelData(0);
  let previous = -1;
  for (const event of plan.arrivals) {
    const { at, gain } = event ?? {};
    if (!Number.isFinite(at) || at < 0 || at <= previous ||
        !Number.isFinite(gain) || Math.abs(gain) > 2 || frames(at) + samplesPerTick > length)
      throw new RangeError('Invalid impulse arrival');
    previous = at;
    if (gain === 0) continue; // a collision is still in the model and visible evidence
    const begin = frames(at);
    for (let i = 0; i < samplesPerTick; i++) {
      const x = i / rate;
      const envelope = Math.min(1, i / attack, (samplesPerTick - 1 - i) / release) * Math.exp(-105 * x);
      const blend = .78 * Math.sin(2 * Math.PI * 720 * x) + .22 * Math.sin(2 * Math.PI * 1530 * x);
      samples[begin + i] += .3 * blend * envelope * gain;
    }
  }
  return buffer;
}

function scheduleBuffer(context, destination, buffer, when) {
  if (!Number.isFinite(when) || when < 0) throw new RangeError('Invalid impulse preview clock');
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(destination);
  source.addEventListener('ended', () => source.disconnect(), { once: true });
  try { source.start(when); }
  catch (error) { source.disconnect(); throw error; }
  return { source, endTime: when + buffer.duration };
}

export function scheduleImpulsePreview(context, destination, plan, when = 0) {
  return scheduleBuffer(context, destination, renderImpulseBuffer(context, plan), when);
}
export function renderImpulsePreview(context, plan) {
  scheduleImpulsePreview(context, context.destination, plan);
  return context.startRendering();
}

export function createImpulseTransport(onInterrupted = () => {}) {
  let context = null, active = null, epoch = 0;
  function stop() {
    epoch++;
    if (!active) return;
    const { source, bus } = active;
    active = null;
    bus.disconnect();
    try { source.stop(); } catch { /* may already have ended */ }
  }
  async function play(plan, onEnded = () => {}) {
    stop();
    const token = epoch;
    const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Audio) throw new Error('Web Audio unavailable');
    if (!context) {
      context = new Audio({ latencyHint: 'interactive' });
      context.addEventListener('statechange', () => {
        if (context.state !== 'running' && active) {
          stop();
          onInterrupted();
        }
      });
    }
    if (context.state !== 'running') await context.resume();
    if (token !== epoch) return null;
    if (context.state !== 'running') throw new Error('Audio clock unavailable');
    const buffer = renderImpulseBuffer(context, plan);
    const bus = context.createGain();
    bus.gain.value = .82;
    bus.connect(context.destination);
    const start = context.currentTime + .065;
    let scheduled;
    try { scheduled = scheduleBuffer(context, bus, buffer, start); }
    catch (error) { bus.disconnect(); throw error; }
    const { source, endTime } = scheduled;
    active = { source, bus };
    source.addEventListener('ended', () => {
      if (active?.source !== source) return;
      active = null;
      bus.disconnect();
      // Explicit stop and interruption invalidate the source before stopping it.
      // Native ended for the still-current running source is the completion
      // witness; a control-thread currentTime read can lag this callback.
      if (context.state === 'running') onEnded();
      else onInterrupted();
    }, { once: true });
    return { start, end: endTime };
  }
  return { play, stop, time: () => context?.currentTime ?? 0 };
}
