// Two original, fixed workshop scores, not a universal prescription for fermatas.
const RATE = 48000;
const EDGE = 96;
const AMPLITUDE = 0.16;
const FIELDS = Object.freeze(['cut', 'prep', 'entry']);

const work = (id, label, slotFrames, end, pitches, brief) => Object.freeze({
  id, label, slotFrames, end, pitches: Object.freeze(pitches), brief
});
export const CASES = Object.freeze([
  work('guide', '短息接棒 · 引导', 7200, 9, [60, 67],
    '首音原写两格，在延长号下再维持一格。截音后留足两格静默，再开始第二段。新起奏前一格给无声的预备。'),
  work('transfer', '深息转场 · 迁移', 5760, 10, [62, 69],
    '首音原写一格，在延长号下再维持一格。截音后留足四格静默，再开始第二段。新起奏前一格给无声的预备。')
]);

const ANSWERS = Object.freeze({
  guide: Object.freeze({cut: 3, prep: 4, entry: 5}),
  transfer: Object.freeze({cut: 2, prep: 5, entry: 6})
});
const NOT_GRADED = Object.freeze({
  pass: false, checks: Object.freeze({cut: false, prep: false, entry: false})
});

function ownValues(record, keys) {
  if (!record || typeof record !== 'object' || Array.isArray(record) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(record)) ||
      Reflect.ownKeys(record).length !== keys.length) return null;
  const descriptors = keys.map(key => Object.getOwnPropertyDescriptor(record, key));
  if (!descriptors.every(item => item && Object.hasOwn(item, 'value'))) return null;
  return descriptors.map(item => item.value);
}

export function gradeFermata(caseId, draft) {
  if (!CASES.some(c => c.id === caseId)) return NOT_GRADED;
  const values = ownValues(draft, FIELDS);
  if (!values) return NOT_GRADED;
  const [cut, prep, entry] = values;
  const score = ANSWERS[caseId];
  // Compare against each independently agreed mark. An isolated correct mark
  // cannot make a contradictory or partially filled order acceptable.
  const checks = Object.freeze({
    cut: cut === score.cut, prep: prep === score.prep, entry: entry === score.entry
  });
  return Object.freeze({pass: checks.cut && checks.prep && checks.entry, checks});
}

const event = (startFrame, endFrame, midi) => Object.freeze({startFrame, endFrame, midi});
export function makeFermataPlan(caseId, draft) {
  const selected = CASES.find(c => c.id === caseId);
  const values = selected && ownValues(draft, FIELDS);
  if (!values || !values.every(Number.isInteger)) return null;
  const [cut, prep, entry] = values;
  if (!(0 < cut && cut < prep && prep < entry && entry < selected.end)) return null;
  const {end, slotFrames, pitches} = selected;
  // Preparation is a visible/conceptual mark, never an audible cue.
  return Object.freeze({
    rate: RATE, frames: end * slotFrames, events: Object.freeze([
      event(0, cut * slotFrames, pitches[0]),
      event(entry * slotFrames, end * slotFrames, pitches[1])
    ])
  });
}

const FRAME_KEYS = Object.freeze(['startFrame','endFrame','midi']);

/**
 * Render to a fresh mono Float32Array. Reject foreign frames/events rather than
 * allocating unchecked buffer sizes or rendering a malformed timing plan.
 * A 96-frame edge envelope keeps the onset/offset at zero without extending
 * either event into the pause. This is synthetic feedback, not a recording.
 */
export function renderFermataPcm(plan) {
  const shape = ownValues(plan, ['rate','frames','events']);
  if (!shape) return null;
  const [rate, frames, events] = shape;
  const c = CASES.find(meta => meta.end * meta.slotFrames === frames);
  if (rate !== RATE || !c || !Array.isArray(events) || events.length !== 2) return null;
  const first = Object.getOwnPropertyDescriptor(events, '0');
  const second = Object.getOwnPropertyDescriptor(events, '1');
  if (!first || !second || !Object.hasOwn(first,'value') || !Object.hasOwn(second,'value')) return null;
  const a = ownValues(first.value, FRAME_KEYS);
  const b = ownValues(second.value, FRAME_KEYS);
  if (!a || !b) return null;
  const [aStart, aEnd, aMidi] = a;
  const [bStart, bEnd, bMidi] = b;
  const expected = c.pitches;
  if (aStart !== 0 || bEnd !== frames || aMidi !== expected[0] || bMidi !== expected[1] ||
      !Number.isInteger(aEnd) || !Number.isInteger(bStart) ||
      aEnd < c.slotFrames || aEnd % c.slotFrames || bStart % c.slotFrames ||
      bStart - aEnd < c.slotFrames * 2 || bStart >= frames) return null;

  const pcm = new Float32Array(frames);
  for (const [startFrame, endFrame, midi] of [a, b]) {
    const length = endFrame - startFrame;
    const hz = 440 * 2 ** ((midi - 69) / 12);
    for (let i = 1; i < length - 1; i++) {
      const envelope = Math.min(1, i / EDGE, (length - 1 - i) / EDGE);
      pcm[startFrame + i] = AMPLITUDE * Math.sin(2 * Math.PI * hz * i / RATE) * envelope;
    }
  }
  return pcm;
}
