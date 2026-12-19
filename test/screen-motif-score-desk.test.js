import assert from 'node:assert/strict';
import test from 'node:test';
import { auditionPlan, emptyDraft, update } from '../src/screen-motif-model.js';
import { screenMotifScoreDesk } from '../src/screen-motif-score-desk.js';

function author(study, changes, draft = emptyDraft(study)) {
  return changes.reduce((prior, change) => update(study, prior, change), draft);
}

function rows(desk) {
  return desk.notes.map(({ id, midi, relativeOnsetTick, durationTicks, startTick, endTick }) =>
    [id, midi, relativeOnsetTick, durationTicks, startTick, endTick]);
}

test('blank score masks every unwritten MIDI and start while preserving the original relative slots', () => {
  const a = screenMotifScoreDesk('guide', emptyDraft('guide'), 'a');
  const b = screenMotifScoreDesk('transfer', emptyDraft('transfer'), 'b');
  assert.deepEqual([a.title, a.tickMs, a.durationTicks, a.ticksPerBeat, a.startTick], ['雨夜站台', 180, 16, 2, null]);
  assert.deepEqual([b.title, b.tickMs, b.durationTicks, b.ticksPerBeat, b.startTick], ['旧电梯间', 155, 16, 2, null]);
  assert.deepEqual(rows(a), [
    ['a-0', null, 0, 1, null, null], ['a-1', null, 2, 1, null, null],
    ['a-2', null, 4, 1, null, null], ['a-3', null, 8, 2, null, null],
  ]);
  assert.deepEqual(rows(b), [
    ['b-0', null, 0, 1, null, null], ['b-1', null, 2, 1, null, null],
    ['b-2', null, 6, 1, null, null], ['b-3', null, 8, 2, null, null],
  ]);
  assert.deepEqual(a.window, { id: 'handoff', label: '信封交接', startTick: 10, endTick: 12 });
  assert.deepEqual(b.window, { id: 'open', label: '层门打开', startTick: 10, endTick: 12 });
  assert.deepEqual(a.midiRange, { min: 45, max: 84 });
});

test('authored pitches, unplaced entrance, and empty timed pitch slots remain separate', () => {
  const draft = author('transfer', [
    { scene: 'a', type: 'pitch', index: 2, value: 84 },
    { scene: 'b', type: 'pitch', index: 0, value: 60 },
  ]);
  assert.deepEqual(rows(screenMotifScoreDesk('transfer', draft, 'a'))[2], ['a-2', 84, 6, 1, null, null]);
  const timed = author('transfer', [{ scene: 'a', type: 'start', value: 0 }], draft);
  assert.equal(screenMotifScoreDesk('transfer', timed, 'a').startTick, 0);
  assert.deepEqual(rows(screenMotifScoreDesk('transfer', timed, 'a')), [
    ['a-0', null, 0, 1, 0, 1], ['a-1', null, 2, 1, 2, 3],
    ['a-2', 84, 6, 1, 6, 7], ['a-3', null, 8, 2, 8, 10],
  ]);
  assert.deepEqual(rows(screenMotifScoreDesk('transfer', timed, 'b'))[0], ['b-0', 60, 0, 1, null, null]);
  assert.equal(auditionPlan('transfer', timed, 'a').events.length, 0);
  const erased = author('transfer', [{ scene: 'a', type: 'start', value: null }], timed);
  assert.deepEqual(screenMotifScoreDesk('transfer', erased, 'a'), screenMotifScoreDesk('transfer', draft, 'a'));
});

test('an early attack is not rewritten to the cue despite its release crossing the window', () => {
  const examples = [
    ['guide', 1, 'handoff', 10, 12, 9, 11],
    ['transfer', 4, 'connect', 13, 15, 12, 14],
  ];
  for (const [study, start, windowId, windowStart, windowEnd, attack, release] of examples) {
    const draft = author(study, [
      { scene: 'a', type: 'start', value: start },
      { scene: 'a', type: 'pitch', index: 3, value: 57 },
      { scene: 'a', type: 'instrument', value: 'wood' },
    ]);
    const { window, notes } = screenMotifScoreDesk(study, draft, 'a');
    const actual = notes[3];
    assert.deepEqual([window.id, window.startTick, window.endTick], [windowId, windowStart, windowEnd]);
    assert.deepEqual([actual.id, actual.midi, actual.startTick, actual.endTick], ['a-3', 57, attack, release]);
    assert.ok(actual.startTick < window.startTick && actual.endTick > window.startTick && actual.endTick < window.endTick);
  }
});

test('all written scene events share exact identity and tick boundaries with the current synthetic plan', () => {
  const drafts = [
    ['guide', 2, [55,58,61,57], 5, [67,70,72,69]],
    ['transfer', 5, [55,53,56,52], 3, [69,67,70,66]],
  ];
  for (const [study, startA, pitchesA, startB, pitchesB] of drafts) {
    const changes = [
      { scene: 'a', type: 'start', value: startA }, { scene: 'a', type: 'instrument', value: 'wood' },
      { scene: 'b', type: 'start', value: startB }, { scene: 'b', type: 'instrument', value: 'glass' },
      ...pitchesA.map((value, index) => ({ scene: 'a', type: 'pitch', index, value })),
      ...pitchesB.map((value, index) => ({ scene: 'b', type: 'pitch', index, value })),
    ];
    const draft = author(study, changes);
    const plan = auditionPlan(study, draft, 'both');
    for (const scene of ['a','b']) {
      const desk = screenMotifScoreDesk(study, draft, scene);
      const shot = plan.scenes.find(({ id }) => scene === id);
      const expected = plan.events.filter((event) => event.scene === scene);
      assert.equal(expected.length, 4);
      desk.notes.forEach((note, index) => {
        const { id, midi, startTick, endTick } = note;
        const event = expected[index];
        assert.deepEqual([id, midi, startTick, endTick], [event.id, event.midi, event.startTick, event.endTick]);
        assert.deepEqual([shot.baseMs + startTick * desk.tickMs, shot.baseMs + endTick * desk.tickMs],
          [event.atMs, event.endMs]);
      });
    }
  }
});

test('projection never supplies scoring, derived solutions, instrument, or playback evidence and detaches mutable input', () => {
  const draft = structuredClone(emptyDraft('transfer'));
  draft.b.pitches[3] = 72;
  const projection = screenMotifScoreDesk('transfer', draft, 'b');
  draft.b.pitches[3] = 71;
  assert.equal(projection.notes[3].midi, 72);
  assert.ok(Object.isFrozen(projection) && Object.isFrozen(projection.notes) && Object.isFrozen(projection.notes[3]));
  assert.ok(Object.isFrozen(projection.window) && Object.isFrozen(projection.midiRange));
  assert.throws(() => { projection.notes[3].startTick = 2; }, TypeError);
  assert.deepEqual(Object.keys(projection).sort(), [
    'durationTicks','midiRange','notes','scene','startTick','study','tickMs','ticksPerBeat','title','window',
  ]);
  assert.deepEqual(Object.keys(projection.notes[3]).sort(), [
    'durationTicks','endTick','id','index','midi','relativeOnsetTick','startTick',
  ]);
});

test('invalid study, scene, pitches, case entrance or draft shapes fail closed', () => {
  const guide = emptyDraft('guide');
  assert.equal(screenMotifScoreDesk('toString', guide, 'a'), null);
  assert.equal(screenMotifScoreDesk('guide', guide, 'both'), null);
  for (const invalid of [
    null,
    { ...guide, later: true },
    { ...guide, a: { ...guide.a, start: 7 } },
    { ...guide, a: { ...guide.a, pitches: [86, null, null, null] } },
    { ...guide, a: { ...guide.a, pitches: Array(4) } },
  ]) assert.equal(screenMotifScoreDesk('guide', invalid, 'b'), null);
});
