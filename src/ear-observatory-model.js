// Original monophonic exercises; units are eighth notes, not browser-clock seconds.
export const GRID = Object.freeze({ length: 16, beats: 8, min: 57, max: 76 });
export const LENGTHS = Object.freeze([1, 2, 3, 4, 6, 8]);
const names = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

const makePhrase = (id, key, bpm, timbre, notes) => Object.freeze({
  id, key, bpm, timbre,
  notes: Object.freeze(notes.map(([at, pitch, length]) => Object.freeze({ at, pitch, length }))),
});

export const COACHED = makePhrase('lantern', 'C 大调', 86, 'felt', [
  [0, 60, 2], [2, 62, 2], [4, 64, 3], [7, 67, 1], [8, 65, 2], [12, 60, 4],
]);
export const TRANSFER = Object.freeze([
  makePhrase('orbit', 'G 大调', 92, 'reed', [
    [0, 67, 1], [1, 69, 1], [2, 71, 2], [5, 66, 3], [8, 67, 4], [13, 62, 1], [14, 67, 2],
  ]),
  makePhrase('glass', 'F 大调', 80, 'glass', [
    [0, 65, 3], [3, 69, 1], [4, 70, 2], [7, 72, 1], [8, 69, 2], [10, 67, 2], [12, 65, 4],
  ]),
  makePhrase('horizon', 'D 大调', 96, 'bow', [
    [0, 62, 2], [2, 66, 3], [5, 64, 1], [6, 69, 2], [8, 73, 2], [11, 74, 1], [12, 74, 4],
  ]),
]);

export function pitchName(value) {
  return names[value % 12] + (Math.floor(value / 12) - 1);
}
export function parsePitch(value) {
  const match = /^([A-G])([#♯b♭]?)([0-8])$/i.exec(String(value).trim());
  if (!match) return null;
  const [, letter, accidental, octave] = match;
  const semitones = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const shift = accidental === '#' || accidental === '♯' ? 1 : accidental ? -1 : 0;
  const result = (Number(octave) + 1) * 12 + semitones[letter.toUpperCase()] + shift;
  return result >= GRID.min && result <= GRID.max ? result : null;
}

export function slotName(at) {
  return '第 ' + (Math.floor(at / 8) + 1) + ' 小节 · 第 ' + (Math.floor((at % 8) / 2) + 1) +
    ' 拍' + (at % 2 ? '后半' : '');
}

export function placeNote(notes, event) {
  const { at, pitch, length } = event;
  if (!Number.isInteger(at) || at < 0 || at >= GRID.length) return { notes, error: '起音超出了谱面。' };
  if (!Number.isInteger(pitch) || pitch < GRID.min || pitch > GRID.max) return { notes, error: '音高需在 A3 到 E5 之间。' };
  if (!LENGTHS.includes(length) || at + length > GRID.length) return { notes, error: '时值超出了谱面。' };
  const rests = notes.filter((note) => note.at !== at);
  if (rests.some((note) => note.at < at + length && at < note.at + note.length)) {
    return { notes, error: '两个音符重叠了。先缩短或移除另一个音符。' };
  }
  return { notes: [...rests, { at, pitch, length }].sort((a, b) => a.at - b.at), error: '' };
}

function sequenceMatches(target,response,field){
  const ideal=[...target].sort((a,b)=>a.at-b.at).map(event=>event[field]);
  const answer=[...response].sort((a,b)=>a.at-b.at).map(event=>event[field]);
  if(ideal.length===answer.length)return ideal.filter((value,i)=>value===answer[i]).length;
  // If the player inserts or omits a note, allow ordered matches while
  // retaining separate count and exact-position diagnostics.
  const matrix=Array.from({length:ideal.length+1},()=>Array(answer.length+1).fill(0));
  for(let i=1;i<=ideal.length;i++)for(let j=1;j<=answer.length;j++){
    matrix[i][j]=ideal[i-1]===answer[j-1]?matrix[i-1][j-1]+1:Math.max(matrix[i-1][j],matrix[i][j-1]);
  }
  return matrix[ideal.length][answer.length];
}

export function gradeDictation(target, response) {
  const expected = new Map(target.map((note) => [note.at, note]));
  const actual = new Map(response.map((note) => [note.at, note]));
  const rows = [...new Set([...expected.keys(), ...actual.keys()])].sort((a, b) => a - b).map((at) => {
    const wanted = expected.get(at) ?? null;
    const played = actual.get(at) ?? null;
    return {
      at, wanted, played,
      onset: !!wanted && !!played,
      pitch: !!wanted && !!played && wanted.pitch === played.pitch,
      duration: !!wanted && !!played && wanted.length === played.length,
    };
  });
  const tally = (field) => rows.filter((row) => row[field]).length;
  const counts = {
    onset: tally('onset'), pitch: tally('pitch'), duration: tally('duration'),
    extra: response.length - tally('onset'), total: target.length,
  };
  const sequence={pitch:sequenceMatches(target,response,'pitch'),duration:sequenceMatches(target,response,'length'),
    mode:target.length===response.length?'ordinal':'ordered-subsequence'};
  return { counts, sequence, rows, passed: counts.extra === 0 && counts.onset===counts.total &&
    counts.pitch === counts.total && counts.duration === counts.total };
}

/** Pickup is public meter context. Transfer never makes note data available to the scene before submit. */
export function visualReference({ coached, shown, submitted }, target) {
  if (submitted) return target;
  if (!coached || shown < 0) return [];
  return target.filter((event) => event.at <= shown);
}

export function audioPlan(phrase, pickup = true) {
  const step = 30 / phrase.bpm; // half of a quarter-note period
  const lead = pickup ? 8 : 0;
  return {
    step,
    pickup: Array.from({ length: pickup ? 4 : 0 }, (_, i) => i * 2 * step),
    events: phrase.notes.map(({ at, pitch, length }) => ({ offset: (lead + at) * step, pitch, time: length * step })),
    phraseStart: lead * step,
    duration: (lead + GRID.length) * step + .14,
  };
}
