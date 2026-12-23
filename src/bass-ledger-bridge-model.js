import {SEATS} from './bass-octave-desk-model.js';

const freeze = Object.freeze;
const DIATONIC = freeze(['C', 'D', 'E', 'F', 'G', 'A', 'B']);
const SEMITONES = freeze([0, 2, 4, 5, 7, 9, 11]);
const MARKS = freeze(['♭', '', '♯']);
const G2 = 2 * 7 + 4;

export const STAFF = freeze({
  bottom: 0, top: 8, anchor: 6, lines: freeze([0, 2, 4, 6, 8]), min: -13, max: 8,
});
export const ALTERATIONS = freeze([-1, 0, 1]);
export const POSITIONS = freeze(Array.from({length: STAFF.max - STAFF.min + 1}, (_, i) => STAFF.min + i));

function staffLabel(position) {
  if (position >= 0) {
    return position % 2 ? '谱内第 '+((position+1)/2)+' 间' : '自下第 '+(position/2+1)+' 线';
  }
  if (position === -1) return '底线下第一间';
  const through = Math.floor(-position / 2);
  return position % 2
    ? '下第 '+through+' 加线的下一间'
    : '下第 '+through+' 加线';
}

const positions = new Map(POSITIONS.map((position) => {
  const diatonic = G2 + position;
  const octave = Math.floor(diatonic / DIATONIC.length);
  const letterIndex = diatonic % DIATONIC.length;
  const letter = DIATONIC[letterIndex];
  const naturalMidi = 12 * (octave+1) + SEMITONES[letterIndex];
  const ledgerLines = [];
  for (let line = -2; line >= position; line -= 2) ledgerLines.push(line);
  return [position, freeze({
    position, letter, octave, naturalMidi, onLine: position % 2 === 0,
    ledgerLines: freeze(ledgerLines), label: staffLabel(position),
  })];
}));

export function staffPosition(position) {
  return positions.get(position) ?? null;
}

export function notation(position, alteration) {
  const location = staffPosition(position);
  if (!location || !ALTERATIONS.includes(alteration)) return null;
  return freeze({
    ...location, alteration, name: location.letter+MARKS[alteration+1]+location.octave,
    midi: location.naturalMidi+alteration,
  });
}

function makeCase(id, title, seat, position, alteration, source) {
  const {label:seatLabel, offset, floor} = SEATS[seat];
  // Both case instruments sound exactly one octave below these written
  // notes. Changing register preserves the written pitch spelling.
  if (offset !== -12) throw new RangeError('Unexpected low-octave seat');
  const written = notation(position, alteration);
  const target = notation(position - DIATONIC.length, alteration);
  if (!written || !target || target.midi !== written.midi+offset || target.midi < floor)
    throw new RangeError('Unplayable bass-ledger case');
  return freeze({id, title, seat, seatLabel, offset, floor, written, target, source:freeze(source)});
}

export const CASES = freeze({
  guide: makeCase('guide', '延伸低音 · 引导', 'bass-c', -4, 0, {caseId:'guide', noteIndex:0}),
  transfer: makeCase('transfer', '同音异谱 · 迁移', 'contra', -2, -1, {caseId:'transfer', noteIndex:1}),
});

export function stageCase(id) {
  return typeof id === 'string' && Object.hasOwn(CASES,id) ? CASES[id] : null;
}

export function makeDraft() {
  return {position:null, alteration:null};
}

const INVALID = freeze({
  complete:false, note:null, pass:false, pitchOK:false, spellingOK:false, rangeOK:false,
});

export function evaluateDraft(id, draft) {
  const stage = stageCase(id);
  if (!stage || !draft || typeof draft !== 'object'
      || ![Object.prototype,null].includes(Object.getPrototypeOf(draft))
      || Reflect.ownKeys(draft).length !== 2) return INVALID;
  const p = Object.getOwnPropertyDescriptor(draft, 'position');
  const a = Object.getOwnPropertyDescriptor(draft, 'alteration');
  if (!p || !a || !Object.hasOwn(p, 'value') || !Object.hasOwn(a, 'value')) return INVALID;
  const note = notation(p.value, a.value);
  if (!note) return INVALID;
  const pitchOK = note.midi === stage.target.midi;
  const spellingOK = note.position === stage.target.position && note.alteration === stage.target.alteration;
  const rangeOK = note.midi >= stage.floor;
  return freeze({complete:true, note, pass:pitchOK&&spellingOK&&rangeOK, pitchOK, spellingOK, rangeOK});
}
