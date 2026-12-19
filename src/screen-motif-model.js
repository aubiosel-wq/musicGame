// Original two-shot exercises. Exact interval preservation, target actions and
// register/timbre changes are authored briefs here, not rules for all screen scores.
const SHOTS = ['a', 'b'];
const NOTES = 4;
const GAP_MS = 420;
const MIDI = { min: 45, max: 84 };
const INSTRUMENTS = [
  { id: 'wood', label: '木质拨音' },
  { id: 'felt', label: '柔毡键音' },
  { id: 'bow', label: '弓弦式合成音' },
  { id: 'glass', label: '玻璃击音' },
];
const timbreIds = INSTRUMENTS.map(({ id }) => id);
const PALETTE = { a: ['wood', 'felt', 'bow'], b: ['felt', 'bow', 'glass'] };

function freezeTree(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freezeTree);
    Object.freeze(value);
  }
  return value;
}

const anchor = (id, label, startTick, endTick) => ({ id, label, startTick, endTick });
const motif = (pitches, onsetTicks) => ({
  pitches, onsetTicks, durationTicks: [1, 1, 1, 2], ticksPerBeat: 2, referenceTickMs: 200,
});
const lastIndex = NOTES - 1;
const endOfMotif = (theme) => theme.onsetTicks[lastIndex] + theme.durationTicks[lastIndex];
const makeScene = (label, style, tickMs, tickCount, min, max, anchors, cueAnchorId) => ({
  label, style, tickMs, tickCount, range: { min, max }, anchors, cueAnchorId,
});

function makeStudy(id, label, theme, scenes) {
  return {
    id, label, motif: theme, midi: MIDI, instruments: INSTRUMENTS,
    scenes: scenes.map((scene, i) => {
      const shotId = SHOTS[i];
      return {
        id: shotId, ...scene, durationMs: scene.tickMs * scene.tickCount,
        startSlots: Array.from({ length: scene.tickCount - endOfMotif(theme) + 1 }, (_, tick) => tick),
        palette: PALETTE[shotId],
      };
    }),
  };
}

const STUDIES = freezeTree({
  guide: makeStudy('guide', '引导委托', motif([60, 63, 65, 62], [0, 2, 4, 8]), [
    makeScene('雨夜站台', 'platform', 180, 16, 53, 69, [
      anchor('signal', '信号灯亮', 7, 10),
      anchor('handoff', '信封交接', 10, 12),
      anchor('depart', '车厢离开', 12, 15),
    ], 'handoff'),
    makeScene('档案长廊', 'archive', 260, 18, 60, 79, [
      anchor('light', '天窗光扫过', 10, 12),
      anchor('drawer', '档案抽屉拉开', 12, 14),
      anchor('footsteps', '脚步离开', 14, 17),
    ], 'drawer'),
  ]),
  transfer: makeStudy('transfer', '迁移委托', motif([67, 65, 68, 64], [0, 2, 6, 8]), [
    makeScene('讯号塔平台', 'signal', 220, 18, 48, 67, [
      anchor('settle', '摆臂归位', 11, 13),
      anchor('connect', '天线接通', 13, 15),
      anchor('fade', '光点消失', 15, 17),
    ], 'connect'),
    makeScene('旧电梯间', 'lift', 155, 16, 60, 81, [
      anchor('needle', '指针落下', 8, 10),
      anchor('open', '层门打开', 10, 12),
      anchor('lamp', '门灯熄灭', 12, 15),
    ], 'open'),
  ]),
});

export function getStudy(id) {
  return typeof id === 'string' && Object.hasOwn(STUDIES, id) ? STUDIES[id] : null;
}

function blank() {
  return { pitches: Array(NOTES).fill(null), start: null, instrument: null };
}

export function emptyDraft(id) {
  return getStudy(id) ? freezeTree({ a: blank(), b: blank() }) : null;
}

const midiValue = (n) => Number.isInteger(n) && n >= MIDI.min && n <= MIDI.max;
const exactKeys = (record, keys) => Boolean(record && typeof record === 'object' && !Array.isArray(record) &&
  Object.keys(record).length === keys.length && keys.every((key) => Object.hasOwn(record, key)));
const validStart = (scene, value) => value === null || scene.startSlots.includes(value);
const validTimbre = (value) => value === null || timbreIds.includes(value);
const validPitch = (value) => value === null || midiValue(value);

function isDraft(study, draft) {
  return exactKeys(draft, SHOTS) && study.scenes.every((scene) => {
    const slot = draft[scene.id];
    return exactKeys(slot, ['pitches', 'start', 'instrument']) && Array.isArray(slot.pitches) &&
      slot.pitches.length === NOTES && [...slot.pitches].every(validPitch) &&
      validStart(scene, slot.start) && validTimbre(slot.instrument);
  });
}

export function update(id, draft, action) {
  const study = getStudy(id);
  if (!study || !isDraft(study, draft) || !action || !SHOTS.includes(action.scene)) return draft;
  const scene = study.scenes.find(({ id: shotId }) => shotId === action.scene);
  const slot = draft[scene.id];
  const value = action.value;
  let changed;
  if (action.type === 'pitch' && Number.isInteger(action.index) && action.index >= 0 &&
      action.index < NOTES && validPitch(value) && slot.pitches[action.index] !== value) {
    changed = { ...slot, pitches: slot.pitches.map((old, i) => i === action.index ? value : old) };
  } else if (action.type === 'start' && validStart(scene, value) && slot.start !== value) {
    changed = { ...slot, start: value };
  } else if (action.type === 'instrument' && validTimbre(value) && slot.instrument !== value) {
    changed = { ...slot, instrument: value };
  }
  if (!changed) return draft;
  // Do not freeze caller-owned input in place, including an external plain draft.
  return freezeTree(Object.fromEntries(SHOTS.map((shotId) => {
    const next = shotId === scene.id ? changed : draft[shotId];
    return [shotId, { ...next, pitches: [...next.pitches] }];
  })));
}

const intervals = (pitches) => pitches.slice(1).map((next, i) =>
  next === null || pitches[i] === null ? null : next - pitches[i]);
const plannedOnset = (theme, slot, index) => slot.start === null ? null : slot.start + theme.onsetTicks[index];
const outputOnset = (theme, slot, index) => slot.pitches[index] === null || slot.instrument === null
  ? null : plannedOnset(theme, slot, index);

export function grade(id, draft) {
  const study = getStudy(id);
  if (!study || !isDraft(study, draft)) return null;
  const expected = intervals(study.motif.pitches);
  const scenes = Object.fromEntries(study.scenes.map((scene) => {
    const slot = draft[scene.id];
    const signed = intervals(slot.pitches);
    const allPitches = slot.pitches.every(midiValue);
    const chosen = scene.anchors.find(({ id: anchorId }) => anchorId === scene.cueAnchorId);
    const plannedFinalTick = plannedOnset(study.motif, slot, lastIndex);
    const finalOnsetTick = outputOnset(study.motif, slot, lastIndex);
    return [scene.id, {
      complete: allPitches && slot.start !== null && slot.instrument !== null,
      identity: allPitches && signed.every((value, i) => value === expected[i]),
      timing: finalOnsetTick !== null && finalOnsetTick >= chosen.startTick && finalOnsetTick < chosen.endTick,
      range: allPitches && slot.pitches.every((n) => n >= scene.range.min && n <= scene.range.max),
      palette: scene.palette.includes(slot.instrument),
      plannedFinalTick, finalOnsetTick, intervals: signed,
    }];
  }));
  const contrast = draft.a.instrument !== null && draft.b.instrument !== null &&
    draft.a.instrument !== draft.b.instrument;
  const transpositionContrast = draft.a.pitches[0] !== null && draft.b.pitches[0] !== null &&
    draft.a.pitches[0] !== draft.b.pitches[0];
  const complete = Object.values(scenes).every((scene) => scene.complete);
  const passed = complete && contrast && transpositionContrast &&
    Object.values(scenes).every((scene) => scene.identity && scene.timing && scene.range && scene.palette);
  return freezeTree({ complete, passed, contrast, transpositionContrast, scenes });
}

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const notePan = { a: -.24, b: .24, reference: 0 };

function notesFor(theme, slot, shot, tickMs, baseMs) {
  return slot.pitches.flatMap((midi, index) => {
    const startTick = outputOnset(theme, slot, index);
    if (startTick === null) return [];
    const durationMs = theme.durationTicks[index] * tickMs;
    const atMs = baseMs + startTick * tickMs;
    return [{
      id: shot + '-' + index, scene: shot, index, midi, hz: hz(midi), instrument: slot.instrument,
      startTick, endTick: startTick + theme.durationTicks[index],
      atMs, durationMs, endMs: atMs + durationMs, pan: notePan[shot], gain: .2,
    }];
  });
}

export function auditionPlan(id, draft, scope = 'both') {
  const study = getStudy(id);
  if (!study || !['reference', 'a', 'b', 'both'].includes(scope)) return null;
  const theme = study.motif;
  if (scope === 'reference') {
    const events = notesFor(theme, { pitches: theme.pitches, start: 0, instrument: 'felt' }, 'reference', theme.referenceTickMs, 0);
    return freezeTree({ study: id, scope, durationMs: endOfMotif(theme) * theme.referenceTickMs, scenes: [], events });
  }
  if (!isDraft(study, draft)) return null;
  const chosen = study.scenes.filter((scene) => scope === 'both' || scope === scene.id);
  let durationMs = 0;
  const scenes = chosen.map((scene, i) => {
    const baseMs = durationMs + (i > 0 ? GAP_MS : 0);
    durationMs = baseMs + scene.durationMs;
    const anchors = scene.anchors.map((window) => ({
      ...window, startMs: baseMs + window.startTick * scene.tickMs, endMs: baseMs + window.endTick * scene.tickMs,
    }));
    return {
      id: scene.id, label: scene.label, style: scene.style, tickMs: scene.tickMs, tickCount: scene.tickCount,
      baseMs, durationMs: scene.durationMs, endMs: durationMs, anchors, cueAnchorId: scene.cueAnchorId,
    };
  });
  const events = scenes.flatMap((scene) =>
    notesFor(theme, draft[scene.id], scene.id, scene.tickMs, scene.baseMs));
  return freezeTree({ study: id, scope, durationMs, scenes, events });
}
