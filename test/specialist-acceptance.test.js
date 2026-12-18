import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { FIELD_STUDIES } from '../src/field-studies.js';
import checker from '../qa/specialist-acceptance.cjs';

const data = () => JSON.parse(readFileSync(new URL('../docs/specialist-acceptance.json',import.meta.url),'utf8'));
const routes = () => new Set(FIELD_STUDIES.map(s => s.id));
const validate = (scope, roomSet = routes(), hasFile = () => true) => checker.validateSpecialist(scope, roomSet, hasFile);

test('the published specialist subset maps all 8 distinct tracks without any degree percentage or learner credit',async () => {
  const report = await checker.fromRepo();
  assert.equal(report.degreeCoverage,null);
  assert.equal(report.learnerCredit,0);
  assert.equal(report.trackCount,8);
  assert.ok(report.softwarePilots >= 8);
  assert.ok(report.externalPractice >= 8);
  assert.ok(report.gameDesignBacklog > 0);
});

test('rejects a duplicate criterion or reused room counting as new evidence', () => {
  const scope = data();
  const item = scope.tracks[0].criteria[0];
  scope.tracks[0].criteria.push({...item});
  assert.throws(() => validate(scope),/Duplicate criterion/);
  scope.tracks[0].criteria.at(-1).id = 'S01.duplicate-room';
  assert.throws(() => validate(scope),/inflate multiple/);
});

test('rejects unpublished links, absent fixtures, and equipment/external practice being credited to a pilot', () => {
  const scope = data();
  assert.throws(() => validate(scope,new Set()),/Unregistered route/);
  assert.throws(() => validate(scope,routes(),name => !name.endsWith('.cjs')),/Missing independent/);
  scope.tracks[0].criteria.find(x => x.state === 'external').evidenceRoute = scope.tracks[0].criteria[0].evidenceRoute;
  assert.throws(() => validate(scope),/external work cannot acquire pilot credit/);
});

test('rejects accidental full-degree percentage and outside sites as curricular authorities', () => {
  const scope = data();
  scope.degreeCoverage = 100;
  assert.throws(() => validate(scope),/denominator/);
  scope.degreeCoverage = null;
  scope.sources['juilliard-piano'].url = 'https://juilliard.edu.example.com/not-official';
  assert.throws(() => validate(scope));
});
