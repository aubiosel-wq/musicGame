// Original one-note figures. Grid divisions belong to these measured examples;
// the two freer readings are authored options, not limits on violin technique.
export const BOW_TREMOLO_RATE = 48000;
export const BOW_TREMOLO_CHOICES = Object.freeze({
  measured: Object.freeze(['aligned', 'shifted']),
  unmeasured: Object.freeze(['free-a', 'free-b', 'beat-locked']),
  release: Object.freeze(['within', 'early', 'late']),
});

const frames = ms => ms * (BOW_TREMOLO_RATE / 1000);
const freeze = Object.freeze;
const fields = Object.keys(BOW_TREMOLO_CHOICES);

function makeCase(id, label, midi, pitch, beatMs, subdivisions, beats, leadMs, freeLeadMs, free) {
  const beatFrames = frames(beatMs), step = beatFrames / subdivisions;
  const length = beatFrames * beats, measuredStart = frames(leadMs), freeStart = frames(freeLeadMs);
  const measuredEnd = measuredStart + length, freeEnd = freeStart + length;
  const grid = freeze(Array.from({length: subdivisions * beats}, (_, i) => measuredStart + step * i));
  const shifted = freeze(grid.map((onset, i) => i === 0 ? onset : onset + step / 4));
  const freePatterns = freeze({
    'free-a': freeze(free[0].map(x => freeStart + x)),
    'free-b': freeze(free[1].map(x => freeStart + x)),
    'beat-locked': freeze(grid.map(x => freeStart + x - measuredStart)),
  });
  const cue = freeze({start: freeEnd + frames(80), end: freeEnd + frames(200), midi: midi + 12});
  return freeze({
    id, label, midi, pitch, beatFrames, subdivisions, beats, frames: cue.end,
    releaseDelta: frames(120),
    measured: freeze({start: measuredStart, end: measuredEnd, grid, shifted}),
    unmeasured: freeze({start: freeStart, end: freeEnd, patterns: freePatterns}),
    cue,
  });
}

export const BOW_TREMOLO_CASES = freeze([
  makeCase('guide', '引导 · 两拍十六分换弓', 69, 'A4', 480, 4, 2, 80, 1200, [
    [0, 4320, 10080, 15120, 21840, 28800, 35136, 40704],
    [0, 3600, 7600, 12400, 15900, 20600, 25500, 30500, 35700, 42000],
  ]),
  makeCase('transfer', '迁移 · 三拍八分换弓', 74, 'D5', 400, 2, 3, 120, 1470, [
    [0, 4848, 10608, 17088, 22080, 28944, 34848, 41664, 48336, 54288],
    [0, 4080, 8880, 13680, 19008, 23184, 28032, 33600, 37920, 44064, 50112, 54768],
  ]),
]);

const byId = new Map(BOW_TREMOLO_CASES.map(c => [c.id, c]));
function caseFor(score) {
  const c = byId.get(typeof score === 'string' ? score : score?.id);
  if (!c) throw new RangeError('Select a bow-tremolo case');
  return c;
}
const valid = (field, value) => Object.hasOwn(BOW_TREMOLO_CHOICES, field) &&
  BOW_TREMOLO_CHOICES[field].includes(value);
export const blankBowTremoloDraft = () => ({measured: null, unmeasured: null, release: null});

export function setBowTremoloChoice(draft, field, value) {
  if (!Object.hasOwn(BOW_TREMOLO_CHOICES, field) || !(value === null || valid(field, value))) return draft;
  return draft?.[field] === value ? draft : {...blankBowTremoloDraft(), ...draft, [field]: value};
}

const reference = freeze({measured: 'aligned', unmeasured: 'free-a', release: 'within'});
function measuredStrokes(score, key) {
  if (!valid('measured', key)) return null;
  return key === 'aligned' ? score.measured.grid : score.measured.shifted;
}
function releaseEnd(score, key) {
  if (!valid('release', key)) return null;
  return score.unmeasured.end + (key === 'early' ? -score.releaseDelta : key === 'late' ? score.releaseDelta : 0);
}

export function gradeBowTremolo(score, draft) {
  const c = caseFor(score), onsets = measuredStrokes(c, draft?.measured);
  // Do not conflate number of strokes with their metric positions.
  const measured = onsets !== null && onsets.every((n, i) => n === c.measured.grid[i]);
  // In these fixtures the freer pane has two approved authored layouts. Do not
  // infer that irregularity, a given count, or either pattern is required in repertoire.
  const unmeasured = draft?.unmeasured === 'free-a' || draft?.unmeasured === 'free-b';
  const release = releaseEnd(c, draft?.release) === c.unmeasured.end;
  const complete = fields.every(field => valid(field, draft?.[field]));
  return {measured, unmeasured, release, complete, passed: complete && measured && unmeasured && release};
}

export function planBowTremolo(score, draft, mode = 'draft') {
  const c = caseFor(score);
  if (mode !== 'draft' && mode !== 'reference') throw new RangeError('Select an authored tremolo audition mode');
  const choices = mode === 'reference' ? reference : draft;
  const tremolo = [];
  const onsets = measuredStrokes(c, choices?.measured);
  if (onsets) {
    tremolo.push({
      kind: 'measured', midi: c.midi, start: c.measured.start, end: c.measured.end, strokes: [...onsets],
    });
  }
  const end = releaseEnd(c, choices?.release);
  if (end !== null && valid('unmeasured', choices?.unmeasured)) {
    tremolo.push({
      kind: 'unmeasured', midi: c.midi, start: c.unmeasured.start, end,
      strokes: c.unmeasured.patterns[choices.unmeasured].filter(x => x < end),
    });
  }
  return {rate: BOW_TREMOLO_RATE, frames: c.frames, tremolo, cue: {...c.cue}};
}
