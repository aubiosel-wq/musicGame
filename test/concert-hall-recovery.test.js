import test from 'node:test';
import assert from 'node:assert/strict';
import { polyPlan, scorePoly } from '../src/concert-hall-poly.js';
import { polyRecovery } from '../src/concert-hall-recovery.js';

const guide = 'poly-guided', blind = 'poly-transfer';
const plan = polyPlan(guide);
const written = (casePlan = plan) => structuredClone(casePlan.targets);
const recommend = (mode, casePlan, taps, transferOpen = false) =>
  polyRecovery({ mode, voices: casePlan.voices, score: scorePoly(casePlan, taps), transferOpen });
const route = (action) => [action.id, action.mode, action.focus];

test('only the independently failing guided stem is recommended, even when both meetings passed', () => {
  const tapsA = written();
  tapsA.a = tapsA.a.slice(0, 4);
  const missedA = scorePoly(plan, tapsA);
  assert.equal(missedA.byVoice.a.matched, 4);
  assert.equal(missedA.byVoice.b.matched, 4);
  assert.equal(missedA.together, 2);
  assert.equal(missedA.passed, false);
  assert.deepEqual(route(recommend(guide, plan, tapsA)), ['practice-a', guide, 'a']);

  const tapsB = written();
  tapsB.b.push(tapsB.b[0] + .2, tapsB.b[1] + .2);
  const extraB = scorePoly(plan, tapsB);
  assert.equal(extraB.byVoice.a.passed, true);
  assert.equal(extraB.byVoice.b.matched, 4);
  assert.equal(extraB.byVoice.b.extras, 2);
  assert.equal(extraB.byVoice.b.passed, false);
  assert.equal(extraB.together, 2);
  assert.deepEqual(route(recommend(guide, plan, tapsB)), ['practice-b', guide, 'b']);
});

test('fine individual timing can still need joint recovery; misses tolerated by scoring are not mislabeled', () => {
  const staggered = written();
  for (const voice of ['a', 'b']) {
    staggered[voice] = staggered[voice].map((time, i) =>
      plan.meetings.includes(plan.indexTargets[voice][i]) ? time + (voice === 'a' ? -.05 : .05) : time);
  }
  const score = scorePoly(plan, staggered);
  assert.equal(score.byVoice.a.matched, 6);
  assert.equal(score.byVoice.b.matched, 4);
  assert.deepEqual(score.entrances, [{ index: 12, delta: 100 }, { index: 18, delta: 100 }]);
  assert.equal(score.passed, false);
  assert.deepEqual(route(recommend(guide, plan, staggered)), ['practice-joint', guide, 'both']);

  const missingShared = written();
  missingShared.a.shift();
  assert.equal(scorePoly(plan, missingShared).byVoice.a.passed, true);
  assert.deepEqual(route(recommend(guide, plan, missingShared)), ['practice-joint', guide, 'both']);

  const tolerated = written();
  tolerated.a.splice(1, 1);
  assert.equal(scorePoly(plan, tolerated).passed, true);
  assert.deepEqual(route(recommend(guide, plan, tolerated, true)), ['open-transfer', blind, null]);

  assert.deepEqual(route(recommend(guide, plan, { a: [], b: [] })), ['practice-both', guide, 'both']);
});

test('actual single-voice guide pass prepares both without granting access; failed solo should retry itself', () => {
  for (const voice of ['a', 'b']) {
    const single = polyPlan(guide, 0, voice);
    const passed = recommend(guide, single, written(single));
    assert.deepEqual(route(passed), ['practice-both', guide, 'both']);
    assert.match(passed.note, /单练本身不解锁迁移/);
    assert.deepEqual(recommend(guide, single, written(single), true), passed);
    assert.deepEqual(route(recommend(guide, single, { a: [], b: [] })), ['practice-' + voice, guide, voice]);
  }
  assert.equal(recommend(guide, plan, written()), null);
  assert.deepEqual(route(recommend(guide, plan, written(), true)), ['open-transfer', blind, null]);
});

test('all five changed blind patterns fail back to the same neutral guide, or explicitly offer another blind', () => {
  const failedActions = [], passedActions = [];
  for (let attempt = 0; attempt < 5; attempt++) {
    const holdout = polyPlan(blind, attempt);
    const foil = written(holdout);
    foil.a = [];
    const lost = recommend(blind, holdout, foil, true);
    const passed = recommend(blind, holdout, written(holdout), true);
    assert.deepEqual(route(lost), ['practice-both', guide, 'both']);
    assert.deepEqual(route(passed), ['retry-transfer', blind, null]);
    assert.equal(recommend(blind, holdout, written(holdout), false), null);
    failedActions.push(lost);
    passedActions.push(passed);
  }
  assert.equal(new Set(failedActions).size, 1);
  assert.equal(new Set(passedActions).size, 1);
  assert.doesNotMatch(failedActions[0].note, /木音|金属音|第.*格|毫秒|[0-9]/);
  assert.doesNotMatch(passedActions[0].note, /木音|金属音|第.*格|毫秒|[0-9]/);
});

test('missing, inappropriate, ambiguous and contradictory score metadata offers no action', () => {
  const score = scorePoly(plan, written());
  assert.equal(polyRecovery(), null);
  assert.equal(polyRecovery(null), null);
  const done = { mode: guide, voices: plan.voices, score, transferOpen: true };
  for (const invalid of [
    { score: null }, { score: { passed: false } }, { mode: 'guided' }, { mode: 'listen' },
    { voices: ['a', 'a'] }, { voices: [,'a'] }, { voices: [['a'], 'b'] }, { voices: 'both' },
    { score: { ...score, passed: false } }, { score: { ...score, together: -1 } },
    { score: { ...score, entrances: [] } },
  ]) {
    assert.equal(polyRecovery({ ...done, ...invalid }), null);
  }
});
