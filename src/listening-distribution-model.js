// S05: two frozen sets of authored absolute onset offsets (rounded ms).
// These are numeric fixtures, not audio, measurements, or participant data.
function makeCase(id, threshold, a, b) {
  return Object.freeze({id, threshold, a:Object.freeze(a), b:Object.freeze(b)});
}

export const DISTRIBUTION_CASES = Object.freeze([
  makeCase('guide', 3, [0, 2, 2, 2, 2, 4], [0, 0, 2, 2, 4, 4]),
  makeCase('transfer', 5, [1, 4, 5, 5, 5, 10], [1, 2, 4, 5, 8, 10]),
]);

function summarize(values, threshold) {
  const total = values.reduce((sum, value) => sum + value, 0);
  // A token exactly on the threshold counts; this is not a strict exceedance.
  const count = values.filter(value => value >= threshold).length;
  return Object.freeze({total, mean:total / values.length, count});
}

const evidenceById = new Map(DISTRIBUTION_CASES.map(({id, threshold, a, b}) => [id, Object.freeze({
  a:summarize(a, threshold), b:summarize(b, threshold), threshold,
})]));

export function distributionEvidence(caseId) {
  return evidenceById.get(caseId) ?? null;
}

const comparisons = ['same', 'a', 'b'];
const allowed = {mean:comparisons, tail:comparisons, claim:['sample','population','causal']};
const fields = Object.keys(allowed);
const ungraded = Object.freeze({mean:false, tail:false, claim:false, passed:false});

// No coercion, inherited fields, extra properties, or attribute accessors.
function readDraft(draft) {
  if (!draft || typeof draft !== 'object' || Object.getPrototypeOf(draft) !== Object.prototype ||
      Reflect.ownKeys(draft).length !== fields.length) return null;
  const choices = {};
  for (const key of fields) {
    const descriptor = Object.getOwnPropertyDescriptor(draft, key);
    if (!descriptor || !Object.hasOwn(descriptor, 'value') || !allowed[key].includes(descriptor.value)) return null;
    choices[key] = descriptor.value;
  }
  return choices;
}

const compare = (a, b) => a === b ? 'same' : a > b ? 'a' : 'b';

export function gradeDistribution(caseId, draft) {
  const evidence = distributionEvidence(caseId);
  if (!evidence) return ungraded;
  const choices = readDraft(draft);
  if (!choices) return ungraded;
  const {a, b} = evidence;
  const mean = choices.mean === compare(a.mean, b.mean);
  const tail = choices.tail === compare(a.count, b.count);
  // Describing observed counts does not generalize to a population or establish
  // a training effect. There are no real participants in these exercises.
  const claim = choices.claim === 'sample';
  return Object.freeze({mean, tail, claim, passed:mean && tail && claim});
}
