// These are original, silent control-path scenarios. Risk is an arbitrary
// position proxy (0–100), not sound level or an existing audio-engine input.
export const THRESHOLD_ROUTE_STATES = Object.freeze(['calm', 'tense']);
export const THRESHOLD_ROUTE_LEVELS = Object.freeze([30, 35, 40, 45, 50, 55, 60, 65, 70, 75]);

function ticket(id, label, single, risk, requiredTransitions, probes) {
  return Object.freeze({
    id, label, single, risk: Object.freeze(risk),
    requiredTransitions: Object.freeze(requiredTransitions),
    probes: Object.freeze(probes),
  });
}

export const THRESHOLD_ROUTE_CASES = Object.freeze([
  ticket('guide', '01 · 岔口往返', 50,
    [30, 48, 51, 49, 53, 48, 60, 55, 52, 47, 40, 52, 65, 54, 46, 33],
    [6, 10, 12, 15], [8, 11]),
  ticket('transfer', '02 · 峡谷回望', 60,
    [24, 57, 61, 62, 59, 72, 66, 63, 62, 53, 30, 61, 63, 74, 67, 47, 24],
    [5, 10, 13, 16], [3, 8]),
]);

const byId = new Map(THRESHOLD_ROUTE_CASES.map(m => [m.id, m]));
const [CALM, TENSE] = THRESHOLD_ROUTE_STATES;
export const emptyThresholdRouteDraft = () => ({ exitLow: null, enterHigh: null, first: null, second: null });

function lookup(caseId) {
  const brief = byId.get(caseId);
  if (!brief) throw new RangeError('Select an authored threshold-route ticket');
  return brief;
}

function transitions(states) {
  const changes = [];
  let before = CALM;
  for (let i = 0; i < states.length; i++) {
    if (states[i] !== before) changes.push(i);
    before = states[i];
  }
  return changes;
}

function fromTicket(brief) {
  let state = CALM;
  const boundaries = new Set(brief.requiredTransitions);
  return brief.risk.map((_, i) => {
    if (boundaries.has(i)) state = state === CALM ? TENSE : CALM;
    return state;
  });
}

// Every trace starts calm just before tick zero. The single-threshold baseline
// is memoryless. The retention interval (exitLow, enterHigh) retains whichever
// state the route already had: it is not a third output.
export function runThresholdRoute(caseId, draft) {
  const brief = lookup(caseId);
  const { exitLow, enterHigh } = draft ?? {};
  const single = brief.risk.map(value => value >= brief.single ? TENSE : CALM);
  const legal = THRESHOLD_ROUTE_LEVELS.includes(exitLow)
    && THRESHOLD_ROUTE_LEVELS.includes(enterHigh) && exitLow < enterHigh;
  let band = null;
  if (legal) {
    let state = CALM;
    band = brief.risk.map(value => {
      if (state === CALM && value >= enterHigh) state = TENSE;
      else if (state === TENSE && value <= exitLow) state = CALM;
      return state;
    });
  }
  return { single, band, singleTransitions: transitions(single), bandTransitions: band && transitions(band) };
}

export function gradeThresholdRoute(caseId, draft) {
  const brief = lookup(caseId);
  const observed = runThresholdRoute(caseId, draft).bandTransitions;
  const desired = brief.requiredTransitions;
  const state = fromTicket(brief);
  const [first, second] = brief.probes;
  // Judge predictions against the job ticket, not an incorrect draft's
  // accidentally different trace. In particular, two answers copied from a
  // flapping control route must never turn a bad threshold pair into a pass.
  const checks = {
    thresholds: observed !== null && observed.length === desired.length
      && observed.every((step, i) => step === desired[i]),
    first: draft?.first === state[first],
    second: draft?.second === state[second],
  };
  return { passed: Object.values(checks).every(Boolean), checks };
}
