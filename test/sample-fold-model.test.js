import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SAMPLE_FOLD_AUDIO, SAMPLE_FOLD_CASES, createSampleFoldDraft, foldSampleFrequency,
  getSampleFoldMonitorHz, getSampleFoldSamples, gradeSampleFold, renderSampleFold,
} from '../src/sample-fold-model.js';

// Independent case literals: the examples represent the same physical
// cosine sampled through two different clocks, not changed musical pitches.
const fixtures = {
  guide: {
    input: 700, probe: 1000, alias: 300, wrong: 500, more: [1100, 1400, 1800],
    outputs: [400, 700, 700], samples: [1, -0.30901699437494734, -0.8090169943749476],
  },
  transfer: {
    input: 950, probe: 1200, alias: 250, wrong: 600, more: [1500, 1900, 2400],
    outputs: [550, 950, 950], samples: [1, 0.25881904510252074, -0.8660254037844387],
  },
};

test('lesson cases freeze authored independent examples and start with genuine blanks', () => {
  assert.ok(Object.isFrozen(SAMPLE_FOLD_CASES));
  assert.deepEqual(Object.keys(SAMPLE_FOLD_CASES), ['guide', 'transfer']);
  for (const [id, f] of Object.entries(fixtures)) {
    const example = SAMPLE_FOLD_CASES[id];
    assert.ok(example.title && example.goal);
    assert.deepEqual([example.id, example.inputHz, example.baseClockHz], [id, f.input, f.probe]);
    assert.deepEqual(example.frequencyChoices, [f.alias, f.wrong, f.input]);
    assert.deepEqual(example.clockChoices, f.more);
    for (const frozen of [example, example.frequencyChoices, example.clockChoices]) {
      assert.ok(Object.isFrozen(frozen));
    }
  }
  const draft = createSampleFoldDraft();
  draft.frequencyHz = 300;
  assert.deepEqual(createSampleFoldDraft(), {frequencyHz: null, clockHz: null});
});

test('zero-phase cosine folding selects a nonnegative baseband representative', () => {
  for (const fs of [1, 2, 3, 7, 40, 99, 1000, 1200]) {
    for (let input = 0; input <= 7 * fs + 1; input++) {
      const independentlyNearest = Math.abs(input - Math.round(input / fs) * fs);
      const alias = foldSampleFrequency(input, fs);
      assert.equal(alias, independentlyNearest);
      assert.ok(alias >= 0 && alias <= fs / 2);
    }
  }
  assert.equal(foldSampleFrequency(-0, 1000), 0); // Not a negative zero.
  assert.equal(foldSampleFrequency(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER - 2), 2);
  for (const [input, clock] of [[-1, 1000], [1.2, 1000], [700, 0], [700, 1.5],
    [700, -4], ['700', 1000], [700, NaN], [Infinity, 1000], [2 ** 54, 1000]]) {
    assert.throws(() => foldSampleFrequency(input, clock), RangeError);
  }
});

test('the known original and lower candidate collide at every base tick, not at the faster clock', () => {
  for (const [id, f] of Object.entries(fixtures)) {
    const original = getSampleFoldSamples(id, f.probe, f.input, 64);
    const alias = getSampleFoldSamples(id, f.probe, f.alias, 64);
    const wrong = getSampleFoldSamples(id, f.probe, f.wrong, 64);
    const secondClock = f.more.at(-1);
    const denseA = getSampleFoldSamples(id, secondClock, f.input, 64);
    const denseB = getSampleFoldSamples(id, secondClock, f.alias, 64);
    assert.equal(getSampleFoldSamples(id, f.probe, f.input).length, 9);
    for (const [n, tick] of original.entries()) {
      assert.equal(tick.index, n);
      assert.equal(tick.timeMs, 1000 * n / f.probe);
      assert.equal(tick.timeMs, alias[n].timeMs);
      const direct = Math.cos(2 * Math.PI * f.input * tick.timeMs / 1000);
      assert.ok(Math.abs(tick.value - direct) < 1e-12);
      assert.ok(Math.abs(tick.value - alias[n].value) < 1e-12);
    }
    for (let n = 0; n < f.samples.length; n++) {
      assert.ok(Math.abs(original[n].value - f.samples[n]) < 1e-12);
    }
    assert.ok(wrong.some((t, n) => Math.abs(t.value - original[n].value) > 0.5));
    assert.ok(denseA.some((t, n) => Math.abs(t.value - denseB[n].value) > 0.5));
    assert.notEqual(denseA[1].timeMs, original[1].timeMs);
  }

  for (const args of [
    ['bad', 1000, 700], ['toString', 1000, 700], ['guide', '1000', 700], ['guide', 1200, 700],
    ['guide', 1000, '700'], ['guide', 1000, 400], ['guide', 1000, 700, 0],
    ['guide', 1000, 700, 1.5], ['guide', 1000, 700, 65], ['guide', 1000, 700, '4'],
  ]) assert.throws(() => getSampleFoldSamples(...args), RangeError);
});

test('strict Nyquist eligibility and original alias frequency are separate assessments', () => {
  for (const [id, f] of Object.entries(fixtures)) {
    let passing = 0;
    // Includes an exact-edge clock, illegal but numerically fast clocks, and
    // a frequency/clock transferred from the other case.
    const frequencies = [null, f.alias, f.wrong, f.input, String(f.alias), 250, 300, f.alias + .5, Infinity];
    const clocks = [null, ...f.more, String(f.more[2]), f.more[2] + 1, f.probe, Infinity, NaN];
    for (const frequencyHz of new Set(frequencies)) for (const clockHz of new Set(clocks)) {
      const frequency = frequencyHz === f.alias;
      const clock = clockHz === f.more[2];
      assert.deepEqual(gradeSampleFold(id, {frequencyHz, clockHz}),
        {frequency, clock, passed: frequency && clock});
      passing += gradeSampleFold(id, {frequencyHz, clockHz}).passed;
    }
    assert.equal(passing, 1);
    assert.deepEqual(gradeSampleFold(id, {clockHz: f.more[2]}),
      {frequency: false, clock: true, passed: false});
    assert.deepEqual(gradeSampleFold(id, {frequencyHz: f.alias}),
      {frequency: true, clock: false, passed: false});
    assert.deepEqual(gradeSampleFold(id, Object.create({frequencyHz: f.alias, clockHz: f.more[2]})),
      {frequency: false, clock: false, passed: false});
  }
  for (const args of [[null, {}], ['toString', {}], ['guide', null], ['guide', [300, 1800]]]) {
    assert.deepEqual(gradeSampleFold(...args), {frequency: false, clock: false, passed: false});
  }
});

test('equal to twice the input cannot distinguish two different source phases', () => {
  const phase = Math.PI / 4;
  for (const [id, f] of Object.entries(fixtures)) {
    const edge = Array.from({length: 16}, (_, n) => 2 * Math.PI * f.input * n / f.more[1]);
    const dense = Array.from({length: 16}, (_, n) => 2 * Math.PI * f.input * n / f.more[2]);
    const phaseGap = theta => Math.abs(Math.cos(theta + phase) - Math.cos(theta - phase));
    assert.ok(edge.every(theta => phaseGap(theta) < 1e-12));
    assert.ok(dense.some(theta => phaseGap(theta) > .75));
    assert.ok(phaseGap(Math.PI / 2) > 1, 'the undistinguished continuous-time signals are different');
    assert.equal(getSampleFoldMonitorHz(id, 'proposed', f.more[1]), f.input);
    assert.equal(gradeSampleFold(id, {frequencyHz: f.alias, clockHz: f.more[1]}).clock, false);
  }
});

function fakeContext(rate) {
  return {
    sampleRate: rate,
    createBuffer(channels, frames, sampleRate) {
      assert.equal(channels, 1);
      assert.equal(sampleRate, rate);
      const float = new Float32Array(frames);
      return {sampleRate, numberOfChannels: channels, length: frames, getChannelData(channel) {
        assert.equal(channel, 0);
        return float;
      }};
    },
  };
}

test('all illustrative monitors generate exact half-second windowed zero-phase cosine PCM', () => {
  assert.ok(Object.isFrozen(SAMPLE_FOLD_AUDIO));
  assert.deepEqual(SAMPLE_FOLD_AUDIO, {durationMs: 500, rampMs: 15, gain: .18});
  let checked = 0;
  for (const [id, f] of Object.entries(fixtures)) {
    const variants = [
      ['source', undefined, f.input],
      ['base', undefined, f.alias],
      ...f.more.map((clock, i) => ['proposed', clock, f.outputs[i]]),
    ];
    for (const sampleRate of [44100, 48000]) {
      const arrays = [];
      for (const [variant, clock, hz] of variants) {
        assert.equal(getSampleFoldMonitorHz(id, variant, clock), hz);
        const buffer = renderSampleFold(fakeContext(sampleRate), id, variant, clock);
        assert.equal(buffer.length, Math.round(sampleRate / 2));
        assert.equal(buffer.numberOfChannels, 1);
        const pcm = buffer.getChannelData(0);
        arrays.push(pcm);
        assert.equal(pcm[0], 0);
        assert.equal(pcm.at(-1), 0);
        assert.ok(pcm.some(s => Math.abs(s) >= .16));
        const fade = Math.round(sampleRate * .015);
        for (const [i, actual] of pcm.entries()) {
          const edge = i < fade ? i / fade : i >= pcm.length - fade ? (pcm.length - i - 1) / fade : 1;
          const expected = .18 * edge * Math.cos(2 * Math.PI * hz * (i / sampleRate));
          assert.ok(Math.abs(actual - expected) <= 7.46e-9);
          checked++;
        }
      }
      // Playback at equality is intentionally indistinguishable from source
      // for this specific phase. It still does not pass the clock test.
      assert.deepEqual(arrays[3], arrays[0]);
      assert.deepEqual(arrays[4], arrays[0]);
      assert.notDeepEqual(arrays[1], arrays[0]);
      assert.notDeepEqual(arrays[2], arrays[0]);
    }
  }
  assert.equal(checked, 460500);
  for (const args of [['constructor', 'source'], ['guide', 'other'], ['guide', 'proposed'],
    ['guide', 'proposed', 2400], ['transfer', 'proposed', '2400']]) {
    assert.throws(() => getSampleFoldMonitorHz(...args), RangeError);
  }
  assert.throws(() => renderSampleFold(fakeContext(1), 'guide', 'source'), RangeError);
});
