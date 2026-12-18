import test from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, checkCadence, frequency, noteName, parallelPerfects } from '../src/harmony-forge-model.js';

const failing = (result) => result.checks.filter(({ pass }) => !pass).map(({ id }) => id);
test('guided cadence admits either bass register without locking to a single answer', () => {
  assert.equal(checkCadence(LESSONS.guided, [48, 52, 60, 67]).passed, true);
  assert.equal(checkCadence(LESSONS.guided, [36, 52, 60, 67]).passed, true);
});
test('guidance identifies independently unresolved leading tone and chordal seventh', () => {
  assert.deepEqual(failing(checkCadence(LESSONS.guided, [48, 53, 59, 67])).filter((id) =>
    id === 'leading' || id === 'seventh'), ['leading', 'seventh']);
  assert.equal(checkCadence(LESSONS.guided, [48, 52, 59, 67]).checks.find(({ id }) => id === 'seventh').pass, true);
});
test('the held-out cadence distinguishes a complete tonic with parallel fifths from contrary motion', () => {
  assert.deepEqual(failing(checkCadence(LESSONS.transfer, [55, 59, 67, 74])), ['parallels']);
  assert.equal(checkCadence(LESSONS.transfer, [43, 59, 67, 74]).passed, true);
});
test('compound perfect parallels count; oblique and contrary motion are not parallels', () => {
  assert.deepEqual(parallelPerfects([43, 62], [48, 67]), [{ low: 0, high: 1, size: 7 }]);
  assert.deepEqual(parallelPerfects([43, 67], [48, 72]), [{ low: 0, high: 1, size: 0 }]);
  assert.deepEqual(parallelPerfects([43, 62], [36, 67]), []);
  assert.deepEqual(parallelPerfects([43, 62], [43, 62]), []);
});
test('voice crossing and notes outside the declared exercise palette cannot pass', () => {
  assert.ok(failing(checkCadence(LESSONS.transfer, [55, 59, 69, 67])).includes('order'));
  assert.deepEqual(failing(checkCadence(LESSONS.transfer, [48, 59, 67, 90])), ['input']);
  assert.equal(noteName(66), 'F♯4');
  assert.equal(frequency(69), 440);
});
