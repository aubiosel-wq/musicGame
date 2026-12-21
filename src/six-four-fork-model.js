const chord = (...notes) => Object.freeze(notes);
const route = (id, chords) => Object.freeze({ id, label: '通道 ' + id.toUpperCase(), chords: Object.freeze(chords) });
const keyCase = (id, label, key, slotMs, routes) => Object.freeze({
  id, label, key, slotMs, routes: Object.freeze(routes),
});

const guideFirst = chord(41, 57, 65, 72);
const guideCenter = chord(43, 55, 64, 72);
const guidePassingEnd = chord(45, 53, 65, 72);
const transferFirst = chord(48, 56, 68, 75);
const transferCenter = chord(46, 58, 67, 75);
const transferPassingEnd = chord(44, 60, 68, 75);

// Original, strictly scoped four-chord examples. Within each case the two
// routes share both prefix chords and all timings. The repeated passing
// endpoint rearticulates that voicing; it is not a tied or held waveform.
export const SIX_FOUR_CASES = Object.freeze([
  keyCase('guide', '引导演练', 'C', 480, [
    route('a', [guideFirst, guideCenter, chord(43, 55, 62, 71), chord(48, 55, 64, 72)]),
    route('b', [guideFirst, guideCenter, guidePassingEnd, guidePassingEnd]),
  ]),
  keyCase('transfer', '独立换例', 'E♭', 560, [
    route('a', [transferFirst, transferCenter, transferPassingEnd, transferPassingEnd]),
    route('b', [transferFirst, transferCenter, chord(46, 58, 65, 74), chord(51, 58, 67, 75)]),
  ]),
]);

const option = (id, label) => Object.freeze({ id, label });
export const SIX_FOUR_OPTIONS = Object.freeze({
  kind: Object.freeze([option('cadential', '终止四六'), option('passing', '经过四六')]),
  bass: Object.freeze([option('hold', '同一低音进入下一和弦'), option('step', '低音沿原方向级进')]),
  upper: Object.freeze([option('resolve', '六度与四度都下行解决'), option('other', '并非六度与四度都下行解决')]),
});

const cases = new Map(SIX_FOUR_CASES.map(item => [item.id, item]));
const keys = new Map([['guide', 0], ['transfer', 3]]);
const sharpNames = Object.freeze(['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']);
const flatNames = Object.freeze(['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B']);
const pc = midi => (midi % 12 + 12) % 12;
const freshRow = () => ({ kind: '', bass: '', upper: '' });

export const SIX_FOUR_SILENT_TAIL_MS = 32;

function findCase(caseId) {
  const item = cases.get(caseId);
  if (!item) throw new RangeError('Unknown six-four case');
  return item;
}

export function sixFourNoteName(caseId, midi) {
  findCase(caseId);
  if (!Number.isInteger(midi) || midi < 0 || midi > 127) return '';
  return (caseId === 'transfer' ? flatNames : sharpNames)[pc(midi)] + (Math.floor(midi / 12) - 1);
}

export function createSixFourDraft() {
  return { a: freshRow(), b: freshRow() };
}

function requiredAnswer(chords, tonic) {
  const [previous, center, next, final] = chords;
  const [entrance, exit] = [center[0] - previous[0], next[0] - center[0]];
  const resolves = next[2] - center[2] === -2 && next[3] - center[3] === -1;
  const holds = exit === 0;
  const passes = Math.abs(entrance) === 2 && exit === entrance;
  const has = (voicing, intervals) =>
    intervals.every(interval => voicing.some(note => pc(note - tonic) === interval));
  // These named categories rely on the authored local context, not a
  // classifier for arbitrary scores or every use of a six-four sonority.
  const cadence = holds && resolves && has(next, [7, 11, 2]) &&
    pc(final[0] - tonic) === 0 && has(final, [0, 4, 7]);
  const passing = passes && has(previous, [5, 9, 0]) && has(next, [5, 9, 0]);
  if (cadence === passing) throw new RangeError('Ambiguous or unsupported authored six-four route');
  return { kind: cadence ? 'cadential' : 'passing', bass: holds ? 'hold' : 'step', upper: resolves ? 'resolve' : 'other' };
}

export function evaluateSixFour(caseId, draft) {
  const item = findCase(caseId);
  const rows = item.routes.map(({ id, chords }) => {
    const target = requiredAnswer(chords, keys.get(caseId));
    const response = draft?.[id];
    const kind = response?.kind === target.kind;
    const bass = response?.bass === target.bass;
    const upper = response?.upper === target.upper;
    return { id, kind, bass, upper, passed: kind && bass && upper };
  });
  return { passed: rows.every(row => row.passed), rows };
}

export function sixFourPlan(caseId, scope = 'center') {
  const item = findCase(caseId);
  const selected = scope === 'center' ? [item.routes[0].chords[1]] :
    item.routes.find(route => route.id === scope)?.chords;
  if (!selected) throw new RangeError('Unknown six-four listening scope');
  const { slotMs } = item;
  return {
    durationMs: selected.length * slotMs,
    events: selected.flatMap((notes, slot) => notes.map((midi, voice) => ({
      atMs: slot * slotMs,
      lengthMs: slotMs - SIX_FOUR_SILENT_TAIL_MS,
      midi,
      voice,
    }))),
  };
}
