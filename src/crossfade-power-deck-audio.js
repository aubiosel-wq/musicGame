import { CASES, CURVES, EDGE_FRAMES, SAMPLE_RATE, TOTAL_FRAMES, fadeGains, progressAtFrame } from './crossfade-power-deck-model.js';

const AMPLITUDE = .2;
const START_LEAD = .065;

// Use a fixed authored sample rate. A different hardware context can resample
// the playback, but does not move the authored stationary measurement windows.
export function createCrossfadeBuffer(context, plan) {
  const id = plan?.caseId;
  const item = typeof id === 'string' && Object.hasOwn(CASES, id) ? CASES[id] : null;
  const dryA = plan?.kind === 'dry-a';
  const dryB = plan?.kind === 'dry-b';
  const dry = dryA || dryB;
  if (!item || plan.sampleRate !== SAMPLE_RATE || plan.totalFrames !== TOTAL_FRAMES ||
      (dry ? plan.curve !== null :
        !CURVES.includes(plan.curve) || (plan.kind !== 'draft' && plan.kind !== plan.curve)))
    throw new RangeError('Invalid crossfade preview');
  const buffer = context.createBuffer(1, TOTAL_FRAMES, SAMPLE_RATE);
  const samples = buffer.getChannelData(0);
  const rate = 2 * Math.PI * item.frequency / SAMPLE_RATE;
  const quadrature = item.relation === 'quadrature';
  for (let frame = 1; frame < TOTAL_FRAMES - 1; frame++) {
    const angle = rate * frame;
    const a = Math.sin(angle);
    const b = quadrature ? Math.cos(angle) : a;
    const edge = Math.min(1, frame / EDGE_FRAMES, (TOTAL_FRAMES - 1 - frame) / EDGE_FRAMES);
    let mix;
    if (dry) mix = dryA ? a : b;
    else {
      const [gainA, gainB] = fadeGains(plan.curve, progressAtFrame(frame));
      mix = gainA * a + gainB * b;
    }
    samples[frame] = AMPLITUDE * edge * mix;
  }
  return buffer;
}

function scheduleBuffer(context, destination, buffer, when) {
  if (!Number.isFinite(when) || when < 0) throw new RangeError('Invalid crossfade preview clock');
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(destination);
  source.addEventListener('ended', () => source.disconnect(), { once: true });
  try { source.start(when); }
  catch (error) { source.disconnect(); throw error; }
  return { source, endTime: when + buffer.duration };
}

export function scheduleCrossfadePreview(context, destination, plan, when = 0) {
  return scheduleBuffer(context, destination, createCrossfadeBuffer(context, plan), when);
}

export function createCrossfadeTransport(onInterrupted = () => {}) {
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
    const buffer = createCrossfadeBuffer(live, plan);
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
