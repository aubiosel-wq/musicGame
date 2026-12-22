import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOW_DISTRIBUTION_CASES, emptyBowDistributionDraft, gradeBowDistribution,
} from '../src/bow-distribution-model.js';

const [guide, transfer] = BOW_DISTRIBUTION_CASES;
const draft = (first, second) => ({ first, second });

test('the two original finite rails keep frog and tip coordinates stable while travel reverses', () => {
  assert.deepEqual(BOW_DISTRIBUTION_CASES.map(c => ({
    id: c.id, railMax: c.railMax, start: c.start, end: c.end,
    durations: c.durations, direction: c.direction, reserve: c.reserve,
    minimumReserve: c.minimumReserve,
  })), [
    { id: 'guide', railMax: 24, start: 2, end: 14, durations: [2, 3, 1],
      direction: 'toward-tip', reserve: 10, minimumReserve: 6 },
    { id: 'transfer', railMax: 24, start: 22, end: 4, durations: [1, 3, 2],
      direction: 'toward-frog', reserve: 4, minimumReserve: 4 },
  ]);
  assert.ok(BOW_DISTRIBUTION_CASES.every(c => c.reserve >= c.minimumReserve));
  assert.ok(Object.isFrozen(BOW_DISTRIBUTION_CASES));
  assert.ok(BOW_DISTRIBUTION_CASES.every(c => Object.isFrozen(c) && Object.isFrozen(c.durations)));
});

test('duration-proportional shares fit both exact endpoint and direction constraints', () => {
  assert.deepEqual(gradeBowDistribution(guide.id, draft(6, 12)), {
    passed: true, checks: { order: true, proportional: true }, allocations: [4, 6, 2],
    totalDistance: 12, totalDuration: 6,
  });
  assert.deepEqual(gradeBowDistribution(transfer.id, draft(19, 10)), {
    passed: true, checks: { order: true, proportional: true }, allocations: [3, 9, 6],
    totalDistance: 18, totalDuration: 6,
  });
});

test('equal-sized pieces use the same totals and reserve, but are not equal modeled speeds', () => {
  const g = gradeBowDistribution(guide.id, draft(6, 10));
  const t = gradeBowDistribution(transfer.id, draft(16, 10));
  for (const [res, expected, total] of [[g, [4, 4, 4], 12], [t, [6, 6, 6], 18]]) {
    assert.equal(res.passed, false);
    assert.deepEqual(res.checks, { order: true, proportional: false });
    assert.deepEqual(res.allocations, expected);
    assert.equal(res.allocations.reduce((sum, n) => sum + n), total);
    assert.equal(res.totalDistance, total);
    assert.ok(!Object.hasOwn(res.checks, 'reserve'), 'fixed landing is not independently graded');
  }
});

test('the same allocation multiset in the wrong temporal order is rejected', () => {
  const g = gradeBowDistribution(guide.id, draft(8, 12)); // [6,4,2] instead of [4,6,2]
  const t = gradeBowDistribution(transfer.id, draft(13, 10)); // [9,3,6] instead of [3,9,6]
  assert.deepEqual(g.allocations, [6, 4, 2]);
  assert.deepEqual(t.allocations, [9, 3, 6]);
  for (const r of [g, t]) assert.deepEqual(r.checks, { order: true, proportional: false });
});

test('missing, repeated, reversed, fractional and out-of-rail joints do not invent allocations', () => {
  for (const [c, pairs] of [
    [guide, [[null, 12], [6], [6, 6], [12, 6], [2, 12], [6, 14], [6, 15], [1, 12], ['6', 12], [6.5, 12]]],
    [transfer, [[null, 10], [19], [10, 10], [10, 19], [22, 10], [19, 4], [19, 3], [23, 10], [19, NaN], [19, Infinity]]],
  ]) {
    for (const pair of pairs) {
      const r = gradeBowDistribution(c.id, draft(...pair));
      assert.equal(r.passed, false);
      assert.deepEqual(r.checks, { order: false, proportional: false });
      assert.equal(r.allocations, null);
    }
    assert.equal(gradeBowDistribution(c.id).allocations, null);
  }
  assert.throws(() => gradeBowDistribution('other', draft(6, 12)), RangeError);
});

test('all typed rail pairs and unset cells have exactly one full pass per case', () => {
  const results = [];
  let examined = 0;
  for (const c of BOW_DISTRIBUTION_CASES) {
    const offered = [null, ...Array.from({ length: c.railMax + 1 }, (_, n) => n)];
    const solutions = [];
    for (const first of offered) {
      for (const second of offered) {
        examined++;
        if (gradeBowDistribution(c.id, draft(first, second)).passed) solutions.push([first, second]);
      }
    }
    results.push(solutions);
  }
  assert.equal(examined, 1352);
  assert.deepEqual(results, [[[6, 12]], [[19, 10]]]);
});

test('drafts, grades and grade arrays do not contaminate the next case or fresh attempt', () => {
  const x = emptyBowDistributionDraft();
  const y = emptyBowDistributionDraft();
  assert.notEqual(x, y);
  x.first = 6;
  assert.deepEqual(y, { first: null, second: null });
  const grade = gradeBowDistribution(guide.id, draft(6, 12));
  grade.allocations[0] = 99;
  grade.checks.order = false;
  assert.deepEqual(gradeBowDistribution(guide.id, draft(6, 12)).allocations, [4, 6, 2]);
  assert.equal(gradeBowDistribution(transfer.id, draft(6, 12)).passed, false);
});
