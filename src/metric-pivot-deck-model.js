// Two original clock-handoff examples. Printed note values and played times
// remain separate: the same seam onset does not prove two pulses have equal duration.
export const SAMPLE_RATE = 48000;
export const PULSE_FRAMES = 2400;
export const TAIL_FRAMES = 4000;
export const FRAMES_PER_MINUTE = SAMPLE_RATE * 60;
export const SOURCES = Object.freeze({
  course: 'https://music.arts.uci.edu/dobrian/Music150-F11/documents/RhythmAndMeter.pdf#page=3',
  study: 'https://www.esm.rochester.edu/integral/wp-content/uploads/2019/06/INTEGRAL_10_uno.pdf#page=6',
});
export const PIVOTS = Object.freeze(Object.fromEntries([
  ['quarter', '四分音符', 1, 1],
  ['triplet-quarter', '四分三连音的一音', 2, 3],
  ['dotted-quarter', '附点四分音符', 3, 2],
].map(([id, label, numerator, denominator]) => [id, Object.freeze({ id, label, numerator, denominator })])));
export const CASES = Object.freeze({
  guide: Object.freeze({ id: 'guide', oldBpm: 90, bpms: Object.freeze([60, 90, 135]), seamFrame: 96000, totalFrames: 244000 }),
  transfer: Object.freeze({ id: 'transfer', oldBpm: 144, bpms: Object.freeze([96, 144, 216]), seamFrame: 120000, totalFrames: 214000 }),
});

const witness = Object.freeze({ guide: 'triplet-quarter', transfer: 'dotted-quarter' });
const tone = Object.freeze({
  old: Object.freeze({ frequency: 210, amplitude: .11 }),
  pivot: Object.freeze({ frequency: 540, amplitude: .15 }),
  new: Object.freeze({ frequency: 770, amplitude: .14 }),
});
const objectCase = id => typeof id === 'string' && Object.hasOwn(CASES, id) ? CASES[id] : null;
const objectPivot = id => typeof id === 'string' && Object.hasOwn(PIVOTS, id) ? PIVOTS[id] : null;
const drafts = new WeakMap();
const plans = new WeakSet();

function lock(id, draft) {
  drafts.set(draft, id);
  return Object.freeze(draft);
}

export function makeDraft(id) {
  return objectCase(id) ? lock(id, { pivot: null, bpm: null }) : null;
}

function revise(draft, field, value, valid) {
  const id = drafts.get(draft);
  if (!id) return null;
  if (!valid(CASES[id], value) || draft[field] === value) return draft;
  return lock(id, { ...draft, [field]: value });
}

export function setPivot(draft, value) {
  return revise(draft, 'pivot', value, (_, key) => key === null || Boolean(objectPivot(key)));
}

export function setBpm(draft, value) {
  return revise(draft, 'bpm', value, (item, bpm) => bpm === null || item.bpms.includes(bpm));
}

export function oldValueFrames(id, pivotId) {
  const item = objectCase(id), p = objectPivot(pivotId);
  return item && p ? (FRAMES_PER_MINUTE * p.numerator) / (item.oldBpm * p.denominator) : null;
}

export function describeDraft(id, draft) {
  if (!objectCase(id) || drafts.get(draft) !== id) return null;
  return Object.freeze({
    pivotFrames: oldValueFrames(id, draft.pivot),
    quarterFrames: draft.bpm === null ? null : FRAMES_PER_MINUTE / draft.bpm,
  });
}

export function gradeDraft(id, draft) {
  const item = objectCase(id);
  if (!item || drafts.get(draft) !== id) return null;
  const targetPivot = PIVOTS[witness[id]];
  const pivot = draft.pivot === targetPivot.id;
  // B' * N / D == B. Compare exact integers instead of rounded sample spacings.
  const bpm = draft.bpm !== null && draft.bpm * targetPivot.numerator === item.oldBpm * targetPivot.denominator;
  return Object.freeze({ pivot, bpm, passed: pivot && bpm });
}

function event(rail, frame) {
  const { frequency, amplitude } = tone[rail];
  return Object.freeze({ rail, frame, frequency, amplitude, frames: PULSE_FRAMES });
}

export function makePreview(id, draft, { kind = 'draft' } = {}) {
  const item = objectCase(id);
  if (!item || drafts.get(draft) !== id || (kind !== 'draft' && kind !== 'source')) return null;
  if (kind === 'draft' && (draft.pivot === null || draft.bpm === null)) return null;
  const pivot = kind === 'source' ? witness[id] : draft.pivot;
  const bpm = kind === 'source' ? null : draft.bpm;
  const { seamFrame } = item;
  const { numerator, denominator } = PIVOTS[pivot];
  const events = [];
  for (let beat = 0, frame = 0; frame < seamFrame; frame = Math.round(++beat * FRAMES_PER_MINUTE / item.oldBpm))
    events.push(event('old', frame));
  // Round each exact rational distance from the seam only once. Three
  // rounded single periods would drift by a sample at 135 BPM.
  for (let count = 2; count >= 0; count--)
    events.push(event('pivot', seamFrame - Math.round(count * FRAMES_PER_MINUTE * numerator / (item.oldBpm * denominator))));
  if (bpm !== null) {
    for (let count = 0; count <= 3; count++)
      events.push(event('new', seamFrame + Math.round(count * FRAMES_PER_MINUTE / bpm)));
  }
  events.sort((a, b) => a.frame - b.frame);
  const totalFrames = events.at(-1).frame + TAIL_FRAMES;
  const plan = Object.freeze({
    caseId: id, kind, pivot, bpm, sampleRate: SAMPLE_RATE, totalFrames, seamFrame, events: Object.freeze(events),
  });
  plans.add(plan);
  return plan;
}

export function isMetricPivotPlan(plan) {
  return plans.has(plan);
}
