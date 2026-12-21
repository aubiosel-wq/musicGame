import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const cli = require.resolve('../qa/review-receipt-summary.cjs');
const {openRun} = require('../qa/review-shard-state.cjs');
const plan = {head:'a'.repeat(40),tree:'b'.repeat(40),build:'c'.repeat(64),
  engine:'chromium',engineVersion:'151.0.0.0',scope:'all',
  fixtures:['smoke-field-studies.cjs','composition.cjs','timing.cjs']};
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function workspace(t) {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(),'overtone-review-reader-'));
  t.after(() => fs.rmSync(parent,{recursive:true,force:true}));
  return path.join(parent,'attempt');
}
function receipt(run,status='passed') {
  const {index,logPath} = run.begin();
  fs.writeFileSync(logPath,'exit evidence for fixture ' + index,{flag:'wx'});
  return run.finish({index,status,exitCode:status === 'passed' ? 0 : status === 'failed' ? 1 : null});
}
function invoke(directory,...args) {
  const {status,stderr,stdout,error} = spawnSync(process.execPath,[cli,directory,...args],{encoding:'utf8'});
  assert.ifError(error);
  assert.equal(stderr,'');
  return {code:status,value:JSON.parse(stdout),stdout};
}
function snapshot(directory) {
  return fs.readdirSync(directory).sort().map(name => {
    const file = path.join(directory,name);
    const stat = fs.lstatSync(file);
    return {name,ino:stat.ino,mode:stat.mode,mtime:stat.mtimeMs,ctime:stat.ctimeMs,sha256:digest(fs.readFileSync(file))};
  });
}

test('reads one strict all-pass pack deterministically, with a separately checked manifest pin and no new writes', t => {
  const dir = workspace(t);
  const run = openRun(dir,plan);
  const result = plan.fixtures.map(() => receipt(run));
  run.close();
  const before = snapshot(dir);
  const pin = digest(fs.readFileSync(path.join(dir,'plan.json')));
  const first = invoke(dir,'--expect-manifest',pin);
  assert.equal(first.code,0);
  assert.equal(first.stdout,invoke(dir,'--expect-manifest',pin).stdout);
  assert.equal(first.value.manifestHash,pin);
  assert.equal(first.value.manifestPinVerified,true);
  assert.equal(first.value.status,'passed');
  assert.equal(first.value.counts.passed,3);
  assert.equal(first.value.firstNonPass,null);
  assert.equal(first.value.pending,null);
  assert.deepEqual(first.value.notRun,[]);
  assert.deepEqual(first.value.results,result);
  assert.match(first.value.limitation,/does not authenticate/);
  assert.equal(invoke(dir).value.manifestPinVerified,false);
  assert.equal(invoke(dir,'--expect-manifest','d'.repeat(64)).code,2);
  assert.deepEqual(snapshot(dir),before);
});

test('unrun and pending are separate, and the reader does not finish a pending start', t => {
  const dir = workspace(t);
  const run = openRun(dir,plan);
  const empty = invoke(dir);
  assert.equal(empty.code,3);
  assert.deepEqual(empty.value.notRun,plan.fixtures);
  assert.equal(empty.value.firstNonPass.status,'unrun');
  receipt(run);
  const pending = run.begin();
  fs.writeFileSync(pending.logPath,'log text does not finish this case',{flag:'wx'});
  run.close();
  const before = snapshot(dir);
  const partial = invoke(dir);
  assert.equal(partial.code,3);
  assert.equal(partial.value.pending.index,1);
  assert.equal(partial.value.firstNonPass.status,'pending');
  assert.equal(partial.value.counts.passed,1);
  assert.equal(partial.value.counts.incomplete,0);
  assert.deepEqual(partial.value.notRun,['timing.cjs']);
  assert.deepEqual(snapshot(dir),before);
});

test('an interrupted or failed fixture stays in its own pack; a targeted later pass never changes it', t => {
  const original = workspace(t);
  let run = openRun(original,plan);
  const orphan = run.begin();
  fs.writeFileSync(orphan.logPath,'unsettled bytes',{flag:'wx'});
  run.close();
  run = openRun(original,plan);
  const red = receipt(run,'failed');
  receipt(run);
  run.close();
  const first = invoke(original);
  assert.equal(first.code,1);
  assert.equal(first.value.firstNonPass.status,'incomplete');
  assert.equal(first.value.firstNonPass.log,null);
  assert.deepEqual(first.value.firstRed,red);
  assert.deepEqual(first.value.notRun,[]);
  assert.deepEqual(first.value.counts,{passed:1,failed:1,timeout:0,signal:0,error:0,incomplete:1});
  const later = workspace(t);
  run = openRun(later,{...plan,scope:'selected',fixtures:['composition.cjs']});
  receipt(run);
  run.close();
  assert.equal(invoke(later).code,0);
  assert.notEqual(invoke(later).value.manifestHash,first.value.manifestHash);
  assert.equal(invoke(original).stdout,first.stdout);
  assert.equal(invoke(original,later).code,2);
});

test('incomplete terminal with valid raw log is still not tested, even with no unrun suffix', t => {
  const dir = workspace(t);
  const run = openRun(dir,plan);
  receipt(run);
  const result = receipt(run,'incomplete');
  receipt(run);
  run.close();
  const checked = invoke(dir);
  assert.equal(checked.code,3);
  assert.equal(checked.value.status,'not-tested');
  assert.deepEqual(checked.value.firstNonPass,result);
  assert.equal(checked.value.counts.incomplete,1);
  assert.equal(checked.value.firstRed,null);
  assert.deepEqual(checked.value.notRun,[]);
});

test('rejects missing, reshuffled, forged, and noncanonical receipts without using printed exit claims', t => {
  const dir = workspace(t);
  const run = openRun(dir,plan);
  const first = receipt(run);
  receipt(run);
  run.close();
  const log = path.join(dir,first.log.name);
  const row = path.join(dir,'000000.result.json');
  const originalLog = fs.readFileSync(log);
  const originalRow = fs.readFileSync(row);
  fs.writeFileSync(log,'some claimed pass');
  assert.match(invoke(dir).value.reason,/raw log changed/i);
  fs.writeFileSync(log,originalLog);
  fs.unlinkSync(log);
  assert.match(invoke(dir).value.reason,/no raw log/i);
  fs.writeFileSync(log,originalLog);
  fs.writeFileSync(row,fs.readFileSync(path.join(dir,'000001.result.json')));
  assert.equal(invoke(dir).code,2);
  fs.writeFileSync(row,originalRow.toString().replace('"exitCode":0','"exitCode":1'));
  assert.match(invoke(dir).value.reason,/disagrees with process receipt/i);
  fs.writeFileSync(row,originalRow.toString().replace('"exitCode":0','"exitCode":1,"exitCode":0'));
  assert.match(invoke(dir).value.reason,/non-canonical/i);
  fs.unlinkSync(row);
  assert.match(invoke(dir).value.reason,/missing earlier fixture receipt/i);
});

test('rejects noncanonical plan and log symlink/hardlink; ignores writer metadata in an exported pack', t => {
  const dir = workspace(t);
  const run = openRun(dir,{...plan,scope:'selected',fixtures:['timing.cjs']});
  const result = receipt(run);
  run.close();
  for (const name of fs.readdirSync(dir)) if (/^\.(owner|release)-/.test(name)) fs.unlinkSync(path.join(dir,name));
  assert.equal(invoke(dir).code,0);
  const planPath = path.join(dir,'plan.json');
  const original = fs.readFileSync(planPath,'utf8');
  fs.writeFileSync(planPath,original.trim());
  assert.match(invoke(dir).value.reason,/non-canonical/i);
  fs.writeFileSync(planPath,original);
  const log = path.join(dir,result.log.name), outside = path.join(path.dirname(dir),'outside');
  fs.renameSync(log,outside);
  fs.symlinkSync(outside,log);
  assert.equal(invoke(dir).code,2);
  fs.unlinkSync(log);
  fs.linkSync(outside,log);
  assert.match(invoke(dir).value.reason,/invalid evidence file/i);
});
