export const SNARE_GRACE_RATE = 48000;
export const SNARE_GRACE_STRIKE_FRAMES = 960;
const FRAMES_PER_MS = SNARE_GRACE_RATE / 1000;
const MAX_DURATION_MS = 1800;
const levelByDynamic = Object.freeze({ soft: 0.22, accent: 0.64 });

const dry = (() => {
  let seed = 0x4d595df4;
  return Float64Array.from({ length: SNARE_GRACE_STRIKE_FRAMES }, (_, i) => {
    // Owned, repeatable noise-like excitation with two low drum-body modes.
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    const t = i / SNARE_GRACE_RATE;
    const taper = (1 - i / SNARE_GRACE_STRIKE_FRAMES) ** 2;
    return taper * (0.70 * noise + 0.18 * Math.sin(2 * Math.PI * 211 * t) +
      0.12 * Math.sin(2 * Math.PI * 349 * t));
  });
})();

export function renderSnareGracePCM(plan) {
  const { durationMs, events } = plan ?? {};
  if (!Number.isInteger(durationMs) || durationMs < 20 || durationMs > MAX_DURATION_MS ||
      !Array.isArray(events) || events.length > 6) throw new RangeError('Invalid snare grace plan');
  const length = durationMs * FRAMES_PER_MS;
  const pcm = new Float32Array(length);
  let occupiedUntil = 0;
  const usedSlots = new Set();
  for (const event of events) {
    const { lineId, slot, atMs, hand, dynamic } = event ?? {};
    const start = atMs * FRAMES_PER_MS;
    const key = lineId + ':' + slot;
    if (!['flam', 'drag'].includes(lineId) || !Number.isInteger(slot) || slot < 0 || slot > 2 ||
        usedSlots.has(key) || !Number.isInteger(atMs) || start < occupiedUntil ||
        start + SNARE_GRACE_STRIKE_FRAMES > length ||
        !['L', 'R'].includes(hand) || typeof dynamic !== 'string' || !Object.hasOwn(levelByDynamic, dynamic)) {
      throw new RangeError('Invalid snare grace strike');
    }
    usedSlots.add(key);
    occupiedUntil = start + SNARE_GRACE_STRIKE_FRAMES;
    const level = levelByDynamic[dynamic];
    // Hand is a spatial/notation property, not a separately tinted synth
    // voice: only placement and dynamic affect this same-drum comparison.
    for (let n = 0; n < dry.length; n++) pcm[start + n] = dry[n] * level;
  }
  return pcm;
}

export function playSnareGrace(context, plan, {
  when = context.currentTime, gain = 1, destination = context.destination,
} = {}) {
  if (!Number.isFinite(when) || when < 0 || !Number.isFinite(gain) || gain < 0 || gain > 1) {
    throw new RangeError('Invalid snare grace playback settings');
  }
  const pcm = renderSnareGracePCM(plan);
  const output = context.createBuffer(1, pcm.length, SNARE_GRACE_RATE);
  output.copyToChannel(pcm, 0);
  const source = context.createBufferSource();
  source.buffer = output;
  const volume = gain === 1 ? null : context.createGain();
  let ended = false;
  let stopping = false;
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
