import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CASES, AUDIT_WINDOWS, fadeGains, progressAtFrame,
  makeDraft, setCurve, setPrediction, gradeDraft, makePreview,
} from '../src/crossfade-power-deck-model.js';
import {
  createCrossfadeBuffer, scheduleCrossfadePreview, createCrossfadeTransport,
} from '../src/crossfade-power-deck-audio.js';

const GUIDE = makeDraft('guide');
const TRANSFER = makeDraft('transfer');
const plan = (id, kind, draft = id === 'guide' ? GUIDE : TRANSFER) => makePreview(id, draft, { kind });
const near = (actual, expected, tolerance = 1e-8) =>
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`);
const createBuffer = (channels, length, sampleRate) => {
  const data = new Float32Array(length);
  return {
    channels, length, sampleRate, duration: length / sampleRate,
    getChannelData: index => { assert.equal(index, 0); return data; },
  };
};
const samples = (id, kind, draft) => createCrossfadeBuffer({ createBuffer }, plan(id, kind, draft)).getChannelData(0);

function meanWindow(data, [start, end], fn) {
  let sum = 0;
  for (let frame = start; frame < end; frame++) sum += fn(data[frame], frame);
  return sum / (end - start);
}

test('draft API is immutable, case-scoped, and supports erasing each answer independently', () => {
  assert.deepEqual(Object.keys(CASES), ['guide', 'transfer']);
  assert.equal(CASES.guide.frequency, 240);
  assert.equal(CASES.transfer.frequency, 320);
  assert.equal(makeDraft('__proto__'), null);
  assert.ok(Object.isFrozen(GUIDE));
  assert.deepEqual(GUIDE, { curve: null, prediction: null });
  assert.equal(setCurve(GUIDE, 'cosine'), GUIDE);
  assert.equal(setPrediction(GUIDE, true), GUIDE);
  assert.equal(setCurve({ curve: null, prediction: null }, 'linear'), null);
  assert.equal(gradeDraft('transfer', GUIDE), null);
  assert.equal(makePreview('transfer', GUIDE, { kind: 'dry-a' }), null);
  const updated = setPrediction(setCurve(GUIDE, 'linear'), 'bump');
  assert.deepEqual(updated, { curve: 'linear', prediction: 'bump' });
  assert.equal(setCurve(updated, 'linear'), updated);
  assert.equal(setPrediction(updated, 'bump'), updated);
  assert.deepEqual(setCurve(updated, null), { curve: null, prediction: 'bump' });
  assert.deepEqual(setPrediction(updated, null), { curve: 'linear', prediction: null });
  assert.deepEqual(TRANSFER, GUIDE);
});

test('all 24 drafts score separate decisions against the specified reference, 12 complete', () => {
  let attempts = 0, complete = 0;
  for (const [caseId, correctCurve, correctPrediction] of [
    ['guide', 'linear', 'bump'], ['transfer', 'equal-power', 'level'],
  ]) {
    const passing = [];
    for (const curve of [null, 'linear', 'equal-power']) {
      for (const prediction of [null, 'dip', 'level', 'bump']) {
        attempts++;
        if (curve !== null && prediction !== null) complete++;
        const draft = setPrediction(setCurve(makeDraft(caseId), curve), prediction);
        const result = gradeDraft(caseId, draft);
        assert.equal(result.curve, curve === correctCurve);
        assert.equal(result.prediction, prediction === correctPrediction);
        if (result.passed) passing.push([curve, prediction]);
      }
    }
    assert.deepEqual(passing, [[correctCurve, correctPrediction]]);
  }
  assert.equal(attempts, 24);
  assert.equal(complete, 12);
});

test('auditions snapshot only the selected curve, neither grade nor prediction determines playback', () => {
  assert.equal(plan('guide', 'draft'), null);
  assert.equal(plan('transfer', 'arbitrary'), null);
  const fade = setCurve(TRANSFER, 'linear');
  const snapshot = plan('transfer', 'draft', fade);
  assert.deepEqual(snapshot, { caseId: 'transfer', kind: 'draft', curve: 'linear', sampleRate: 48000, totalFrames: 57600 });
  assert.ok(Object.isFrozen(snapshot));
  assert.deepEqual(plan('transfer', 'draft', setPrediction(fade, 'bump')), snapshot);
  assert.deepEqual(plan('transfer', 'equal-power', fade), plan('transfer', 'equal-power'));
  assert.equal(plan('transfer', 'dry-b', fade).curve, null);
  assert.equal(plan('transfer', 'draft', setCurve(fade, 'equal-power')).curve, 'equal-power');
  assert.equal(snapshot.curve, 'linear');
});

test('curve interpolation is continuous through exact blend endpoints, with bounded ramps and stationary audit windows', () => {
  assert.deepEqual(AUDIT_WINDOWS, [[4800, 9600], [26400, 31200], [48000, 52800]]);
  assert.equal(progressAtFrame(-1), null);
  assert.equal(progressAtFrame(57600), null);
  assert.equal(progressAtFrame(3.5), null);
  for (const [frame, value] of [
    [0, 0], [9600, 0], [16800, .25], [24000, .5], [33600, .5], [40800, .75], [48000, 1], [57599, 1],
  ]) assert.equal(progressAtFrame(frame), value);
  let previous = 0;
  for (let frame = 0; frame < 57600; frame++) {
    const p = progressAtFrame(frame);
    assert.ok(p >= previous && p - previous < 1 / 28000);
    previous = p;
  }
  assert.deepEqual(fadeGains('equal-power', 0), [1, 0]);
  assert.deepEqual(fadeGains('equal-power', 1), [0, 1]);
  assert.deepEqual(fadeGains('linear', .25), [.75, .25]);
  assert.equal(fadeGains('invalid', .25), null);
  assert.equal(fadeGains('linear', NaN), null);
  for (const p of [0, .1, .25, .5, .75, .9, 1]) {
    const [a, b] = fadeGains('equal-power', p);
    near(a ** 2 + b ** 2, 1);
  }
});

test('reference source powers match; only guide correlates in whole-cycle windows', () => {
  for (const id of ['guide', 'transfer']) {
    const a = samples(id, 'dry-a');
    const b = samples(id, 'dry-b');
    for (const window of AUDIT_WINDOWS) {
      const pa = meanWindow(a, window, x => x * x);
      const pb = meanWindow(b, window, x => x * x);
      near(pa, .02);
      near(pb, .02);
      near(meanWindow(a, window, (x, i) => x * b[i]) / Math.sqrt(pa * pb), id === 'guide' ? 1 : 0);
    }
  }
});

test('actual mix samples resolve same endpoint power yet different midpoint power, without gain normalization', () => {
  const expected = {
    guide: { linear: .02, 'equal-power': .04 },
    transfer: { linear: .01, 'equal-power': .02 },
  };
  for (const [id, row] of Object.entries(expected)) {
    const a = samples(id, 'dry-a');
    const b = samples(id, 'dry-b');
    for (const [curve, expectedMid] of Object.entries(row)) {
      const mix = samples(id, curve);
      const [left, center, right] = AUDIT_WINDOWS;
      near(meanWindow(mix, left, x => x * x), .02);
      near(meanWindow(mix, center, x => x * x), expectedMid);
      near(meanWindow(mix, right, x => x * x), .02);
      const [g1, g2] = curve === 'linear' ? [.5, .5] : [Math.SQRT1_2, Math.SQRT1_2];
      for (let i = center[0]; i < center[1]; i++)
        near(mix[i], g1 * a[i] + g2 * b[i], 4e-8);
      // Outside the plateaus, the ramp is real: 25% and 75% samples use different, ordered weights.
      for (const n of [16807, 40811]) {
        const p = n < 24000 ? (n - 9600) / 28800 : .5 + (n - 33600) / 28800;
        const [w1, w2] = curve === 'linear' ? [1 - p, p] : [Math.cos(p * Math.PI / 2), Math.sin(p * Math.PI / 2)];
        near(mix[n], w1 * a[n] + w2 * b[n], 4e-8);
      }
      const draft = setCurve(makeDraft(id), curve);
      assert.deepEqual(samples(id, 'draft', draft), mix);
    }
  }
});

test('real buffer dimensions are fixed; edge gain prevents first/last discontinuities and leaves headroom', () => {
  const frozen = plan('transfer', 'dry-b');
  const buffer = createCrossfadeBuffer({ createBuffer, sampleRate: 44100 }, frozen);
  assert.deepEqual([buffer.channels, buffer.length, buffer.sampleRate, buffer.duration], [1, 57600, 48000, 1.2]);
  for (const id of ['guide', 'transfer']) for (const kind of ['dry-a', 'dry-b', 'linear', 'equal-power']) {
    const data = samples(id, kind);
    assert.equal(data[0], 0);
    assert.equal(data.at(-1), 0);
    assert.ok(Math.abs(data[1]) <= .283 / 1200);
    assert.ok(Math.abs(data.at(-2)) <= .283 / 1200);
    assert.ok(data.every(value => Math.abs(value) <= .283));
  }
  const b = buffer.getChannelData(0);
  for (const frame of [150, 450, 1190, 56501, 57420, 57590]) {
    const edge = Math.min(1, frame / 1200, (57599 - frame) / 1200);
    near(b[frame], edge * .2 * Math.cos(2 * Math.PI * 320 * frame / 48000));
  }
  assert.throws(() => createCrossfadeBuffer({ createBuffer }, { ...frozen, curve: 'linear' }), /Invalid/);
  assert.throws(() => createCrossfadeBuffer({ createBuffer }, { ...frozen, caseId: '__proto__' }), /Invalid/);
  assert.throws(() => createCrossfadeBuffer({ createBuffer }, { ...frozen, totalFrames: 1 }), /Invalid/);
});

class StubSource extends EventTarget {
  disconnect() { this.connected = false; }
  connect(destination) { this.connected = true; this.destination = destination; }
  start(...args) { this.startArgs = args; }
  stop() { this.stopped = true; this.dispatchEvent(new Event('ended')); }
  end() { this.dispatchEvent(new Event('ended')); }
}

test('native schedule starts a bounded buffer without a duplicate duration stop', () => {
  const source = new StubSource();
  const destination = {};
  const ctx = { createBuffer, createBufferSource: () => source };
  const scheduled = scheduleCrossfadePreview(ctx, destination, plan('guide', 'equal-power'), .05);
  assert.equal(scheduled.source, source);
  assert.equal(source.destination, destination);
  assert.deepEqual(source.startArgs, [.05]);
  assert.equal(scheduled.endTime, 1.25);
  source.end();
  assert.equal(source.connected, false);
  assert.throws(() => scheduleCrossfadePreview(ctx, destination, plan('guide', 'dry-a'), -1), /clock/);
});

test('transport acknowledges only the active running native end, even with a lagging read clock', async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  let instance;
  class StubContext extends EventTarget {
    constructor() {
      super();
      instance = this;
      this.state = 'running';
      this.currentTime = 13;
      this.sources = [];
      this.destination = {};
    }
    createBuffer(...args) {
      this.currentTime += .125; // A slow buffer must not consume the playback scheduling lead.
      return createBuffer(...args);
    }
    createBufferSource() { const s = new StubSource(); this.sources.push(s); return s; }
    suspendForTest() { this.state = 'suspended'; this.dispatchEvent(new Event('statechange')); }
    resume() { return new Promise(resolve => { this.finishResume = () => { this.state = 'running'; resolve(); }; }); }
  }
  Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: StubContext });
  try {
    let completes = 0, interrupts = 0;
    const transport = createCrossfadeTransport(() => interrupts++);
    const begin = () => transport.play(plan('guide', 'dry-b'), () => completes++);
    const first = await begin();
    assert.equal(transport.time(), 13.125);
    near(first.start, 13.19);
    const second = await begin();
    assert.equal(instance.sources[0].stopped, true);
    assert.equal(instance.sources[0].connected, false);
    assert.equal(completes, 0);
    instance.sources[0].end();
    instance.currentTime = second.end - 90.5 / 48000;
    instance.sources[1].end();
    assert.equal(completes, 1);
    assert.equal(interrupts, 0);
    await begin();
    transport.stop();
    instance.sources[2].end();
    assert.equal(completes, 1);
    await begin();
    instance.suspendForTest();
    instance.sources[3].end();
    assert.equal(interrupts, 1);
    assert.equal(completes, 1);
    const pending = begin();
    transport.stop();
    instance.finishResume();
    assert.equal(await pending, null);
    assert.equal(instance.sources.length, 4);
    await begin();
    instance.state = 'suspended'; // Deliver ended before the queued statechange.
    instance.sources[4].end();
    instance.dispatchEvent(new Event('statechange'));
    assert.equal(interrupts, 2);
    assert.equal(completes, 1);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'AudioContext', previous);
    else delete globalThis.AudioContext;
  }
});
