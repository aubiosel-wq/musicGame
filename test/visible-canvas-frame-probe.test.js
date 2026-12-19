import test from 'node:test';
import assert from 'node:assert/strict';
import frameMetric from '../qa/visible-canvas-frame-summary.cjs';

const { MIN_GAPS_FOR_P95, summarizeFrameWindow } = frameMetric;
const sequence = (count, first, gap) => Object.freeze(Array.from({length: count}, (_, i) => first + i * gap));
const reported = (r) => [r.callbackCount, r.inWindowCount, r.gapCount, r.p50GapMs, r.p95GapMs];

test('shifted start is reported separately and cannot change equal in-window gaps', () => {
  const first = sequence(25, 8, 16), late = sequence(25, 217, 16);
  const earlyReport = summarizeFrameWindow(first, 650), lateReport = summarizeFrameWindow(late, 650);
  assert.deepEqual(reported(earlyReport), [25, 25, 24, 16, 16]);
  assert.deepEqual(reported(lateReport), reported(earlyReport));
  assert.deepEqual([earlyReport.firstCallbackMs, lateReport.firstCallbackMs], [8, 217]);
  assert.deepEqual([earlyReport.lastCallbackMs, lateReport.lastCallbackMs], [392, 601]);
  assert.deepEqual([earlyReport.coverageMs, lateReport.coverageMs], [384, 384]);
  assert.equal(earlyReport.coverageRatio, lateReport.coverageRatio);
  assert.equal(lateReport.p95MissingReason, null);
  assert.deepEqual(first, sequence(25, 8, 16));
  assert.deepEqual(late, sequence(25, 217, 16));
});

test('raw callback and admitted frame counts cannot be substituted for each other', () => {
  const r = summarizeFrameWindow([17, 33, 49, NaN, Infinity, 651, 667], 650);
  assert.deepEqual(r.callbacksMs, [17, 33, 49, 651, 667]);
  assert.deepEqual(reported(r), [5, 3, 2, 16, null]);
  assert.deepEqual([r.firstCallbackMs, r.lastCallbackMs, r.firstInWindowMs, r.lastInWindowMs], [17, 667, 17, 49]);
  assert.equal(r.coverageMs, 32);
  assert.ok(r.p95MissingReason);
});

test('zero or one admitted callback is no measured frame interval, never zero latency', () => {
  for (const [values, counts] of [
    [[], [0, 0]], [[651, 667], [2, 0]], [[290], [1, 1]], [[NaN], [0, 0]],
  ]) {
    const r = summarizeFrameWindow(values, 650);
    assert.deepEqual(reported(r), [...counts, 0, null, null]);
    assert.ok(r.p95MissingReason);
    if (!counts[0]) {
      assert.equal(r.firstCallbackMs, null);
      assert.equal(r.lastCallbackMs, null);
    }
    if (!counts[1]) {
      assert.equal(r.firstInWindowMs, null);
      assert.equal(r.lastInWindowMs, null);
    }
  }
});

test('a percentile requires 20 intervals, not 20 animation callbacks', () => {
  assert.equal(MIN_GAPS_FOR_P95, 20);
  const justBelow = summarizeFrameWindow(sequence(20, 2, 15), 650);
  assert.deepEqual(reported(justBelow), [20, 20, 19, 15, null]);
  assert.ok(justBelow.p95MissingReason);
  const varied = [4];
  // Twenty different intervals 15..34, traversed in descending order.
  for (let gap = 34; gap >= 15; gap--) varied.push(varied.at(-1) + gap);
  const r = summarizeFrameWindow(Object.freeze(varied), 650);
  assert.deepEqual(reported(r), [21, 21, 20, 24, 33]);
  assert.equal(r.p95MissingReason, null);
  assert.deepEqual(r.callbacksMs, varied);
});

test('window edges are inclusive and a discarded callback breaks interval adjacency', () => {
  const r = summarizeFrameWindow([-15, 0, 16, 651, 634, 650], 650);
  assert.deepEqual(r.callbacksMs, [-15, 0, 16, 651, 634, 650]);
  assert.deepEqual(reported(r), [6, 4, 2, 16, null]);
  assert.deepEqual([r.firstInWindowMs, r.lastInWindowMs, r.coverageMs, r.coverageRatio], [0, 650, 650, 1]);
  // Full span does not imply uniform coverage or a high-confidence p95.
  assert.equal(r.p95MissingReason, 'p95-below-minimum');
});

test('a coarsened or nonmonotonic callback clock cannot manufacture zero-duration intervals', () => {
  const repeated = summarizeFrameWindow(sequence(30, 100, 0), 650);
  assert.deepEqual(reported(repeated), [30, 30, 0, null, null]);
  assert.equal(repeated.p95MissingReason, 'no-in-window-gaps');
  const adversarial = summarizeFrameWindow([8, 24, 24, 10, 42], 650);
  assert.deepEqual(adversarial.callbacksMs, [8, 24, 24, 10, 42]);
  assert.equal(adversarial.gapCount, 2);
  assert.equal(adversarial.p50GapMs, 16);
  assert.equal(adversarial.p95GapMs, null);
});

test('invalid sampling windows are refused, not silently rounded into precision', () => {
  for (const span of [0, -1, NaN, Infinity])
    assert.throws(() => summarizeFrameWindow([1, 2, 3], span), TypeError);
  assert.throws(() => summarizeFrameWindow('1, 2', 650), TypeError);
});
