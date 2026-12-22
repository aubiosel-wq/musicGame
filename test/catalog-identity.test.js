import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CATALOG_CASES, createCatalogDraft, gradeCatalogIdentity,
} from '../src/catalog-identity-model.js';

// Separate fixture oracle: do not take answers from data that the grader reads.
const cases = {
  guide: [
    ['format', 'link-work', 'keep-recording'],
    ['cover', 'link-work', 'new-recording'],
    ['unverified', 'hold', 'hold'],
  ],
  transfer: [
    ['collision', 'hold', 'hold'],
    ['remix', 'link-work', 'new-recording'],
    ['partial', 'hold', 'keep-recording'],
    ['handoff', 'link-work', 'keep-recording'],
  ],
};
function expectedDraft(caseId) {
  return Object.fromEntries(cases[caseId].map(([id, work, recording]) => [id, {work, recording}]));
}

test('case data and identifiers are stable; guide holds three same-caption files', () => {
  for (const [caseId, rows] of Object.entries(cases)) {
    const scenario = CATALOG_CASES[caseId];
    assert.ok(Object.isFrozen(scenario) && Object.isFrozen(scenario.items));
    assert.deepEqual(scenario.items.map(({id}) => id), rows.map(([id]) => id));
    for (const item of scenario.items) {
      assert.ok(Object.isFrozen(item));
      for (const field of ['title', 'file', 'workEvidence', 'recordingEvidence']) assert.ok(item[field].length);
    }
  }
  assert.equal(new Set(CATALOG_CASES.guide.items.map(item => item.title)).size, 1);
  assert.equal(new Set(CATALOG_CASES.guide.items.map(item => item.file)).size, 3);
  assert.notEqual(CATALOG_CASES.transfer.items[0].title, CATALOG_CASES.transfer.items.at(-1).title);
});

test('blank is not hold; draft containers are distinct across items, creates and cases', () => {
  for (const [caseId, rows] of Object.entries(cases)) {
    const blank = createCatalogDraft(caseId);
    assert.deepEqual(Object.keys(blank), rows.map(([id]) => id));
    for (const [id] of rows) assert.deepEqual(blank[id], {work: null, recording: null});
    assert.deepEqual(gradeCatalogIdentity(caseId, blank), {
      passed: false, work: false, recording: false,
      items: rows.map(([id]) => ({id, work: false, recording: false})),
    });
    blank[rows[0][0]].work = 'hold';
    assert.equal(blank[rows[1][0]].work, null);
    assert.equal(createCatalogDraft(caseId)[rows[0][0]].work, null);
  }
  assert.equal(gradeCatalogIdentity('transfer', expectedDraft('guide')).passed, false);
  assert.equal(gradeCatalogIdentity('guide', expectedDraft('transfer')).passed, false);
});

test('same-title cover is a separate recording and renaming a tracked master does not create one', () => {
  const guide = expectedDraft('guide');
  guide.cover.recording = 'keep-recording';
  assert.deepEqual(gradeCatalogIdentity('guide', guide), {
    passed: false, work: true, recording: false,
    items: [
      {id: 'format', work: true, recording: true},
      {id: 'cover', work: true, recording: false},
      {id: 'unverified', work: true, recording: true},
    ],
  });
  const transfer = expectedDraft('transfer');
  transfer.handoff.recording = 'new-recording';
  const result = gradeCatalogIdentity('transfer', transfer);
  assert.deepEqual([result.work, result.recording, result.passed], [true, false, false]);
  assert.deepEqual(result.items[3], {id: 'handoff', work: true, recording: false});
});

test('unverified is a deliberate hold per axis, not a novel recording or automatic link', () => {
  const draft = expectedDraft('transfer');
  draft.collision.work = 'link-work';
  let result = gradeCatalogIdentity('transfer', draft);
  assert.deepEqual([result.work, result.recording, result.passed], [false, true, false]);
  draft.collision.work = 'hold';
  draft.collision.recording = 'new-recording';
  result = gradeCatalogIdentity('transfer', draft);
  assert.deepEqual([result.work, result.recording, result.passed], [true, false, false]);
});

test('the proven unchanged second master does not certify its missing work mapping', () => {
  const draft = expectedDraft('transfer');
  const good = gradeCatalogIdentity('transfer', draft);
  assert.equal(good.passed, true);
  assert.deepEqual(good.items[2], {id: 'partial', work: true, recording: true});
  draft.partial.work = 'link-work';
  let result = gradeCatalogIdentity('transfer', draft);
  assert.deepEqual([result.work, result.recording, result.passed], [false, true, false]);
  draft.partial.work = 'hold';
  draft.partial.recording = 'hold';
  result = gradeCatalogIdentity('transfer', draft);
  assert.deepEqual([result.work, result.recording, result.passed], [true, false, false]);
});

test('accepts exactly one draft per case across all offered values plus blanks; every axis matches independently', () => {
  const workChoices = [null, 'link-work', 'hold'];
  const recordingChoices = [null, 'keep-recording', 'new-recording', 'hold'];
  const choices = workChoices.flatMap(work => recordingChoices.map(recording => ({work, recording})));
  for (const [caseId, rows] of Object.entries(cases)) {
    let passed = 0, inspected = 0;
    const draft = createCatalogDraft(caseId);
    function visit(i) {
      if (i === rows.length) {
        const items = rows.map(([id, work, recording]) => ({
          id, work: draft[id].work === work, recording: draft[id].recording === recording,
        }));
        const work = items.every(row => row.work), recording = items.every(row => row.recording);
        const result = gradeCatalogIdentity(caseId, draft);
        assert.deepEqual(result, {passed: work && recording, work, recording, items});
        passed += Number(result.passed);
        inspected++;
        return;
      }
      for (const choice of choices) {
        draft[rows[i][0]] = choice;
        visit(i + 1);
      }
    }
    visit(0);
    assert.equal(inspected, caseId === 'guide' ? 1728 : 20736);
    assert.equal(passed, 1);
  }
});

test('unknown cases, non-record drafts, absent items and inherited actions fail closed', () => {
  for (const caseId of [null, 'unknown', '__proto__', 'constructor', ['guide']]) {
    assert.deepEqual(createCatalogDraft(caseId), {});
    assert.deepEqual(gradeCatalogIdentity(caseId, expectedDraft('guide')),
      {passed: false, work: false, recording: false, items: []});
  }
  for (const value of [undefined, null, 'hold', [], Object.create(expectedDraft('guide'))]) {
    const result = gradeCatalogIdentity('guide', value);
    assert.ok(!result.passed && result.items.every(row => !row.work && !row.recording));
  }
  const draft = expectedDraft('guide');
  draft.cover = Object.create(draft.cover);
  delete draft.format;
  draft.unverified = {work: 'hold', recording: ['hold']};
  assert.deepEqual(gradeCatalogIdentity('guide', draft).items, [
    {id: 'format', work: false, recording: false},
    {id: 'cover', work: false, recording: false},
    {id: 'unverified', work: true, recording: false},
  ]);
});
