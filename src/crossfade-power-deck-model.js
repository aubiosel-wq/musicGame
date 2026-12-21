// Two authored, equal-power-input examples, not loudness or DAW calibration.
export const SAMPLE_RATE = 48000;
export const TOTAL_FRAMES = 57600;
export const EDGE_FRAMES = 1200;
export const AUDIT_WINDOWS = Object.freeze([
  Object.freeze([4800, 9600]), Object.freeze([26400, 31200]), Object.freeze([48000, 52800]),
]);
export const CURVES = Object.freeze(['linear', 'equal-power']);
export const PREDICTIONS = Object.freeze(['dip', 'level', 'bump']);
export const SOURCES = Object.freeze({
  design: 'https://www.dafx.de/paper-archive/2016/dafxpapers/16-DAFx-16_paper_07-PN.pdf#page=2',
});
export const CASES = Object.freeze({
  guide: Object.freeze({ id: 'guide', frequency: 240, relation: 'in-phase' }),
  transfer: Object.freeze({ id: 'transfer', frequency: 320, relation: 'quadrature' }),
});

const answers = {
  guide: { curve: 'linear', prediction: 'bump' },
  transfer: { curve: 'equal-power', prediction: 'level' },
};
const owner = new WeakMap();
const getCase = id => typeof id === 'string' && Object.hasOwn(CASES, id) ? CASES[id] : null;
function lock(id, draft) {
  owner.set(draft, id);
  return Object.freeze(draft);
}

export function makeDraft(id) {
  return getCase(id) ? lock(id, { curve: null, prediction: null }) : null;
}

function revise(draft, field, value, allowed) {
  const id = owner.get(draft);
  if (!id) return null;
  if ((value !== null && !allowed.includes(value)) || draft[field] === value) return draft;
  return lock(id, { ...draft, [field]: value });
}
export function setCurve(draft, value) { return revise(draft, 'curve', value, CURVES); }
export function setPrediction(draft, value) { return revise(draft, 'prediction', value, PREDICTIONS); }

export function gradeDraft(id, draft) {
  if (!getCase(id) || owner.get(draft) !== id) return null;
  const answer = answers[id];
  const curve = draft.curve === answer.curve;
  // Always the independently specified equal-power reference, never the draft.
  const prediction = draft.prediction === answer.prediction;
  return Object.freeze({ curve, prediction, passed: curve && prediction });
}

export function makePreview(id, draft, { kind = 'draft' } = {}) {
  if (!getCase(id) || owner.get(draft) !== id) return null;
  const curve = kind === 'draft' ? draft.curve : kind;
  if (!CURVES.includes(curve) && kind !== 'dry-a' && kind !== 'dry-b') return null;
  return Object.freeze({
    caseId: id, kind, curve: CURVES.includes(curve) ? curve : null,
    sampleRate: SAMPLE_RATE, totalFrames: TOTAL_FRAMES,
  });
}

export function progressAtFrame(frame) {
  if (!Number.isInteger(frame) || frame < 0 || frame >= TOTAL_FRAMES) return null;
  if (frame <= 9600) return 0;
  if (frame < 24000) return (frame - 9600) / 28800;
  if (frame <= 33600) return .5;
  if (frame < 48000) return .5 + (frame - 33600) / 28800;
  return 1;
}

export function fadeGains(curve, progress) {
  if (!CURVES.includes(curve) || !Number.isFinite(progress) || progress < 0 || progress > 1) return null;
  if (curve === 'linear') return [1 - progress, progress];
  if (progress === 0) return [1, 0];
  if (progress === 1) return [0, 1];
  const angle = Math.PI * progress / 2;
  return [Math.cos(angle), Math.sin(angle)];
}
