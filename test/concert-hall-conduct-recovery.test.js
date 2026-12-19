import test from 'node:test';
import assert from 'node:assert/strict';
import { CONDUCTING, roundPlan, scoreRound, transferPattern } from '../src/concert-hall-model.js';
import { conductingRecovery } from '../src/concert-hall-conduct-recovery.js';
import { polyRecovery } from '../src/concert-hall-recovery.js';

const guide = roundPlan({ ...CONDUCTING.guided, coached: true });
const result = (mode, plan, taps, transferOpen = false) =>
  ({ mode, score: scoreRound(plan.targets, taps), transferOpen });
const action = (recommendation) => [recommendation.id, recommendation.mode];

test('a missed and an over-hit guided performance prepare the existing guide, with different advice', () => {
  const missing = result('guided', guide, guide.targets.slice(0, 4));
  const excess = result('guided', guide, [...guide.targets, 2.72, 2.92], true);
  assert.deepEqual([missing.score.matched, missing.score.extras, missing.score.passed], [4, 0, false]);
  assert.deepEqual([excess.score.matched, excess.score.extras, excess.score.passed], [6, 2, false]);
  const practice = conductingRecovery(missing), fewer = conductingRecovery(excess);
  assert.deepEqual(action(practice), ['conduct-practice', 'guided']);
  assert.deepEqual(action(fewer), ['conduct-practice', 'guided']);
  assert.match(practice.note, /命中还未达标/);
  assert.match(fewer.note, /多击较多/);
});

test('a genuine passing guide can prepare only the already-available intended transfer', () => {
  const toleratesOne = result('guided', guide, [...guide.targets.slice(0, 5), 2.72]);
  assert.deepEqual([toleratesOne.score.matched, toleratesOne.score.extras, toleratesOne.score.passed], [5, 1, true]);
  assert.equal(conductingRecovery(toleratesOne), null);
  assert.equal(conductingRecovery({ ...toleratesOne, transferOpen: 'true' }), null);
  assert.deepEqual(action(conductingRecovery({ ...toleratesOne, transferOpen: true })),
    ['conduct-open-transfer', 'transfer']);
});

test('real wrong first transfer and six held-outs return without leaking old or next patterns', () => {
  const first = roundPlan({ ...transferPattern(0), coached: false });
  const stale = roundPlan({ ...CONDUCTING.guided, step: first.step });
  const wrong = result('transfer', first, stale.targets, true);
  assert.deepEqual([wrong.score.matched, wrong.score.extras, wrong.score.passed], [2, 4, false]);
  const returnGuide = conductingRecovery(wrong);
  assert.deepEqual(action(returnGuide), ['conduct-return-guide', 'guided']);
  let retry;
  for (let i = 0; i < 6; i++) {
    const plan = roundPlan({ ...transferPattern(i), coached: false });
    const failed = result('transfer', plan, plan.targets.slice(0, 3), true);
    const passed = result('transfer', plan, plan.targets, true);
    assert.strictEqual(conductingRecovery(failed), returnGuide);
    retry ??= conductingRecovery(passed);
    assert.strictEqual(conductingRecovery(passed), retry);
    assert.equal(conductingRecovery({ ...failed, transferOpen: false }), null);
    assert.equal(conductingRecovery({ ...passed, transferOpen: false }), null);
  }
  assert.deepEqual(action(retry), ['conduct-retry-transfer', 'transfer']);
  for (const data of [returnGuide, retry]) {
    assert.deepEqual(Object.keys(data).sort(), ['id', 'label', 'mode', 'note']);
    assert.doesNotMatch(data.note, /第.*格|\d|毫秒|分组/);
    assert.ok(Object.isFrozen(data));
  }
});

test('only the conducting score and existing permission matter, not transport or pattern data', () => {
  const args = result('guided', guide, guide.targets, true);
  for (const key of ['plan', 'targets', 'pattern', 'attempt', 'next']) {
    Object.defineProperty(args, key, { get() { throw Error('Recovery must not read ' + key); } });
  }
  assert.deepEqual(action(conductingRecovery(args)), ['conduct-open-transfer', 'transfer']);
  assert.equal(polyRecovery(args), null);
  for (const input of [
    null, { mode: 'listen' }, { ...args, mode: 'poly-guided' }, { ...args, mode: 'poly-transfer' },
    { ...args, score: null }, { ...args, score: { passed: true } },
    { ...args, score: { ...args.score, matched: -1 } },
    { ...args, score: { ...args.score, extras: -1 } },
    { ...args, score: { ...args.score, hits: Array(6) } },
  ]) assert.equal(conductingRecovery(input), null);
});
