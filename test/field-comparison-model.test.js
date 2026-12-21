import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FIELD_COMPARISON_CASES, createFieldComparisonDraft, gradeFieldComparison, renderFieldRecord,
} from '../src/field-comparison-model.js';

const IDS = {
  guide: ['g-a', 'g-b', 'g-c', 'g-d'],
  transfer: ['t-a', 't-b', 't-c', 't-d'],
};
const MATCHED = {
  guide: ['g-a:g-b', 'g-c:g-d'],
  transfer: ['t-a:t-c', 't-b:t-d'],
};

test('both virtual sessions fully cross performer and room while keeping the other metadata fixed', () => {
  for (const [id, item] of Object.entries(FIELD_COMPARISON_CASES)) {
    assert.equal(item.id, id);
    assert.deepEqual(item.records.map(record => record.id), IDS[id]);
    const [a, b, c, d] = item.records;
    assert.equal(a.performer, b.performer);
    assert.equal(c.performer, d.performer);
    assert.notEqual(a.performer, c.performer);
    assert.equal(a.room, c.room);
    assert.equal(b.room, d.room);
    assert.notEqual(a.room, b.room);
    for (const key of ['phrase', 'session', 'recorder']) {
      assert.ok(item[key].length);
      assert.ok(item.records.every(record => record[key] === item[key]));
    }
    assert.ok(Object.isFrozen(item) && Object.isFrozen(item.records));
    for (const record of item.records) {
      assert.ok(Object.isFrozen(record) && Object.isFrozen(record.events));
      record.events.forEach((event, index) => {
        assert.ok(Object.isFrozen(event));
        assert.equal(event.midi, a.events[index].midi);
        assert.equal(event.durationMs, a.events[index].durationMs);
        assert.equal(event.gain, a.events[index].gain);
        assert.ok(event.onsetMs + event.durationMs <= (record.events[index + 1]?.onsetMs ?? item.durationMs));
      });
    }
  }
});

test('the local claim is supported in each matched comparison and remains only descriptive', () => {
  for (const [id, index, difference, distractionIndex] of [
    ['guide', 2, 40, 1],
    ['transfer', 1, 55, 2],
  ]) {
    const item = FIELD_COMPARISON_CASES[id];
    const values = pairs => pairs.map(pair => pair.split(':').map(recordId => item.records.find(record => record.id === recordId)));
    const pairs = values(MATCHED[id]);
    const draft = {pairs: pairs.map(pair => pair.map(record => record.id)), claim: 'local'};
    for (const [first, second] of pairs) {
      assert.equal(second.events[index].onsetMs - first.events[index].onsetMs, difference);
      assert.equal(second.events[distractionIndex].onsetMs, first.events[distractionIndex].onsetMs);
    }
    const diagonal = [item.records[0], item.records[3]];
    assert.equal(diagonal[1].events[index].onsetMs - diagonal[0].events[index].onsetMs, difference);
    assert.notEqual(diagonal[1].events[distractionIndex].onsetMs, diagonal[0].events[distractionIndex].onsetMs);
    assert.equal(gradeFieldComparison(id, {...draft, pairs: [diagonal.map(record => record.id), draft.pairs[1]]}).pairs[0], false);
    for (const claim of ['causal', 'generalized', null]) {
      assert.deepEqual(gradeFieldComparison(id, {...draft, claim}), {
        pairs: [true, true], disjoint: true, comparison: true, claim: false, passed: false,
      });
    }
  }
});

test('exhaustive independent grading of both unordered slots, repeated rows, malformed IDs and scope', () => {
  let count = 0;
  for (const [id, ids] of Object.entries(IDS)) {
    const choices = [...ids, null, 'unknown'];
    const claims = ['local', 'causal', 'generalized', null, 'unknown'];
    let accepted = 0;
    for (const a of choices) for (const b of choices) for (const c of choices) for (const d of choices) {
      const left = MATCHED[id].includes([a, b].sort().join(':'));
      const right = MATCHED[id].includes([c, d].sort().join(':'));
      const disjoint = [a, b, c, d].every(id => ids.includes(id)) && new Set([a, b, c, d]).size === 4;
      const comparison = left && right && disjoint;
      for (const claim of claims) {
        const draft = {pairs: [[a, b], [c, d]], claim};
        const result = gradeFieldComparison(id, draft);
        assert.deepEqual(result, {
          pairs: [left, right], disjoint, comparison, claim: claim === 'local', passed: comparison && claim === 'local',
        });
        accepted += Number(result.passed);
        count++;
      }
    }
    assert.equal(accepted, 8);
  }
  assert.equal(count, 12960);
});

test('blank drafts are independent and incomplete or invalid cases cannot complete', () => {
  const blank = createFieldComparisonDraft();
  const second = createFieldComparisonDraft();
  blank.pairs[0][0] = 'g-a';
  assert.deepEqual(second, {pairs: [[null, null], [null, null]], claim: null});
  const accepted = {pairs: [['g-a', 'g-b'], ['g-c', 'g-d']], claim: 'local'};
  for (const id of ['constructor', '__proto__', 'transfer', null, {}]) {
    assert.equal(gradeFieldComparison(id, accepted).passed, false);
  }
  for (const draft of [
    null, undefined, {},
    {pairs: [...accepted.pairs, accepted.pairs[0]], claim: 'local'},
    {pairs: [[...accepted.pairs[0], 'g-c'], accepted.pairs[1]], claim: 'local'},
    {pairs: [{0: 'g-a', 1: 'g-b', length: 2}, accepted.pairs[1]], claim: 'local'},
    {pairs: [...accepted.pairs], claim: true},
  ]) {
    assert.equal(gradeFieldComparison('guide', draft).passed, false);
  }
  assert.throws(() => renderFieldRecord({}, 'constructor', 'g-a'), RangeError);
  assert.throws(() => renderFieldRecord({}, 'guide', 't-a'), RangeError);
});

function fakeContext(sampleRate) {
  return {
    sampleRate,
    createBuffer(channels, length, rate) {
      assert.equal(channels, 1);
      assert.equal(rate, sampleRate);
      const data = new Float32Array(length);
      return {data, getChannelData(channel) { assert.equal(channel, 0); return data; }};
    },
  };
}

test('all mono previews at 44.1 and 48 kHz match an independent time-domain oracle and silent gaps', () => {
  let compared = 0;
  for (const sampleRate of [44100, 48000]) {
    for (const item of Object.values(FIELD_COMPARISON_CASES)) {
      for (const record of item.records) {
        const {data} = renderFieldRecord(fakeContext(sampleRate), item.id, record.id);
        assert.equal(data.length, Math.round(item.durationMs * sampleRate / 1000));
        for (let frame = 0; frame < data.length; frame++) {
          let expected = 0;
          for (const {onsetMs, durationMs, midi, gain} of record.events) {
            const start = Math.round(onsetMs * sampleRate / 1000);
            const length = Math.round(durationMs * sampleRate / 1000);
            if (frame < start || frame >= start + length) continue;
            const phaseFrames = frame - start;
            const phaseSeconds = phaseFrames / sampleRate;
            const a = Math.round(.008 * sampleRate);
            const r = Math.round(.018 * sampleRate);
            const remaining = length - 1 - phaseFrames;
            const scale = phaseFrames < a ? phaseFrames / a : remaining < r ? remaining / r : 1;
            const hz = 440 * 2 ** ((midi - 69) / 12);
            expected += Math.sin(2 * Math.PI * hz * phaseSeconds) * scale * gain;
          }
          if (expected === 0) assert.ok(data[frame] === 0);
          else assert.ok(Math.abs(data[frame] - expected) < 1e-8, 'waveform differs at frame ' + frame);
          compared++;
        }
      }
    }
  }
  assert.equal(compared, 847320);
});
