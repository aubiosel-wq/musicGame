import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SNARE_GRACE_CASES, SNARE_GRACE_VALUES, createSnareGraceDraft, evaluateSnareGrace,
  snareGracePlan, snareGraceReference,
} from '../src/snare-grace-model.js';
import {
  SNARE_GRACE_RATE, SNARE_GRACE_STRIKE_FRAMES, renderSnareGracePCM, playSnareGrace,
} from '../src/snare-grace-audio.js';

const expected = {
  guide: { flam: ['', 'soft-L', 'accent-R'], drag: ['soft-R', 'soft-R', 'accent-L'] },
  transfer: { flam: ['', 'soft-R', 'accent-L'], drag: ['soft-L', 'soft-L', 'accent-R'] },
};
const placements = {
  guide: [120, 1500, [455, 477, 500], [955, 977, 1000]],
  transfer: [100, 1800, [552, 576, 600], [1152, 1176, 1200]],
};
const strokes = ['', 'soft-L', 'soft-R', 'accent-L', 'accent-R'];
const allRows = strokes.flatMap(a => strokes.flatMap(b => strokes.map(c => [a, b, c])));

test('guide and held transfer mirror hand relationships on different anchored timelines', () => {
  assert.deepEqual(SNARE_GRACE_VALUES, strokes);
  for (const item of SNARE_GRACE_CASES) {
    const [bpm, span, flam, drag] = placements[item.id];
    assert.equal(item.tempoBpm, bpm);
    assert.equal(item.durationMs, span);
    assert.deepEqual(item.lines.map(line => line.id), ['flam', 'drag']);
    assert.deepEqual(item.lines.map(line => line.mainHand), item.id === 'guide' ? ['R', 'L'] : ['L', 'R']);
    assert.deepEqual(item.lines.map(line => line.slotsMs), [flam, drag]);
    assert.equal(flam[2], 60000 / bpm);
    assert.equal(drag[2], 120000 / bpm);
    assert.deepEqual(snareGraceReference(item.id), expected[item.id]);
    assert.ok(Object.isFrozen(item.lines[0].slotsMs));
  }
  assert.equal(evaluateSnareGrace('transfer', expected.guide).passed, false);
});

test('exactly one passing draft per case across all 31,250 possible drafts', () => {
  for (const [caseId, answer] of Object.entries(expected)) {
    let passing = 0;
    for (const flam of allRows) for (const drag of allRows) {
      const draft = { flam, drag };
      const result = evaluateSnareGrace(caseId, draft);
      const right = draft.flam.every((stroke, i) => stroke === answer.flam[i]) &&
        draft.drag.every((stroke, i) => stroke === answer.drag[i]);
      assert.equal(result.passed, right);
      passing += Number(result.passed);
    }
    assert.equal(passing, 1);
  }
});

test('equal-count timing, hand, and dynamic foils fail distinct dimensions', () => {
  const check = (draft, rowIndex, axes) => {
    const result = evaluateSnareGrace('guide', draft);
    assert.equal(result.passed, false);
    assert.deepEqual(result.rows.map(r => r.passed), rowIndex === 0 ? [false, true] : [true, false]);
    const { position, hand, dynamic } = result.rows[rowIndex];
    assert.deepEqual([position, hand, dynamic], axes);
  };
  check({ ...expected.guide, flam: ['soft-L', '', 'accent-R'] }, 0, [false, true, true]);
  check({ ...expected.guide, flam: ['', 'soft-R', 'accent-R'] }, 0, [true, false, true]);
  check({ ...expected.guide, flam: ['', 'accent-L', 'accent-R'] }, 0, [true, true, false]);
  check({ ...expected.guide, drag: ['soft-L', 'soft-R', 'accent-L'] }, 1, [true, false, true]);
  check({ ...expected.guide, drag: ['', 'soft-R', 'accent-L'] }, 1, [false, true, true]);
  check({ ...expected.guide, drag: ['soft-R', 'soft-R', ''] }, 1, [false, false, false]);
});

test('editable fresh drafts and malformed values cannot synthesize unselected strokes', () => {
  const first = createSnareGraceDraft();
  const second = createSnareGraceDraft();
  first.flam[0] = 'soft-L';
  assert.deepEqual(second, { flam: ['', '', ''], drag: ['', '', ''] });
  assert.deepEqual(snareGracePlan('guide', second), { durationMs: 1500, events: [] });
  for (const bad of [null, Array(3), ['soft-L'], ['soft-L', 'L', 'accent-R'], ['soft-L', null, 'accent-R']]) {
    const draft = { flam: bad, drag: second.drag };
    assert.equal(evaluateSnareGrace('guide', draft).passed, false);
    assert.deepEqual(snareGracePlan('guide', draft).events, []);
  }
  assert.throws(() => snareGracePlan('constructor', first), RangeError);
  assert.throws(() => evaluateSnareGrace('unknown', first), RangeError);
});

test('preview renders submitted hits, including a displaced stroke, instead of an answer', () => {
  const guide = { ...expected.guide, flam: ['soft-R', '', 'accent-L'] };
  assert.deepEqual(snareGracePlan('guide', guide), {
    durationMs: 1500,
    events: [
      { lineId: 'flam', slot: 0, atMs: 455, hand: 'R', dynamic: 'soft' },
      { lineId: 'flam', slot: 2, atMs: 500, hand: 'L', dynamic: 'accent' },
      { lineId: 'drag', slot: 0, atMs: 955, hand: 'R', dynamic: 'soft' },
      { lineId: 'drag', slot: 1, atMs: 977, hand: 'R', dynamic: 'soft' },
      { lineId: 'drag', slot: 2, atMs: 1000, hand: 'L', dynamic: 'accent' },
    ],
  });
  const x = renderSnareGracePCM(snareGracePlan('guide', guide));
  assert.notEqual(x[455 * 48], 0);
  assert.equal(x[477 * 48], 0);
  assert.notEqual(x[500 * 48], 0);
});

test('48 kHz dry burst has exact bounds, no hand cue, and a separate dynamic contrast', () => {
  assert.equal(SNARE_GRACE_RATE, 48000);
  assert.equal(SNARE_GRACE_STRIKE_FRAMES, 960);
  for (const [id, range] of Object.entries(placements)) {
    const pcm = renderSnareGracePCM(snareGracePlan(id, expected[id]));
    const [ , duration, [unused, flamGrace, flamMain], [dragGrace1, dragGrace2, dragMain]] = range;
    assert.equal(pcm.length, duration * 48);
    const at = ms => pcm.subarray(ms * 48, ms * 48 + 960);
    assert.deepEqual(at(flamGrace), at(dragGrace1));
    assert.deepEqual(at(dragGrace1), at(dragGrace2));
    assert.deepEqual(at(flamMain), at(dragMain));
    assert.equal(at(flamGrace)[0], Math.fround(0.13743795454502106));
    assert.equal(at(flamMain)[0], Math.fround(0.3998194932937622));
    assert.equal(at(unused).some(sample => sample !== 0), false);
    for (const ms of [flamGrace, flamMain, dragGrace1, dragGrace2, dragMain]) {
      assert.equal(pcm[ms * 48 - 1], 0);
      assert.notEqual(pcm[ms * 48 + 959], 0);
      assert.equal(pcm[ms * 48 + 960], 0);
    }
    assert.equal(pcm.reduce((n, x) => n + Number(x !== 0), 0), 5 * 960);
  }
  assert.equal(renderSnareGracePCM(snareGracePlan('guide', createSnareGraceDraft())).some(x => x !== 0), false);
});

test('audio rejects overlap, invalid strokes, out-of-range bodies, and oversized plans', () => {
  const sample = { lineId: 'flam', slot: 0, atMs: 20, hand: 'L', dynamic: 'soft' };
  const plan = events => ({ durationMs: 100, events });
  assert.throws(() => renderSnareGracePCM(plan([sample, { ...sample, slot: 1, atMs: 39 }])), RangeError);
  assert.throws(() => renderSnareGracePCM(plan([sample, { ...sample, atMs: 40 }])), RangeError);
  assert.throws(() => renderSnareGracePCM(plan([{ ...sample, atMs: 81 }])), RangeError);
  assert.throws(() => renderSnareGracePCM(plan([{ ...sample, hand: 'A' }])), RangeError);
  assert.throws(() => renderSnareGracePCM(plan([{ ...sample, dynamic: 'constructor' }])), RangeError);
  assert.throws(() => renderSnareGracePCM({ durationMs: 1801, events: [] }), RangeError);
});

test('buffer playback uses fixed 48 kHz mono, default direct routing, and idempotent stop', () => {
  const calls = [];
  class Source extends EventTarget {
    connect(to) { calls.push(['source-connect', to]); }
    start(...args) { calls.push(['start', args]); }
    stop() { calls.push(['stop']); this.dispatchEvent(new Event('ended')); }
    disconnect() { calls.push(['source-disconnect']); }
  }
  const context = {
    currentTime: 2,
    destination: { name: 'default' },
    createBuffer(channels, frames, rate) {
      calls.push(['create', channels, frames, rate]);
      return { copyToChannel(pcm, channel) {
        assert.equal(pcm.length, frames);
        calls.push(['copy', channel]);
      } };
    },
    createBufferSource: () => new Source(),
    createGain: () => ({
      gain: { value: 1 },
      connect(to) { calls.push(['gain-connect', to]); },
      disconnect() { calls.push(['gain-disconnect']); },
    }),
  };
  const plan = snareGracePlan('guide', expected.guide);
  const first = playSnareGrace(context, plan);
  assert.deepEqual(calls, [
    ['create', 1, 72000, 48000], ['copy', 0],
    ['source-connect', context.destination], ['start', [2]],
  ]);
  assert.equal(first.stop(), true);
  assert.equal(first.stop(), false);
  assert.deepEqual(calls.slice(-2), [['stop'], ['source-disconnect']]);
  calls.length = 0;
  const destination = { name: 'other' };
  const second = playSnareGrace(context, plan, { gain: 0.4, when: 3, destination });
  assert.equal(calls[3][1].gain.value, 0.4);
  assert.deepEqual(calls[2], ['gain-connect', destination]);
  assert.deepEqual(calls.at(-1), ['start', [3]]);
  second.source.dispatchEvent(new Event('ended'));
  assert.deepEqual(calls.slice(-2), [['source-disconnect'], ['gain-disconnect']]);
  assert.equal(second.stop(), false);
});
