import test from 'node:test';
import assert from 'node:assert/strict';
import { STATIONS, example, groupingFromHits, reconstruct, referenceMarks, loopEvents, repeatedPlan } from '../src/rhythm-crossroads-model.js';

test('3–2 and 2–3 son clave are measured as two successive 4/4 bars', () => {
  const first = example('son', 0).ticks;
  const second = example('son', 1).ticks;
  assert.equal(STATIONS.son.size, 16);
  assert.deepEqual(first, [0,3,6,10,12]);
  assert.deepEqual(second, first.map((n) => (n + 8) % 16).sort((a,b) => a-b));
  assert.equal(first.filter((n) => n < 8).length, 3);
  assert.equal(second.filter((n) => n < 8).length, 2);
  assert.notEqual(example('son', 0).step, example('son', 1).step);
});

test('the documented 7/8 reference is 2+2+3, unlike the marked modern teaching contrast', () => {
  assert.equal(STATIONS.bulgarian.size, 7);
  assert.deepEqual(groupingFromHits(7, example('bulgarian', 0).ticks), [2,2,3]);
  assert.deepEqual(groupingFromHits(7, example('bulgarian', 1).ticks), [2,2,3]);
  assert.deepEqual(groupingFromHits(7, example('bulgarian', 2).ticks), [3,2,2]);
  assert.match(example('bulgarian', 2).label, /教材对照.*不是/);
  assert.deepEqual(groupingFromHits(7, [1,3,5]), []);
});

test('scoring requires the reconstructed rhythm, not only the correct counts', () => {
  const clave = example('son', 0).ticks;
  const wrong = reconstruct(clave, [1,3,6,10,12]);
  assert.deepEqual(wrong.missed, [0]);
  assert.deepEqual(wrong.extra, [1]);
  assert.equal(wrong.passed, false);
  assert.equal(reconstruct(clave, clave.toReversed()).passed, true);
});

test('blind reference never exposes target positions until submission', () => {
  for (const station of Object.keys(STATIONS)) for (const version of [1,2]) {
    const target = example(station, version).ticks;
    assert.deepEqual(referenceMarks({coached:false,reveal:true,submitted:false}, target), []);
    assert.deepEqual(referenceMarks({coached:false,reveal:false,submitted:true}, target), target);
  }
});

test('seating isolates only chosen audio roles and the answer preview schedules the player pattern', () => {
  for (const station of Object.keys(STATIONS)) {
    const v = example(station, 1), size = STATIONS[station].size;
    const isolated = repeatedPlan(station, v, {seats:['target'],cycles:2});
    assert.equal(isolated.events.length, v.ticks.length * 2);
    assert.ok(isolated.events.every(({seat}) => seat === 'target'));
    assert.equal(isolated.events.at(-1).when, v.ticks.at(-1) * v.step + size * v.step);
    const full = loopEvents(station, v);
    const player = loopEvents(station, v, [0,1]);
    assert.deepEqual(player.filter(e=>e.seat==='target').map(({step})=>step), [0,1]);
    assert.deepEqual(player.filter(e=>e.seat!=='target'), full.filter(e=>e.seat!=='target'));
  }
});
