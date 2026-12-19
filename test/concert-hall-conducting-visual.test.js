import test from 'node:test';
import assert from 'node:assert/strict';
import { CONDUCTING, conductingVisualBeat, roundPlan, scoreRound, transferPattern, visibleBeat } from '../src/concert-hall-model.js';

// Fixed original accents are at slots 1/4/6, 1/3/6 and 1/3/5 respectively.
// Sample each pattern at several sub-pulse phases; the blind visual clock
// may still indicate the current bar, but neither section light may encode it.
const baselinePickup = ['ABBABAB', 'ABABBAB', 'ABABABB', 'ABBABAB', 'ABABBAB', 'ABABABB'];
const signedBars = [2.03, 2.24, 1.89, 2.38, 1.75, 2.17];
const light = ({ a, b }) => a ? 'A' : b ? 'B' : '-';

test('all six conducting transfers retain different authored pickup rhythms but no visual accents', () => {
  for (let i = 0; i < baselinePickup.length; i++) {
    const plan = roundPlan({ ...transferPattern(i), coached: false });
    assert.ok(Math.abs(plan.barSeconds - signedBars[i]) < 1e-10);
    const original = Array.from({ length: 7 }, (_, index) =>
      visibleBeat(plan, (index + .05) * plan.step).accent ? 'A' : 'B').join('');
    assert.equal(original, baselinePickup[i], 'keep the known contrasting pickup patterns');
    for (const within of [.01, .05, .4, .65, .99]) {
      for (let index = 0; index < 21; index++) {
        assert.deepEqual(conductingVisualBeat(plan, (index + within) * plan.step), {
          bar: Math.floor(index / 7), a: false, b: false,
        });
      }
    }
  }
});

test('guided conducting retains both correct original lamps through preparation and both practice bars', () => {
  const plan = roundPlan({ ...CONDUCTING.guided, coached: true });
  for (const within of [.01, .05, .4, .65, .99]) {
    const chosen = Array.from({ length: 21 }, (_, index) =>
      conductingVisualBeat(plan, (index + within) * plan.step));
    assert.deepEqual(chosen.map(({ bar }) => bar), Array.from({ length: 21 }, (_, i) => Math.floor(i / 7)));
    assert.equal(chosen.map(light).join(''), 'ABABABB'.repeat(3));
  }
});

test('preparation label is not a scoring boundary: each original mode admits the same first early match', () => {
  const cases = [CONDUCTING.guided, ...Array.from({ length: 6 }, (_, attempt) => transferPattern(attempt))];
  for (const [i, settings] of cases.entries()) {
    const plan = roundPlan({ ...settings, coached: i === 0 });
    const early = plan.barSeconds - .05;
    const outside = plan.barSeconds - .1301;
    assert.equal(conductingVisualBeat(plan, early).bar, 0);
    assert.equal(scoreRound(plan.targets, [early]).hits[0], -50);
    assert.equal(scoreRound(plan.targets, [outside]).hits[0], null);
  }
});
