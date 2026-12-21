// Fixed-pedal, central-register sweep over the M366 physical string bank.
// MIDI pitch identity and a plucked physical string's identity are distinct.
import { STRING_BANK, POSITIONS } from './harp-pedal-banks-model.js';
export { POSITIONS };

const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const part of Object.values(value)) freeze(part);
    Object.freeze(value);
  }
  return value;
};
export const STRING_RACK = freeze(STRING_BANK.filter(string => string.octave === 4));
export const LETTERS = freeze(STRING_RACK.map(string => string.letter));
const keys = new Map(STRING_RACK.map((string, index) => [string.id, { string, index }]));
const rising = STRING_RACK.map(string => string.id);
const names = { '-1': '♭', '0': '♮', '1': '♯' };
const maxStrikes = STRING_RACK.length;
const pitchClass = midi => ((midi % 12) + 12) % 12;
const uniqueSorted = values => [...new Set(values)].sort((x, y) => x - y);

export const CASES = freeze({
  guide: {
    id: 'guide', title: '上行工单 · 逐弦扫过',
    brief: '从 C 弦向 B 弦依次扫过七根相邻琴弦。目标只含 C、E♭、G♭、A 四个音级；不同的弦可以奏出同一个实音。',
    direction: 'up', order: [...rising], targetPitchClasses: [0, 3, 6, 9],
    targetNames: ['C', 'E♭', 'G♭', 'A'], startMs: 80, stepMs: 95, pulseMs: 68, durationMs: 780,
  },
  transfer: {
    id: 'transfer', title: '下行新工单 · 保留同音起音',
    brief: '从 B 弦向 C 弦依次扫过七根相邻琴弦。目标只含 D♭、E、G、B♭ 四个音级；这次要自行重排踏板和扫弦顺序。',
    direction: 'down', order: [...rising].reverse(), targetPitchClasses: [1, 4, 7, 10],
    targetNames: ['D♭', 'E', 'G', 'B♭'], startMs: 110, stepMs: 120, pulseMs: 84, durationMs: 1010,
  },
});
const answer = freeze({
  guide: { pedals: [0, 1, -1, 1, -1, 0, 1], wrongLetter: 'D' },
  transfer: { pedals: [1, -1, 0, -1, 0, 1, -1], wrongLetter: 'A' },
});
const authored = new WeakSet();
const getCase = id => typeof id === 'string' && Object.hasOwn(CASES, id) ? CASES[id] : null;
const valid = (id, draft) => authored.has(draft) && draft.caseId === id;
const keep = draft => {
  freeze(draft);
  authored.add(draft);
  return draft;
};

export function makeDraft(id) {
  if (!getCase(id)) return null;
  return keep({ caseId: id, pedals: Object.fromEntries(LETTERS.map(letter => [letter, null])), route: [] });
}

export function setPedal(id, draft, letter, position) {
  if (!valid(id, draft)) return null;
  if (!LETTERS.includes(letter) || (position !== null && !POSITIONS.includes(position)) ||
      draft.pedals[letter] === position) return draft;
  return keep({ ...draft, pedals: { ...draft.pedals, [letter]: position } });
}

export function appendString(id, draft, stringId) {
  if (!valid(id, draft)) return null;
  if (!keys.has(stringId) || draft.route.length >= maxStrikes) return draft;
  return keep({ ...draft, route: [...draft.route, stringId] });
}

export function removeLastString(id, draft) {
  if (!valid(id, draft)) return null;
  return draft.route.length ? keep({ ...draft, route: draft.route.slice(0, -1) }) : draft;
}

export function clearRoute(id, draft) {
  if (!valid(id, draft)) return null;
  return draft.route.length ? keep({ ...draft, route: [] }) : draft;
}

function soundString(pedals, stringId) {
  const string = keys.get(stringId)?.string;
  if (!string) return null;
  const position = pedals[string.letter];
  return freeze({ ...string, position,
    midi: position === null ? null : string.baseMidi + position,
    spelling: position === null ? null : string.letter + names[position] + string.octave });
}

export function readString(id, draft, stringId) {
  return valid(id, draft) ? soundString(draft.pedals, stringId) : null;
}

export function gradeDraft(id, draft) {
  if (!valid(id, draft)) return null;
  const { order, targetPitchClasses, direction } = CASES[id];
  const completePedals = LETTERS.every(letter => POSITIONS.includes(draft.pedals[letter]));
  const strikes = draft.route.map(stringId => soundString(draft.pedals, stringId));
  const pitchClasses = uniqueSorted(strikes.flatMap(({ midi }) => midi === null ? [] : [pitchClass(midi)]));
  const ready = completePedals && strikes.length > 0;
  const pitchSetMatch = ready && pitchClasses.length === targetPitchClasses.length &&
    pitchClasses.every((pc, index) => pc === targetPitchClasses[index]);
  const physicalCount = new Set(draft.route).size;
  const exactPhysicalCoverage = physicalCount === maxStrikes && strikes.length === maxStrikes;
  const orderMatch = strikes.length === maxStrikes && draft.route.every((stringId, index) => stringId === order[index]);
  const directionMatch = strikes.length > 0 && draft.route.every((stringId, index) => {
    if (index === 0) return true;
    const previous = keys.get(draft.route[index - 1]).index, current = keys.get(stringId).index;
    return direction === 'up' ? previous < current : previous > current;
  });
  return freeze({ ready, pass: ready && pitchSetMatch && exactPhysicalCoverage && orderMatch,
    completePedals, pitchSetMatch, exactPhysicalCoverage, orderMatch, directionMatch, physicalCount, pitchClasses,
    strikeCount: strikes.length, strikes });
}

function eventsFor(item, pedals, route) {
  return route.map((stringId, index) => {
    const { midi, spelling } = soundString(pedals, stringId);
    const startMs = item.startMs + index * item.stepMs;
    return { stringId, midi, spelling, startMs, endMs: startMs + item.pulseMs };
  });
}

export function makePreview(id, draft, options) {
  const item = getCase(id);
  const kind = options?.kind;
  if (!item) return null;
  let events;
  if (kind === 'draft') {
    if (!gradeDraft(id, draft)?.ready) return null;
    events = eventsFor(item, draft.pedals, draft.route);
  } else if (['target', 'wrong-order', 'wrong-pedal', 'dedup'].includes(kind)) {
    const { pedals: guide, wrongLetter } = answer[id];
    const pedals = Object.fromEntries(LETTERS.map((letter, i) => [
      letter, kind === 'wrong-pedal' && letter === wrongLetter ? 0 : guide[i],
    ]));
    const route = kind === 'wrong-order' ? [...item.order].reverse() : item.order;
    events = eventsFor(item, pedals, route);
    if (kind === 'dedup') {
      // Drop attacks, not durations: keep the original time grid and empty slots
      // so the foil isolates missing physical strikes rather than a tempo edit.
      const seen = new Set();
      events = events.filter(event => {
        const pc = pitchClass(event.midi);
        if (seen.has(pc)) return false;
        seen.add(pc);
        return true;
      });
    }
  } else return null;
  return freeze({ caseId: id, kind, durationMs: item.durationMs, events });
}
