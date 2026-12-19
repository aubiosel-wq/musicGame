import test from 'node:test';
import assert from 'node:assert/strict';
import rail from '../qa/browser-suite-results.cjs';
const { runFixtures, classifyFixture } = rail;

test('browser watchdog differentiates launch errors, signals and test failure', () => {
  assert.deepEqual(classifyFixture({status:0}), {outcome:'passed'});
  assert.deepEqual(classifyFixture({status:2}), {outcome:'failed',detail:2});
  assert.deepEqual(classifyFixture({status:null,signal:'SIGKILL'}), {outcome:'signal',detail:'SIGKILL'});
  assert.deepEqual(classifyFixture({status:null,signal:'SIGTERM',error:{code:'ETIMEDOUT'}}), {outcome:'timeout',detail:'ETIMEDOUT'});
  assert.deepEqual(classifyFixture({error:{code:'ENOENT'}}), {outcome:'error',detail:'ENOENT'});
});

test('browser default stops, explicitly lists untested fixtures, and fails', async () => {
  const ran = [], notices = [];
  const summary = await runFixtures(['smoke','first','second'], n => {
    ran.push(n); return { status: n === 'smoke' ? 0 : 1 };
  }, n => notices.push(n));
  assert.deepEqual(ran,['smoke','first']);
  assert.deepEqual(summary.notRun,['second']);
  assert.deepEqual(notices,summary.checks);
  assert.equal(summary.ok,false);
});

test('browser cumulative audit runs remaining checks without concealing earlier failures', async () => {
  const summary = await runFixtures(['missing','timed','valid'], n => {
    if (n === 'missing') throw Object.assign(Error(),{code:'ENOENT'});
    return n === 'timed' ? {error:{code:'ETIMEDOUT'}} : {status:0};
  }, () => {}, true);
  assert.deepEqual(summary.notRun, []);
  assert.deepEqual(summary.checks.map(row => row.outcome), ['error','timeout','passed']);
  assert.equal(summary.ok,false);
  assert.equal((await runFixtures(['only'], () => ({status:0}), () => {}, true)).ok,true);
});
