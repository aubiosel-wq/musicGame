import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import checker from '../qa/juilliard-piano-crosswalk.cjs';
import { FIELD_STUDIES } from '../src/field-studies.js';

const load = (entry) => JSON.parse(readFileSync(new URL('../docs/' + entry, import.meta.url), 'utf8'));
const data = () => load('juilliard-piano-bm-2026-27.json');
const rooms = () => new Map(FIELD_STUDIES.map((row) => [row.id,row]));
const core = () => new Map(load('core-outcomes.json').outcomes.map((row) => [row.id,row]));
const audit = (value) => checker.audit(value, rooms(), core());

test('Piano BM retains separate official credit totals and unresolved visible arithmetic, with zero game credits', async () => {
  const result = await checker.run();
  assert.equal(result.printedDegreeCredits, 152);
  assert.equal(result.visibleLineCredits, 148);
  assert.deepEqual(result.unreconciledByYear, [0,0,2,2]);
  assert.equal(result.requiredChamberCredits, 8);
  assert.equal(result.catalogAtoms, null);
  assert.equal(result.degreeCoverage, null);
  assert.equal(result.gameCredits, 0);
  assert.equal(result.newCoreOutcomes, 0);
});

test('crosswalk rejects inferred program completion, fabricated credit and reconciliation', () => {
  for (const [mutate, error] of [
    [(x) => { x.degreeCoverage = 0.7; }, /unknown/],
    [(x) => { x.officialProgramAtomDenominator = 152; }, /denominator/],
    [(x) => { x.creditsAwardedByGame = 2; }, /No game credits/],
    [(x) => { x.accounting.reconciliation = 'inferred-extra-course'; }, /unresolved/],
    [(x) => { x.accounting.unreconciledCreditsByYear = [0,0,0,0]; }, /deep-equal/],
    [(x) => { x.admissionCohort = 'all-2026-enrolled'; }, /cohort/],
    [(x) => { x.degreeCoveragePercent = 70; }, /Unexpected claim/],
  ]) { const x = data(); mutate(x); assert.throws(() => audit(x), error); }
});

test('opportunity and optional substitution cannot be imported as extra required credits or named courses', () => {
  const x = data();
  x.chamberRule.requiredCredits = 10;
  assert.throws(() => audit(x));
  const y = data();
  y.chamberRule.substitutionAddsCredits = true;
  assert.throws(() => audit(y));
  const z = data();
  z.yearPlan[3].lines.push({ ...z.yearPlan[3].lines[0], code:'CMENS 561-562' });
  assert.throws(() => audit(z), /catalog rows/i);
  const t = data();
  t.yearPlan[2].lines.find((row) => row.group === 'theory-choice').kind = 'course';
  assert.throws(() => audit(t), /choice-slot/);
  const g = data();
  g.opportunitiesNotDegreeRequirements[0].type = 'universal-degree-requirement';
  assert.throws(() => audit(g));
});

test('human training stays human; missing rooms and repeated or unrelated practice evidence are rejected', () => {
  const x = data();
  const applied = x.projectMappings.find((row) => row.group === 'applied');
  applied.state = 'software-assessed';
  assert.throws(() => audit(x), /human-required/);
  const y = data();
  const selected = y.projectMappings.find((row) => row.group === 'keyboard-skills');
  selected.evidence.push(selected.evidence[0]);
  assert.throws(() => audit(y), /duplicate game evidence/);
  const z = data();
  z.projectMappings.find((row) => row.group === 'history').evidence[0].room = 'future-unregistered-room';
  assert.throws(() => audit(z), /Unregistered room/);
  const t = data();
  t.projectMappings.find((row) => row.group === 'theory').evidence[0] = {
    kind:'scoped-core-sample', outcomeId:'C01.01', room:'concert-hall',
  };
  assert.throws(() => audit(t), /reviewed local evidence/);
});
