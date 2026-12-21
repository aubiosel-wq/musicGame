// Sparse, causal, mono linear convolution for two original listening cases.
// Each event carries a copy of the same authored short waveform. Addition is
// signed: zero net gain at one time need not mean zero paths arrived there.
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

const predictions = freeze([-1, -.5, -.25, 0, .25, .5, .75, 1, 1.25, 1.5]);
export const TICK_MS = 32;
export const CASES = freeze({
  guide: {
    id: 'guide', title: '导引工单 · 同向叠加',
    brief: '还原两个反射的延迟，并预测标记采样点上两条到达路径叠加后的系数。',
    input: [{ id: 'p1', at: 80, gain: 1 }, { id: 'p2', at: 200, gain: .5 }],
    reflections: [{ id: 'r1', gain: .5, choices: [90, 120, 150] },
      { id: 'r2', gain: .25, choices: [240, 300, 360] }],
    collisionAt: 200, predictions, durationMs: 660,
  },
  transfer: {
    id: 'transfer', title: '迁移工单 · 极性与到达',
    brief: '第二个源脉冲反转了极性。重建两条反射；同一时点的到达项可能相互抵销。',
    input: [{ id: 'p1', at: 90, gain: 1 }, { id: 'p2', at: 250, gain: -.5 }],
    reflections: [{ id: 'r1', gain: .5, choices: [130, 160, 190] },
      { id: 'r2', gain: -.25, choices: [220, 270, 320] }],
    collisionAt: 250, predictions, durationMs: 700,
  },
});
const expected = freeze({
  guide: { r1: 120, r2: 300 },
  transfer: { r1: 160, r2: 270 },
});
const direct = freeze({ id: 'direct', delay: 0, gain: 1 });
const authored = new WeakSet();
const getCase = id => typeof id === 'string' && Object.hasOwn(CASES, id) ? CASES[id] : null;

function immutableDraft(draft) {
  Object.freeze(draft);
  authored.add(draft);
  return draft;
}
const validDraft = (id, draft) => authored.has(draft) && draft.caseId === id;

export function makeDraft(id) {
  return getCase(id) ? immutableDraft({ caseId: id, r1: null, r2: null, prediction: null }) : null;
}
export function setDelay(id, draft, reflection, delay) {
  if (!validDraft(id, draft)) return null;
  const item = CASES[id].reflections.find(tap => tap.id === reflection);
  if (!item || (delay !== null && !item.choices.includes(delay)) || draft[reflection] === delay) return draft;
  return immutableDraft({ ...draft, [reflection]: delay });
}
export function setPrediction(id, draft, value) {
  if (!validDraft(id, draft)) return null;
  if ((value !== null && !predictions.includes(value)) || draft.prediction === value) return draft;
  return immutableDraft({ ...draft, prediction: value });
}

function tapsFor(item, delays) {
  return [direct, ...item.reflections
    .filter(tap => delays[tap.id] !== null)
    .map(tap => ({ id: tap.id, delay: delays[tap.id], gain: tap.gain }))];
}

function trace(input, taps) {
  const grouped = new Map();
  for (const source of input) {
    for (const tap of taps) {
      const at = source.at + tap.delay;
      const gain = source.gain * tap.gain;
      const part = { source: source.id, tap: tap.id, sourceAt: source.at, delay: tap.delay,
        sourceGain: source.gain, tapGain: tap.gain, gain };
      if (grouped.has(at)) {
        const bucket = grouped.get(at);
        bucket.parts.push(part);
        bucket.gain += gain;
      } else {
        grouped.set(at, { at, gain, parts: [part] });
      }
    }
  }
  return freeze([...grouped.values()].sort((x, y) => x.at - y.at));
}

export function traceDraft(id, draft) {
  if (!validDraft(id, draft)) return null;
  const item = CASES[id];
  return trace(item.input, tapsFor(item, draft));
}

export function gradeDraft(id, draft) {
  if (!validDraft(id, draft)) return null;
  const item = CASES[id];
  const expectedArrivals = trace(item.input, tapsFor(item, expected[id]));
  const expectedGain = expectedArrivals.find(bucket => bucket.at === item.collisionAt).gain;
  const current = traceDraft(id, draft).find(bucket => bucket.at === item.collisionAt);
  const completeDelays = draft.r1 !== null && draft.r2 !== null;
  const ready = completeDelays && draft.prediction !== null;
  const r1Match = draft.r1 === expected[id].r1;
  const r2Match = draft.r2 === expected[id].r2;
  const predictionMatch = draft.prediction === expectedGain;
  return freeze({ ready, pass: ready && r1Match && r2Match && predictionMatch,
    completeDelays, r1Match, r2Match, predictionMatch,
    draftCollisionGain: current?.gain ?? null, draftPartsCount: current?.parts.length ?? 0 });
}

export function makePreview(id, draft, options) {
  const item = getCase(id);
  const kind = options?.kind;
  if (!item) return null;
  let input = item.input, taps;
  if (kind === 'dry') {
    taps = [direct];
  } else if (kind === 'room' || kind === 'witness') {
    if (kind === 'room') input = input.slice(0, 1);
    taps = tapsFor(item, expected[id]);
  } else if (kind === 'foil') {
    // Shift both taps while preserving the number, signs and gains of paths.
    taps = tapsFor(item, Object.fromEntries(item.reflections.map(tap => [tap.id, tap.choices[0]])));
  } else if (kind === 'draft') {
    if (!validDraft(id, draft) || draft.r1 === null || draft.r2 === null) return null;
    taps = tapsFor(item, draft);
  } else {
    return null;
  }
  return freeze({ caseId: id, kind, durationMs: item.durationMs, arrivals: trace(input, taps) });
}
