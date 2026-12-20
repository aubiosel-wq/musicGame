'use strict';

// Independent, opt-in integration check. Requires a clean checkout and a built dist.
// node qa/review-shard-smoke.cjs /absolute/evidence-parent /path/to/chromium /path/to/webkit [port-base]
// NODE_PATH (or local installation) must supply Playwright; evidence is not removed on failure.
const A = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const { dirname, join, relative, resolve } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const fixtures = Object.freeze([
  'm345-pedal-point-ui.cjs',
  'm345-pedal-point-pcm.cjs',
  'm345-pedal-point-live.cjs',
]);
const root = resolve(__dirname, '..');
const check = join(__dirname, 'run-review-shard.cjs');
const read = file => fs.readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file));
const quote = value => "'" + value.replace(/'/g, "'\\''") + "'";
const tail = s => s.slice(-3500);

function within(seconds, p) {
  let timer;
  return Promise.race([p, new Promise((_, reject) => {
    timer = setTimeout(() => reject(Error('Smoke coordinator timed out after ' + seconds + 's')), seconds * 1000);
    timer.unref();
  })]).finally(() => clearTimeout(timer));
}

// Do not kill by name/port, or leave an orphan browser/server to affect later runs.
function processRecord(pid) {
  try {
    const stat = read('/proc/' + pid + '/stat');
    // The executable name is parenthesized and can itself contain spaces.
    const fields = stat.slice(stat.lastIndexOf(')') + 2).trim().split(/\s+/);
    return {pid, state:fields[0], parent:Number(fields[1]), start:fields[19]};
  } catch (e) {
    if (['ENOENT','ESRCH','EACCES','EPERM'].includes(e.code)) return null;
    throw e;
  }
}
function descendants(pid) {
  // Some Linux executors omit /proc/PID/task/TID/children. Use PPIDs instead.
  const rows = fs.readdirSync('/proc').filter(name => /^[0-9]+$/.test(name))
    .map(name => processRecord(Number(name))).filter(Boolean);
  const rootProcess = rows.find(row => row.pid === pid);
  if (!rootProcess) return [];
  const family = [rootProcess], seen = new Set([pid]);
  for (const row of family) for (const candidate of rows)
    if (candidate.parent === row.pid && !seen.has(candidate.pid)) {
      family.push(candidate);
      seen.add(candidate.pid);
    }
  return family;
}
function isRunning(row) {
  const current = processRecord(row.pid);
  return current && current.start === row.start && !['Z','X'].includes(current.state);
}
function killTree(pid) {
  for (const row of descendants(pid)) {
    if (!isRunning(row)) continue;
    try { process.kill(row.pid, 'SIGKILL'); }
    catch (e) { if (e.code !== 'ESRCH') throw e; }
  }
}

function begin(out, label, cfg, cap, selected) {
  const paths = ['stdout', 'stderr'].map(ext => join(out, label + '.' + ext));
  const files = paths.map(path => fs.openSync(path, 'wx'));
  let child;
  try {
    child = spawn(process.execPath, [
      check, '--dir', cfg.dir, '--max-fixtures', String(cap),
      ...selected.flatMap(name => ['--fixture', name]),
    ], {
      cwd:root,
      env:{...process.env, QA_BROWSER:cfg.engine, BROWSER_EXECUTABLE:cfg.executable, QA_PORT:String(cfg.port)},
      stdio:['ignore', ...files],
    });
  } finally {
    files.forEach(fd => fs.closeSync(fd));
  }
  const finished = new Promise((ok, no) => {
    child.once('error', no);
    child.once('close', (code, signal) => ok({code, signal, stdout:read(paths[0]), stderr:read(paths[1])}));
  });
  return {child, finished};
}
async function run(out, label, cfg, cap, selected, code) {
  const task = begin(out, label, cfg, cap, selected);
  let result;
  try { result = await within(160, task.finished); }
  finally { if (task.child.exitCode === null && task.child.signalCode === null) killTree(task.child.pid); }
  A.equal(result.code, code, label + '\n' + tail(result.stdout + '\n' + result.stderr));
  A.equal(result.signal, null);
  return code === 2 ? result : JSON.parse(result.stdout);
}
function snapshot(dir) {
  return Object.fromEntries(fs.readdirSync(dir).sort().filter(f => /\.json$|\.log$/.test(f))
    .map(f => [f, read(join(dir, f))]));
}
const rowPath = index => String(index).padStart(6, '0') + '.result.json';
function row(dir, index, status, fixture) {
  const result = json(join(dir, rowPath(index)));
  A.equal(result.fixture, fixture);
  A.equal(result.status, status);
  return result;
}
function logPath(dir, index) {
  return join(dir, String(index).padStart(6, '0') + '.log');
}
function unchanged(dir, before) {
  for (const [file, contents] of Object.entries(before)) A.equal(read(join(dir, file)), contents, file + ' was rewritten');
}
function launcher(out, label, binary, target, kind) {
  const gate = join(out, label + '.armed'), witness = join(out, label + '.witness');
  const executable = join(out, label + '.sh');
  // The launcher is constant throughout a run. Only the targeted native fixture is faulted,
  // never the browser-version probe. The external gate is independent fault injection, not a fixture patch.
  fs.writeFileSync(executable, [
    '#!/bin/bash',
    'parent="$(tr "\\000" " " < /proc/"$PPID"/cmdline)"',
    'case "$parent" in',
    '  *' + quote('/' + target) + '*)',
    '    if [ -e ' + quote(gate) + ' ]; then',
    '      printf "%s %s\\n" "$$" "$PPID" > ' + quote(witness),
    kind === 'red' ? '      echo "independent smoke: intentional native launcher failure" >&2\n      exit 73' :
      '      while [ -e ' + quote(gate) + ' ]; do sleep 0.1; done',
    '    fi;;',
    'esac',
    'exec ' + quote(binary) + ' "$@"',
    '',
  ].join('\n'), {mode:0o755, flag:'wx'});
  return {
    executable, witness,
    arm() { fs.writeFileSync(gate, '', {flag:'wx'}); },
    disarm() { fs.rmSync(gate, {force:true}); },
  };
}

async function main() {
  const [evidenceParent, chromiumArg, webkitArg, portArg = '25170'] = process.argv.slice(2);
  A.ok(process.platform === 'linux' && evidenceParent && chromiumArg && webkitArg,
    'Usage (Linux): node qa/review-shard-smoke.cjs <outside-evidence-parent> <chromium> <webkit> [port-base]');
  const rel = relative(root, resolve(evidenceParent));
  A.ok(rel === '..' || rel.startsWith('../'), 'Evidence must be outside repository');
  fs.mkdirSync(evidenceParent, {recursive:true});
  const parent = fs.realpathSync(evidenceParent);
  A.ok(relative(root, parent) === '..' || relative(root, parent).startsWith('../'), 'Evidence symlink resolves inside repository');
  const out = fs.mkdtempSync(join(parent, 'review-shard-smoke-'));
  const chromium = resolve(chromiumArg), webkit = resolve(webkitArg), base = Number(portArg);
  A.ok(Number.isInteger(base) && base > 1024 && base <= 65531, 'Invalid port base');
  for (const exe of [chromium, webkit]) fs.accessSync(exe, fs.constants.X_OK);
  const normal = fixtures.slice(0, 2);

  console.log('Independent evidence: ' + out);
  const engineEvidence = [];
  for (const [i, engine, executable] of [[0, 'chromium', chromium], [1, 'webkit', webkit]]) {
    const dir = join(out, engine), cfg = {dir, engine, executable, port:base+i};
    const partial = await run(out, engine+'-first', cfg, 1, normal, 3);
    A.equal(partial.scope, 'selected');
    A.equal(partial.status, 'not-tested');
    A.equal(partial.counts.passed, 1);
    A.deepEqual(partial.notRun, [fixtures[1]]);
    row(dir, 0, 'passed', fixtures[0]);
    const ui = read(logPath(dir, 0));
    A.match(ui, /trusted Canvas and native keyboard/);
    A.ok(!fs.existsSync(join(dir, rowPath(1))), 'bounded first batch ran a second fixture');
    const before = snapshot(dir);
    await run(out, engine+'-changed-plan', cfg, 1, [fixtures[1]], 2);
    await run(out, engine+'-changed-engine', {...cfg, engine:i?'chromium':'webkit', executable:i?chromium:webkit}, 1, normal, 2);
    await run(out, engine+'-changed-port', {...cfg, port:base+4}, 1, normal, 2);
    unchanged(dir, before);
    const complete = await run(out, engine+'-resume', cfg, 1, normal, 0);
    A.equal(complete.status, 'passed');
    A.deepEqual(complete.notRun, []);
    A.equal(complete.counts.passed, 2);
    A.equal(complete.firstRed, null);
    for (const key of ['head','tree','build','driverProbe']) A.deepEqual(complete[key], partial[key]);
    unchanged(dir, before);
    row(dir, 1, 'passed', fixtures[1]);
    const pcm = read(logPath(dir, 1));
    A.match(pcm, /"sampleRate":\s*48000/);
    A.match(pcm, /"samples":\s*492480/);
    const version = /"version":\s*"([^"]+)"/.exec(pcm)?.[1];
    A.ok(version, 'Native version not present in PCM fixture output');
    for (const raw of [ui, pcm]) A.match(raw, new RegExp('"engine":\\s*"' + engine + '"'));
    A.deepEqual(complete.driverProbe, {engine,version});
    engineEvidence.push({engine, version, fixtures:normal, pcmSamples:492480, head:complete.head, tree:complete.tree, build:complete.build});
    if (i === 0) {
      const copy = join(out,'tampered-copy');
      fs.cpSync(dir,copy,{recursive:true});
      await run(out,'unchanged-copy',{...cfg,dir:copy},1,normal,0);
      fs.appendFileSync(logPath(copy,0), '\nindependent evidence tampering witness\n');
      const rejected = await run(out,'changed-log',{...cfg,dir:copy},1,normal,2);
      A.match(rejected.stderr,/raw log changed|receipt.*changed/i);
    }
  }

  const failed = launcher(out, 'intentional-red', chromium, fixtures[0], 'red');
  const redCfg = {dir:join(out, 'first-red'), engine:'chromium', executable:failed.executable, port:base+2};
  failed.arm();
  let firstRed;
  try {
    firstRed = await run(out, 'red-first', redCfg, 1, normal, 3);
    A.equal(firstRed.status, 'failed');
    A.deepEqual(firstRed.notRun, [fixtures[1]]);
  }
  finally { failed.disarm(); }
  A.ok(fs.existsSync(failed.witness), 'Fault did not reach real native fixture launch');
  A.deepEqual(row(redCfg.dir, 0, 'failed', fixtures[0]), firstRed.firstRed);
  A.match(read(logPath(redCfg.dir,0)), /independent smoke: intentional native launcher failure/);
  const oldFail = snapshot(redCfg.dir);
  const redResume = await run(out, 'red-resume', redCfg, 1, normal, 1);
  A.deepEqual(redResume.firstRed, firstRed.firstRed);
  A.equal(redResume.counts.failed,1);
  A.equal(redResume.counts.passed,1);
  unchanged(redCfg.dir, oldFail);
  row(redCfg.dir, 1, 'passed', fixtures[1]);
  const oldComplete = snapshot(redCfg.dir);
  await run(out, 'red-complete-again', redCfg, 1, normal, 1);
  unchanged(redCfg.dir, oldComplete);

  const cut = launcher(out, 'kill-in-fixture', chromium, fixtures[1], 'halt');
  const cutCfg = {dir:join(out, 'interrupted'), engine:'chromium', executable:cut.executable, port:base+3};
  await run(out, 'cut-first', cutCfg, 1, fixtures, 3);
  const good = snapshot(cutCfg.dir);
  cut.arm();
  const job = begin(out, 'cut-in-flight', cutCfg, 1, fixtures);
  let closed;
  job.finished.then(result => { closed = result; }, error => { closed = {error}; });
  try {
    await within(35, (async () => {
      for (;;) {
        if (fs.existsSync(cut.witness)) break;
        A.ok(!closed, 'Shard exited before native PCM launch: ' + JSON.stringify(closed));
        await delay(40);
      }
    })());
    A.ok(!fs.existsSync(join(cutCfg.dir, rowPath(1))), 'in-flight fixture already has a terminal receipt');
    const competing = await run(out, 'cut-live-owner-refused', cutCfg, 1, fixtures, 2);
    A.match(competing.stderr,/already in use by a live/);
    A.ok(!fs.existsSync(join(cutCfg.dir, rowPath(1))), 'competing run settled active fixture');
    const [launcherPid,fixturePid] = read(cut.witness).trim().split(/\s+/).map(Number);
    const family = descendants(job.child.pid).filter(row => row.pid !== job.child.pid);
    A.ok(family.length >= 3 && family.some(row => row.pid === launcherPid && row.parent === fixturePid),
      'Did not observe supervisor, native fixture and named launcher in the runner process tree');
    // Kill only the top-level runner. Require its IPC watchdog to clean the native subtree.
    process.kill(job.child.pid, 'SIGKILL');
    A.equal((await within(15, job.finished)).signal, 'SIGKILL');
    try {
      await within(8, (async () => {
        for (;;) {
          if (!family.some(isRunning)) return;
          await delay(40);
        }
      })());
    } catch (error) {
      for (const row of family) if (isRunning(row)) killTree(row.pid);
      throw error;
    }
  } finally {
    if (job.child.exitCode === null && job.child.signalCode === null) killTree(job.child.pid);
    cut.disarm();
  }
  const interruptedRaw = fs.existsSync(logPath(cutCfg.dir, 1)) ? read(logPath(cutCfg.dir, 1)) : null;
  const cutResume = await run(out, 'cut-resume', cutCfg, 1, fixtures, 1);
  A.equal(cutResume.status,'not-tested');
  A.equal(cutResume.counts.incomplete,1);
  A.equal(cutResume.counts.passed,2);
  A.deepEqual(cutResume.notRun,[]);
  A.equal(cutResume.firstRed,null);
  unchanged(cutCfg.dir, good);
  const orphan = row(cutCfg.dir, 1, 'incomplete', fixtures[1]);
  A.equal(orphan.exitCode,null);
  A.equal(orphan.log,null,'unsettled orphan must not be claimed as hashed terminal evidence');
  row(cutCfg.dir, 2, 'passed', fixtures[2]);
  if (interruptedRaw !== null) A.equal(read(logPath(cutCfg.dir, 1)), interruptedRaw, 'orphan fixture output was overwritten');
  const afterCut = snapshot(cutCfg.dir);
  await run(out, 'cut-complete-again', cutCfg, 1, fixtures, 1);
  unchanged(cutCfg.dir, afterCut);
  console.log(JSON.stringify({engineEvidence, firstRedPreserved:true, actualAbruptTerminationPreserved:true,
    rejectedPlanEnginePortAndRawLogChanges:true, allowedOnlyOneLiveWriter:true,
    ipcSupervisorCleanedAfterSigkill:true, evidence:out}, null, 2));
}

main().catch(error => { console.error(error); process.exitCode = 1; });
