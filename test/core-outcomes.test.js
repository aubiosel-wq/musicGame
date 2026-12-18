import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FIELD_STUDIES } from '../src/field-studies.js';
import { GRADUATE_TRACKS } from '../src/graduate-courses.js';
import { LABS } from '../src/ui.js';

const root = new URL('../', import.meta.url);
const read = (name) => readFileSync(new URL(name, root), 'utf8');
const exists = (name) => existsSync(new URL(name, root));
const book = JSON.parse(read('docs/core-outcomes.json'));
const scope = 'OVT-CORE-2026.12-v1';
const bundled = new Map(FIELD_STUDIES.map(({ id, file }) => [id, file]));
const expectedOrder = [
  'not-present', 'demo', 'practice', 'software-assessed', 'physical-or-expert-checked',
];
const assessed = (outcome) => ['software-assessed', 'physical-or-expert-checked'].includes(outcome.status);
const domains = Array.from({ length: 9 }, (_, i) => 'C0' + (i + 1));

test('one versioned reference denominator contains exactly 72 unique core atoms, eight per domain', () => {
  assert.equal(book.schemaVersion, 1);
  assert.equal(book.scope.id, scope);
  assert.equal(book.scope.version, '1.0.0');
  assert.equal(book.scope.type, 'product-game-assessable-core');
  assert.equal(book.scope.fixedOutcomeCount, 72);
  assert.equal(book.outcomes.length, book.scope.fixedOutcomeCount);
  assert.equal(new Set(book.outcomes.map(({ id }) => id)).size, 72);
  assert.deepEqual(Object.keys(book.domains), domains);
  assert.ok(!('coveragePercent' in book));
  for (const domain of domains) {
    assert.deepEqual(book.outcomes.filter((o) => o.domain === domain).map(({ id }) => id),
      Array.from({ length: 8 }, (_, i) => domain + '.0' + (i + 1)));
  }
  assert.deepEqual(book.statusOrder, expectedOrder);
  assert.deepEqual(Object.keys(book.statusDefinitions), expectedOrder);
});

test('every atom identifies the observed official source and explicitly labels the game inference', () => {
  for (const [id, source] of Object.entries(book.officialSources)) {
    assert.ok(source.institution && source.courseOrSection && source.snapshot, id);
    assert.match(source.snapshot, /^20\d\d-\d\d-\d\d$/u);
    assert.equal(new URL(source.url).protocol, 'https:', id);
    assert.ok(source.publishedCohort === null || Number.isInteger(source.publishedCohort), id);
    assert.ok(['official-curriculum', 'activity-source'].includes(source.kind), id);
  }
  for (const name of ['The Juilliard School', 'Berklee College of Music', 'Tokyo University of the Arts']) {
    assert.ok(Object.values(book.officialSources).some((source) =>
      source.institution === name && source.kind === 'official-curriculum'), name);
  }
  for (const outcome of book.outcomes) {
    const { id, sourceIds, goal, mechanism, mapping, status } = outcome;
    assert.ok(goal.length > 6 && mechanism.length > 6, id);
    assert.equal(mapping, 'inferred-game-atom', id);
    assert.ok(sourceIds.length > 0 && sourceIds.every((key) => Object.hasOwn(book.officialSources, key)), id);
    assert.ok(sourceIds.some((key) => book.officialSources[key].kind === 'official-curriculum'), id);
    assert.ok(expectedOrder.includes(status), id);
    assert.ok(outcome.evidence.criterion.length > 5, id);
  }
});

test('assessed outcomes use registered HTML, exact unit test names and present browser checkpoints', () => {
  for (const outcome of book.outcomes.filter(assessed)) {
    const { id, route, evidence, status } = outcome;
    assert.equal(route.kind, 'field-study', id);
    assert.notEqual(route.id, 'learning-atlas', id);
    assert.equal(bundled.get(route.id), route.entry, id);
    assert.ok(exists(route.entry), id);
    assert.match(evidence.unit.file, /^test\/[a-z0-9-]+\.test\.js$/u);
    assert.match(evidence.browser.file, /^qa\/[a-z0-9-]+\.cjs$/u);
    const unit = read(evidence.unit.file);
    assert.ok(unit.includes("test('" + evidence.unit.testName + "',") ||
      unit.includes('test("' + evidence.unit.testName + '",'), id + ' unit name changed');
    assert.ok(read(evidence.browser.file).includes(evidence.browser.probe), id + ' probe changed');
    if (status === 'physical-or-expert-checked') {
      assert.ok(evidence.external && ['physical-device', 'qualified-expert', 'learner-study'].includes(evidence.external.type), id);
      assert.match(evidence.external.record, /^docs\/[a-z0-9-]+\.md$/u);
      assert.ok(exists(evidence.external.record), id);
      assert.ok(evidence.external.limit && evidence.external.date, id);
    } else assert.equal(evidence.external, null, id);
  }
});

test('practice and demo routes remain below assessed; their referenced routes and files exist', () => {
  for (const o of book.outcomes.filter((item) => !assessed(item))) {
    if (o.status === 'not-present') { assert.equal(o.route, null, o.id); continue; }
    assert.ok(exists(o.evidence.sourceFile), o.id);
    if (o.route.kind === 'field-study') {
      assert.equal(bundled.get(o.route.id), o.route.entry, o.id);
      assert.ok(exists(o.route.entry), o.id);
      continue;
    }
    assert.equal(o.route.kind, 'legacy', o.id);
    assert.equal(o.route.entry, 'index.html', o.id);
    const [page, area, item] = o.route.anchor.slice(1).split('/');
    if (page === 'graduate') {
      assert.ok(GRADUATE_TRACKS.find(({ id }) => id === area)?.missions.some(({ id }) => id === item), o.id);
    } else {
      assert.ok(Object.hasOwn(LABS, page), o.id);
      if (area) assert.equal(o.route.anchor, '#studio/finale', o.id);
    }
  }
});

test('specialist and human evidence are not mixed into the one-scope count', () => {
  assert.deepEqual(book.outsideDenominator.specialistTracks.map(({ id }) => id),
    Array.from({ length: 8 }, (_, i) => 'S0' + (i + 1)));
  assert.ok(book.outsideDenominator.requiredHumanOrExternal.length >= 4);
  const documented = read('docs/core-outcomes.md');
  assert.ok(documented.includes(scope));
  const count = book.outcomes.filter(assessed).length;
  const cli = fileURLToPath(new URL('qa/core-outcomes.cjs', root));
  const ok = spawnSync(process.execPath, [cli, '--scope', scope], { encoding:'utf8' });
  assert.equal(ok.status, 0, ok.stderr);
  assert.deepEqual(JSON.parse(ok.stdout), { scope, softwareAssessedNumerator:count, frozenCoreDenominator:72 });
  for (const args of [[], ['--scope', 'all-degrees'], ['--scope', 'S01']]) {
    const rejected = spawnSync(process.execPath, [cli,...args], { encoding:'utf8' });
    assert.equal(rejected.status, 2);
    assert.equal(rejected.stdout, '');
  }
});
