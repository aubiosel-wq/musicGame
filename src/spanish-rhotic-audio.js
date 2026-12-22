// Original 48 kHz additive carriers. The two pitches and the accompaniment
// stay fixed across reference takes. Contact windows mute only the carrier.
// Vowel symbols label harmonic colors, not a synthesizer for Spanish speech.
export const SPANISH_RHOTIC_RATE = 48000;
const framesPerMs = SPANISH_RHOTIC_RATE / 1000;
const twoPi = 2 * Math.PI;
const ramp = 2 * framesPerMs;
const colors = {
  e: [.68, .11, .18, .11, .04],
  a: [.66, .25, .37, .14, .06],
  o: [.87, .25, .07, .05, .03],
};
const frequency = midi => 440 * 2 ** ((midi - 69) / 12);
const isMs = n => Number.isInteger(n) && n >= 0;
const isMidi = n => Number.isInteger(n) && n >= 0 && n <= 127;
function validate(plan) {
  const { durationMs, notes, closures, beats } = plan ?? {};
  if (!isMs(durationMs) || durationMs < 1 || durationMs > 5000 ||
      !Array.isArray(notes) || notes.length > 2 ||
      !Array.isArray(closures) || closures.length > 3 ||
      !Array.isArray(beats) || beats.length > 8) throw new RangeError('Invalid rhotic plan');
  for (const [rows, areNotes] of [[notes, true], [closures, false]]) {
    let previousEnd = 0;
    for (const { atMs, endMs, midi, vowel } of rows) {
      if (!isMs(atMs) || !isMs(endMs) || atMs < previousEnd || endMs <= atMs || endMs > durationMs ||
          (areNotes && (!isMidi(midi) || !Object.hasOwn(colors, vowel)))) throw new RangeError('Invalid rhotic interval');
      previousEnd = endMs;
    }
  }
  let previousBeat = -1;
  for (const { atMs, midi } of beats) {
    if (!isMs(atMs) || atMs <= previousBeat || atMs + 28 > durationMs || !isMidi(midi)) throw new RangeError('Invalid beat');
    previousBeat = atMs;
  }
}
export function renderSpanishRhoticPCM(plan, { lane = 'mix' } = {}) {
  validate(plan);
  if (!['mix', 'carrier', 'piano'].includes(lane)) throw new RangeError('Invalid rhotic lane');
  const pcm = new Float64Array(plan.durationMs * framesPerMs);
  const frameClosures = plan.closures.map(({ atMs, endMs }) => [atMs * framesPerMs, endMs * framesPerMs]);
  if (lane !== 'piano') for (const { atMs, endMs, midi, vowel } of plan.notes) {
    const lo = atMs * framesPerMs, hi = endMs * framesPerMs;
    const angular = twoPi * frequency(midi) / SPANISH_RHOTIC_RATE;
    const weights = colors[vowel];
    for (let i = lo; i < hi; i++) {
      let env = Math.min(1, (i - lo) / ramp, (hi - 1 - i) / ramp);
      for (const [from, to] of frameClosures) {
        const gap = i < from ? from - i : i >= to ? i - to + 1 : 0;
        env = Math.min(env, gap / ramp);
      }
      if (env <= 0) continue;
      const phase = angular * (i - lo);
      let tone = 0;
      for (let h = 0; h < weights.length; h++) tone += weights[h] * Math.sin((h + 1) * phase);
      pcm[i] = tone * env * .22;
    }
  }
  if (lane !== 'carrier') for (const { atMs, midi } of plan.beats) {
    const lo = atMs * framesPerMs, span = 28 * framesPerMs;
    const angular = twoPi * frequency(midi) / SPANISH_RHOTIC_RATE;
    for (let i = 0; i < span; i++) {
      const phase = angular * i;
      const envelope = Math.min(1, i / 72, (span - 1 - i) / 240) * Math.exp(-4 * i / span);
      pcm[lo + i] += .155 * envelope * (.75 * Math.sin(phase) + .25 * Math.sin(2 * phase));
    }
  }
  return Float32Array.from(pcm);
}
export function playSpanishRhotic(context, plan, {
  when = context.currentTime, gain = 1, destination = context.destination, lane = 'mix',
} = {}) {
  if (!Number.isFinite(when) || when < 0 || !Number.isFinite(gain) || gain < 0 || gain > 1) {
    throw new RangeError('Invalid rhotic playback settings');
  }
  const pcm = renderSpanishRhoticPCM(plan, { lane });
  const buffer = context.createBuffer(1, pcm.length, SPANISH_RHOTIC_RATE);
  buffer.copyToChannel(pcm, 0);
  const source = context.createBufferSource();
  source.buffer = buffer;
  const volume = gain === 1 ? null : context.createGain();
  let ended = false, stopping = false;
  const release = () => {
    if (ended) return;
    ended = true;
    source.disconnect();
    volume?.disconnect();
  };
  if (volume) {
    volume.gain.value = gain;
    volume.connect(destination);
  }
  source.connect(volume ?? destination);
  source.addEventListener('ended', release, { once: true });
  try {
    // Let the exact frame-count buffer end naturally. A separately rounded
    // duration argument can create a boundary sample on some engines.
    source.start(when);
  } catch (error) {
    source.removeEventListener('ended', release);
    release();
    throw error;
  }
  return {
    source,
    stop() {
      if (ended || stopping) return false;
      stopping = true;
      source.stop();
      return true;
    },
  };
}
