import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { FIELD_STUDIES } from '../src/field-studies.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const repoFile = path => new URL(path, new URL('../', import.meta.url));
const json = path => JSON.parse(readFileSync(repoFile(path), 'utf8'));
const loadCatalog = () => json('docs/berklee-cwp-2026f-requirements.json');
const loadEvidence = () => json('docs/berklee-cwp-2026f-evidence.json');

// Transcription independently checked against the official 2026F BM4.CWPR
// degree grid, page 1. Keep the footnotes and the 32-credit block together.
const grid = 'https://college.berklee.edu/sites/default/files/2026-05/2026f-contemporary-writing-and-production-degree-grid.pdf';
const program = 'https://college.berklee.edu/academics/undergraduate/majors/bachelor-music-contemporary-writing-and-production';
const expectedRows = [
  ['ISKB-211', 'fixed', 1],
  ['ISKB-212', 'fixed', 1],
  ['CW-191', 'fixed', 2],
  ['ar112-or-ar124', 'choose-one', 2, ['AR-112', 'AR-124']],
  ['CW-171', 'fixed', 2],
  ['CW-261', 'fixed', 2],
  ['CW-216', 'fixed', 2],
  ['CW-211', 'fixed', 2],
  ['CW-333', 'fixed', 2],
  ['CW-397', 'fixed', 1],
  ['CP-215', 'fixed', 2],
  ['cw311-or-cw321', 'choose-one', 2, ['CW-311', 'CW-321']],
  ['CW-361', 'fixed', 2],
  ['CW-411', 'fixed', 2],
  ['CW-422', 'fixed', 2],
  ['advanced-technology', 'choose-one', 2, [
    'CW-370', 'CW-435', 'CW-450', 'CW-461', 'CW-465', 'CW-470', 'PW-321',
  ]],
  ['CW-497', 'fixed', 1],
  ['CW-496', 'fixed', 0],
  ['CW-499', 'fixed', 0],
  ['major-electives', 'credit-pool', 2, [
    'AR-201', 'CM-231', 'COND-351', 'COND-361', 'CP-361', 'ET-351', 'ET-441',
    'FILM-200', 'GAIM-265', 'HR-241', 'HR-335', 'IN-495', 'MB-211', 'MB-335',
    'MTEC-323', 'PST-451', 'PSW-341', 'PW-361', 'PW-365', 'SW-211', 'SW-231',
    'SW-241', 'SW-273', 'SW-345', 'SW-362',
  ], true],
];
const expectedIds = expectedRows.map(([id]) => id);
const choiceIds = new Set(expectedRows.filter(([, kind]) => kind !== 'fixed').map(([id]) => id));
const sum = numbers => numbers.reduce((total, n) => total + n, 0);
const nonempty = s => typeof s === 'string' && s.trim().length > 0;
const keys = (object, expected) => assert.deepEqual(Object.keys(object).sort(), [...expected].sort());
const rooms = new Map(FIELD_STUDIES.map(room => [room.id, room]));
let browserPlan;
function plan() {
  browserPlan ??= JSON.parse(execFileSync(process.execPath, ['qa/run-all.cjs', '--list-fixtures'], {
    cwd: root, encoding: 'utf8',
  }));
  return browserPlan;
}

function auditCatalog(catalog) {
  assert.equal(catalog.schemaVersion, 1);
  assert.equal(catalog.institution, 'Berklee College of Music');
  assert.equal(catalog.campus, 'Boston');
  assert.equal(catalog.catalogYear, '2026F');
  assert.equal(catalog.programCode, 'BM4.CWPR');
  assert.equal(catalog.degree, 'Bachelor of Music');
  assert.equal(catalog.major, 'Contemporary Writing and Production');
  assert.deepEqual(catalog.sources, { grid, program });

  const C = catalog.curriculum;
  assert.deepEqual([C.majorCredits, C.degreeCredits], [32, 120]);
  assert.deepEqual(C.excludedLayers.map(({ id, credits }) => [id, credits]), [
    ['major-specific-core-and-las', 22], ['core-music', 35],
    ['las-and-africana-studies', 24], ['general-electives', 7],
  ]);
  assert.match(C.excludedLayers[0].labelZh, /LMSC-207.*LMSC-208/);
  assert.deepEqual(C.programPageOtherCredits, {
    bmCoreMusic: 41, liberalArtsAndSciences: 40, generalElectives: 7,
  });
  assert.equal(sum(C.excludedLayers.map(x => x.credits)) + 32, 120);
  assert.equal(sum(Object.values(C.programPageOtherCredits)) + 32, 120);

  assert.deepEqual(catalog.requirements.map(row => {
    const { id, kind, credits, options, allowUntakenCw } = row;
    assert.ok(nonempty(row.labelZh), id);
    // Only the 2-credit pool may have an open class of options.
    const requiredKeys = ['id', 'kind', 'credits', 'labelZh'];
    if (kind !== 'fixed') requiredKeys.push('options');
    if (kind === 'choose-one') {
      requiredKeys.push('choose');
      assert.equal(row.choose, 1, id + ': only one course from this group');
    }
    if (kind === 'credit-pool') requiredKeys.push('allowUntakenCw');
    keys(row, requiredKeys);
    return [id, kind, credits, ...(options ? [options] : []), ...(allowUntakenCw ? [allowUntakenCw] : [])];
  }), expectedRows, '2026F official concentration rows or elective rules changed');
  const fixed = catalog.requirements.filter(x => x.kind === 'fixed');
  const choices = catalog.requirements.filter(x => x.kind === 'choose-one');
  const pools = catalog.requirements.filter(x => x.kind === 'credit-pool');
  assert.equal(fixed.length, 16);
  assert.equal(choices.length, 3);
  assert.equal(pools.length, 1);
  assert.deepEqual(fixed.filter(x => x.credits === 0).map(x => x.id), ['CW-496', 'CW-499']);
  assert.equal(sum(fixed.map(x => x.credits)), 24);
  assert.equal(sum(catalog.requirements.map(x => x.credits)), 32);
}

const expectedCoverage = {
  courseEquivalences: 0, gameplayOutcomeDenominator: null, academicAccreditation: false,
};
const expectedBaseline = {
  commit: '9eb0488177403333707d5b2a50e94d364f5bed77',
  tree: 'a9693eaac6cf32c4d6861b5e197374e63a84673c',
};
const statuses = new Set(['none', 'adjacent', 'limited-pilot', 'external', 'choice']);
function validOfficialURL(url) {
  const parsed = new URL(url);
  return parsed.protocol === 'https:' && parsed.hostname === 'college.berklee.edu'
    && !parsed.port && !parsed.username && !parsed.password;
}

function auditEvidence(overlay) {
  keys(overlay, ['schemaVersion', 'baseline', 'coverage', 'evidence']);
  assert.equal(overlay.schemaVersion, 1);
  assert.deepEqual(overlay.baseline, expectedBaseline);
  assert.deepEqual(overlay.coverage, expectedCoverage, 'No equivalence, denominator or accreditation can be inferred');
  assert.deepEqual(overlay.evidence.map(x => x.requirementId), expectedIds, 'All and only the official concentration rows, once');
  const P = plan();
  for (const row of overlay.evidence) {
    const { requirementId, status, anchors, activities, boundary, next } = row;
    keys(row, ['requirementId', 'status', 'anchors', 'activities', 'boundary', 'next']);
    assert.ok(statuses.has(status), `${requirementId}: evidence status ${status} is not an approved claim level`);
    assert.equal(status === 'choice', choiceIds.has(requirementId), `${requirementId}: choice rows cannot count as a mapped course`);
    assert.ok(Array.isArray(anchors) && anchors.length > 0 && anchors.every(validOfficialURL), `${requirementId}: missing or unofficial source`);
    assert.ok(nonempty(boundary) && nonempty(next), requirementId);
    assert.ok(Array.isArray(activities), requirementId);
    if (status === 'adjacent' || status === 'limited-pilot') assert.ok(activities.length > 0, requirementId);
    else assert.equal(activities.length, 0, `${requirementId}: ${status} must not list playable evidence`);
    const uniqueHrefs = new Set();
    for (const activity of activities) {
      const { room, href, fixtures, takeaway } = activity;
      keys(activity, ['room', 'href', 'fixtures', 'takeaway']);
      assert.ok(rooms.has(room), `${requirementId}: unregistered room ${room}`);
      const page = rooms.get(room).file;
      assert.ok(lstatSync(repoFile(page)).isFile(), page);
      assert.ok(typeof href === 'string', room);
      const match = /^(?:\.\/|\/)?([a-z0-9-]+\.html)(?:#([A-Za-z0-9_-]+))?$/.exec(href);
      assert.equal(match?.[1], page, `${requirementId}: locator must resolve to registered ${room}`);
      if (match[2]) {
        const ids = [...readFileSync(repoFile(page), 'utf8').matchAll(/(?:^|\s)id\s*=\s*["']([^"']+)["']/g)].map(m => m[1]);
        assert.ok(ids.includes(match[2]), `${requirementId}: anchor not present in ${page}`);
      }
      const normalized = match.slice(1).join('#');
      assert.ok(!uniqueHrefs.has(normalized), `${requirementId}: duplicate room/anchor ${href}`);
      uniqueHrefs.add(normalized);
      assert.ok(nonempty(takeaway), requirementId);
      assert.ok(Array.isArray(fixtures) && fixtures.length > 0, requirementId);
      assert.equal(new Set(fixtures).size, fixtures.length, `${requirementId}: duplicated fixture`);
      for (const entry of fixtures) {
        assert.match(entry, /^qa\/[a-z0-9-]+\.cjs$/);
        const name = entry.slice(3);
        assert.ok(P.rooms[room]?.includes(name) && P.plannedFixtures.includes(name),
          `${requirementId}: fixture ${name} is not in the registered room's browser plan`);
        assert.ok(lstatSync(repoFile(entry)).isFile(), entry);
      }
    }
  }
}

test('CWP 2026F retains both keyboard levels, both zero-credit requirements, and exact choice rules', () => {
  auditCatalog(loadCatalog());
});

test('CWP catalog rejects a plausible 32-credit total with the wrong requirements', () => {
  const missingProficiency = loadCatalog();
  missingProficiency.requirements = missingProficiency.requirements.filter(x => x.id !== 'CW-496');
  assert.throws(() => auditCatalog(missingProficiency), /official concentration rows/);
  const mergedKeyboard = loadCatalog();
  mergedKeyboard.requirements[0].credits = 2;
  mergedKeyboard.requirements.splice(1, 1);
  assert.throws(() => auditCatalog(mergedKeyboard), /official concentration rows/);
  const scopeDrift = loadCatalog();
  scopeDrift.requirements.find(x => x.id === 'advanced-technology').options.push('LMSC-208');
  assert.throws(() => auditCatalog(scopeDrift), /elective rules/);
  const chooseBoth = loadCatalog();
  chooseBoth.requirements.find(x => x.id === 'ar112-or-ar124').choose = 2;
  assert.throws(() => auditCatalog(chooseBoth), /only one course/);
  const omitUntaken = loadCatalog();
  omitUntaken.requirements.find(x => x.id === 'major-electives').allowUntakenCw = false;
  assert.throws(() => auditCatalog(omitUntaken), /elective rules/);
});

test('CWP evidence resolves only room-specific fixtures and cannot award academic progress', () => {
  auditEvidence(loadEvidence());
});

test('CWP evidence rejects credit inflation, status mislabeling, and borrowed fixture proof', () => {
  const credit = loadEvidence();
  credit.coverage.courseEquivalences = 1;
  assert.throws(() => auditEvidence(credit), /No equivalence/);
  const denominator = loadEvidence();
  denominator.coverage.gameplayOutcomeDenominator = 20;
  assert.throws(() => auditEvidence(denominator), /No equivalence/);
  const choice = loadEvidence();
  choice.evidence.find(x => x.requirementId === 'major-electives').status = 'limited-pilot';
  assert.throws(() => auditEvidence(choice), /choice rows cannot count/);
  const wrongLocator = loadEvidence();
  const locator = wrongLocator.evidence.find(x => x.activities.length).activities[0];
  locator.href = '/' + [...rooms.values()].find(x => x.id !== locator.room).file;
  assert.throws(() => auditEvidence(wrongLocator), /locator must resolve/);
  const borrowed = loadEvidence();
  const row = borrowed.evidence.find(x => x.activities.length);
  assert.ok(row, 'At least one positive local match is required for this negative check');
  const activity = row.activities[0];
  const elsewhere = Object.entries(plan().rooms).find(([room, fixtures]) =>
    room !== activity.room && !plan().rooms[activity.room].includes(fixtures[0]));
  assert.ok(elsewhere, 'Missing another independently registered room');
  activity.fixtures = ['qa/' + elsewhere[1][0]];
  assert.throws(() => auditEvidence(borrowed), /not in the registered room's browser plan/);
});
