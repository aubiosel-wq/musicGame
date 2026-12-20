// Two authored exact rhythmic transformations in a shared local beat grid.
// Relative written values and absolute sample windows are deliberately separate.
function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

const source = freeze({
  title: 'Music Theory for the 21st-Century Classroom · 11.2.3 Augmentation and Diminution',
  url: 'https://musictheory.pugetsound.edu/mt21c/MelodicAlteration.html',
  note: '教材介绍逐项加倍与减半，也说明减值可有较宽的用法。这里只练固定节拍格中准确的倍增与减半；短句与合成声均为项目原创。',
});
const stepOptions = freeze([1, 2, 3, 4, 5, 6, 7, 8]);
const basisOptions = freeze([
  { id: 'scale-each-on-fixed-grid', label: '对照有编号的拍点：拍点间隔相同，音符与休止的接缝却移到另一拍位' },
  { id: 'match-total-only', label: '只核对候选版本的整句结束时间是否一致，不用看中间的音值和拍点' },
  { id: 'change-global-tempo', label: '只核对音高顺序和音符的实际起收时间，不用比较节拍' },
]);
const correctBasis = 'scale-each-on-fixed-grid';
const leadMs = 100, tailMs = 100, sampleRate = 48_000, samplesPerMs = 48;
const stepsPerBeat = 2;

function makeStudy(id, title, brief, beatsPerBar, stepMs, num, den, material) {
  return {
    id, title, brief, meter: beatsPerBar + '/4', beatsPerBar, stepsPerBeat, stepMs,
    beatMs: stepMs * stepsPerBeat, leadMs, tailMs, ratio: { num, den },
    segments: material.map(([pitch, steps], id) => ({ id, kind: pitch === null ? 'rest' : 'note', pitch, steps })),
    stepOptions, basisOptions: id === 'transfer' ? [basisOptions[1], basisOptions[2], basisOptions[0]] : basisOptions, source,
  };
}
const studies = freeze({
  guide: makeStudy('guide', '导练 · 四拍桥上伸展',
    '把这条旋律的每个音符和中间休止都延长为原来的两倍。四拍脉冲保持不变；听节拍与声音，观察下一次起音会移动到哪里。',
    4, 220, 2, 1, [[60, 2], [null, 1], [64, 1], [67, 2], [62, 2]]),
  transfer: makeStudy('transfer', '迁移 · 三拍桥上收缩',
    '换成三拍、不同音高序列和新的休止位置。在新的拍格上，把每段音值都减到原来的一半，再核对声音与拍点的关系。',
    3, 185, 1, 2, [[62, 2], [69, 4], [null, 2], [65, 2], [64, 2]]),
});

const ownData = (object, key) => Object.hasOwn(Object.getOwnPropertyDescriptor(object, key) ?? {}, 'value');
const exact = (object, keys) => object !== null && typeof object === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(object)) &&
  Reflect.ownKeys(object).length === keys.length && keys.every(key => ownData(object, key));
const validStep = value => value === null || stepOptions.includes(value);
const validBasis = value => value === null || basisOptions.some(row => row.id === value);
const sum = values => values.reduce((total, value) => total + value, 0);

export const getStudy = id => typeof id === 'string' && Object.hasOwn(studies, id) ? studies[id] : null;
function validDraft(study, draft) {
  if (!study || !exact(draft, ['caseId', 'steps', 'basis']) || draft.caseId !== study.id || !validBasis(draft.basis)) return false;
  const steps = draft.steps, count = study.segments.length;
  return Array.isArray(steps) && Object.getPrototypeOf(steps) === Array.prototype && steps.length === count &&
    Reflect.ownKeys(steps).length === count + 1 &&
    study.segments.every(({ id }) => ownData(steps, String(id)) && validStep(steps[id]));
}

export function emptyDraft(id) {
  const study = getStudy(id);
  return study ? freeze({ caseId: id, steps: study.segments.map(() => null), basis: null }) : null;
}
export function update(id, draft, action) {
  const study = getStudy(id);
  if (!validDraft(study, draft)) return null;
  if (exact(action, ['type', 'index', 'value']) && action.type === 'steps' &&
      study.segments.some(segment => segment.id === action.index) && validStep(action.value)) {
    const steps = [...draft.steps];
    steps[action.index] = action.value;
    return freeze({ caseId: id, steps, basis: draft.basis });
  }
  if (exact(action, ['type', 'value']) && action.type === 'basis' && validBasis(action.value))
    return freeze({ caseId: id, steps: [...draft.steps], basis: action.value });
  return null;
}
export function grade(id, draft) {
  const study = getStudy(id);
  if (!validDraft(study, draft)) return null;
  const { num, den } = study.ratio;
  const selected = draft.steps.every(step => step !== null);
  const complete = selected && draft.basis !== null;
  const segments = study.segments.map(({ id, steps }) => draft.steps[id] !== null && draft.steps[id] * den === steps * num);
  const total = selected && sum(draft.steps) * den === sum(study.segments.map(segment => segment.steps)) * num;
  const basis = draft.basis === correctBasis;
  return freeze({ complete, segments, total, basis, passed: complete && segments.every(Boolean) && basis });
}

function timedWindow(atMs, endMs) {
  return { atMs, endMs, startSample: atMs * samplesPerMs, endSample: endMs * samplesPerMs };
}
function noteEvent(span) {
  return {
    id: 'note-' + span.id, role: 'note', segment: span.id, pitch: span.pitch,
    hz: 440 * 2 ** ((span.pitch - 69) / 12), ...timedWindow(span.atMs, span.endMs),
    attackMs: 8, releaseMs: 28, gain: 0.12, wave: 'sine',
  };
}
function clickEvent(index, accent, atMs) {
  return {
    id: 'click-' + index, role: 'click', index, accent, pitch: null,
    hz: accent ? 1560 : 1080, ...timedWindow(atMs, atMs + 18),
    attackMs: 1, releaseMs: 14, gain: accent ? 0.075 : 0.047, wave: 'sine',
  };
}
export function auditionPlan(id, source, draft) {
  const study = getStudy(id);
  if (!study || !['reference', 'draft', 'tempo-only'].includes(source)) return null;
  if (source !== 'reference' && !validDraft(study, draft)) return null;
  // Neither an unfinished draft nor the worked tempo foil presents an answer
  // to an unsolved task. The UI also requires an explicit successful check.
  if (source === 'draft' && draft.steps.some(step => step === null)) return null;
  if (source === 'tempo-only' && !grade(id, draft).passed) return null;
  const stepMs = source === 'tempo-only' ? study.stepMs * study.ratio.num / study.ratio.den : study.stepMs;
  const beatMs = stepMs * study.stepsPerBeat;
  let startStep = 0;
  const spans = study.segments.map(segment => {
    const steps = source === 'draft' ? draft.steps[segment.id] : segment.steps;
    const endStep = startStep + steps;
    const span = {
      ...segment, steps, startStep, endStep,
      ...timedWindow(leadMs + startStep * stepMs, leadMs + endStep * stepMs),
    };
    startStep = endStep;
    return span;
  });
  const endMs = leadMs + startStep * stepMs;
  const events = spans.filter(span => span.kind === 'note').map(noteEvent);
  for (let index = 0; leadMs + index * beatMs < endMs; index++) {
    events.push(clickEvent(index, index % study.beatsPerBar === 0, leadMs + index * beatMs));
  }
  events.sort((a, b) => a.atMs - b.atMs || (a.role === b.role ? 0 : a.role === 'click' ? -1 : 1));
  const durationMs = endMs + tailMs;
  return freeze({
    caseId: id, source, sampleRate, durationMs, durationSamples: durationMs * samplesPerMs,
    stepMs, beatMs, meter: study.meter, beatsPerBar: study.beatsPerBar, stepsPerBeat,
    leadMs, tailMs, endMs, spans, events,
  });
}
