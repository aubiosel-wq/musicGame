import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import trace from '../qa/first-player-clock-trace.cjs';

const {traceAudioClock} = trace;
const sample = {
  state: 'running', currentSeconds: 2.090, nowMs: 4000, stampMs: 4000, resumedAtMs: 3950,
};
const pair = (contextTime, performanceTime) => ({contextTime, performanceTime});
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);
const run = fields => traceAudioClock({...sample, ...fields});

test('a controlled stale pairing separates the observer from the resume-screened comparison by 40 ms', () => {
  const read = run({pair: pair(1.950, 3900)});
  assert.equal(read.pairStatus, 'eligible');
  assert.equal(read.resumeStatus, 'pre-resume');
  assert.equal(read.resumeAgeMs, 50);
  assert.equal(read.pairSinceResumeMs, -50);
  assert.equal(read.pairAgeMs, 100);
  assert.deepEqual(read.observer, {source: 'output', seconds: 2.05});
  assert.deepEqual(read.resumeScreened, {source: 'fallback', seconds: 2.09});
  assert.deepEqual(read.candidates, {outputSeconds: 2.05, fallbackSeconds: 2.09});
  near(read.deltaMs, -40);
});

test('fresh and missing pair controls agree without claiming the same clock source', () => {
  const fresh = run({pair: pair(2.050, 3960)});
  assert.equal(fresh.resumeStatus, 'within-resume-bound');
  assert.deepEqual(fresh.observer, fresh.resumeScreened);
  assert.equal(fresh.observer.source, 'output');
  near(fresh.observer.seconds, 2.09);
  near(fresh.deltaMs, 0);

  const missing = run({pair: null});
  assert.equal(missing.pairStatus, 'missing');
  assert.equal(missing.resumeStatus, 'not-applicable');
  assert.deepEqual(missing.observer, {source: 'fallback', seconds: 2.09});
  assert.deepEqual(missing.observer, missing.resumeScreened);
  assert.equal(missing.deltaMs, 0);
});

test('the minus-2 ms resume tolerance includes its exact edge, but not a pair just before', () => {
  const edge = run({pair: pair(1.997, 3948)});
  assert.equal(edge.resumeStatus, 'within-resume-bound');
  assert.equal(edge.pairSinceResumeMs, -2);
  assert.equal(edge.resumeScreened.source, 'output');
  near(edge.resumeScreened.seconds, 2.049);

  const before = run({pair: pair(1.997, 3947.999)});
  assert.equal(before.observer.source, 'output');
  assert.equal(before.resumeStatus, 'pre-resume');
  assert.equal(before.resumeScreened.source, 'fallback');
  near(before.deltaMs, -40.999);
});

test('absent or future resume observations do not certify an otherwise usable pair', () => {
  for (const resumedAtMs of [undefined, null, -1, NaN, Infinity, 4001]) {
    const read = run({pair: pair(1.950, 3900), resumedAtMs});
    assert.equal(read.pairStatus, 'eligible');
    assert.equal(read.observer.source, 'output');
    assert.equal(read.resumeStatus, 'unknown');
    assert.equal(read.pairSinceResumeMs, null);
    assert.deepEqual(read.resumeScreened, {source: 'unknown', seconds: null});
    assert.equal(read.deltaMs, null);
  }
  const missing = run({resumedAtMs: null});
  assert.deepEqual(missing.resumeScreened, {source: 'fallback', seconds: 2.09});
});

test('the trace distinguishes exceptions, unusable pairs and strict clock/quantum bounds', () => {
  for (const [fields, expected] of [
    [{pairRead: 'threw'}, 'read-threw'],
    [{pair: pair(Infinity, 3950)}, 'invalid-pair'],
    [{pair: pair(1.950, 0)}, 'non-positive-pair'],
    [{pair: pair(1.950, 3000)}, 'outside-performance-window'],
    [{pair: pair(1.950, 5000)}, 'outside-performance-window'],
    [{pair: pair(2.090 + .125 + .000001, 3950)}, 'ahead-of-context'],
  ]) {
    const read = run(fields);
    assert.equal(read.pairStatus, expected);
    assert.equal(read.resumeStatus, 'not-applicable');
    assert.equal(read.observer.source, 'fallback');
    assert.deepEqual(read.resumeScreened, read.observer);
  }
  assert.equal(run({pair: pair(2.090 + .125, 3950)}).pairStatus, 'eligible');
  assert.equal(run({pair: pair(1.950, 3000.001)}).pairStatus, 'eligible');
});

test('clock trace records the raw candidate and reason when the event timestamp is normalized', () => {
  for (const [stampMs, why] of [[NaN,'missing-or-invalid'],[0,'non-positive'],[3000,'outside-performance-window'],[5000,'outside-performance-window']]) {
    const read = run({stampMs});
    assert.equal(read.rawStampMs, Number.isFinite(stampMs) ? stampMs : null);
    assert.equal(read.stampMs, 4000);
    assert.equal(read.stampSource, why);
    assert.deepEqual(read.observer, {source: 'fallback', seconds: 2.09});
  }
  const supplied = run({stampMs: 3999});
  assert.equal(supplied.stampSource, 'provided');
  assert.equal(supplied.stampMs, 3999);
  near(supplied.observer.seconds, 2.089);
});

test('an unavailable or invalid context never yields a coordinate', () => {
  for (const [fields, expected] of [
    [{state: 'suspended'}, 'context-not-running'],
    [{state: 'closed'}, 'context-not-running'],
    [{state: 'interrupted'}, 'context-not-running'],
    [{currentSeconds: NaN}, 'invalid-clock'],
    [{nowMs: Infinity}, 'invalid-clock'],
  ]) {
    const read = run({...fields, pair: pair(1.950,3900)});
    assert.equal(read.pairStatus, expected);
    assert.deepEqual(read.observer, {source:'unavailable', seconds:null});
    assert.deepEqual(read.resumeScreened, read.observer);
    assert.equal(read.deltaMs, null);
  }
});

test('the diagnostic is free of application or host state and does not mutate the sample', () => {
  const input = Object.freeze({...sample, pair: Object.freeze(pair(1.950, 3900))});
  const witness = runInNewContext(`(${traceAudioClock.toString()})(input)`, {input});
  assert.deepEqual(JSON.parse(JSON.stringify(witness)), traceAudioClock(input));
  assert.equal(input.pair.performanceTime, 3900);
});
