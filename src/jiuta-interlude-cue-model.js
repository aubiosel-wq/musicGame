// Silent, original cue diagrams. Neither case transcribes a score, plays a
// historical performance, or locates a boundary in the named source excerpt.
const freeze = Object.freeze;
const spans = cells => freeze(cells.map(([start, end]) => freeze({ start, end })));
const makeCase = (id, label, size, cutoff, voice, instrument) =>
  freeze({ id, label, size, cutoff, voice: spans(voice), instrument: spans(instrument) });

export const INTERLUDE_SOURCES = freeze([
  freeze({
    label: '日本艺术文化振兴会：歌段间的器乐手事',
    href: 'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc29/shiru/shikumi/senritsu/koe/index.html',
  }),
  freeze({
    label: '日本艺术文化振兴会：《笹の露》（又名《酒》）节选说明',
    href: 'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc29/tanoshimu/ensou/iroiro/sankyoku/index.html',
  }),
]);

// Grid lines are zero-based. Each cell t covers [t,t+1); events follow [start,end).
// The cutoff excludes its own cell and everything after it. A diagrammed empty
// cell to the left is known; the blank area to the right is outside the evidence.
export const INTERLUDE_CASES = freeze([
  makeCase('guide', '01 · 原创导练', 12, 10, [[0, 2], [3, 6]], [[1, 2], [3, 5], [6, 8], [9, 10]]),
  makeCase('transfer', '02 · 独立新卷', 14, 12, [[0, 2], [4, 7]], [[0, 1], [5, 6], [8, 10], [11, 12]]),
]);
export const INTERLUDE_TAIL_OPTIONS = freeze(['unknown', 'continues', 'vocal-return']);
export const emptyInterludeDraft = () => ({ lastOnset: null, vocalEnd: null, instrumentOnly: null, tail: null });

const byId = new Map(INTERLUDE_CASES.map(c => [c.id, c]));
const getCase = id => {
  const c = byId.get(id);
  if (!c) throw new RangeError('Select an original interlude cue case');
  return c;
};
const contains = (events, tick) => events.some(({ start, end }) => start <= tick && tick < end);

// voice/instrument denote marks present in the known diagram, not an audible
// prediction. Render observed:false as uncharted, never as an observed rest.
export function interludeCell(caseId, tick) {
  const c = getCase(caseId);
  if (!Number.isInteger(tick) || tick < 0 || tick >= c.size) throw new RangeError('Select a diagram cell');
  const observed = tick < c.cutoff;
  return {
    observed,
    voice: observed && contains(c.voice, tick),
    instrument: observed && contains(c.instrument, tick),
  };
}

const solutions = new Map(INTERLUDE_CASES.map(c => {
  const { start: lastOnset, end: vocalEnd } = c.voice.at(-1);
  // Do not count earlier instrumental-only cells between sung events, or a
  // both-off gap after the last voice. An instrument already active across
  // the written end could count in the first eligible cell.
  const first = c.instrument.find(({ end }) => end > vocalEnd);
  const instrumentOnly = first ? Math.max(vocalEnd, first.start) : c.cutoff;
  if (!(lastOnset < vocalEnd && vocalEnd <= instrumentOnly && instrumentOnly < c.cutoff)) {
    throw new RangeError('An original case must contain a written sung end and an observed instrumental handoff');
  }
  return [c.id, { lastOnset, vocalEnd, instrumentOnly, tail: 'unknown' }];
}));

export function gradeInterludeCue(caseId, draft) {
  getCase(caseId);
  const key = solutions.get(caseId);
  const d = draft ?? emptyInterludeDraft();
  const checks = {
    lastOnset: d.lastOnset === key.lastOnset,
    vocalEnd: d.vocalEnd === key.vocalEnd,
    instrumentOnly: d.instrumentOnly === key.instrumentOnly,
    tail: d.tail === key.tail,
  };
  return { passed: Object.values(checks).every(Boolean), checks };
}
