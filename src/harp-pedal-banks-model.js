// Two authored exercises in the middle of a double-action concert harp.
// A bank is indexed by physical string letter, not by sounding spelling.
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};
const naturals = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const slots = ['lower', 'upper'];
const octaves = { lower: 4, upper: 5 };
const signs = { '-1': '♭', 0: '♮', 1: '♯' };

export const POSITIONS = freeze([-1, 0, 1]);
export const STRING_BANK = freeze([4, 5].flatMap(octave =>
  Object.entries(naturals).map(([letter, pitch]) => ({
    id: `${letter}${octave}`, letter, octave, baseMidi: 12 * (octave + 1) + pitch,
  }))));
const strings = new Map(STRING_BANK.map(string => [string.id, string]));

export const CASES = freeze({
  guide: {
    id: 'guide', title: '铜弦厅 · C 与升 C', editable: ['C', 'D'],
    target: [60, 73], targetNames: ['C4', 'C♯5'],
    brief: '在同一踏板配置下同时奏出 C4 与 C♯5。选择低音区与高音区的两根实际琴弦，再写 C、D 踏板位置。',
  },
  transfer: {
    id: 'transfer', title: '银弦厅 · F 与升 F', editable: ['F', 'G'],
    target: [65, 78], targetNames: ['F4', 'F♯5'],
    brief: '换到 F4 与 F♯5，仍要在同一个踏板配置下同时奏出。只可改 F、G 踏板，原解不得沿用。',
  },
});
const timings = freeze({
  guide: { durationMs: 900, simultaneous: [70, 800], first: [70, 380], second: [425, 800] },
  transfer: { durationMs: 1040, simultaneous: [95, 925], first: [95, 460], second: [505, 925] },
});
const authoredDrafts = new WeakSet();
const getCase = id => typeof id === 'string' && Object.hasOwn(CASES, id) ? CASES[id] : null;
const validDraft = (caseId, draft) => authoredDrafts.has(draft) && draft.caseId === caseId;
const authored = value => {
  freeze(value);
  authoredDrafts.add(value);
  return value;
};

export function makeDraft(caseId) {
  const item = getCase(caseId);
  if (!item) return null;
  return authored({ caseId, pedals: Object.fromEntries(item.editable.map(letter => [letter, null])),
    lower: null, upper: null });
}

export function setPedal(caseId, draft, letter, position) {
  if (!validDraft(caseId, draft)) return null;
  if (!CASES[caseId].editable.includes(letter) || (position !== null && !POSITIONS.includes(position)) ||
      draft.pedals[letter] === position) return draft;
  return authored({ ...draft, pedals: { ...draft.pedals, [letter]: position } });
}

export function setString(caseId, draft, slot, stringId) {
  if (!validDraft(caseId, draft)) return null;
  if (!slots.includes(slot) || (stringId !== null && strings.get(stringId)?.octave !== octaves[slot]) ||
      draft[slot] === stringId) return draft;
  return authored({ ...draft, [slot]: stringId });
}

export function readString(caseId, draft, stringId) {
  if (!validDraft(caseId, draft)) return null;
  const string = strings.get(stringId);
  if (!string) return null;
  const position = Object.hasOwn(draft.pedals, string.letter) ? draft.pedals[string.letter] : 0;
  return freeze({ ...string, position, midi: position === null ? null : string.baseMidi + position,
    spelling: position === null ? null : `${string.letter}${signs[position]}${string.octave}` });
}

export function gradeDraft(caseId, draft) {
  if (!validDraft(caseId, draft)) return null;
  const item = CASES[caseId];
  const lower = readString(caseId, draft, draft.lower);
  const upper = readString(caseId, draft, draft.upper);
  const completePedals = item.editable.every(letter => POSITIONS.includes(draft.pedals[letter]));
  const validStrings = !!lower && !!upper && lower.id !== upper.id &&
    lower.octave === octaves.lower && upper.octave === octaves.upper;
  const ready = completePedals && validStrings;
  const lowerMatch = lower?.midi === item.target[0];
  const upperMatch = upper?.midi === item.target[1];
  return freeze({ ready, pass: ready && lowerMatch && upperMatch, completePedals, validStrings,
    lower, upper, lowerMatch, upperMatch });
}

function event(slot, midi, [startMs, endMs], stringId = null, spelling = null) {
  return { slot, midi, startMs, endMs, stringId, spelling };
}

export function makePreview(caseId, draft, options) {
  const item = getCase(caseId);
  const { kind, letter } = options ?? {};
  if (!item) return null;
  const t = timings[caseId];
  let events;
  if (kind === 'target') {
    events = slots.map((slot, i) => event(slot, item.target[i], t.simultaneous, null, item.targetNames[i]));
  } else if (kind === 'foil') {
    // Sharpening the apparent target's letter raises every modeled string in
    // that bank, so only the upper attack now has the requested MIDI.
    const base = item.editable[0];
    events = slots.map((slot, i) => event(slot, item.target[i] + (i === 0 ? 1 : 0), t.simultaneous,
      `${base}${octaves[slot]}`, `${base}♯${octaves[slot]}`));
  } else if (kind === 'draft') {
    const result = gradeDraft(caseId, draft);
    if (!result?.ready) return null;
    events = slots.map(slot => {
      const pitch = result[slot];
      return event(slot, pitch.midi, t.simultaneous, pitch.id, pitch.spelling);
    });
  } else if (kind === 'pedal') {
    if (!item.editable.includes(letter)) return null;
    const pitches = slots.map(slot => readString(caseId, draft, `${letter}${octaves[slot]}`));
    if (pitches.some(pitch => pitch?.midi == null)) return null;
    events = slots.map((slot, i) => event(slot, pitches[i].midi, i === 0 ? t.first : t.second,
      pitches[i].id, pitches[i].spelling));
  } else return null;
  return freeze({ caseId, kind, durationMs: t.durationMs, events });
}
