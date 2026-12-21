// An original, synthetic middle-register pluck, not a recording or a physical
// harp model. Equal sounding MIDI in a slot intentionally produces equal PCM:
// the lesson distinguishes string routes from a pitch-only listening witness.
const levels = { lower: .145, upper: .118 };

export function renderHarpBuffer(context, plan) {
  const rate = context.sampleRate;
  if (!Number.isInteger(rate) || rate < 8000 || rate > 384000 ||
      !Number.isFinite(plan?.durationMs) || plan.durationMs <= 0 || plan.durationMs > 6000 ||
      !Array.isArray(plan.events) || plan.events.length !== 2)
    throw new RangeError('Invalid harp preview');
  const frame = millis => Math.round(millis / 1000 * rate);
  const length = frame(plan.durationMs);
  const attack = Math.max(1, Math.round(.006 * rate));
  const release = Math.max(1, Math.round(.032 * rate));
  const events = plan.events.map((entry, index) => {
    const { slot, midi, startMs, endMs } = entry ?? {};
    if (slot !== (index === 0 ? 'lower' : 'upper') || !Number.isInteger(midi) || midi < 59 || midi > 84 ||
        !Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs < 0 ||
        endMs <= startMs || endMs > plan.durationMs)
      throw new RangeError('Invalid harp pluck');
    const start = frame(startMs), end = frame(endMs);
    if (end - start < 2 || end > length) throw new RangeError('Invalid harp pluck window');
    return { slot, midi, start, end };
  });
  const buffer = context.createBuffer(1, length, rate);
  const samples = buffer.getChannelData(0);
  for (const { slot, midi, start, end } of events) {
    const step = 2 * Math.PI * (440 * 2 ** ((midi - 69) / 12)) / rate;
    const gain = levels[slot];
    const size = end - start;
    for (let i = 0; i < size; i++) {
      const phase = i * step;
      const shape = .74 * Math.sin(phase) + .19 * Math.sin(2 * phase) + .07 * Math.sin(3 * phase);
      const envelope = Math.min(1, i / attack, (size - 1 - i) / release) * Math.exp(-4.8 * i / rate);
      samples[start + i] += shape * envelope * gain;
    }
  }
  return buffer;
}

function scheduleBuffer(context, destination, buffer, when) {
  if (!Number.isFinite(when) || when < 0) throw new RangeError('Invalid harp preview clock');
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(destination);
  source.addEventListener('ended', () => source.disconnect(), { once: true });
  try { source.start(when); }
  catch (error) { source.disconnect(); throw error; }
  return { source, endTime: when + buffer.duration };
}

export function scheduleHarpPreview(context, destination, plan, when = 0) {
  return scheduleBuffer(context, destination, renderHarpBuffer(context, plan), when);
}

export function renderHarpPreview(context, plan) {
  scheduleHarpPreview(context, context.destination, plan);
  return context.startRendering();
}

export function createHarpTransport(onInterrupted = () => {}) {
  let context = null, active = null, epoch = 0;
  function stop() {
    ++epoch;
    if (!active) return;
    const { source, bus } = active;
    active = null;
    bus.disconnect();
    try { source.stop(); } catch { /* the node may have already ended */ }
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
    const buffer = renderHarpBuffer(context, plan);
    const bus = context.createGain();
    bus.gain.value = .82;
    bus.connect(context.destination);
    const start = context.currentTime + .075;
    let scheduled;
    try { scheduled = scheduleBuffer(context, bus, buffer, start); }
    catch (error) { bus.disconnect(); throw error; }
    const { source, endTime } = scheduled;
    active = { source, bus };
    source.addEventListener('ended', () => {
      if (active?.source !== source) return;
      active = null;
      bus.disconnect();
      // Explicit stop invalidates this source before calling stop(). A
      // currentTime reading in the native ended callback can lag playback.
      if (context.state === 'running') onEnded();
      else onInterrupted();
    }, { once: true });
    return { start, end: endTime };
  }
  return { play, stop, time: () => context?.currentTime ?? 0 };
}
