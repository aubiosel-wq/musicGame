import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RELEASE_TIMELINE_CASES, createReleaseTimelineDraft, getReleaseTimelinePlan, gradeReleaseTimeline,
} from '../src/release-timeline-model.js';

const keys = ['master', 'art', 'validation', 'intake'];
const draft = (slots, releaseDay, decision) => ({
  starts: Object.fromEntries(keys.map((id, index) => [id, slots[index]])),
  releaseDay, decision,
});
const allTrue = {readiness: true, dependencies: true, frontier: true, decision: true, passed: true};
const allFalse = {readiness: false, dependencies: false, frontier: false, decision: false, passed: false};

test('the two fictional cases keep their own published deadline, durations and parallel-then-serial gates', () => {
  const {guide, transfer} = RELEASE_TIMELINE_CASES;
  for (const item of [guide, transfer]) {
    assert.deepEqual(item.tasks.map(task => task.id), keys);
    assert.deepEqual(item.tasks.map(task => task.dependsOn), [[], [], ['master', 'art'], ['validation']]);
    assert.ok(Object.isFrozen(item) && Object.isFrozen(item.tasks));
    assert.ok(Object.isFrozen(item.releaseChoices) && Object.isFrozen(item.allowedReleaseDays));
    for (const task of item.tasks) {
      assert.ok(Object.isFrozen(task) && Object.isFrozen(task.dependsOn) && Object.isFrozen(task.startChoices));
    }
  }
  assert.equal(guide.announcedDay, 7);
  assert.deepEqual(guide.tasks.map(task => [task.readyDay, task.duration]), [[0, 3], [0, 2], [0, 2], [0, 2]]);
  assert.equal(transfer.announcedDay, 8);
  assert.deepEqual(transfer.tasks.map(task => [task.readyDay, task.duration]), [[0, 5], [2, 2], [0, 2], [0, 2]]);
});

test('known half-open schedules allow shared boundaries and concurrent independent asset work', () => {
  assert.deepEqual(gradeReleaseTimeline('guide', draft([0, 0, 3, 5], 7, 'keep')), allTrue);
  assert.deepEqual(gradeReleaseTimeline('guide', draft([0, 1, 3, 5], 7, 'keep')), allTrue);
  assert.deepEqual(gradeReleaseTimeline('transfer', draft([0, 2, 5, 7], 9, 'move')), allTrue);
  assert.deepEqual(gradeReleaseTimeline('transfer', draft([1, 3, 6, 8], 10, 'move')), allTrue);

  assert.deepEqual(getReleaseTimelinePlan('guide', draft([0, 1, 3, 5], 7, 'keep')), {
    spans: [
      {id: 'master', start: 0, end: 3},
      {id: 'art', start: 1, end: 3},
      {id: 'validation', start: 3, end: 5},
      {id: 'intake', start: 5, end: 7},
    ],
    earliestDay: 7, intakeEndDay: 7,
  });
  assert.deepEqual(getReleaseTimelinePlan('transfer', draft([1, 3, 6, 8], 10, 'move')), {
    spans: [
      {id: 'master', start: 1, end: 6},
      {id: 'art', start: 3, end: 5},
      {id: 'validation', start: 6, end: 8},
      {id: 'intake', start: 8, end: 10},
    ],
    earliestDay: 9, intakeEndDay: 10,
  });
});

test('the same terminal date can hide a broken dependency; distinguish each grading dimension', () => {
  assert.deepEqual(gradeReleaseTimeline('guide', draft([0, 2, 3, 5], 7, 'keep')),
    {...allTrue, dependencies: false, passed: false});
  assert.deepEqual(gradeReleaseTimeline('transfer', draft([0, 4, 5, 7], 9, 'move')),
    {...allTrue, dependencies: false, passed: false});
  assert.deepEqual(gradeReleaseTimeline('transfer', draft([0, 1, 5, 7], 9, 'move')),
    {...allTrue, readiness: false, passed: false});
  assert.deepEqual(gradeReleaseTimeline('transfer', draft([1, 3, 6, 8], 9, 'move')),
    {...allTrue, frontier: false, passed: false});
  assert.deepEqual(gradeReleaseTimeline('transfer', draft([0, 2, 5, 7], 9, 'keep')),
    {...allTrue, decision: false, passed: false});
  assert.deepEqual(gradeReleaseTimeline('transfer', draft([0, 2, 5, 7], 8, 'keep')),
    {...allTrue, frontier: false, decision: false, passed: false});
  assert.deepEqual(gradeReleaseTimeline('guide', draft([0, 0, 3, 5], 8, 'move')),
    {...allTrue, decision: false, passed: false});
});

test('calendar oracle exhausts offered and blank states and proves the earliest feasible days', () => {
  const fixtures = [
    {
      id: 'guide', slots: [[0, 1, 2], [0, 1, 2, 3], [1, 2, 3, 4], [3, 4, 5, 6]],
      release: [6, 7, 8], durationOfMaster: 3, artReady: 0, expected: [[7, 2]], count: 6000,
      allows: (decision, date) => date === 7 && decision === 'keep',
    },
    {
      id: 'transfer', slots: [[0, 1, 2], [0, 1, 2, 3, 4], [3, 4, 5, 6], [5, 6, 7, 8]],
      release: [8, 9, 10], durationOfMaster: 5, artReady: 2, expected: [[9, 2], [10, 10]], count: 7200,
      allows: (decision, date) => (date === 9 || date === 10) && decision === 'move',
    },
  ];
  for (const {id, slots, release, durationOfMaster, artReady, allows, expected, count} of fixtures) {
    const [master, art, validation, intake] = slots.map(days => [...days, null]);
    const passedDates = new Map();
    let seen = 0;
    for (const m of master) for (const a of art) for (const v of validation) for (const i of intake) {
      for (const date of [...release, null]) for (const intent of ['keep', 'move', null]) {
        const readiness = [m, a, v, i].every(Number.isInteger) && a >= artReady;
        const dependencies = [m, a, v, i].every(Number.isInteger) &&
          v >= m + durationOfMaster && v >= a + 2 && i >= v + 2;
        const frontier = Number.isInteger(date) && Number.isInteger(i) && date >= i + 2;
        const decision = allows(intent, date);
        const passed = readiness && dependencies && frontier && decision;
        const input = draft([m, a, v, i], date, intent);
        assert.deepEqual(gradeReleaseTimeline(id, input), {readiness, dependencies, frontier, decision, passed},
          id + ':' + JSON.stringify(input));
        if (passed) passedDates.set(date, (passedDates.get(date) ?? 0) + 1);
        seen++;
      }
    }
    assert.equal(seen, count);
    assert.deepEqual([...passedDates.entries()].sort((a, b) => a[0] - b[0]), expected);
    assert.equal(getReleaseTimelinePlan(id, createReleaseTimelineDraft()).earliestDay, expected[0][0]);
  }
});

test('malformed or foreign starts and intents cannot manufacture readiness or a pass', () => {
  assert.deepEqual(gradeReleaseTimeline('guide', createReleaseTimelineDraft()), allFalse);
  for (const caseId of [null, 'Guide', '__proto__', 'constructor', new String('guide')]) {
    assert.deepEqual(gradeReleaseTimeline(caseId, draft([0, 0, 3, 5], 7, 'keep')), allFalse);
    assert.deepEqual(getReleaseTimelinePlan(caseId, {}), {spans: [], earliestDay: null, intakeEndDay: null});
  }
  for (const bad of ['0', -1, 1.5, NaN, Infinity, 10, [0]]) {
    const changed = draft([bad, 0, 3, 5], 7, 'keep');
    assert.deepEqual(gradeReleaseTimeline('guide', changed),
      {...allTrue, readiness: false, dependencies: false, passed: false});
    assert.deepEqual(getReleaseTimelinePlan('guide', changed).spans[0], {id: 'master', start: null, end: null});
  }
  const valid = draft([0, 0, 3, 5], 7, 'keep');
  assert.deepEqual(gradeReleaseTimeline('guide', {...valid, releaseDay: '7'}),
    {...allTrue, frontier: false, decision: false, passed: false});
  assert.deepEqual(gradeReleaseTimeline('guide', {...valid, decision: 'KEEP'}),
    {...allTrue, decision: false, passed: false});
  assert.deepEqual(gradeReleaseTimeline('guide', Object.create(valid)), allFalse);
  assert.equal(gradeReleaseTimeline('guide', {...valid, starts: Object.create(valid.starts)}).readiness, false);
});

test('drafts and plans are isolated snapshots; moving one slot never writes another', () => {
  const a = createReleaseTimelineDraft(), b = createReleaseTimelineDraft();
  a.starts.master = 0;
  assert.equal(b.starts.master, null);
  const before = JSON.stringify(a);
  const plan = getReleaseTimelinePlan('guide', a);
  assert.deepEqual(plan.spans.slice(1), keys.slice(1).map(id => ({id, start: null, end: null})));
  assert.equal(plan.intakeEndDay, null);
  plan.spans[0].start = 2;
  assert.equal(getReleaseTimelinePlan('guide', a).spans[0].start, 0);
  assert.equal(JSON.stringify(a), before);
});
