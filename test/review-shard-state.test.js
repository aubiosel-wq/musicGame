import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const modulePath = require.resolve('../qa/review-shard-state.cjs');
const {openRun} = require(modulePath);
const plan = {head:'a'.repeat(40),tree:'b'.repeat(40),build:'c'.repeat(64),
  engine:'chromium',engineVersion:'151.0.0.0',fixtures:['smoke-field-studies.cjs','composition.cjs','timing.cjs'],
  launch:{flags:['--headless'],node:'v22.0.0'}};
function workspace(t) {
  const parent = fs.mkdtempSync(path.join(tmpdir(),'overtone-review-test-'));
  t.after(() => fs.rmSync(parent,{recursive:true,force:true}));
  return path.join(parent,'attempt');
}
function capture(run, status='passed', bytes='browser played actual game', meta={}) {
  const {index,fixture,logPath} = run.begin();
  fs.writeFileSync(logPath,bytes,{flag:'wx'});
  const row = run.finish({index,status,exitCode:status === 'passed' ? 0 : status === 'failed' ? 1 : null,...meta});
  assert.equal(row.fixture,fixture);
  return row;
}

test('shards resume exact order, retain raw hashes, and only report passed after all planned fixtures finish', t => {
  const dir = workspace(t);
  let run = openRun(dir,plan);
  const first = capture(run);
  assert.equal(first.log.sha256,createHash('sha256').update('browser played actual game').digest('hex'));
  assert.equal(run.state.status,'not-tested');
  assert.deepEqual(run.state.notRun,plan.fixtures.slice(1));
  run.close();
  // Object key order is irrelevant; fixture order is not.
  run = openRun(dir,Object.fromEntries(Object.entries(plan).reverse()));
  assert.deepEqual(run.state.results,[first]);
  const next = run.state;
  next.plan.fixtures.length = 0;
  next.results[0].status = 'failed';
  capture(run);
  assert.equal(run.state.status,'not-tested');
  capture(run);
  assert.equal(run.state.status,'passed');
  assert.equal(run.state.counts.passed,3);
  assert.deepEqual(run.state.notRun,[]);
  assert.equal(run.begin(),null);
  run.close();
  run = openRun(dir,plan);
  assert.equal(run.state.status,'passed');
  run.close();
});

test('there is a permanent first red; later passes and known timeouts cannot replace it', t => {
  const dir = workspace(t);
  let run = openRun(dir,plan);
  const red = capture(run,'failed','first raw red',{detail:'assertion failed'});
  run.close();
  run = openRun(dir,plan);
  capture(run,'timeout','deadline',{signal:'SIGTERM'});
  capture(run);
  assert.equal(run.state.status,'failed');
  assert.deepEqual(run.state.firstRed,red);
  assert.equal(run.state.counts.timeout,1);
  assert.equal(fs.readFileSync(path.join(dir,red.log.name),'utf8'),'first raw red');
  assert.throws(() => run.finish({index:0,status:'passed',exitCode:0}),/no matching active/i);
  run.close();
});

test('changing head, tree, build, engine, version, runtime config or fixture order fails closed', t => {
  const dir = workspace(t);
  const run = openRun(dir,plan);
  capture(run);
  run.close();
  const changed = [
    {head:'f'.repeat(40)}, {tree:'e'.repeat(40)}, {build:'f'.repeat(64)},
    {engine:'webkit'}, {engineVersion:'152.0.0.0'}, {launch:{flags:[]}},
    {fixtures:[...plan.fixtures].reverse()}, {fixtures:plan.fixtures.slice(0,2)},
  ];
  for (const diff of changed) assert.throws(() => openRun(dir,{...plan,...diff}),/frozen review plan/i);
  assert.throws(() => openRun(dir,{...plan,fixtures:['../timing.cjs']}),/fixture basename/i);
  assert.throws(() => openRun(dir,{...plan,fixtures:[plan.fixtures[0],plan.fixtures[0]]}),/unique/i);
  const original = openRun(dir,plan);
  assert.equal(original.state.counts.passed,1);
  original.close();
});

test('runner cannot invent a pass without raw bytes or credit an exit error as pass', t => {
  const dir = workspace(t);
  const run = openRun(dir,plan);
  const {index,logPath} = run.begin();
  assert.throws(() => run.begin(),/pending/);
  assert.throws(() => run.finish({index:999,status:'passed',exitCode:0}),/matching active/);
  assert.throws(() => run.finish({index,status:'passed',exitCode:1}),/disagrees/);
  assert.throws(() => run.finish({index,status:'passed',exitCode:0}),/ENOENT/);
  const outside = path.join(path.dirname(dir),'outside');
  fs.writeFileSync(outside,'not a fixture log');
  fs.symlinkSync(outside,logPath);
  assert.throws(() => run.finish({index,status:'passed',exitCode:0}),/ELOOP/);
  fs.unlinkSync(logPath);
  fs.linkSync(outside,logPath);
  assert.throws(() => run.finish({index,status:'passed',exitCode:0}),/invalid evidence file/i);
  fs.unlinkSync(logPath);
  run.close();
});

test('log tampering or dropping an earlier fixture is rejected instead of being re-run', t => {
  const dir = workspace(t);
  const run = openRun(dir,plan);
  const first = capture(run);
  capture(run);
  run.close();
  const log = path.join(dir,first.log.name);
  fs.appendFileSync(log,' tampered');
  assert.throws(() => openRun(dir,plan),/raw log changed/);
  fs.writeFileSync(log,'browser played actual game');
  fs.unlinkSync(path.join(dir,'000000.result.json'));
  assert.throws(() => openRun(dir,plan),/missing earlier fixture receipt/i);
});

test('kill a live owner, preserve the unfinished attempt, resume next, never count the orphan as pass', {timeout:10000}, async t => {
  const dir = workspace(t);
  const code = `
    const {openRun} = require(process.argv[1]);
    const run = openRun(process.argv[2],JSON.parse(process.argv[3]));
    const {logPath} = run.begin();
    require('node:fs').writeFileSync(logPath,'partial browser output',{flag:'wx'});
    process.stdout.write('started\\n');
    setInterval(() => {},1000);
  `;
  const child = spawn(process.execPath,['-e',code,modulePath,dir,JSON.stringify(plan)],{stdio:['ignore','pipe','inherit']});
  t.after(() => child.kill('SIGKILL'));
  const death = once(child,'exit');
  const winner = await Promise.race([once(child.stdout,'data').then(a => a[0].toString()),death.then(() => 'died')]);
  assert.equal(winner,'started\n');
  assert.throws(() => openRun(dir,plan),/already in use/i);
  assert.equal(child.kill('SIGKILL'),true);
  const [exit,signal] = await death;
  assert.equal(exit,null);
  assert.equal(signal,'SIGKILL');

  let run = openRun(dir,plan);
  assert.equal(run.state.status,'not-tested');
  assert.equal(run.state.firstRed,null);
  assert.deepEqual(run.state.notRun,plan.fixtures.slice(1));
  assert.equal(run.state.results[0].status,'incomplete');
  assert.equal(run.state.results[0].log,null);
  assert.equal(run.state.counts.incomplete,1);
  capture(run);
  capture(run);
  run.close();
  run = openRun(dir,plan);
  assert.equal(run.state.status,'not-tested');
  assert.equal(run.state.counts.passed,2);
  assert.deepEqual(run.state.notRun,[]);
  assert.equal(run.state.results[0].status,'incomplete');
  assert.equal(fs.readFileSync(path.join(dir,'000000.log'),'utf8'),'partial browser output');
  run.close();
});

test('a killed owner before opening its raw log is still not tested; no fictitious log evidence', t => {
  const dir = workspace(t);
  let run = openRun(dir,plan);
  run.begin();
  run.close();
  run = openRun(dir,plan);
  assert.equal(fs.existsSync(path.join(dir,'000000.log')),false);
  assert.equal(run.state.results[0].status,'incomplete');
  assert.equal(run.state.counts.passed,0);
  run.close();
});

test('two processes racing to reclaim a dead owner cannot both become writers', {timeout:10000}, async t => {
  const dir = workspace(t);
  const launch = mode => {
    const code = `
      const {openRun} = require(process.argv[1]);
      try {
        const run = openRun(process.argv[2],JSON.parse(process.argv[3]));
        if (process.argv[4] === 'original') run.begin();
        console.log('holding');
        process.stdin.once('data', () => { run.close(); process.exit(0); });
        setInterval(() => {},1000);
      } catch (e) { console.log('rejected:' + e.message); process.exitCode = 1; }
    `;
    const child = spawn(process.execPath,['-e',code,modulePath,dir,JSON.stringify(plan),mode],
      {stdio:['pipe','pipe','inherit']});
    t.after(() => child.kill('SIGKILL'));
    const stopped = once(child,'exit');
    const announced = Promise.race([once(child.stdout,'data').then(([chunk]) => chunk.toString()),stopped.then(() => 'exited')]);
    return {child,stopped,announced};
  };
  const original = launch('original');
  assert.equal(await original.announced,'holding\n');
  original.child.kill('SIGKILL');
  await original.stopped;
  const contenders = [launch('new'),launch('new')];
  const answers = await Promise.all(contenders.map(x => x.announced));
  assert.equal(answers.filter(answer => answer === 'holding\n').length,1);
  assert.match(answers.find(answer => answer !== 'holding\n'), /rejected:.*already in use/);
  contenders[answers.indexOf('holding\n')].child.stdin.write('release\n');
  await Promise.all(contenders.map(x => x.stopped));
  const final = openRun(dir,plan);
  assert.equal(final.state.counts.incomplete,1);
  assert.equal(final.state.counts.passed,0);
  final.close();
});
