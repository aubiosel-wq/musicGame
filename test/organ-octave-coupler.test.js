import assert from 'node:assert/strict';
import test from 'node:test';
import { renderOrganCouplerSamples } from '../src/organ-stop-coupler-audio.js';
import {
  emptyOctaveDraft, getOctaveStudy, gradeOctaveDraft, octaveAuditionPlan, updateOctaveDraft,
} from '../src/organ-octave-coupler-model.js';

// Independent tangible addresses/times, not derived from the lesson's shift or
// bounds. An off-end key address need not mean an impossible emitted pitch.
const oracle = {
  guide: { duration: 2080, native: [60, 80], octave: [72, 92], alternate: 's4', times: [[240, 720], [1040, 1520]] },
  transfer: { duration: 2440, native: [64, 54], octave: [52, 42], alternate: 's16', times: [[270, 840], [1220, 1790]] },
};
const draftOf = (id, ...entries) => entries.reduce((draft, [name, value]) =>
  updateOctaveDraft(id, draft, name, value), emptyOctaveDraft(id));
const pluck = (id, source, probe, mode) => octaveAuditionPlan(id, draftOf(id, ['source', source], ['probe', probe]), mode);
const keyIds = ['inside', 'edge'];

test('two immutable authored examples use distinct native notes, times, and octave directions', () => {
  assert.deepEqual([getOctaveStudy('guide').shift, getOctaveStudy('transfer').shift], [12, -12]);
  for (const [id, o] of Object.entries(oracle)) {
    const s = getOctaveStudy(id);
    assert.deepEqual(s.range, { first: 48, last: 84 });
    assert.equal(s.durationMs, o.duration);
    assert.deepEqual(s.keys.map(k => [k.id, k.midi, s.leadMs + k.start * s.tickMs, s.leadMs + k.end * s.tickMs]),
      keyIds.map((x, i) => [x, o.native[i], ...o.times[i]]));
    assert.ok(Object.isFrozen(s) && Object.isFrozen(s.range) && Object.isFrozen(s.keys) && s.keys.every(Object.isFrozen));
  }
});

test('only one complete source/probe/edge combination passes in each of 27 possible drafts per case', () => {
  for (const id of Object.keys(oracle)) {
    let total = 0, winners = 0;
    for (const source of [null, 'coupler', 'rank'])
      for (const probe of [null, 'disconnect', 'keep'])
        for (const edge of [null, 'silent', 'sounds']) {
          const d = draftOf(id, ['source', source], ['probe', probe], ['edge', edge]);
          total++;
          const got = gradeOctaveDraft(id, d);
          const complete = !!(source && probe && edge);
          const expected = { complete, source: source === 'coupler', probe: probe === 'disconnect', edge: edge === 'silent' };
          assert.deepEqual(got, { ...expected, passed: Object.values(expected).every(Boolean) });
          winners += Number(got.passed);
          assert.ok(Object.isFrozen(d) && Object.isFrozen(got));
        }
    assert.equal(total, 27);
    assert.equal(winners, 1);
  }
});

test('truthful omissions distinguish missing pipe address from intentional link interruption', () => {
  for (const [id, o] of Object.entries(oracle)) {
    for (const [source, probe, mode] of [
      ['coupler', 'keep', 'mix'], ['rank', 'keep', 'mix'],
      ['coupler', 'keep', 'probe'], ['rank', 'keep', 'probe'],
      ['coupler', 'disconnect', 'probe'], ['rank', 'disconnect', 'probe'],
    ]) {
      const p = pluck(id, source, probe, mode);
      const linkDisconnected = source === 'coupler' && probe === 'disconnect' && mode === 'probe';
      const expected = keyIds.map((keyId, i) => ({
        keyId, route: source, rankId: source === 'rank' ? o.alternate : 's8',
        address: source === 'rank' ? o.native[i] : o.octave[i], midi: o.octave[i],
        reason: linkDisconnected ? 'disconnected' : i === 1 && source === 'coupler' ? 'out-of-range' : 'speaks',
      }));
      assert.equal(p.mode, mode);
      assert.equal(p.durationMs, o.duration);
      assert.deepEqual(p.witnesses, expected);
      const expectedEvents = expected.flatMap((extra, i) => {
        const make = (route, rankId, address, midi) => ({
          keyId: extra.keyId, route, rankId, address, midi, atMs: o.times[i][0], endMs: o.times[i][1],
          hz: 440 * 2 ** ((midi - 69) / 12), gain: .08, attackMs: 20, releaseMs: 30, wave: 'sine',
        });
        return [
          make('native', 's8', o.native[i], o.native[i]),
          ...(extra.reason === 'speaks' ? [make(source, extra.rankId, extra.address, extra.midi)] : []),
        ];
      });
      assert.deepEqual(p.events, expectedEvents, [id, source, probe, mode].join('/'));
      assert.ok(Object.isFrozen(p.events) && p.events.every(Object.isFrozen) && p.witnesses.every(Object.isFrozen));
    }
  }
});

test('edge answer classifies only the added octave; neither setting nor its answer changes native notes', () => {
  for (const [id, o] of Object.entries(oracle)) {
    const d = draftOf(id, ['source', 'rank'], ['probe', 'disconnect'], ['edge', 'sounds']);
    const ref = octaveAuditionPlan(id, emptyOctaveDraft(id), 'reference');
    assert.deepEqual(ref, octaveAuditionPlan(id, d, 'reference'));
    const p = octaveAuditionPlan(id, d, 'probe');
    assert.deepEqual(p, octaveAuditionPlan(id, updateOctaveDraft(id, d, 'edge', 'silent'), 'probe'));
    assert.deepEqual(ref.events.filter(e => e.route === 'native').map(e => e.midi), o.native);
    assert.deepEqual(p.events.filter(e => e.route === 'rank').map(e => e.midi), o.octave);
  }
});

test('48 kHz neutral PCM nulls inside but isolates the missing edge octave from sounding native 8′', () => {
  const rate = 48000, samplesPerMs = 48;
  const expectedPitch = (absoluteFrame, midi, start, end) => {
    const f = absoluteFrame - start * samplesPerMs;
    const n = (end - start) * samplesPerMs;
    if (f < 0 || f >= n) return 0;
    const envelope = f < 960 ? f / 960 : n - 1 - f < 1440 ? (n - 1 - f) / 1440 : 1;
    return Math.fround(.08 * envelope * Math.sin(880 * Math.PI * (2 ** ((midi - 69) / 12)) * f / rate));
  };
  for (const [id, o] of Object.entries(oracle)) {
    const ref = renderOrganCouplerSamples(octaveAuditionPlan(id, emptyOctaveDraft(id), 'reference'));
    const rank = renderOrganCouplerSamples(pluck(id, 'rank', 'keep', 'mix'));
    const off = renderOrganCouplerSamples(pluck(id, 'coupler', 'disconnect', 'probe'));
    const rankAfterDisconnect = renderOrganCouplerSamples(pluck(id, 'rank', 'disconnect', 'probe'));
    assert.equal(ref.length, o.duration * samplesPerMs);
    let error = 0, edgeDifferenceEnergy = 0, innerDifferenceEnergy = 0, nativeEnergy = 0;
    assert.deepEqual(rankAfterDisconnect, rank, 'pulling a link must not remove an independent octave rank');
    for (let f = 0; f < ref.length; f++) {
      const native = expectedPitch(f, o.native[0], ...o.times[0]) + expectedPitch(f, o.native[1], ...o.times[1]);
      const inner = expectedPitch(f, o.octave[0], ...o.times[0]);
      const distal = expectedPitch(f, o.octave[1], ...o.times[1]);
      error = Math.max(error, Math.abs(ref[f] - native - inner),
        Math.abs(rank[f] - native - inner - distal), Math.abs(off[f] - native));
      if (f < o.times[1][0] * samplesPerMs) {
        assert.equal(ref[f], rank[f], 'initial matching octave must null at every sample');
        innerDifferenceEnergy += (ref[f] - off[f]) ** 2;
      } else if (f < o.times[1][1] * samplesPerMs) {
        assert.equal(ref[f], off[f], 'the missing link path cannot double the native edge note');
        edgeDifferenceEnergy += (ref[f] - rank[f]) ** 2;
        nativeEnergy += ref[f] ** 2;
      }
    }
    assert.ok(error < 2e-8, id + ' PCM residual ' + error);
    assert.ok(edgeDifferenceEnergy > 20 && innerDifferenceEnergy > 20 && nativeEnergy > 20);
  }
});

test('incomplete, foreign and accessor-backed inputs never default to a valid plan', () => {
  const base = emptyOctaveDraft('guide');
  assert.equal(getOctaveStudy('toString'), null);
  assert.equal(emptyOctaveDraft('__proto__'), null);
  assert.equal(octaveAuditionPlan('guide', base), null);
  assert.equal(octaveAuditionPlan('guide', draftOf('guide', ['source', 'coupler']), 'probe'), null);
  assert.equal(octaveAuditionPlan('guide', base, 'nope'), null);
  assert.equal(updateOctaveDraft('guide', base, 'caseId', 'transfer'), null);
  assert.equal(updateOctaveDraft('guide', base, 'source', 'silent'), null);
  assert.equal(updateOctaveDraft('guide', base, 'probe', undefined), null);
  assert.equal(updateOctaveDraft('guide', base, 'source', null).source, null);
  assert.equal(gradeOctaveDraft('transfer', base), null);
  assert.equal(gradeOctaveDraft('guide', { ...base, extra: true }), null);
  const deceptive = { ...base, get source() { assert.fail('should not run accessors'); } };
  assert.equal(gradeOctaveDraft('guide', deceptive), null);
});
