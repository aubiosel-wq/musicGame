import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import plan from '../qa/review-regression-plan.cjs';

const {makePlan} = plan;
const bytes = value => Buffer.from(JSON.stringify(value) + '\n');
const inventory = () => ({plannedFixtures:['smoke-field-studies.cjs','study-a.cjs','study-a-pcm.cjs',
  'study-b.cjs','save-fallback.cjs'], rooms:{a:['study-a.cjs','study-a-pcm.cjs'],b:['study-b.cjs']}});

test('partitions canonical order without dropping global smoke, campus extras or an odd tail', () => {
  const input = bytes(inventory());
  const output = makePlan(input,2);
  assert.equal(output.inventorySha256,createHash('sha256').update(input).digest('hex'));
  assert.throws(() => makePlan(input.subarray(0,input.length - 1),2),/noncanonical inventory/);
  assert.throws(() => makePlan(Buffer.from(JSON.stringify(inventory(),null,2) + '\n'),2),/noncanonical inventory/);
  assert.deepEqual([output.planned,output.roomCount,output.roomFixtureCount,output.campusFixtureCount],[5,2,3,2]);
  assert.deepEqual(output.groups.map(({id,firstIndex,lastIndexExclusive}) => [id,firstIndex,lastIndexExclusive]),
    [['g0000',0,2],['g0001',2,4],['g0002',4,5]]);
  assert.deepEqual(output.groups.flatMap(({fixtures}) => fixtures),inventory().plannedFixtures);
  assert.deepEqual(makePlan(input,2),output);
});

test('fails closed on duplicate scripts, unsafe names, absent smoke and room mapping drift', () => {
  for (const mutate of [
    value => value.plannedFixtures.push('study-a.cjs'),
    value => {value.plannedFixtures[4] = '../save-fallback.cjs';},
    value => value.plannedFixtures.shift(),
    value => {value.rooms.a = ['study-a-pcm.cjs','study-a.cjs'];},
    value => {value.rooms.b = ['missing.cjs'];},
    value => {value.rooms.b = [];},
    value => {value.rooms = [];},
  ]) {
    const bad = inventory();
    mutate(bad);
    assert.throws(() => makePlan(bytes(bad),2),/inventory|fixture/i);
  }
  for (const size of [0,13,1.5,'12',NaN]) assert.throws(() => makePlan(bytes(inventory()),size),/group size/i);
});

test('live inventory partitions every checked-in fixture without executing any browser', () => {
  const runner = fileURLToPath(new URL('../qa/run-all.cjs',import.meta.url));
  const raw = execFileSync(process.execPath,[runner,'--list-fixtures'],{env:{BROWSER_EXECUTABLE:'/unused-browser'}});
  const current = JSON.parse(raw);
  const output = makePlan(raw,12);
  assert.deepEqual(output.groups.flatMap(({fixtures}) => fixtures),current.plannedFixtures);
  assert.equal(output.roomCount,Object.keys(current.rooms).length);
  assert.equal(output.roomFixtureCount,Object.values(current.rooms).flat().length);
  assert.ok(output.groups.every(({fixtures}) => fixtures.length <= 12));
  assert.ok(output.groups.at(-1).fixtures.includes(current.plannedFixtures.at(-1)));
});

test('CLI reports invalid arguments without generating a partition', () => {
  const cli = fileURLToPath(new URL('../qa/review-regression-plan.cjs',import.meta.url));
  const result = spawnSync(process.execPath,[cli,'--inventory','/not-read','--group-size','13'],{encoding:'utf8'});
  assert.equal(result.status,2);
  assert.equal(result.stdout,'');
  assert.match(result.stderr,/usage:/);
});
