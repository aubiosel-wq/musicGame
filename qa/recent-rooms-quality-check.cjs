#!/usr/bin/env node
'use strict';
// Independent verification of one local modern-room software receipt.
// No browser, network, learner records, or user profile is opened here.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { lstatSync, readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');

const ROOMS = {
  'root-bass': '/root-bass-transcription.html',
  fugue: '/fugue-answer-atelier.html',
  cadence: '/cadence-workshop.html',
};
const PUBLIC = /^(?:[a-z][a-z0-9-]*\.html|styles\.css|src\/[a-z0-9-]+\.(?:js|css)|assets\/[a-z0-9-]+\.(?:svg|png|jpg|webp|woff2|wav))$/i;
const gitEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 2 ** 22, timeout: 12000,
  env: gitEnv, stdio: ['ignore', 'pipe', 'ignore'] });
const hash = (kind, bytes) => createHash(kind).update(bytes).digest('hex');

function parse(tokens) {
  const values = { samples: '20', dist: 'dist' }, seen = new Set();
  for (let i = 0; i < tokens.length; i += 2) {
    const key = tokens[i].slice(2), val = tokens[i + 1];
    assert.ok(tokens[i].startsWith('--') && ['report', 'tree', 'samples', 'engine', 'dist'].includes(key)
      && !seen.has(key) && val && !val.startsWith('--'), 'unexpected option or missing value');
    values[key] = val;
    seen.add(key);
  }
  values.samples = Number(values.samples);
  assert.ok(values.report && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(values.tree || '')
    && Number.isInteger(values.samples) && values.samples >= 1 && values.samples <= 30
    && (values.engine == null || ['chromium', 'webkit'].includes(values.engine)), 'invalid report verification settings');
  return values;
}

function hold(condition, label) { assert.ok(condition, label); }
function finite(v) { return Number.isFinite(v) && v >= 0; }
function stats(values, row) {
  const sorted = values.slice().sort((a, b) => a - b);
  const pick = p => sorted[Math.ceil(sorted.length * p) - 1];
  assert.equal(row.count, sorted.length, 'trial summary count');
  assert.equal(row.p95MinimumCount, 20, 'p95 threshold');
  assert.equal(row.p50Ms, pick(.5), 'nearest-rank p50');
  assert.equal(row.p95Ms, sorted.length >= 20 ? pick(.95) : null, 'nearest-rank p95 or explicitly absent');
  assert.equal(row.reason, sorted.length >= 20 ? null : 'p95-below-minimum', 'p95 reason');
}

function artifact(tree, dist, alg) {
  const gitRecords = git('ls-tree', '-r', '-z', tree).split('\0').filter(Boolean);
  const tracked = new Map(gitRecords.flatMap(record => {
    const m = /^(100644|100755) blob ([a-f0-9]+)\t([^\n]+)$/.exec(record);
    return m && PUBLIC.test(m[3]) ? [[m[3], m[2]]] : [];
  }));
  const names = ['', 'src/', 'assets/'].flatMap(prefix => {
    const directory = path.resolve(dist, prefix);
    hold(lstatSync(directory).isDirectory(), 'capture directory must not be a symlink');
    return readdirSync(directory, { withFileTypes: true }).map(file => prefix + file.name)
      .filter(name => PUBLIC.test(name));
  }).sort();
  const digest = createHash('sha256');
  let bytes = 0;
  for (const name of names) {
    const file = path.resolve(dist, name);
    hold(lstatSync(file).isFile(), 'public asset must be a real file');
    const data = readFileSync(file);
    const blob = createHash(alg).update('blob ' + data.length + '\0').update(data).digest('hex');
    assert.equal(blob, tracked.get(name), 'captured public file does not match pinned Git blob: ' + name);
    digest.update(name + '\0' + data.length + '\0' + hash('sha256', data) + '\n');
    bytes += data.length;
  }
  // This repository's production build is copy-only. All tracked flat public items
  // are expected in the current scope, not just whichever subset was read.
  assert.deepEqual(names, [...tracked.keys()].sort(), 'pinned flat public scope differs');
  return { sha256: digest.digest('hex'), fileCount: names.length, bytes };
}

function main() {
  const args = parse(process.argv.slice(2));
  const data = JSON.parse(readFileSync(args.report, 'utf8'));
  const alg = git('rev-parse', '--show-object-format').trim();
  assert.equal(git('cat-file', '-t', args.tree).trim(), 'tree', 'pin must designate a Git tree');
  const source = data.source;
  assert.equal(data.mode, 'software-probe');
  assert.equal(data.physicalDeviceIndependentlyVerified, false);
  assert.equal(data.automatedTrustedActions, true);
  assert.equal(data.failure, null);
  assert.equal(data.browser.headed, false);
  hold(['chromium', 'webkit'].includes(data.browser.engine) && data.browser.version, 'browser/version');
  if (args.engine) assert.equal(data.browser.engine, args.engine);
  assert.equal(data.environment.origin, 'ephemeral-loopback');
  assert.equal(data.environment.networkAllowed, 'fixture-origin-GET-only');
  assert.equal(data.environment.ephemeralContextPerTrial, true);
  assert.equal(data.environment.serviceWorkersBlocked, true);
  assert.equal(data.environment.browserHttpCacheDisabled, true);
  assert.deepEqual(data.viewport, { width: 320, height: 568, deviceScaleFactor: 1 });
  assert.equal(source.status, 'verified');
  assert.equal(source.tree, args.tree);
  assert.equal(source.objectFormat, alg);
  assert.equal(source.artifactScope, 'allowlisted-public-flat-files');
  if (source.commit) {
    hold(/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(source.commit), 'commit is not a full object ID');
    assert.equal(git('cat-file', '-t', source.commit).trim(), 'commit');
    assert.equal(git('rev-parse', source.commit + '^{tree}').trim(), args.tree);
  }
  assert.equal(data.fixtureSha256, hash('sha256', git('show', args.tree + ':qa/device-quality-capture.cjs')),
    'report producer bytes differ from the pinned QA fixture');
  assert.equal(source.publicFilesCompared, data.release.fileCount);
  assert.deepEqual(artifact(args.tree, args.dist, alg), data.release);
  assert.equal(data.config.requestedTrialsPerRoom, args.samples);
  assert.deepEqual(data.config.rooms, Object.keys(ROOMS));
  assert.equal(data.config.p95MinimumCount, 20);
  assert.equal(data.lifecycle, null);
  assert.equal(data.lifecycleSkippedReason, 'tempo-route-not-selected');
  assert.deepEqual(data.rooms.map(room => room.id), Object.keys(ROOMS));
  for (const room of data.rooms) {
    assert.equal(room.path, ROOMS[room.id]);
    assert.equal(room.trials.length, args.samples);
    assert.equal(room.successfulTrials, args.samples);
    assert.equal(room.missingOrFailedTrials, 0);
    for (const [index, trial] of room.trials.entries()) {
      assert.equal(trial.trial, index + 1);
      assert.equal(trial.failure, null);
      assert.equal(trial.status, 'ok');
      assert.equal(trial.blockedRequests, 0);
      assert.equal(trial.pageErrors, 0);
      assert.equal(trial.turn.trustedInputObserved, true);
      assert.equal(trial.turn.receiptMissingReason, null);
      hold(trial.entry.resources.requests > 0 && trial.entry.resources.unsuccessfulResponses === 0
        && trial.turn.resources.unsuccessfulResponses === 0, 'loopback GET receipt');
      hold(finite(trial.entry.interactiveMs) && finite(trial.entry.meaningfulMs)
        && trial.entry.interactiveMs >= trial.entry.meaningfulMs, 'actual entry marks');
      hold(finite(trial.turn.dispatchToReadyMs) && finite(trial.turn.observedWindowMs)
        && trial.turn.observedWindowMs >= trial.turn.requestedFrameWindowMs - 2, 'actual bounded post-click window');
      if (trial.turn.trustedEventToReadyMs == null) hold(trial.turn.eventClockMissingReason, 'missing compatible clock reason');
      else hold(trial.turn.trustedEventToReadyMs >= trial.turn.dispatchToReadyMs, 'trusted event clock');
    }
    stats(room.trials.map(t => t.entry.interactiveMs), room.interactiveReady);
    stats(room.trials.map(t => t.turn.dispatchToReadyMs), room.dispatchToReady);
  }
  process.stdout.write(JSON.stringify({
    engine: data.browser.engine, version: data.browser.version, valid: true, scope: 'software-only',
    tree: args.tree, releaseSha256: data.release.sha256, publicFiles: data.release.fileCount,
    trials: Object.fromEntries(data.rooms.map(r => [r.id, r.successfulTrials])),
  }) + '\n');
}

try { main(); }
catch (error) {
  process.stderr.write('Recent-room receipt invalid: ' + String(error.message).split('\n')[0] + '\n');
  process.exitCode = 1;
}
