// A finite, synthetic pluck per written strike. Equal MIDI on two different
// physical strings deliberately yields equal waveform profiles, but the later
// strike still gets a new attack in its own time slot. No real harp simulation.
const centralString = /^[CDEFGAB]4$/;

export function renderSweepBuffer(context, plan) {
  const rate = context.sampleRate;
  if (!Number.isInteger(rate) || rate < 8000 || rate > 384000 ||
      !Number.isFinite(plan?.durationMs) || plan.durationMs <= 0 || plan.durationMs > 6000 ||
      !Array.isArray(plan.events) || plan.events.length < 1 || plan.events.length > 7)
    throw new RangeError('Invalid sweep preview');
  const frame = ms => Math.round(ms * rate / 1000);
  const length = frame(plan.durationMs);
  const attack = Math.max(1, Math.round(.004 * rate)), release = Math.max(1, Math.round(.016 * rate));
  let boundary = 0;
  const windows = plan.events.map(event => {
    const { stringId, midi, startMs, endMs } = event ?? {};
    if (typeof stringId !== 'string' || stringId.length !== 2 || !centralString.test(stringId) ||
        !Number.isInteger(midi) || midi < 59 || midi > 72 ||
        !Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs < 0 ||
        endMs <= startMs || endMs > plan.durationMs)
      throw new RangeError('Invalid sweep strike');
    const begin = frame(startMs), end = frame(endMs);
    if (begin < boundary || end - begin < 2 || end > length) throw new RangeError('Invalid sweep strike window');
    boundary = end;
    return { begin, end, midi };
  });
  const buffer = context.createBuffer(1, length, rate);
  const pcm = buffer.getChannelData(0);
  for (const { begin, end, midi } of windows) {
    const size = end - begin, step = 2 * Math.PI * 440 * 2 ** ((midi - 69) / 12) / rate;
    for (let i = 0; i < size; i++) {
      const phase = i * step;
      const envelope = Math.min(1, i / attack, (size - 1 - i) / release) * Math.exp(-13.5 * i / rate);
      const shape = .72 * Math.sin(phase) + .20 * Math.sin(2 * phase) + .08 * Math.sin(3 * phase);
      pcm[begin + i] = .15 * shape * envelope;
    }
  }
  return buffer;
}

function scheduleBuffer(context, destination, buffer, when) {
  if (!Number.isFinite(when) || when < 0) throw new RangeError('Invalid sweep preview clock');
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(destination);
  source.addEventListener('ended', () => source.disconnect(), { once: true });
  try { source.start(when); }
  catch (error) { source.disconnect(); throw error; }
  return { source, endTime: when + buffer.duration };
}

export function scheduleSweepPreview(context, destination, plan, when = 0) {
  return scheduleBuffer(context, destination, renderSweepBuffer(context, plan), when);
}

export function renderSweepPreview(context, plan) {
  scheduleSweepPreview(context, context.destination, plan);
  return context.startRendering();
}

export function createSweepTransport(onInterrupted = () => {}) {
  let context = null, active = null, epoch = 0;
  function stop() {
    ++epoch;
    if (!active) return;
    const { source, bus } = active;
    // Invalidate before calling stop; native ended also reports stopped sources.
    active = null;
    bus.disconnect();
    try { source.stop(); } catch { /* it may have already ended */ }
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
    const buffer = renderSweepBuffer(context, plan);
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
      // M367 showed an on-ended currentTime read can lag by a render block.
      if (context.state === 'running') onEnded();
      else onInterrupted();
    }, { once: true });
    return { start, end: endTime };
  }
  return { play, stop, time: () => context?.currentTime ?? 0 };
}
