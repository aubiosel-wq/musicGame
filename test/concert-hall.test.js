import test from 'node:test';
import assert from 'node:assert/strict';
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
