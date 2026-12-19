import { auditionPlan, getStudy, grade } from './screen-motif-model.js';

// Local interchange for this authored exercise, not a render, audition
// receipt, score application project, or an endorsement of a film or cue.
const LABEL = '练习草稿';
const STATUS = 'practice-draft';
const PPQ = 480;
const TEMPO_US = 500_000;
const VELOCITY = 80;
const filenameRoot = 'screen-motif-';
const encoder = new TextEncoder();

const gm = Object.freeze({
  wood: Object.freeze({ name: 'Marimba', program: 13 }),
  bow: Object.freeze({ name: 'Violin', program: 41 }),
  felt: Object.freeze({ name: 'Acoustic Grand Piano', program: 1 }),
  glass: Object.freeze({ name: 'Celesta', program: 9 }),
});
const englishShot = {
  platform: 'Rainy Platform',
  archive: 'Archive Corridor',
  signal: 'Signal Tower Platform',
  lift: 'Old Elevator Landing',
};
const englishAction = {
  signal: 'Signal Light Turns On',
  handoff: 'Envelope Handoff',
  depart: 'Carriage Departs',
  light: 'Skylight Sweep',
  drawer: 'Archive Drawer Opens',
  footsteps: 'Footsteps Leave',
  settle: 'Mechanical Arm Settles',
  connect: 'Antenna Connects',
  fade: 'Light Point Fades',
  needle: 'Indicator Needle Drops',
  open: 'Lift Doors Open',
  lamp: 'Door Light Goes Off',
};

function freezeTree(data) {
  if (data && typeof data === 'object' && !Object.isFrozen(data)) {
    Object.values(data).forEach(freezeTree);
    Object.freeze(data);
  }
  return data;
}

const nonnegativeInt = (v) => Number.isSafeInteger(v) && v >= 0;
const toTick = (ms) => Math.round(ms * 1000 * PPQ / TEMPO_US);
const tickMs = TEMPO_US / (1000 * PPQ);

function planIsComplete(plan, study, draft) {
  if (plan?.scope !== 'both' || plan.study !== study.id || !Array.isArray(plan.scenes) ||
      plan.scenes.length !== 2 || !Array.isArray(plan.events) || plan.events.length !== 8 ||
      !nonnegativeInt(plan.durationMs) || plan.durationMs > 60_000) return false;
  let previousEnd = 0;
  for (const [i, scene] of plan.scenes.entries()) {
    const original = study.scenes[i];
    const entry = draft[original.id];
    if (!scene || scene.id !== original.id || scene.style !== original.style ||
        !Object.hasOwn(englishShot, scene.style) || !Object.hasOwn(gm, entry.instrument) ||
        scene.tickMs !== original.tickMs || scene.tickCount !== original.tickCount ||
        !nonnegativeInt(scene.baseMs) || (i === 0 ? scene.baseMs !== 0 : scene.baseMs <= previousEnd) ||
        scene.durationMs !== original.tickMs * original.tickCount ||
        scene.endMs !== scene.baseMs + scene.durationMs || scene.cueAnchorId !== original.cueAnchorId ||
        !Array.isArray(scene.anchors) || scene.anchors.length !== original.anchors.length) return false;
    if (!scene.anchors.every((anchor, index) => {
      const publicAnchor = original.anchors[index];
      return anchor.id === publicAnchor.id && Object.hasOwn(englishAction, anchor.id) &&
        anchor.label === publicAnchor.label && anchor.startTick === publicAnchor.startTick &&
        anchor.endTick === publicAnchor.endTick &&
        anchor.startMs === scene.baseMs + publicAnchor.startTick * scene.tickMs &&
        anchor.endMs === scene.baseMs + publicAnchor.endTick * scene.tickMs;
    })) return false;
    const events = plan.events.filter((event) => event.scene === scene.id);
    if (events.length !== 4 || events.some((note, index) =>
      note.index !== index || note.midi !== entry.pitches[index] || note.instrument !== entry.instrument ||
      !Number.isInteger(note.midi) || note.midi < 0 || note.midi > 127 ||
      note.startTick !== entry.start + study.motif.onsetTicks[index] ||
      note.endTick !== note.startTick + study.motif.durationTicks[index] ||
      note.atMs !== scene.baseMs + note.startTick * scene.tickMs ||
      note.endMs !== scene.baseMs + note.endTick * scene.tickMs ||
      note.durationMs !== note.endMs - note.atMs || note.durationMs <= 0 ||
      note.atMs < scene.baseMs || note.endMs > scene.endMs ||
      !Number.isFinite(note.hz) || !Number.isFinite(note.pan) || !Number.isFinite(note.gain) ||
      toTick(note.atMs) >= toTick(note.endMs))) return false;
    previousEnd = scene.endMs;
  }
  return previousEnd === plan.durationMs;
}

function bytes(value, byteCount) {
  return Array.from({ length: byteCount }, (_, i) => Math.floor(value / 256 ** (byteCount - i - 1)) % 256);
}

function vlq(value) {
  // Only checked, bounded nonnegative timeline deltas enter this writer.
  const out = [value & 127];
  for (let n = value >>> 7; n > 0; n >>>= 7) out.unshift((n & 127) | 128);
  return out;
}

const ascii = (text) => [...encoder.encode(text)];
const meta = (id, data) => [0xff, id, ...vlq(data.length), ...data];
const textMeta = (id, text) => meta(id, ascii(text));
const event = (at, message, order = 0) => ({ at, message, order });

function track(events, finish) {
  let last = 0;
  const body = [];
  for (const entry of events.sort((a, b) => a.at - b.at || a.order - b.order)) {
    body.push(...vlq(entry.at - last), ...entry.message);
    last = entry.at;
  }
  body.push(...vlq(finish - last), ...meta(0x2f, []));
  return [...ascii('MTrk'), ...bytes(body.length, 4), ...body];
}

function conductorEvents(scenes) {
  const events = [
    event(0, textMeta(0x03, 'Screen Motif - Practice Draft'), -2),
    event(0, meta(0x51, bytes(TEMPO_US, 3)), -1),
    event(0, textMeta(0x01, 'Original practice draft; GM patches are preview approximations.')),
  ];
  for (const scene of scenes) {
    const title = scene.id.toUpperCase() + ' ' + englishShot[scene.style];
    events.push(event(toTick(scene.startMs), textMeta(0x06, title + ' / shot start')));
    for (const cue of scene.anchors) {
      const name = scene.id.toUpperCase() + ' ' + englishAction[cue.id];
      const qualifier = cue.id === scene.requiredFinalAttack.anchorId ? ' / required final attack' : '';
      events.push(
        event(toTick(cue.startMs), textMeta(0x06, name + qualifier + ' / in')),
        event(toTick(cue.endMs), textMeta(0x06, name + qualifier + ' / out (exclusive)')),
      );
    }
    events.push(event(toTick(scene.endMs), textMeta(0x06, title + ' / shot end')));
  }
  return events;
}

function shotEvents(scene) {
  const statusChannel = scene.instrument.channel - 1;
  const events = [
    event(0, textMeta(0x03, scene.id.toUpperCase() + ' - ' + englishShot[scene.style]), -3),
    event(0, textMeta(0x04, scene.instrument.gmName + ' (GM approximation)'), -2),
    event(0, [0xc0 | statusChannel, scene.instrument.gmProgramByte], -1),
  ];
  for (const note of scene.notes) {
    events.push(
      event(note.midiOnTick, [0x90 | statusChannel, note.midi, VELOCITY], 1),
      event(note.midiOffTick, [0x80 | statusChannel, note.midi, 0]),
    );
  }
  return events;
}

function makeMidi(manifest) {
  const header = [...ascii('MThd'), ...bytes(6, 4), ...bytes(1, 2), ...bytes(3, 2), ...bytes(PPQ, 2)];
  return Uint8Array.from([
    ...header, ...track(conductorEvents(manifest.scenes), manifest.midi.endTick),
    ...manifest.scenes.flatMap((scene) => track(shotEvents(scene), manifest.midi.endTick)),
  ]);
}

function makeManifest(study, draft, plan) {
  const scenes = plan.scenes.map((scene, i) => {
    const entry = draft[scene.id];
    const { name, program } = gm[entry.instrument];
    const chosen = scene.anchors.find((anchor) => anchor.id === scene.cueAnchorId);
    const label = study.instruments.find(({ id }) => id === entry.instrument).label;
    const notes = plan.events.filter((note) => note.scene === scene.id).map((note) => {
      const midiOnTick = toTick(note.atMs), midiOffTick = toTick(note.endMs);
      return {
        index: note.index, midi: note.midi, hz: note.hz, timbreId: note.instrument,
        localStartTick: note.startTick, localEndTick: note.endTick,
        startMs: note.atMs, endMs: note.endMs, durationMs: note.durationMs,
        localStartMs: note.atMs - scene.baseMs, localEndMs: note.endMs - scene.baseMs,
        previewPan: note.pan, previewGain: note.gain,
        midiOnTick, midiOffTick, midiDurationTicks: midiOffTick - midiOnTick,
      };
    });
    const final = notes.at(-1);
    return {
      id: scene.id, label: scene.label, style: scene.style,
      tickMs: scene.tickMs, tickCount: scene.tickCount, ticksPerBeat: study.motif.ticksPerBeat,
      localStartTick: 0, localEndTick: scene.tickCount, localStartMs: 0, localEndMs: scene.durationMs,
      startMs: scene.baseMs, endMs: scene.endMs, durationMs: scene.durationMs,
      enteredStartTick: entry.start, enteredLocalStartMs: entry.start * scene.tickMs,
      enteredStartMs: scene.baseMs + entry.start * scene.tickMs,
      instrument: {
        id: entry.instrument, label, channel: i + 1, gmName: name, gmProgram: program, gmProgramByte: program - 1,
      },
      anchors: scene.anchors.map((a) => ({
        id: a.id, label: a.label, localStartTick: a.startTick, localEndTick: a.endTick,
        localStartMs: a.startMs - scene.baseMs, localEndMs: a.endMs - scene.baseMs,
        startMs: a.startMs, endMs: a.endMs, endExclusive: true,
      })),
      requiredFinalAttack: {
        anchorId: chosen.id, label: chosen.label, localStartTick: chosen.startTick, localEndTick: chosen.endTick,
        localStartMs: chosen.startMs - scene.baseMs, localEndMs: chosen.endMs - scene.baseMs,
        startMs: chosen.startMs, endMs: chosen.endMs, endExclusive: true,
      },
      finalAttack: { localTick: final.localStartTick, startMs: final.startMs },
      notes,
    };
  });
  return freezeTree({
    schema: 'OVT-SCREEN-MOTIF-CUES-v1', study: study.id, studyLabel: study.label, status: STATUS, label: LABEL,
    timing: { origin: '镜头 A 的计划起点，不含播放前导或设备延迟',
      durationMs: plan.durationMs, interSceneGapMs: scenes[1].startMs - scenes[0].endMs },
    midi: {
      format: 1, tracks: 3, bpm: 120, ppq: PPQ, tempoUsPerQuarter: TEMPO_US, tickMs,
      endTick: toTick(plan.durationMs), noteOnVelocity: VELOCITY,
      quantization: '绝对起音和结束分别四舍五入至最近的 MIDI 格；精确计划值仍在本清单中。',
      maxEndpointRoundingMs: tickMs / 2, maxDurationRoundingMs: tickMs,
      patchMapping: '按 General MIDI Level 1 音色编号近似表示；不保存网页合成的音色、包络、音量或声像。',
    },
    scope: '原创双镜练习；只含写入与计划排程，不含试听或校验结论，不代表真实影片制作或项目获批。无录音或画面素材。',
    scenes,
  });
}

export function createScreenMotifHandoff(id, draft) {
  const study = getStudy(id);
  if (!study) return null;
  const score = grade(id, draft);
  if (!score?.complete) return null;
  const plan = auditionPlan(id, draft, 'both');
  if (!planIsComplete(plan, study, draft)) return null;
  const manifest = makeManifest(study, draft, plan);
  const prefix = filenameRoot + study.id;
  return Object.freeze({
    study: study.id, status: STATUS, label: LABEL, manifest,
    files: Object.freeze({
      midi: Object.freeze({ filename: prefix + '.mid', mime: 'audio/midi', bytes: makeMidi(manifest) }),
      cues: Object.freeze({ filename: prefix + '-cues.json', mime: 'application/json;charset=utf-8',
        text: JSON.stringify(manifest, null, 2) + '\n' }),
    }),
  });
}
