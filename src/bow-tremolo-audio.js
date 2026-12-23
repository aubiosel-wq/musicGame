import {BOW_TREMOLO_RATE} from './bow-tremolo-model.js';

// A single continuous pitched carrier per region. Small amplitude troughs mark
// bow reversals; neither a new oscillator nor a different pitch is introduced.
const RATE = BOW_TREMOLO_RATE;
const peak = {measured: .18, unmeasured: .18, cue: .115};
const midiFrequency = midi => 440 * 2 ** ((midi - 69) / 12);
const inRange = (n, lo, hi) => Number.isSafeInteger(n) && lo <= n && n <= hi;

function legalRegion(region, limit) {
  return region && inRange(region.midi, 0, 127) &&
    inRange(region.start, 0, limit - 1) && inRange(region.end, region.start + 1, limit);
}
function guard(plan) {
  if (plan?.rate !== RATE || !inRange(plan.frames, 1, RATE * 5) ||
      !Array.isArray(plan.tremolo) || plan.tremolo.length > 2 ||
      !legalRegion(plan.cue, plan.frames) || plan.cue.end !== plan.frames) {
    throw new RangeError('Invalid authored tremolo plan');
  }
  let previous = null;
  const seen = new Set();
  for (const row of plan.tremolo) {
    if (!legalRegion(row, plan.frames) || !['measured', 'unmeasured'].includes(row.kind) ||
        seen.has(row.kind) || (previous && previous.end > row.start) || !Array.isArray(row.strokes) ||
        !inRange(row.strokes.length, 1, 32) || row.strokes[0] !== row.start ||
        !row.strokes.every((s, i) => inRange(s, row.start, row.end - 1) && (!i || s > row.strokes[i - 1]))) {
      throw new RangeError('Invalid authored tremolo region');
    }
    seen.add(row.kind);
    previous = row;
  }
}

function makeSamples(row) {
  const size = row.end - row.start, signal = new Float32Array(size);
  const phasePerFrame = 2 * Math.PI * midiFrequency(row.midi) / RATE;
  const attack = Math.max(1, Math.min(440, size / 4));
  const release = Math.max(1, Math.min(row.kind === 'cue' ? 1570 : 620, size / 3));
  const turns = row.strokes?.slice(1).map(s => s - row.start) ?? [];
  let next = 0;
  for (let i = 1; i < size - 1; i++) {
    while (next < turns.length && i > turns[next] + 580) next++;
    let reversal = 1;
    if (next < turns.length) {
      const d = i - turns[next];
      if (d >= -360 && d <= 580) reversal = .17 + .83 * Math.abs(d) / (d < 0 ? 360 : 580);
    }
    const phase = i * phasePerFrame;
    const wave = row.kind === 'cue' ? Math.sin(phase) :
      .76 * Math.sin(phase) + .18 * Math.sin(2 * phase) + .06 * Math.sin(3 * phase);
    const gate = Math.min(1, i / attack, (size - 1 - i) / release);
    signal[i] = peak[row.kind] * wave * gate * reversal;
  }
  return signal;
}

export function renderTremoloTracks(plan) {
  guard(plan);
  return [...plan.tremolo, {...plan.cue, kind: 'cue'}].map(row => ({
    kind: row.kind, start: row.start, end: row.end, samples: makeSamples(row),
  }));
}

export function renderTremoloTimeline(plan) {
  const tracks = renderTremoloTracks(plan);
  const timeline = new Float32Array(plan.frames);
  for (const {start, samples} of tracks) for (let i = 0; i < samples.length; i++) {
    timeline[start + i] += samples[i];
  }
  return timeline;
}

export function scheduleTremolo(context, destination, plan, at, onEnded) {
  if (!Number.isFinite(at) || at < 0) throw new RangeError('Invalid tremolo launch time');
  // All roles share one sample clock. Independent native buffer launches
  // need not resolve internal render quanta consistently on every engine.
  const timeline = renderTremoloTimeline(plan);
  const endTime = at + plan.frames / RATE;
  let master, source, closed = false;
  function release(cut) {
    if (closed) return;
    closed = true;
    if (cut) try { source?.stop(context.currentTime); } catch { /* Already ended. */ }
    try { source?.disconnect(); } catch { /* Partially built graph. */ }
    try { master?.disconnect(); } catch { /* Partially built graph. */ }
  }
  try {
    master = context.createGain();
    master.gain.value = 1;
    master.connect(destination);
    const buffer = context.createBuffer(1, timeline.length, RATE);
    buffer.getChannelData(0).set(timeline);
    source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(master);
    // Live calls own a completion receipt. Render-only callers use their
    // render promise and own the returned stop handle, without live cleanup.
    if (typeof onEnded === 'function') source.addEventListener('ended', event => {
      if (closed || event.isTrusted === false) return;
      release(false);
      onEnded?.();
    });
    // Buffer length owns the exclusive end; do not round a separate duration.
    source.start(at);
  } catch (error) {
    release(true);
    throw error;
  }
  return {endTime, stop: () => release(true)};
}
