// Two original short composition sketches for a local non-functional harmony
// exercise. The exactly-one constraint is this commission, not a style rule.
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};
const voicing = (id, label, pitches) => ({ id, label, pitches });

export const COMMON_TONE_MODES = freeze(['tie', 'reattack']);
export const COMMON_TONE_CASES = freeze({
  guide: {
    id: 'guide',
    title: '引导 · 灯脊三站',
    prompt: '保留首站。在第二、第三站各选一种实音排列，再为两道接缝选择接法。每道接缝只保留一个同八度的音，让它不断开、不重新起音；另两个音必须换掉。',
    starts: [48, 55, 61],
    stepMs: 480,
    choices: [
      [
        voicing('g-middle-a', '排法 A', [50, 55, 64]),
        voicing('g-middle-b', '排法 B', [47, 55, 62]),
        voicing('g-middle-octave', '排法 C', [60, 67, 73]),
        voicing('g-middle-double', '排法 D', [48, 55, 64]),
      ],
      [
        voicing('g-end-a', '排法 A', [53, 60, 64]),
        voicing('g-end-b', '排法 B', [50, 59, 62]),
        voicing('g-end-hold', '排法 C', [53, 55, 66]),
        voicing('g-end-octave', '排法 D', [53, 67, 72]),
        voicing('g-end-double', '排法 E', [50, 55, 71]),
      ],
    ],
  },
  transfer: {
    id: 'transfer',
    title: '迁移 · 浅湾三站',
    prompt: '换了起点、配法和每站时长。逐道核对真正延续的实音：两道接缝可以保留不同音，也可让同一个音穿过全桥。',
    starts: [45, 56, 63],
    stepMs: 620,
    choices: [
      [
        voicing('t-middle-a', '排法 A', [51, 56, 65]),
        voicing('t-middle-b', '排法 B', [45, 58, 66]),
        voicing('t-middle-octave', '排法 C', [57, 68, 75]),
        voicing('t-middle-double', '排法 D', [45, 56, 69]),
      ],
      [
        voicing('t-end-a', '排法 A', [49, 56, 70]),
        voicing('t-end-b', '排法 B', [53, 58, 71]),
        voicing('t-end-hold', '排法 C', [45, 59, 62]),
        voicing('t-end-octave', '排法 D', [52, 57, 68]),
        voicing('t-end-double', '排法 E', [51, 56, 69]),
      ],
    ],
  },
});

const own = (object, key) => typeof key === 'string' && Object.hasOwn(object, key);
const ruleFor = id => own(COMMON_TONE_CASES, id) ? COMMON_TONE_CASES[id] : null;
const optionFor = (rule, index, id) => rule?.choices[index].find(option => option.id === id);
const validMode = id => COMMON_TONE_MODES.includes(id);

export const newCommonToneDraft = () => ({ voicings: [null, null], modes: [null, null] });
const duo = value => Array.isArray(value) && value.length === 2 &&
  Reflect.ownKeys(value).length === 3 && Object.hasOwn(value, '0') && Object.hasOwn(value, '1');

function readDraft(rule, draft) {
  if (!rule || !draft || typeof draft !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(draft)) ||
    Reflect.ownKeys(draft).length !== 2 || !Object.hasOwn(draft, 'voicings') || !Object.hasOwn(draft, 'modes') ||
    !duo(draft.voicings) || !duo(draft.modes) ||
    !draft.voicings.every((id, index) => id === null || optionFor(rule, index, id)) ||
    !draft.modes.every(id => id === null || validMode(id))) return null;
  return draft;
}

export function setCommonToneChoice(caseId, draft, kind, index, id) {
  const rule = ruleFor(caseId);
  if (!rule || (kind !== 'voicing' && kind !== 'mode') || (index !== 0 && index !== 1) ||
    (id !== null && !(kind === 'voicing' ? optionFor(rule, index, id) : validMode(id)))) return draft;
  const current = readDraft(rule, draft) ?? newCommonToneDraft();
  const next = { voicings: [...current.voicings], modes: [...current.modes] };
  next[kind === 'voicing' ? 'voicings' : 'modes'][index] = id;
  return next;
}

function stationsFor(rule, draft) {
  return [rule.starts, ...draft.voicings.map((id, index) => optionFor(rule, index, id)?.pitches ?? null)];
}

function scoreEvents(stations, modes, stepMs) {
  const events = [];
  let previous = new Map();
  for (const [index, pitches] of stations.entries()) {
    const current = new Map();
    for (const midi of pitches ?? []) {
      const startMs = index * stepMs, endMs = (index + 1) * stepMs;
      const held = modes[index - 1] === 'tie' ? previous.get(midi) : null;
      if (held?.endMs === startMs) {
        held.endMs = endMs;
        current.set(midi, held);
      } else {
        const event = { midi, startMs, endMs };
        events.push(event);
        current.set(midi, event);
      }
    }
    previous = current;
  }
  return events;
}

const pitchClasses = pitches => [...new Set(pitches.map(p => p % 12))].sort((a, b) => a - b);
function inspectSeam(stations, modes, index, stepMs, events) {
  const boundaryMs = (index + 1) * stepMs, mode = modes[index];
  const left = stations[index], right = stations[index + 1];
  const neighborsReady = Boolean(left && right);
  const sharedMidi = neighborsReady ? left.filter(pitch => right.includes(pitch)) : [];
  const sharedPitchClasses = neighborsReady ? pitchClasses(left).filter(pc => pitchClasses(right).includes(pc)) : [];
  const continuedMidi = sharedMidi.filter(midi => events.some(event =>
    event.midi === midi && event.startMs < boundaryMs && event.endMs > boundaryMs));
  const reattackedMidi = sharedMidi.filter(midi => events.some(event =>
    event.midi === midi && event.startMs === boundaryMs));
  const identityOk = neighborsReady && sharedMidi.length === 1;
  const articulationOk = neighborsReady && mode !== null && sharedMidi.length > 0 &&
    continuedMidi.length === sharedMidi.length && reattackedMidi.length === 0;
  const identityFeedback = !neighborsReady ? '先选择这道接缝两侧的排法。'
    : identityOk ? '只有一个同八度的共同音，另外两个音已换。'
    : !sharedMidi.length && sharedPitchClasses.length ? '两边出现了同音类，但位置差了八度，没有同一实音。'
    : !sharedMidi.length ? '这道接缝没有保留任何实音。'
    : '这道接缝保留了 ' + sharedMidi.length + ' 个同八度实音，题设只准留一个。';
  const articulationFeedback = !neighborsReady || mode === null ? '选好两边的排法及接法后核查。'
    : !sharedMidi.length ? '没有同八度的共同音可连过这道接缝。'
    : articulationOk ? '排程中现有共同音跨过接缝，不重新起音。'
    : '同一实音虽仍在，但接缝处重新起音；试用持续接法。';
  return { boundaryMs, mode, sharedMidi, sharedPitchClasses, continuedMidi, reattackedMidi,
    identityOk, articulationOk, identityFeedback, articulationFeedback };
}

export function gradeCommonToneDraft(caseId, draft) {
  const rule = ruleFor(caseId);
  const current = readDraft(rule, draft) ?? newCommonToneDraft();
  const stations = rule ? stationsFor(rule, current) : [null, null, null];
  const stepMs = rule?.stepMs ?? 0;
  const events = scoreEvents(stations, current.modes, stepMs);
  const seams = [0, 1].map(index => inspectSeam(stations, current.modes, index, stepMs, events));
  const ready = !!rule && stations.every(Boolean) && current.modes.every(validMode);
  return { ready, passed: ready && seams.every(seam => seam.identityOk && seam.articulationOk), seams };
}

export function planCommonToneDraft(caseId, draft) {
  const rule = ruleFor(caseId), current = readDraft(rule, draft);
  if (!current || !current.voicings.every(Boolean) || !current.modes.every(validMode)) return null;
  const stations = stationsFor(rule, current).map(pitches => [...pitches]);
  const events = scoreEvents(stations, current.modes, rule.stepMs);
  const seams = [0, 1].map(index => inspectSeam(stations, current.modes, index, rule.stepMs, events));
  return { durationMs: stations.length * rule.stepMs, events, stations, seams };
}
