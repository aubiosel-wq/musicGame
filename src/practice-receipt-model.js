// User-retained result labels for two original local exercises, not research
// records, a portable save, a credential, or evidence that anyone heard audio.
export const PRACTICE_ROOMS = Object.freeze(['vowel-resonance-bridge', 'balinese-three-tone-interlock']);
export const PRACTICE_PHASES = Object.freeze(['guide', 'transfer']);
export const PRACTICE_PREFIX = 'overtone-practice-receipt-v1:';
export const PRACTICE_RECEIPT_MAX_CHARS = 512;
const REVISION = Object.freeze({
  'vowel-resonance-bridge': 'M199-v1',
  'balinese-three-tone-interlock': 'M200-v1',
});
const RESONANCE = PRACTICE_ROOMS[0], INTERLOCK = PRACTICE_ROOMS[1];
const FIELDS = Object.freeze(['version', 'caseRevision', 'room', 'phase', 'route', 'result', 'savedAt']);
const DONE = 'completed-comparison', NUMERIC = 'numeric-reference', NOTATED = 'notated-reference';
const MATCHED = 'matched', NEEDS_REVISION = 'needs-revision';
const MIN_DATE = Date.UTC(2024, 0, 1), MAX_DATE = Date.UTC(2100, 0, 1);
const issued = new WeakSet();

const isRoom = room => PRACTICE_ROOMS.includes(room);
const isPhase = phase => PRACTICE_PHASES.includes(phase);
const dateOK = now => Number.isSafeInteger(now) && now >= MIN_DATE && now < MAX_DATE;
const shape = (value, keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const acceptsRoute = (room, route) =>
  route === DONE || (room === RESONANCE && route === NUMERIC) || (room === INTERLOCK && route === NOTATED);
const routeFor = (room, evidence) => evidence === 'audio-comparison' ? DONE :
  room === RESONANCE && evidence === 'numeric-comparison' ? NUMERIC :
  room === INTERLOCK && evidence === 'notated' ? NOTATED : null;

export function practiceReceiptKey(room, phase) {
  return isRoom(room) && isPhase(phase) ? PRACTICE_PREFIX + room + ':' + phase : null;
}

const CHECKS = Object.freeze({
  [RESONANCE]: Object.freeze(['integrity', 'axis', 'untouched', 'direction', 'placement', 'profile']),
  [INTERLOCK]: Object.freeze(['integrity', 'count', 'coverage', 'overlap', 'pitch', 'silence', 'roles',
    'sharedMiddle', 'cue', 'landing']),
});
// The pin is deliberate: a future exercise revision needs an explicit compatibility
// choice. Check only public immutable score identity, never store any score or answer.
const SOURCE_PITCHES = Object.freeze({guide: Object.freeze([50, 57]), transfer: Object.freeze([55, 62, 58])});
const COUNT = Object.freeze({guide: 16, transfer: 18});
function matchesCase(room, phase, report) {
  if (room === RESONANCE) {
    const midi = SOURCE_PITCHES[phase];
    return Array.isArray(report.rows) && report.rows.length === midi.length &&
      midi.every((n, i) => report.rows[i]?.midi === n && report.rows[i]?.id === 'n' + (i + 1));
  }
  return Array.isArray(report.ticks) && report.ticks.length === COUNT[phase] &&
    Array.from({length: COUNT[phase]}, (_, i) => i).every(i => report.ticks[i]?.tick === i);
}

// Call only from the controller's actual Check branch, *after* its per-case
// complete-playback/explicit-reference guard. An AudioContext clock is not a
// hearing or device measurement. This brand prevents writing arbitrary plain
// receipt objects by app mistakes; client data is not a security credential.
export function createPracticeCandidate(room, phase, report, {attempted = false} = {}) {
  if (!isRoom(room) || !isPhase(phase) || attempted !== true) return null;
  try {
    if (!report || report.hearingVerified !== false || report.performanceMeasured !== false ||
      typeof report.pass !== 'boolean' || !shape(report.checks, CHECKS[room]) ||
      report.checks.integrity !== true || !matchesCase(room, phase, report)) return null;
    const flags = CHECKS[room].map(key => report.checks[key]);
    if (!flags.every(flag => typeof flag === 'boolean') || report.pass !== flags.every(Boolean)) return null;
    const route = routeFor(room, report.evidence);
    if (!route) return null;
    const candidate = Object.freeze({room, phase, route, result: report.pass ? MATCHED : NEEDS_REVISION});
    issued.add(candidate);
    return candidate;
  } catch { return null; }
}

// Discard on any draft/evidence/case change or interrupted Check. This also
// invalidates a stale button callback that still retains the old object.
export const discardPracticeCandidate = candidate => issued.delete(candidate);

function decode(room, phase, raw) {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > PRACTICE_RECEIPT_MAX_CHARS) return null;
  try {
    const value = JSON.parse(raw);
    if (!shape(value, FIELDS) || value.version !== 1 || value.caseRevision !== REVISION[room] ||
      value.room !== room || value.phase !== phase || !acceptsRoute(room, value.route) ||
      ![MATCHED, NEEDS_REVISION].includes(value.result) || !dateOK(value.savedAt)) return null;
    return Object.freeze({version: 1, caseRevision: value.caseRevision, room, phase,
      route: value.route, result: value.result, savedAt: value.savedAt});
  } catch { return null; }
}

export function readPracticeReceipts(storage, room) {
  const records = [], unreadable = [];
  if (!isRoom(room)) return {status: 'invalid-room', records, unreadable};
  let status = 'ok';
  for (const phase of PRACTICE_PHASES) {
    let raw;
    try { raw = storage.getItem(practiceReceiptKey(room, phase)); }
    catch { status = 'unavailable'; continue; }
    if (raw === null) continue;
    const record = decode(room, phase, raw);
    if (record) records.push(record);
    else unreadable.push(phase);
  }
  return {status, records, unreadable};
}

export function savePracticeReceipt(storage, candidate, {now = Date.now()} = {}) {
  if (!issued.has(candidate)) return {status: 'invalid-candidate', record: null};
  if (!dateOK(now)) return {status: 'invalid-date', record: null};
  const {room, phase, route, result} = candidate;
  const record = Object.freeze({version: 1, caseRevision: REVISION[room], room, phase, route, result, savedAt: now});
  const key = practiceReceiptKey(room, phase), raw = JSON.stringify(record);
  try {
    storage.setItem(key, raw);
    if (storage.getItem(key) !== raw) return {status: 'unavailable', record: null};
    issued.delete(candidate);
    return {status: 'saved', record};
  } catch { return {status: 'unavailable', record: null}; }
}

export function clearPracticeReceipts(storage, room) {
  const cleared = [], pending = [];
  if (!isRoom(room)) return {status: 'invalid-room', cleared, pending};
  for (const phase of PRACTICE_PHASES) {
    const key = practiceReceiptKey(room, phase);
    try {
      storage.removeItem(key);
      if (storage.getItem(key) === null) cleared.push(phase);
      else pending.push(phase);
    } catch { pending.push(phase); }
  }
  const status = pending.length === 0 ? 'cleared' : cleared.length ? 'partial' : 'unavailable';
  return {status, cleared, pending};
}
