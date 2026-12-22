'use strict';

// Compare captured run-all.cjs receipts without rerunning or mutating them.
// Manifest order is evidence order, not a timestamp or an attestation of completeness.
const { createHash } = require('node:crypto');
const { closeSync, constants, fstatSync, openSync, readFileSync, realpathSync } = require('node:fs');
const { dirname, isAbsolute, relative, resolve, sep } = require('node:path');
const timing = require('./first-player-timing-receipt.cjs');

const schema = 'overtone-browser-review-v1';
const suffix = 'This checks supplied Linux/browser software receipts, not device, learner, teaching, degree or AAA quality.';
const maxLogBytes = 64 * 1024 * 1024;
const patterns = {
  sha: /^[a-f0-9]{40}$/,
  id: /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/,
  room: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  fixture: /^[a-z0-9][a-z0-9-]*\.cjs$/,
  version: /^[0-9][A-Za-z0-9.+_ -]{0,79}$/,
};
const prefixes = {
  footer: 'Browser fixture receipt: ',
  rooms: 'Passed scene-specific fixtures: ',
  provenance: 'Browser fixture provenance: ',
};
const has = (x, k) => Object.hasOwn(x, k);
const plain = x => x && typeof x === 'object' && !Array.isArray(x);
const match = (value, pattern) => typeof value === 'string' && pattern.test(value);
const unique = items => new Set(items).size === items.length;
const relativeLog = value => typeof value === 'string' && value.length > 0 && !isAbsolute(value) &&
  !/[\x00-\x1f:\\]/.test(value) && !value.split('/').includes('..');
const count = n => Number.isSafeInteger(n) && n >= 0;
const expect = (valid, reason) => { if (!valid) throw Error(reason); };

function normalize(input) {
  expect(plain(input) && Array.isArray(input.attempts) && input.attempts.length > 0, 'expected attempts array');
  const attempts = input.attempts.map((a, i) => {
    expect(plain(a) && match(a.id, patterns.id), 'invalid attempt id at index ' + i);
    expect(match(a.commit, patterns.sha), a.id + ': exact 40-digit commit SHA required');
    expect(a.engine === 'chromium' || a.engine === 'webkit', a.id + ': Chromium/WebKit engine required');
    expect(match(a.engineVersion, patterns.version), a.id + ': explicit engine version required');
    expect(a.scope === 'all' || a.scope === 'selected', a.id + ': invalid scope');
    const rooms = a.selectedRooms ?? [];
    expect(Array.isArray(rooms) && rooms.every(v => match(v, patterns.room)) && unique(rooms) &&
      (a.scope === 'all' ? rooms.length === 0 : rooms.length > 0), a.id + ': invalid selectedRooms');
    expect(a.exitCode === null || (count(a.exitCode) && a.exitCode <= 255), a.id + ': exitCode must be integer or null');
    expect(relativeLog(a.log), a.id + ': log path must stay under manifest directory');
    return { id:a.id, commit:a.commit, engine:a.engine, engineVersion:a.engineVersion,
      scope:a.scope, selectedRooms:[...rooms].sort(), exitCode:a.exitCode, log:a.log };
  });
  expect(unique(attempts.map(a => a.id)), 'duplicate attempt id; no attempt was overwritten');
  return attempts;
}

function observe(raw) {
  const headers = [], diagnostic = [], problems = [];
  const tagged = { footer:[], rooms:[], provenance:[] };
  const lines = raw.split('\n').map(line => line.endsWith('\r') ? line.slice(0,-1) : line);
  lines.forEach((line, i) => {
    for (const [k, prefix] of Object.entries(prefixes)) {
      if (line.startsWith(prefix.trimEnd())) tagged[k].push({ value:line.slice(prefix.length), line:i + 1 });
    }
    const header = /^=== ([a-z0-9][a-z0-9-]*\.cjs) ===$/.exec(line);
    if (header) headers.push({name:header[1], line:i + 1});
    if (line.startsWith('Browser fixture ') && !line.startsWith('Browser fixture receipt:') &&
        !line.startsWith('Browser fixture provenance:')) {
      const red = /^Browser fixture (timeout|error|signal|failed|incomplete): ([a-z0-9][a-z0-9-]*\.cjs) \(([^\r\n()]*)\)$/.exec(line);
      if (red) diagnostic.push({outcome:red[1], name:red[2], detail:red[3], line:i + 1});
      else problems.push('malformed fixture diagnostic at line ' + (i + 1));
    }
  });
  return { headers, diagnostic, problems, tagged, lines };
}

function validateProvenance(a, o) {
  const found = o.tagged.provenance;
  expect(found.length <= 1, 'multiple provenance lines');
  if (found.length === 0) return {kind:'caller-declared', tree:null, plannedFixtures:null, planVerified:false};
  const row = found[0];
  const p = JSON.parse(row.value);
  expect(plain(p) && p.commit === a.commit && p.engine === a.engine && p.engineVersion === a.engineVersion,
    'provenance disagrees with declared commit or browser');
  expect(match(p.tree, patterns.sha) && p.clean === true, 'invalid or dirty checkout provenance');
  expect(o.headers.every(h => h.line > row.line), 'provenance appears after fixture launch');
  const hasPlan = ['scope','selectedRooms','plannedFixtures'];
  if (!hasPlan.some(k => has(p,k))) return {kind:'runner-checkout', tree:p.tree, plannedFixtures:null, planVerified:false};
  expect(hasPlan.every(k => has(p,k)) && p.scope === a.scope && Array.isArray(p.selectedRooms) &&
    p.selectedRooms.length === a.selectedRooms.length && p.selectedRooms.every((id,i) => a.selectedRooms[i] === id),
    'provenance scope or selected room IDs disagree with declaration');
  const plan = p.plannedFixtures;
  expect(Array.isArray(plan) && plan[0] === 'smoke-field-studies.cjs' && unique(plan) &&
    plan.every(n => match(n, patterns.fixture)) && o.headers.every((h,i) => h.name === plan[i]),
    'invalid provenance plan or a started fixture is out of order');
  return {kind:'runner-checkout', tree:p.tree, plannedFixtures:plan, planVerified:false};
}

function verifyRows(footer, o, a) {
  expect(Array.isArray(footer.checks) && Array.isArray(footer.notRun) && footer.checks.length > 0,
    'missing checks or notRun list');
  const checks = footer.checks;
  const planned = [...checks.map(row => row?.name), ...footer.notRun];
  expect(planned[0] === 'smoke-field-studies.cjs' && unique(planned) && planned.every(n => match(n, patterns.fixture)),
    'duplicate or invalid fixture names or missing campus smoke start');
  expect(o.headers.length === checks.length && checks.every((row, i) => row.name === o.headers[i].name),
    'fixture headers do not match ordered checks');
  const doNotAccept = new Set(['error','timeout','signal','failed','incomplete']);
  const seen = new Set();
  for (const [i, row] of checks.entries()) {
    expect(plain(row) && (row.outcome === 'passed' || doNotAccept.has(row.outcome)), 'unknown fixture outcome');
    if (row.outcome === 'passed') {
      expect(!has(row,'detail'), 'successful fixture has unexpected problem detail');
      continue;
    }
    const detailMatches = row.outcome === 'incomplete' ? timing.isTimingFixture(row.name) && row.detail === 2 && a.scope === 'all' :
      row.outcome === 'failed' ? count(row.detail) && row.detail > 0 && row.detail <= 255 :
      row.outcome === 'timeout' ? row.detail === 'ETIMEDOUT' :
      typeof row.detail === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(row.detail);
    expect(detailMatches, 'missing or invalid detail for ' + row.name);
    const candidates = o.diagnostic.filter(d => d.name === row.name);
    const red = candidates[0];
    expect(candidates.length === 1 && red.outcome === row.outcome && red.detail === String(row.detail) &&
      red.line > o.headers[i].line && (i + 1 === checks.length || red.line < o.headers[i + 1].line),
      'diagnostic does not match footer for ' + row.name);
    if (row.outcome === 'incomplete') {
      const fixtureOutput = o.lines.slice(o.headers[i].line,red.line-1).join('\n') + '\n';
      expect(timing.hasTimingMarker(fixtureOutput,a.engine), 'missing or invalid timing witness for ' + row.name);
    }
    seen.add(red.name);
  }
  expect(o.diagnostic.every(d => seen.has(d.name)), 'extra or contradictory fixture diagnostics');
  expect(!footer.notRun.length || checks.at(-1).outcome !== 'passed', 'unexplained untested suffix');
  return planned;
}

function parseAttempt(a, bytes) {
  const raw = bytes.toString('utf8');
  const fingerprint = createHash('sha256').update(bytes).digest('hex');
  const o = observe(raw);
  const out = { ...a, fingerprint, provenance:null, result:'invalid', reason:null, summary:null,
    diagnostics:o.diagnostic, observedStarts:o.headers, duplicateOf:null };
  try {
    expect(o.problems.length === 0, o.problems.join('; '));
    out.provenance = validateProvenance(a, o);
    const { footer, rooms } = o.tagged;
    expect(footer.length <= 1 && rooms.length <= 1, 'multiple receipt or count lines: retain attempts separately');
    if (footer.length === 0) {
      out.result = 'not-tested';
      out.reason = 'no final runner receipt; starts and diagnostics are not verified completions';
      return out;
    }
    const f = JSON.parse(footer[0].value);
    expect(plain(f) && f.scope === a.scope, 'receipt scope disagrees with manifest');
    expect(count(f.requiredRooms) && f.requiredRooms > 0 && count(f.passedRooms) && f.passedRooms <= f.requiredRooms &&
      (a.scope !== 'selected' || a.selectedRooms.length === f.requiredRooms), 'invalid required or passed room count');
    expect(rooms.length === 1 && rooms[0].value === f.passedRooms + '/' + f.requiredRooms &&
      rooms[0].line < footer[0].line && [...o.headers, ...o.diagnostic].every(x => x.line < rooms[0].line),
      'missing or inconsistent terminal room-count line');
    const planned = verifyRows(f, o, a);
    const declaredPlan = out.provenance.plannedFixtures;
    expect(declaredPlan === null || (declaredPlan.length === planned.length &&
      declaredPlan.every((name,i) => planned[i] === name)), 'footer coverage disagrees with provenance plan');
    out.provenance.planVerified = declaredPlan !== null;
    const outcomes = Object.fromEntries(['passed','failed','timeout','error','signal'].map(k => [k,0]));
    for (const row of f.checks) outcomes[row.outcome] = (outcomes[row.outcome] ?? 0) + 1;
    const runnablePasses = outcomes.passed - (f.checks[0].outcome === 'passed' ? 1 : 0);
    expect(planned.length >= f.requiredRooms + 1 && f.passedRooms <= runnablePasses, 'rooms cannot outnumber fixture evidence');
    const computedOK = !f.notRun.length && outcomes.passed === planned.length;
    expect(f.ok === computedOK && (!computedOK || f.passedRooms === f.requiredRooms), 'inconsistent completion flag or room count');
    if (a.exitCode !== null) expect(a.exitCode === (computedOK ? 0 : 1), 'runner receipt disagrees with process exit code');
    out.summary = { requiredRooms:f.requiredRooms, passedRooms:f.passedRooms, plannedFixtures:planned.length,
      outcomes:{...outcomes, notRun:f.notRun.length}, checks:f.checks.map(({name,outcome,detail}) =>
        detail === undefined ? {name,outcome} : {name,outcome,detail}), notRun:[...f.notRun] };
    if (a.exitCode === null) {
      out.result = 'not-tested';
      out.reason = 'process exit status unavailable; receipt is not a confirmed completion';
    } else {
      out.result = computedOK ? 'passed' : outcomes.failed ? 'failed' :
        outcomes.timeout || outcomes.error || outcomes.signal ? 'blocked' : 'not-tested';
      if (outcomes.incomplete && out.result === 'not-tested') out.reason = 'native input timing witness incomplete';
    }
  } catch (e) { out.reason = e.message; }
  return out;
}

function compare(manifest, readLog) {
  const hashes = new Map(), cohorts = new Map();
  const attempts = normalize(manifest).map(a => {
    let entry;
    try { entry = parseAttempt(a, readLog(a.log)); }
    catch (e) { entry = { ...a, fingerprint:null, provenance:null, result:'not-tested',
      reason:'log unavailable: ' + (e.code ?? e.message), summary:null, diagnostics:[], observedStarts:[], duplicateOf:null }; }
    if (entry.fingerprint && hashes.has(entry.fingerprint)) {
      entry.duplicateOf = hashes.get(entry.fingerprint);
      entry.result = 'invalid';
      entry.reason = 'identical captured bytes reused; provide distinct original attempts';
    } else if (entry.fingerprint) hashes.set(entry.fingerprint, entry.id);
    const key = JSON.stringify([a.commit,a.engine,a.engineVersion]);
    if (!cohorts.has(key)) cohorts.set(key, {commit:a.commit, engine:a.engine, engineVersion:a.engineVersion, rows:[]});
    cohorts.get(key).rows.push(entry);
    return entry;
  });
  return { schema, limitation:suffix, history:'Supplied captures only; omitted attempts cannot be determined.', attempts,
    cohorts:[...cohorts.values()].map(({rows,...scope}) => {
      const red = rows.find(r => r.diagnostics.some(d => d.outcome !== 'incomplete'));
      const result = rows.every(r => r.result === 'passed') ? 'passed' :
        rows.some(r => r.result === 'invalid') ? 'invalid' : rows.some(r => r.result === 'failed') ? 'failed' :
          rows.some(r => r.result === 'blocked') ? 'blocked' : 'not-tested';
      const full = rows.filter(r => r.scope === 'all' && r.result === 'passed');
      const pass = result === 'passed' && full.length > 0;
      return { ...scope, result, attempts:rows.map(r => r.id),
        firstRed:red ? {attempt:red.id, diagnostic:red.diagnostics.find(d => d.outcome !== 'incomplete')} : null,
        firstNonPass:rows.find(r => r.result !== 'passed')?.id ?? null,
        fullPassReceipts:full.map(r => r.id), unbrokenDeclaredFullPass:pass,
        fullPassWithRunnerProvenance:pass && full.some(r => r.provenance?.kind === 'runner-checkout'),
        fullPassWithVerifiedPlan:pass && full.some(r => r.provenance?.planVerified) };
    })
  };
}

function loadFile(path, limit) {
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const stat = fstatSync(fd);
    expect(stat.isFile() && stat.size <= limit, 'not a regular file within size limit');
    const data = readFileSync(fd);
    expect(data.length <= limit, 'file grew past size limit');
    return data;
  } finally { closeSync(fd); }
}

function logWithin(root, requested) {
  const path = realpathSync(resolve(root, requested));
  const rel = relative(root, path);
  expect(rel && !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep), 'log resolves outside manifest directory');
  return path;
}

function cli(argv) {
  try {
    expect(argv.length === 1, 'usage: node qa/review-browser-receipt.cjs <manifest.json>');
    const manifestPath = realpathSync(resolve(argv[0]));
    const manifest = JSON.parse(loadFile(manifestPath, 1024 * 1024).toString('utf8'));
    const root = dirname(manifestPath);
    const result = compare(manifest, file => loadFile(logWithin(root, file), maxLogBytes));
    console.log(JSON.stringify(result, null, 2));
    return result.attempts.some(r => r.result === 'invalid') ? 2 :
      result.attempts.every(r => r.result === 'passed') ? 0 : 1;
  } catch (e) {
    console.log(JSON.stringify({schema, limitation:suffix, result:'invalid', reason:e.message}, null, 2));
    return 2;
  }
}

if (require.main === module) process.exitCode = cli(process.argv.slice(2));
module.exports = { compare };
