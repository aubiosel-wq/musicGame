// Fixed synthetic records, not an audio device or a signal estimator. The
// calibration source is a separate on-bin tone; it never edits the record.
const TAU = 2 * Math.PI;
const tone = (bin, amp) => Object.freeze({bin, amp});
const sampleCase = (id, n, rate, signal, calibration, probe) => Object.freeze({
  id, n, rate, signal: Object.freeze(signal), calibration, probe: Object.freeze(probe),
});

export const WINDOW_CASES = Object.freeze([
  sampleCase('guide', 64, 1024, [tone(8.5, .5)], tone(8, .5), [4, 13]),
  sampleCase('transfer', 96, 1536, [tone(13, .5), tone(15, .5)], tone(13, .5), [13, 14, 15]),
]);

const byId = new Map(WINDOW_CASES.map(entry => [entry.id, entry]));
const choices = {
  shape: ['rect', 'hann'],
  scale: ['raw', 'coherent'],
  claim: ['one-offgrid', 'two-aligned', 'extra-tones'],
};
const fields = Object.keys(choices);
const answers = {
  guide: {shape: 'hann', scale: 'coherent', claim: 'one-offgrid'},
  transfer: {shape: 'rect', scale: 'coherent', claim: 'two-aligned'},
};
const noGrade = Object.freeze({shape: false, scale: false, claim: false, passed: false});

export function analyzeWindow(id, shape, scale, source = 'signal') {
  const entry = byId.get(id);
  if (!entry || !choices.shape.includes(shape) || !choices.scale.includes(scale) ||
      (source !== 'signal' && source !== 'calibration')) return null;
  const {n, rate} = entry;
  const tones = source === 'signal' ? entry.signal : [entry.calibration];
  const samples = new Float64Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const phase = TAU * i / n;
    // Periodic Hann uses n in the cosine; unlike a symmetric n-1 taper,
    // the final sample is not the duplicated null at the first endpoint.
    const weight = shape === 'rect' ? 1 : .5 - .5 * Math.cos(phase);
    sum += weight;
    samples[i] = weight * tones.reduce((x, t) => x + t.amp * Math.cos(t.bin * phase), 0);
  }
  const divisor = scale === 'coherent' ? sum : n;
  const finalBin = n / 2;
  const bins = Array.from({length: finalBin + 1}, (_, k) => {
    let re = 0, im = 0;
    for (let i = 0; i < n; i++) {
      const phase = TAU * k * i / n;
      re += samples[i] * Math.cos(phase);
      im -= samples[i] * Math.sin(phase);
    }
    const oneSided = k === 0 || k === finalBin ? 1 : 2;
    return oneSided * Math.hypot(re, im) / divisor;
  });
  return Object.freeze({bins: Object.freeze(bins), sum, step: rate / n});
}

function readDraft(draft) {
  if (!draft || typeof draft !== 'object' || Object.getPrototypeOf(draft) !== Object.prototype ||
      Reflect.ownKeys(draft).length !== fields.length) return null;
  const values = {};
  for (const key of fields) {
    const descriptor = Object.getOwnPropertyDescriptor(draft, key);
    if (!descriptor || !Object.hasOwn(descriptor, 'value') || !choices[key].includes(descriptor.value)) return null;
    values[key] = descriptor.value;
  }
  return values;
}

export function gradeWindow(id, draft) {
  if (!byId.has(id)) return noGrade;
  const got = readDraft(draft);
  if (!got) return noGrade;
  const expected = answers[id];
  const shape = got.shape === expected.shape;
  // This field chooses the calibration rule at the separate fixed-Hann
  // reference station, even when the main observation uses a rectangle.
  const scale = got.scale === expected.scale;
  const claim = got.claim === expected.claim;
  return Object.freeze({shape, scale, claim, passed: shape && scale && claim});
}
