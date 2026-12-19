// Narrow original simulation inspired by Berklee ME-326 (popular music
// instruments, active listening, performing and teaching techniques):
// https://college.berklee.edu/courses/me-326
// These authored clocks, chosen chord tones and local evidence rules are not
// course requirements, rules for all pop music, or evidence about a person.
function freezeTree(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freezeTree);
    Object.freeze(value);
  }
  return value;
}

const modes = [
  { id: 'count-in', label: '仅给预备拍' },
  { id: 'demo', label: '先短示范，再退出' },
  { id: 'shadow', label: '全程同奏辅助' },
];
const voices = {
  bass: { gain: .18, pan: -.32 },
  keys: { gain: .10, pan: .28 },
  kick: { gain: .11, pan: 0 },
  rim: { gain: .078, pan: 0 },
  hat: { gain: .044, pan: .15 },
  coach: { gain: .09, pan: .34 },
  click: { gain: .095, pan: 0 },
};
const integers = (start, end) => Array.from({ length: end - start + 1 }, (_, i) => i + start);
const hit = (id, role, voice, midi, onset, duration) => ({ id, role, voice, midi, onset, duration });
const bass = (id, midi, onset, duration) => hit(id, 'learner', 'bass', midi, onset, duration);
const demo = (id, midi, onset, duration) => hit(id, 'teacher-demo', 'coach', midi, onset, duration);
const chord = (id, pitches, onset, duration) => pitches.map((midi, index) =>
  hit(id + '-' + index, 'keys', 'keys', midi, onset, duration));
function beats(pulses, shortPulses) {
  return [
    ...pulses.map((onset, i) => i % 2 === 0
      ? hit('beat-' + onset, 'beat', 'kick', 36, onset, .25)
      : hit('beat-' + onset, 'beat', 'rim', 67, onset, .25)),
    ...shortPulses.map((onset) => hit('hat-' + onset, 'beat', 'hat', 79, onset, .25)),
  ];
}

function createStudy({
  id, label, meter, style, tickMs, barTicks, pulseTicks, brief, pickup, keysEntry, response,
  pickupOnsetOptions, responseOnsetOptions, midiRange, chordTones, backing, fixedLearner, demonstration, original,
}) {
  return {
    meta: {
      id, label, meter, style, tickMs, tickCount: barTicks * 2, barTicks, countInTicks: barTicks, pulseTicks,
      brief, windows: { pickup, keysEntry, response }, modes, backing, fixedLearner, demo: demonstration,
      slots: [
        { id: 'pickup', label: '预备贝斯音', onsetOptions: pickupOnsetOptions, durationOptions: integers(1, 5),
          pitchOptions: midiRange, harmonyPitches: chordTones[0] },
        { id: 'response', label: '回应贝斯音', onsetOptions: responseOnsetOptions,
          durationOptions: integers(1, barTicks === 8 ? 5 : 3), pitchOptions: midiRange, harmonyPitches: chordTones[1] },
      ],
    },
    original,
  };
}

const STUDIES = freezeTree({
  guide: createStudy({
    id: 'guide', label: '四拍排练：让出键盘入口', meter: '4/4', style: 'club',
    tickMs: 180, barTicks: 8, pulseTicks: 2,
    brief: '第一处在第一小节的弱分拍预备，进入第二小节前收音；第二处等键盘入口结束再回应，至少保持两个格，在固定尾音前收音。选当前和弦列出的实际贝斯音高。以上是这条原创排练带的要求。',
    pickup: { startTick: 5, endTick: 8, onsets: [5, 7], stopTick: 8 },
    keysEntry: { startTick: 8, endTick: 10 },
    response: { startTick: 10, endTick: 12, onsets: [10, 11], stopTick: 14 },
    pickupOnsetOptions: integers(3, 9), responseOnsetOptions: integers(7, 11),
    midiRange: integers(36, 55), chordTones: [[43, 47], [48, 52]],
    backing: [
      ...beats([0,2,4,6,8,10,12,14], [1,3,5,7,9,11,13,15]),
      ...chord('keys-open', [60,64,67], 0, 3), ...chord('keys-setup', [55,59,62], 4, 1),
      ...chord('keys-entry', [60,64,67], 8, 2), ...chord('keys-close', [60,64,67], 14, 2),
    ],
    fixedLearner: [bass('first', 36, 0, 3), bass('last', 36, 14, 2)],
    demonstration: [demo('coach-demo-0', 55, -6, 2), demo('coach-demo-1', 57, -3, 1)],
    original: [[5,4,43], [8,4,48]],
  }),
  transfer: createStudy({
    id: 'transfer', label: '六八拍排练：换重心后让出入口', meter: '6/8', style: 'loft',
    tickMs: 225, barTicks: 6, pulseTicks: 3,
    brief: '这次每个大拍分成三个格。仍先在第一小节弱分拍预备，并在第二小节前收音；等新的键盘入口结束再回应，至少保持两个格，不盖过固定尾音。按这条新贝斯任务列出的和弦音高写入。',
    pickup: { startTick: 4, endTick: 6, onsets: [4, 5], stopTick: 6 },
    keysEntry: { startTick: 6, endTick: 8 },
    response: { startTick: 8, endTick: 10, onsets: [8, 9], stopTick: 11 },
    pickupOnsetOptions: integers(2, 7), responseOnsetOptions: integers(5, 9),
    midiRange: integers(38, 55), chordTones: [[45, 48], [43, 46]],
    backing: [
      ...beats([0,3,6,9], [1,2,4,5,7,8,10,11]),
      ...chord('keys-open', [62,65,69], 0, 2), ...chord('keys-setup', [62,65,69], 3, 1),
      ...chord('keys-entry', [55,58,62], 6, 2), ...chord('keys-close', [55,58,62], 11, 1),
    ],
    fixedLearner: [bass('first', 38, 0, 2), bass('last', 43, 11, 1)],
    demonstration: [demo('coach-demo-0', 53, -5, 2), demo('coach-demo-1', 55, -2, 1)],
    original: [[4,3,45], [6,3,43]],
  }),
});

const TYPES = ['onset', 'duration', 'pitch'];
const OPTIONS = { onset: 'onsetOptions', duration: 'durationOptions', pitch: 'pitchOptions' };
const get = (id) => typeof id === 'string' && Object.hasOwn(STUDIES, id) ? STUDIES[id] : null;
const exactKeys = (record, keys) => Boolean(record && typeof record === 'object' && !Array.isArray(record) &&
  Object.keys(record).length === keys.length && keys.every((key) => Object.hasOwn(record, key)));
const validValue = (slot, type, value) => value === null || slot[OPTIONS[type]].includes(value);
const validMode = (value) => value === null || modes.some(({ id }) => value === id);

export function getStudy(id) {
  return get(id)?.meta ?? null;
}

const editable = (onset = null, duration = null, pitch = null) => ({ onset, duration, pitch });

export function emptyDraft(id) {
  return getStudy(id) ? freezeTree({ events: [editable(), editable()], mode: null }) : null;
}

export function startingDraft(id) {
  const study = get(id);
  return study ? freezeTree({ events: study.original.map((row) => editable(...row)), mode: null }) : null;
}

function validDraft(study, draft) {
  return exactKeys(draft, ['events', 'mode']) && validMode(draft.mode) && Array.isArray(draft.events) &&
    draft.events.length === study.slots.length && [...draft.events].every((event, index) =>
      exactKeys(event, TYPES) && TYPES.every((type) => validValue(study.slots[index], type, event[type])));
}

export function update(id, draft, action) {
  const study = getStudy(id);
  if (!study || !validDraft(study, draft) || !action) return draft;
  const { type, index, value } = action;
  if (type === 'mode') {
    if (!validMode(value) || draft.mode === value) return draft;
    return freezeTree({ events: draft.events.map((event) => ({ ...event })), mode: value });
  }
  if (!TYPES.includes(type) || !Number.isInteger(index) || index < 0 || index >= study.slots.length ||
    !validValue(study.slots[index], type, value) || draft.events[index][type] === value) return draft;
  return freezeTree({
    events: draft.events.map((row, i) => i === index ? { ...row, [type]: value } : { ...row }),
    mode: draft.mode,
  });
}

const hasLength = ({ onset, duration }) => onset !== null && duration !== null;
const fullNote = (event) => hasLength(event) && event.pitch !== null;
const endTick = ({ onset, duration }) => onset + duration;

export function grade(id, draft) {
  const study = getStudy(id);
  if (!study || !validDraft(study, draft)) return null;
  const [pick, answer] = draft.events;
  const { pickup, response } = study.windows;
  const complete = draft.events.every(fullNote) && draft.mode !== null;
  const setup = pickup.onsets.includes(pick.onset);
  const window = response.onsets.includes(answer.onset);
  const release = hasLength(pick) && hasLength(answer) && endTick(pick) <= pickup.stopTick &&
    answer.duration >= 2 && endTick(answer) <= response.stopTick;
  const pitch = draft.events.every((event, i) => study.slots[i].harmonyPitches.includes(event.pitch));
  const independent = draft.mode === 'count-in' || draft.mode === 'demo';
  return freezeTree({ complete, setup, window, release, pitch, independent,
    passed: complete && setup && window && release && pitch && independent });
}

const frequency = (midi) => 440 * 2 ** ((midi - 69) / 12);

export function auditionPlan(id, draft, scope = 'mix') {
  const study = getStudy(id);
  if (!study || !validDraft(study, draft) || !['solo', 'mix', 'clock'].includes(scope)) return null;
  const { tickMs, tickCount, countInTicks, pulseTicks } = study;
  const learnerStartMs = countInTicks * tickMs;
  const durationMs = (countInTicks + tickCount) * tickMs;
  const learner = [
    ...study.fixedLearner,
    ...draft.events.flatMap((event, i) => fullNote(event) ?
      [bass(study.slots[i].id, event.pitch, event.onset, event.duration)] : []),
  ];
  const count = Array.from({ length: countInTicks / pulseTicks }, (_, i) =>
    hit('count-' + i, 'count', 'click', 76, -countInTicks + i * pulseTicks, .2));
  const conductor = draft.mode === 'demo' ? study.demo : draft.mode === 'shadow'
    ? learner.map(({ id: noteId, midi, onset, duration }) =>
      hit('shadow-' + noteId, 'teacher-shadow', 'coach', midi, onset, duration)) : [];
  const selection = scope === 'solo' ? learner : scope === 'clock'
    ? [...count, ...study.backing.filter(({ role }) => role === 'beat')]
    : [...count, ...study.backing, ...learner, ...conductor];
  const events = selection.map((event) => {
    const atMs = (countInTicks + event.onset) * tickMs;
    const durationMs = event.duration * tickMs;
    return {
      ...event, hz: frequency(event.midi), atMs, durationMs, endMs: atMs + durationMs, ...voices[event.voice],
    };
  }).sort((a, b) => a.atMs - b.atMs || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return freezeTree({ case: id, scope, durationMs, learnerStartMs, tickMs, tickCount, events });
}
