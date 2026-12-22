'use strict';

// Local execution evidence, not signed attestation. Use one private evidence
// directory per attempt, on a filesystem supporting hard links and directory fsync.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const timing = require('./first-player-timing-receipt.cjs');

const schema = 'overtone-review-shards-v1';
const planName = 'plan.json';
const fixturePattern = /^[a-z0-9][a-z0-9-]*\.cjs$/;
const objectId = /^[0-9a-f]{40}$/;
const fingerprint = /^[0-9a-f]{64}$/;
const tokenPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const stagePattern = /^\.pending-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const ownerPattern = /^\.owner-(\d{6})\.json$/;
const releasePattern = /^\.release-(\d{6})\.json$/;
const outcomes = ['passed', 'failed', 'timeout', 'signal', 'error', 'incomplete'];
const maxJson = 4 * 1024 * 1024;
const maxLog = 64 * 1024 * 1024;

const check = (ok, message) => { if (!ok) throw new Error(message); };
const number = i => String(i).padStart(6, '0');
const names = index => ({
  start: number(index) + '.start.json',
  result: number(index) + '.result.json',
  log: number(index) + '.log',
});
const matches = (value, pattern) => typeof value === 'string' && pattern.test(value);

function ordered(value) {
  if (value === null || ['boolean', 'string'].includes(typeof value)) return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (Array.isArray(value)) return Array.from(value, ordered);
  if (value && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null))
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])]));
  throw Error('Review plan data must be JSON compatible');
}
const serialize = value => JSON.stringify(ordered(value)) + '\n';
const agrees = (a, b) => serialize(a) === serialize(b);

function normalizePlan(plan) {
  check(plan && matches(plan.head, objectId) && matches(plan.tree, objectId) && matches(plan.build, fingerprint),
    'Review plan requires exact head, tree and SHA-256 build identity');
  check(['chromium','webkit'].includes(plan.engine) &&
    matches(plan.engineVersion, /^[0-9][A-Za-z0-9.+_ -]{0,79}$/), 'Review plan requires actual browser engine and version');
  const fixtures = plan.fixtures;
  check(Array.isArray(fixtures) && fixtures.length > 0 && fixtures.length <= 10000 &&
    Array.from(fixtures).every(name => matches(name, fixturePattern)) && new Set(fixtures).size === fixtures.length,
    'Review plan requires unique ordered fixture basenames');
  return ordered(plan);
}

function syncDirectory(dir) {
  const fd = fs.openSync(dir, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY);
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}

function publish(dir, name, value) {
  const temp = path.join(dir, '.pending-' + randomUUID());
  const file = path.join(dir, name);
  const fd = fs.openSync(temp, 'wx', 0o600);
  try {
    try {
      fs.writeFileSync(fd, serialize(value));
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    // Rename would replace an existing receipt. Hard-link publication cannot.
    fs.linkSync(temp, file);
    syncDirectory(dir);
  } finally {
    fs.unlinkSync(temp);
  }
}

function has(dir, name) {
  try { fs.lstatSync(path.join(dir, name)); return true; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}

function readRegular(dir, name, limit, read, durable = false, sealedLog = durable) {
  const fd = fs.openSync(path.join(dir, name), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const before = fs.fstatSync(fd);
    // A killed writer can leave its staging hard link after the authoritative
    // JSON name was synced. Accept that case for JSON only, not raw logs.
    check(before.isFile() && (!sealedLog || before.nlink === 1) && before.size <= limit,
      'Invalid evidence file: ' + name);
    if (durable) fs.fsyncSync(fd);
    const value = read(fd, before.size);
    const after = fs.fstatSync(fd);
    check(before.size === after.size && before.mtimeMs === after.mtimeMs && (!sealedLog || before.ctimeMs === after.ctimeMs),
      'Evidence changed while reading: ' + name);
    return value;
  } finally { fs.closeSync(fd); }
}
function readJSON(dir, name) {
  return readRegular(dir, name, maxJson, fd => JSON.parse(fs.readFileSync(fd, 'utf8')));
}
function inspectLog(dir, name, durable = true, timingEngine = null) {
  return readRegular(dir, name, maxLog, (fd, size) => {
    const hash = createHash('sha256');
    const chunk = Buffer.allocUnsafe(65536);
    const timingBytes = timingEngine && size <= timing.timingLogLimit ? Buffer.allocUnsafe(size) : null;
    let left = size;
    while (left > 0) {
      const read = fs.readSync(fd, chunk, 0, Math.min(chunk.length, left), null);
      check(read > 0, 'Evidence truncated while reading: ' + name);
      hash.update(chunk.subarray(0, read));
      if (timingBytes) chunk.copy(timingBytes,size-left,0,read);
      left -= read;
    }
    return { name, bytes:size, sha256:hash.digest('hex'), ...(timingEngine ?
      { timingMarker:timing.hasTimingMarker(timingBytes,timingEngine) } : {}) };
  }, durable, true);
}

function readCanonicalJSON(dir, name) {
  return readRegular(dir, name, maxJson, (fd, size) => {
    const bytes = Buffer.allocUnsafe(size);
    for (let offset = 0; offset < size;) {
      const count = fs.readSync(fd, bytes, offset, size - offset, null);
      check(count > 0, 'Evidence truncated while reading: ' + name);
      offset += count;
    }
    const value = JSON.parse(bytes.toString('utf8'));
    check(bytes.equals(Buffer.from(serialize(value))), 'Non-canonical evidence JSON: ' + name);
    return value;
  });
}

function pidIdentity(pid) {
  // Optional Linux process lifetime evidence. Fallback is conservative:
  // a PID that could be live always prevents takeover.
  if (process.platform !== 'linux') return null;
  try {
    const boot = fs.readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim();
    const stat = fs.readFileSync('/proc/' + pid + '/stat','utf8');
    const fields = stat.slice(stat.lastIndexOf(')') + 2).trim().split(/\s+/);
    const start = fields[19]; // kernel stat field 22; the sliced array starts at field 3
    return matches(boot, tokenPattern) && matches(start, /^\d+$/) ? {boot,start} : null;
  } catch { return null; }
}
function stillOwned(owner) {
  if (owner.host !== os.hostname()) return true;
  try { process.kill(owner.pid, 0); }
  catch (error) { if (error.code === 'ESRCH') return false; return true; }
  const current = pidIdentity(owner.pid);
  return !current || !owner.identity || agrees(current, owner.identity);
}

function acquire(dir) {
  // Never remove a stale lock name. Two contenders can observe a killed owner;
  // only one can exclusively publish the next immutable generation.
  for (let spin = 0; spin < 50; spin++) {
    const owners = fs.readdirSync(dir).filter(name => ownerPattern.test(name)).sort();
    check(owners.length < 999999, 'Review owner generation limit exceeded');
    check(owners.every((n,i) => n === '.owner-' + number(i) + '.json'), 'Broken owner generation sequence');
    if (owners.length) {
      const i = owners.length - 1;
      const owner = readJSON(dir, owners[i]);
      check(owner && matches(owner.token, tokenPattern) && Number.isSafeInteger(owner.pid) && owner.pid > 0 &&
        typeof owner.host === 'string' && owner.host.length > 0, 'Invalid review owner identity');
      const release = '.release-' + number(i) + '.json';
      if (has(dir, release)) {
        check(agrees(readJSON(dir, release), { token:owner.token }), 'Invalid review owner release');
      } else {
        check(!stillOwned(owner), 'Review evidence directory is already in use by a live or non-local writer');
      }
    }
    const owner = { token:randomUUID(), pid:process.pid, host:os.hostname(), identity:pidIdentity(process.pid) };
    const generation = number(owners.length);
    try { publish(dir, '.owner-' + generation + '.json', owner); }
    catch (error) { if (error.code === 'EEXIST') continue; throw error; }
    return () => publish(dir, '.release-' + generation + '.json', { token:owner.token });
  }
  throw Error('Concurrent review writers did not settle');
}

function validateOutcome(status, exitCode, signal, detail, fixture) {
  check(outcomes.includes(status) &&
    (exitCode === null || (Number.isSafeInteger(exitCode) && exitCode >= 0 && exitCode <= 255)) &&
    (signal === null || matches(signal, /^SIG[A-Z0-9]{1,20}$/)) &&
    (detail === null || (typeof detail === 'string' && detail.length <= 1000)), 'Invalid fixture outcome metadata');
  check((status !== 'passed' || (exitCode === 0 && signal === null)) &&
    (status !== 'failed' || (exitCode > 0 && signal === null)) &&
    (status !== 'signal' || (exitCode === null && signal !== null)) &&
    (status !== 'incomplete' || signal === null && (exitCode === null ||
      (timing.isTimingFixture(fixture) && exitCode === 2 && detail === timing.marker))) &&
    (status !== 'timeout' || exitCode === null) && (status !== 'error' || exitCode !== 0),
    'Fixture status disagrees with process receipt');
}

function load(dir, plan, manifestHash, {readRow = readJSON, durable = true} = {}) {
  const saved = new Set(fs.readdirSync(dir).filter(name => name !== planName &&
    !stagePattern.test(name) && !ownerPattern.test(name) && !releasePattern.test(name)));
  const results = [];
  let pending = null;
  for (let index = 0; index < plan.fixtures.length; index++) {
    const name = names(index);
    if (!saved.delete(name.start)) break;
    const fixture = plan.fixtures[index];
    const start = readRow(dir,name.start);
    const expected = { manifestHash,index,fixture };
    check(agrees(start, expected), 'Fixture start differs from review plan: ' + name.start);
    const raw = saved.delete(name.log);
    if (!saved.delete(name.result)) {
      pending = start;
      break;
    }
    const result = readRow(dir,name.result);
    validateOutcome(result.status,result.exitCode,result.signal,result.detail,fixture);
    const declaredTiming = result.status === 'incomplete' && result.exitCode === 2;
    let log = null;
    if (declaredTiming || result.status !== 'incomplete' || result.log !== null) {
      check(raw, 'Fixture receipt has no raw log: ' + name.result);
      const {timingMarker,...digest} = inspectLog(dir,name.log,durable,declaredTiming ? plan.engine : null);
      check(!declaredTiming || timingMarker, 'Fixture receipt has no valid timing evidence: ' + name.result);
      log = digest;
    }
    check(agrees(result, { ...expected, status:result.status,exitCode:result.exitCode,
      signal:result.signal, detail:result.detail, log }), 'Fixture receipt or raw log changed: ' + name.result);
    results.push(result);
  }
  check(saved.size === 0, 'Unexpected evidence entries or missing earlier fixture receipt: ' + [...saved].join(', '));
  return {results,pending};
}

function stateOf(manifestHash, plan, results, pending) {
  const counts = Object.fromEntries(outcomes.map(status => [status,0]));
  for (const row of results) counts[row.status]++;
  const firstRed = results.find(row => row.status !== 'passed' && row.status !== 'incomplete') ?? null;
  const notRun = plan.fixtures.slice(results.length + (pending ? 1 : 0));
  const status = firstRed ? 'failed' : counts.passed === plan.fixtures.length ? 'passed' : 'not-tested';
  return {manifestHash,plan,results,pending,counts,firstRed,notRun,status};
}

// Inspect a stationary exported pack, not a concurrent run. No owner/release,
// fsync, recovery, or writing; an unfinished start remains unfinished.
function readRun(directory, expectedManifestHash) {
  check(expectedManifestHash === undefined || matches(expectedManifestHash, fingerprint), 'Expected manifest SHA-256 must be 64 lower-case hex digits');
  const requested = path.resolve(directory);
  check(fs.lstatSync(requested).isDirectory(), 'Review evidence path must be a directory, not a symlink');
  const dir = fs.realpathSync(requested);
  const before = fs.lstatSync(dir);
  const manifest = readCanonicalJSON(dir,planName);
  const plan = normalizePlan(manifest?.plan);
  check(manifest.schema === schema && agrees(manifest,{schema,plan}), 'Invalid review manifest schema');
  const manifestHash = createHash('sha256').update(serialize(manifest)).digest('hex');
  check(expectedManifestHash === undefined || expectedManifestHash === manifestHash, 'Manifest SHA-256 does not match the supplied pin');
  const {results,pending} = load(dir,plan,manifestHash,{
    readRow:readCanonicalJSON,
    durable:false,
  });
  const after = fs.lstatSync(dir);
  check(before.dev === after.dev && before.ino === after.ino && before.mtimeMs === after.mtimeMs &&
    before.ctimeMs === after.ctimeMs, 'Evidence directory changed while reading; inspect a stationary export');
  return stateOf(manifestHash,plan,results,pending);
}

function openRun(directory, immutablePlan) {
  const plan = normalizePlan(immutablePlan);
  const manifest = {schema,plan};
  const bytes = serialize(manifest);
  check(Buffer.byteLength(bytes) <= maxJson, 'Review plan exceeds evidence size budget');
  const manifestHash = createHash('sha256').update(bytes).digest('hex');
  const requested = path.resolve(directory);
  // The caller must provide an existing private parent and one attempt path.
  try { fs.mkdirSync(requested, {mode:0o700}); syncDirectory(path.dirname(requested)); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  check(fs.lstatSync(requested).isDirectory(), 'Review evidence path must be a directory, not a symlink');
  const dir = fs.realpathSync(requested);
  const release = acquire(dir);
  let closed = false;
  try {
    if (!has(dir, planName)) {
      check(fs.readdirSync(dir).every(name => ownerPattern.test(name) || releasePattern.test(name) || stagePattern.test(name)),
        'Review manifest missing from existing evidence directory');
      publish(dir,planName,manifest);
    } else {
      check(agrees(readJSON(dir,planName),manifest), 'Frozen review plan, build or browser does not match');
    }
    const {results,pending:orphan} = load(dir,plan,manifestHash);
    let pending = orphan;
    function finalize({index,status,exitCode,signal = null,detail = null}, interrupted) {
      check(!closed && pending && index === pending.index, 'No matching active fixture for receipt');
      validateOutcome(status,exitCode,signal,detail,pending.fixture);
      const name = names(index);
      // A prior invocation killed before a terminal receipt may leave a live
      // orphan writing its old log. Never attach its digest as settled evidence.
      let log = null;
      if (!interrupted) {
        const checkTiming = timing.isTimingFixture(pending.fixture) && exitCode === 2 && signal === null;
        const {timingMarker,...digest} = inspectLog(dir,name.log,true,checkTiming ? plan.engine : null);
        check(!checkTiming || status !== 'incomplete' || timingMarker,
          'Fixture receipt has no valid timing evidence: ' + name.result);
        // Worker status and its actual numeric code come over supervisor IPC.
        // Only then may a literal marker in the sealed bytes refine failure to
        // incomplete; never promote a pass or alter a signal/timeout.
        if (checkTiming && status === 'failed' && timingMarker) {
          status = 'incomplete';
          detail = timing.marker;
        }
        log = digest;
      }
      const row = {...pending,status,exitCode,signal,detail,log};
      publish(dir,name.result,row);
      results.push(row);
      pending = null;
      return structuredClone(row);
    }
    if (pending) finalize({index:pending.index,status:'incomplete',exitCode:null,
      detail:'unterminated previous invocation'}, true);
    return {
      get state() {
        return structuredClone(stateOf(manifestHash,plan,results,pending));
      },
      begin() {
        check(!closed && !pending, 'Cannot start another fixture while a fixture is pending or the run is closed');
        const index = results.length;
        if (index === plan.fixtures.length) return null;
        const fixture = plan.fixtures[index];
        const name = names(index);
        check(!has(dir,name.log) && !has(dir,name.result), 'Fixture evidence already exists: ' + fixture);
        const start = {manifestHash,index,fixture};
        publish(dir,name.start,start);
        pending = start;
        return { index,fixture,logPath:path.join(dir,name.log) };
      },
      finish(receipt) { return finalize(receipt,false); },
      close() {
        if (closed) return;
        release();
        closed = true;
      }
    };
  } catch (error) {
    release();
    throw error;
  }
}
module.exports = {openRun,readRun};
