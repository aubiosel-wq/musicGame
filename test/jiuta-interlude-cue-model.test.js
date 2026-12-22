import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  INTERLUDE_CASES, INTERLUDE_SOURCES, INTERLUDE_TAIL_OPTIONS,
  emptyInterludeDraft, gradeInterludeCue, interludeCell,
} from '../src/jiuta-interlude-cue-model.js';

const guide = { lastOnset: 3, vocalEnd: 6, instrumentOnly: 6, tail: 'unknown' };
const transfer = { lastOnset: 4, vocalEnd: 7, instrumentOnly: 8, tail: 'unknown' };

test('original case data and primary source links are immutable, local and separately scoped', () => {
  assert.deepEqual(INTERLUDE_CASES.map(({ id, size, cutoff }) => [id, size, cutoff]), [
    ['guide', 12, 10], ['transfer', 14, 12],
  ]);
  assert.equal(Object.isFrozen(INTERLUDE_CASES), true);
  for (const c of INTERLUDE_CASES) {
    assert.equal(Object.isFrozen(c), true);
    for (const lane of [c.voice, c.instrument]) {
      assert.equal(Object.isFrozen(lane), true);
      let priorEnd = 0;
      for (const span of lane) {
        assert.equal(Object.isFrozen(span), true);
        assert.ok(Number.isInteger(span.start) && Number.isInteger(span.end));
        assert.ok(priorEnd <= span.start && span.start < span.end && span.end <= c.cutoff);
        priorEnd = span.end;
      }
    }
  }
  assert.equal(INTERLUDE_SOURCES.length, 2);
  assert.equal(Object.isFrozen(INTERLUDE_SOURCES), true);
  for (const source of INTERLUDE_SOURCES) {
    assert.equal(Object.isFrozen(source), true);
    assert.match(source.href, /^https:\/\/www2\.ntj\.jac\.go\.jp\/dglib\/.+\/index\.html$/);
  }
});

test('half-open voice onset, written end, and accompaniment are distinct marks', () => {
  assert.deepEqual(interludeCell('guide', 2), { observed: true, voice: false, instrument: false });
  assert.deepEqual(interludeCell('guide', 3), { observed: true, voice: true, instrument: true });
  assert.deepEqual(interludeCell('guide', 5), { observed: true, voice: true, instrument: false });
  assert.deepEqual(interludeCell('guide', 6), { observed: true, voice: false, instrument: true });
  assert.deepEqual(interludeCell('guide', 8), { observed: true, voice: false, instrument: false });
});

test('instrument without voice after the written end begins after the documented gap in transfer', () => {
  assert.deepEqual(interludeCell('transfer', 6), { observed: true, voice: true, instrument: false });
  assert.deepEqual(interludeCell('transfer', 7), { observed: true, voice: false, instrument: false });
  assert.deepEqual(interludeCell('transfer', 8), { observed: true, voice: false, instrument: true });
  assert.equal(gradeInterludeCue('transfer', transfer).passed, true);
  for (const tick of [7, 9, 11]) {
    assert.deepEqual(gradeInterludeCue('transfer', { ...transfer, instrumentOnly: tick }), {
      passed: false, checks: { lastOnset: true, vocalEnd: true, instrumentOnly: false, tail: true },
    });
  }
});

test('excerpt frontier and known empty grid cell cannot be conflated', () => {
  for (const [id, knownEmpty, cut] of [['guide', 8, 10], ['transfer', 10, 12]]) {
    assert.deepEqual(interludeCell(id, knownEmpty), { observed: true, voice: false, instrument: false });
    assert.deepEqual(interludeCell(id, cut - 1), { observed: true, voice: false, instrument: true });
    for (const t of [cut, cut + 1]) {
      assert.deepEqual(interludeCell(id, t), { observed: false, voice: false, instrument: false });
    }
  }
  for (const t of [undefined, null, '6', 1.5, -1, 12]) assert.throws(() => interludeCell('guide', t), RangeError);
  assert.throws(() => interludeCell('invented', 0), RangeError);
});

test('the same number of shifted cue markers earns no positional credit', () => {
  assert.deepEqual(gradeInterludeCue('guide', { lastOnset: 4, vocalEnd: 7, instrumentOnly: 7, tail: 'unknown' }), {
    passed: false, checks: { lastOnset: false, vocalEnd: false, instrumentOnly: false, tail: true },
  });
  assert.deepEqual(gradeInterludeCue('guide', { ...guide, vocalEnd: guide.lastOnset }), {
    passed: false, checks: { lastOnset: true, vocalEnd: false, instrumentOnly: true, tail: true },
  });
  assert.deepEqual(gradeInterludeCue('guide', { ...guide, instrumentOnly: 4 }), {
    passed: false, checks: { lastOnset: true, vocalEnd: true, instrumentOnly: false, tail: true },
  });
});

test('certainty about the unseen tail is a separate error, even after a fully correct local handoff', () => {
  for (const [id, expected] of [['guide', guide], ['transfer', transfer]]) {
    for (const tail of ['continues', 'vocal-return', '', null]) {
      assert.deepEqual(gradeInterludeCue(id, { ...expected, tail }), {
        passed: false, checks: { lastOnset: true, vocalEnd: true, instrumentOnly: true, tail: false },
      });
    }
  }
  const empty = emptyInterludeDraft();
  empty.lastOnset = 3;
  assert.equal(emptyInterludeDraft().lastOnset, null);
  assert.equal(gradeInterludeCue('guide', { ...guide, lastOnset: '3' }).checks.lastOnset, false);
  assert.throws(() => gradeInterludeCue('invented', guide), RangeError);
});

test('only one full-credit draft per case across all grid lines, all tail choices and blank fields', () => {
  const valid = { guide, transfer };
  let drafts = 0;
  for (const { id, size } of INTERLUDE_CASES) {
    const lines = [null, ...Array.from({ length: size + 1 }, (_, i) => i)];
    const accepted = [];
    for (const lastOnset of lines) for (const vocalEnd of lines) for (const instrumentOnly of lines) {
      for (const tail of [null, ...INTERLUDE_TAIL_OPTIONS]) {
        const draft = { lastOnset, vocalEnd, instrumentOnly, tail };
        drafts += 1;
        if (gradeInterludeCue(id, draft).passed) accepted.push(draft);
      }
    }
    assert.deepEqual(accepted, [valid[id]]);
  }
  assert.equal(drafts, 27360);
});
