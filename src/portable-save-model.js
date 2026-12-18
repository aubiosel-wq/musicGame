import { COUNTERPOINT_STUDIES, INSTRUMENTS, RHYTHM_PROFILES, UPPER_PITCHES } from './campaign-model.js';
import { FIELD_STUDIES } from './field-studies.js';
import { GRADUATE_AWARDS, GRADUATE_MISSIONS } from './graduate-courses.js';
import { restoreGraduate } from './graduate-model.js';
import { ATLAS_STORAGE, atlasRooms } from './learning-atlas-model.js';
import { CHORDS, LESSONS, METERS, PRESETS, PROGRESSIONS, SCALES } from './music.js';
import { BAR_TICKS, PITCH_MAX, PITCH_MIN, VOICES, normalizeNotes } from './score-model.js';

export const ACADEMY_KEY = 'overtone-academy-v1';
export const ATLAS_KEY = ATLAS_STORAGE;
export const RECOVERY_KEY = 'overtone-portable-save-recovery-v1';
export const FORMAT = 'overtone-portable-save';
export const VERSION = 1;
export const MAX_BYTES = 128 * 1024;
const RECOVERY_LIMIT = MAX_BYTES * 3;
const keys = [ACADEMY_KEY, ATLAS_KEY];
const roomIds = atlasRooms(FIELD_STUDIES).map(({ id }) => id);
const categories = ['Intervals', 'Chords', 'Timbre', 'Rhythm'];
const experiments = ['Missing fundamental', 'Auditory masking'];
const missionIds = GRADUATE_MISSIONS.map(({ id }) => id);
const range = (length, map) => Array.from({ length }, (_, i) => map(i));
const awardIds = new Set([
  ...LESSONS.flatMap(({ labels }, i) => labels.map((_, j) => `rhythm-${i}-${j}`)),
  ...range(4, (i) => 'harmony-' + i), ...range(3, (i) => 'physics-' + i),
  ...range(6, (i) => 'notation-' + i),
  ...categories.map((item) => 'ear-' + item), ...experiments.map((item) => 'perception-' + item),
  ...['clave', 'aksak', 'form'].map((item) => 'library-listen-' + item),
  ...GRADUATE_AWARDS.map(({ key }) => key),
  'pitch-echo', 'pitch-compose', 'harmony-compose', 'counterpoint-consonance', 'counterpoint-motion',
  'library-expression', 'form-ternary', 'form-rondo', 'studio-export', 'studio-balance',
  'orchestration-registers', 'orchestration-balance', 'campaign-finale',
]);

export class PortableSaveError extends Error {
  constructor(code, field) {
    super(field ? `${code}: ${field}` : code);
    this.name = 'PortableSaveError';
    this.code = code;
    this.field = field;
  }
}
const fail = (code, field) => { throw new PortableSaveError(code, field); };
const plain = (v) => v !== null && typeof v === 'object' && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
const shape = (value, names) => plain(value) && Object.keys(value).length === names.length && names.every((key) => Object.hasOwn(value, key));
const allowed = (values) => new Set(values);
const one = (values) => { const set = allowed(values); return (v) => set.has(v); };
const integer = (low, high) => (v) => Number.isInteger(v) && v >= low && v <= high;
const number = (low, high) => (v) => Number.isFinite(v) && v >= low && v <= high;
const bool = (v) => typeof v === 'boolean';
const title = (v) => typeof v === 'string' && v.trim().length > 0 && v.length <= 56 && !/[\u0000-\u001f\u007f]/.test(v);
const list = (item, lo, hi = lo) => (value) => Array.isArray(value) && value.length >= lo &&
  value.length <= hi && [...value].every(item);
const unique = (item, max) => (value) => list(item, 0, max)(value) && new Set(value).size === value.length;
const nullable = (item) => (v) => v === null || item(v);
const all = (fields) => (value) => shape(value, Object.keys(fields)) && Object.entries(fields).every(([k, check]) => check(value[k]));
const octave = integer(-1, 1);
const part = all({ instrument: one(Object.keys(INSTRUMENTS)), octave, level: integer(28, 100) });
const chroma = integer(0, 11), chordName = one(Object.keys(CHORDS));
const midi = integer(PITCH_MIN, PITCH_MAX), knownRoom = one(roomIds), knownMission = one(missionIds);
const layout = all({ ternary: list(one(['', 'A', 'B']), 3), rondo: list(one(['', 'A', 'B', 'C']), 5) });
const note = all({ id: integer(1, Number.MAX_SAFE_INTEGER - 1024), voice: one(VOICES), midi,
  start: integer(0, BAR_TICKS - 1), length: integer(1, BAR_TICKS) });
const semanticSection = (value) => all({ notes: list(note, 0, BAR_TICKS * VOICES.length) })(value) &&
  normalizeNotes(value.notes).notes.length === value.notes.length;
// Older Academy drafts stored the two lines plus a timing profile; main.js still restores them.
const legacySection = all({ lower: list(nullable(midi), 4), upper: list(nullable(midi), 4), rhythm: one(Object.keys(RHYTHM_PROFILES)) });
const section = (value) => semanticSection(value) || legacySection(value);
const finale = all({
  title, bpm: one([64, 76, 88, 100, 112, 124, 136]), form: one(['ternary', 'rondo']), submitted: bool,
  layouts: layout, sections: all({ A: section, B: section, C: section }), ensemble: list(part, 3),
});
const upperPitch = nullable(one(UPPER_PITCHES));
const campaign = all({
  counterpoint: all(Object.fromEntries(Object.entries(COUNTERPOINT_STUDIES).map(([id, lesson]) => [id, list(upperPitch, lesson.lower.length)]))),
  orchestration: all({ registers: list(part, 3), balance: list(part, 3) }), form: layout, finale,
});
const validStars = (value, ids) => plain(value) && Object.keys(value).length <= ids.size &&
  Object.entries(value).every(([id, stars]) => ids.has(id) && integer(1, 3)(stars));
const graduate = (value) => {
  if (!shape(value, ['last', 'records', 'session']) || !nullable(knownMission)(value.last) ||
    !validStars(value.records, allowed(missionIds))) return false;
  if (value.session === null) return true;
  if (!shape(value.session, ['queue', 'scores']) || !list(knownMission, 4)(value.session.queue) ||
    new Set(value.session.queue).size !== 4 || !validStars(value.session.scores, allowed(value.session.queue))) return false;
  return restoreGraduate(value).session !== null;
};
const rhythm = all({
  preset: one([...Object.keys(PRESETS), 'custom']), bpm: integer(40, 240), meter: one(Object.keys(METERS)), swing: integer(50, 74),
  // Changing meter does not discard hidden hits in the original app.
  hits: list(unique(integer(0, 19), 20), 4), mutes: list(bool, 4),
  metronome: bool, lesson: integer(0, LESSONS.length - 1), visual: one(['grid', 'circle']),
});
const chordSlot = (v) => list(() => true, 3)(v) && chroma(v[0]) && chordName(v[1]) && integer(0, CHORDS[v[1]].length - 1)(v[2]);
const harmony = (v) => shape(v, ['root', 'quality', 'inversion', 'progression', 'custom']) &&
  chroma(v.root) && chordName(v.quality) && integer(0, CHORDS[v.quality].length - 1)(v.inversion) &&
  one([...Object.keys(PROGRESSIONS), 'custom'])(v.progression) &&
  (list(chordSlot, 4)(v.custom) || v.progression !== 'custom' && list(chordSlot, 0)(v.custom));
const academyFields = {
  muted: bool, earned: unique((award) => awardIds.has(award), awardIds.size), rhythm, harmony,
  pitch: all({ root: chroma, scale: one(Object.keys(SCALES)), reference: one([432, 440, 442]), melody: list(nullable(integer(60, 84)), 0, 16) }),
  physics: all({ mode: one(['Waveform', 'Beating', 'Standing wave']), wave: one(['sine', 'triangle', 'square', 'sawtooth']),
    hz: integer(55, 880), amplitude: number(.05, 1), detune: integer(1, 15), harmonic: integer(1, 6) }),
  ear: all({ category: one(categories), experiment: one(experiments) }),
  library: all({ dynamics: one(['Steady', 'Crescendo', 'Diminuendo']), articulation: one(['Legato', 'Detached', 'Staccato']),
    tempo: one([64, 96, 132]), example: one(['clave', 'aksak', 'form']), alternate: bool }),
  studio: all({ name: title, master: number(0, 1), timbre: one(['Warm', 'Soft', 'Bright']),
    mix: list(all({ level: number(0, 1), pan: number(-100, 100), mute: bool, solo: bool }), 4), clips: list(list(bool, 4), 4) }),
  campaign, graduate,
};
const atlas = (value) =>
  all({ last: nullable(knownRoom), visits: unique(knownRoom, roomIds.length),
    bookmarks: unique(knownRoom, roomIds.length), rehearsals: unique(knownRoom, roomIds.length) })(value) &&
  (value.visits.length ? value.visits.includes(value.last) : value.last === null);

function validateSave(value) {
  if (!plain(value) || value.format !== FORMAT) fail('format');
  if (value.version !== VERSION) fail('version');
  if (!shape(value, ['format', 'version', 'academy', 'atlas'])) fail('format');
  if (value.academy !== null) {
    if (!shape(value.academy, Object.keys(academyFields))) fail('format', 'academy');
    for (const [field, check] of Object.entries(academyFields)) if (!check(value.academy[field])) fail('format', 'academy.' + field);
  }
  if (value.atlas !== null && !atlas(value.atlas)) fail('format', 'atlas');
  return value;
}
const getSize = (text) => new TextEncoder().encode(text).length;
function parseJSON(text, limit, field) {
  if (typeof text !== 'string') fail('format', field);
  if (text.length > limit || getSize(text) > limit) fail('size', field);
  try { return JSON.parse(text); }
  catch { fail('format', field); }
}
export const decodeSave = (text) => validateSave(parseJSON(text, MAX_BYTES));
export function encodeSave(value) {
  const text = JSON.stringify(validateSave(value)) + '\n';
  if (getSize(text) > MAX_BYTES) fail('size');
  return text;
}
const validatePair = (pair) => Array.isArray(pair) && pair.length === 2 && pair.every((item) => item === null || typeof item === 'string');
const same = (a, b) => a.every((item, i) => item === b[i]);
const get = (storage, key) => {
  try { return storage.getItem(key); }
  catch { fail('storage'); }
};
const read = (storage) => keys.map((key) => get(storage, key));
function put(storage, key, raw) {
  if (raw === null) storage.removeItem(key);
  else storage.setItem(key, raw);
}
function fromPair(pair) {
  if (!validatePair(pair)) fail('format');
  const [academy, atlas] = pair;
  return validateSave({ format: FORMAT, version: VERSION,
    academy: academy === null ? null : parseJSON(academy, MAX_BYTES, 'academy'),
    atlas: atlas === null ? null : parseJSON(atlas, MAX_BYTES, 'atlas'),
  });
}
export const exportLocalSave = (storage) => encodeSave(fromPair(read(storage)));
export function exportRecoverySave(storage) {
  const raw = get(storage, RECOVERY_KEY);
  if (raw === null) return null;
  const prior = parseJSON(raw, RECOVERY_LIMIT);
  if (!shape(prior, ['version', 'destination']) || prior.version !== VERSION) fail('format');
  return encodeSave(fromPair(prior.destination));
}
export function summarizeSave({ academy, atlas }) {
  return {
    academy: academy && {
      draft: academy.campaign.finale.title, session: academy.studio.name, awards: academy.earned.length,
      missions: Object.keys(academy.graduate.records).length,
    },
    atlas: atlas && { visits: atlas.visits.length, bookmarks: atlas.bookmarks.length, rehearsals: atlas.rehearsals.length },
  };
}
export function previewImport(storage, text) {
  const source = decodeSave(text);
  const before = read(storage);
  let destination;
  try {
    destination = fromPair(before);
    // A destination that cannot make a valid recovery file must not be replaced.
    encodeSave(destination);
  } catch { fail('destination'); }
  const next = [source.academy, source.atlas].map((item) => item === null ? null : JSON.stringify(item));
  return Object.freeze({
    before: Object.freeze(before), next: Object.freeze(next),
    summary: { incoming: summarizeSave(source), destination: summarizeSave(destination) },
  });
}

export function replaceLocalSave(storage, plan) {
  if (!plan || !validatePair(plan.before) || !validatePair(plan.next)) fail('format');
  // Strictly revalidate the two fixed pairs even when this module is called without its UI.
  encodeSave(fromPair(plan.before));
  encodeSave(fromPair(plan.next));
  if (!same(read(storage), plan.before)) fail('conflict');
  if (same(plan.before, plan.next)) return false;
  const oldRecovery = get(storage, RECOVERY_KEY);
  const journal = JSON.stringify({ version: VERSION, destination: plan.before });
  if (getSize(journal) > RECOVERY_LIMIT) fail('size');
  try {
    storage.setItem(RECOVERY_KEY, journal);
    if (storage.getItem(RECOVERY_KEY) !== journal) fail('storage');
  } catch { fail('storage'); }

  const did = [], expected = [...plan.before];
  try {
    for (const [i, key] of keys.entries()) {
      if (storage.getItem(RECOVERY_KEY) !== journal || !same(read(storage), expected)) fail('conflict');
      if (expected[i] === plan.next[i]) continue;
      did.push(i);
      put(storage, key, plan.next[i]);
      expected[i] = plan.next[i];
    }
    if (storage.getItem(RECOVERY_KEY) !== journal || !same(read(storage), plan.next)) fail('conflict');
    return true;
  } catch (error) {
    let incomplete = false;
    for (const i of did.reverse()) {
      try {
        const actual = storage.getItem(keys[i]);
        if (actual === plan.before[i]) continue; // The attempted write itself may have failed.
        if (actual !== plan.next[i]) { incomplete = true; continue; } // Never erase another tab's value.
        put(storage, keys[i], plan.before[i]);
        if (storage.getItem(keys[i]) !== plan.before[i]) incomplete = true;
      } catch { incomplete = true; }
    }
    if (incomplete) fail('recovery');
    try {
      if (storage.getItem(RECOVERY_KEY) === journal) put(storage, RECOVERY_KEY, oldRecovery);
    } catch { /* Original values were restored; the extra recovery copy is still safe. */ }
    fail(error instanceof PortableSaveError && error.code === 'conflict' ? 'conflict' : 'storage');
  }
}
