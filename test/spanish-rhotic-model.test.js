import test from 'node:test';
import assert from 'node:assert/strict';
import { getStudy, emptyDraft, update, grade, auditionPlan } from '../src/spanish-rhotic-model.js';
import { SPANISH_RHOTIC_RATE, renderSpanishRhoticPCM } from '../src/spanish-rhotic-audio.js';

const expected = {
  guide: {
    words: ['pero', 'perro'], midi: [60, 62], onset: 720, late: 756, duration: 1440,
    single: [[674, 686]], repeated: [[626, 638], [650, 662], [674, 686]], held: [[650, 686]],
    shifted: [[626, 638], [656, 668], [674, 686]], singleEarly: [[650, 662]],
  },
  transfer: {
    words: ['caro', 'carro'], midi: [65, 64], onset: 840, late: 880, duration: 1680,
    single: [[808, 822]], repeated: [[752, 766], [780, 794], [808, 822]], held: [[780, 822]],
    shifted: [[752, 766], [786, 800], [808, 822]], singleEarly: [[780, 794]],
  },
};
const throws = fn => assert.throws(fn, RangeError);
const cut = plan => plan.closures.map(({ atMs, endMs }) => [atMs, endMs]);
const strength = samples => samples.reduce((energy, sample) => energy + sample ** 2, 0);
const total = intervals => intervals.reduce((n, [lo, hi]) => n + hi - lo, 0);
function changed(id, draft, take, choices) {
  for (const [field, value] of Object.entries(choices)) draft = update(id, draft, { take, field, value });
  return draft;
}
function complete(id) {
  const onsetMs = expected[id].onset;
  return changed(id, changed(id, emptyDraft(id), 'tap', { category: 'tap', pattern: 'single', onsetMs }),
    'trill', { category: 'trill', pattern: 'repeated', onsetMs });
}

test('Spanish rhotic studies document two real medial word pairs but synthetic authored markers', () => {
  for (const [id, s] of Object.entries(expected)) {
    const study = getStudy(id);
    assert.deepEqual(Object.values(study.words).map(w => w.text), s.words);
    assert.deepEqual(study.notes.map(note => note.midi), s.midi);
    assert.equal(study.syntheticOnly, true);
    assert.equal(study.pronunciationAssessed, false);
    assert.equal(study.notes[0].endMs, s.onset);
    assert.equal(study.notes[1].atMs, s.onset);
    assert.equal(study.durationMs, s.duration);
    assert.notDeepEqual(getStudy('guide').notes, getStudy('transfer').notes);
  }
});

test('protected state snapshots, missing input, and forged fields cannot create model completion', () => {
  assert.equal(getStudy('__proto__'), null);
  assert.equal(update('invalid', {}, null), null);
  assert.equal(grade('invalid', {}), null);
  assert.equal(auditionPlan('invalid', 'tap'), null);
  for (const id of Object.keys(expected)) {
    const original = emptyDraft(id);
    const updated = changed(id, original, 'tap', { category: 'tap', pattern: 'single' });
    assert.deepEqual(original, emptyDraft(id));
    assert.equal(grade(id, updated).complete, false);
    assert.equal(auditionPlan(id, 'draft-tap', updated), null);
    const onsetMs = expected[id].onset;
    const audibleWithoutClaim = changed(id, original, 'tap', { pattern: 'single', onsetMs });
    assert.ok(auditionPlan(id, 'draft-tap', audibleWithoutClaim));
    assert.equal(grade(id, audibleWithoutClaim).takes.tap.complete, false);
    assert.deepEqual(update(id, updated, { take: 'tap', field: 'onsetMs', value: '720' }), updated);
    assert.deepEqual(update(id, updated, null), updated);
    assert.equal(grade(id, complete(id === 'guide' ? 'transfer' : 'guide')).pass, false);
    const exposed = getStudy(id); exposed.patternOptions[0].closures[0].atMs = 1; exposed.words.tap.text = '';
    assert.equal(getStudy(id).words.tap.text, expected[id].words[0]);
    const plan = auditionPlan(id, 'tap');
    assert.deepEqual(cut(plan), expected[id].single);
    plan.closures[0].atMs = 1;
    assert.deepEqual(cut(auditionPlan(id, 'tap')), expected[id].single);
  }
});

test('in each study exactly one fully specified draft passes among 900 distinct revisions', () => {
  for (const id of Object.keys(expected)) {
    const s = getStudy(id), rows = [];
    for (const { id: category } of s.categoryOptions)
      for (const { id: pattern } of s.patternOptions)
        for (const onsetMs of s.onsetOptions) rows.push({ category, pattern, onsetMs });
    assert.equal(rows.length, 30);
    const pass = [];
    for (const tap of rows) for (const trill of rows) {
      const draft = { study: id, takes: { tap, trill } };
      const result = grade(id, draft);
      assert.equal(result.complete, true);
      if (result.pass) pass.push(draft);
    }
    assert.deepEqual(pass, [complete(id)]);
  }
});

test('semantic classification, contact count and placement, and vowel landing each have its own foil', () => {
  for (const [id, s] of Object.entries(expected)) {
    const correct = complete(id);
    const wrongCategoryDraft = changed(id, correct, 'trill', { category: 'tap' });
    const wrongCategory = grade(id, wrongCategoryDraft).takes.trill;
    assert.deepEqual([wrongCategory.categoryPass, wrongCategory.countPass, wrongCategory.timingPass, wrongCategory.vowelPass],
      [false, true, true, true]);
    assert.deepEqual(auditionPlan(id, 'draft-trill', wrongCategoryDraft), auditionPlan(id, 'draft-trill', correct));
    const heldDraft = changed(id, correct, 'trill', { pattern: 'held' });
    const held = grade(id, heldDraft).takes.trill;
    const heldCut = cut(auditionPlan(id, 'draft-trill', heldDraft));
    assert.deepEqual(heldCut, s.held);
    assert.deepEqual([held.categoryPass, held.countPass, held.timingPass, held.vowelPass], [true, false, false, true]);
    assert.equal(total(heldCut), total(s.repeated), 'equal silence duration is not the same contact count');
    const repeatShift = changed(id, correct, 'trill', { pattern: 'shifted' });
    const shifted = grade(id, repeatShift).takes.trill;
    assert.deepEqual([shifted.categoryPass, shifted.countPass, shifted.timingPass, shifted.vowelPass], [true, true, false, true]);
    assert.deepEqual(cut(auditionPlan(id, 'draft-trill', repeatShift)), s.shifted);
    const vowelDrift = changed(id, correct, 'trill', { onsetMs: s.late });
    const late = grade(id, vowelDrift).takes.trill;
    assert.deepEqual([late.categoryPass, late.countPass, late.timingPass, late.vowelPass], [true, true, true, false]);
    assert.equal(auditionPlan(id, 'draft-trill', vowelDrift).notes[1].atMs, s.late);
    const early = changed(id, correct, 'tap', { pattern: 'single-early' });
    assert.equal(grade(id, early).takes.tap.countPass, true);
    assert.equal(grade(id, early).takes.tap.timingPass, false);
    assert.deepEqual(cut(auditionPlan(id, 'draft-tap', early)), s.singleEarly);
  }
});

test('48 kHz contact windows are actually silent on the carrier and separated by audible reopenings', () => {
  assert.equal(SPANISH_RHOTIC_RATE, 48000);
  for (const [id, s] of Object.entries(expected)) {
    const draft = complete(id);
    const plans = [
      [auditionPlan(id, 'tap'), s.single],
      [auditionPlan(id, 'trill'), s.repeated],
      [auditionPlan(id, 'draft-trill', changed(id, draft, 'trill', { pattern: 'held' })), s.held],
      [auditionPlan(id, 'draft-trill', changed(id, draft, 'trill', { pattern: 'shifted' })), s.shifted],
    ];
    for (const [plan, contacts] of plans) {
      const pcm = renderSpanishRhoticPCM(plan, { lane: 'carrier' });
      assert.equal(pcm.length, s.duration * 48);
      assert.ok(strength(pcm.subarray(20 * 48, 100 * 48)) > 1);
      for (const [lo, hi] of contacts) assert.equal(strength(pcm.subarray(lo * 48, hi * 48)), 0);
      for (let i = 1; i < contacts.length; i++) {
        assert.ok(strength(pcm.subarray(contacts[i - 1][1] * 48, contacts[i][0] * 48)) > .25);
      }
    }
    const tap = renderSpanishRhoticPCM(plans[0][0], { lane: 'carrier' });
    const trill = renderSpanishRhoticPCM(plans[1][0], { lane: 'carrier' });
    const held = renderSpanishRhoticPCM(plans[2][0], { lane: 'carrier' });
    const shared = s.repeated[0][0] - 2;
    assert.deepEqual(tap.subarray(0, shared * 48), trill.subarray(0, shared * 48));
    assert.deepEqual(tap.subarray(s.onset * 48), trill.subarray(s.onset * 48));
    // Trill restores the carrier in a known reopening entirely swallowed by
    // the wrong held contact; no energy-based score can substitute interval counting.
    const [lo, hi] = [s.repeated[1][1], s.repeated[2][0]];
    assert.equal(strength(held.subarray(lo * 48, hi * 48)), 0);
    assert.ok(strength(trill.subarray(lo * 48, hi * 48)) > .25);
  }
});

test('vowel-drift renders the changed boundary while the clock lane stays bit-identical', () => {
  for (const [id, s] of Object.entries(expected)) {
    const ref = auditionPlan(id, 'trill');
    const late = auditionPlan(id, 'draft-trill', changed(id, complete(id), 'trill', { onsetMs: s.late }));
    const accompaniment = auditionPlan(id, 'accompaniment');
    const expectedBeat = renderSpanishRhoticPCM(accompaniment);
    assert.deepEqual(renderSpanishRhoticPCM(ref, { lane: 'piano' }), expectedBeat);
    assert.deepEqual(renderSpanishRhoticPCM(late, { lane: 'piano' }), expectedBeat);
    assert.ok(strength(expectedBeat.subarray(s.onset * 48, (s.onset + 28) * 48)) > .1);
    assert.notDeepEqual(renderSpanishRhoticPCM(ref), renderSpanishRhoticPCM(late));
    assert.equal(strength(renderSpanishRhoticPCM(accompaniment, { lane: 'carrier' })), 0);
    assert.deepEqual(cut(ref), cut(late));
  }
});

test('PCM rejects unknown lanes, out-of-bounds notes and invalid contact order', () => {
  const plan = auditionPlan('guide', 'trill');
  throws(() => renderSpanishRhoticPCM(plan, { lane: 'arbitrary' }));
  throws(() => renderSpanishRhoticPCM({ ...plan, notes: [{ ...plan.notes[0], endMs: 1441 }] }));
  throws(() => renderSpanishRhoticPCM({ ...plan, closures: [...plan.closures].reverse() }));
  throws(() => renderSpanishRhoticPCM({ ...plan, beats: [{ atMs: 1430, midi: 50 }] }));
});
