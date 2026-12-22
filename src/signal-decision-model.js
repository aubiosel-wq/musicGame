// Authored decision examples, not empirical signal-detection data.
// Same ledger within each case: change only the inclusive reporting criterion.
export const SIGNAL_DECISION_THRESHOLDS = Object.freeze([1, 2, 3, 4]);
export const SIGNAL_DECISION_CLAIMS = Object.freeze(['criterion', 'sensitivity', 'accuracy']);

function defineCase(id, marker, missCost, falseAlarmCost, orderedLevels) {
  // Sign fixes ground truth; magnitude fixes the authored evidence level.
  // Store the interspersed sequence explicitly: no per-load shuffle or RNG.
  const tickets = Object.freeze(orderedLevels.map((signedLevel, i) => Object.freeze({
    id: marker + String(i + 1).padStart(2, '0'),
    level: Math.abs(signedLevel),
    present: signedLevel > 0,
  })));
  return Object.freeze({ id, tickets, missCost, falseAlarmCost });
}

export const SIGNAL_DECISION_CASES = Object.freeze([
  defineCase('guide', 'G', 2, 1, [
    3, 3, 3, -3, 1, 3, -1, -1, -3, -1,
    -1, -3, 2, -2, 3, 2, 3, 2, -1, 3,
    -1, -1, 3, 3, -1, -2, -1, -1, 1, 3,
    -2, 2, 1, -2, -1, -1, 3, 1, -3, 3,
  ]),
  defineCase('transfer', 'T', 1, 3, [
    3, 3, -1, 3, -2, 3, -1, -1, 2, -1,
    3, 2, 3, -1, -1, 3, -1, 1, -1, 2,
    -2, 3, -2, 3, -3, -1, -3, -1, 3, -1,
    3, 3, -1, -1, 3, 2, 1, 2, -2, -2,
  ]),
]);

function evaluate(study, threshold) {
  const counts = { hit: 0, miss: 0, falseAlarm: 0, correctRejection: 0 };
  const decisions = study.tickets.map(ticket => {
    const yes = ticket.level >= threshold;
    const outcome = ticket.present ? (yes ? 'hit' : 'miss') : (yes ? 'falseAlarm' : 'correctRejection');
    counts[outcome]++;
    return Object.freeze({ ticket, yes, outcome });
  });
  return Object.freeze({
    caseId: study.id,
    threshold,
    tickets: study.tickets,
    decisions: Object.freeze(decisions),
    counts: Object.freeze(counts),
    correct: counts.hit + counts.correctRejection,
    total: study.tickets.length,
    cost: counts.miss * study.missCost + counts.falseAlarm * study.falseAlarmCost,
  });
}

const tables = new Map(SIGNAL_DECISION_CASES.map(study => [
  study.id,
  new Map(SIGNAL_DECISION_THRESHOLDS.map(threshold => [threshold, evaluate(study, threshold)])),
]));

// 1 reports all tickets yes; 4 reports all tickets no. Unknown inputs never
// coerce to a policy (an empty form value, for example, is not a threshold).
export function evaluateSignalDecision(caseId, threshold) {
  return tables.get(caseId)?.get(threshold) ?? null;
}

const NO_CREDIT = Object.freeze({ policy: false, cost: false, claim: false, passed: false });

function ownValue(draft, key) {
  const descriptor = Object.getOwnPropertyDescriptor(draft, key);
  return descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined;
}

export function gradeSignalDecision(caseId, draft) {
  const table = tables.get(caseId);
  if (!table || draft === null || typeof draft !== 'object' ||
      ![null, Object.prototype].includes(Object.getPrototypeOf(draft))) return NO_CREDIT;
  const evaluation = table.get(ownValue(draft, 'threshold'));
  const reportedCost = ownValue(draft, 'cost');
  const claim = ownValue(draft, 'claim') === 'criterion';
  // A lower cost is compared with all admissible policies, not inferred from
  // higher accuracy or fewer errors in one category. A tie is not a unique
  // choice; the authored cases each have exactly one strict minimum.
  const policy = Boolean(evaluation) &&
    [...table.values()].every(other => other === evaluation || evaluation.cost < other.cost);
  const cost = Boolean(evaluation) && Number.isSafeInteger(reportedCost) && reportedCost === evaluation.cost;
  return Object.freeze({ policy, cost, claim, passed: policy && cost && claim });
}
