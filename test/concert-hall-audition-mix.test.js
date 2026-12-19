import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDITION_FADE_SECONDS, AUDITION_SCOPE_GAINS, auditionMixAt, freshAuditionMix, transitionAuditionMix,
} from '../src/concert-hall-audition-mix.js';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-11, `${actual} != ${expected}`);

test('fresh audience enters unchanged unity/unity mix; isolated ends are exact and never boosted', () => {
  assert.equal(AUDITION_FADE_SECONDS, .045);
  assert.deepEqual(AUDITION_SCOPE_GAINS, {
    mix: { a: 1, b: 1 },
    a: { a: 1, b: 0 },
    b: { a: 0, b: 1 },
  });
  const fresh = freshAuditionMix(12.3);
  assert.equal(fresh.scope, 'mix');
  assert.deepEqual(auditionMixAt(fresh, 40), { a: 1, b: 1 });
  const solo = transitionAuditionMix(fresh, 'a', 13.1);
  assert.equal(auditionMixAt(solo, 13.1).b, 1);
  near(auditionMixAt(solo, 13.1225).b, .5);
  assert.deepEqual(auditionMixAt(solo, 13.145), { a: 1, b: 0 });
  const other = transitionAuditionMix(solo, 'b', 14);
  assert.deepEqual(auditionMixAt(other, 14.1), { a: 0, b: 1 });
  const back = transitionAuditionMix(other, 'mix', 14.2);
  assert.deepEqual(auditionMixAt(back, 15), { a: 1, b: 1 });
  assert.deepEqual(auditionMixAt(solo, 15), { a: 1, b: 0 });
  assert.deepEqual(freshAuditionMix(30).to, { a: 1, b: 1 });
});

test('quick and same-clock switches pin actual interpolated pairs rather than jumping to old targets', () => {
  const first = transitionAuditionMix(freshAuditionMix(0), 'a', 1);
  const second = transitionAuditionMix(first, 'b', 1.018);
  near(second.from.a, 1);
  near(second.from.b, .6);
  assert.deepEqual(second.from, auditionMixAt(first, 1.018));
  near(auditionMixAt(second, 1.0405).a, .5);
  near(auditionMixAt(second, 1.0405).b, .8);
  const third = transitionAuditionMix(second, 'a', 1.018);
  assert.deepEqual(third.from, second.from);
  assert.deepEqual(auditionMixAt(third, 1.07), { a: 1, b: 0 });
  assert.strictEqual(transitionAuditionMix(second, 'b', 1.031), second);
});

test('arbitrary fast native-time switch series stays bounded and ends at the last selection', () => {
  let mix = freshAuditionMix(0);
  for (let i = 1; i <= 240; i++) {
    const at = i / 500;
    const next = transitionAuditionMix(mix, ['a', 'b', 'mix'][i % 3], at);
    assert.deepEqual(next.from, auditionMixAt(mix, at));
    near(next.end - next.start, .045);
    for (let j = 0; j <= 5; j++) {
      const values = auditionMixAt(next, at + .009 * j);
      assert.ok(Object.values(values).every((gain) => gain >= 0 && gain <= 1));
    }
    mix = next;
  }
  assert.equal(mix.scope, 'a');
  assert.deepEqual(auditionMixAt(mix, 1), { a: 1, b: 0 });
});

test('malformed scope or audio clock cannot change the active gain transition', () => {
  const fresh = freshAuditionMix(2);
  for (const bad of [undefined, null, NaN, Infinity, -1, '2']) {
    assert.equal(freshAuditionMix(bad), null);
    assert.equal(auditionMixAt(fresh, bad), null);
    assert.equal(transitionAuditionMix(fresh, 'b', bad), null);
  }
  for (const scope of ['both', 'muted', '__proto__', 'constructor', ['a'], null]) {
    assert.equal(transitionAuditionMix(fresh, scope, 3), null);
  }
  assert.equal(transitionAuditionMix(fresh, 'a', 1.99), null);
  assert.equal(transitionAuditionMix(fresh, 'b', Number.MAX_VALUE), null);
  assert.deepEqual(auditionMixAt(fresh, 5), { a: 1, b: 1 });
});
