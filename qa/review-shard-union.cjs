'use strict';

// Read one disjoint set of stationary native QA packs. Historical attempts,
// reruns and engine cohorts remain separate, even when a retry exits zero.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {fixtureDeadline} = require('./browser-suite-deadline.cjs');
const {readRun} = require('./review-shard-state.cjs');

const schema = 'overtone-review-shard-union-v1';
const usage = 'usage: node qa/review-shard-union.cjs <inventory.json> <pack-dir> [<pack-dir> ...]';
const limitation = 'This checks stationary strict-runner packs against the supplied inventory, not Git inventory or receipt authenticity. A fixture pass means exit zero; inspect raw logs for skipped or alternate-engine subcases. Canonical order is not attempt chronology. Device, learner, teaching, degree and AAA acceptance are not measured.';
const smoke = 'smoke-field-studies.cjs';
const fixturePattern = /^[a-z0-9][a-z0-9-]*\.cjs$/;
const roomPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const sha256 = /^[a-f0-9]{64}$/;
const supportedEnv = ['PATH','HOME','TMPDIR','LANG','LC_ALL','TZ','LD_LIBRARY_PATH','NODE_PATH',
  'PLAYWRIGHT_BROWSERS_PATH','BROWSER_EXECUTABLE','QA_PORT','QA_BROWSER','QA_ENGINE','PCM_BROWSER'];
const launchKeys = ['node','nodeExecutable','platform','arch','playwright','playwrightPath',
  'browserLauncherSha256','environment'];
const planKeys = ['head','tree','build','engine','engineVersion','scope','fixtures','deadlinesMs','launch'];
const statuses = ['passed','failed','timeout','signal','error','incomplete','pending','unrun','unassigned'];
const reds = new Set(['failed','timeout','signal','error']);
const isObject = x => x !== null && typeof x === 'object' &&
  [Object.prototype,null].includes(Object.getPrototypeOf(x));
const matches = (x, pattern) => typeof x === 'string' && pattern.test(x);
const check = (ok, message) => { if (!ok) throw Error(message); };
const hasKeys = (x, keys) => isObject(x) && Object.keys(x).length === keys.length &&
  keys.every(key => Object.hasOwn(x,key));
const launchText = x => typeof x === 'string' && x.length > 0 && x.length <= 4096 && !/[\x00-\x1f]/.test(x);
const digest = x => createHash('sha256').update(x).digest('hex');
const sortObject = x => Object.fromEntries(Object.entries(x).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0));

function validateInventory(inventory) {
  check(hasKeys(inventory,['plannedFixtures','rooms']), 'Invalid fixture inventory shape');
  const {plannedFixtures:names,rooms} = inventory;
  check(Array.isArray(names) && names.length <= 10000 && names[0] === smoke &&
    Array.from(names).every(name => matches(name,fixturePattern)) && new Set(names).size === names.length,
    'Invalid ordered fixture inventory');
  const indexByName = new Map(names.map((name,index) => [name,index]));
  check(isObject(rooms) && Object.keys(rooms).length > 0 && Object.keys(rooms).length < names.length,
    'Invalid room inventory');
  const assignedToRoom = new Set();
  let expected = 1; // Room fixtures are the contiguous prefix immediately after smoke.
  for (const [room,fixtures] of Object.entries(rooms)) {
    check(matches(room,roomPattern) && Array.isArray(fixtures) && fixtures.length > 0 && fixtures.length < names.length,
      'Invalid designated room fixtures');
    for (const name of fixtures) {
      check(expected < names.length && names[expected] === name,
        'Unknown, duplicate, global or unordered room fixture');
      expected++;
      assignedToRoom.add(name);
    }
  }
  return {names,rooms,indexByName,designated:assignedToRoom};
}

function launchIdentity(plan) {
  const launch = plan.launch;
  check(hasKeys(launch,launchKeys) && launchKeys.slice(0,6).every(key => launchText(launch[key])) &&
    path.isAbsolute(launch.nodeExecutable) && path.isAbsolute(launch.playwrightPath) &&
    isObject(launch.environment), 'Invalid strict-runner launch context');
  const {QA_PORT:port,...environment} = launch.environment;
  check(Object.entries(environment).every(([key,value]) => supportedEnv.includes(key) && typeof value === 'string' &&
      value.length <= 16384 && !value.includes('\0')) &&
    ['QA_BROWSER','QA_ENGINE','PCM_BROWSER'].every(key => environment[key] === plan.engine) &&
    (port === undefined || matches(port,/^[0-9]+$/) && Number(port) >= 1025 && Number(port) <= 65535),
  'Invalid strict-runner engine aliases or launch environment');
  check(environment.BROWSER_EXECUTABLE ? matches(launch.browserLauncherSha256,sha256) :
    launch.browserLauncherSha256 === null, 'Invalid browser launcher identity');
  // Ports keep independent localhost runs from colliding. Every other frozen
  // launch field must agree; paths and environment values are not printed.
  return {hash:digest(JSON.stringify(sortObject({...launch,environment:sortObject(environment)}))),port:port ?? null};
}

function summarizeUnion(inventory, directories) {
  const {names,rooms,indexByName,designated} = validateInventory(inventory);
  check(Array.isArray(directories) && directories.length > 0 && directories.length <= names.length &&
    Array.from(directories).every(directory => typeof directory === 'string' && directory.length > 0),
  'Expected one or more pack directories');
  const roomEntries = Object.entries(rooms);
  const fixtures = names.map((fixture,index) => ({index,fixture,status:'unassigned',manifestHash:null,packIndex:null,receipt:null}));
  let cohort = null;
  const packs = [];
  for (const directory of directories) {
    const run = readRun(directory);
    const {plan,manifestHash} = run;
    check(hasKeys(plan,planKeys) && ['all','selected'].includes(plan.scope) &&
      Array.isArray(plan.deadlinesMs) && plan.deadlinesMs.length === plan.fixtures.length,
    'Unsupported strict-runner plan');
    if (plan.scope === 'all')
      check(plan.fixtures.length === names.length && plan.fixtures.every((fixture,index) => fixture === names[index]),
        'All-scope pack does not match the full ordered inventory');
    const {hash,port} = launchIdentity(plan);
    const {head,tree,build,engine,engineVersion} = plan;
    const identity = {head,tree,build,engine,engineVersion,launchSha256IgnoringQaPort:hash};
    check(cohort === null || Object.keys(identity).every(key => cohort[key] === identity[key]),
      'Mixed commit, tree, build, engine, browser version or launch context');
    cohort = identity;
    let previous = -1;
    for (const [packIndex,name] of plan.fixtures.entries()) {
      const index = indexByName.get(name);
      check(index > previous, 'Pack fixture is out of inventory or not in canonical order: ' + name);
      check(plan.deadlinesMs[packIndex] === fixtureDeadline(name,roomEntries.length),
        'Fixture plan deadline differs from supplied inventory: ' + name);
      check(fixtures[index].manifestHash === null, 'Overlapping pack declarations: ' + name);
      previous = index;
      const terminal = run.results[packIndex] ?? null;
      const pending = run.pending?.index === packIndex ? run.pending : null;
      fixtures[index] = {index,fixture:name,status:terminal?.status ?? (pending ? 'pending' : 'unrun'),
        manifestHash,packIndex,receipt:terminal ?? pending};
    }
    packs.push({manifestHash,scope:plan.scope,qaPort:port,planned:plan.fixtures.length,
      firstCanonicalIndex:indexByName.get(plan.fixtures[0]),status:run.status});
  }
  packs.sort((a,b) => a.firstCanonicalIndex - b.firstCanonicalIndex);
  const counts = Object.fromEntries(statuses.map(status => [status,0]));
  for (const {status} of fixtures) counts[status]++;
  const firstRed = fixtures.find(row => reds.has(row.status)) ?? null;
  const firstNonPass = fixtures.find(row => row.status !== 'passed') ?? null;
  const notPassedRooms = roomEntries.filter(([,names]) =>
    names.some(name => fixtures[indexByName.get(name)].status !== 'passed')).map(([name]) => name);
  const status = firstRed ? 'failed' : firstNonPass ? 'not-tested' : 'passed';
  return {schema,limitation,status,cohort,inventorySha256:digest(inventoryBytes(inventory)),
    planned:names.length,counts,
    rooms:{planned:roomEntries.length,allDesignatedFixturesPassed:roomEntries.length-notPassedRooms.length,notPassed:notPassedRooms},
    globalFixtures:names.filter(name => !designated.has(name)),
    firstRed,firstNonPass,packs,fixtures};
}

const inventoryBytes = value => Buffer.from(JSON.stringify(value) + '\n');
function parseInventoryBytes(bytes) {
  check(Buffer.isBuffer(bytes) && bytes.length <= 4 * 1024 * 1024, 'Invalid fixture inventory bytes');
  const inventory = JSON.parse(bytes.toString('utf8'));
  check(bytes.equals(inventoryBytes(inventory)),
    'Use unedited node qa/run-all.cjs --list-fixtures output (noncanonical inventory)');
  validateInventory(inventory);
  return inventory;
}

function readInventory(filename) {
  const fd = fs.openSync(filename,fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const before = fs.fstatSync(fd);
    check(before.isFile() && before.size <= 4 * 1024 * 1024, 'Invalid fixture inventory file');
    const bytes = Buffer.allocUnsafe(before.size);
    for (let offset = 0; offset < bytes.length;) {
      const count = fs.readSync(fd,bytes,offset,bytes.length-offset,null);
      check(count > 0, 'Fixture inventory truncated during read');
      offset += count;
    }
    const after = fs.fstatSync(fd);
    check(before.size === after.size && before.ctimeMs === after.ctimeMs && before.mtimeMs === after.mtimeMs,
      'Fixture inventory changed during read');
    return parseInventoryBytes(bytes);
  } finally { fs.closeSync(fd); }
}

function main(args) {
  try {
    if (args.length === 1 && ['--help','-h'].includes(args[0])) {
      console.log(usage);
      return 0;
    }
    check(args.length >= 2 && args.every(arg => arg && !arg.startsWith('--')), usage);
    const result = summarizeUnion(readInventory(args[0]),args.slice(1));
    console.log(JSON.stringify(result,null,2));
    return {passed:0,failed:1,'not-tested':3}[result.status];
  } catch (error) {
    console.log(JSON.stringify({schema,limitation,status:'invalid',reason:error.code ?? error.message},null,2));
    return 2;
  }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = {summarizeUnion,validateInventory,parseInventoryBytes};
