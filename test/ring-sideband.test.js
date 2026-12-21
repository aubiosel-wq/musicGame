import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIT_WINDOW, CASES, EDGE_FRAMES, isRingSidebandPreview, LINE_AMPLITUDE, PATHS, SAMPLE_RATE, TOTAL_FRAMES,
  gradeDraft, makeDraft, makePreview, setLowerHz, setPath, setUpperHz,
} from '../src/ring-sideband-model.js';
import {
  createRingSidebandBuffer, createRingSidebandTransport, scheduleRingSidebandPreview,
} from '../src/ring-sideband-audio.js';

// Expected constants are independent of the model and deliberately include
// the original inputs as a foil with the same number of lines.
const examples = { guide: [320, 120, 200, 440], transfer: [450, 170, 280, 620] };
const build = (id, path, lo, hi) => setUpperHz(setLowerHz(setPath(makeDraft(id), path), lo), hi);
const approx = (actual, expected, tolerance = 2e-8) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${expected}, received ${actual}`);

test('independently grades all 150 possible drafts and accepts one complete patch per case', () => {
  assert.deepEqual(PATHS, ['add', 'multiply']);
  for (const [id, [a, b, lo, hi]] of Object.entries(examples)) {
    const { aHz, bHz, lowerChoices, upperChoices } = CASES[id];
    assert.deepEqual([aHz, bHz], [a, b]);
    assert.deepEqual(lowerChoices, [b, lo, a, hi]);
    assert.deepEqual(upperChoices, lowerChoices);
    let passes = 0;
    for (const path of [null, 'add', 'multiply'])
      for (const lower of [null, ...lowerChoices])
        for (const upper of [null, ...upperChoices]) {
          const result = gradeDraft(id, build(id, path, lower, upper));
          assert.deepEqual(result, {
            path: path === 'multiply', lower: lower === lo, upper: upper === hi,
            passed: path === 'multiply' && lower === lo && upper === hi,
          });
          passes += Number(result.passed);
        }
    assert.equal(passes, 1);
    assert.deepEqual(gradeDraft(id, build(id, 'add', lo, hi)),
      { path: false, lower: true, upper: true, passed: false });
    assert.deepEqual(gradeDraft(id, build(id, 'multiply', b, a)),
      { path: true, lower: false, upper: false, passed: false });
    assert.deepEqual(gradeDraft(id, build(id, 'multiply', hi, lo)),
      { path: true, lower: false, upper: false, passed: false });
  }
});

test('draft edits are immutable and no cross-case or forged state earns credit', () => {
  const original = makeDraft('guide');
  assert.deepEqual(original, { path: null, lowerHz: null, upperHz: null });
  const edit = build('guide', 'multiply', 200, 440);
  assert.ok(Object.isFrozen(original) && Object.isFrozen(edit) && Object.isFrozen(CASES.guide.upperChoices));
  assert.equal(setPath(edit, 'bypass'), edit);
  assert.equal(setPath(edit, 'multiply'), edit);
  assert.equal(setLowerHz(edit, '200'), edit);
  assert.equal(setUpperHz(edit, 9000), edit);
  assert.deepEqual(setUpperHz(edit, null), { path: 'multiply', lowerHz: 200, upperHz: null });
  assert.equal(gradeDraft('transfer', edit), null);
  assert.equal(gradeDraft('guide', { ...edit }), null);
  assert.equal(setUpperHz({ ...edit }, 440), null);
  assert.equal(makeDraft('__proto__'), null);
  assert.equal(makeDraft(undefined), null);
});

test('authentic previews use the actual patch, never submitted Hz choices', () => {
  const blank = makeDraft('guide');
  assert.equal(makePreview('guide', blank), null);
  assert.equal(makePreview('transfer', blank, { kind: 'multiply' }), null);
  assert.equal(makePreview('guide', { ...blank }, { kind: 'multiply' }), null);
  assert.equal(makePreview('guide', blank, { kind: 'bogus' }), null);
  assert.equal(makePreview('guide', blank, { kind: null }), null);
  const plan = makePreview('guide', build('guide', 'multiply', 120, 320));
  assert.deepEqual(plan, { caseId: 'guide', kind: 'draft', path: 'multiply', sampleRate: 48000, totalFrames: 48000 });
  assert.deepEqual(plan, makePreview('guide', build('guide', 'multiply', 200, 440)));
  assert.ok(Object.isFrozen(plan) && isRingSidebandPreview(plan));
  assert.equal(isRingSidebandPreview({ ...plan }), false);
  assert.equal(makePreview('guide', blank, { kind: 'dry-a' }).path, null);
});

class Source extends EventTarget {
  constructor() {
    super();
    this.disconnected = 0;
    this.starts = [];
    this.stops = 0;
  }
  connect(destination) { this.destination = destination; }
  disconnect() { this.disconnected++; }
  start(...times) { this.starts.push(times); }
  stop() { this.stops++; this.end(); }
  end() { this.dispatchEvent(new Event('ended')); }
}
class Context extends EventTarget {
  static list = [];
  constructor() {
    super();
    this.currentTime = 5;
    this.state = 'running';
    this.destination = {};
    this.sources = [];
    Context.list.push(this);
  }
  createBuffer(channelCount, length, rate) {
    assert.equal(channelCount, 1);
    const data = new Float32Array(length);
    return {
      rate, length, duration: length / rate,
      getChannelData: channel => { assert.equal(channel, 0); return data; },
    };
  }
  createBufferSource() {
    const source = new Source();
    this.sources.push(source);
    return source;
  }
}
async function withAudio(Audio, fn) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  Object.defineProperty(globalThis, 'AudioContext', { configurable: true, writable: true, value: Audio });
  try { return await fn(); }
  finally {
    if (original) Object.defineProperty(globalThis, 'AudioContext', original);
    else delete globalThis.AudioContext;
  }
}

function pcm(id, kind, patch = null) {
  return createRingSidebandBuffer(new Context(),
    makePreview(id, setPath(makeDraft(id), patch), { kind })).getChannelData(0);
}
function correlations(data, frequencies) {
  const [start, stop] = AUDIT_WINDOW;
  const n = stop - start;
  return frequencies.map(hz => {
    let sine = 0, cosine = 0;
    for (let f = start; f < stop; f++) {
      const angle = 2 * Math.PI * hz * f / 48000;
      sine += data[f] * Math.sin(angle);
      cosine += data[f] * Math.cos(angle);
    }
    return [2 * sine / n, 2 * cosine / n];
  });
}

test('PCM keeps the original frequencies under addition and signed sum/difference only under multiplication', () => {
  assert.deepEqual([SAMPLE_RATE, TOTAL_FRAMES, EDGE_FRAMES, LINE_AMPLITUDE], [48000, 48000, 2400, .16]);
  for (const [id, [a, b, lo, hi]] of Object.entries(examples)) {
    const frequencies = [a, b, lo, hi, 2*a, 2*b, 0];
    // For the original inputs and the sidebands, only the independent
    // reference components below may remain; discrete edge ramps excluded.
    const targets = [
      ['dry-a', [[.16, 0], [0, 0], [0, 0], [0, 0]]],
      ['dry-b', [[0, 0], [.16, 0], [0, 0], [0, 0]]],
      ['add', [[.16, 0], [.16, 0], [0, 0], [0, 0]]],
      ['multiply', [[0, 0], [0, 0], [0, .16], [0, -.16]]],
    ];
    for (const [kind, target] of targets) {
      const samples = pcm(id, kind);
      const lines = correlations(samples, frequencies);
      lines.forEach(([sine, cosine], i) => {
        approx(sine, target[i]?.[0] ?? 0);
        approx(cosine, target[i]?.[1] ?? 0);
      });
      assert.equal(samples[0], 0);
      assert.equal(samples.at(-1), 0);
      assert.ok(samples.every(v => Number.isFinite(v) && Math.abs(v) <= .32000002));
      for (const i of [239, 1771, 2491, 47322, 47911]) {
        // Fourier expansion is a separate oracle from the buffer implementation.
        const phi = 2 * Math.PI * i / 48000;
        const edge = Math.max(0, Math.min(i, 2400, 47999 - i) / 2400);
        const expected = frequencies.reduce((sum, hz, j) => sum
          + (target[j]?.[0] ?? 0) * Math.sin(hz * phi)
          + (target[j]?.[1] ?? 0) * Math.cos(hz * phi), 0);
        approx(samples[i], edge * expected);
      }
      if (kind === 'add' || kind === 'multiply') {
        const [start, stop] = AUDIT_WINDOW;
        const meanSquare = samples.subarray(start, stop).reduce((sum, v) => sum + v * v, 0) / (stop - start);
        approx(Math.sqrt(meanSquare), .16);
        assert.deepEqual(pcm(id, 'draft', kind), samples);
      }
    }
  }
});

test('preview scheduling is sample-bounded and rejects a forged plan or bad time', () => {
  const context = new Context();
  const plan = makePreview('transfer', makeDraft('transfer'), { kind: 'multiply' });
  assert.throws(() => createRingSidebandBuffer(context, { ...plan }), /Invalid ring sideband preview/);
  assert.throws(() => scheduleRingSidebandPreview(context, context.destination, plan, -.1), /Invalid.*clock/);
  assert.throws(() => scheduleRingSidebandPreview(context, context.destination, plan, Infinity), /Invalid.*clock/);
  const { source, endTime } = scheduleRingSidebandPreview(context, context.destination, plan, .25);
  assert.deepEqual(source.starts, [[.25]]);
  assert.deepEqual([source.buffer.rate, source.buffer.length, endTime], [48000, 48000, 1.25]);
  source.end();
  assert.equal(source.disconnected, 1);
});

test('transport credits natural completion once, not replacement, explicit stop, or context suspension', async () => {
  await withAudio(Context, async () => {
    const plan = makePreview('guide', makeDraft('guide'), { kind: 'add' });
    let complete = 0, interrupted = 0;
    const transport = createRingSidebandTransport(() => interrupted++);
    const first = await transport.play(plan, () => complete++);
    const live = Context.list.at(-1);
    assert.equal(transport.time(), 5);
    approx(first.start, 5.065);
    approx(first.end, 6.065);
    const initiallyRunning = live.sources.at(-1);
    await transport.play(plan, () => complete++);
    const replacement = live.sources.at(-1);
    assert.equal(initiallyRunning.stops, 1);
    initiallyRunning.end();
    assert.equal(complete, 0);
    // currentTime intentionally remains at 5, but a genuine source ended
    // while the native context is running still closes exactly one receipt.
    replacement.end();
    replacement.end();
    assert.equal(complete, 1);
    await transport.play(plan, () => complete++);
    const explicitlyStopped = live.sources.at(-1);
    transport.stop();
    explicitlyStopped.end();
    assert.equal(complete, 1);
    assert.equal(interrupted, 0);
    await transport.play(plan, () => complete++);
    const suspended = live.sources.at(-1);
    live.state = 'suspended';
    live.dispatchEvent(new Event('statechange'));
    suspended.end();
    assert.equal(suspended.stops, 1);
    assert.equal(complete, 1);
    assert.equal(interrupted, 1);
  });
});

test('stopping or replacing a preview while AudioContext resumes cannot start stale audio', async () => {
  const waits = [];
  class Suspended extends Context {
    constructor() { super(); this.state = 'suspended'; }
    resume() { return new Promise((resolve, reject) => waits.push({ resolve, reject })); }
  }
  await withAudio(Suspended, async () => {
    const plan = makePreview('transfer', makeDraft('transfer'), { kind: 'dry-b' });
    let completed = 0;
    const transport = createRingSidebandTransport();
    const cancelled = transport.play(plan, () => completed++);
    const live = Context.list.at(-1);
    transport.stop();
    waits[0].reject(new Error('late resume from cancelled cue'));
    assert.equal(await cancelled, null);
    assert.equal(live.sources.length, 0);
    const older = transport.play(plan, () => completed++);
    const newest = transport.play(plan, () => completed++);
    live.state = 'running';
    waits[1].resolve();
    waits[2].resolve();
    assert.equal(await older, null);
    const latest = await newest;
    assert.ok(latest.end > latest.start);
    assert.equal(live.sources.length, 1);
    live.sources[0].end();
    assert.equal(completed, 1);
  });
});
