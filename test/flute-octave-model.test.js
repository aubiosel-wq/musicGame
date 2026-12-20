import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getStudy, emptyDraft, update, grade, auditionPlan,
} from '../src/flute-octave-model.js';

const pairs = Object.freeze([
  { id: 'guide', root: 67, label: 'G', target: 'a', boosted: 'b', hz: 391.99543598174927 },
  { id: 'transfer', root: 69, label: 'A', target: 'b', boosted: 'a', hz: 440 },
]);

function solve(id, mode, reason) {
  const selected = update(id, emptyDraft(id), { type: 'mode', value: mode });
  return update(id, selected, { type: 'reason', value: reason });
}

test('two documented same-fingering pairs have separate conventional study tokens and a literal octave', () => {
  const token = new Set();
  for (const { id, root, label, hz } of pairs) {
    const study = getStudy(id);
    assert.equal(study.low.name, label + '4');
    assert.equal(study.high.name, label + '5');
    assert.equal(study.low.midi, root);
    assert.equal(study.high.midi, root + 12);
    assert.ok(Math.abs(study.low.hz - hz) < 1e-12);
    assert.equal(study.high.hz, study.low.hz * 2);
    assert.match(study.fingering.label, new RegExp(label + '4 / ' + label + '5'));
    assert.equal(study.source.url, 'https://www.phys.unsw.edu.au/music/flute/modernC/' + label + '5.html');
    assert.match(study.source.note, /微弱低音痕迹/);
    assert.match(study.source.note, /不把.+必要条件/);
    token.add(study.fingering.id);
  }
  assert.equal(token.size, 2);
});

test('both candidates are neutral and neither case repeats the correct candidate or rationale position', () => {
  const g = getStudy('guide'), t = getStudy('transfer');
  for (const study of [g, t]) {
    assert.deepEqual(study.modes, [{ id: 'a', label: '候选 A' }, { id: 'b', label: '候选 B' }]);
    assert.deepEqual(study.auditions.map(x => x.id), ['reference', 'a', 'b']);
    assert.deepEqual(Object.keys(study.modes[0]).sort(), ['id', 'label']);
  }
  const correct = x => x.id === 'old-f-absent';
  assert.notEqual(g.reasons.findIndex(correct), t.reasons.findIndex(correct));
  assert.match(g.reasons.find(correct).label, /2f.+最低非零/);
  assert.equal(grade('guide', solve('guide', 'a', 'old-f-absent')).passed, true);
  assert.equal(grade('transfer', solve('transfer', 'a', 'old-f-absent')).passed, false);
});

test('all 24 scoped combinations grade mode and evidence independently, with exactly one acceptance per case', () => {
  for (const { id, target } of pairs) {
    const s = getStudy(id);
    let accepted = 0, total = 0;
    for (const mode of [null, ...s.modes.map(x => x.id)]) {
      for (const reason of [null, ...s.reasons.map(x => x.id)]) {
        const g = grade(id, solve(id, mode, reason));
        assert.deepEqual(g, {
          complete: mode !== null && reason !== null,
          mode: mode === target,
          reason: reason === 'old-f-absent',
          passed: mode === target && reason === 'old-f-absent',
        });
        accepted += Number(g.passed);
        total++;
      }
    }
    assert.equal(total, 12);
    assert.equal(accepted, 1);
  }
});

test('edit is explicit and immutable; unsupported modes, accessor inputs, scope swaps and inherited IDs fail closed', () => {
  const g = emptyDraft('guide');
  const one = update('guide', g, { type: 'mode', value: 'a' });
  const two = update('guide', one, { type: 'mode', value: null });
  assert.deepEqual(g, { caseId: 'guide', mode: null, reason: null });
  assert.deepEqual(one, { caseId: 'guide', mode: 'a', reason: null });
  assert.notEqual(g, two);
  assert.deepEqual(g, two);
  assert.equal(update('transfer', g, { type: 'mode', value: 'a' }), null);
  assert.equal(update('guide', g, { type: 'mode', value: 'reference' }), null);
  assert.equal(update('guide', g, { type: 'reason', value: 'constructor' }), null);
  assert.equal(update('guide', g, { type: 'reason', value: 'old-f-absent', bypass: true }), null);
  assert.equal(grade('guide', { ...g, earned: true }), null);
  assert.equal(grade('guide', { ...g, get reason() { throw Error('must not invoke getter'); } }), null);
  for (const bad of [null, 'constructor', 'toString', '__proto__', 'Guide', {}, Symbol('guide')]) {
    assert.equal(getStudy(bad), null);
    assert.equal(emptyDraft(bad), null);
    assert.equal(grade(bad, g), null);
    assert.equal(auditionPlan(bad, 'reference'), null);
  }
  for (const bad of [null, true, 'constructor', 'target', 'foil']) assert.equal(auditionPlan('guide', bad), null);
  for (const item of [g, one, two, getStudy('guide'), getStudy('guide').source,
    getStudy('transfer').reasons[0], grade('guide', one)]) assert.equal(Object.isFrozen(item), true);
});

test('same-amplitude upper component is shared by true octave and loud harmonic foil', () => {
  const expected = [
    [[1, .110], [2, .032]],
    [[1, .052], [2, .125]],
    [[2, .125], [4, .032]],
  ];
  for (const { id, target, boosted } of pairs) {
    const plans = ['reference', boosted, target].map(src => auditionPlan(id, src));
    assert.deepEqual(plans.map(plan => plan.events.map(({ multiple, gain }) => [multiple, gain])), expected);
    const [, f, p] = plans;
    // Identical 2f stimulus does not decide the question: check the positive 2f
    // anchor and the change in the old f plus support at 4f.
    assert.deepEqual(f.events.find(e => e.multiple === 2), p.events.find(e => e.multiple === 2));
    assert.ok(f.events.some(e => e.multiple === 1 && e.gain > 0));
    assert.ok(!p.events.some(e => e.multiple === 1));
    assert.ok(p.events.some(e => e.multiple === 4 && e.gain > 0));
    assert.equal(grade(id, solve(id, boosted, 'upper-louder')).passed, false);
  }
});

test('all six plans preserve equal sample windows and exact additive frequencies within each case', () => {
  for (const { id, hz } of pairs) {
    for (const source of ['reference', 'a', 'b']) {
      const p = auditionPlan(id, source);
      assert.equal(p.source, source);
      assert.equal(p.caseId, id);
      assert.equal(p.sampleRate, 48000);
      assert.equal(p.durationMs, 900);
      assert.equal(p.durationSamples, 43200);
      assert.equal(p.events.length, 2);
      for (const { id, role, multiple, hz: f, atMs, endMs, startSample, endSample, attackMs, releaseMs, wave } of p.events) {
        assert.equal(id, 'partial-' + multiple);
        assert.equal(role, 'partial');
        assert.equal(f, hz * multiple);
        assert.deepEqual([atMs, endMs, startSample, endSample], [80, 800, 3840, 38400]);
        assert.deepEqual([attackMs, releaseMs, wave], [12, 38, 'sine']);
        assert.ok(startSample < endSample && endSample < p.durationSamples);
      }
      assert.ok(Object.isFrozen(p) && Object.isFrozen(p.events) && p.events.every(Object.isFrozen));
    }
  }
});
