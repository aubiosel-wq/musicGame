import { POLYRHYTHM, scoreRound } from './concert-hall-model.js';

export const POLY_PULSES = 6;
export const POLY_DEMO_CYCLES = 2;
export const POLY_PLAY_CYCLES = 2;
const holdouts = [
  { phases: [1, 1], step: .27 },
  { phases: [0, 1], step: .34 },
  { phases: [1, 0], step: .29 },
  { phases: [0, 2], step: .25 },
  { phases: [1, 2], step: .32 },
];
const rotate = (pulses, phase) => pulses.map((pulse) => (pulse + phase) % POLY_PULSES).sort((a, b) => a - b);

export function polyPlan(mode, attempt = 0, focus = 'both') {
  const guided = mode === 'poly-guided';
  const variant = guided ? { phases: [0, 0], step: POLYRHYTHM.step } :
    holdouts[(Number.isSafeInteger(attempt) && attempt >= 0 ? attempt : 0) % holdouts.length];
  const patterns = {
    a: rotate(POLYRHYTHM.groupsA, variant.phases[0]),
    b: rotate(POLYRHYTHM.groupsB, variant.phases[1]),
  };
  const voices = guided && (focus === 'a' || focus === 'b') ? [focus] : ['a', 'b'];
  const playCycles = Array.from({ length: POLY_PLAY_CYCLES }, (_, i) => i + POLY_DEMO_CYCLES);
  const indexTargets = Object.fromEntries(Object.entries(patterns).map(([voice, pulses]) =>
    [voice, playCycles.flatMap((cycle) => pulses.map((pulse) => cycle * POLY_PULSES + pulse))]));
  const targets = Object.fromEntries(Object.entries(indexTargets).map(([voice, indices]) =>
    [voice, indices.map((index) => index * variant.step)]));
  const meetings = indexTargets.a.filter((index) => indexTargets.b.includes(index));
  const tolerance = Math.min(.135, variant.step * .43);
  const start = POLY_DEMO_CYCLES * POLY_PULSES * variant.step;
  const duration = (POLY_DEMO_CYCLES + POLY_PLAY_CYCLES) * POLY_PULSES * variant.step;
  return { ...variant, guided, patterns, voices, indexTargets, targets, meetings, tolerance, start, duration };
}

/** Equal clock ticks are not instructions. Only demonstration/guided phases emit voice cues. */
export function polyBeat(plan, index) {
  const pulse = index % POLY_PULSES;
  const demo = index < POLY_DEMO_CYCLES * POLY_PULSES;
  const coached = demo || plan.guided;
  return {
    pulse, demo, coached,
    a: coached && plan.patterns.a.includes(pulse),
    b: coached && plan.patterns.b.includes(pulse),
  };
}

// The shared clock and demo label reveal passage of time, not which voice
// is sounding. A blind transfer's audio still demonstrates its new pickup,
// but scripted voice lights/pad highlights belong only to guided coaching.
export function polyVisualBeat(plan, index) {
  const { pulse, demo, coached, a, b } = polyBeat(plan, index);
  const showVoice = plan.guided === true;
  return { pulse, demo, clock: coached, a: showVoice && a, b: showVoice && b };
}

export function scorePoly(plan, taps) {
  const byVoice = Object.fromEntries(plan.voices.map((voice) =>
    [voice, scoreRound(plan.targets[voice], taps[voice], plan.tolerance)]));
  const entrances = plan.voices.length === 2 ? plan.meetings.map((index) => {
    const a = byVoice.a.hits[plan.indexTargets.a.indexOf(index)];
    const b = byVoice.b.hits[plan.indexTargets.b.indexOf(index)];
    return { index, delta: a === null || b === null ? null : Math.abs(a - b) };
  }) : [];
  const together = entrances.filter(({ delta }) => delta !== null && delta <= 80).length;
  return {
    byVoice, entrances, together,
    passed: Object.values(byVoice).every(({ passed }) => passed) &&
      (entrances.length === 0 || together === entrances.length),
  };
}
