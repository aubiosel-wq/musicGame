import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import receipt from '../qa/review-browser-receipt.cjs';

const {compare} = receipt;
const commit = 'a'.repeat(40), tree = 'b'.repeat(40);
const cli = fileURLToPath(new URL('../qa/review-browser-receipt.cjs',import.meta.url));
const smoke = {name:'smoke-field-studies.cjs', outcome:'passed'};
const room = {name:'forest-room.cjs', outcome:'passed'};
const meta = (id, overrides = {}) => ({id,commit,engine:'chromium',engineVersion:'151.0.7922.34',
  scope:'all',exitCode:0,log:id + '.txt',...overrides});
const provenance = overrides => ({commit,tree,clean:true,engine:'chromium',engineVersion:'151.0.7922.34',...overrides});
function transcript({checks=[smoke,room],notRun=[],passedRooms=1,requiredRooms=1,scope='all',
  proof=null,tail='',ok=!notRun.length && checks.every(r => r.outcome === 'passed')} = {}) {
  const lines = proof ? ['Browser fixture provenance: ' + JSON.stringify(proof)] : [];
  for (const row of checks) {
    lines.push('=== ' + row.name + ' ===');
    if (row.outcome !== 'passed') lines.push('Browser fixture ' + row.outcome + ': ' + row.name + ' (' + row.detail + ')');
  }
  lines.push('Passed scene-specific fixtures: ' + passedRooms + '/' + requiredRooms);
  lines.push('Browser fixture receipt: ' + JSON.stringify({scope,requiredRooms,passedRooms,checks,notRun,ok}));
  return lines.join('\n') + '\n' + tail;
}
const collect = (specs,...logs) => {
  const files = new Map(specs.map((spec,i) => [spec.log,logs[i]]));
  return compare({attempts:specs},file => {
    if (files.get(file) === undefined) throw Object.assign(Error('not found'),{code:'ENOENT'});
    return Buffer.from(files.get(file));
  });
};

test('separates caller-declared historical scope from runner checkout provenance', () => {
  const report = collect([meta('historical'), meta('probed')], transcript(), transcript({proof:provenance()}));
  assert.deepEqual(report.attempts.map(r=>r.result),['passed','passed']);
  assert.deepEqual(report.attempts.map(r=>r.provenance.kind),['caller-declared','runner-checkout']);
  assert.equal(report.attempts[1].provenance.tree,tree);
  assert.equal(report.cohorts[0].unbrokenDeclaredFullPass,true);
  assert.equal(report.cohorts[0].fullPassWithRunnerProvenance,true);
  assert.match(report.attempts[0].fingerprint,/^[a-f0-9]{64}$/);
  assert.equal(report.attempts[1].summary.plannedFixtures,2);
  assert.equal('timestamp' in report.attempts[0],false);
  assert.match(report.history,/omitted attempts/);
});

test('retains scoped first red even after a later declared all pass on the identical commit and engine', () => {
  const failed = {...room,outcome:'failed',detail:1};
  const report = collect([meta('first',{scope:'selected',selectedRooms:['forest-room'],exitCode:1}),meta('rerun')],
    transcript({scope:'selected',checks:[smoke,failed],passedRooms:0}),transcript({proof:provenance()}));
  const cohort = report.cohorts[0];
  assert.equal(cohort.result,'failed');
  assert.equal(cohort.firstRed.attempt,'first');
  assert.equal(cohort.firstRed.diagnostic.name,'forest-room.cjs');
  assert.deepEqual(cohort.fullPassReceipts,['rerun']);
  assert.equal(cohort.unbrokenDeclaredFullPass,false);
  assert.equal(cohort.fullPassWithRunnerProvenance,false);
});

test('does not merge distinct commits, or browser engine versions, or infer full from a selected receipt', () => {
  const w = {engine:'webkit',engineVersion:'26.5'};
  const report = collect([meta('x',{...w,scope:'selected',selectedRooms:['forest-room']}),meta('y',{engineVersion:'150.0.0'}),
    meta('z',{commit:tree})], transcript({scope:'selected',proof:provenance(w)}), transcript(),
  transcript({proof:provenance({commit:tree})}));
  assert.equal(report.cohorts.length,3);
  assert.equal(report.cohorts[0].unbrokenDeclaredFullPass,false);
  assert.equal(report.cohorts[0].result,'passed');
  assert.equal(report.cohorts[2].commit,tree);
});

test('distinguishes launch error, timeout, signal, failure and untested suffix', () => {
  const checks = [smoke,{name:'missing.cjs',outcome:'error',detail:'ENOENT'},
    {name:'watchdog.cjs',outcome:'timeout',detail:'ETIMEDOUT'},{name:'signal.cjs',outcome:'signal',detail:'SIGTERM'}];
  const report = collect([meta('blocked',{exitCode:1})], transcript({checks,notRun:['never.cjs'],passedRooms:0}));
  const row = report.attempts[0];
  assert.equal(row.result,'blocked');
  assert.deepEqual(row.summary.outcomes,{passed:1,failed:0,timeout:1,error:1,signal:1,notRun:1});
  assert.deepEqual(row.summary.notRun,['never.cjs']);
  assert.equal(report.cohorts[0].unbrokenDeclaredFullPass,false);
});

test('missing logs, missing exit, or partial output never become green', () => {
  const prefix = '=== smoke-field-studies.cjs ===\n=== forest-room.cjs ===\nBrowser fixture failed: forest-room.cjs (1)\n';
  const r = collect([meta('interrupted',{exitCode:143}),meta('lost-exit',{exitCode:null}),
    meta('missing',{exitCode:null})],prefix,transcript(),undefined);
  assert.deepEqual(r.attempts.map(row=>row.result),['not-tested','not-tested','not-tested']);
  assert.equal(r.attempts[0].summary,null);
  assert.equal(r.attempts[0].observedStarts.length,2);
  assert.equal(r.cohorts[0].firstRed.attempt,'interrupted');
  assert.equal(r.attempts[1].summary.outcomes.passed,2);
  assert.match(r.attempts[2].reason,/ENOENT/);
});

test('cannot append a green footer, claim an unlaunched fixture, or reuse one capture', () => {
  const green = transcript();
  const r = collect([meta('concatenated'),meta('omitted'),meta('original'),meta('copy')],
    green + green,green.replace('=== forest-room.cjs ===\n',''),green,green);
  assert.deepEqual(r.attempts.map(row=>row.result),['invalid','invalid','passed','invalid']);
  assert.equal(r.attempts[3].duplicateOf,'original');
  assert.equal(r.cohorts[0].unbrokenDeclaredFullPass,false);
  assert.throws(()=>collect([meta('duplicate'),meta('duplicate')],green,green),/duplicate attempt id/);
});

test('detects corrupt counts, status/exit contradictions and invalid or different provenance', () => {
  const bad = [
    [meta('scope',{scope:'selected',selectedRooms:['not-the-declared-scope']}),transcript()],
    [meta('rooms'),transcript().replace(/fixtures: 1\/1/,'fixtures: 0/1')],
    [meta('unknown'),transcript({checks:[smoke,{...room,outcome:'skipped',detail:'???'}]})],
    [meta('false-flag'),transcript({ok:false})],
    [meta('exit',{exitCode:1}),transcript()],
    [meta('wrong-commit'),transcript({proof:provenance({commit:tree})})],
    [meta('wrong-engine'),transcript({proof:provenance({engine:'webkit'})})],
    [meta('wrong-version'),transcript({proof:provenance({engineVersion:'150.0.0'})})],
    [meta('dirty'),transcript({proof:provenance({clean:false})})],
    [meta('tree'),transcript({proof:provenance({tree:'oops'})})],
    [meta('bad-order'),transcript() + 'Browser fixture provenance: ' + JSON.stringify(provenance())],
    [meta('red-disappears'),transcript().replace('=== forest-room.cjs ===','=== forest-room.cjs ===\nBrowser fixture failed: forest-room.cjs (1)')],
    [meta('unexplained'),transcript({notRun:['some.cjs']})],
    [meta('double'),transcript({checks:[smoke,room,room]})],
  ];
  for (const [spec,raw] of bad) assert.equal(collect([spec],raw).attempts[0].result,'invalid',spec.id);
});

test('validates required declarations and refuses absolute or traversing log names before reader use', () => {
  for (const a of [meta('short',{commit:'abcdef0'}),meta('no-version',{engineVersion:''}),
    meta('bad-engine',{engine:'safari'}),meta('missing-exit',{exitCode:undefined}),
    meta('unbounded',{scope:'selected',selectedRooms:[]}),meta('unsafe',{log:'../../secret'}),
    meta('absolute',{log:'/secret'}),meta('windows',{log:'C:/secret'}),
    meta('windows-parent',{log:'logs\\..\\secret'})]) {
    let read = false;
    assert.throws(()=>compare({attempts:[a]},()=>{read=true;}),a.id);
    assert.equal(read,false);
  }
});

test('CLI reads original logs under the manifest directory and refuses symlink escape', () => {
  const dir = mkdtempSync(join(tmpdir(),'ovt-browser-review-'));
  try {
    mkdirSync(join(dir,'receipts')); mkdirSync(join(dir,'receipts','capture'));
    const inside = join(dir,'receipts','capture','raw.txt');
    const outside = join(dir,'outside.txt');
    const manifest = join(dir,'receipts','review.json');
    writeFileSync(inside,transcript()); writeFileSync(outside,transcript());
    const args = [cli,manifest];
    writeFileSync(manifest,JSON.stringify({attempts:[meta('inside',{log:'capture/raw.txt'})]}));
    assert.equal(JSON.parse(execFileSync(process.execPath,args)).attempts[0].result,'passed');
    symlinkSync(outside,join(dir,'receipts','escape'));
    writeFileSync(manifest,JSON.stringify({attempts:[meta('escape',{log:'escape'})]}));
    const escaped = spawnSync(process.execPath,args,{encoding:'utf8'});
    assert.equal(escaped.status,1);
    const row = JSON.parse(escaped.stdout).attempts[0];
    assert.equal(row.fingerprint,null);
    assert.match(row.reason,/outside manifest directory/);
    writeFileSync(manifest,JSON.stringify({attempts:[meta('traversing',{log:'../outside.txt'})]}));
    const traversed = spawnSync(process.execPath,args,{encoding:'utf8'});
    assert.equal(traversed.status,2);
    assert.equal(JSON.parse(traversed.stdout).result,'invalid');
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

test('matches the stamped selected rooms and ordered plan against starts and untested fixture names', () => {
  const other = 'unseen-room.cjs';
  const goodPlan = { scope:'selected',selectedRooms:['forest-room'],plannedFixtures:[smoke.name,room.name] };
  const want = meta('sel',{scope:'selected',selectedRooms:['forest-room']});
  const valid = collect([want],transcript({scope:'selected',proof:provenance(goodPlan)}));
  assert.equal(valid.attempts[0].provenance.planVerified,true);
  assert.equal(valid.cohorts[0].fullPassWithVerifiedPlan,false,'selected never implies a full suite');
  assert.equal(collect([meta('full')],transcript({proof:provenance({...goodPlan,scope:'all',selectedRooms:[]})}))
    .cohorts[0].fullPassWithVerifiedPlan,true);
  assert.equal(collect([want],transcript({scope:'selected',proof:provenance()}))
    .attempts[0].provenance.planVerified,false,'older checkout-only stamp is supported');
  for (const proof of [provenance({scope:'selected'}),provenance({...goodPlan,selectedRooms:['other-room']}),
    provenance({...goodPlan,plannedFixtures:[smoke.name,other]}),
    provenance({...goodPlan,plannedFixtures:[room.name,smoke.name]}),
    provenance({...goodPlan,plannedFixtures:[smoke.name,room.name,other]})])
    assert.equal(collect([want],transcript({scope:'selected',proof})).attempts[0].result,'invalid');
  const checks = [smoke,{...room,outcome:'failed',detail:1}];
  const stamp = provenance({...goodPlan,plannedFixtures:[...goodPlan.plannedFixtures,other]});
  const failed = {...want,exitCode:1};
  assert.equal(collect([failed],transcript({scope:'selected',checks,passedRooms:0,notRun:[other],proof:stamp}))
    .attempts[0].provenance.planVerified,true);
  assert.equal(collect([failed],transcript({scope:'selected',checks,passedRooms:0,notRun:['fake.cjs'],proof:stamp}))
    .attempts[0].result,'invalid','cannot silently overwrite skipped fixtures');
});
