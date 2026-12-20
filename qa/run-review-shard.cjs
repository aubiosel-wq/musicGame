'use strict';

// Browser fixture execution on one clean Git tree. Run evidence belongs outside
// the checkout; the same directory always refers to the same ordered plan.
const { spawn, execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { fixtureDeadline } = require('./browser-suite-deadline.cjs');
const review = require('./browser-review-provenance.cjs');

const root = fs.realpathSync(path.join(__dirname, '..'));
const safeFixture = /^[a-z0-9][a-z0-9-]*\.cjs$/;
const own = (o, k) => Object.hasOwn(o, k);
const usage = 'Usage: node qa/run-review-shard.cjs --dir <outside-checkout-run-dir> [--max-fixtures 1..12] [--fixture <canonical.cjs> ...]';
function check(ok, reason) { if (!ok) throw Error(reason); }

function parseArgs(argv) {
  if (argv.length === 1 && argv[0] === '--help') return null;
  const options = {fixtures:[]};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i], value = argv[++i];
    check(value && !value.startsWith('--'), 'Expected value for ' + arg);
    if (arg === '--dir' && !options.dir) options.dir = value;
    else if (arg === '--max-fixtures' && options.max === undefined) {
      check(/^(?:[1-9]|1[012])$/.test(value), 'Expected --max-fixtures between 1 and 12');
      options.max = Number(value);
    } else if (arg === '--fixture') {
      check(safeFixture.test(value) && !options.fixtures.includes(value), 'Invalid or repeated fixture: ' + value);
      options.fixtures.push(value);
    } else throw Error('Unknown or repeated option: ' + arg);
  }
  check(options.dir, usage);
  options.max ??= 3;
  return options;
}

const under = (base, other) => {
  const rel = path.relative(base, other);
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel));
};
function evidenceDirectory(raw) {
  const dir = path.resolve(raw);
  const parent = fs.realpathSync(path.dirname(dir)); // existing parent, no surprising implicit mkdir path
  check(parent === path.dirname(dir), 'Use the canonical evidence directory path');
  check(!under(root, dir) && !under(dir, root), 'Evidence directory must be separate from the checkout');
  try {
    check(fs.lstatSync(dir).isDirectory(), 'Evidence directory must not be a symlink or non-directory');
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  return dir;
}

function hashFile(file) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0));
  try {
    check(fs.fstatSync(fd).isFile(), 'Expected a regular file: ' + file);
    const hash = createHash('sha256'), bytes = Buffer.allocUnsafe(256 * 1024);
    for (let n; (n = fs.readSync(fd, bytes, 0, bytes.length, null)) > 0;) hash.update(bytes.subarray(0,n));
    return hash.digest('hex');
  } finally { fs.closeSync(fd); }
}

function listFiles(base, name, names, {omitFinder = false} = {}) {
  const full = path.join(base, name);
  const stat = fs.lstatSync(full);
  if (stat.isDirectory()) {
    for (const child of fs.readdirSync(full)) {
      if (omitFinder && child === '.DS_Store') continue;
      listFiles(base, path.join(name, child), names, {omitFinder});
    }
  } else {
    check(stat.isFile() && name, 'Build inventory must contain only regular files: ' + full);
    names.add(name);
  }
}

async function buildCheck() {
  const {FIELD_STUDY_FILES} = await import(pathToFileURL(path.join(root, 'src/field-studies.js')).href);
  const {CAMPUS_REFERENCE_FILES} = await import(pathToFileURL(path.join(root, 'src/campus-reference-files.js')).href);
  // Match build.mjs's explicit copy closure, including non-Git source assets if
  // present. Detect both leftover output and ignored input/output differences.
  const entries = ['index.html','portable-save.html', ...FIELD_STUDY_FILES,
    ...CAMPUS_REFERENCE_FILES.filter(file => !file.startsWith('src/')), 'styles.css', 'assets', 'src'];
  return () => {
    const source = new Set(), build = new Set(), dist = path.join(root, 'dist');
    check(fs.existsSync(dist), 'Missing dist/; run npm run build at the frozen checkout first');
    for (const file of entries) listFiles(root, file, source, {omitFinder:true});
    listFiles(dist, '', build);
    check(source.size === build.size && [...source].every(file => build.has(file)),
      'dist/ inventory differs from the source build closure; run npm run build');
    const hash = createHash('sha256');
    for (const name of [...source].sort()) {
      const digest = hashFile(path.join(dist, name));
      check(digest === hashFile(path.join(root, name)), 'dist/ is stale at ' + name + '; run npm run build');
      hash.update(name).update('\0').update(digest).update('\n');
    }
    return hash.digest('hex');
  };
}

function runtimeEnvironment() {
  const engine = process.env.QA_BROWSER || 'chromium';
  check(['chromium','webkit'].includes(engine), 'Set QA_BROWSER to chromium or webkit');
  const env = {};
  // Do not pass QA filters, skips, ref overrides, NODE_OPTIONS, credentials or
  // arbitrary external app URLs to legacy scripts. These allowed paths/port
  // plus the explicit engine aliases are frozen in the run's identity.
  for (const key of ['PATH','HOME','TMPDIR','LANG','LC_ALL','TZ','LD_LIBRARY_PATH','NODE_PATH',
    'PLAYWRIGHT_BROWSERS_PATH','BROWSER_EXECUTABLE','QA_PORT']) {
    if (own(process.env,key)) env[key] = process.env[key];
  }
  if (env.QA_PORT !== undefined)
    check(/^[0-9]+$/.test(env.QA_PORT) && +env.QA_PORT >= 1025 && +env.QA_PORT <= 65535, 'Invalid QA_PORT');
  if (env.BROWSER_EXECUTABLE) env.BROWSER_EXECUTABLE = fs.realpathSync(env.BROWSER_EXECUTABLE);
  if (env.PLAYWRIGHT_BROWSERS_PATH && env.PLAYWRIGHT_BROWSERS_PATH !== '0')
    env.PLAYWRIGHT_BROWSERS_PATH = fs.realpathSync(env.PLAYWRIGHT_BROWSERS_PATH);
  if (env.NODE_PATH)
    env.NODE_PATH = env.NODE_PATH.split(path.delimiter).filter(Boolean).map(p => fs.realpathSync(p)).join(path.delimiter);
  return {...env, QA_BROWSER:engine, QA_ENGINE:engine, PCM_BROWSER:engine};
}

function canonicalPlan(env) {
  const parsed = JSON.parse(execFileSync(process.execPath, [path.join(__dirname,'run-all.cjs'),'--list-fixtures'],
    {cwd:root, env, encoding:'utf8', timeout:10_000}));
  const all = parsed.plannedFixtures, rooms = Object.keys(parsed.rooms ?? {});
  check(Array.isArray(all) && all.length > 0 && all[0] === 'smoke-field-studies.cjs' &&
    all.every(name => typeof name === 'string' && safeFixture.test(name)) && new Set(all).size === all.length &&
    rooms.length > 0 && rooms.every(id => Array.isArray(parsed.rooms[id]) && parsed.rooms[id].length > 0 &&
      parsed.rooms[id].every(name => all.includes(name))), 'Invalid canonical fixture inventory');
  return parsed;
}

function runFixture({fixture,logPath}, {env, deadline, control}) {
  const fd = fs.openSync(logPath, 'wx', 0o600);
  return new Promise((resolve) => {
    let worker, watchdog, forceTimer, requestedStop = null, verdict = null, settled = false;
    const kill = () => {
      if (!worker?.pid || worker.exitCode !== null || worker.signalCode !== null) return;
      try { process.kill(-worker.pid, 'SIGKILL'); }
      catch (e) { if (e.code !== 'ESRCH') throw e; }
    };
    const cleanup = () => {
      if (forceTimer || settled) return;
      // Give the worker time to clean native browser launchers that have
      // left its POSIX process group before using the group-only fallback.
      forceTimer = setTimeout(kill, 2_000);
      if (worker.connected) worker.send('cleanup', e => { if (e) kill(); });
      else kill();
    };
    const stop = () => { if (!verdict) requestedStop ??= 'incomplete'; cleanup(); };
    const done = (code, signal, error) => {
      if (settled) return;
      settled = true;
      clearTimeout(watchdog);
      clearTimeout(forceTimer);
      control.stop = null;
      fs.closeSync(fd);
      if (requestedStop) resolve({status:requestedStop, exitCode:null, signal:null,
        detail:requestedStop === 'timeout' ? 'ETIMEDOUT' : 'runner interrupted'});
      else if (verdict) resolve(verdict);
      else if (error) resolve({status:'error', exitCode:null, signal:null, detail:String(error.code || error.message).slice(0,1000)});
      else resolve({status:'incomplete', exitCode:null, signal:null, detail:'worker ended before reporting fixture outcome: ' + (signal ?? code)});
    };
    try {
      worker = spawn(process.execPath, [__filename, '--internal-worker', fixture],
        {cwd:root, env, detached:true, stdio:['ignore',fd,fd,'ipc']});
    } catch (e) { done(null,null,e); return; }
    worker.once('error', (e) => done(null,null,e));
    worker.once('exit', (code, signal) => done(code,signal));
    worker.on('message', result => {
      // Exit code is sent by the supervisor over IPC; output from a fixture
      // cannot manufacture a terminal result by printing a matching line.
      if (verdict || requestedStop || result?.fixture !== fixture) return;
      verdict = result.result;
      clearTimeout(watchdog);
      cleanup();
    });
    control.stop = stop;
    if (control.interrupted) stop();
    watchdog = setTimeout(() => { requestedStop ??= 'timeout'; cleanup(); },deadline);
  });
}

function killLinuxDescendants() {
  if (process.platform !== 'linux') return;
  // Playwright may launch a browser in its own session (new PGID) while
  // retaining the fixture as its parent. Find only this worker's live
  // descendants via PPID; never signal by executable name or server port.
  const read = pid => {
    try {
      const stat = fs.readFileSync('/proc/' + pid + '/stat','utf8');
      const f = stat.slice(stat.lastIndexOf(')') + 2).trim().split(/\s+/);
      return {pid, parent:Number(f[1]), lifetime:f[19]};
    } catch { return null; }
  };
  let names;
  try { names = fs.readdirSync('/proc'); }
  catch { return; } // non-proc Linux environment, original group cleanup still applies
  const byParent = new Map();
  for (const name of names) {
    if (!/^[1-9][0-9]*$/.test(name)) continue;
    const row = read(Number(name));
    if (!row || !/^\d+$/.test(row.lifetime)) continue;
    const family = byParent.get(row.parent) ?? [];
    family.push(row);
    byParent.set(row.parent,family);
  }
  const descendants = [...(byParent.get(process.pid) ?? [])];
  const seen = new Set([process.pid,...descendants.map(row => row.pid)]);
  for (const row of descendants) for (const child of byParent.get(row.pid) ?? []) {
    if (!seen.has(child.pid)) { seen.add(child.pid); descendants.push(child); }
  }
  const known = new Map(descendants.map(row => [row.pid,row]));
  const stillOurs = row => {
    // Check every live link, not just the target: a reused ancestor PID
    // must not cause a sibling process tree to be mistaken for this one.
    for (let link = row; link; link = known.get(link.parent)) {
      const current = read(link.pid);
      if (!current || current.lifetime !== link.lifetime || current.parent !== link.parent) return false;
      if (link.parent === process.pid) return true;
    }
    return false;
  };
  for (const row of descendants.reverse()) {
    if (!stillOurs(row)) continue;
    try { process.kill(row.pid,'SIGKILL'); }
    catch (e) { if (!['ESRCH','EPERM'].includes(e.code)) throw e; }
  }
}

function workerMain(fixture) {
  check(process.connected && typeof process.send === 'function' && safeFixture.test(fixture ?? ''), 'Internal worker requires IPC and valid fixture');
  const killGroup = () => {
    try { killLinuxDescendants(); }
    finally {
      try { process.kill(-process.pid, 'SIGKILL'); }
      catch (e) { if (e.code !== 'ESRCH') throw e; }
    }
  };
  // The IPC channel closes even if the batch runner is killed. Retain the
  // worker (and thus its own process group ID) until the parent knows the result.
  process.on('disconnect', killGroup);
  process.on('message', message => { if (message === 'cleanup') killGroup(); });
  const entry = path.join(__dirname, fixture);
  const report = result => {
    if (!process.connected) return killGroup();
    process.send({fixture,result}, e => { if (e) killGroup(); });
  };
  try {
    check(fs.lstatSync(entry).isFile(), 'Fixture must be a regular file');
    const child = spawn(process.execPath, [entry], {cwd:root, stdio:'inherit'});
    child.once('error', e => report({status:'error', exitCode:null, signal:null, detail:String(e.code || e.message).slice(0,1000)}));
    child.once('exit', (code,signal) => {
      if (signal) report({status:'signal', exitCode:null, signal, detail:signal});
      else if (Number.isInteger(code) && code >= 0 && code <= 255)
        report({status:code === 0 ? 'passed' : 'failed', exitCode:code, signal:null, detail:null});
      else report({status:'incomplete', exitCode:null, signal:null, detail:'no numeric fixture exit'});
    });
  } catch (e) { report({status:'error',exitCode:null,signal:null,detail:String(e.code || e.message).slice(0,1000)}); }
}

async function main(argv) {
  const opts = parseArgs(argv);
  if (!opts) { console.log(usage); return 0; }
  check(process.platform !== 'win32', 'This QA runner needs POSIX process groups');
  const directory = evidenceDirectory(opts.dir), env = runtimeEnvironment();
  const snapshot = () => review.snapshot(root, args => execFileSync('git', args,
    {cwd:root,env,encoding:'utf8',timeout:15_000}));
  const initial = snapshot();
  check(initial.clean, 'Review evidence requires a clean checkout');
  const canonical = canonicalPlan(env);
  check(opts.fixtures.every(name => canonical.plannedFixtures.includes(name)), 'Selected fixture not in canonical QA inventory');
  const fixtures = opts.fixtures.length ? canonical.plannedFixtures.filter(name => opts.fixtures.includes(name)) : canonical.plannedFixtures;
  const deadlinesMs = fixtures.map(name => fixtureDeadline(name,Object.keys(canonical.rooms).length));
  const readBuild = await buildCheck(), build = readBuild();
  const pw = require('playwright'), engine = env.QA_BROWSER;
  const {provenance, ensureUnchanged} = await review.probe(root,env,{
    snapshot, playwright:{[engine]:{
      launch: options => pw[engine].launch({...options,env,timeout:20_000}),
    }},
  });
  const plan = {
    head:provenance.commit, tree:provenance.tree, build, engine, engineVersion:provenance.engineVersion, fixtures,
    scope:opts.fixtures.length ? 'selected' : 'all',
    deadlinesMs,
    launch:{
      node:process.version, nodeExecutable:fs.realpathSync(process.execPath), platform:process.platform, arch:process.arch,
      playwright:require('playwright/package.json').version, playwrightPath:fs.realpathSync(require.resolve('playwright')),
      browserLauncherSha256:env.BROWSER_EXECUTABLE ? hashFile(env.BROWSER_EXECUTABLE) : null,
      environment:env,
    },
  };
  function verify() {
    ensureUnchanged();
    check(readBuild() === plan.build, 'Production build inputs/outputs changed; this batch cannot certify that fixture');
    check(!env.BROWSER_EXECUTABLE || hashFile(env.BROWSER_EXECUTABLE) === plan.launch.browserLauncherSha256,
      'Browser launcher changed during review');
  }
  check(initial.commit === plan.head && initial.tree === plan.tree, 'Checkout changed preparing the browser probe');
  verify();
  const {openRun} = require('./review-shard-state.cjs');
  const session = openRun(directory,plan);
  const control = {interrupted:false,stop:null};
  const interrupt = () => { control.interrupted = true; control.stop?.(); };
  process.on('SIGINT',interrupt);
  process.on('SIGTERM',interrupt);
  try {
    let processed = 0;
    while (processed < opts.max && !control.interrupted) {
      verify();
      const next = session.begin();
      if (!next) break;
      let result;
      try { result = await runFixture(next,{env, deadline:deadlinesMs[next.index], control}); }
      catch (e) {
        // Leave the durable start without a terminal receipt. Next open
        // records incomplete; a log that could not be opened is not a pass.
        throw Error('Fixture supervisor stopped: ' + e.message);
      }
      try { verify(); }
      catch (e) {
        session.finish({index:next.index,status:'incomplete',exitCode:null,signal:null,detail:String(e.message).slice(0,1000)});
        throw e;
      }
      session.finish({index:next.index,...result});
      processed++;
    }
    const state = session.state;
    console.log(JSON.stringify({
      scope:plan.scope, head:plan.head, tree:plan.tree, build:plan.build,
      driverProbe:{engine,version:plan.engineVersion}, processed, planned:fixtures.length,
      status:state.status, counts:state.counts, firstRed:state.firstRed, notRun:state.notRun,
      limitation:'Driver launch was probed. A passing fixture means exit 0; raw logs retain any unsupported subcases or alternate engine choices. This does not establish device, learner, teaching, degree or AAA acceptance.',
    }));
    if (control.interrupted || state.notRun.length) return 3;
    return state.results.length === fixtures.length && state.results.every(row => row.status === 'passed') ? 0 : 1;
  } finally {
    process.off('SIGINT',interrupt);
    process.off('SIGTERM',interrupt);
    session.close();
  }
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  if (argv[0] === '--internal-worker') workerMain(argv[1]);
  else main(argv).then(code => { process.exitCode = code; }, e => {
    console.error('Review shard: ' + e.message);
    process.exitCode = 2;
  });
}
