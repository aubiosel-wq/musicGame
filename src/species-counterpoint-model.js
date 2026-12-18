// Original fixed-cantus classroom exercises. No institutional score or answer key.
export const SOURCES = Object.freeze({
  first: 'https://hybrid-pedagogy.github.io/openmusictheory/firstSpecies.html',
  third: 'https://openmusictheory.github.io/thirdSpecies.html',
});
export const TICKS_PER_BAR = 4;
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const consonances = new Set([0, 3, 4, 7, 8, 9]);
const imperfect = new Map([[3, 3], [4, 3], [8, 6], [9, 6]]);
const mod12 = n => ((n % 12) + 12) % 12;
const direction = Math.sign;
const frequency = midi => 440 * 2 ** ((midi - 69) / 12);
const intact = Object.freeze;
const pair = (a, b) => intact([a, b]);
const pitchClass = (upper, lower) => mod12(upper - lower);
const isPerfect = c => c === 0 || c === 7;

export const RULES = intact({
  common: intact([
    '上方一声部；使用指定大调的音阶。开头选上方纯五度或八度，最后以八度和反向级进收束。',
    '避免声部交叉、越过对方上一个音，以及实际同向进入纯五度或八度；不连续使用同类纯五度或八度（包括复音程）。',
    '本练习将上下声部间距限制在纯十二度以内。两线最高点不得同小节；上声部以一个最高音和适当的小跳保持独立。',
  ]),
  first: intact([
    '每小节一个全音符，所有合响都须协和。允许至多一次连续同音；同类三度或六度最多连续三次。这里的小跳最多纯五度。',
  ]),
  third: intact([
    '最后小节为全音符；此前每小节四个四分音符。本练习从第 1 拍起，不使用开始休止、同音连续反复、转音或连续经过不协和。',
    '每小节第 1 拍必须协和；本题也不使用中途同度。第 2–4 拍可使用单个经过音（同向两次级进）或辅助音（级进离开后回到原音），前后须按各自当时的低音构成协和。',
    '双辅助音占据同一小节：第 1、4 拍同一个协和音，第 2、3 拍取它两侧各一个音阶级并都不协和；第 4 拍到下一小节第 1 拍必须继续同方向级进。至少写一处双辅助和一处单个经过或辅助音。',
    '本题的小跳最多纯四度；纯四度与纯五度的大跳都要反向级进补偿。跨小节按实际两音和底声部检查，额外核对结构拍的同类纯音程及三度/六度连续性。',
  ]),
});
const cfGuide = intact([48, 52, 50, 55, 53, 52, 50, 48]); // C3 E3 D3 G3 F3 E3 D3 C3, re–do
const cfTransfer = intact([55, 57, 60, 59, 62, 60, 59, 54, 55]); // G3 A3 C4 B3 D4 C4 B3 F♯3 G3, ti–do
function makeRound(id, kind, species, key, tonic, tempo, range, cantus) {
  return intact({ id, kind, species, key, tonic, tempo, range, cantus, bars: cantus.length });
}
export const ROUNDS = intact({
  guideFirst: makeRound('guide-first', 'guide', 'first', 'C大调', 48, 86, pair(55, 76), cfGuide),
  transferFirst: makeRound('transfer-first', 'transfer', 'first', 'G大调', 55, 96, pair(62, 83), cfTransfer),
  guideThird: makeRound('guide-third', 'guide', 'third', 'C大调', 48, 86, pair(55, 76), cfGuide),
  transferThird: makeRound('transfer-third', 'transfer', 'third', 'G大调', 55, 96, pair(62, 83), cfTransfer),
});
const rounds = new Set(Object.values(ROUNDS));
const assertRound = round => {
  if (!rounds.has(round)) throw new RangeError('Use an original ROUNDS member');
};
function scaleOrdinal(round, midi) {
  if (!Number.isInteger(midi)) return null;
  const relative = midi - round.tonic, degree = MAJOR.indexOf(mod12(relative));
  return degree < 0 ? null : Math.floor(relative / 12) * 7 + degree;
}
export function pitchOptions(round) {
  assertRound(round);
  const [lo, hi] = round.range;
  return intact(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)
    .filter(midi => scaleOrdinal(round, midi) !== null)
    .map(midi => intact({ midi, name: ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][mod12(midi)] + (Math.floor(midi / 12) - 1) })));
}
const slotCache = new Map();
export function scoreSlots(round) {
  assertRound(round);
  if (!slotCache.has(round)) {
    const slots = [];
    for (let bar = 0; bar < round.bars; bar += 1) {
      const quartered = round.species === 'third' && bar + 1 < round.bars;
      for (let beat = 0; beat < (quartered ? TICKS_PER_BAR : 1); beat += 1) {
        const at = bar * TICKS_PER_BAR + beat;
        slots.push(intact({ i: slots.length, bar, beat, at, length: quartered ? 1 : TICKS_PER_BAR, cantusMidi: round.cantus[bar] }));
      }
    }
    slotCache.set(round, intact(slots));
  }
  return slotCache.get(round);
}
export const emptyDraft = round => scoreSlots(round).map(() => null);
function isPitch(round, x) {
  return Number.isInteger(x) && x >= round.range[0] && x <= round.range[1] && scaleOrdinal(round, x) !== null;
}
function sameDirection(a, b) {
  return direction(a) !== 0 && direction(a) === direction(b);
}
function melodicConsonance(p0, p1, maxSemitones) {
  const semitones = Math.abs(p1 - p0);
  return semitones <= maxSemitones && [0, 1, 2, 3, 4, 5, 7].includes(semitones);
}
function countsFor(round) {
  return round.species === 'third' ? { doubleNeighbor: 1, single: 1 } : { doubleNeighbor: 0, single: 0 };
}

export function grade(round, draft) {
  const slots = scoreSlots(round), n = slots.length, isThird = round.species === 'third';
  // Grade only the user's exact-length draft; never accept alternative onset or note lengths.
  const written = Array.isArray(draft) ? draft : [];
  const checks = { complete: true, pitches: true, cadence: true, structure: true, melody: true, independence: true, dissonance: true, requirements: true };
  const issues = [];
  const issue = (check, code, indices, detail) => {
    checks[check] = false;
    issues.push({ check, code, indices, ...(detail === undefined ? {} : { detail }) });
  };
  if (written.length !== n) issue('complete', 'slot-count', [], n);
  const p = Array.from({ length: n }, (_, i) => written[i]);
  const pitchOK = p.map((x, i) => {
    if (x == null) { issue('complete', 'missing-note', [i]); return false; }
    const legal = isPitch(round, x);
    if (!legal) issue('pitches', 'out-of-key-or-range', [i]);
    return legal;
  });
  const ordinal = p.map((x, i) => pitchOK[i] ? scaleOrdinal(round, x) : null);
  const degreeDelta = (a, b) => ordinal[a] === null || ordinal[b] === null || ordinal[a] === undefined || ordinal[b] === undefined ? null : ordinal[b] - ordinal[a];
  const interval = p.map((x, i) => pitchOK[i] ? pitchClass(x, slots[i].cantusMidi) : null);
  const soundingSpan = i => p[i] - slots[i].cantusMidi;
  const usable = i => pitchOK[i] && soundingSpan(i) > 0 && soundingSpan(i) <= 19;
  const isCon = i => usable(i) && consonances.has(interval[i]);
  const isDis = i => usable(i) && !consonances.has(interval[i]);
  const isStrong = i => slots[i]?.beat === 0;
  for (const s of slots) {
    if (!pitchOK[s.i]) continue;
    if (soundingSpan(s.i) <= 0 || soundingSpan(s.i) > 19) issue('structure', 'voice-order-or-span', [s.i]);
    else if (isStrong(s.i) && !isCon(s.i)) issue('structure', 'downbeat-dissonance', [s.i]);
  }
  if (pitchOK[0] && ![7, 12].includes(soundingSpan(0))) issue('cadence', 'opening-perfect', [0]);
  if (pitchOK[n - 1] && soundingSpan(n - 1) !== 12) issue('cadence', 'closing-octave', [n - 1]);
  if (pitchOK[n - 2] && pitchOK[n - 1]) {
    const upper = degreeDelta(n - 2, n - 1), lower = slots[n - 1].cantusMidi - slots[n - 2].cantusMidi;
    const expected = lower < 0 ? 1 : -2; // actual penultimate is ^7→^1 or ^2→^1, in these two major frameworks
    if (Math.abs(upper) !== 1 || !sameDirection(upper, -lower) || p[n-1] - p[n-2] !== expected) issue('cadence', 'contrary-final-step', [n - 2, n - 1]);
  }

  // Classify the designated genuine bar-long exception before testing single-tone windows.
  const figures = [], covered = new Set(), permittedLeap = new Set(), brokenDouble = new Set();
  if (isThird) {
    for (let j = 0; j + 4 < n; j += 4) {
      const a = degreeDelta(j, j + 1), b = degreeDelta(j, j + 2);
      if (!(isCon(j) && isDis(j + 1) && isDis(j + 2) && isCon(j + 3) &&
            Math.abs(a) === 1 && a === -b && p[j] === p[j + 3])) continue;
      const inward = degreeDelta(j + 2, j + 3), nextStep = degreeDelta(j + 3, j + 4);
      if (isCon(j + 4) && inward === nextStep) {
        const notes = [j, j + 1, j + 2, j + 3, j + 4];
        figures.push({ type: 'double-neighbor', indices: notes, dissonant: [j + 1, j + 2] });
        covered.add(j + 1); covered.add(j + 2);
        permittedLeap.add(j + 2);
      } else if (pitchOK[j + 4]) {
        issue('dissonance', 'double-neighbor-next-downbeat', [j + 1, j + 2, j + 3, j + 4]);
        brokenDouble.add(j + 1); brokenDouble.add(j + 2);
      }
    }
    for (let i = 1; i < n - 1; i += 1) {
      if (!isDis(i) || isStrong(i) || covered.has(i) || brokenDouble.has(i)) continue;
      const left = degreeDelta(i - 1, i), right = degreeDelta(i, i + 1);
      if (isCon(i - 1) && isCon(i + 1) && Math.abs(left) === 1 && Math.abs(right) === 1) {
        const type = left === right ? 'passing' : 'neighbor';
        figures.push({ type, indices: [i - 1, i, i + 1], dissonant: [i] });
        covered.add(i);
      } else if (pitchOK[i - 1] && pitchOK[i + 1]) {
        issue('dissonance', 'unlicensed-weak-dissonance', [i - 1, i, i + 1]);
      }
    }
  }
  // Local melodic and truly adjacent contrapuntal boundary checks.
  let repeats = 0;
  for (let i = 1; i < n; i += 1) {
    if (!pitchOK[i - 1] || !pitchOK[i]) continue;
    const move = p[i] - p[i - 1], bassMove = slots[i].cantusMidi - slots[i - 1].cantusMidi;
    if (move === 0 && (isThird || ++repeats > 1)) issue('melody', 'adjacent-rearticulated-pitch', [i - 1, i]);
    const isAllowedLeap = melodicConsonance(p[i - 1], p[i], isThird ? 5 : 7);
    if (!isAllowedLeap && !permittedLeap.has(i)) issue('melody', 'unsupported-leap', [i - 1, i]);
    if (Math.abs(move) >= 5 && i + 1 < n && pitchOK[i + 1]) {
      const returnStep = degreeDelta(i, i + 1);
      if (Math.abs(returnStep) !== 1 || !sameDirection(-move, returnStep)) issue('melody', 'large-leap-needs-recovery', [i - 1, i, i + 1]);
    }
    if (!bassMove || !usable(i - 1) || !usable(i)) continue;
    if (p[i] < slots[i - 1].cantusMidi || slots[i].cantusMidi > p[i - 1]) issue('independence', 'voice-overlap', [i - 1, i]);
    if (isPerfect(interval[i]) && interval[i] === interval[i - 1]) issue('independence', 'consecutive-perfects', [i - 1, i]);
    else if (isPerfect(interval[i]) && sameDirection(move, bassMove)) issue('independence', 'similar-into-perfect', [i - 1, i]);
  }
  if (pitchOK.every(Boolean)) {
    const max = Math.max(...p), maxima = p.flatMap((midi, i) => midi === max ? [i] : []);
    const lowerClimax = round.cantus.indexOf(Math.max(...round.cantus));
    if (maxima.length > 1) issue('melody', 'upper-climax-not-unique', maxima);
    if (maxima.some(i => slots[i].bar === lowerClimax)) issue('melody', 'coincident-climaxes', maxima.filter(i => slots[i].bar === lowerClimax));
  }
  const strong = slots.filter(s => s.beat === 0).map(s => s.i);
  for (let j = 1; j < strong.length; j += 1) {
    const prev = strong[j - 1], curr = strong[j];
    if (isThird && isCon(prev) && isCon(curr)) {
      if (![0, 1, 2, 3, 4, 5, 7, 8, 9, 12].includes(Math.abs(p[prev] - p[curr]))) issue('independence', 'structural-dissonant-leap', [prev, curr]);
      // OMT draws attention to fifths late in the previous bar and octaves anywhere on its weak beats,
      // even if an intervening note temporarily obscures them. This exercise additionally avoids a
      // same-class consecutive structural perfect interval, rather than allowing two as in OMT.
      if (isPerfect(interval[curr])) {
        const matched = [...new Set([prev, ...(interval[curr] === 7 ? [curr - 2, curr - 1] : [curr - 3, curr - 2, curr - 1])])]
          .filter(i => isCon(i) && interval[i] === interval[curr] && (i === prev || i !== curr - 1));
        if (matched.length) issue('independence', 'structural-perfects-across-bar', [...matched, curr]);
      }
    }
    if (j >= 3) {
      const lastFour = strong.slice(j - 3, j + 1);
      const type = imperfect.get(interval[curr]);
      if (type && lastFour.every(i => isCon(i) && imperfect.get(interval[i]) === type)) issue('independence', 'four-same-imperfect-supports', lastFour);
    }
  }
  figures.sort((a, b) => a.indices[0] - b.indices[0]);
  const counts = {
    doubleNeighbor: figures.filter(f => f.type === 'double-neighbor').length,
    single: figures.filter(f => f.type !== 'double-neighbor').length,
  };
  const target = countsFor(round);
  if (counts.doubleNeighbor < target.doubleNeighbor) issue('requirements', 'write-a-double-neighbor', []);
  if (counts.single < target.single) issue('requirements', 'write-a-single-ornament', []);
  return { pass: Object.values(checks).every(Boolean), checks, issues, figures, counts };
}
// Only a player-supplied upper line is heard. Blanks/malformed notes stay silent, while legal
// pitch picks that do not pass contrapuntal analysis still sound exactly at their written positions.
export function auditionPlan(round, draft = [], { voices = ['cantus', 'counterpoint'] } = {}) {
  const slots = scoreSlots(round), secondsPerTick = 60 / round.tempo;
  if (!Array.isArray(voices) || !voices.length || voices.some(v => !['cantus', 'counterpoint'].includes(v))) throw new RangeError('Select scheduled voice(s)');
  const event = (voice, at, length, midi) => ({
    voice, kind: 'tone', bar: Math.floor(at / TICKS_PER_BAR), at, length, midi,
    start: at * secondsPerTick, end: (at + length) * secondsPerTick, hz: frequency(midi),
  });
  const events = voices.includes('cantus') ? round.cantus.map((midi, bar) => event('cantus', bar * TICKS_PER_BAR, TICKS_PER_BAR, midi)) : [];
  if (voices.includes('counterpoint') && Array.isArray(draft)) {
    for (const s of slots) if (isPitch(round, draft[s.i])) events.push(event('counterpoint', s.at, s.length, draft[s.i]));
  }
  events.sort((a, b) => a.at - b.at || (a.voice === 'cantus' ? -1 : 1));
  return { seconds: round.bars * TICKS_PER_BAR * secondsPerTick, secondsPerTick, events };
}
