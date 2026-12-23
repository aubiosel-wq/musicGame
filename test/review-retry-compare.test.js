import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const cli = require.resolve('../qa/review-retry-compare.cjs');
const {openRun} = require('../qa/review-shard-state.cjs');
const {fixtureDeadline} = require('../qa/browser-suite-deadline.cjs');
const inventory = {plannedFixtures:['smoke-field-studies.cjs','composition.cjs','room-route.cjs','overall.cjs'],
  rooms:{composition:['composition.cjs'],'room-route':['room-route.cjs']}};
const scope = ['composition.cjs','room-route.cjs'];
const withScope = (fixtures,scope='selected') => ({fixtures,scope,
  deadlinesMs:fixtures.map(fixture => fixtureDeadline(fixture,Object.keys(inventory.rooms).length))});
const plan = {head:'a'.repeat(40),tree:'b'.repeat(40),build:'c'.repeat(64),engine:'chromium',engineVersion:'151.0.7922.34',
  ...withScope(scope), launch:{node:'22.1.0',nodeExecutable:'/usr/bin/node',platform:'linux',arch:'x64',
    playwright:'1.52.0',playwrightPath:'/repo/node_modules/playwright',browserLauncherSha256:'d'.repeat(64),
    environment:{QA_BROWSER:'chromium',QA_ENGINE:'chromium',PCM_BROWSER:'chromium',QA_PORT:'19001',BROWSER_EXECUTABLE:'/usr/bin/chromium'}}};
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'overtone-retry-compare-'));
  t.after(() => fs.rmSync(root,{recursive:true,force:true}));
  const input = path.join(root,'inventory.json');
  fs.writeFileSync(input,JSON.stringify(inventory)+'\n');
  return {root,input,original:path.join(root,'first'),retry:path.join(root,'retry')};
}

function pack(directory, outcomes, immutablePlan=plan, label=path.basename(directory)) {
  const run = openRun(directory,immutablePlan);
  try {
    return outcomes.map(status => {
      const {index,logPath} = run.begin();
      fs.writeFileSync(logPath,label+': fixture '+index+' (text does not assign status)\n',{flag:'wx'});
      if (status === 'pending') return null;
      return run.finish({index,status,exitCode:status === 'passed' ? 0 : status === 'failed' ? 1 : null,
        detail:status === 'timeout' ? 'ETIMEDOUT' : null});
    });
  } finally { run.close(); }
}

function call({input,original,retry},...args) {
  const {status,stderr,stdout,error} = spawnSync(process.execPath,[cli,input,original,retry,...args],{encoding:'utf8'});
  assert.ifError(error);
  assert.equal(stderr,'');
  return {code:status,value:JSON.parse(stdout),stdout};
}

function snapshot(dir) {
  return fs.readdirSync(dir).sort().map(name => {
    const filename = path.join(dir,name), stat = fs.lstatSync(filename);
    return {name,ino:stat.ino,mode:stat.mode,mtime:stat.mtimeMs,bytes:digest(fs.readFileSync(filename))};
  });
}

test('same frozen selected scope reports a failed original separately from verified retry', t => {
  const paths = setup(t);
  const [firstFail] = pack(paths.original,['failed','passed']);
  const [retried] = pack(paths.retry,['passed','passed']);
  const pin = digest(fs.readFileSync(path.join(paths.original,'plan.json')));
  const before = [snapshot(paths.original),snapshot(paths.retry)];
  const result = call(paths,'--expect-manifest',pin);
  assert.equal(result.code,0);
  const report = result.value;
  assert.equal(report.status,'retry-passed');
  assert.equal(report.scope,'selected');
  assert.equal(report.planned,2);
  assert.equal(report.inventory.planned,4);
  assert.equal(report.inventory.sha256,digest(fs.readFileSync(paths.input)));
  assert.equal(report.manifestHash,pin);
  assert.equal(report.manifestPinVerified,true);
  assert.deepEqual(report.fixtures,scope);
  assert.equal(report.cohort.head,plan.head);
  assert.equal(report.cohort.tree,plan.tree);
  assert.equal(report.cohort.build,plan.build);
  assert.equal(report.cohort.engineVersion,plan.engineVersion);
  assert.equal(report.original.status,'failed');
  assert.deepEqual(report.original.firstRed.receipt,firstFail);
  assert.equal(report.original.counts.failed,1);
  assert.equal(report.retry.status,'passed');
  assert.equal(report.retry.firstRed,null);
  assert.equal(report.retry.counts.passed,2);
  assert.deepEqual(report.changes.map(r => [r.fixture,r.original.status,r.retry.status]),[['composition.cjs','failed','passed']]);
  assert.deepEqual(report.changes[0].retry.receipt,retried);
  assert.ok(!result.stdout.includes(paths.root));
  assert.equal(call(paths,'--expect-manifest',pin).stdout,result.stdout);
  assert.deepEqual([snapshot(paths.original),snapshot(paths.retry)],before);
});

test('a distinct A/A is not a red-to-green change and a copied capture is indistinguishable', t => {
  const paths = setup(t);
  const all = {...plan,...withScope(inventory.plannedFixtures,'all')};
  const outcomes = all.fixtures.map(() => 'passed');
  pack(paths.original,outcomes,all);
  pack(paths.retry,outcomes,all);
  const distinct = call(paths);
  assert.equal(distinct.code,0);
  assert.equal(distinct.value.scope,'all');
  assert.equal(distinct.value.planned,4);
  assert.equal(distinct.value.original.firstRed,null);
  assert.equal(distinct.value.original.status,'passed');
  assert.equal(distinct.value.retry.status,'passed');
  assert.deepEqual(distinct.value.changes,[]);
  const copy = path.join(paths.root,'copy');
  fs.cpSync(paths.original,copy,{recursive:true});
  const duplicate = call({...paths,retry:copy});
  assert.equal(duplicate.code,2);
  assert.equal(duplicate.value.status,'indistinguishable');
});

test('rejects commit, tree, build, driver, engine, launch port, scope or deadline drift and a bad pin', t => {
  const paths = setup(t);
  pack(paths.original,['failed','passed']);
  const env = plan.launch.environment;
  const mismatches = [
    {head:'f'.repeat(40)},{tree:'f'.repeat(40)},{build:'f'.repeat(64)}, {engineVersion:'151.0.7922.35'},
    {launch:{...plan.launch,browserLauncherSha256:'9'.repeat(64)}},
    {launch:{...plan.launch,environment:{...env,QA_PORT:'19002'}}},
    {engine:'webkit',launch:{...plan.launch,environment:{...env,QA_BROWSER:'webkit',QA_ENGINE:'webkit',PCM_BROWSER:'webkit'}}},
    withScope(['composition.cjs']),withScope([...scope].reverse()),withScope(inventory.plannedFixtures,'all'),
    {deadlinesMs:plan.deadlinesMs.map(n => n+1)},
  ];
  for (const [i,change] of mismatches.entries()) {
    const retry = path.join(paths.root,'drift-'+i), different = {...plan,...change};
    pack(retry,different.fixtures.map(() => 'passed'),different);
    const result = call({...paths,retry});
    assert.equal(result.code,2,JSON.stringify(change));
    assert.equal(result.value.status,'invalid');
  }
  pack(paths.retry,['passed','passed']);
  assert.equal(call(paths,'--expect-manifest','0'.repeat(64)).code,2);
  assert.equal(call(paths,'--expect-manifest','x').code,2);
});

test('a partial or unverified original stays partial against a complete exact retry', t => {
  const paths = setup(t);
  pack(paths.original,['failed','pending']);
  pack(paths.retry,['passed','passed']);
  const result = call(paths);
  assert.equal(result.code,3);
  assert.equal(result.value.status,'not-tested');
  assert.equal(result.value.original.counts.pending,1);
  assert.equal(result.value.original.firstRed.status,'failed');
  assert.equal(result.value.original.settled,false);
  assert.equal(result.value.retry.status,'passed');
  const incomplete = path.join(paths.root,'incomplete');
  pack(incomplete,['incomplete','passed']);
  const terminalIncomplete = call({...paths,original:incomplete});
  assert.equal(terminalIncomplete.code,3);
  assert.equal(terminalIncomplete.value.original.firstNonPass.status,'incomplete');
  assert.ok(terminalIncomplete.value.original.firstNonPass.receipt.log.sha256);
  const unrun = path.join(paths.root,'unrun');
  pack(unrun,['passed']);
  const retryUnrun = call({...paths,retry:unrun});
  assert.equal(retryUnrun.code,3);
  assert.equal(retryUnrun.value.retry.firstNonPass.status,'unrun');
});

test('a complete failed retry keeps both adverse histories and its own exit status', t => {
  const paths = setup(t);
  pack(paths.original,['failed','passed']);
  pack(paths.retry,['passed','timeout']);
  const result = call(paths);
  assert.equal(result.code,1);
  assert.equal(result.value.status,'retry-failed');
  assert.equal(result.value.original.firstRed.fixture,'composition.cjs');
  assert.equal(result.value.retry.firstRed.fixture,'room-route.cjs');
  assert.equal(result.value.retry.firstRed.receipt.detail,'ETIMEDOUT');
  assert.equal(result.value.changes.length,2);
});

test('refuses aliases, nested archives, noncanonical inventory, altered raw bytes or incomplete receipts', t => {
  const paths = setup(t);
  pack(paths.original,['failed','passed']);
  pack(paths.retry,['passed','passed']);
  const alias = path.join(paths.root,'alias');
  fs.symlinkSync(paths.original,alias,'dir');
  assert.equal(call({...paths,retry:alias}).code,2);
  assert.equal(call({...paths,retry:paths.original}).code,2);
  const nested = path.join(paths.original,'nested');
  fs.mkdirSync(nested);
  assert.match(call({...paths,retry:nested}).value.reason,/non-nested/);
  fs.rmdirSync(nested);
  fs.appendFileSync(paths.input,'\n');
  assert.equal(call(paths).code,2);
  fs.writeFileSync(paths.input,JSON.stringify(inventory)+'\n');
  const raw = path.join(paths.retry,'000000.log'), rawBytes = fs.readFileSync(raw);
  fs.writeFileSync(raw,'forged identical-looking pass\n');
  assert.match(call(paths).value.reason,/raw log changed/i);
  fs.unlinkSync(raw);
  assert.match(call(paths).value.reason,/no raw log/i);
  fs.writeFileSync(raw,rawBytes);
  const receipt = path.join(paths.retry,'000000.result.json');
  const resultBytes = fs.readFileSync(receipt,'utf8');
  fs.writeFileSync(receipt,resultBytes.replace('"exitCode":0','"exitCode":1'));
  assert.match(call(paths).value.reason,/disagrees with process receipt/i);
  fs.unlinkSync(receipt);
  assert.equal(call(paths).code,2);
});
