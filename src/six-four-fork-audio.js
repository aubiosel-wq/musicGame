export const SIX_FOUR_RATE = 48000;
const FRAMES_PER_MS = SIX_FOUR_RATE / 1000;
const VOICE_LEVELS = Object.freeze([.115, .085, .073, .080]);
const MAX_DURATION_MS = 2240;
const ATTACK_FRAMES = 192;
const RELEASE_FRAMES = 576;

export function renderSixFourPCM(plan) {
  const { durationMs, events } = plan ?? {};
  if (!Number.isInteger(durationMs) || durationMs < 1 || durationMs > MAX_DURATION_MS ||
      !Array.isArray(events) || events.length > 16) throw new RangeError('Invalid six-four plan');
  const frameCount = durationMs * FRAMES_PER_MS;
  const summed = new Float64Array(frameCount);
  const voiceEnd = [0, 0, 0, 0];
  for (const event of events) {
    const { atMs, lengthMs, midi, voice } = event ?? {};
    if (!Number.isInteger(atMs) || atMs < 0 || !Number.isInteger(lengthMs) || lengthMs < 1 ||
      atMs + lengthMs > durationMs || !Number.isInteger(midi) || midi < 0 || midi > 127 ||
      !Number.isInteger(voice) || voice < 0 || voice >= VOICE_LEVELS.length) {
      throw new RangeError('Invalid six-four note');
    }
    const first = atMs * FRAMES_PER_MS;
    const length = lengthMs * FRAMES_PER_MS;
    if (first < voiceEnd[voice]) throw new RangeError('Overlapping six-four voice');
    voiceEnd[voice] = first + length;
    const hz = 440 * 2 ** ((midi - 69) / 12);
    const level = VOICE_LEVELS[voice];
    // Original additive timbre with slot-local phase; equal voicings at the
    // same relative slot produce bit-identical files, independent of route.
    for (let i = 0; i < length; i++) {
      const angle = 2 * Math.PI * hz * i / SIX_FOUR_RATE;
      const envelope = Math.min(1, i / ATTACK_FRAMES, (length - 1 - i) / RELEASE_FRAMES);
      summed[first + i] += envelope * level *
        (.80 * Math.sin(angle) + .17 * Math.sin(2 * angle) + .03 * Math.sin(3 * angle));
    }
  }
  return Float32Array.from(summed);
}

export function playSixFour(context, plan, {
  when = context.currentTime, gain = 1, destination = context.destination,
} = {}) {
  if (!Number.isFinite(when) || when < 0 || !Number.isFinite(gain) || gain < 0 || gain > 1) {
    throw new RangeError('Invalid six-four playback settings');
  }
  const pcm = renderSixFourPCM(plan);
  const output = context.createBuffer(1, pcm.length, SIX_FOUR_RATE);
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
