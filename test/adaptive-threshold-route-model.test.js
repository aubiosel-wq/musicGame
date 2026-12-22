import test from 'node:test';
import assert from 'node:assert/strict';
import {
  THRESHOLD_ROUTE_CASES as cases, THRESHOLD_ROUTE_LEVELS as levels,
  THRESHOLD_ROUTE_STATES as states, emptyThresholdRouteDraft as empty,
  runThresholdRoute as run, gradeThresholdRoute as grade,
} from '../src/adaptive-threshold-route-model.js';

const C = 'calm', T = 'tense';
const policy = (exitLow, enterHigh) => ({ exitLow, enterHigh });

test('the two authored probe pairs have equal risk and opposite immediate approach', () => {
  assert.deepEqual(cases.map(c => c.id), ['guide', 'transfer']);
  const [guide, transfer] = cases;
  assert.deepEqual(guide.probes, [8, 11]);
  assert.deepEqual(transfer.probes, [3, 8]);
  assert.deepEqual(guide.probes.map(i => guide.risk[i]), [52, 52]);
  assert.deepEqual(transfer.probes.map(i => transfer.risk[i]), [62, 62]);
  assert.deepEqual(guide.probes.map(i => Math.sign(guide.risk[i] - guide.risk[i - 1])), [-1, 1]);
  assert.deepEqual(transfer.probes.map(i => Math.sign(transfer.risk[i] - transfer.risk[i - 1])), [1, -1]);
  assert.notDeepEqual(guide.requiredTransitions, transfer.requiredTransitions);
});

test('the same samples produce extra state changes under a single threshold', () => {
  const guide = run('guide', policy(40, 60));
  assert.deepEqual(guide.singleTransitions, [2, 3, 4, 5, 6, 9, 11, 14]);
  assert.deepEqual(guide.bandTransitions, [6, 10, 12, 15]);
  const transfer = run('transfer', policy(30, 70));
  assert.deepEqual(transfer.singleTransitions, [2, 4, 5, 9, 11, 15]);
  assert.deepEqual(transfer.bandTransitions, [5, 10, 13, 16]);
  assert.deepEqual([guide.single[8], guide.single[11], transfer.single[3], transfer.single[8]], [T, T, T, T]);
});

test('entry at exactly the high threshold and exit at exactly the low threshold take effect at the labelled sample', () => {
  const r = run('guide', policy(40, 60));
  assert.deepEqual([r.band[5], r.band[6], r.band[9], r.band[10]], [C, T, T, C]);
  const s = run('transfer', policy(30, 70));
  assert.deepEqual([s.band[9], s.band[10], s.band[11]], [T, C, C]);
  // The two equal observations are strictly inside the allowed deadband:
  // their states cannot be recovered by measuring a single sample alone.
  assert.deepEqual([r.band[8], r.band[11]], [T, C]);
  assert.deepEqual([s.band[3], s.band[8]], [C, T]);
});

test('invalid, reversed or coincident bounds do not create a route or pass', () => {
  for (const item of [null, {}, policy(50, 50), policy(60, 40), policy('40', 60),
    policy(40, 62), policy(NaN, 60), policy(40, Infinity)]) {
    const receipt = run('guide', item);
    assert.equal(receipt.band, null);
    assert.equal(receipt.bandTransitions, null);
    assert.ok(receipt.single.length > 0);
    assert.equal(grade('guide', item).passed, false);
  }
  assert.throws(() => run('unregistered', policy(40, 60)), RangeError);
  assert.throws(() => grade('unregistered', {}), RangeError);
});

test('equal numbers of changes with misplaced boundaries and prediction-only guesses do not pass', () => {
  const foil = run('guide', policy(50, 60));
  assert.deepEqual(foil.bandTransitions, [6, 9, 12, 14]);
  assert.deepEqual(grade('guide', { ...policy(50, 60), first: T, second: C }),
    { passed: false, checks: { thresholds: false, first: true, second: true } });
  assert.deepEqual(grade('transfer', { ...policy(30, 70), first: T, second: C }),
    { passed: false, checks: { thresholds: true, first: false, second: false } });
  assert.deepEqual(grade('guide', { ...policy(40, 60), first: T }),
    { passed: false, checks: { thresholds: true, first: true, second: false } });
});

test('all offered pairs and partial/full predictions match only the authored passing policies', () => {
  const expected = {
    guide: { lower: [40, 45], upper: [55, 60], first: T, second: C },
    transfer: { lower: [30, 35, 40, 45], upper: [65, 70], first: C, second: T },
  };
  let audited = 0;
  const passes = [];
  for (const { id } of cases) {
    let count = 0;
    const spec = expected[id];
    for (const exitLow of [null, ...levels]) for (const enterHigh of [null, ...levels])
      for (const first of [null, ...states]) for (const second of [null, ...states]) {
        const thresholds = spec.lower.includes(exitLow) && spec.upper.includes(enterHigh);
        const checks = { thresholds, first: first === spec.first, second: second === spec.second };
        const passed = checks.thresholds && checks.first && checks.second;
        assert.deepEqual(grade(id, { exitLow, enterHigh, first, second }), { passed, checks });
        audited++;
        count += passed ? 1 : 0;
      }
    passes.push(count);
  }
  assert.equal(audited, 2178);
  assert.deepEqual(passes, [4, 8]);
});

test('tickets are immutable and an edit or sample run cannot carry over a previous state', () => {
  const a = empty(), b = empty();
  a.first = T;
  assert.equal(b.first, null);
  assert.ok(Object.isFrozen(cases[0].risk) && Object.isFrozen(cases[1].requiredTransitions));
  const r = run('guide', policy(40, 60));
  r.band[0] = T;
  assert.equal(run('guide', policy(40, 60)).band[0], C);
  assert.equal(run('transfer', policy(30, 70)).band[0], C);
});
