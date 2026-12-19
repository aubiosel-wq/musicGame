import test from 'node:test';
import assert from 'node:assert/strict';
import { polyPlan, scorePoly } from '../src/concert-hall-poly.js';
import { correctedTaps, estimateTapOffset } from '../src/timing-calibration-model.js';

// Relative to the scheduled audio origin, not wall time or output latency.
const cases = [
  ['poly-guided', 0, .31, 3.72, 3.5867, [1, 1]],
  ['poly-transfer', 0, .27, 3.24, 3.1239, [0, 0]],
  ['poly-transfer', 1, .34, 4.08, 3.945, [1, 0]],
  ['poly-transfer', 2, .29, 3.48, 3.3553, [0, 1]],
  ['poly-transfer', 3, .25, 3, 2.8925, [1, 0]],
  ['poly-transfer', 4, .32, 3.84, 3.705, [0, 0]],
];
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} != ${expected}`);

function judgedBeforePhase(plan, raw, profile, sameClock = true) {
  const times = correctedTaps([raw], profile, sameClock)
    .filter((at) => at >= plan.start - plan.tolerance && at < plan.duration);
  return scorePoly(plan, { a: times, b: times });
}

test('a 3:2 stage phase is not an exact scoring boundary: early presses may match or add extras', () => {
  for (const [mode, attempt, step, phase, earliest, matches] of cases) {
    const plan = polyPlan(mode, attempt);
    near(plan.step, step);
    near(plan.start, phase);
    near(plan.start - plan.tolerance, earliest);
    const actual = judgedBeforePhase(plan, phase - .05);
    assert.deepEqual([actual.byVoice.a.matched, actual.byVoice.b.matched], matches);
    assert.deepEqual([actual.byVoice.a.extras, actual.byVoice.b.extras], matches.map((hit) => 1 - hit));
    const tooEarly = judgedBeforePhase(plan, earliest - .00001);
    assert.deepEqual([tooEarly.byVoice.a.extras, tooEarly.byVoice.b.extras], [0, 0]);
    assert.deepEqual([tooEarly.byVoice.a.matched, tooEarly.byVoice.b.matched], [0, 0]);
  }
});

test('guided solo and both share the same phase/tolerance without grading the unchosen voice', () => {
  for (const focus of ['a', 'b']) {
    const plan = polyPlan('poly-guided', 0, focus);
    near(plan.start, 3.72);
    near(plan.start - plan.tolerance, 3.5867);
    const actual = judgedBeforePhase(plan, 3.7);
    assert.deepEqual(Object.keys(actual.byVoice), [focus]);
    assert.equal(actual.byVoice[focus].matched, 1);
    assert.equal(actual.byVoice[focus].hits[0], -20);
    assert.equal(actual.entrances.length, 0);
  }
});

test('an existing compatible timing profile changes the early press effect, without changing the phase', () => {
  const reference = Array.from({ length: 10 }, (_, i) => i + 1);
  const profileFor = (delta) => estimateTapOffset(reference, reference.map((at) => ({ seconds: at + delta, source: 'output' })));
  const early = profileFor(-.1596), late = profileFor(.1596);
  assert.equal(early.valid, true);
  assert.equal(early.offsetMs, -160);
  assert.equal(late.valid, true);
  assert.equal(late.offsetMs, 160);

  const plan = polyPlan('poly-transfer', 0);
  const raw = 3.239;
  assert.ok(raw < plan.start);
  const earlyResult = judgedBeforePhase(plan, raw, early);
  for (const voice of ['a', 'b']) {
    assert.equal(earlyResult.byVoice[voice].matched, 1);
    assert.equal(earlyResult.byVoice[voice].hits[0], -111);
    assert.equal(earlyResult.byVoice[voice].extras, 0);
  }
  assert.equal(earlyResult.together, 1);

  for (const voice of ['a', 'b']) {
    const lateResult = judgedBeforePhase(plan, raw, late).byVoice[voice];
    assert.equal(lateResult.matched, 0);
    assert.equal(lateResult.extras, 0);
    const differentClock = judgedBeforePhase(plan, raw, early, false).byVoice[voice];
    assert.equal(differentClock.matched, 0);
    assert.equal(differentClock.extras, 1);
  }
  near(plan.start, 3.24);
});
