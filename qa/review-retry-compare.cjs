'use strict';

// Compare two stationary strict-runner packs. Verify them separately instead
// of putting overlapping attempts through the coverage-union path.
const fs = require('node:fs');
const path = require('node:path');
const {parseInventoryBytes, summarizeUnion} = require('./review-shard-union.cjs');

const schema = 'overtone-review-retry-compare-v1';
const limitation = 'This checks supplied stationary packs against one supplied inventory; it does not authenticate attempt authorship, prove chronological order or prove all attempts were retained. A retry never changes the original result or historical totals. Linux/browser software results do not verify device, learner, teaching, degree or AAA acceptance.';
const usage = 'usage: node qa/review-retry-compare.cjs <inventory.json> <first-pack-dir> <retry-pack-dir> [--expect-manifest <sha256>]';
const maxInventoryBytes = 4 * 1024 * 1024;
const sha256 = /^[a-f0-9]{64}$/;
const unsettled = new Set(['pending','unrun','incomplete']);
const check = (ok,reason) => { if (!ok) throw Error(reason); };

function readInventory(filename) {
  const fd = fs.openSync(filename,fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const before = fs.fstatSync(fd);
    check(before.isFile() && before.size <= maxInventoryBytes,'Invalid fixture inventory file');
    const raw = Buffer.allocUnsafe(before.size);
    for (let offset=0; offset<raw.length;) {
      const n = fs.readSync(fd,raw,offset,raw.length-offset,null);
      check(n > 0,'Fixture inventory truncated during read');
      offset += n;
    }
    const after = fs.fstatSync(fd);
    check(before.size === after.size && before.mtimeMs === after.mtimeMs && before.ctimeMs === after.ctimeMs,
      'Fixture inventory changed during read');
    return parseInventoryBytes(raw);
  } finally { fs.closeSync(fd); }
}

function directoryIdentity(directory) {
  const requested = path.resolve(directory);
  check(fs.lstatSync(requested).isDirectory(),'Attempt must be a directory, not a symbolic link');
  const real = fs.realpathSync(requested);
  const stat = fs.lstatSync(real);
  check(stat.isDirectory(),'Attempt path changed while resolving');
  return {real,dev:stat.dev,ino:stat.ino,mtimeMs:stat.mtimeMs,ctimeMs:stat.ctimeMs};
}

const contains = (parent, child) => child.startsWith(parent.endsWith(path.sep) ? parent : parent+path.sep);
const projection = row => row && ({fixture:row.fixture,canonicalIndex:row.index,packIndex:row.packIndex,
  status:row.status,receipt:row.receipt});

function summarizeAttempt(union) {
  const [pack] = union.packs;
  const rows = union.fixtures.filter(row => row.manifestHash === pack.manifestHash);
  const counts = Object.fromEntries(['passed','failed','timeout','signal','error','incomplete','pending','unrun'].map(s => [s,0]));
  for (const row of rows) counts[row.status]++;
  return {rows,summary:{status:pack.status,counts,settled:rows.every(row => !unsettled.has(row.status)),
    firstRed:projection(union.firstRed),firstNonPass:projection(rows.find(row => row.status !== 'passed') ?? null),
    adverse:rows.filter(row => row.status !== 'passed').map(projection)}};
}

function compareExactRetry(inventory, firstDirectory, retryDirectory, expectedManifestHash) {
  check(expectedManifestHash === undefined || (typeof expectedManifestHash === 'string' && sha256.test(expectedManifestHash)),
    'Expected manifest SHA-256 must be 64 lower-case hex digits');
  const a = directoryIdentity(firstDirectory), b = directoryIdentity(retryDirectory);
  check(a.real !== b.real && !(a.dev === b.dev && a.ino === b.ino) &&
    !contains(a.real,b.real) && !contains(b.real,a.real),'Distinct non-nested original and retry directories required');
  const originalUnion = summarizeUnion(inventory,[a.real]);
  const retryUnion = summarizeUnion(inventory,[b.real]);
  for (const original of [a,b]) {
    const current = directoryIdentity(original.real);
    check(Object.keys(original).every(key => original[key] === current[key]),'Attempt directory changed during comparison');
  }
  const [originalPack] = originalUnion.packs, [retryPack] = retryUnion.packs;
  check(originalPack.manifestHash === retryPack.manifestHash,'Original and retry do not share the exact frozen plan');
  const {manifestHash,scope,planned} = originalPack;
  check(expectedManifestHash === undefined || manifestHash === expectedManifestHash,'Frozen manifest does not match supplied pin');
  const original = summarizeAttempt(originalUnion), retry = summarizeAttempt(retryUnion);
  const changes = original.rows.flatMap((row,i) => row.status === retry.rows[i].status ? [] :
    [{fixture:row.fixture,original:projection(row),retry:projection(retry.rows[i])}]);
  const settled = original.summary.settled && retry.summary.settled;
  // Receipt digests can honestly repeat for deterministic fixtures. If the
  // whole pair is byte-indistinguishable, do not present it as an independent
  // rerun; distinct canonical directories alone cannot distinguish a copy.
  const duplicateEvidence = settled && original.rows.every((row,i) =>
    JSON.stringify(row.receipt) === JSON.stringify(retry.rows[i].receipt));
  const status = duplicateEvidence ? 'indistinguishable' : !settled ? 'not-tested' :
    retry.summary.status === 'passed' ? 'retry-passed' : 'retry-failed';
  return {schema,limitation,status,manifestHash,manifestPinVerified:expectedManifestHash !== undefined,
    cohort:originalUnion.cohort,scope,planned,inventory:{sha256:originalUnion.inventorySha256,planned:originalUnion.planned},
    fixtures:original.rows.map(row => row.fixture),original:original.summary,retry:retry.summary,changes};
}

function main(args) {
  try {
    if (args.length === 1 && ['-h','--help'].includes(args[0])) { console.log(usage); return 0; }
    check((args.length === 3 || args.length === 5 && args[3] === '--expect-manifest') &&
      args.slice(0,3).every(arg => arg && !arg.startsWith('--')),usage);
    const result = compareExactRetry(readInventory(args[0]),args[1],args[2],args[4]);
    console.log(JSON.stringify(result,null,2));
    return {'retry-passed':0,'retry-failed':1,indistinguishable:2,'not-tested':3}[result.status];
  } catch (error) {
    console.log(JSON.stringify({schema,limitation,status:'invalid',reason:error.code ?? error.message},null,2));
    return 2;
  }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = {compareExactRetry};
