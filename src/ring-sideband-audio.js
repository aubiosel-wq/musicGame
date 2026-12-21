import {
  CASES, EDGE_FRAMES, isRingSidebandPreview, LINE_AMPLITUDE, SAMPLE_RATE, TOTAL_FRAMES,
} from './ring-sideband-model.js';

const START_LEAD = .065;

export function createRingSidebandBuffer(context, plan) {
  if (!isRingSidebandPreview(plan)) throw new RangeError('Invalid ring sideband preview');
  const item = CASES[plan.caseId];
  const buffer = context.createBuffer(1, TOTAL_FRAMES, SAMPLE_RATE);
  const samples = buffer.getChannelData(0);
  const stepA = 2 * Math.PI * item.aHz / SAMPLE_RATE;
  const stepB = 2 * Math.PI * item.bHz / SAMPLE_RATE;
  for (let frame = 1; frame < TOTAL_FRAMES - 1; frame++) {
    const a = Math.sin(stepA * frame);
    const b = Math.sin(stepB * frame);
    const edge = Math.min(1, frame / EDGE_FRAMES, (TOTAL_FRAMES - 1 - frame) / EDGE_FRAMES);
    // The single scalar 2 compensates the product's 1/2 per line:
    // 2sin(A)sin(B)=cos(A-B)-cos(A+B). Each stationary output line then
    // has the same peak amplitude, and both two-line patches have equal RMS.
    // This gain is just for comparison, not part of the ring-modulation rule.
    const mix = plan.kind === 'dry-a' ? a : plan.kind === 'dry-b' ? b :
      plan.path === 'add' ? a + b : 2 * a * b;
    samples[frame] = LINE_AMPLITUDE * edge * mix;
  }
  return buffer;
}

function schedule(context, destination, buffer, when, beforeStart, ended) {
  if (!Number.isFinite(when) || when < 0) throw new RangeError('Invalid ring sideband preview clock');
  const source = context.createBufferSource();
  source.buffer = buffer;
  try {
    source.connect(destination);
    source.addEventListener('ended', () => {
      source.disconnect();
      ended?.(source);
    }, { once: true });
    beforeStart?.(source);
    source.start(when); // Buffer length, not an independent stop rounded by the render clock.
  } catch (error) {
    source.disconnect();
    throw error;
  }
  return { source, endTime: when + buffer.duration };
}

export function scheduleRingSidebandPreview(context, destination, plan, when = 0) {
  return schedule(context, destination, createRingSidebandBuffer(context, plan), when);
}

export function createRingSidebandTransport(onInterrupted = () => {}) {
  let context = null;
  let active = null;
  let generation = 0;
  function stop() {
    generation++;
    const source = active;
    active = null;
    if (source) {
      source.disconnect();
      try { source.stop(); } catch { /* Native source may already have ended. */ }
    }
  }
  async function play(plan, onEnded = () => {}) {
    stop();
    const token = generation;
    const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Audio) throw new Error('Web Audio unavailable');
    if (!context || context.state === 'closed') {
      const live = new Audio({ latencyHint: 'interactive' });
      context = live;
      live.addEventListener('statechange', () => {
        if (context === live && active && live.state !== 'running') {
          stop();
          onInterrupted();
        }
      });
    }
    const live = context;
    if (live.state !== 'running') {
      try { await live.resume(); }
      catch (error) {
        if (token !== generation) return null;
        throw error;
      }
    }
    if (token !== generation) return null;
    if (live.state !== 'running') throw new Error('Audio clock unavailable');
    const buffer = createRingSidebandBuffer(live, plan);
    const start = live.currentTime + START_LEAD;
    try {
      const { endTime } = schedule(live, live.destination, buffer, start,
        source => { active = source; },
        source => {
          if (source !== active) return;
          active = null;
          // Native ended establishes completion even when a main-thread
          // currentTime read is one block behind. Explicit stops cannot credit it.
          if (live.state === 'running') onEnded();
          else onInterrupted();
        });
      return { start, end: endTime };
    } catch (error) {
      active = null;
      throw error;
    }
  }
  return { play, stop, time: () => context?.currentTime ?? 0 };
}
