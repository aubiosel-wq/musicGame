// Original C/F classroom studies. The public model has no completed upper line.
// OMT 2e §2.6: Gotham & Shaffer (chapter; collective OMT volume).
// John Paul Ito, Fifth Species Notes (Carnegie Mellon): mixed values and beat-3 resolution.
// Local quarter-note-floor rubric, not copied notation or a universal historic style.
export const SOURCES = Object.freeze({
  omt: 'https://human.libretexts.org/Bookshelves/Music/Music_Theory/Open_Music_Theory_2e_(Gotham_et_al.)/02:_Counterpoint_and_Galant_Schemas/2.06:_Fifth-Species_Counterpoint',
  ito: 'https://www.andrew.cmu.edu/user/johnito/music_theory/CTP/species/5thSpecies.pdf',
});
const freeze = Object.freeze;
export const BEATS_PER_BAR = 4;
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const CONS = new Set([0, 3, 4, 7, 8, 9]);
const PATTERNS = new Set(['4', '2,2', '2,1,1', '1,1,2', '1,1,1,1']);
const LENGTHS = new Set([1, 2, 4]);
const perfect = c => c === 0 || c === 7;
const modulus = n => ((n % 12) + 12) % 12;
const pc = (upper, lower) => modulus(upper - lower);
const sameDirection = (a, b) => a * b > 0;
const frequencies = midi => 440 * 2 ** ((midi - 69) / 12);
const stopAt = n => n.at + n.length;
const pitchNames = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

export const RULES = freeze([
  '本题只做两声部、上方旋律、四分音或更长的混合种类，不包括八分音、装饰延宕或所有历史风格。',
  '低声部每小节四拍。每小节从规定的四拍组合选择；全音符从第1拍、二分音符从第1或3拍开始。若用两个四分后接弱二分，必须真正连到下小节同音二分。',
  '除终止全音外，须另有完整全音、至少一个两侧均不连的二分音，以及第2或第4拍的一个单四分经过音。经过音由前后协和的上声部同向级进。',
  '所求延宕必须先协和，越线不重击同音，在下拍成为不协和，并于第3拍向下一级解决；本题收4–3或7–6。协和切分可写，但不满足延宕要求。',
  '开始于上方纯五度或八度，最后以相反方向级进到全音符纯八度。声部不相交，间距最多纯十二度；核对实际越线进入纯音程。纯四、纯五跳进后反向级进，至多一次同音重新起音。',
]);

function makeRound(id, kind, key, tonic, tempo, range, cantus, guideMarker) {
  return freeze({ id, kind, key, tonic, tempo, range: freeze(range), cantus: freeze(cantus), bars: cantus.length, guideMarker });
}
export const ROUNDS = freeze({
  guide: makeRound('guide', 'guide', 'C大调', 48, 82, [55,77], [48,50,52,50,53,52,50,48], 12),
  transfer: makeRound('transfer', 'transfer', 'F大调', 53, 94, [60,79], [53,55,58,57,55,57,52,53], null),
});
const rounds = new Set(Object.values(ROUNDS));
const sheetCache = new Map();
function assertRound(round) {
  if (!rounds.has(round)) throw new RangeError('Select an original florid study');
}
const totalTicks = round => round.bars * BEATS_PER_BAR;
function ordinal(round, midi) {
  if (!Number.isSafeInteger(midi)) return null;
  const relative = midi - round.tonic, index = MAJOR.indexOf(modulus(relative));
  return index < 0 ? null : Math.floor(relative / 12) * MAJOR.length + index;
}
const isPitch = (r, midi) => Number.isSafeInteger(midi) && midi >= r.range[0] && midi <= r.range[1] && ordinal(r, midi) !== null;
const stepSize = (round, a, b) => ordinal(round, b) - ordinal(round, a);
const isCon = (midi, bass) => midi > bass && midi - bass <= 19 && CONS.has(pc(midi, bass));
export function pitchOptions(round) {
  assertRound(round);
  const [lo, hi] = round.range;
  return freeze(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).filter(n => isPitch(round, n))
    .map(midi => freeze({ midi, name: pitchNames[modulus(midi)] + (Math.floor(midi / 12) - 1) })));
}
export function scoreSheet(round) {
  assertRound(round);
  if (!sheetCache.has(round)) sheetCache.set(round, freeze(round.cantus.map((midi, bar) =>
    freeze({ bar, at: bar * BEATS_PER_BAR, length: BEATS_PER_BAR, midi }))));
  return sheetCache.get(round);
}
export const emptyDraft = () => ({ notes: [], anchor: null });

function normalized(round, draft) {
  const notes = [], issues = [];
  if (!draft || !Array.isArray(draft.notes) || draft.notes.length > totalTicks(round)) {
    return { notes, issues: [{ code: 'draft-shape', at: null }] };
  }
  for (const item of draft.notes) {
    const at = Number.isSafeInteger(item?.at) ? item.at : null;
    if (at === null || at < 0 || at >= totalTicks(round) || !LENGTHS.has(item.length) ||
        at + item.length > totalTicks(round) || Math.floor(at / BEATS_PER_BAR) !== Math.floor((at + item.length - 1) / BEATS_PER_BAR)) {
      issues.push({ code: 'note-window', at }); continue;
    }
    if ((item.length === 4 && at % BEATS_PER_BAR !== 0) ||
        (item.length === 2 && at % 2 !== 0)) {
      issues.push({ code: 'duration-off-grid', at }); continue;
    }
    if (typeof item.tie !== 'boolean') {
      issues.push({ code: 'tie-flag', at }); continue;
    }
    notes.push({ at, length: item.length, midi: item.midi, tie: item.tie });
  }
  notes.sort((a, b) => a.at - b.at);
  for (let i = 1; i < notes.length; i += 1) {
    if (notes[i].at < stopAt(notes[i - 1]))
      issues.push({ code: 'overlap', at: notes[i].at, related: notes[i - 1].at });
  }
  return { notes, issues };
}
function validLink(round, left, right) {
  return !!(left?.tie && right && left.length === 2 && left.at % BEATS_PER_BAR === 2 &&
    right.length === 2 && right.at === stopAt(left) && left.midi === right.midi && isPitch(round, left.midi));
}
function soundRows(round, notes, reattackAt = null) {
  const events = [];
  for (let i = 0; i < notes.length; i += 1) {
    const row = notes[i];
    if (!isPitch(round, row.midi)) continue;
    if (validLink(round, notes[i - 1], row) && row.at !== reattackAt) {
      events[events.length - 1].length += row.length;
    } else {
      events.push({ at: row.at, length: row.length, midi: row.midi });
    }
  }
  return events;
}
function suspensionKind(upper, below, resolve) {
  const clash = pc(upper, below), resolution = pc(resolve, below);
  if (clash === 5 && (resolution === 3 || resolution === 4)) return '4–3';
  if ((clash === 10 || clash === 11) && (resolution === 8 || resolution === 9)) return '7–6';
  return null;
}
const isAnchor = (round, at) => Number.isSafeInteger(at) && at >= BEATS_PER_BAR &&
  at < totalTicks(round) - BEATS_PER_BAR && at % BEATS_PER_BAR === 0;

export function grade(round, draft) {
  const sheet = scoreSheet(round);
  const { notes, issues: malformed } = normalized(round, draft);
  const checks = { notation: true, coverage: true, pitches: true, structure: true, melody: true, independence: true,
    cadence: true, mix: true, prepared: true, anchor: true };
  const evidence = { suspensions: [], syncopations: [], passing: [] };
  const issues = [];
  function report(check, code, at, related) {
    checks[check] = false;
    issues.push({ check, code, at, ...(related === undefined ? {} : { related }) });
  }
  for (const { code, at, related } of malformed) report('notation', code, at, related);
  if (malformed.length) {
    // Null means not evaluated: malformed geometry cannot substantiate any musical result.
    for (const key of Object.keys(checks)) if (key !== 'notation') checks[key] = null;
    return { pass: false, checks, issues, evidence };
  }
  const bassAt = at => round.cantus[Math.floor(at / BEATS_PER_BAR)];
  const inKey = n => !!n && isPitch(round, n.midi);
  const con = n => inKey(n) && isCon(n.midi, bassAt(n.at));
  const rowsAt = new Map(notes.map((n, i) => [n.at, i]));
  const limit = totalTicks(round);

  let expectedAt = 0;
  for (const n of notes) {
    if (n.at > expectedAt) report('coverage', 'empty-span', expectedAt, n.at);
    expectedAt = stopAt(n);
  }
  if (expectedAt < limit) report('coverage', 'empty-span', expectedAt, limit);

  for (const s of sheet) {
    const cluster = notes.filter(n => n.at >= s.at && n.at < s.at + s.length);
    if (cluster.reduce((a, n) => a + n.length, 0) !== s.length) continue;
    const label = cluster.map(n => n.length).join(',');
    if (!PATTERNS.has(label)) report('notation', 'bar-rhythm', s.at);
    if (label === '1,1,2') {
      const last = cluster[cluster.length - 1];
      if (!validLink(round, last, notes[rowsAt.get(last.at) + 1]))
        report('notation', 'weak-half-must-continue', last.at, s.at + s.length);
    }
  }
  const first = notes[0], last = notes[notes.length - 1], penultimate = notes[notes.length - 2];
  if (first?.at === 0 && inKey(first) && ![7, 12].includes(first.midi - sheet[0].midi))
    report('cadence', 'opening-perfect', 0);
  const finalTick = limit - BEATS_PER_BAR;
  if (!inKey(last) || last.at !== finalTick || last.length !== BEATS_PER_BAR || last.tie ||
      last.midi - sheet[sheet.length - 1].midi !== 12) {
    report('cadence', 'ending-octave-whole', finalTick);
  } else if (!inKey(penultimate) || stopAt(penultimate) !== finalTick ||
      last.midi - penultimate.midi !== (sheet[sheet.length - 1].midi < sheet[sheet.length - 2].midi ? 1 : -2)) {
    report('cadence', 'ending-contrary-step', finalTick, penultimate?.at);
  }
  for (let i = 0; i < notes.length; i += 1) {
    const prev = notes[i - 1], n = notes[i], next = notes[i + 1], lower = bassAt(n.at);
    const beat = n.at % BEATS_PER_BAR;
    if (n.tie && !validLink(round, n, next))
      report('notation', 'tie-destination', n.at, next?.at);
    if (!inKey(n)) { report('pitches', 'outside-key-or-range', n.at); continue; }
    const interval = n.midi - lower;
    if (interval <= 0 || interval > 19) {
      report('structure', 'voice-order-or-span', n.at); continue;
    }
    const isLinked = validLink(round, prev, n);
    if (con(n)) {
      if (isLinked && con(prev)) evidence.syncopations.push({ at:n.at, prepAt:prev.at, midi:n.midi });
    } else if (beat === 0) {
      const kind = inKey(next) ? suspensionKind(n.midi, lower, next.midi) : null;
      if (isLinked && con(prev) && kind && next.at === n.at + 2 && con(next) &&
          stepSize(round, n.midi, next.midi) === -1) {
        evidence.suspensions.push({ at:n.at, prepAt:prev.at, resolveAt:next.at, kind, midi:n.midi, resolveMidi:next.midi });
      } else report('structure', 'unprepared-accented-dissonance', n.at, prev?.at);
    } else {
      const approach = con(prev) ? stepSize(round, prev.midi, n.midi) : null;
      const exit = con(next) ? stepSize(round, n.midi, next.midi) : null;
      if ((beat === 1 || beat === 3) && n.length === 1 && con(prev) && con(next) &&
          stopAt(prev) === n.at && next.at === stopAt(n) && Math.abs(approach) === 1 && approach === exit) {
        evidence.passing.push({ at:n.at, fromAt:prev.at, toAt:next.at });
      } else report('structure', 'unlicensed-weak-dissonance', n.at, prev?.at);
    }
    if (!beat && n.at > 0 && inKey(prev) && stopAt(prev) === n.at) {
      const earlierLower = bassAt(prev.at), move = n.midi - prev.midi, bassMove = lower - earlierLower;
      if (n.midi < earlierLower || lower > prev.midi)
        report('independence', 'voice-overlap', n.at, prev.at);
      if (con(n) && perfect(pc(n.midi, lower))) {
        if (con(prev) && pc(n.midi, lower) === pc(prev.midi, earlierLower))
          report('independence', 'consecutive-perfects', n.at, prev.at);
        else if (sameDirection(move, bassMove)) report('independence', 'similar-into-perfect', n.at, prev.at);
      }
    }
  }
  const actual = soundRows(round, notes);
  let repeats = 0;
  for (let i = 1; i < actual.length; i += 1) {
    const a = actual[i - 1], b = actual[i], next = actual[i + 1];
    if (stopAt(a) !== b.at) continue;
    const melodic = b.midi - a.midi;
    if (!melodic && ++repeats > 1) report('melody', 'too-many-reattacks', b.at, a.at);
    if (![0,1,2,3,4,5,7].includes(Math.abs(melodic))) report('melody', 'unsupported-leap', b.at, a.at);
    if (Math.abs(melodic) >= 5 && next && stopAt(b) === next.at &&
        (Math.abs(stepSize(round, b.midi, next.midi)) !== 1 || !sameDirection(-melodic, next.midi - b.midi)))
      report('melody', 'leap-recovery', next.at, b.at);
  }
  if (!notes.some(n => inKey(n) && n.length === 4 && n.at < finalTick))
    report('mix', 'interior-whole-needed', null);
  if (!notes.some((n, i) => inKey(n) && n.length === 2 && !validLink(round, notes[i - 1], n) && !validLink(round, n, notes[i + 1])))
    report('mix', 'untied-half-needed', null);
  if (!evidence.passing.length) report('mix', 'weak-quarter-passing-needed', null);
  if (!evidence.suspensions.length) report('prepared', 'genuine-suspension-needed', null);

  const anchor = draft.anchor ?? round.guideMarker;
  if (!isAnchor(round, anchor)) report('anchor', 'choose-structural-downbeat', null);
  else if (round.guideMarker !== null && anchor !== round.guideMarker)
    report('anchor', 'guide-target-downbeat', anchor, round.guideMarker);
  else if (!evidence.suspensions.some(e => e.at === anchor))
    report('anchor', 'not-that-suspension', anchor);
  return { pass: Object.values(checks).every(Boolean), checks, issues, evidence };
}

export function auditionPlan(round, draft = emptyDraft(), { voices = ['cantus', 'counterpoint'], reattackAt = null } = {}) {
  const sheet = scoreSheet(round), step = 60 / round.tempo;
  if (!Array.isArray(voices) || !voices.length || voices.some(v => !['cantus', 'counterpoint'].includes(v)))
    throw new RangeError('Select scheduled voice(s)');
  const tone = (voice, row) => ({
    start: row.at * step, end: stopAt(row) * step, hz: frequencies(row.midi),
    voice, midi: row.midi, kind:'tone', at:row.at, length:row.length, bar: Math.floor(row.at / BEATS_PER_BAR),
  });
  const events = voices.includes('cantus') ? sheet.map(n => tone('cantus', n)) : [];
  if (voices.includes('counterpoint')) {
    const found = normalized(round, draft);
    // Malformed geometry fails closed; a malformed tie alone is simply a new attack.
    if (!found.issues.length)
      events.push(...soundRows(round, found.notes, reattackAt).map(n => tone('counterpoint', n)));
  }
  events.sort((a, b) => a.at - b.at || (a.voice === b.voice ? 0 : a.voice === 'cantus' ? -1 : 1));
  return { seconds: totalTicks(round) * step, secondsPerTick:step, events };
}
