import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const cli = require.resolve('../qa/review-shard-union.cjs');
const {summarizeUnion} = require(cli);
const {openRun} = require('../qa/review-shard-state.cjs');
const {fixtureDeadline} = require('../qa/browser-suite-deadline.cjs');
const [smoke,solo,duet,duetPCM,global] = ['smoke-field-studies.cjs','solo.cjs',
  'duet.cjs','duet-pcm.cjs','global.cjs'];
const inventory = {plannedFixtures:[smoke,solo,duet,duetPCM,global],rooms:{solo:[solo],duet:[duet,duetPCM]}};
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const common = {head:'a'.repeat(40),tree:'b'.repeat(40),build:'c'.repeat(64),
  engine:'chromium',engineVersion:'151.0.0.0',scope:'selected',
  launch:{node:'v22.0.0',nodeExecutable:'/usr/bin/node',platform:'linux',arch:'x64',
    playwright:'1.59.0',playwrightPath:'/runner/playwright/index.js',browserLauncherSha256:null,
    environment:{PATH:'/usr/bin',QA_BROWSER:'chromium',QA_ENGINE:'chromium',PCM_BROWSER:'chromium'}}};
const zero = {passed:0,failed:0,timeout:0,signal:0,error:0,incomplete:0,pending:0,unrun:0,unassigned:0};

function setup(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(),'overtone-union-test-'));
  t.after(() => fs.rmSync(folder,{recursive:true,force:true}));
  const inventoryFile = path.join(folder,'inventory.json');
  fs.writeFileSync(inventoryFile,JSON.stringify(inventory) + '\n');
  let created = 0;
  return {inventoryFile, pack(names,cases=[],override={}) {
    const directory = path.join(folder,'pack-' + created++);
    const run = openRun(directory,{...common,fixtures:names,
      deadlinesMs:names.map(name => fixtureDeadline(name,Object.keys(inventory.rooms).length)),...override});
    for (const status of cases) {
      const {index,fixture,logPath} = run.begin();
      fs.writeFileSync(logPath,'raw output for ' + fixture,{flag:'wx'});
      if (status === 'pending') break;
      const exitCode = status === 'passed' ? 0 : status === 'failed' ? 1 : null;
      run.finish({index,status,exitCode,signal:status === 'signal' ? 'SIGINT' : null});
    }
    run.close();
    return directory;
  }};
}
function invoke(inventoryFile,...packs) {
  const {status,stderr,stdout,error} = spawnSync(process.execPath,[cli,inventoryFile,...packs],{encoding:'utf8'});
  assert.ifError(error);
  assert.equal(stderr,'');
  return {code:status,result:JSON.parse(stdout),stdout};
}
function snapshot(packs) {
  return packs.map(directory => fs.readdirSync(directory).sort().map(name => {
    const file = path.join(directory,name);
    const {ino,mode,mtimeMs,ctimeMs} = fs.lstatSync(file);
    return {name,ino,mode,mtimeMs,ctimeMs,digest:digest(fs.readFileSync(file))};
  }));
}

test('joins disjoint same-cohort packs in canonical order, without writing or treating ports as browser changes', t => {
  const {pack,inventoryFile} = setup(t);
  const a = pack([smoke,duet,global],['passed','passed','passed']);
  const b = pack([solo,duetPCM],['passed','passed'],{
    launch:{...common.launch,environment:{...common.launch.environment,QA_PORT:'20201'}},
  });
  const before = snapshot([a,b]);
  const {code,result,stdout} = invoke(inventoryFile,b,a);
  assert.equal(code,0);
  assert.equal(stdout,invoke(inventoryFile,a,b).stdout);
  assert.equal(result.status,'passed');
  assert.equal(result.inventorySha256,digest(fs.readFileSync(inventoryFile)));
  assert.deepEqual(result.counts,{...zero,passed:5});
  assert.deepEqual(result.rooms,{planned:2,allDesignatedFixturesPassed:2,notPassed:[]});
  assert.deepEqual(result.globalFixtures,[smoke,global]);
  assert.equal(result.firstRed,null);
  assert.equal(result.firstNonPass,null);
  assert.equal(result.cohort.head,common.head);
  assert.equal(result.cohort.engineVersion,common.engineVersion);
  assert.match(result.cohort.launchSha256IgnoringQaPort,/^[a-f\d]{64}$/);
  assert.deepEqual(result.fixtures.map(row => row.fixture),inventory.plannedFixtures);
  assert.deepEqual(result.fixtures.map(row => row.packIndex),[0,0,1,1,2]);
  assert.deepEqual(result.packs.map(row => row.qaPort),[null,'20201']);
  assert.equal(result.fixtures[3].receipt.manifestHash,result.packs[1].manifestHash);
  assert.match(result.limitation,/not Git inventory or receipt authenticity/);
  assert.deepEqual(snapshot([a,b]),before);
});

test('accepts an actual all plan but never replaces an overlapping first red with a green retry', t => {
  const {pack,inventoryFile} = setup(t);
  const one = pack(inventory.plannedFixtures,['passed','failed','passed','passed','passed'],{scope:'all'});
  const retry = pack([solo],['passed']);
  const {code,result} = invoke(inventoryFile,one);
  assert.equal(code,1);
  assert.deepEqual(result.counts,{...zero,passed:4,failed:1});
  assert.equal(result.firstRed.fixture,solo);
  assert.equal(result.firstRed.receipt.exitCode,1);
  assert.equal(result.firstNonPass.status,'failed');
  assert.equal(result.rooms.allDesignatedFixturesPassed,1);
  assert.equal(invoke(inventoryFile,retry).code,3);
  assert.match(invoke(inventoryFile,one,retry).result.reason,/overlapping.*solo\.cjs/i);
  assert.equal(invoke(inventoryFile,one,one).code,2);
});

test('records pending, incomplete, unrun and unassigned independently, without treating complete room as full suite', t => {
  const {pack,inventoryFile} = setup(t);
  const a = pack([smoke,duet,global],['passed','pending']);
  const b = pack([solo],['incomplete']);
  const before = snapshot([a,b]);
  const {code,result} = invoke(inventoryFile,a,b);
  assert.equal(code,3);
  assert.deepEqual(result.counts,{...zero,passed:1,incomplete:1,pending:1,unrun:1,unassigned:1});
  assert.equal(result.firstNonPass.fixture,solo);
  assert.equal(result.firstNonPass.status,'incomplete');
  assert.equal(result.firstRed,null);
  assert.equal(result.fixtures[2].receipt.index,1);
  assert.equal(result.fixtures[3].receipt,null);
  assert.equal(result.fixtures[4].receipt,null);
  assert.deepEqual(snapshot([a,b]),before);
  assert.equal(invoke(inventoryFile,a,pack([global],['passed'])).code,2);
  assert.equal(invoke(inventoryFile,a,pack([duet],['passed'])).code,2);
  const allRooms = invoke(inventoryFile,pack([solo,duet,duetPCM],['passed','passed','passed']));
  assert.equal(allRooms.code,3);
  assert.equal(allRooms.result.rooms.allDesignatedFixturesPassed,2);
  assert.equal(allRooms.result.counts.unassigned,2);
  const minusDuetPCM = invoke(inventoryFile,pack([smoke,solo,duet,global],['passed','passed','passed','passed']));
  assert.equal(minusDuetPCM.code,3);
  assert.deepEqual(minusDuetPCM.result.rooms,{planned:2,allDesignatedFixturesPassed:1,notPassed:['duet']});
  assert.equal(minusDuetPCM.result.firstNonPass.fixture,duetPCM);
});

test('first recorded red is in canonical order, independent of pack input order and earlier unrun entries', t => {
  const {pack,inventoryFile} = setup(t);
  const timeout = pack([duet],['timeout']);
  const signal = pack([global],['signal']);
  const {code,result} = invoke(inventoryFile,signal,timeout);
  assert.equal(code,1);
  assert.equal(result.firstNonPass.fixture,smoke);
  assert.equal(result.firstNonPass.status,'unassigned');
  assert.equal(result.firstRed.fixture,duet);
  assert.equal(result.firstRed.status,'timeout');
  assert.equal(result.counts.signal,1);
});

test('rejects mixed commit, tree, build, engine, version, launch and deadlines, not just conflicting outcomes', t => {
  const {pack} = setup(t);
  const a = pack([smoke],['passed']);
  const webkit = {...common.launch,environment:{...common.launch.environment,
    QA_BROWSER:'webkit',QA_ENGINE:'webkit',PCM_BROWSER:'webkit'}};
  const edits = [
    {head:'d'.repeat(40)},{tree:'d'.repeat(40)},{build:'d'.repeat(64)},
    {engineVersion:'151.0.1.0'},{engine:'webkit',launch:webkit},
    {launch:{...common.launch,playwright:'1.60.0'}},
    {launch:{...common.launch,environment:{...common.launch.environment,PATH:'/different/path'}}},
    {launch:{...common.launch,browserLauncherSha256:'d'.repeat(64),
      environment:{...common.launch.environment,BROWSER_EXECUTABLE:'/runner/other-chromium'}}},
  ];
  for (const edit of edits)
    assert.throws(() => summarizeUnion(inventory,[a,pack([solo],['passed'],edit)]),/mixed .*launch context/i);
  assert.throws(() => summarizeUnion(inventory,[a,pack([solo],['passed'],{deadlinesMs:[99]})]),/deadline/i);
  assert.throws(() => summarizeUnion(inventory,[pack([solo],['passed'],{
    launch:{...common.launch,environment:{...common.launch.environment,PCM_BROWSER:'webkit'}},
  })]),/engine aliases/i);
});

test('rejects fabricated inventory mappings, noncanonical selection, and all-scope cherry picking', t => {
  const {pack,inventoryFile} = setup(t);
  assert.match(invoke(inventoryFile,pack([global,duet],['passed','passed'])).result.reason,/canonical order/i);
  assert.match(invoke(inventoryFile,pack(['foreign.cjs'],['passed'])).result.reason,/out of inventory/i);
  assert.match(invoke(inventoryFile,pack([smoke,global],['passed','passed'],{scope:'all'})).result.reason,/all-scope/i);
  const some = pack([global],['passed']);
  for (const rooms of [{solo:[smoke]},{solo:[solo],nowDuplicate:[solo]},{duet:[duetPCM,duet]},
    {duet:[duet,duetPCM],solo:[solo]},
    {solo:['foreign.cjs']},{'not valid':[solo]}]) {
    assert.throws(() => summarizeUnion({...inventory,rooms},[some]),/room fixture/i);
  }
  fs.writeFileSync(inventoryFile,JSON.stringify(inventory,null,2) + '\n');
  assert.match(invoke(inventoryFile,some).result.reason,/noncanonical inventory/i);
  fs.writeFileSync(inventoryFile,JSON.stringify(inventory).replace('"rooms":','"rooms":{},"rooms":') + '\n');
  assert.match(invoke(inventoryFile,some).result.reason,/noncanonical inventory/i);
});

test('rechecks original receipts instead of trusting a summary or an altered raw log', t => {
  const {pack,inventoryFile} = setup(t);
  const a = pack([smoke],['passed']);
  fs.appendFileSync(path.join(a,'000000.log'),'changed');
  assert.match(invoke(inventoryFile,a).result.reason,/raw log changed/i);
  const b = pack([solo],['passed']);
  const evidence = path.join(b,'000000.result.json');
  fs.writeFileSync(evidence,fs.readFileSync(evidence,'utf8').replace('"exitCode":0','"exitCode":1'));
  assert.match(invoke(inventoryFile,b).result.reason,/disagrees with process receipt/i);
});
