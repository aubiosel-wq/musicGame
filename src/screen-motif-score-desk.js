import { auditionPlan, getStudy } from './screen-motif-model.js';

// A read-only view of the written desk. A note can be written without a local
// entrance or a timbre, while an empty pitch slot can already have a time.
export function screenMotifScoreDesk(id, draft, scene) {
  const study = getStudy(id);
  if (!study || (scene !== 'a' && scene !== 'b')) return null;
  // Use the game model's existing draft validation and exact scoped scene
  // clock. Do not use emitted audio events to hide unfitted/unsounded writing.
  const plan = auditionPlan(id, draft, scene);
  if (!plan) return null;
  const shot = plan.scenes[0];
  const slot = draft[scene];
  const { onsetTicks, durationTicks, ticksPerBeat } = study.motif;
  const { id: windowId, label, startTick, endTick } =
    shot.anchors.find(({ id: anchorId }) => anchorId === shot.cueAnchorId);
  const notes = onsetTicks.map((relativeOnsetTick, index) => {
    const localStart = slot.start === null ? null : slot.start + relativeOnsetTick;
    return Object.freeze({
      id: scene + '-' + index,
      index,
      midi: slot.pitches[index],
      relativeOnsetTick,
      durationTicks: durationTicks[index],
      startTick: localStart,
      endTick: localStart === null ? null : localStart + durationTicks[index],
    });
  });
  return Object.freeze({
    study: id,
    scene,
    title: shot.label,
    tickMs: shot.tickMs,
    durationTicks: shot.tickCount,
    ticksPerBeat,
    startTick: slot.start,
    midiRange: study.midi,
    window: Object.freeze({ id: windowId, label, startTick, endTick }),
    notes: Object.freeze(notes),
  });
}
