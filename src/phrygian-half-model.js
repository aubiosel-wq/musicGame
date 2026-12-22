// Original local examples, not transcriptions. The phrase marks are authored
// score evidence; silence or an isolated chord pair alone cannot classify a
// phrase ending. Source: https://musictheorymaterials.utk.edu/wp-content/uploads/2018/09/Cadences.pdf#page=3
const chord = (...notes) => Object.freeze(notes);
const tonic = chord(45, 52, 57, 60);
const subdominant = chord(41, 50, 57, 62);
const dominant = chord(40, 52, 56, 59);
const loweredSix = chord(41, 48, 53, 57);

const keyCase = (id, label, key, tonicPC, slotMs, shift, pathOrder) => {
  const z = notes => shift ? chord(...notes.map(note => note + shift)) : notes;
  const [i, iv6, V, bVI] = [tonic, subdominant, dominant, loweredSix].map(z);
  const routes = pathOrder.map((kind, idx) => {
    const id = ['a', 'b', 'c'][idx];
    const continues = kind === 'continuous';
    return Object.freeze({
      id, label: '通道 ' + id.toUpperCase(),
      chords: Object.freeze([i, kind === 'ordinary' ? bVI : iv6, V, continues ? i : null]),
      phraseEndAfterSlot: continues ? 3 : 2,
    });
  });
  return Object.freeze({ id, label, key, tonic: tonicPC, slotMs, routes: Object.freeze(routes) });
};

export const PHRYGIAN_CASES = Object.freeze([
  keyCase('guide', '引导演练', 'A 小调', 9, 480, 0, ['phrygian', 'continuous', 'ordinary']),
  keyCase('transfer', '独立换例', 'E 小调', 4, 560, 7, ['ordinary', 'phrygian', 'continuous']),
]);

const option = (id, label) => Object.freeze({ id, label });
export const PHRYGIAN_OPTIONS = Object.freeze({
  bass: Object.freeze([
    option('semitone', '低音下行半音'), option('whole', '低音下行全音'), option('other', '不是这两种下行'),
  ]),
  chord: Object.freeze([
    option('iv6', 'iv⁶：小下属和弦，三音在低音'), option('bvi', '♭VI：降六级大三和弦，根音在低音'),
    option('other', '不属于上述两种前置和弦'),
  ]),
  boundary: Object.freeze([
    option('end', 'V 是本谱句尾'), option('continues', 'V 之后本句继续'),
  ]),
});

export const PHRYGIAN_SILENT_TAIL_MS = 24;
const cases = new Map(PHRYGIAN_CASES.map(entry => [entry.id, entry]));
const names = Object.freeze(['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']);
const pc = midi => (midi % 12 + 12) % 12;
const fields = ['bass', 'chord', 'boundary'];
const blank = () => ({ bass: '', chord: '', boundary: '' });

function findCase(id) {
  const data = cases.get(id);
  if (!data) throw new RangeError('Unknown Phrygian half-cadence case');
  return data;
}

export function phrygianNoteName(caseId, midi) {
  findCase(caseId);
  if (!Number.isInteger(midi) || midi < 0 || midi > 127) return '';
  return names[pc(midi)] + (Math.floor(midi / 12) - 1);
}

export function createPhrygianDraft() {
  return { a: blank(), b: blank(), c: blank() };
}

// Do not grade a route identifier. Compute each evidence dimension from this
// exercise's immutable authored score, independently of the other answers.
function answer(route, tonicPC) {
  const [opener, preceding, arrival, after] = route.chords;
  const exactChord = (notes, degrees) => {
    const classes = new Set(notes.map(n => pc(n - tonicPC)));
    return classes.size === degrees.length && degrees.every(degree => classes.has(degree));
  };
  const lowest = notes => pc(notes[0] - tonicPC);
  const step = arrival[0] - preceding[0];
  const bass = step === -1 ? 'semitone' : step === -2 ? 'whole' : 'other';
  const chord = exactChord(preceding, [0, 5, 8]) && lowest(preceding) === 8 ? 'iv6' :
    exactChord(preceding, [0, 3, 8]) && lowest(preceding) === 8 ? 'bvi' : 'other';
  const boundary = route.phraseEndAfterSlot === 2 ? 'end' : 'continues';

  const authored = exactChord(opener, [0, 3, 7]) && lowest(opener) === 0 &&
    exactChord(arrival, [2, 7, 11]) && lowest(arrival) === 7 &&
    bass === 'semitone' && chord !== 'other' &&
    (boundary === 'end' ? after === null :
      route.phraseEndAfterSlot === 3 && after !== null &&
      exactChord(after, [0, 3, 7]) && lowest(after) === 0);
  if (!authored) throw new RangeError('Unsupported authored cadence route');
  const classification = boundary === 'continues' ? 'continuous' :
    chord === 'iv6' ? 'phrygian' : 'ordinary';
  return { bass, chord, boundary, classification };
}

export function evaluatePhrygian(caseId, draft) {
  const data = findCase(caseId);
  const rows = data.routes.map(route => {
    const target = answer(route, data.tonic);
    const response = draft?.[route.id];
    const complete = fields.every(field => PHRYGIAN_OPTIONS[field].some(option => option.id === response?.[field]));
    const bass = response?.bass === target.bass;
    const chord = response?.chord === target.chord;
    const boundary = response?.boundary === target.boundary;
    return { id: route.id, bass, chord, boundary, passed: bass && chord && boundary, complete,
      classification: target.classification };
  });
  return { passed: rows.every(row => row.passed), complete: rows.every(row => row.complete), rows };
}

export function phrygianPlan(caseId, routeId, { lane = 'mix' } = {}) {
  const data = findCase(caseId);
  const route = data.routes.find(item => item.id === routeId);
  if (!route || !['mix', 'bass'].includes(lane)) throw new RangeError('Unknown Phrygian listening scope');
  const { slotMs } = data;
  return {
    durationMs: route.chords.length * slotMs,
    events: route.chords.flatMap((notes, slot) => notes === null ? [] :
      (lane === 'bass' ? notes.slice(0, 1) : notes).map((midi, voice) => ({
        atMs: slot * slotMs, lengthMs: slotMs - PHRYGIAN_SILENT_TAIL_MS, midi, voice,
      }))),
  };
}
