import test from 'node:test';
import assert from 'node:assert/strict';
import { POLY_DEMO_CYCLES, POLY_PLAY_CYCLES, POLY_PULSES, polyPlan, polyBeat, scorePoly } from '../src/concert-hall-poly.js';
import { POLYRHYTHM, CONDUCTING, roundPlan, scoreRound, transferPattern, visibleBeat } from '../src/concert-hall-model.js';

test('three against two uses evenly spaced pulses that meet only at the cycle boundary', () => {
  assert.deepEqual(POLYRHYTHM.groupsA, [0, 2, 4]);
  assert.deepEqual(POLYRHYTHM.groupsB, [0, 3]);
  assert.deepEqual(POLYRHYTHM.groupsA.filter((step) => POLYRHYTHM.groupsB.includes(step)), [0]);
});

test('guided and transfer plans share meter but differ in accent positions and tempo', () => {
  const coached = roundPlan({ ...CONDUCTING.guided, coached: true });
  const transfer = roundPlan({ ...CONDUCTING.transfer, coached: false });
  assert.equal(coached.subdivisions, 7);
  assert.equal(transfer.targets.length, 6);
  assert.deepEqual(coached.accents, [0, 2, 4]);
  assert.deepEqual(transfer.accents, [0, 3, 5]);
  assert.notEqual(coached.step, transfer.step);
  assert.equal(transfer.targets[0], transfer.barSeconds);
  assert.ok(transfer.targets.every((time) => time < transfer.duration));
});

test('transferred grouping does not drive visual emphasis after the pickup', () => {
  const plan = roundPlan({ ...CONDUCTING.transfer, coached: false });
  assert.equal(visibleBeat(plan, .01).accent, true);
  for (let i = 0; i < 7; i++) {
    const beat = visibleBeat(plan, plan.barSeconds + i * plan.step + .01);
    assert.equal(beat.coached, false);
    assert.equal(beat.accent, false);
  }
});

test('timing scoring differentiates early/late, misses and extra taps', () => {
  const result = scoreRound([1, 2, 3, 4, 5, 6], [3.031, 1.025, .975, 2.02, 4.01, 6]);
  assert.deepEqual(result.hits, [-25, 20, 31, 10, null, 0]);
  assert.equal(result.extras, 1);
  assert.equal(result.meanError, 17);
  assert.equal(result.passed, true);
  assert.equal(scoreRound([1, 2, 3], [1, 1.01, 2]).passed, false);
  assert.equal(scoreRound([1], []).meanError, null);
});

test('retry changes both grouping and tempo and preserves the first held-out plan', () => {
  assert.equal(transferPattern(0), CONDUCTING.transfer);
  const variants = Array.from({ length: 6 }, (_, attempt) => transferPattern(attempt));
  assert.equal(new Set(variants.map(({ groups, step }) => groups.join('+') + ' @ ' + step)).size, 6);
  for (let i = 0; i < variants.length; i++) {
    const current = variants[i];
    const next = variants[(i + 1) % variants.length];
    assert.notDeepEqual(current.groups, next.groups);
    assert.notEqual(current.step, next.step);
    const plan = roundPlan({ ...current, coached: false });
    assert.equal(plan.subdivisions, 7);
    assert.equal(plan.targets.length, 6);
    assert.equal(visibleBeat(plan, plan.barSeconds + .01).accent, false);
  }
  assert.equal(transferPattern(6), CONDUCTING.transfer);
});

test('duplicate taps preserve the best hit and count the rejected tap as extra', () => {
  assert.deepEqual(scoreRound([1, 2, 3], [1, .88, 2.02, 2.99]).hits, [0, 20, -10]);
  assert.equal(scoreRound([1, 2, 3], [1, .88, 2.02, 2.99]).extras, 1);
  assert.deepEqual(scoreRound([1, 1.2], [.9, 1.08], .13).hits, [-100, -120]);
  assert.deepEqual(scoreRound([5], [5.13]).hits, [130]);
});

test('3:2 performance supports solo practice without exposing a two-voice pass', () => {
  const both = polyPlan('poly-guided');
  const solo = polyPlan('poly-guided', 0, 'b');
  assert.equal(both.start, POLY_DEMO_CYCLES * POLY_PULSES * both.step);
  assert.deepEqual(both.indexTargets.a, [12, 14, 16, 18, 20, 22]);
  assert.deepEqual(both.indexTargets.b, [12, 15, 18, 21]);
  assert.deepEqual(both.meetings, [12, 18]);
  assert.deepEqual(solo.voices, ['b']);
  assert.equal(scorePoly(solo, { a: [], b: solo.targets.b }).passed, true);
  assert.equal(scorePoly(solo, { a: [], b: solo.targets.b }).entrances.length, 0);
  assert.equal(scorePoly(both, { a: [], b: both.targets.b }).passed, false);
});

test('held-out 3:2 variants retain subdivision ratios, shift entrance or tempo, and never cue performance', () => {
  const guided = polyPlan('poly-guided');
  const variants = Array.from({ length: 5 }, (_, attempt) => polyPlan('poly-transfer', attempt, 'a'));
  assert.equal(new Set(variants.map(({ phases, step }) => phases.join(':') + ':' + step)).size, 5);
  for (const variant of variants) {
    assert.notEqual(variant.step, guided.step);
    assert.notDeepEqual(variant.patterns, guided.patterns);
    assert.deepEqual(variant.voices, ['a', 'b']);
    assert.equal(variant.meetings.length, POLY_PLAY_CYCLES);
    for (const [voice, spacing] of [['a', 2], ['b', 3]]) {
      const grid = variant.patterns[voice];
      assert.ok(grid.every((pulse, i) => (grid[(i + 1) % grid.length] + POLY_PULSES - pulse) % POLY_PULSES === spacing));
    }
    for (let i = POLY_DEMO_CYCLES * POLY_PULSES; i < (POLY_DEMO_CYCLES + POLY_PLAY_CYCLES) * POLY_PULSES; i++) {
      assert.deepEqual(polyBeat(variant, i), { pulse: i % POLY_PULSES, demo: false, coached: false, a: false, b: false });
    }
  }
});

test('3:2 grade requires both hands to meet, in addition to independent timing and counting duplicates', () => {
  const plan = polyPlan('poly-guided');
  const ideal = scorePoly(plan, plan.targets);
  assert.equal(ideal.passed, true);
  assert.equal(ideal.together, 2);
  const skewed = scorePoly(plan, {
    a: plan.targets.a.map((time) => time - .07),
    b: plan.targets.b.map((time) => time + .07),
  });
  assert.equal(skewed.byVoice.a.passed, true);
  assert.equal(skewed.byVoice.b.passed, true);
  assert.equal(skewed.entrances[0].delta, 140);
  assert.equal(skewed.passed, false);
  const sprayed = scorePoly(plan, { a: [...plan.targets.a, ...plan.targets.a], b: plan.targets.b });
  assert.equal(sprayed.byVoice.a.extras, 6);
  assert.equal(sprayed.passed, false);
});
