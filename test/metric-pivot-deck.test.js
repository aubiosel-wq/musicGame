import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CASES, PIVOTS, makeDraft, setPivot, setBpm, describeDraft, gradeDraft, makePreview, SAMPLE_RATE,
} from '../src/metric-pivot-deck-model.js';
import {
  createMetricPivotBuffer, scheduleMetricPivotPreview, createMetricPivotTransport,
} from '../src/metric-pivot-deck-audio.js';

const rows = {
  guide: {
    seam: 96000, sourceEnd: 100000, correctEnd: 164000,
    p: 'triplet-quarter', b: 135, bpms: [60, 90, 135], keep: 90,
    old: [0, 32000, 64000], pivot: [53333, 74667, 96000], next: [96000, 117333, 138667, 160000],
  },
  transfer: {
    seam: 120000, sourceEnd: 124000, correctEnd: 214000,
    p: 'dotted-quarter', b: 96, bpms: [96, 144, 216], keep: 144,
    old: [0, 20000, 40000, 60000, 80000, 100000], pivot: [60000, 90000, 120000], next: [120000, 150000, 180000, 210000],
  },
};
const draft = (id, pivot, bpm) => setBpm(setPivot(makeDraft(id), pivot), bpm);
const frames = (plan, rail) => plan.events.filter(event => event.rail === rail).map(event => event.frame);
const near = (actual, expected, tolerance = 1e-9) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);

function createBuffer(channels, length, sampleRate) {
  const data = Array.from({ length: channels }, () => new Float32Array(length));
  return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, getChannelData: i => data[i] };
}

test('states are immutable, allow explicit clear, and do not cross cases or coerce input', () => {
  const g = makeDraft('guide');
  assert.deepEqual(g, { pivot: null, bpm: null });
  assert.ok(Object.isFrozen(g));
  assert.ok(Object.isFrozen(CASES.guide.bpms));
  assert.ok(Object.isFrozen(PIVOTS['triplet-quarter']));
  assert.equal(makeDraft('__proto__'), null);
  assert.equal(setPivot(g, 'constructor'), g);
  assert.equal(setBpm(g, '135'), g);
  assert.equal(setBpm(g, 96), g);
  assert.equal(setPivot({}, 'quarter'), null);
  const both = draft('guide', 'quarter', 90);
  assert.deepEqual(setPivot(both, null), { pivot: null, bpm: 90 });
  assert.deepEqual(setBpm(both, null), { pivot: 'quarter', bpm: null });
  assert.equal(gradeDraft('transfer', both), null);
  assert.equal(describeDraft('transfer', both), null);
  assert.equal(makePreview('transfer', both, { kind: 'source' }), null);
  assert.equal(makePreview('guide', { pivot: 'quarter', bpm: 90 }), null);
  assert.equal(makePreview('guide', g), null);
  assert.equal(makePreview('guide', g, { kind: 'unknown' }), null);
});

test('all 32 draft states, 18 complete, score each answer against the fixed source independently', () => {
  let states = 0, complete = 0, passed = 0;
  for (const [id, row] of Object.entries(rows)) {
    for (const p of [null, 'quarter', 'triplet-quarter', 'dotted-quarter']) {
      for (const b of [null, ...row.bpms]) {
        const d = draft(id, p, b);
        const receipt = gradeDraft(id, d);
        assert.equal(receipt.pivot, p === row.p);
        assert.equal(receipt.bpm, b === row.b);
        assert.equal(receipt.passed, p === row.p && b === row.b);
        assert.equal(Boolean(makePreview(id, d)), p !== null && b !== null);
        assert.ok(Object.isFrozen(receipt));
        states++; complete += Number(p !== null && b !== null); passed += Number(receipt.passed);
      }
    }
  }
  assert.deepEqual([states, complete, passed], [32, 18, 2]);
});

test('same visible seam or internally equal spacing is not evidence of reconstructing the source', () => {
  for (const [id, row] of Object.entries(rows)) {
    const keep = draft(id, 'quarter', row.keep);
    const proper = draft(id, row.p, row.b);
    const rightTempo = draft(id, 'quarter', row.b);
    const rightPivot = draft(id, row.p, row.keep);
    for (const d of [keep, proper, rightTempo, rightPivot]) {
      const plan = makePreview(id, d);
      assert.equal(frames(plan, 'pivot').at(-1), row.seam);
      assert.equal(frames(plan, 'new')[0], row.seam);
    }
    const heard = describeDraft(id, keep);
    assert.equal(heard.pivotFrames, heard.quarterFrames);
    assert.notEqual(heard.pivotFrames, describeDraft(id, proper).pivotFrames);
    assert.deepEqual(gradeDraft(id, keep), { pivot: false, bpm: false, passed: false });
    assert.deepEqual(gradeDraft(id, rightTempo), { pivot: false, bpm: true, passed: false });
    assert.deepEqual(gradeDraft(id, rightPivot), { pivot: true, bpm: false, passed: false });
  }
});

test('source is unchanged by wrong answers, ends shortly after seam, and contains no new-rail samples', () => {
  for (const [id, row] of Object.entries(rows)) {
    const p = makePreview(id, makeDraft(id), { kind: 'source' });
    const q = makePreview(id, draft(id, 'quarter', row.keep), { kind: 'source' });
    assert.deepEqual(p, q);
    assert.equal(p.seamFrame, row.seam);
    assert.equal(p.totalFrames, row.sourceEnd);
    assert.equal(p.sampleRate, 48000);
    assert.equal(p.bpm, null);
    assert.deepEqual(frames(p, 'old'), row.old);
    assert.deepEqual(frames(p, 'pivot'), row.pivot);
    assert.deepEqual(frames(p, 'new'), []);
    assert.ok(Object.isFrozen(p) && Object.isFrozen(p.events) && p.events.every(Object.isFrozen));
  }
});

test('real draft rail placements are bounded and use absolute rational round-off across the seam', () => {
  for (const [id, row] of Object.entries(rows)) {
    const expected = makePreview(id, draft(id, row.p, row.b));
    assert.deepEqual(frames(expected, 'old'), row.old);
    assert.deepEqual(frames(expected, 'pivot'), row.pivot);
    assert.deepEqual(frames(expected, 'new'), row.next);
    assert.equal(expected.totalFrames, row.correctEnd);
    for (const p of ['quarter', 'triplet-quarter', 'dotted-quarter']) for (const bpm of row.bpms) {
      const heard = makePreview(id, draft(id, p, bpm));
      assert.ok(heard.events.every((e, i, events) => e.frame >= 0 && e.frame + e.frames <= heard.totalFrames &&
        e.frames === 2400 && (i === 0 || events[i-1].frame <= e.frame)));
      assert.equal(heard.totalFrames, heard.events.at(-1).frame + 4000);
      assert.ok(heard.totalFrames <= CASES[id].totalFrames);
    }
  }
  // Repeated addition of a rounded quarter at ♩=135 would land at 159999, not 160000.
  assert.equal(rows.guide.next[3] - rows.guide.seam, 64000);
  assert.notEqual(3 * Math.round(2880000 / 135), 64000);
});

test('actual bounded PCM distinguishes prior pivot, incoming draft, seam overlap and half-open silence', () => {
  const tones = [[210, .11], [540, .15], [770, .14]];
  for (const [id, row] of Object.entries(rows)) {
    for (const kind of ['source', 'draft']) {
      const witness = kind === 'source' ? [row.old, row.pivot, []] : [row.old, row.pivot, row.next];
      const plan = makePreview(id, draft(id, row.p, row.b), { kind });
      const buffer = createMetricPivotBuffer({ createBuffer, sampleRate: 44100 }, plan);
      assert.deepEqual([buffer.numberOfChannels, buffer.sampleRate, buffer.length],
        [1, 48000, kind === 'source' ? row.sourceEnd : row.correctEnd]);
      const expected = new Float64Array(buffer.length);
      for (let rail = 0; rail < witness.length; rail++) {
        const [hz, gain] = tones[rail];
        for (const frame of witness[rail]) {
          for (let n = 0; n < 2400; n++) {
            expected[frame + n] += gain * Math.sin((2 * Math.PI * hz * n) / 48000) * Math.min(n / 240, 1, (2399 - n) / 360);
          }
        }
      }
      const data = buffer.getChannelData(0);
      let maximum = 0;
      for (let i = 0; i < data.length; i++) maximum = Math.max(maximum, Math.abs(data[i] - Math.fround(expected[i])));
      assert.ok(maximum < 2e-11);
      assert.equal(data[plan.seamFrame], 0);
      assert.notEqual(data[plan.seamFrame + 247], 0);
      assert.equal(data[plan.events.at(-1).frame + 2400], 0);
      assert.ok(data.subarray(-1600).every(n => n === 0));
      assert.ok(data.every(n => Math.abs(n) < .3));
      assert.throws(() => createMetricPivotBuffer({ createBuffer }, { ...plan }), /Invalid/);
    }
  }
});

class StubSource extends EventTarget {
  connect(destination) { this.destination = destination; this.connected = true; }
  disconnect() { this.connected = false; }
  start(...args) { this.startArgs = args; }
  stop() { this.stopped = true; this.end(); }
  end() { this.dispatchEvent(new Event('ended')); }
}

test('offline-compatible source is bounded by buffer frames, not another approximate duration', () => {
  const source = new StubSource(), destination = {}, ctx = { createBuffer, createBufferSource: () => source };
  const plan = makePreview('guide', makeDraft('guide'), { kind: 'source' });
  const receipt = scheduleMetricPivotPreview(ctx, destination, plan, .01);
  assert.equal(receipt.source, source);
  assert.equal(source.destination, destination);
  assert.deepEqual(source.startArgs, [.01]);
  near(receipt.endTime, .01 + 100000 / SAMPLE_RATE);
  source.end();
  assert.equal(source.connected, false);
  assert.throws(() => scheduleMetricPivotPreview(ctx, destination, plan, -1), /clock/);
});

test('live transport preserves scheduling lead and rejects stale, explicit, or interrupted completion', async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  let ctx, completed = 0, interrupted = 0;
  class StubAudio extends EventTarget {
    constructor() {
      super();
      ctx = this;
      this.state = 'running';
      this.currentTime = 3;
      this.destination = {};
      this.sources = [];
    }
    createBuffer(...args) { this.currentTime += .125; return createBuffer(...args); }
    createBufferSource() { const s = new StubSource(); this.sources.push(s); return s; }
    resume() { return new Promise(resolve => { this.finish = () => { this.state = 'running'; resolve(); }; }); }
    suspend() { this.state = 'suspended'; this.dispatchEvent(new Event('statechange')); }
  }
  Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: StubAudio });
  t.after(() => original ? Object.defineProperty(globalThis, 'AudioContext', original) : delete globalThis.AudioContext);
  const live = createMetricPivotTransport(() => interrupted++);
  const plan = makePreview('guide', makeDraft('guide'), { kind: 'source' });
  const begin = () => live.play(plan, () => completed++);
  const first = await begin();
  near(live.time(), 3.125);
  near(first.start, 3.19);
  const second = await begin();
  assert.equal(ctx.sources[0].stopped, true);
  assert.equal(ctx.sources[0].connected, false);
  ctx.sources[0].end();
  assert.equal(completed, 0);
  ctx.currentTime = second.end - 90.5 / SAMPLE_RATE;
  ctx.sources[1].end();
  assert.equal(completed, 1);
  assert.equal(interrupted, 0);
  await begin();
  live.stop();
  ctx.sources[2].end();
  assert.equal(completed, 1);
  await begin();
  ctx.suspend();
  ctx.sources[3].end();
  assert.equal(interrupted, 1);
  const suspended = begin();
  live.stop();
  ctx.finish();
  assert.equal(await suspended, null);
  assert.equal(ctx.sources.length, 4);
  await begin();
  ctx.state = 'suspended';
  ctx.sources[4].end();
  ctx.dispatchEvent(new Event('statechange'));
  assert.deepEqual([completed, interrupted], [1, 2]);
});
