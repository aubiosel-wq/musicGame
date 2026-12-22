// Simultaneous masking: a controlled variation of frequency spacing, not
// audiometry, not a universal critical-band width, and not a hearing score.
// Conceptual reference: Penn ESE 150 Lab 05, Frequency Masking and Critical
// Bands (§2). The two synthetic comparisons do not reuse its stimuli.
const TAU = 2 * Math.PI;
export const MASKING_SAMPLE_RATE = 48_000;
const FRAME_COUNT = MASKING_SAMPLE_RATE; // Exactly one second.
const TARGET_PEAK = .018;
const MASKER_COMPONENT_PEAK = .014;
const MASKER_OFFSETS = Object.freeze([-44, -36, -28, -20, -12, -4, 4, 12, 20, 28, 36, 44]);

export const MASKING_CASES = Object.freeze([
  Object.freeze({ id: 'guide', targetHz: 960, nearHz: 960, farHz: 1560 }),
  Object.freeze({ id: 'transfer', targetHz: 1320, nearHz: 1320, farHz: 680 }),
]);

export const MASKING_OPTIONS = Object.freeze({
  band: Object.freeze(['near', 'far', 'off']),
  maskerLevel: Object.freeze(['reference', 'lower']),
  targetLevel: Object.freeze(['reference', 'raise']),
  claim: Object.freeze(['design', 'erased', 'threshold']),
});

const audioKeys = Object.freeze(['band', 'maskerLevel', 'targetLevel']);
const draftKeys = Object.freeze([...audioKeys, 'claim']);
const reference = Object.freeze({ band: 'near', maskerLevel: 'reference', targetLevel: 'reference' });
const modes = Object.freeze(['reference', 'candidate', 'target-only', 'masker-only']);
const noCredit = Object.freeze({ passed: false, band: false, maskerLevel: false, targetLevel: false, claim: false });
const issuedPlans = new WeakSet();

export function createMaskingDraft() {
  return { band: null, maskerLevel: null, targetLevel: null, claim: null };
}

function getCase(caseId) {
  return MASKING_CASES.find(item => item.id === caseId);
}

// Accept only plain own data for the fields used, with no implicit defaults
// in candidate audio or grade. An audio preview does not need a claim.
function readSelection(draft, required, allowEmpty) {
  if (draft === null || typeof draft !== 'object' ||
      ![null, Object.prototype].includes(Object.getPrototypeOf(draft))) return null;
  const keys = Reflect.ownKeys(draft);
  if (keys.some(key => !draftKeys.includes(key)) || required.some(key => !keys.includes(key))) return null;
  const values = Object.create(null);
  for (const key of keys) {
    // Inspect the descriptor rather than accepting accessor values.
    const descriptor = Object.getOwnPropertyDescriptor(draft, key);
    if (!descriptor || !Object.hasOwn(descriptor, 'value')) return null;
    const value = descriptor.value;
    if (!MASKING_OPTIONS[key].includes(value) && !(value === null && (key === 'claim' || allowEmpty))) return null;
    values[key] = value;
  }
  return values;
}

export function gradeMaskingDraft(caseId, draft) {
  if (!getCase(caseId)) return noCredit;
  const selection = readSelection(draft, draftKeys, true);
  if (!selection) return noCredit;
  const band = selection.band === 'far';
  const maskerLevel = selection.maskerLevel === 'reference';
  const targetLevel = selection.targetLevel === 'reference';
  const claim = selection.claim === 'design';
  return Object.freeze({ passed: band && maskerLevel && targetLevel && claim, band, maskerLevel, targetLevel, claim });
}

export function buildMaskingPlan(caseId, mode = 'reference', draft) {
  const experiment = getCase(caseId);
  if (!experiment || !modes.includes(mode)) throw new RangeError('Unknown masking case or preview mode');
  const isIsolation = mode === 'target-only' || mode === 'masker-only';
  const selection = mode === 'reference' || (isIsolation && draft === undefined)
    ? reference : readSelection(draft, audioKeys, false);
  if (!selection) throw new TypeError('Complete the three masking audio controls before previewing');

  const hasTarget = mode !== 'masker-only';
  const hasMasker = mode !== 'target-only' && selection.band !== 'off';
  const targetPeak = hasTarget ? TARGET_PEAK * (selection.targetLevel === 'raise' ? 3 : 1) : 0;
  const maskerCenterHz = hasMasker ? (selection.band === 'far' ? experiment.farHz : experiment.nearHz) : null;
  const maskerPeak = hasMasker ? MASKER_COMPONENT_PEAK * (selection.maskerLevel === 'lower' ? .25 : 1) : 0;
  const components = [];
  if (hasTarget) components.push(Object.freeze({ role: 'target', hz: experiment.targetHz, peak: targetPeak, phaseRad: 0 }));
  if (hasMasker) {
    for (const [i, offset] of MASKER_OFFSETS.entries()) {
      const phaseRad = TAU * ((i * i * 5 + 3 * i + 1) % 29) / 29;
      components.push(Object.freeze({ role: 'masker', hz: maskerCenterHz + offset, peak: maskerPeak, phaseRad }));
    }
  }
  // With a one-second periodic Hann, w^2 has Fourier support only at
  // 0, +/-1, +/-2 Hz. All authored sine frequencies are whole-Hz and more
  // than 2 Hz apart, including the target in the near mix. Cross terms sum
  // to zero, so a phase-stable shift preserves digital masker mean square.
  // Neither this measure nor the peak bound is calibrated acoustic SPL.
  const plan = Object.freeze({
    caseId, mode, sampleRate: MASKING_SAMPLE_RATE, durationFrames: FRAME_COUNT,
    targetHz: experiment.targetHz, targetPeak, maskerCenterHz, maskerPeak,
    targetMeanSquare: targetPeak ** 2 * 3 / 16,
    maskerMeanSquare: MASKER_OFFSETS.length * maskerPeak ** 2 * 3 / 16,
    peakBound: targetPeak + MASKER_OFFSETS.length * maskerPeak,
    components: Object.freeze(components),
  });
  issuedPlans.add(plan);
  return plan;
}

export function renderMaskingPcm(plan) {
  if (!issuedPlans.has(plan)) throw new TypeError('Render a plan created by buildMaskingPlan');
  const pcm = new Float32Array(plan.durationFrames);
  const components = plan.components.map(({ hz, peak, phaseRad }) => ({
    radiansPerSample: TAU * hz / plan.sampleRate, peak, phaseRad,
  }));
  for (let n = 0; n < pcm.length; n++) {
    let sum = 0;
    for (const { radiansPerSample, peak, phaseRad } of components) {
      sum += peak * Math.sin(radiansPerSample * n + phaseRad);
    }
    pcm[n] = sum * ((1 - Math.cos(TAU * n / pcm.length)) / 2);
  }
  return pcm;
}
