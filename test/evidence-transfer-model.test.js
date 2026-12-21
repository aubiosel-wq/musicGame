import assert from 'node:assert/strict';
import test from 'node:test';

import { getStudy, getClip, getWitness, emptyDraft, update, grade } from '../src/evidence-transfer-model.js';
import { getStudy as rhythmStudy, emptyDraft as emptyRhythm, update as updateRhythm,
  auditionPlan as rhythmPlan } from '../src/rhythmic-scaling-model.js';
import { auditionPlan as flutePlan } from '../src/flute-octave-model.js';
import { auditionPlan as intervalPlan } from '../src/compound-interval-model.js';
import { renderRhythmicScalingSamples } from '../src/rhythmic-scaling-audio.js';
import { renderFluteOctaveSamples } from '../src/flute-octave-audio.js';
import { renderCompoundIntervalSamples } from '../src/compound-interval-audio.js';

const cases = ['guide', 'transfer'];
const correctEvidence = { rhythm: 'click-grid', flute: 'partial-floor', interval: 'written-spelling' };
const correctClaim = { guide: { rhythm: 'a-keeps-beats', flute: 'a-octave', interval: 'same-sound-different-spelling' },
  transfer: { rhythm: 'b-keeps-beats', flute: 'b-octave', interval: 'same-sound-different-spelling' } };
const redact = (plan, role) => ({ ...plan, events: plan.events.filter(event => event.role === role) });
const sameSamples = (a, b) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)
  .equals(Buffer.from(b.buffer, b.byteOffset, b.byteLength));

test('public study offers all three source rooms, not unpublished answer metadata or invented transfer coverage', () => {
  for (const id of cases) {
    const s = getStudy(id);
    assert.deepEqual(s.stations.map(x => x.source.url), ['/rhythmic-scaling.html', '/flute-octave.html', '/compound-interval.html']);
    assert.match(s.title, /复用/);
    assert.ok(Object.isFrozen(s) && Object.isFrozen(s.stations));
    for (const station of s.stations) {
      assert.deepEqual(Object.keys(station), ['id', 'title', 'brief', 'source', 'evidenceOptions', 'claimOptions']);
      assert.equal(new Set(station.evidenceOptions.map(e => e.id)).size, 3);
      assert.equal(new Set(station.claimOptions.map(e => e.id)).size, 3);
      assert.ok(station.evidenceOptions.every(e => Object.keys(e).join(',') === 'id,label'));
      assert.ok(!Object.hasOwn(station, 'diagram'));
    }
  }
  assert.notDeepEqual(getStudy('guide').stations.map(s => s.evidenceOptions[0].id),
    getStudy('transfer').stations.map(s => s.evidenceOptions[0].id));
  assert.equal(getStudy('constructor'), null);
  assert.equal(getStudy({ toString: () => 'guide' }), null);
});

test('all 12 playback plans exactly reuse original lesson output, unnormalized and immutable', () => {
  for (const caseId of cases) {
    const s = rhythmStudy(caseId);
    let d = emptyRhythm(caseId);
    for (const segment of s.segments) d = updateRhythm(caseId, d, {
      type: 'steps', index: segment.id, value: segment.steps * (caseId === 'guide' ? 2 : .5),
    });
    d = updateRhythm(caseId, d, { type: 'basis', value: 'scale-each-on-fixed-grid' });
    const roles = caseId === 'guide' ? ['draft', 'tempo-only'] : ['tempo-only', 'draft'];
    for (const [i, side] of ['a', 'b'].entries()) {
      const expected = {
        rhythm: rhythmPlan(caseId, roles[i], d),
        flute: flutePlan(caseId, side),
        interval: intervalPlan(caseId, side, 'full'),
      };
      for (const [kind, plan] of Object.entries(expected)) {
        const clip = getClip(caseId, kind, side);
        assert.deepEqual(clip, { kind, plan });
        assert.ok(Object.isFrozen(clip) && Object.isFrozen(clip.plan.events[0]));
      }
    }
  }
  for (const args of [['a', 'rhythm', 'a'], ['guide', '__proto__', 'a'], ['guide', 'flute', 'reference']])
    assert.equal(getClip(...args), null);
});

test('legacy renderer verifies identical melody PCM with a genuinely different clock in both reused rhythm pairs', () => {
  for (const id of cases) {
    const a = getClip(id, 'rhythm', 'a').plan, b = getClip(id, 'rhythm', 'b').plan;
    const ad = renderRhythmicScalingSamples(redact(a, 'note')), bd = renderRhythmicScalingSamples(redact(b, 'note'));
    assert.ok(sameSamples(ad, bd));
    assert.ok(!sameSamples(renderRhythmicScalingSamples(redact(a, 'click')),
      renderRhythmicScalingSamples(redact(b, 'click'))));
    const witnessed = getWitness(id, 'rhythm', 'click-grid');
    assert.equal(witnessed.diagram.kind, 'ticks');
    assert.deepEqual(witnessed.diagram.a, redact(a, 'click').events.map(e => e.atMs));
    assert.deepEqual(witnessed.diagram.b, redact(b, 'click').events.map(e => e.atMs));
    assert.equal(witnessed.diagram.referenceBeatMs, rhythmPlan(id, 'reference').beatMs);
    assert.deepEqual(witnessed.rows[0], { label: '拍点间隔', a: a.beatMs + ' ms', b: b.beatMs + ' ms' });
    assert.ok(getWitness(id, 'rhythm', 'melody-clock').rows.every(x => x.a === x.b));
    assert.equal(getWitness(id, 'rhythm', 'melody-clock').diagram, null);
  }
});

test('flute shares exactly the emitted 2f contribution but differs at the original f and in the full analog', () => {
  for (const id of cases) {
    const a = getClip(id, 'flute', 'a').plan, b = getClip(id, 'flute', 'b').plan;
    const upper = plan => renderFluteOctaveSamples({ ...plan, events: plan.events.filter(e => e.multiple === 2) });
    assert.ok(sameSamples(upper(a), upper(b)));
    assert.ok(!sameSamples(renderFluteOctaveSamples(a), renderFluteOctaveSamples(b)));
    const witness = getWitness(id, 'flute', 'partial-floor');
    const expected = id === 'guide' ? [[0, .125, .032], [.052, .125, 0]] : [[.052, .125, 0], [0, .125, .032]];
    assert.deepEqual([witness.diagram.a, witness.diagram.b], expected);
    assert.deepEqual(witness.diagram.multiples, [1, 2, 4]);
    assert.deepEqual(getWitness(id, 'flute', 'upper-strength').rows, [{ label: '2f', a: '0.125', b: '0.125' }]);
    assert.ok(getWitness(id, 'flute', 'clip-window').rows.every(x => x.a === x.b));
  }
});

test('interval precheck clips are exactly equal whereas the combined written-plus-sounding witness differs on spelling', () => {
  const names = { guide: ['E5', 'F♭5', 76], transfer: ['E♯5', 'F5', 77] };
  for (const id of cases) {
    const a = getClip(id, 'interval', 'a').plan, b = getClip(id, 'interval', 'b').plan;
    assert.ok(sameSamples(renderCompoundIntervalSamples(a), renderCompoundIntervalSamples(b)));
    const written = getWitness(id, 'interval', 'written-spelling');
    const justSounding = getWitness(id, 'interval', 'sounding-pitches');
    const [left, right, midi] = names[id];
    assert.deepEqual(written.rows.find(x => x.label === '上音原谱'), { label: '上音原谱', a: left, b: right });
    assert.equal(written.diagram.a.name, left);
    assert.equal(written.diagram.b.name, right);
    assert.equal(written.diagram.a.midi, midi);
    assert.equal(written.diagram.b.midi, midi);
    assert.equal(written.diagram.b.staffIndex - written.diagram.a.staffIndex, 1);
    assert.deepEqual(written.rows.find(x => x.label === '合成上音 MIDI'), { label: '合成上音 MIDI', a: String(midi), b: String(midi) });
    assert.ok(justSounding.rows.every(r => r.a === r.b && !r.label.includes('谱')));
    assert.equal(justSounding.diagram, null);
  }
});

test('96 allowed station drafts independently grade evidence and claim; exactly one passes per station and case', () => {
  let checked = 0;
  for (const id of cases) for (const s of getStudy(id).stations) {
    let passing = 0;
    for (const evidence of [null, ...s.evidenceOptions.map(e => e.id)])
      for (const claim of [null, ...s.claimOptions.map(c => c.id)]) {
        const e = update(id, s.id, emptyDraft(id, s.id), { type: 'evidence', value: evidence });
        const written = update(id, s.id, e, { type: 'claim', value: claim });
        const result = grade(id, s.id, written);
        assert.deepEqual(result, { complete: evidence !== null && claim !== null,
          evidence: evidence === correctEvidence[s.id], claim: claim === correctClaim[id][s.id],
          passed: evidence === correctEvidence[s.id] && claim === correctClaim[id][s.id] });
        passing += Number(result.passed);
        checked++;
      }
    assert.equal(passing, 1);
  }
  assert.equal(checked, 96);
});

test('malformed, hidden-key, cross-station, cross-case and wrong-channel writes fail without changing prior drafts', () => {
  const start = emptyDraft('guide', 'rhythm');
  assert.ok(Object.isFrozen(start));
  assert.equal(emptyDraft('guide', 'constructor'), null);
  assert.equal(grade('transfer', 'rhythm', start), null);
  assert.equal(grade('guide', 'flute', start), null);
  assert.equal(grade('guide', 'rhythm', { ...start, hiddenAnswer: true }), null);
  assert.equal(update('guide', 'rhythm', start, { type: 'evidence', value: 'written-spelling' }), null);
  assert.equal(update('guide', 'rhythm', start, { type: 'claim', value: 'a-keeps-beats', extra: 1 }), null);
  assert.equal(update('guide', 'rhythm', start, { type: 'claim', get value() { throw Error('getter invoked'); } }), null);
  assert.equal(getWitness('guide', 'rhythm', 'written-spelling'), null);
  assert.equal(getWitness('guide', 'interval', 'constructor'), null);
  const claim = update('guide', 'rhythm', start, { type: 'claim', value: 'a-keeps-beats' });
  assert.equal(start.claim, null);
  assert.equal(claim.claim, 'a-keeps-beats');
  assert.equal(update('guide', 'rhythm', claim, { type: 'claim', value: null }).claim, null);
});
