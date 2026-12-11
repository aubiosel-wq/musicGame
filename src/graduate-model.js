import { GRADUATE_MISSIONS, GRADUATE_TRACKS } from './graduate-courses.js';
import { counterpointIssues } from './campaign-model.js';

const byTrack = new Map(GRADUATE_TRACKS.map((track) => [track.id, track]));
const byMission = new Map(GRADUATE_MISSIONS.map((mission) => [mission.id, mission]));
const trackForMission = new Map(GRADUATE_TRACKS.flatMap((track) => track.missions.map(({ id }) => [id, track])));
const sessionPools = [
  ['contour', 'inner-voice', 'conduct-seven', 'interpretation', 'masking'],
  ['guide-tones', 'two-to-one', 'set-invert', 'serial-matrix', 'voicing'],
  ['tuning', 'phase', 'eq', 'picture-hit', 'vertical-layers'],
  ['sources', 'fieldwork', 'experiment', 'interpret-data', 'access', 'delivery'],
];
const blank = () => ({ last: null, records: Object.create(null), session: null });
const pc = (value) => ((value % 12) + 12) % 12;
const validStar = (value) => Number.isInteger(value) && value >= 1 && value <= 3;

export function restoreGraduate(saved) {
  const progress = blank();
  if (!saved || typeof saved !== 'object') return progress;
  for (const mission of GRADUATE_MISSIONS) {
    const stars = saved.records?.[mission.id];
    if (validStar(stars)) progress.records[mission.id] = stars;
  }
  if (byMission.has(saved.last)) progress.last = saved.last;
  const { queue, scores } = saved.session ?? {};
  if (Array.isArray(queue) && queue.length === sessionPools.length && queue.every((id, index) => sessionPools[index].includes(id))) {
    const entries = queue.filter((id) => validStar(scores?.[id])).map((id) => [id, scores[id]]);
    progress.session = { queue: [...queue], scores: Object.fromEntries(entries) };
  }
  return progress;
}

export const graduateHref = (track, mission) => '#graduate' +
  (track ? '/' + track.id : '') + (mission ? '/' + mission.id : '');

export function graduateRoute(trackId, missionId) {
  const track = byTrack.get(trackId);
  return { track, mission: track?.missions.find(({ id }) => id === missionId) };
}

export const graduateSessionHref = (id) => '#graduate/session' + (id ? '/' + id : '');

export function createGraduateSession(records, random = Math.random) {
  const queue = sessionPools.map((pool) => {
    const least = Math.min(...pool.map((id) => records[id] ?? 0));
    const eligible = pool.filter((id) => (records[id] ?? 0) === least);
    return eligible[Math.floor(random() * eligible.length)];
  });
  return { queue, scores: {} };
}

export function graduateSessionRoute(session, id) {
  return session?.queue.includes(id) ? { track: trackForMission.get(id), mission: byMission.get(id) } : {};
}

export function nextGraduateSession(session) {
  return session?.queue.find((id) => !session.scores[id]);
}

export function graduateProgress(records) {
  const completed = Object.keys(records).length;
  return { completed, stars: Object.values(records).reduce((sum, value) => sum + value, 0) };
}

export function nextGraduate(progress) {
  const { records, last } = progress;
  const lastTrack = GRADUATE_TRACKS.find((track) => track.missions.some(({ id }) => id === last));
  if (lastTrack && !records[last]) return { track: lastTrack, mission: byMission.get(last) };
  for (const track of [lastTrack, ...GRADUATE_TRACKS].filter(Boolean)) {
    const mission = track.missions.find(({ id }) => !records[id]);
    if (mission) return { track, mission };
  }
  return null;
}

export function earRounds(examples, random = Math.random) {
  const rounds = examples.map((example, index) => ({ example, correct: index % 2 }));
  for (let index = rounds.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [rounds[index], rounds[other]] = [rounds[other], rounds[index]];
  }
  // Randomize the identity independently from example order while balancing A and B.
  const identities = rounds.map((round) => round.correct);
  for (let index = identities.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [identities[index], identities[other]] = [identities[other], identities[index]];
  }
  return rounds.map((round, index) => ({ ...round, correct: identities[index] }));
}

export function initGraduateMission(mission) {
  const state = { hinted: false, attempts: 0, result: null };
  switch (mission?.type) {
    case 'grid': state.pattern = mission.voices.map(({ initial }) => [...initial]); break;
    case 'arrange': state.slots = mission.slots.map(() => null); break;
    case 'wheel': state.pitches = []; break;
    case 'dial': state.values = mission.controls.map(({ start }) => start); break;
    case 'ear': state.rounds = earRounds(mission.examples); state.answers = []; state.heard = new Set(); break;
    case 'tap': state.taps = []; break;
    case 'write': state.line = mission.given.map(() => null); break;
  }
  return state;
}

export const groupStarts = (groups) => {
  let step = 0;
  return groups.map((size) => {
    const start = step;
    step += size;
    return start;
  });
};
export const pulses = (groups) => groups.reduce((total, size) => total + size, 0);

export function intervalVector(set) {
  const counts = [0, 0, 0, 0, 0, 0];
  for (let index = 0; index < set.length; index++) {
    for (const other of set.slice(index + 1)) {
      const distance = pc(other - set[index]);
      const size = Math.min(distance, 12 - distance);
      if (size > 0) counts[size - 1]++;
    }
  }
  return counts;
}

export const highpassDb = (hz, cutoff) => -10 * Math.log10(1 + (cutoff / hz) ** 4);
export const compressedDb = (input, threshold, ratio) => input <= threshold ? input : threshold + (input - threshold) / ratio;
export const tuningBeat = (g) => Math.abs(3 * 261.63 - 2 * g);
export const reserve = (record, mix) => 100 - 15 - record - mix;
export const micDelta = (ms) => Math.abs(4 - ms);
export const phaseDb = (hz, delta) => 20 * Math.log10(Math.max(.001, Math.abs(Math.cos(Math.PI * hz * delta / 1000))));

export function retrogradeInversion(row) {
  return Array.from(row, (note) => 60 + pc(-note)).reverse();
}

const consonances = new Set([0, 3, 4, 7, 8, 9]);
const stepSize = (a, b) => a === null || b === null ? 0 : b - a;

function checkLine(mission, line) {
  const complete = line.every((note) => note !== null);
  if (mission.exercise === 'serial') {
    const goal = retrogradeInversion(mission.given);
    return [0, 4, 8].map((offset) => ({
      label: '音 ' + (offset + 1) + '–' + (offset + 4),
      pass: line.slice(offset, offset + 4).every((note, index) => note === goal[offset + index]),
    }));
  }
  const strong = mission.given.map((_, index) => index).filter((index) => index % 2 === 0);
  const lower = strong.map((index) => mission.given[index]);
  const upper = strong.map((index) => line[index]);
  const errors = counterpointIssues(lower, upper, { opening: true, ending: true, parallels: true });
  const dissonances = line.map((note, index) => ({ note, index })).filter(({ note, index }) =>
    (index % 2 !== 0) && note !== null && !consonances.has(pc(note - mission.given[index])));
  const badPassing = dissonances.filter(({ note, index }) => {
    const into = stepSize(line[index - 1], note);
    const out = stepSize(note, line[index + 1]);
    return Math.abs(into) > 2 || Math.abs(out) > 2 || !into || !out || Math.sign(into) !== Math.sign(out);
  });
  const last = Math.abs(stepSize(line.at(-2), line.at(-1)));
  return [
    { label: '写满乐句', pass: complete },
    { label: '强位协和、起止与平行检查', pass: !errors.length, note: errors.length ?
      '检查第 ' + [...new Set(errors.map(({ index }) => strong[index] + 1))].join('、') + ' 格' : '' },
    { label: '至少一个合法的弱位经过音', pass: dissonances.length > 0 && !badPassing.length, note: badPassing.length ?
      '检查第 ' + badPassing.map(({ index }) => index + 1).join('、') + ' 格' : '' },
    { label: '级进结束', pass: last >= 1 && last <= 2 },
  ];
}

function difference(actual, expected) {
  return [...expected.filter((item) => !actual.includes(item)), ...actual.filter((item) => !expected.includes(item))].length;
}

function checkControls(mission, values) {
  const [a, b] = values;
  switch (mission.instrument) {
    case 'eq': return [
      { label: '45 Hz 抑制', pass: highpassDb(45, a) <= -12 },
      { label: '220 Hz 保留', pass: highpassDb(220, a) >= -1.5 },
    ];
    case 'compress': return [
      { label: '峰值输出', pass: Math.abs(compressedDb(-4, a, b) + 12) <= 1 },
      { label: '安静细节', pass: a >= -20 },
    ];
    case 'budget': return [
      { label: '录音交付', pass: a >= 35 }, { label: '混音交付', pass: b >= 30 }, { label: '预留', pass: reserve(a, b) >= 10 },
    ];
    default: return mission.controls.map((control, index) => {
      const [min, max] = mission.goal[index];
      return { label: control.label, pass: values[index] >= min && values[index] <= max };
    });
  }
}

export function tapTargets(mission) {
  const count = pulses(mission.groups);
  return [1, 2].flatMap((bar) => mission.accents.map((step) => (bar * count + step) * mission.beat));
}

export function gradeTaps(expected, taps, window = .155) {
  const hits = expected.map(() => null);
  let extra = 0;
  for (const tap of taps) {
    let closest = -1;
    let distance = window;
    expected.forEach((target, index) => {
      const diff = Math.abs(tap - target);
      if (diff <= distance && hits[index] === null) {
        distance = diff;
        closest = index;
      }
    });
    if (closest < 0) extra++;
    else hits[closest] = Math.round((tap - expected[closest]) * 1000);
  }
  const found = hits.filter((hit) => hit !== null);
  const average = found.length ? Math.round(found.reduce((sum, hit) => sum + Math.abs(hit), 0) / found.length) : null;
  const passed = found.length >= Math.ceil(expected.length * .75) && extra <= 1;
  return { hits, extra, average, passed, quality: found.length === expected.length && !extra && average <= 85 ? 3 : 2 };
}

function checksFor(mission, state) {
  switch (mission.type) {
    case 'grid': return mission.voices.filter(({ fixed }) => !fixed).map((voice) => {
      const count = difference(state.pattern[mission.voices.indexOf(voice)], voice.goal);
      return { label: voice.label, pass: count === 0, note: count ? count + ' 格需调整' : '' };
    });
    case 'arrange': return mission.slots.map(({ label, goal }, index) => ({
      label, pass: state.slots[index] === goal, note: state.slots[index] === null ? '尚未放置' : '',
    }));
    case 'wheel': {
      const count = difference(state.pitches, mission.goal);
      return [{ label: '音级集合', pass: count === 0, note: count ? count + ' 处需调整' : '' }];
    }
    case 'dial': return checkControls(mission, state.values);
    case 'write': return checkLine(mission, state.line);
    default: return [];
  }
}

export function evaluateGraduate(mission, state) {
  if (mission.type === 'tap') return gradeTaps(tapTargets(mission), state.taps);
  if (mission.type === 'ear') {
    const total = state.rounds.length;
    const hits = state.answers.filter((answer, index) => answer === state.rounds[index].correct).length;
    return { total, correct: hits, passed: hits >= Math.ceil(total * .75), quality: hits === total ? 3 : 2 };
  }
  const checks = checksFor(mission, state);
  return { checks, passed: checks.length > 0 && checks.every(({ pass }) => pass), quality: 3 };
}

export function graduateStars(result, { attempts, hinted }) {
  if (!result.passed) return 0;
  return Math.max(1, result.quality - Number(attempts > 1) - Number(hinted));
}
