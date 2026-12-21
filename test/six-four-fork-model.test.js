import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SIX_FOUR_CASES, SIX_FOUR_OPTIONS, SIX_FOUR_SILENT_TAIL_MS, createSixFourDraft,
  evaluateSixFour, sixFourPlan, sixFourNoteName,
} from '../src/six-four-fork-model.js';
import { SIX_FOUR_RATE, playSixFour, renderSixFourPCM } from '../src/six-four-fork-audio.js';

const ground = {
  guide: {
    slot: 480, tonic: 'C', cad: 'a',
    a: [[41, 57, 65, 72], [43, 55, 64, 72], [43, 55, 62, 71], [48, 55, 64, 72]],
    b: [[41, 57, 65, 72], [43, 55, 64, 72], [45, 53, 65, 72], [45, 53, 65, 72]],
  },
  transfer: {
    slot: 560, tonic: 'E♭', cad: 'b',
    a: [[48, 56, 68, 75], [46, 58, 67, 75], [44, 60, 68, 75], [44, 60, 68, 75]],
    b: [[48, 56, 68, 75], [46, 58, 67, 75], [46, 58, 65, 74], [51, 58, 67, 75]],
  },
};
const cadence = { kind: 'cadential', bass: 'hold', upper: 'resolve' };
const passing = { kind: 'passing', bass: 'step', upper: 'other' };
const kindFields = [
  ['kind', ['cadential', 'passing']],
  ['bass', ['hold', 'step']],
  ['upper', ['resolve', 'other']],
];
const K = ['a', 'b'];
const ids = Object.keys(ground);

test('authored score and listening labels contain no assessed answer fields', () => {
  assert.deepEqual(SIX_FOUR_CASES.map(item => item.id), ids);
  for (const item of SIX_FOUR_CASES) {
    const id = item.id;
    assert.equal(item.key, ground[id].tonic);
    assert.equal(item.slotMs, ground[id].slot);
    assert.deepEqual(item.routes.map(route => route.id), K);
    for (const route of item.routes) {
      assert.deepEqual(Object.keys(route).sort(), ['chords', 'id', 'label']);
      assert.deepEqual(route.chords, ground[id][route.id]);
      assert.ok(Object.isFrozen(route.chords) && route.chords.every(Object.isFrozen));
      assert.ok(route.chords.every(notes => notes.every((note, i) => i === 0 || note > notes[i - 1])));
    }
    assert.deepEqual(item.routes[0].chords.slice(0, 2), item.routes[1].chords.slice(0, 2));
  }
  assert.ok(Object.isFrozen(SIX_FOUR_CASES));
  for (const [field, expected] of kindFields) assert.deepEqual(SIX_FOUR_OPTIONS[field].map(x => x.id), expected);
});

test('same focal 6/4 can support cadential resolution or both directions of passing motion', () => {
  for (const { id, routes } of SIX_FOUR_CASES) {
    const cad = routes.find(route => route.id === ground[id].cad);
    const pass = routes.find(route => route !== cad);
    const [, focal, dominant, tonic] = cad.chords;
    assert.deepEqual([focal[2] - focal[0], focal[3] - focal[0]].map(n => n % 12), [9, 5]); // 6, 4
    assert.equal(dominant[0], focal[0]);
    assert.deepEqual([dominant[2] - dominant[0], dominant[3] - dominant[0]].map(n => n % 12), [7, 4]); // 5, 3
    assert.deepEqual([dominant[2] - focal[2], dominant[3] - focal[3]], [-2, -1]);
    assert.equal(tonic[0] - dominant[0], 5);
    const bass = pass.chords.slice(0, 3).map(notes => notes[0]);
    const direction = id === 'guide' ? 2 : -2;
    assert.deepEqual(bass.slice(1).map((note, n) => note - bass[n]), [direction, direction]);
    assert.deepEqual(pass.chords[2], pass.chords[3]);
    assert.ok(pass.chords[2][2] >= focal[2] && pass.chords[2][3] === focal[3]);
  }
});

test('all 1,458 authored-case input combinations grade the three dimensions independently', () => {
  const choices = kindFields.map(([, values]) => ['', ...values]);
  const rows = choices[0].flatMap(kind => choices[1].flatMap(bass => choices[2].map(upper => ({ kind, bass, upper }))));
  assert.equal(rows.length, 27);
  for (const id of ids) {
    let success = 0;
    for (const a of rows) for (const b of rows) {
      const actual = evaluateSixFour(id, { a, b });
      const expectedRows = K.map(route => {
        const answer = route === ground[id].cad ? cadence : passing;
        const receipt = { id: route, ...Object.fromEntries(kindFields.map(([k]) => [k, ({ a, b })[route][k] === answer[k]])) };
        return { ...receipt, passed: receipt.kind && receipt.bass && receipt.upper };
      });
      const expected = { passed: expectedRows.every(row => row.passed), rows: expectedRows };
      assert.deepEqual(actual, expected);
      if (actual.passed) success++;
    }
    assert.equal(success, 1);
  }
});

test('empty or malformed drafts cannot grant eligibility or mutate a separate work order', () => {
  const d = createSixFourDraft();
  const preview = createSixFourDraft();
  assert.deepEqual(d, { a: { kind: '', bass: '', upper: '' }, b: { kind: '', bass: '', upper: '' } });
  d.a.kind = 'cadential';
  assert.equal(preview.a.kind, '');
  assert.equal(d.b.kind, '');
  for (const id of ids) {
    for (const invalid of [undefined, null, false, {}, { a: ['cadential', 'hold', 'resolve'] }]) {
      assert.deepEqual(evaluateSixFour(id, invalid), {
        passed: false,
        rows: K.map(id => ({ id, kind: false, bass: false, upper: false, passed: false })),
      });
    }
  }
  assert.throws(() => evaluateSixFour('unavailable', d), /Unknown six-four case/);
});

test('spatial coordinate labels retain MIDI octave and local E-flat spelling', () => {
  assert.deepEqual([41, 57, 65, 72, 43, 55, 64, 71].map(midi => sixFourNoteName('guide', midi)),
    ['F2', 'A3', 'F4', 'C5', 'G2', 'G3', 'E4', 'B4']);
  assert.deepEqual([48, 56, 68, 75, 46, 58, 67, 74].map(midi => sixFourNoteName('transfer', midi)),
    ['C3', 'A♭3', 'A♭4', 'E♭5', 'B♭2', 'B♭3', 'G4', 'D5']);
  assert.equal(sixFourNoteName('guide', -1), '');
  assert.equal(sixFourNoteName('transfer', 64.5), '');
  assert.equal(sixFourNoteName('guide', 127), 'G9');
});

test('score-to-plan emits only actual written voices on four original regularly timed chords', () => {
  assert.equal(SIX_FOUR_SILENT_TAIL_MS, 32);
  for (const id of ids) for (const scope of ['center', 'a', 'b']) {
    const truth = ground[id];
    const expected = scope === 'center' ? [truth.a[1]] : truth[scope];
    const plan = sixFourPlan(id, scope);
    assert.equal(plan.durationMs, truth.slot * expected.length);
    assert.equal(plan.events.length, expected.length * 4);
    const emitted = [];
    for (let i = 0; i < expected.length; i++) {
      for (let v = 0; v < 4; v++) emitted.push({ atMs: i * truth.slot, lengthMs: truth.slot - 32, voice: v, midi: expected[i][v] });
    }
    assert.deepEqual(plan.events, emitted);
  }
  assert.deepEqual(sixFourPlan('guide'), sixFourPlan('guide', 'center'));
  assert.throws(() => sixFourPlan('guide', 'mix'), /Unknown six-four listening scope/);
  assert.throws(() => sixFourPlan('X'), /Unknown six-four case/);
});

test('48 kHz render preserves identical prefix and exact centered audition, then real divergence', () => {
  assert.equal(SIX_FOUR_RATE, 48000);
  for (const id of ids) {
    const { slot, cad } = ground[id];
    const frame = slot * 48;
    const [a, b, center] = ['a', 'b', 'center'].map(scope => renderSixFourPCM(sixFourPlan(id, scope)));
    assert.ok(a instanceof Float32Array);
    assert.equal(a.length, 4 * frame);
    assert.equal(b.length, a.length);
    assert.equal(center.length, frame);
    assert.deepEqual(a.slice(0, 2 * frame), b.slice(0, 2 * frame));
    assert.deepEqual(a.slice(frame, 2 * frame), center);
    assert.equal(a[frame * 2], 0);
    assert.equal(b[frame * 2], 0);
    assert.notEqual(a[frame * 2 + 1], b[frame * 2 + 1]);
    assert.notDeepEqual(a.slice(frame * 2), b.slice(frame * 2));
    const passingRender = cad === 'a' ? b : a;
    assert.deepEqual(passingRender.slice(frame * 2, frame * 3), passingRender.slice(frame * 3));
    for (const line of [a, b, center]) {
      assert.ok(line.some(v => Math.abs(v) > .075));
      assert.ok(line.every(v => Math.abs(v) <= .353));
      for (let last = frame; last <= line.length; last += frame) {
        assert.equal(line[last - frame], 0);
        assert.ok(line.subarray(last - 1537, last).every(v => v === 0));
      }
    }
  }
});

test('malformed plans or overlaps fail without growing or leaking the bounded audio buffer', () => {
  const note = { atMs: 0, lengthMs: 32, midi: 57, voice: 1 };
  const sound = renderSixFourPCM({ durationMs: 33, events: [note, { ...note, voice: 2 }] });
  assert.equal(sound.length, 33 * 48);
  assert.ok(sound.subarray(32 * 48).every(v => v === 0));
  assert.throws(() => renderSixFourPCM({ durationMs: 2241, events: [] }), /Invalid six-four plan/);
  assert.throws(() => renderSixFourPCM({ durationMs: 31, events: [note] }), /Invalid six-four note/);
  assert.throws(() => renderSixFourPCM({ durationMs: 32, events: [{ ...note, atMs: -1 }] }), /Invalid six-four note/);
  assert.throws(() => renderSixFourPCM({ durationMs: 32, events: [{ ...note, midi: 128 }] }), /Invalid six-four note/);
  assert.throws(() => renderSixFourPCM({ durationMs: 32, events: [{ ...note, voice: '2' }] }), /Invalid six-four note/);
  assert.throws(() => renderSixFourPCM({ durationMs: 65, events: [note, { ...note, atMs: 31 }] }), /Overlapping six-four voice/);
});

test('buffer playback is mono and start/stop/ended use independent, bounded transport', () => {
  const activity = [];
  const destination = { id: 'speaker' };
  class FakeSource extends EventTarget {
    connect(target) { activity.push(['con', target]); }
    disconnect() { activity.push(['dis']); }
    start(...args) { activity.push(['start', ...args]); }
    stop() { activity.push(['stop']); this.dispatchEvent(new Event('ended')); }
  }
  const context = {
    currentTime: 0.25,
    destination,
    createBuffer(ch, length, sampleRate) {
      activity.push(['buffer', ch, length, sampleRate]);
      return { copyToChannel(array, channel) { activity.push(['copy', array.length, channel]); } };
    },
    createBufferSource() { return new FakeSource(); },
  };
  const plan = sixFourPlan('transfer');
  const playback = playSixFour(context, plan);
  assert.ok(playback.source instanceof FakeSource);
  assert.deepEqual(activity, [
    ['buffer', 1, 26880, 48000], ['copy', 26880, 0], ['con', destination], ['start', .25],
  ]);
  assert.equal(playback.stop(), true);
  assert.equal(playback.stop(), false);
  assert.deepEqual(activity.slice(-2), [['stop'], ['dis']]);
  const completed = playSixFour(context, plan, { when: 0.4 });
  completed.source.dispatchEvent(new Event('ended'));
  assert.equal(completed.stop(), false);
  assert.deepEqual(activity.slice(-2), [['start', .4], ['dis']]);
  assert.throws(() => playSixFour(context, plan, { gain: 1.01 }), /Invalid six-four playback settings/);
  assert.throws(() => playSixFour(context, plan, { when: -1 }), /Invalid six-four playback settings/);
});
