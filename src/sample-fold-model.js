// Original zero-phase single-tone examples, with an idealized clock. Neither
// the clock nor the folded monitor is the browser's audio device/sample rate.
function defineCase(id, title, goal, inputHz, baseClockHz, frequencyChoices, clockChoices) {
  return Object.freeze({
    id, title, goal, inputHz, baseClockHz,
    frequencyChoices: Object.freeze(frequencyChoices),
    clockChoices: Object.freeze(clockChoices),
  });
}

export const SAMPLE_FOLD_CASES = Object.freeze({
  guide: defineCase(
    'guide', '1000 Hz 采样门',
    '先找出与原信号在当前采样时刻给出同一串读数的低频，再为原信号选一只留出带宽余量的时钟。',
    700, 1000, [300, 500, 700], [1100, 1400, 1800],
  ),
  transfer: defineCase(
    'transfer', '1200 Hz 采样门',
    '读取新信号的离散样本，写出其基带折返频率；另选采样时钟，不把正好落在带边当作无歧义。',
    950, 1200, [250, 600, 950], [1500, 1900, 2400],
  ),
});

export const SAMPLE_FOLD_AUDIO = Object.freeze({durationMs: 500, rampMs: 15, gain: 0.18});

function findCase(caseId) {
  return typeof caseId === 'string' && Object.hasOwn(SAMPLE_FOLD_CASES, caseId)
    ? SAMPLE_FOLD_CASES[caseId] : null;
}

function readCase(caseId) {
  const item = findCase(caseId);
  if (!item) throw new RangeError('Unknown sample-fold case');
  return item;
}

export function createSampleFoldDraft() {
  return {frequencyHz: null, clockHz: null};
}

// Fold to the nonnegative representative in [0, clockHz/2]. It is the
// frequency of an equivalent *zero-phase cosine*, not a phase-preserving
// recovery rule for arbitrary sinusoids.
export function foldSampleFrequency(frequencyHz, clockHz) {
  if (!Number.isSafeInteger(frequencyHz) || frequencyHz < 0 ||
      !Number.isSafeInteger(clockHz) || clockHz <= 0) {
    throw new RangeError('Folding requires integer hertz and a positive sampling clock');
  }
  const residue = frequencyHz % clockHz;
  return residue === 0 ? 0 : Math.min(residue, clockHz - residue);
}

export function gradeSampleFold(caseId, draft) {
  const item = findCase(caseId);
  if (!item || !draft || typeof draft !== 'object' || Array.isArray(draft)) {
    return {frequency: false, clock: false, passed: false};
  }
  const frequencyHz = Object.hasOwn(draft, 'frequencyHz') ? draft.frequencyHz : null;
  const clockHz = Object.hasOwn(draft, 'clockHz') ? draft.clockHz : null;
  const frequency = item.frequencyChoices.includes(frequencyHz) &&
    frequencyHz === foldSampleFrequency(item.inputHz, item.baseClockHz);
  // A known cosine can retain alternating values at equality, but this is
  // not enough to distinguish unknown quadrature phase at that frequency.
  const clock = item.clockChoices.includes(clockHz) && clockHz > 2 * item.inputHz;
  return {frequency, clock, passed: frequency && clock};
}

export function getSampleFoldSamples(caseId, clockHz, toneHz, count = 9) {
  const item = readCase(caseId);
  if (clockHz !== item.baseClockHz && !item.clockChoices.includes(clockHz)) {
    throw new RangeError('Sampling clock is not in this case');
  }
  if (!item.frequencyChoices.includes(toneHz) || !Number.isInteger(count) || count < 1 || count > 64) {
    throw new RangeError('Unknown sample tone or count outside 1..64');
  }

  return Array.from({length: count}, (_, index) => {
    const timeMs = 1000 * index / clockHz;
    const cycles = (index * toneHz % clockHz) / clockHz;
    const sample = Math.cos(2 * Math.PI * cycles);
    // Quarter cycles are mathematically zero; avoid displaying −0.000 when
    // two equivalent sequences reach them from opposite sides of a cycle.
    const value = cycles === 0.25 || cycles === 0.75 ? 0 : sample;
    return {index, timeMs, value};
  });
}

export function getSampleFoldMonitorHz(caseId, kind, clockHz) {
  const item = readCase(caseId);
  if (kind === 'source') return item.inputHz;
  if (kind === 'base') return foldSampleFrequency(item.inputHz, item.baseClockHz);
  if (kind === 'proposed' && item.clockChoices.includes(clockHz)) {
    return foldSampleFrequency(item.inputHz, clockHz);
  }
  throw new RangeError('Unknown sample monitor or clock');
}

// The app synthesizes the indicated cosine directly at the playback
// context rate. This is an audible illustration of the alias representative,
// not actual undersampling, interpolation or a model of a converter.
export function renderSampleFold(context, caseId, kind, clockHz) {
  const frequency = getSampleFoldMonitorHz(caseId, kind, clockHz);
  const rate = context?.sampleRate;
  if (!Number.isFinite(rate) || rate < 8000 || rate > 384000) {
    throw new RangeError('Unsupported audio context rate');
  }
  const {durationMs, rampMs, gain} = SAMPLE_FOLD_AUDIO;
  const frames = Math.round(rate * durationMs / 1000);
  const ramp = Math.max(1, Math.round(rate * rampMs / 1000));
  const buffer = context.createBuffer(1, frames, rate);
  const pcm = buffer.getChannelData(0);
  const omega = 2 * Math.PI * frequency / rate;
  for (let sample = 0; sample < frames; sample++) {
    const envelope = Math.min(1, sample / ramp, (frames - 1 - sample) / ramp);
    pcm[sample] = envelope === 0 ? 0 : gain * envelope * Math.cos(omega * sample);
  }
  return buffer;
}
