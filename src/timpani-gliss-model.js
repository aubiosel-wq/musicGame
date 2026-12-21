import { DRUMS, nameOf } from './timpani-change-deck-model.js';

// A separate cue in the same practice room, not a change to the four-bowl
// allocation exercise. Time/range choices below author two synthetic score
// fragments. They do not estimate a performer's available pedal speed.
const freeze = Object.freeze;
const strikeTick = 2, totalTicks = 16, tickSeconds = .125;
const startOptions = freeze([3, 4, 5, 6, 7, 8]);
const endOptions = freeze([8, 9, 10, 11, 12, 13, 14]);

function makeCase(id, title, drum, sourceMidi, targetMidi, startTick, endTick) {
  const { label: drumLabel, range } = DRUMS[drum];
  const pitchOptions = freeze(Array.from({length: range[1] - range[0] + 1}, (_, i) => {
    const midi = range[0] + i;
    return freeze({midi, note: nameOf(midi)});
  }));
  return freeze({id, title, drum, drumLabel, range, sourceMidi, targetMidi, strikeTick,
    startTick, endTick, totalTicks, tickSeconds, startOptions, endOptions, pitchOptions});
}

export const GLISS_CASES = freeze({
  guide: makeCase('guide', '导练 · 鼓声向上滑', '29', 41, 46, 4, 12),
  transfer: makeCase('transfer', '独立场 · 鼓声向下滑', '26', 52, 47, 5, 11),
});
export const GLISS_MODES = freeze(['gliss', 'silent', 'step']);

function caseFor(which) {
  if (which === 'guide' || which === 'transfer') return GLISS_CASES[which];
  if (which === GLISS_CASES.guide || which === GLISS_CASES.transfer) return which;
  throw new TypeError('Unknown timpani gliss exercise');
}

export const emptyGlissDraft = () => ({startTick: null, endTick: null, mode: null, stopMidi: null});

export function demoGlissDraft(which, mode = 'gliss') {
  const c = caseFor(which);
  if (!GLISS_MODES.includes(mode)) throw new TypeError('Unknown timpani gliss demonstration');
  return {startTick: c.startTick, endTick: c.endTick, stopMidi: c.targetMidi, mode};
}

function readDraft(c, draft) {
  const {startTick, endTick, stopMidi, mode} = draft ?? {};
  const window = c.startOptions.includes(startTick) && c.endOptions.includes(endTick);
  const range = Number.isInteger(stopMidi) && stopMidi >= c.range[0] && stopMidi <= c.range[1];
  return {startTick, endTick, stopMidi, mode, window, range,
    ready: window && Number.isInteger(stopMidi) && GLISS_MODES.includes(mode)};
}

const point = (at, midi, curve) => freeze({at, midi, curve});
const voice = (at, end, startMidi, accent = 'strike', tail = 'ring', changes = []) =>
  freeze({at, end, startMidi, accent, tail, changes: freeze(changes)});

// All times are seconds from the same start, not durations between controls.
// A sweep translates a linear MIDI/pitch axis to exponential frequency. Both
// other drafts honor the same destination pitch but demonstrate a different
// event sequence. Unknown/overlapping/out-of-range inputs play source only.
export function glissPlan(which, draft = emptyGlissDraft()) {
  const c = caseFor(which);
  const {startTick, endTick, stopMidi, mode, ready, range} = readDraft(c, draft);
  const strike = c.strikeTick * c.tickSeconds;
  const duration = c.totalTicks * c.tickSeconds;
  if (!ready || !range || startTick >= endTick) {
    return freeze({duration, travel: null, voices: freeze([voice(strike, duration, c.sourceMidi)])});
  }
  const start = startTick * c.tickSeconds, end = endTick * c.tickSeconds;
  const travel = freeze({start, end, startTick, endTick, fromMidi: c.sourceMidi, toMidi: stopMidi, mode});
  const voices = mode === 'silent' ? [
    voice(strike, start, c.sourceMidi, 'strike', 'damp'),
    voice(end, duration, stopMidi, 'reattack'),
  ] : [voice(strike, duration, c.sourceMidi, 'strike', 'ring', mode === 'gliss' ? [
    point(start, c.sourceMidi, 'set'),
    point(end, stopMidi, 'exponential'),
  ] : [point((start + end) / 2, stopMidi, 'set')])];
  return freeze({duration, travel, voices: freeze(voices)});
}

export function gradeGliss(which, draft = emptyGlissDraft()) {
  const c = caseFor(which);
  const {startTick, endTick, stopMidi, ready, range} = readDraft(c, draft);
  const {travel, voices} = glissPlan(c, draft);
  const row = (id, pass, label, detail) => freeze({id, pass: Boolean(pass), label, detail});
  const checks = freeze([
    row('range', range, '到达音在同一面鼓的本题音域内', '超出本题音域的草稿不会把鼓声移到区间外。'),
    row('endpoint', travel && stopMidi === c.targetMidi, '到达工单指定的音高', `指定音高为 ${nameOf(c.targetMidi)}，换到相同音名的别的八度也不等同。`),
    row('timing', startTick === c.startTick && endTick === c.endTick, '从指定起点踩到指定终点', '移动踏板的起止格要与谱线一致；这不是实物踏板速度测试。'),
    row('strike', travel && voices.length === 1 && voices[0].accent === 'strike', '只在起点敲击一次，不在到达时补敲', '先止声后重新敲击也能得到终音，但不是同一击在滑动。'),
    row('damping', travel && voices.every(({tail}) => tail !== 'damp'), '踏板移动期间不主动止住这次鼓声', '止音后，踏板仍可移动，但中间没有这击鼓的声音。'),
    row('continuity', travel && travel.fromMidi !== travel.toMidi && travel.mode === 'gliss', '声音连续经历中间音高', '持续响不代表连续滑动；瞬间跳音也可以持续响，但没有滑过中间音高。'),
  ]);
  return freeze({ready, passed: ready && checks.every(({pass}) => pass), checks});
}
