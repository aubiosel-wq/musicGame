// Schematic practice of the Spanish intervocalic tap/trill contrast, not
// recorded speech, singing diction assessment or prescribed physical timing.
// Open University, Teaching Spanish pronunciation §5–5.1:
// https://www.open.edu/openlearn/mod/oucontent/view.php?id=106240&section=_unit5.6
const takes = Object.freeze(['tap', 'trill']);
const categories = Object.freeze([
  { id: 'tap', label: '单击 /ɾ/' }, { id: 'trill', label: '颤音 /r/' },
]);
const patternLabels = {
  single: '一次短接触', repeated: '三次分开的短接触', held: '一次持续接触',
  shifted: '三次短接触，中间位置移动', 'single-early': '一次靠前的短接触',
};
const word = (text, meaning, ipa) => ({ text, meaning, ipa });
const intervals = pairs => pairs.map(([atMs, endMs]) => ({ atMs, endMs }));
function study(id, title, meter, durationMs, onsetMs, delta, endMs, vowels, midi, words, contacts, shiftedMiddle, pianoMidi) {
  const [first, middle, last] = contacts;
  const held = [last[1] - 3 * (last[1] - last[0]), last[1]];
  const pulse = durationMs / 4;
  return {
    id, title, meter, durationMs, onsetMs, endMs, syntheticOnly: true,
    pronunciationAssessed: false, onsetOptions: [onsetMs - delta, onsetMs, onsetMs + delta],
    words, categoryOptions: categories,
    patternOptions: Object.entries({
      single: [last], repeated: [first, middle, last], held: [held],
      shifted: [first, shiftedMiddle, last], 'single-early': [middle],
    }).map(([id, pairs]) => ({ id, label: patternLabels[id], closures: intervals(pairs) })),
    notes: [
      { id: 'v1', vowel: vowels[0], midi: midi[0], atMs: 0, endMs: onsetMs },
      { id: 'v2', vowel: vowels[1], midi: midi[1], atMs: onsetMs, endMs },
    ],
    beats: pianoMidi.map((midi, i) => ({ atMs: i * pulse, midi })),
  };
}
const studies = {
  guide: study('guide', '同一落拍：一次接触与反复接触', '4/4', 1440, 720, 36, 1260, ['e', 'o'], [60, 62],
    { tap: word('pero', '但是', '/ˈpeɾo/'), trill: word('perro', '狗', '/ˈpero/') },
    [[626, 638], [650, 662], [674, 686]], [656, 668], [48, 55, 52, 55]),
  transfer: study('transfer', '换词、换音高：守住下一元音', '4/4', 1680, 840, 40, 1470, ['a', 'o'], [65, 64],
    { tap: word('caro', '贵的', '/ˈkaɾo/'), trill: word('carro', '车辆', '/ˈkaro/') },
    [[752, 766], [780, 794], [808, 822]], [786, 800], [53, 60, 57, 60]),
};
const find = id => typeof id === 'string' && Object.hasOwn(studies, id) ? studies[id] : null;
const copyRows = rows => rows.map(row => ({ ...row }));
const copyPatterns = rows => rows.map(row => ({ ...row, closures: copyRows(row.closures) }));
export function getStudy(id) {
  const s = find(id);
  if (!s) return null;
  return { ...s, onsetOptions: [...s.onsetOptions], notes: copyRows(s.notes), beats: copyRows(s.beats),
    words: { tap: { ...s.words.tap }, trill: { ...s.words.trill } }, categoryOptions: copyRows(s.categoryOptions),
    patternOptions: copyPatterns(s.patternOptions) };
}
const fields = ['category', 'pattern', 'onsetMs'];
const blank = () => ({ category: null, pattern: null, onsetMs: null });
const allowed = (s, field, value) => value === null ||
  (field === 'category' && takes.includes(value)) ||
  (field === 'pattern' && s.patternOptions.some(p => p.id === value)) ||
  (field === 'onsetMs' && s.onsetOptions.includes(value));
export function emptyDraft(id) {
  return find(id) ? { study: id, takes: { tap: blank(), trill: blank() } } : null;
}
function read(s, draft) {
  const result = emptyDraft(s.id);
  if (draft?.study !== s.id) return result;
  for (const take of takes) {
    const row = draft.takes?.[take];
    for (const field of fields) if (allowed(s, field, row?.[field])) result.takes[take][field] = row[field];
  }
  return result;
}
export function update(id, draft, action) {
  const { take, field, value } = action ?? {};
  const s = find(id);
  if (!s) return null;
  const result = read(s, draft);
  if (takes.includes(take) && fields.includes(field) && allowed(s, field, value)) result.takes[take][field] = value;
  return result;
}

const targetPattern = take => take === 'tap' ? 'single' : 'repeated';
const pattern = (s, id) => s.patternOptions.find(p => p.id === id);
function plan(s, mode, patternId, onsetMs) {
  const audible = mode !== 'accompaniment';
  const notes = audible ? copyRows(s.notes) : [];
  if (audible) {
    notes[0].endMs = onsetMs;
    notes[1].atMs = onsetMs;
  }
  return { id: s.id, mode, durationMs: s.durationMs, onsetMs: audible ? onsetMs : null,
    notes, closures: audible ? copyRows(pattern(s, patternId).closures) : [], beats: copyRows(s.beats),
    syntheticOnly: true };
}
export function auditionPlan(id, mode, draft = null) {
  const s = find(id);
  if (!s) return null;
  if (mode === 'accompaniment') return plan(s, mode, null, null);
  if (takes.includes(mode)) return plan(s, mode, targetPattern(mode), s.onsetMs);
  const take = typeof mode === 'string' && mode.startsWith('draft-') ? mode.slice(6) : null;
  if (!takes.includes(take)) return null;
  const row = read(s, draft).takes[take];
  if (row.pattern === null || row.onsetMs === null) return null;
  return plan(s, mode, row.pattern, row.onsetMs);
}
function check(s, take, row) {
  const expected = pattern(s, targetPattern(take)).closures;
  const actual = pattern(s, row.pattern)?.closures ?? null;
  const categoryPass = row.category === take;
  const countPass = actual?.length === expected.length;
  const timingsSeen = !!actual && actual.length === expected.length &&
    actual.every(({ atMs, endMs }, i) => atMs === expected[i].atMs && endMs === expected[i].endMs);
  const vowelPass = row.onsetMs === s.onsetMs;
  const complete = fields.every(field => row[field] !== null);
  return { complete, pass: complete && categoryPass && countPass && timingsSeen && vowelPass,
    categoryPass, countPass, timingPass: timingsSeen, vowelPass, contactCount: actual?.length ?? null,
    landedOnsetMs: row.onsetMs, expectedOnsetMs: s.onsetMs };
}
export function grade(id, draft) {
  const s = find(id);
  if (!s) return null;
  const rows = read(s, draft).takes;
  const results = { tap: check(s, 'tap', rows.tap), trill: check(s, 'trill', rows.trill) };
  return { id, complete: takes.every(t => results[t].complete), pass: takes.every(t => results[t].pass), takes: results };
}
