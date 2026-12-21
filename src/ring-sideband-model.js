// Two original, ideal zero-centered sine signals. Linear summing and pure
// multiplication are different operations; this is not a model of hearing,
// a hardware ring modulator, or carrier-bearing amplitude modulation.
export const SAMPLE_RATE = 48000;
export const TOTAL_FRAMES = 48000;
export const EDGE_FRAMES = 2400;
// This stationary half-open window contains whole cycles of every input
// and product term in both cases (including the held-out frequencies).
export const AUDIT_WINDOW = Object.freeze([4800, 43200]);
export const LINE_AMPLITUDE = .16;
export const PATHS = Object.freeze(['add', 'multiply']);
const previewKinds = Object.freeze(['draft', 'add', 'multiply', 'dry-a', 'dry-b']);

function define(id, aHz, bHz, values) {
  const choices = Object.freeze(values);
  return Object.freeze({ id, aHz, bHz, lowerChoices: choices, upperChoices: choices });
}

export const CASES = Object.freeze({
  guide: define('guide', 320, 120, [120, 200, 320, 440]),
  transfer: define('transfer', 450, 170, [170, 280, 450, 620]),
});

const caseOwner = new WeakMap();
const issuedPreviews = new WeakSet();
const getCase = id => typeof id === 'string' && Object.hasOwn(CASES, id) ? CASES[id] : null;
function freezeDraft(item, fields) {
  caseOwner.set(fields, item);
  return Object.freeze(fields);
}

export function makeDraft(caseId) {
  const item = getCase(caseId);
  return item ? freezeDraft(item, { path: null, lowerHz: null, upperHz: null }) : null;
}

function revise(draft, field, value, choicesKey) {
  const item = caseOwner.get(draft);
  if (!item) return null;
  if ((value !== null && !(choicesKey === null ? PATHS : item[choicesKey]).includes(value)) ||
      draft[field] === value) return draft;
  return freezeDraft(item, { ...draft, [field]: value });
}
export function setPath(draft, value) { return revise(draft, 'path', value, null); }
export function setLowerHz(draft, value) { return revise(draft, 'lowerHz', value, 'lowerChoices'); }
export function setUpperHz(draft, value) { return revise(draft, 'upperHz', value, 'upperChoices'); }

export function gradeDraft(caseId, draft) {
  const item = getCase(caseId);
  if (!item || caseOwner.get(draft) !== item) return null;
  const path = draft.path === 'multiply';
  // Answer lines are properties of the requested witness, not of the patched
  // route. A mistaken patch must not erase an independently correct analysis.
  const lower = draft.lowerHz === Math.abs(item.aHz - item.bHz);
  const upper = draft.upperHz === item.aHz + item.bHz;
  return Object.freeze({ path, lower, upper, passed: path && lower && upper });
}

export function makePreview(caseId, draft, options = {}) {
  const item = getCase(caseId);
  if (!item || caseOwner.get(draft) !== item || !options || typeof options !== 'object') return null;
  const kind = options.kind === undefined ? 'draft' : options.kind;
  if (!previewKinds.includes(kind)) return null;
  const dry = kind === 'dry-a' || kind === 'dry-b';
  const path = dry ? null : kind === 'draft' ? draft.path : kind;
  if (!dry && !PATHS.includes(path)) return null;
  const plan = Object.freeze({ caseId, kind, path, sampleRate: SAMPLE_RATE, totalFrames: TOTAL_FRAMES });
  issuedPreviews.add(plan);
  return plan;
}

export function isRingSidebandPreview(plan) {
  return issuedPreviews.has(plan);
}
