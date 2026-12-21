import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CASES, TICK_MS, makeDraft, setDelay, setPrediction, traceDraft, gradeDraft, makePreview,
} from '../src/impulse-overlap-bench-model.js';
import { createImpulseTransport, renderImpulseBuffer, scheduleImpulsePreview } from '../src/impulse-overlap-bench-audio.js';

const sample = {
  guide: {
    start: 80, collision: 200, duration: 660, secondGain: .5, choices: [[90, 120, 150], [240, 300, 360]],
    taps: [120, 300], tapsGains: [.5, .25], answer: 1,
    wet: [[80, 1], [200, 1], [320, .25], [380, .25], [500, .125]],
    foil: [[80, 1], [170, .5], [200, .5], [290, .25], [320, .25], [440, .125]],
  },
  transfer: {
    start: 90, collision: 250, duration: 700, secondGain: -.5, choices: [[130, 160, 190], [220, 270, 320]],
    taps: [160, 270], tapsGains: [.5, -.25], answer: 0,
    wet: [[90, 1], [250, 0], [360, -.25], [410, -.25], [520, .125]],
    foil: [[90, 1], [220, .5], [250, -.5], [310, -.25], [380, -.25], [470, .125]],
  },
};
const cases = Object.entries(sample);
const draft = (id, r1, r2, selected = null) =>
  setPrediction(id, setDelay(id, setDelay(id, makeDraft(id), 'r1', r1), 'r2', r2), selected);
const packed = arrivals => arrivals.map(({ at, gain }) => [at, gain]);
const preview = (id, kind, d = makeDraft(id)) => makePreview(id, d, { kind });

test('paper exercises are fixed and signed, with a distinct transfer case', () => {
  for (const [id, row] of cases) {
    const setup = CASES[id];
    assert.deepEqual(setup.input, [{ id: 'p1', at: row.start, gain: 1 },
      { id: 'p2', at: row.collision, gain: row.secondGain }]);
    assert.deepEqual(setup.reflections.map(tap => tap.choices), row.choices);
    assert.deepEqual(setup.reflections.map(tap => tap.gain), row.tapsGains);
    assert.equal(setup.collisionAt, row.collision);
    assert.equal(setup.durationMs, row.duration);
    assert.ok(Object.isFrozen(setup) && Object.isFrozen(setup.input[0]) && Object.isFrozen(setup.reflections[0].choices));
  }
});

test('draft updates are case scoped, immutable, resettable and reject invalid input', () => {
  const original = makeDraft('guide');
  const changed = setDelay('guide', original, 'r1', 120);
  const chosen = setPrediction('guide', changed, 0);
  assert.deepEqual(original, { caseId: 'guide', r1: null, r2: null, prediction: null });
  assert.equal(changed.prediction, null);
  assert.equal(chosen.prediction, 0);
  assert.ok(Object.isFrozen(changed));
  assert.equal(setDelay('guide', changed, 'r1', 120), changed);
  assert.equal(setDelay('guide', changed, 'r1', '120'), changed);
  assert.equal(setDelay('guide', changed, 'r2', 120), changed);
  assert.equal(setDelay('guide', changed, 'direct', 120), changed);
  assert.equal(setPrediction('guide', changed, NaN), changed);
  assert.equal(setDelay('guide', changed, 'r1', null).r1, null);
  assert.equal(setPrediction('guide', chosen, null).prediction, null);
  assert.equal(setDelay('transfer', original, 'r1', 160), null);
  assert.equal(traceDraft('transfer', original), null);
  assert.equal(gradeDraft('guide', { ...changed }), null);
  assert.equal(makeDraft('__proto__'), null);
  assert.equal(makeDraft('constructor'), null);
});

test('only the exact two tap delays and exact coefficient pass among all 180 complete answers', () => {
  let seen = 0;
  for (const [id, row] of cases) {
    let count = 0;
    for (const a of row.choices[0]) {
      for (const b of row.choices[1]) {
        for (const p of CASES[id].predictions) {
          const g = gradeDraft(id, draft(id, a, b, p));
          seen++;
          assert.ok(g.ready && g.completeDelays);
          assert.equal(g.r1Match, a === row.taps[0]);
          assert.equal(g.r2Match, b === row.taps[1]);
          assert.equal(g.predictionMatch, p === row.answer);
          assert.equal(g.pass, a === row.taps[0] && b === row.taps[1] && p === row.answer);
          if (g.pass) count++;
        }
      }
    }
    assert.equal(count, 1);
  }
  assert.equal(seen, 180);
});

test('prediction is not a substitute for choosing both taps; partial routes are honest', () => {
  for (const [id, row] of cases) {
    const started = draft(id, row.taps[0], null, row.answer);
    const g = gradeDraft(id, started);
    assert.equal(g.ready, false);
    assert.equal(g.completeDelays, false);
    assert.equal(g.predictionMatch, true);
    assert.equal(g.pass, false);
    assert.equal(g.draftCollisionGain, row.answer);
    assert.equal(g.draftPartsCount, 2);
    assert.equal(preview(id, 'draft', started), null);
    const fullNoGuess = draft(id, ...row.taps);
    assert.equal(gradeDraft(id, fullNoGuess).ready, false);
    assert.ok(preview(id, 'draft', fullNoGuess));
    assert.equal(gradeDraft(id, makeDraft(id)).draftPartsCount, 1);
  }
});

test('reference output preserves every product and the zero collision remains unlike no arrival', () => {
  for (const [id, row] of cases) {
    const complete = draft(id, ...row.taps, row.answer);
    const line = traceDraft(id, complete);
    assert.deepEqual(packed(line), row.wet);
    assert.deepEqual(preview(id, 'witness').arrivals, line);
    assert.equal(line.flatMap(event => event.parts).length, 6);
    assert.ok(Object.isFrozen(line) && line.every(event => Object.isFrozen(event.parts)));
    for (const e of line) {
      assert.equal(e.gain, e.parts.reduce((sum, piece) => sum + piece.gain, 0));
      for (const p of e.parts) {
        assert.equal(p.sourceAt + p.delay, e.at);
        assert.equal(p.sourceGain * p.tapGain, p.gain);
      }
    }
    const intersection = line.find(entry => entry.at === row.collision);
    assert.deepEqual(intersection.parts, [
      { source: 'p1', tap: 'r1', sourceAt: row.start, delay: row.taps[0], sourceGain: 1, tapGain: .5, gain: .5 },
      { source: 'p2', tap: 'direct', sourceAt: row.collision, delay: 0, sourceGain: row.secondGain,
        tapGain: 1, gain: row.secondGain },
    ]);
    assert.equal(line.find(entry => entry.at === row.collision + 10), undefined);
  }
  assert.equal(traceDraft('transfer', draft('transfer', 160, 270, 0))[1].gain, 0);
});

test('room-only audition differs from repeated-source wet output and same-count foil', () => {
  for (const [id, row] of cases) {
    const dry = preview(id, 'dry'), room = preview(id, 'room'), foil = preview(id, 'foil'), wet = preview(id, 'witness');
    assert.deepEqual(packed(dry.arrivals), [[row.start, 1], [row.collision, row.secondGain]]);
    assert.deepEqual(packed(room.arrivals), [[row.start, 1], [row.start + row.taps[0], .5],
      [row.start + row.taps[1], row.tapsGains[1]]]);
    assert.ok(room.arrivals.every(entry => entry.parts.length === 1 && entry.parts[0].source === 'p1'));
    assert.deepEqual(packed(foil.arrivals), row.foil);
    const pairs = plan => plan.arrivals.flatMap(event => event.parts.map(part =>
      [part.source, part.tap, part.sourceGain, part.tapGain].join('/'))).sort();
    assert.deepEqual(pairs(foil), pairs(wet));
    assert.notDeepEqual(foil.arrivals, wet.arrivals);
    assert.equal(makePreview(id, null, { kind: 'placeholder' }), null);
  }
});

function context(rate = 48000) {
  return {
    sampleRate: rate,
    createBuffer(channels, length, sampleRate) {
      assert.equal(channels, 1);
      const data = new Float32Array(length);
      return { length, duration: length / sampleRate, sampleRate,
        getChannelData(i) { assert.equal(i, 0); return data; } };
    },
  };
}
const PCM = (plan, rate) => renderImpulseBuffer(context(rate), plan).getChannelData(0);

test('sample-bounded witness uses identical copies with true additive same-origin cancellation', () => {
  for (const rate of [44100, 48000, 96000]) {
    const rateMs = millis => Math.round(millis * rate / 1000);
    for (const [id, row] of cases) {
      const wanted = preview(id, 'witness'), input = preview(id, 'dry');
      const actual = PCM(wanted, rate), dry = PCM(input, rate);
      const chosen = PCM(preview(id, 'draft', draft(id, ...row.taps, row.answer)), rate);
      assert.deepEqual(chosen, actual);
      assert.equal(actual.length, rateMs(row.duration));
      const tick = rateMs(TICK_MS), origin = rateMs(row.start), overlap = rateMs(row.collision);
      assert.ok(dry.slice(origin, origin + tick).some(x => Math.abs(x) > .01));
      for (let k = 0; k < tick; k++) {
        assert.ok(Math.abs(dry[overlap + k] - dry[origin + k] * row.secondGain) < 1e-7);
        assert.ok(Math.abs(actual[overlap + k] - dry[origin + k] * row.answer) < 1e-7);
      }
      if (id === 'transfer') {
        assert.ok(actual.slice(overlap, overlap + tick).every(x => x === 0));
        assert.ok(dry.slice(overlap, overlap + tick).some(x => x !== 0));
        assert.ok(PCM(preview(id, 'room'), rate).slice(overlap, overlap + tick).some(x => x !== 0));
      }
      const windows = row.wet.filter(([, gain]) => gain !== 0).map(([at]) => rateMs(at));
      assert.ok(actual.every((x, i) => windows.some(at => at <= i && i < at + tick) || x === 0));
    }
  }
});

test('native schedule does not quantize away start-time gaps or pin a post-buffer duration', () => {
  const ctx = context();
  const calls = [];
  const target = {};
  ctx.createBufferSource = () => ({
    connect(node) { assert.equal(node, target); calls.push('connect'); },
    addEventListener(key, fn, options) {
      assert.equal(key, 'ended'); assert.equal(typeof fn, 'function'); assert.equal(options.once, true);
      calls.push('observe');
    },
    start(...args) { calls.push(args); },
    disconnect() { calls.push('disconnect'); },
  });
  const result = scheduleImpulsePreview(ctx, target, preview('guide', 'witness'), .075);
  assert.deepEqual(calls, ['connect', 'observe', [.075]]);
  assert.equal(result.endTime, .735);
  assert.equal(result.source.buffer.length, 31680);
  assert.throws(() => scheduleImpulsePreview(ctx, target, preview('guide', 'witness'), -1), RangeError);
  assert.equal(calls.length, 3);
  const plan = preview('guide', 'witness');
  assert.throws(() => renderImpulseBuffer(ctx, { ...plan, arrivals: [{ at: 20, gain: .5 }, { at: 20, gain: .5 }] }), RangeError);
  assert.throws(() => renderImpulseBuffer(ctx, { ...plan, arrivals: [{ at: 640, gain: 1 }] }), RangeError);
});

test('transport trusts natural native completion despite a coarse clock and ignores stopped or stale sources', async t => {
  const ended = [], interrupted = [], nodes = [];
  let audio;
  class FakeBufferSource extends EventTarget {
    connect() {}
    disconnect() {}
    start(at) { this.at = at; }
    stop() { this.dispatchEvent(new Event('ended')); }
  }
  class FakeAudio extends EventTarget {
    constructor() {
      super();
      Object.assign(this, context());
      this.currentTime = 2;
      this.state = 'running';
      this.destination = {};
      audio = this;
    }
    createGain() { return { connect() {}, disconnect() {}, gain: { value: 0 } }; }
    createBufferSource() { const node = new FakeBufferSource(); nodes.push(node); return node; }
  }
  const present = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: FakeAudio });
  t.after(() => {
    if (present) Object.defineProperty(globalThis, 'AudioContext', present);
    else delete globalThis.AudioContext;
  });

  const transport = createImpulseTransport(() => interrupted.push('interrupted'));
  const plan = preview('guide', 'witness');
  const first = await transport.play(plan, () => ended.push('first'));
  audio.currentTime = first.end - 128 / audio.sampleRate;
  nodes[0].dispatchEvent(new Event('ended'));
  assert.deepEqual(ended, ['first'], 'render-quantum readout must not reject a current source ending');
  assert.deepEqual(interrupted, []);

  await transport.play(plan, () => ended.push('stopped'));
  transport.stop(); // stop synchronously emits ended in this harness
  await transport.play(plan, () => ended.push('replacement'));
  nodes[1].dispatchEvent(new Event('ended')); // late completion from an abandoned source
  audio.state = 'suspended';
  audio.dispatchEvent(new Event('statechange'));
  assert.deepEqual(ended, ['first']);
  assert.deepEqual(interrupted, ['interrupted']);
});
