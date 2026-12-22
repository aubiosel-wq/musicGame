import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MASKING_CASES, MASKING_OPTIONS, MASKING_SAMPLE_RATE, createMaskingDraft,
  gradeMaskingDraft, buildMaskingPlan, renderMaskingPcm,
} from '../src/masking-control-model.js';

// These are the independently specified lab configurations, not values
// derived from the model under test.
const cases = [
  { id: 'guide', targetHz: 960, nearHz: 960, farHz: 1560 },
  { id: 'transfer', targetHz: 1320, nearHz: 1320, farHz: 680 },
];
const correct = Object.freeze({ band: 'far', maskerLevel: 'reference', targetLevel: 'reference', claim: 'design' });
const reference = Object.freeze({ ...correct, band: 'near' });
const nearLevelFoil = Object.freeze({ ...reference, maskerLevel: 'lower' });
const louderTargetFoil = Object.freeze({ ...correct, targetLevel: 'raise' });
const noMaskerFoil = Object.freeze({ ...correct, band: 'off' });
const tolerance = 1e-11;

function close(actual, expected, margin = tolerance) {
  assert.ok(Math.abs(actual - expected) <= margin, 'expected ' + expected + ' but got ' + actual);
}
function meanSquare(samples) {
  let energy = 0;
  for (const sample of samples) energy += sample * sample;
  return energy / samples.length;
}
// Integer one-second bins, measured by an independent recursive real/
// imaginary oscillator rather than regenerating the windowed PCM.
function magnitude(samples, hz) {
  const step = 2 * Math.PI * hz / 48_000;
  const reStep = Math.cos(step), imStep = Math.sin(step);
  let re = 1, im = 0, sumRe = 0, sumIm = 0;
  for (const sample of samples) {
    sumRe += sample * re;
    sumIm += sample * im;
    [re, im] = [re * reStep - im * imStep, im * reStep + re * imStep];
  }
  return 2 * Math.hypot(sumRe, sumIm) / samples.length;
}

test('guide and transfer change both probe frequency and direction of the isolated masker shift', () => {
  assert.equal(MASKING_SAMPLE_RATE, 48_000);
  assert.deepEqual(MASKING_CASES, cases);
  assert.deepEqual(MASKING_OPTIONS, {
    band: ['near', 'far', 'off'], maskerLevel: ['reference', 'lower'],
    targetLevel: ['reference', 'raise'], claim: ['design', 'erased', 'threshold'],
  });
  assert.ok(MASKING_CASES[0].farHz > MASKING_CASES[0].nearHz);
  assert.ok(MASKING_CASES[1].farHz < MASKING_CASES[1].nearHz);
  for (const frozen of [MASKING_CASES, ...MASKING_CASES, MASKING_OPTIONS, ...Object.values(MASKING_OPTIONS)]) {
    assert.ok(Object.isFrozen(frozen));
  }
});

test('288 independent draft combinations include partial entries and exactly one controlled comparison per case', () => {
  let total = 0;
  for (const { id } of cases) {
    let passed = 0;
    for (const band of [null, 'near', 'far', 'off']) {
      for (const maskerLevel of [null, 'reference', 'lower']) {
        for (const targetLevel of [null, 'reference', 'raise']) {
          for (const claim of [null, 'design', 'erased', 'threshold']) {
            const result = gradeMaskingDraft(id, { band, maskerLevel, targetLevel, claim });
            const expected = {
              band: band === 'far', maskerLevel: maskerLevel === 'reference',
              targetLevel: targetLevel === 'reference', claim: claim === 'design',
            };
            const pass = Object.values(expected).every(Boolean);
            assert.deepEqual(result, { ...expected, passed: pass });
            passed += Number(result.passed);
            total++;
          }
        }
      }
    }
    assert.equal(passed, 1);
    for (const confound of [nearLevelFoil, louderTargetFoil, noMaskerFoil]) {
      assert.equal(gradeMaskingDraft(id, confound).passed, false);
    }
  }
  assert.equal(total, 288);
});

test('malformed and inherited drafts cannot earn credit or synthesize a candidate', () => {
  const first = createMaskingDraft(), second = createMaskingDraft();
  assert.deepEqual(first, { band: null, maskerLevel: null, targetLevel: null, claim: null });
  first.band = 'near';
  assert.equal(second.band, null);
  for (const bad of [
    null, 'label', [], { ...correct, x: true }, Object.create(correct),
    { ...correct, band: 'constructor' }, { ...correct, maskerLevel: 0 },
    { ...correct, get band() { throw Error('should not invoke getter'); } },
    second,
  ]) {
    assert.equal(gradeMaskingDraft('guide', bad).passed, false);
    assert.throws(() => buildMaskingPlan('guide', 'candidate', bad), TypeError);
  }
  for (const id of [null, 0, '__proto__', 'constructor', 'Guide']) {
    assert.equal(gradeMaskingDraft(id, correct).passed, false);
    assert.throws(() => buildMaskingPlan(id), RangeError);
  }
  assert.throws(() => buildMaskingPlan('guide', 'threshold'), RangeError);
  assert.throws(() => renderMaskingPcm({ sampleRate: 48_000 }), TypeError);
  assert.throws(() => buildMaskingPlan('guide', 'target-only', second), TypeError);
  const { claim: _unused, ...controls } = correct;
  assert.equal(gradeMaskingDraft('guide', controls).passed, false);
  assert.deepEqual(buildMaskingPlan('guide', 'candidate', controls), buildMaskingPlan('guide', 'candidate', correct));
});

test('reference A ignores candidate edits and valid B shifts only the twelve masker bins', () => {
  const offsets = [-44, -36, -28, -20, -12, -4, 4, 12, 20, 28, 36, 44];
  for (const item of cases) {
    const a = buildMaskingPlan(item.id), b = buildMaskingPlan(item.id, 'candidate', correct);
    assert.deepEqual(a, buildMaskingPlan(item.id, 'reference', louderTargetFoil));
    assert.deepEqual(a.components[0], { role: 'target', hz: item.targetHz, peak: .018, phaseRad: 0 });
    assert.deepEqual(a.components[0], b.components[0]);
    assert.equal(a.maskerCenterHz, item.nearHz);
    assert.equal(b.maskerCenterHz, item.farHz);
    for (const plan of [a, b]) {
      assert.equal(plan.sampleRate, 48_000);
      assert.equal(plan.durationFrames, 48_000);
      assert.deepEqual(plan.components.slice(1).map(x => x.hz - plan.maskerCenterHz), offsets);
      assert.ok(plan.components.slice(1).every(c => c.role === 'masker' && c.peak === .014));
      for (const entity of [plan, plan.components, ...plan.components]) assert.ok(Object.isFrozen(entity));
    }
    assert.deepEqual(a.components.map(c => c.phaseRad), b.components.map(c => c.phaseRad));
    close(a.targetMeanSquare, .00006075, 1e-16);
    close(a.maskerMeanSquare, .000441, 1e-16);
    assert.equal(a.maskerMeanSquare, b.maskerMeanSquare);
  }
});

test('all 24 mixes are finite, bounded by declared digital headroom, and contain the stated energy', () => {
  let renders = 0;
  for (const { id } of cases) {
    for (const band of ['near', 'far', 'off']) {
      for (const maskerLevel of ['reference', 'lower']) {
        for (const targetLevel of ['reference', 'raise']) {
          const plan = buildMaskingPlan(id, 'candidate', { band, maskerLevel, targetLevel });
          const pcm = renderMaskingPcm(plan);
          assert.ok(pcm instanceof Float32Array);
          assert.equal(pcm.length, 48_000);
          assert.equal(pcm[0], 0);
          assert.ok(Math.abs(pcm.at(-1)) < 1e-9);
          assert.ok(plan.peakBound <= .222 + 1e-15);
          assert.ok(pcm.every(sample => Number.isFinite(sample) && Math.abs(sample) <= plan.peakBound + 1e-8));
          const expectedTarget = targetLevel === 'raise' ? .00054675 : .00006075;
          const expectedMasker = band === 'off' ? 0 : maskerLevel === 'lower' ? .0000275625 : .000441;
          close(meanSquare(pcm), expectedTarget + expectedMasker);
          renders++;
        }
      }
    }
  }
  assert.equal(renders, 24);
});

test('measured target bin is unchanged across A/B, while the masker moves with equal mean square', () => {
  for (const { id, targetHz, nearHz, farHz } of cases) {
    const targetA = renderMaskingPcm(buildMaskingPlan(id, 'target-only'));
    const targetB = renderMaskingPcm(buildMaskingPlan(id, 'target-only', correct));
    const bandA = renderMaskingPcm(buildMaskingPlan(id, 'masker-only'));
    const bandB = renderMaskingPcm(buildMaskingPlan(id, 'masker-only', correct));
    const a = renderMaskingPcm(buildMaskingPlan(id));
    const b = renderMaskingPcm(buildMaskingPlan(id, 'candidate', correct));
    assert.deepEqual(targetA, targetB);
    assert.notDeepEqual(bandA, bandB);
    close(meanSquare(bandA), .000441);
    close(meanSquare(bandB), .000441);
    for (const [mix, target, masker] of [[a, targetA, bandA], [b, targetB, bandB]]) {
      assert.ok(mix.every((sample, index) => Math.abs(sample - target[index] - masker[index]) < 1e-8));
      close(magnitude(mix, targetHz), .009, 1e-9);
    }
    close(magnitude(a, nearHz + 4), .007, 1e-9);
    close(magnitude(b, farHz + 4), .007, 1e-9);
    close(magnitude(a, farHz + 4), 0, 1e-9);
    close(magnitude(b, nearHz + 4), 0, 1e-9);
    close(magnitude(bandA, targetHz), 0, 1e-9);
    close(magnitude(bandB, targetHz), 0, 1e-9);
  }
});

test('foil deltas change actual PCM while absence remains an explicit, uncredited choice', () => {
  for (const { id } of cases) {
    const low = renderMaskingPcm(buildMaskingPlan(id, 'masker-only', nearLevelFoil));
    const standard = renderMaskingPcm(buildMaskingPlan(id, 'masker-only'));
    assert.ok(low.every((sample, i) => sample === standard[i] / 4));
    const raised = renderMaskingPcm(buildMaskingPlan(id, 'target-only', louderTargetFoil));
    const target = renderMaskingPcm(buildMaskingPlan(id, 'target-only'));
    close(meanSquare(raised), 9 * meanSquare(target));
    const offPlan = buildMaskingPlan(id, 'masker-only', noMaskerFoil);
    const off = renderMaskingPcm(offPlan);
    assert.equal(offPlan.maskerCenterHz, null);
    assert.deepEqual(offPlan.components, []);
    assert.ok(off.every(value => value === 0));
    const erasedMasker = renderMaskingPcm(buildMaskingPlan(id, 'candidate', noMaskerFoil));
    assert.deepEqual(erasedMasker, target);
    // A claim cannot alter the delivered stimulus.
    assert.deepEqual(
      buildMaskingPlan(id, 'candidate', { ...correct, claim: 'threshold' }),
      buildMaskingPlan(id, 'candidate', correct),
    );
  }
});
