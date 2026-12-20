// Written position and sounding position are intentionally separate axes.
// The exercise is limited to ascending intervals and two original 12-TET cases.
function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

const letters = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const scaleSemitones = [0, 2, 4, 5, 7, 9, 11];
const offsets = freeze({ '': 0, '♭': -1, '♯': 1 });
const sampleRate = 48_000;
const samplesPerMs = sampleRate / 1000;
const durationMs = 800;
const pairIds = freeze(['a', 'b']);
const views = freeze(['full', 'fold']);
const fields = freeze(['fullNumber', 'fullQuality', 'foldedNumber', 'foldedQuality']);
const blankFields = freeze(Object.fromEntries(fields.map(field => [field, null])));
const qualityOptions = freeze([
  { id: 'major', label: '大（M）' },
  { id: 'minor', label: '小（m）' },
  { id: 'perfect', label: '纯（P）' },
  { id: 'augmented', label: '增（A）' },
  { id: 'diminished', label: '减（d）' },
]);
const reasonId = 'same-sound-different-spelling';
const reasons = freeze([
  { id: reasonId, label: '半音数可以相同；仍要分别数谱位，并用半音数判性质。' },
  { id: 'same-sound-same-name', label: '半音数一旦相同，度数和性质就都相同。' },
  { id: 'fold-is-inversion', label: '折叠等同转位，必须交换上下音并据此改变性质。' },
]);
const source = freeze({
  title: 'Open Music Theory · Intervals',
  url: 'https://viva.pressbooks.pub/openmusictheory/chapter/intervals/',
  note: '教材把谱表度数和发声音距分开，说明同一半音数可有不同拼写。这里把上音按原拼写降一个八度；下音不动，上下仍不交换。原创合成声按十二平均律计算，不用于听辨拼写，也不推广到其他律制。',
});

function pitch(letter, accidental, octave) {
  const letterIndex = letters.indexOf(letter);
  const midi = (octave + 1) * 12 + scaleSemitones[letterIndex] + offsets[accidental];
  return {
    name: letter + accidental + octave, letter, accidental, octave,
    midi, hz: 440 * 2 ** ((midi - 69) / 12), staffIndex: octave * 7 + letterIndex,
  };
}

function writtenInterval(low, upper) {
  // Counting both note names is inclusive, so add one to the staff-step difference.
  const offset = upper.staffIndex - low.staffIndex;
  const simple = offset % 7;
  const expected = 12 * Math.floor(offset / 7) + scaleSemitones[simple];
  const diff = upper.midi - low.midi - expected;
  const quality = [0, 3, 4].includes(simple)
    ? ({ '-1': 'diminished', 0: 'perfect', 1: 'augmented' })[diff]
    : ({ '-2': 'diminished', '-1': 'minor', 0: 'major', 1: 'augmented' })[diff];
  return { number: offset + 1, quality };
}

function makeStudy(id, title, lowData, upperData) {
  const low = pitch(...lowData);
  return {
    id, title,
    brief: '分别观察 A、B 的谱位和音高。只把上音按原拼写降一个八度，再为原位和折叠位分别写度数与性质，最后选出能解释两轨异同的证据。',
    low, pairs: upperData.map(([letter, accidental, octave], index) => ({
      id: pairIds[index], label: '轨道 ' + pairIds[index].toUpperCase(),
      upper: pitch(letter, accidental, octave),
      foldedUpper: pitch(letter, accidental, octave - 1),
    })),
    options: {
      fullNumbers: [9, 10, 11, 12], foldedNumbers: [2, 3, 4, 5],
      qualities: qualityOptions, reasons: id === 'transfer' ? [reasons[1], reasons[2], reasons[0]] : reasons,
    },
    source,
  };
}

const studies = freeze({
  guide: makeStudy('guide', '导练 · C4 锚点', ['C', '', 4], [['E', '', 5], ['F', '♭', 5]]),
  transfer: makeStudy('transfer', '迁移 · D4 锚点', ['D', '', 4], [['E', '♯', 5], ['F', '', 5]]),
});

export const getStudy = id => typeof id === 'string' && Object.hasOwn(studies, id) ? studies[id] : null;

const ownData = (record, key) => Object.hasOwn(Object.getOwnPropertyDescriptor(record, key) ?? {}, 'value');
const exact = (record, keys) => record !== null && typeof record === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(record)) &&
  Reflect.ownKeys(record).length === keys.length && keys.every(key => ownData(record, key));
const validReason = (study, value) => value === null || study.options.reasons.some(row => row.id === value);
const validValue = (study, field, value) => value === null ||
  (field === 'fullNumber' ? study.options.fullNumbers.includes(value) :
    field === 'foldedNumber' ? study.options.foldedNumbers.includes(value) :
      study.options.qualities.some(row => row.id === value));
const validRow = (study, row) => exact(row, fields) && fields.every(field => validValue(study, field, row[field]));

function validDraft(study, draft) {
  return study && exact(draft, ['caseId', 'a', 'b', 'reason']) && draft.caseId === study.id &&
    pairIds.every(pair => validRow(study, draft[pair])) && validReason(study, draft.reason);
}

export function emptyDraft(id) {
  return getStudy(id) ? freeze({ caseId: id, a: { ...blankFields }, b: { ...blankFields }, reason: null }) : null;
}

export function update(id, draft, action) {
  const study = getStudy(id);
  if (!validDraft(study, draft)) return null;
  // Detach all incoming rows: callers can't mutate the result, and the result
  // never freezes an externally owned input.
  if (exact(action, ['type', 'value']) && action.type === 'reason' && validReason(study, action.value)) {
    return freeze({ caseId: id, a: { ...draft.a }, b: { ...draft.b }, reason: action.value });
  }
  if (!exact(action, ['type', 'pair', 'field', 'value']) || action.type !== 'interval' ||
      !pairIds.includes(action.pair) || !fields.includes(action.field) ||
      !validValue(study, action.field, action.value)) return null;
  const next = { caseId: id, a: { ...draft.a }, b: { ...draft.b }, reason: draft.reason };
  next[action.pair][action.field] = action.value;
  return freeze(next);
}

function compare(low, pair, row) {
  const full = writtenInterval(low, pair.upper);
  const folded = writtenInterval(low, pair.foldedUpper);
  return {
    fullNumber: row.fullNumber === full.number, fullQuality: row.fullQuality === full.quality,
    foldedNumber: row.foldedNumber === folded.number, foldedQuality: row.foldedQuality === folded.quality,
  };
}

export function grade(id, draft) {
  const study = getStudy(id);
  if (!validDraft(study, draft)) return null;
  const complete = draft.reason !== null && pairIds.every(pair => fields.every(field => draft[pair][field] !== null));
  const [a, b] = study.pairs.map(pair => compare(study.low, pair, draft[pair.id]));
  const reason = draft.reason === reasonId;
  return freeze({ complete, a, b, reason, passed: complete && reason && [...Object.values(a), ...Object.values(b)].every(Boolean) });
}

function event(id, value, atMs, endMs) {
  const { midi, hz } = value;
  return {
    id, role: 'note', midi, hz, atMs, endMs, startSample: atMs * samplesPerMs, endSample: endMs * samplesPerMs,
    attackMs: 10, releaseMs: 24, gain: .13, wave: 'sine',
  };
}

export function auditionPlan(id, pair, view = 'full') {
  const study = getStudy(id);
  if (!study || !pairIds.includes(pair) || !views.includes(view)) return null;
  const row = study.pairs.find(candidate => candidate.id === pair);
  const top = view === 'fold' ? row.foldedUpper : row.upper;
  return freeze({
    caseId: id, pair, view, sampleRate, durationMs, durationSamples: durationMs * samplesPerMs,
    events: [event('lower', study.low, 80, 330), event('upper', top, 400, 720)],
  });
}
