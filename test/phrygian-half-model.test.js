import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PHRYGIAN_CASES, PHRYGIAN_OPTIONS, PHRYGIAN_SILENT_TAIL_MS,
  createPhrygianDraft, evaluatePhrygian, phrygianNoteName, phrygianPlan,
} from '../src/phrygian-half-model.js';
import { PHRYGIAN_RATE, renderPhrygianPCM } from '../src/phrygian-half-audio.js';

const witnesses = {
  guide: {
    tonic: 9, slot: 480, ending: 'a', continuing: 'b', foil: 'c',
    i: [45, 52, 57, 60], iv6: [41, 50, 57, 62], V: [40, 52, 56, 59], bvi: [41, 48, 53, 57],
  },
  transfer: {
    tonic: 4, slot: 560, ending: 'b', continuing: 'c', foil: 'a',
    i: [52, 59, 64, 67], iv6: [48, 57, 64, 69], V: [47, 59, 63, 66], bvi: [48, 55, 60, 64],
  },
};
const answer = w => ({
  [w.ending]: { bass: 'semitone', chord: 'iv6', boundary: 'end' },
  [w.continuing]: { bass: 'semitone', chord: 'iv6', boundary: 'continues' },
  [w.foil]: { bass: 'semitone', chord: 'bvi', boundary: 'end' },
});
const byId = (data, id) => data.routes.find(row => row.id === id);
const byRow = (result, id) => result.rows.find(row => row.id === id);
const draftOf = (id, write) => {
  const draft = answer(witnesses[id]);
  write(draft);
  return draft;
};

test('authored routes put equal dominant arrivals and bass pairs in contrasting score contexts', () => {
  for (const data of PHRYGIAN_CASES) {
    const w = witnesses[data.id];
    assert.equal(data.tonic, w.tonic);
    assert.equal(data.slotMs, w.slot);
    assert.deepEqual(byId(data, w.ending).chords, [w.i, w.iv6, w.V, null]);
    assert.deepEqual(byId(data, w.continuing).chords, [w.i, w.iv6, w.V, w.i]);
    assert.deepEqual(byId(data, w.foil).chords, [w.i, w.bvi, w.V, null]);
    assert.deepEqual([w.ending, w.continuing, w.foil].map(id => byId(data, id).phraseEndAfterSlot), [2, 3, 2]);
    for (const route of data.routes) {
      const [i, p, v] = route.chords;
      assert.equal(i[0] % 12, w.tonic);
      assert.equal((p[0] - w.tonic + 120) % 12, 8);
      assert.equal((v[0] - w.tonic + 120) % 12, 7);
      assert.equal(v[0] - p[0], -1);
      for (const notes of route.chords.filter(Boolean)) {
        assert.ok(notes.every((n, i) => i === 0 || n > notes[i - 1]));
        assert.ok(Object.isFrozen(notes));
      }
    }
  }
  assert.equal(phrygianNoteName('guide', 41), 'F2');
  assert.equal(phrygianNoteName('guide', 56), 'G♯3');
  assert.equal(phrygianNoteName('transfer', 48), 'C3');
  assert.equal(phrygianNoteName('transfer', 63), 'D♯4');
});

test('equal bass never identifies the phrase end or penultimate chord by itself', () => {
  for (const [id, w] of Object.entries(witnesses)) {
    const score = evaluatePhrygian(id, answer(w));
    assert.equal(score.complete, true);
    assert.equal(score.passed, true);
    assert.equal(byRow(score, w.ending).classification, 'phrygian');
    assert.equal(byRow(score, w.foil).classification, 'ordinary');
    assert.equal(byRow(score, w.continuing).classification, 'continuous');

    const cases = [
      [w.ending, 'bass', 'whole'],
      [w.foil, 'chord', 'iv6'],
      [w.continuing, 'boundary', 'end'],
    ];
    for (const [route, field, value] of cases) {
      const result = evaluatePhrygian(id, draftOf(id, draft => { draft[route][field] = value; }));
      const row = byRow(result, route);
      assert.equal(result.complete, true);
      assert.equal(result.passed, false);
      assert.equal(row.passed, false);
      for (const key of ['bass', 'chord', 'boundary']) assert.equal(row[key], key !== field);
      assert.ok(result.rows.filter(candidate => candidate !== row).every(candidate => candidate.passed));
    }
  }
});

test('blank or invalid drafts never count as a complete attempt', () => {
  const blank = createPhrygianDraft(), another = createPhrygianDraft();
  assert.notStrictEqual(blank, another);
  assert.notStrictEqual(blank.a, blank.b);
  assert.deepEqual(blank, { a: { bass: '', chord: '', boundary: '' }, b: { bass: '', chord: '', boundary: '' },
    c: { bass: '', chord: '', boundary: '' } });
  for (const id of Object.keys(witnesses)) {
    assert.equal(evaluatePhrygian(id, blank).complete, false);
    const result = evaluatePhrygian(id, draftOf(id, d => { d.b.boundary = 'not-an-option'; }));
    assert.equal(result.complete, false);
    assert.equal(result.passed, false);
    assert.equal(byRow(result, 'b').complete, false);
    assert.equal(byRow(result, 'b').boundary, false);
  }
  assert.throws(() => evaluatePhrygian('another-case', {}), /Unknown/);
  assert.throws(() => phrygianPlan('guide', 'x'), /Unknown/);
  assert.throws(() => phrygianPlan('guide', 'a', { lane: 'only-wrong' }), /Unknown/);
});

test('the 5,832 fully filled alternatives per case have one passing draft', () => {
  const possible = PHRYGIAN_OPTIONS.bass.flatMap(({ id: bass }) =>
    PHRYGIAN_OPTIONS.chord.flatMap(({ id: chord }) =>
      PHRYGIAN_OPTIONS.boundary.map(({ id: boundary }) => ({ bass, chord, boundary }))));
  assert.equal(possible.length, 18);
  for (const [id, w] of Object.entries(witnesses)) {
    let attempted = 0;
    const accepted = [];
    for (const a of possible) for (const b of possible) for (const c of possible) {
      const draft = { a, b, c };
      const result = evaluatePhrygian(id, draft);
      assert.equal(result.complete, true);
      attempted++;
      if (result.passed) accepted.push(draft);
    }
    assert.equal(attempted, 5832);
    assert.deepEqual(accepted, [answer(w)]);
  }
});

test('the listening plan schedules actual MIDI notes and no note in the authored rest', () => {
  assert.equal(PHRYGIAN_RATE, 48_000);
  assert.equal(PHRYGIAN_SILENT_TAIL_MS, 24);
  for (const [id, w] of Object.entries(witnesses)) {
    for (const route of ['a', 'b', 'c']) {
      const expected = [
        w.i, route === w.foil ? w.bvi : w.iv6, w.V, route === w.continuing ? w.i : null,
      ];
      for (const lane of ['mix', 'bass']) {
        const plan = phrygianPlan(id, route, { lane });
        assert.equal(plan.durationMs, w.slot * 4);
        for (let slot = 0; slot < 4; slot++) {
          const due = expected[slot]?.slice(0, lane === 'mix' ? 4 : 1) ?? [];
          const slice = plan.events.filter(event => event.atMs === slot * w.slot);
          assert.deepEqual(slice.map(({ midi }) => midi), due);
          assert.deepEqual(slice.map(({ voice }) => voice), due.map((_, i) => i));
          assert.ok(slice.every(note => note.lengthMs === w.slot - 24));
        }
        assert.equal(plan.events.length, (route === w.continuing ? 4 : 3) * (lane === 'mix' ? 4 : 1));
      }
    }
  }
});

test('exact PCM holds the shared first three slots, keeps paired bass identical and preserves the final rest', () => {
  for (const [id, w] of Object.entries(witnesses)) {
    const mix = Object.fromEntries(['a', 'b', 'c'].map(route => [
      route, renderPhrygianPCM(phrygianPlan(id, route)),
    ]));
    const bass = Object.fromEntries(['a', 'b', 'c'].map(route => [
      route, renderPhrygianPCM(phrygianPlan(id, route, { lane: 'bass' })),
    ]));
    const span = 48 * w.slot;
    assert.deepEqual(mix[w.ending].subarray(0, 3 * span), mix[w.continuing].subarray(0, 3 * span));
    assert.deepEqual(mix[w.ending].subarray(0, span), mix[w.foil].subarray(0, span));
    assert.deepEqual(mix[w.ending].subarray(2 * span), mix[w.foil].subarray(2 * span));
    assert.notDeepEqual(mix[w.ending].subarray(span, 2 * span), mix[w.foil].subarray(span, 2 * span));
    assert.deepEqual(bass[w.ending], bass[w.foil]);
    assert.deepEqual(bass[w.ending].subarray(0, 3 * span), bass[w.continuing].subarray(0, 3 * span));
    assert.ok(mix[w.ending].subarray(3 * span).every(x => x === 0));
    assert.ok(mix[w.foil].subarray(3 * span).every(x => x === 0));
    assert.ok(mix[w.continuing].subarray(3 * span).some(x => Math.abs(x) > .01));
    for (const values of Object.values(mix)) {
      assert.equal(values.length, 4 * span);
      assert.ok(values.every(x => Number.isFinite(x) && Math.abs(x) < 1));
      for (let slot = 1; slot <= 4; slot++) {
        assert.ok(values.subarray(slot * span - 24 * 48, slot * span).every(x => x === 0));
      }
    }
  }
});
