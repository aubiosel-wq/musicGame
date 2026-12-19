import test from 'node:test';
import assert from 'node:assert/strict';
import { auditionPlan, emptyDraft, getStudy, grade, update } from '../src/screen-motif-model.js';

const G = {
  a: { pitches: [55, 58, 60, 57], start: 2, instrument: 'wood' },
  b: { pitches: [66, 69, 71, 68], start: 4, instrument: 'bow' },
};
const T = {
  a: { pitches: [55, 53, 56, 52], start: 5, instrument: 'felt' },
  b: { pitches: [69, 67, 70, 66], start: 2, instrument: 'glass' },
};
const edit = (id, draft, scene, type, value, index) => update(id, draft, { scene, type, index, value });
const build = (id, take) => ['a', 'b'].reduce((draft, scene) => {
  const slot = take[scene];
  let next = edit(id, draft, scene, 'start', slot.start);
  next = edit(id, next, scene, 'instrument', slot.instrument);
  return slot.pitches.reduce((before, midi, i) => edit(id, before, scene, 'pitch', midi, i), next);
}, emptyDraft(id));
const writePitches = (id, draft, scene, values) =>
  values.reduce((current, midi, i) => edit(id, current, scene, 'pitch', midi, i), draft);
const sceneEdits = (id, draft, values) => values.reduce((state, [scene, type, value]) => edit(id, state, scene, type, value), draft);

test('public commissioning data names four different original shots, whole fitting grids and explicit half-open visual anchors', () => {
  const authored = [
    ['guide', [[180, 16, 53, 69, 'handoff', 10, 12], [260, 18, 60, 79, 'drawer', 12, 14]]],
    ['transfer', [[220, 18, 48, 67, 'connect', 13, 15], [155, 16, 60, 81, 'open', 10, 12]]],
  ];
  const labels = new Set();
  for (const [id, rows] of authored) {
    const study = getStudy(id);
    assert.deepEqual(study.midi, { min: 45, max: 84 });
    assert.deepEqual(study.scenes.map(({ id: shot }) => shot), ['a', 'b']);
    assert.equal(study.motif.ticksPerBeat, 2);
    for (const [i, scene] of study.scenes.entries()) {
      labels.add(scene.label);
      const cue = scene.anchors.find(({ id }) => id === scene.cueAnchorId);
      assert.deepEqual([scene.tickMs, scene.tickCount, scene.range.min, scene.range.max,
        cue.id, cue.startTick, cue.endTick], rows[i]);
      assert.deepEqual(scene.startSlots, Array.from({ length: scene.tickCount - 9 }, (_, n) => n));
      assert.equal(scene.durationMs, scene.tickMs * scene.tickCount);
      assert.equal(Object.isFrozen(scene.anchors[0]), true);
      assert.equal(Object.hasOwn(scene, 'validStarts'), false);
    }
  }
  assert.equal(labels.size, 4);
  assert.deepEqual(getStudy('guide').motif.onsetTicks, [0, 2, 4, 8]);
  assert.deepEqual(getStudy('transfer').motif.onsetTicks, [0, 2, 6, 8]);
});

test('guide and fresh transfer accept several genuine transpositions, starts and orchestrations', () => {
  const alternatives = [
    ['guide', G, {
      a: { pitches: [54, 57, 59, 56], start: 3, instrument: 'felt' },
      b: { pitches: [69, 72, 74, 71], start: 5, instrument: 'glass' },
    }, [3, 2, -3]],
    ['transfer', T, {
      a: { pitches: [61, 59, 62, 58], start: 6, instrument: 'bow' },
      b: { pitches: [73, 71, 74, 70], start: 3, instrument: 'felt' },
    }, [-2, 3, -4]],
  ];
  for (const [id, first, second, expected] of alternatives) for (const take of [first, second]) {
    const score = grade(id, build(id, take));
    assert.equal(score.passed, true);
    assert.equal(score.complete, true);
    assert.equal(score.contrast, true);
    assert.equal(score.transpositionContrast, true);
    for (const scene of ['a', 'b']) {
      assert.deepEqual(score.scenes[scene].intervals, expected);
      assert.ok(score.scenes[scene].identity && score.scenes[scene].timing &&
        score.scenes[scene].range && score.scenes[scene].palette);
    }
  }
});

test('matching contour is not exact motif identity, even with correct disclosed cue placement', () => {
  const guide = build('guide', G);
  const changed = writePitches('guide', guide, 'a', [55, 58, 61, 57]);
  const score = grade('guide', changed);
  assert.deepEqual(score.scenes.a.intervals, [3, 3, -4]);
  assert.deepEqual(score.scenes.a.intervals.map(Math.sign), [1, 1, -1]);
  assert.equal(score.scenes.a.identity, false);
  assert.ok(score.scenes.a.timing && score.scenes.a.range && score.scenes.a.palette);
  assert.equal(score.scenes.b.identity, true);
  assert.equal(score.passed, false);
  assert.deepEqual(auditionPlan('guide', changed, 'a').events.map(({ midi }) => midi), [55, 58, 61, 57]);
});

test('only the audible final attack anchors the cue; overlap at release and a near start swap do not pass', () => {
  const guide = build('guide', G);
  const early = edit('guide', guide, 'a', 'start', 1);
  const earlyPlan = auditionPlan('guide', early, 'a');
  const written = earlyPlan.events.at(-1);
  assert.deepEqual([written.startTick, written.endTick, written.atMs, written.endMs], [9, 11, 1620, 1980]);
  const publicWindow = earlyPlan.scenes[0].anchors.find(({ id }) => id === 'handoff');
  assert.deepEqual([publicWindow.startMs, publicWindow.endMs], [1800, 2160]);
  assert.ok(written.endMs > publicWindow.startMs && written.endMs < publicWindow.endMs);
  assert.equal(grade('guide', early).scenes.a.identity, true);
  assert.equal(grade('guide', early).scenes.a.timing, false);
  assert.equal(grade('guide', edit('guide', guide, 'a', 'start', 4)).scenes.a.timing, false, 'exclusive right edge');
  const nearLateInside = edit('guide', guide, 'a', 'start', 3);
  assert.equal(grade('guide', nearLateInside).scenes.a.timing, true);
  assert.equal(auditionPlan('guide', nearLateInside, 'a').events.at(-1).endTick, 13, 'allowed to ring after the cue');
  const swapped = sceneEdits('guide', guide, [['a', 'start', 4], ['b', 'start', 2]]);
  const score = grade('guide', swapped);
  assert.deepEqual([score.scenes.a.finalOnsetTick, score.scenes.b.finalOnsetTick], [12, 10]);
  assert.equal(score.scenes.a.timing, false);
  assert.equal(score.scenes.b.timing, false);
  assert.ok(score.scenes.a.identity && score.scenes.b.identity);
  assert.equal(score.passed, false);
});

test('register, scene palette, timbre contrast and real transposition contrast are separate constraints', () => {
  const guide = build('guide', G);
  const outOfRange = grade('guide', writePitches('guide', guide, 'a', [65, 68, 70, 67]));
  assert.equal(outOfRange.scenes.a.range, false);
  assert.ok(outOfRange.scenes.a.identity && outOfRange.scenes.a.timing && outOfRange.scenes.a.palette);
  assert.ok(outOfRange.contrast && outOfRange.transpositionContrast);
  const wrongInstrument = edit('guide', guide, 'a', 'instrument', 'glass');
  assert.equal(grade('guide', wrongInstrument).scenes.a.palette, false);
  assert.ok(auditionPlan('guide', wrongInstrument, 'a').events.every((event) => event.instrument === 'glass'));
  const sameInstrument = grade('guide', sceneEdits('guide', guide, [['a', 'instrument', 'felt'], ['b', 'instrument', 'felt']]));
  assert.ok(sameInstrument.scenes.a.palette && sameInstrument.scenes.b.palette);
  assert.equal(sameInstrument.contrast, false);
  assert.equal(sameInstrument.transpositionContrast, true);
  assert.equal(sameInstrument.passed, false);

  for (const [id, take, equalVector] of [
    ['guide', G, [60, 63, 65, 62]], ['transfer', T, [64, 62, 65, 61]],
  ]) {
    const equal = ['a', 'b'].reduce((draft, scene) => writePitches(id, draft, scene, equalVector), build(id, take));
    const gradeEqual = grade(id, equal);
    assert.equal(gradeEqual.transpositionContrast, false);
    assert.ok(gradeEqual.contrast);
    assert.ok(Object.values(gradeEqual.scenes).every((scene) => scene.identity && scene.timing && scene.range && scene.palette));
    assert.equal(gradeEqual.passed, false);
  }
});

test('joint playback anchors and absolute audio schedules derive from the same two local clocks', () => {
  for (const [id, take, seconds, secondBase, starts, gates, targets] of [
    ['guide', G, 7980, 3300, [360, 720, 1080, 1800, 4340, 4860, 5380, 6420],
      [180, 180, 180, 360, 260, 260, 260, 520], [[1800, 2160], [6420, 6940]]],
    ['transfer', T, 6860, 4380, [1100, 1540, 2420, 2860, 4690, 5000, 5620, 5930],
      [220, 220, 220, 440, 155, 155, 155, 310], [[2860, 3300], [5930, 6240]]],
  ]) {
    const draft = build(id, take);
    const joint = auditionPlan(id, draft, 'both');
    assert.equal(joint.durationMs, seconds);
    assert.deepEqual(joint.scenes.map(({ baseMs }) => baseMs), [0, secondBase]);
    assert.equal(joint.scenes[0].endMs + 420, joint.scenes[1].baseMs);
    assert.deepEqual(joint.events.map((e) => e.atMs), starts);
    assert.deepEqual(joint.events.map((e) => e.durationMs), gates);
    assert.deepEqual(joint.events.map((e) => e.midi), [...take.a.pitches, ...take.b.pitches]);
    assert.deepEqual(joint.events.map((e) => e.instrument), Array(4).fill(take.a.instrument).concat(Array(4).fill(take.b.instrument)));
    assert.ok(joint.events.every((e) => e.endMs === e.atMs + e.durationMs));
    for (const [i, scene] of joint.scenes.entries()) {
      const anchor = scene.anchors.find((a) => a.id === scene.cueAnchorId);
      const note = joint.events.find((e) => e.scene === scene.id && e.index === 3);
      assert.deepEqual([anchor.startMs, anchor.endMs], targets[i]);
      assert.equal(note.atMs, anchor.startMs);
      assert.equal(grade(id, draft).scenes[scene.id].finalOnsetTick, note.startTick);
      assert.equal(Object.isFrozen(note), true);
    }
    const soloB = auditionPlan(id, draft, 'b');
    assert.equal(soloB.scenes[0].baseMs, 0);
    assert.deepEqual(soloB.events.map((e) => e.atMs), starts.slice(4).map((n) => n - secondBase));
  }
});

test('reference is fixed and separately audible; blank drafts cannot earn cue or complete', () => {
  const ref = auditionPlan('transfer', null, 'reference');
  assert.deepEqual(ref.events.map((e) => e.midi), [67, 65, 68, 64]);
  assert.deepEqual(ref.events.map((e) => e.atMs), [0, 400, 1200, 1600]);
  assert.ok(ref.events.every((e) => e.instrument === 'felt' && e.scene === 'reference'));
  assert.equal(ref.durationMs, 2000);
  assert.deepEqual(ref.scenes, []);
  const empty = emptyDraft('transfer');
  assert.equal(grade('transfer', empty).passed, false);
  assert.equal(grade('transfer', empty).complete, false);
  assert.equal(auditionPlan('transfer', empty, 'both').events.length, 0);
  assert.equal(auditionPlan('transfer', empty, 'both').scenes.length, 2);
  const missingFinal = edit('transfer', build('transfer', T), 'a', 'pitch', null, 3);
  const scene = grade('transfer', missingFinal).scenes.a;
  assert.equal(scene.plannedFinalTick, 13);
  assert.equal(scene.finalOnsetTick, null);
  assert.equal(scene.timing, false);
  assert.equal(scene.complete, false);
  assert.equal(auditionPlan('transfer', missingFinal, 'both').events.length, 7);
  assert.deepEqual(auditionPlan('transfer', missingFinal, 'reference'), ref);
  const noTimbre = edit('transfer', build('transfer', T), 'a', 'instrument', null);
  assert.equal(auditionPlan('transfer', noTimbre, 'a').events.length, 0);
  assert.equal(grade('transfer', noTimbre).scenes.a.timing, false);
});

test('all edits are strictly bounded, non-mutating, and keep invalid state out of grading and playback', () => {
  const blank = emptyDraft('guide');
  for (const action of [
    { scene: 'x', type: 'pitch', index: 0, value: 60 },
    { scene: 'a', type: 'pitch', index: -1, value: 60 },
    { scene: 'a', type: 'pitch', index: 0, value: 44 },
    { scene: 'a', type: 'pitch', index: 0, value: 85 },
    { scene: 'a', type: 'pitch', index: 0, value: 60.2 },
    { scene: 'a', type: 'pitch', index: '0', value: 60 },
    { scene: 'a', type: 'start', value: 7 }, { scene: 'a', type: 'start', value: '1' },
    { scene: 'a', type: 'instrument', value: 'untagged' },
  ]) assert.equal(update('guide', blank, action), blank);
  assert.equal(getStudy('constructor'), null);
  assert.equal(emptyDraft('invalid'), null);
  const external = structuredClone(blank);
  const next = edit('guide', external, 'a', 'pitch', 84, 3);
  assert.equal(external.a.pitches[3], null);
  assert.equal(Object.isFrozen(external.a.pitches), false);
  assert.equal(Object.isFrozen(next.a.pitches), true);
  assert.equal(next.a.pitches[3], 84);
  const sparse = structuredClone(blank);
  delete sparse.a.pitches[2];
  assert.equal(grade('guide', sparse), null);
  assert.equal(auditionPlan('guide', sparse, 'both'), null);
  assert.equal(auditionPlan('guide', next, 'unverified'), null);
});
