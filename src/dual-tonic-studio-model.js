// Original two-bar study. Berklee CM-311 names polytonality among many techniques:
// https://college.berklee.edu/courses/cm-311
// Identifiable local major gestures and shared time are this exercise's brief,
// not a rule for historically identifying polytonality, orchestration, or style.
const LAYERS = Object.freeze(['a', 'b']);
const SLOTS = Object.freeze([
  { id: 'open', label: '开句主音' },
  { id: 'colour-1', label: '色彩音一' },
  { id: 'colour-2', label: '色彩音二' },
  { id: 'approach', label: '趋向音' },
  { id: 'return', label: '归到主音' }
].map(Object.freeze));
const PITCH_RANGE = Object.freeze([45, 84]);
const pc = (midi) => ((midi % 12) + 12) % 12;
const inRange = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

function makeStudy(id, title, meter, barTicks, tickMs, maxLengthTicks, parts) {
  return Object.freeze({
    id, title, meter, tickMs, barTicks, tickCount: 2 * barTicks, maxLengthTicks,
    brief: '两条旋律各自用同高的主音开头和收尾。中间写大三度、纯五度（顺序不限），末尾用下方半音或上方全音回到主音。先分轨核对，再合听实际相叠的时刻。',
    minSharedTicksPerBar: 2, minSplitAttacksPerLayer: 1, maxApproachGap: 1,
    pitchRange: PITCH_RANGE, slots: SLOTS,
    layers: Object.freeze(parts.map(([label, tonicName, tonicPc, range, instrument, gain, pan], i) =>
      Object.freeze({ id: LAYERS[i], label, tonicName, tonicPc, range: Object.freeze(range), instrument, gain, pan })))
  });
}

const STUDIES = Object.freeze([
  makeStudy('guide', '双台开幕', '4/4', 8, 225, 4, [
    ['A · 低台', 'C 大调', 0, [47, 59], 'pluck', 0.21, -0.34],
    ['B · 高台', 'D 大调', 2, [61, 74], 'reed', 0.17, 0.34],
  ]),
  makeStudy('transfer', '换位之后', '3/4', 6, 275, 3, [
    ['A · 高台', 'A 大调', 9, [67, 80], 'pluck', 0.19, -0.30],
    ['B · 低台', 'E♭ 大调', 3, [50, 63], 'reed', 0.18, 0.30],
  ])
]);

export function getStudy(id) {
  return STUDIES.find((study) => study.id === id) ?? null;
}

function exactKeys(object, keys) {
  return !!object && (Object.getPrototypeOf(object) === Object.prototype || Object.getPrototypeOf(object) === null)
    && Reflect.ownKeys(object).length === keys.length
    && keys.every((key) => Object.hasOwn(object, key));
}

const NOTE_KEYS = ['midi', 'start', 'length'];
const emptyNote = () => ({ midi: null, start: null, length: null });

function validNote(study, note) {
  return exactKeys(note, NOTE_KEYS)
    && (note.midi === null || inRange(note.midi, ...PITCH_RANGE))
    && (note.start === null || inRange(note.start, 0, study.tickCount - 1))
    && (note.length === null || inRange(note.length, 1, study.maxLengthTicks))
    && (note.start === null || note.length === null || note.start + note.length <= study.tickCount);
}

function validDraft(study, draft) {
  return exactKeys(draft, LAYERS) && LAYERS.every((layer) => {
    const notes = draft[layer];
    return Array.isArray(notes) && notes.length === SLOTS.length
      && Reflect.ownKeys(notes).length === SLOTS.length + 1
      && SLOTS.every((_, i) => Object.hasOwn(notes, i) && validNote(study, notes[i]));
  });
}

function freezeDraft(a, b) {
  return Object.freeze({
    a: Object.freeze(a.map((note) => Object.freeze({ ...note }))),
    b: Object.freeze(b.map((note) => Object.freeze({ ...note })))
  });
}

export function emptyDraft(id) {
  return getStudy(id) ? freezeDraft(SLOTS.map(emptyNote), SLOTS.map(emptyNote)) : null;
}

export function update(id, draft, action) {
  const study = getStudy(id);
  if (!study || !validDraft(study, draft)) return null;
  if (!exactKeys(action, ['type', 'layer', 'index', 'value'])) return draft;
  const { type, layer, index, value } = action;
  if (!NOTE_KEYS.includes(type) || !LAYERS.includes(layer) || !inRange(index, 0, SLOTS.length - 1)) return draft;
  const prior = draft[layer][index];
  const next = { ...prior, [type]: value };
  if (!validNote(study, next) || prior[type] === value) return draft;
  const edited = draft[layer].map((note, i) => i === index ? next : note);
  return freezeDraft(layer === 'a' ? edited : draft.a, layer === 'b' ? edited : draft.b);
}

const completeNote = ({ midi, start, length }) => midi !== null && start !== null && length !== null;
const timedNote = ({ start, length }) => start !== null && length !== null;

function compileEvents(study, draft, scope) {
  return study.layers.flatMap(({ id: layer, instrument, gain, pan }) => {
    if (scope !== 'both' && scope !== layer) return [];
    return draft[layer].flatMap((note, index) => completeNote(note) ? [{
      id: `${layer}-${SLOTS[index].id}`, layer, index, midi: note.midi,
      startTick: note.start, endTick: note.start + note.length,
      atMs: note.start * study.tickMs, durationMs: note.length * study.tickMs,
      instrument, gain, pan,
    }] : []);
  }).sort((a, b) => a.startTick - b.startTick || LAYERS.indexOf(a.layer) - LAYERS.indexOf(b.layer) || a.index - b.index);
}

export function auditionPlan(id, draft, scope) {
  const study = getStudy(id);
  if (!study || !validDraft(study, draft) || (scope !== 'both' && !LAYERS.includes(scope))) return null;
  const events = compileEvents(study, draft, scope);
  return Object.freeze({ id, scope, durationMs: study.tickCount * study.tickMs,
    tickMs: study.tickMs, tickCount: study.tickCount, events: Object.freeze(events.map(Object.freeze)) });
}

function judgeLayer(study, notes, layer) {
  const [open, c1, c2, approachNote, stop] = notes;
  const complete = notes.every(completeNote);
  const centrePc = open.midi !== null && open.midi === stop.midi ? pc(open.midi) : null;
  const tonic = centrePc !== null && centrePc === layer.tonicPc;
  const mid = centrePc !== null && c1.midi !== null && c2.midi !== null
    ? [pc(c1.midi - centrePc), pc(c2.midi - centrePc)].sort((a, b) => a - b) : [];
  const majorColor = mid[0] === 4 && mid[1] === 7;
  const approach = stop.midi !== null && approachNote.midi !== null && [-1, 2].includes(approachNote.midi - stop.midi);
  const localMajor = centrePc !== null && majorColor && approach;
  const tonality = tonic && localMajor;
  const range = notes.every(({ midi }) => midi !== null && inRange(midi, ...layer.range));
  const ordered = notes.every(timedNote) && notes.slice(1).every((note, i) => notes[i].start + notes[i].length <= note.start);
  const anchorBars = open.start !== null && stop.start !== null && open.start < study.barTicks && stop.start >= study.barTicks;
  const approachGap = timedNote(approachNote) && stop.start !== null ? stop.start - (approachNote.start + approachNote.length) : null;
  const connectedLead = approachGap !== null && approachGap >= 0 && approachGap <= study.maxApproachGap;
  const phrasing = ordered && anchorBars && connectedLead;
  return Object.freeze({ complete, centrePc, tonic, majorColor, approach, localMajor, tonality, range,
    ordered, anchorBars, connectedLead, phrasing, passed: complete && tonality && range && phrasing });
}

function judgeInteraction(study, events) {
  const actual = Object.fromEntries(LAYERS.map((layer) => [layer, events.filter((note) => note.layer === layer)]));
  const sounding = (layer, tick) => actual[layer].some(({ startTick, endTick }) => startTick <= tick && tick < endTick);
  const sharedTicks = [0, 0];
  for (let t = 0; t < study.tickCount; t++) {
    if (sounding('a', t) && sounding('b', t)) sharedTicks[t < study.barTicks ? 0 : 1]++;
  }
  const splitAttacks = Object.fromEntries(LAYERS.map((layer, i) => {
    const other = actual[LAYERS[1 - i]];
    const starts = new Set(actual[layer].map((note) => note.startTick));
    // A split entry is not an attack the other part simultaneously makes,
    // even in an invalid self-overlapping draft with an older sustained note.
    const count = [...starts].filter((t) => !other.some((note) => note.startTick === t)
      && other.some((note) => note.startTick < t && t < note.endTick)).length;
    return [layer, count];
  }));
  const interaction = sharedTicks.every((count) => count >= study.minSharedTicksPerBar)
    && LAYERS.every((layer) => splitAttacks[layer] >= study.minSplitAttacksPerLayer);
  return { sharedTicks: Object.freeze(sharedTicks), splitAttacks: Object.freeze(splitAttacks), interaction };
}

export function grade(id, draft) {
  const study = getStudy(id);
  if (!study || !validDraft(study, draft)) return null;
  const layers = Object.freeze(Object.fromEntries(study.layers.map((layer) => [layer.id, judgeLayer(study, draft[layer.id], layer)])));
  const complete = LAYERS.every((layer) => layers[layer].complete);
  const distinct = LAYERS.every((layer) => layers[layer].centrePc !== null) && layers.a.centrePc !== layers.b.centrePc;
  const { sharedTicks, splitAttacks, interaction } = judgeInteraction(study, compileEvents(study, draft, 'both'));
  return Object.freeze({ id, complete, layers, distinct, sharedTicks, splitAttacks, interaction,
    passed: complete && LAYERS.every((layer) => layers[layer].passed) && distinct && interaction });
}
