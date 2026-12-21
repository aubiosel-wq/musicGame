'use strict';
// Real browser, synthetic instrument. PCM witnesses are computed independently from the production model.
const A = require('node:assert/strict');
const { readFile, realpath } = require('node:fs/promises');
const { createServer } = require('node:http');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
const Type = { chromium, webkit }[engine];
A.ok(Type && ['chromium', 'webkit'].includes(engine), 'Set QA_BROWSER=chromium|webkit');
const port = Number(process.env.QA_PORT || 0);
A.ok(Number.isInteger(port) && port >= 0 && port <= 65535, 'Invalid QA_PORT');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const fixtures = {
  guide: { duration: 2080, rank: 's4', keys: [['inside', 60, 72, 240, 720], ['edge', 80, 92, 1040, 1520]] },
  transfer: { duration: 2440, rank: 's16', keys: [['inside', 64, 52, 270, 840], ['edge', 54, 42, 1220, 1790]] },
};

async function offline(page) {
  return page.evaluate(async trials => {
    const m = await import('/src/organ-octave-coupler-model.js');
    const a = await import('/src/organ-stop-coupler-audio.js');
    const Native = window.OfflineAudioContext ?? window.webkitOfflineAudioContext;
    const check = (ok, msg) => { if (!ok) throw Error(msg); };
    const eq = (x, y, label) => check(JSON.stringify(x) === JSON.stringify(y), label + ': ' + JSON.stringify({ x, y }));
    check(Native, 'Missing native OfflineAudioContext');
    const R = 48000, offset = 4800, reports = [], eps = 3e-8;
    const keyOrder = (x, y) => x[5] - y[5] || x[4] - y[4] || x[1].localeCompare(y[1]);
    const peak = (x, from = 0, to = x.length) => {
      let p = 0;
      for (let i = from; i < to; i++) p = Math.max(p, Math.abs(x[i]));
      return p;
    };
    const residual = (x, y, from = 0, to = x.length) => {
      let max = 0;
      for (let i = from; i < to; i++) max = Math.max(max, Math.abs(x[i] - y[i]));
      return max;
    };
    const rows = (route, rank, [id, note, shifted, start, end]) =>
      [id, route, rank, route === 'coupler' ? shifted : note, route === 'native' ? note : shifted, start, end];
    let totalSamples = 0;
    for (const [id, t] of Object.entries(trials)) {
      const observed = {};
      const [[ , , , innerStart, innerEnd], [ , , , edgeStart, edgeEnd]] = t.keys;
      const planOf = (source, probe, mode) => {
        let draft = m.emptyOctaveDraft(id);
        if (source !== null) draft = m.updateOctaveDraft(id, draft, 'source', source);
        if (probe !== null) draft = m.updateOctaveDraft(id, draft, 'probe', probe);
        return m.octaveAuditionPlan(id, draft, mode);
      };
      const baseline = t.keys.map(k => rows('native', 's8', k));
      const real = [rows('coupler', 's8', t.keys[0])];
      const foil = t.keys.map(k => rows('rank', t.rank, k));
      const variants = [
        ['reference', null, null, 'reference', real],
        ['coupler/Mix', 'coupler', null, 'mix', real],
        ['coupler/Disconnect', 'coupler', 'disconnect', 'probe', []],
        ['coupler/Keep', 'coupler', 'keep', 'probe', real],
        ['rank/Mix', 'rank', null, 'mix', foil],
        ['rank/Disconnect', 'rank', 'disconnect', 'probe', foil],
        ['rank/Keep', 'rank', 'keep', 'probe', foil],
      ];
      for (const [variant, source, probe, mode, extra] of variants) {
        const label = id + '/' + variant, p = planOf(source, probe, mode), N = t.duration * 48;
        check(p?.durationMs === t.duration && p.caseId === id && p.mode === mode, label + ' wrong duration/case');
        eq(p.events.map(e => [e.keyId, e.route, e.rankId, e.address, e.midi, e.atMs, e.endMs]).sort(keyOrder),
          [...baseline, ...extra].sort(keyOrder), label + ' routing ledger');
        const wave = new Float64Array(N);
        for (const e of p.events) {
          const hz = 440 * Math.pow(2, (e.midi - 69) / 12);
          check(Math.abs(e.hz - hz) < 1e-9 && e.gain === .08 && e.attackMs === 20 && e.releaseMs === 30 && e.wave === 'sine',
            label + ' unexpected envelopes or pitch');
        }
        for (const [, , , , midi, start, end] of [...baseline, ...extra]) {
          const hz = 440 * Math.pow(2, (midi - 69) / 12), A = start * 48, B = end * 48;
          for (let i = A; i < B; i++)
            wave[i] += .08 * Math.min((i-A) / 960, (B-1-i) / 1440, 1) * Math.sin(2*Math.PI * hz * (i-A) / R);
        }
        const ctx = new Native(1, N + 2 * offset, R);
        const handle = a.scheduleOrganCouplerSamples(ctx, p, { origin: offset / R, destination: ctx.destination });
        check(handle?.origin === offset / R && handle.durationSamples === N, label + ' wrong integer sample offset');
        const pcm = (await ctx.startRendering()).getChannelData(0);
        check(pcm.length === N + 2 * offset, label + ' wrong Native sample count');
        const body = pcm.slice(offset, offset + N);
        const max = residual(body, wave), pre = peak(pcm, 0, offset), tail = peak(pcm, offset + N);
        check([max, pre, tail].every(Number.isFinite), label + ' nonfinite PCM');
        check(max <= eps && pre <= 1e-8 && tail <= 1e-8, label + ' unexpected PCM error ' + JSON.stringify({ max, pre, tail }));
        check(peak(body, edgeStart * 48, edgeEnd * 48) > .07, label + ' native 8-prime gone at the edge');
        observed[variant] = body;
        reports.push({ label, samples: N, residual: max, pre, tail });
        totalSamples += N;
      }
      const cp = observed['coupler/Mix'], fp = observed['rank/Mix'], cd = observed['coupler/Disconnect'];
      const windows = [innerStart * 48, innerEnd * 48, edgeStart * 48, edgeEnd * 48];
      check(residual(cp, fp, windows[0], windows[1]) <= 1e-8, id + ' equivalent interior should null');
      check(residual(cp, fp, windows[2], windows[3]) > .075, id + ' wrong rank does not add its extra edge pitch');
      check(residual(cp, cd, windows[0], windows[1]) > .075 && residual(cp, cd, windows[2], windows[3]) <= 1e-8,
        id + ' correct disconnect should remove only existing shifted path');
      check(residual(observed.reference, cp) <= 1e-8 && residual(cp, observed['coupler/Keep']) <= 1e-8,
        id + ' reference and connected coupler mismatch');
      check(residual(fp, observed['rank/Disconnect']) <= 1e-8 && residual(fp, observed['rank/Keep']) <= 1e-8,
        id + ' disconnect must not alter local rank');
      const witness = planOf('coupler', null, 'mix').witnesses.find(w => w.keyId === 'edge' && w.route === 'coupler');
      check(witness?.address === t.keys[1][2] && witness.reason === 'out-of-range', id + ' missing specific out-of-bounds evidence');
    }
    return { nativeOffline: true, sampleRate: R, schedules: reports.length, positions: totalSamples,
      maxResidual: Math.max(...reports.map(x => x.residual)), scopes: reports };
  }, fixtures);
}

async function host() {
  const root = await realpath(process.env.QA_STATIC_DIR || path.resolve(__dirname, '..'));
  const server = createServer(async (req, res) => {
    try {
      const uri = new URL(req.url, 'http://127.0.0.1');
      if (uri.pathname === '/favicon.ico') return res.writeHead(204).end();
      const name = uri.pathname === '/' ? '/index.html' : decodeURIComponent(uri.pathname);
      const f = await realpath(path.resolve(root, '.' + name));
      if (req.method !== 'GET' || !f.startsWith(root + path.sep)) return res.writeHead(404).end();
      const data = await readFile(f);
      return res.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream',
        'Cache-Control': 'no-store' }).end(data);
    } catch {
      return res.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return { root, server, origin: 'http://127.0.0.1:' + server.address().port };
}

async function newPage(browser, origin, observations, { noCanvas = false, width = 320 } = {}) {
  const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width, height: 640 }, hasTouch: true, serviceWorkers: 'block' });
  const p = await context.newPage();
  p.setDefaultTimeout(7500);
  p.on('pageerror', e => observations.pageErrors.push(e.message));
  p.on('response', res => { if (res.status() >= 400) observations.httpErrors.push([res.status(), res.url()]); });
  await context.route('**/*', route => {
    const req = route.request();
    if (new URL(req.url()).origin === origin && req.method() === 'GET') return route.continue();
    observations.outside.push([req.method(), req.url()]);
    return route.abort();
  });
  await p.addInitScript(disableCanvas => {
    if (disableCanvas) HTMLCanvasElement.prototype.getContext = () => null;
    const report = window.__qaOctave = { starts: [], stops: [], callbacks: [], gesture: {}, failed: false };
    document.addEventListener('pointerdown', e => {
      if (!e.isTrusted) return;
      const id = e.target?.closest('[id]')?.id;
      if (id) report.gesture[id] = e.pointerType;
    }, true);
    // Retain genuine AudioContexts, native start/stop and native ended delivery.
    const seen = [];
    window.__qaOctaveNativeContexts = seen;
    const method = AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource = function (...args) {
      if (!seen.includes(this)) seen.push(this);
      const node = method.apply(this, args), start = node.start.bind(node), stop = node.stop.bind(node);
      const tid = report.callbacks.push({ armed: false, stopped: false, ended: false }) - 1;
      node.start = function (...xs) {
        const r = start(...xs);
        report.callbacks[tid].armed = true;
        report.starts.push({ tid, when: xs[0], samples: node.buffer?.length, rate: node.buffer?.sampleRate });
        return r;
      };
      node.stop = function (...xs) {
        const r = stop(...xs);
        report.callbacks[tid].stopped = true;
        report.stops.push(tid);
        return r;
      };
      node.addEventListener('ended', () => { report.callbacks[tid].ended = true; });
      return node;
    };
  }, noCanvas);
  const response = await p.goto(origin + '/organ-stop-coupler.html');
  A.equal(response?.status(), 200);
  return { p, context, noCanvas, width };
}

const q = (p, suffix) => p.locator('#ooc-' + suffix);
const enter = (p, suffix) => q(p, suffix).press('Enter');
const status = p => q(p, 'status');
const proofModes = ['reference', 'mix', 'probe'];
async function proof(p, expected) {
  const actual = await q(p, 'proof').evaluate((e, modes) => modes.map(x => e.dataset[x]), proofModes);
  A.deepEqual(actual, expected.map(String), 'completed proof does not match current draft and playback');
}
async function edit(p, source, probe, edge) {
  if (source !== null) await q(p, 'source').selectOption(source);
  await q(p, 'probe').selectOption(probe);
  await q(p, 'edge').selectOption(edge);
  await enter(p, 'write');
}
async function armed(p, mode, runId, ms) {
  const count = await p.evaluate(() => __qaOctave.starts.length);
  await enter(p, 'play-' + mode);
  await p.waitForFunction(({ count, mode }) => {
    return __qaOctave.starts.length > count && document.querySelector('#ooc-status')?.dataset.playing === mode;
  }, { count, mode });
  const handle = await p.evaluate(() => __qaOctave.starts.at(-1));
  A.equal(handle.rate, 48000, runId + ' actual native AudioBuffer rate');
  A.equal(handle.samples, ms * 48, runId + ' actual native AudioBuffer length');
  A.ok(handle.when >= 0);
  return handle;
}
async function timeline(p) {
  return q(p, 'timeline').locator('.ooc-event').evaluateAll(rows => rows.map(e =>
    [e.dataset.keyId, e.dataset.route ?? '', Number(e.dataset.midi)]));
}
function scopedRows(values) {
  return [...values].sort((x, y) => String(x[0]).localeCompare(String(y[0])) || x[2] - y[2]);
}
async function listening(p, mode, runId, ms, expected, missing = [], routes = []) {
  const native = await armed(p, mode, runId, ms);
  for (const active of routes) await p.waitForFunction(({ mode, active }) =>
    document.querySelector('#ooc-status')?.dataset.playing === mode &&
    document.querySelector('#ooc-stage')?.dataset.activeRoutes === active, { mode, active });
  await p.waitForFunction(tid => __qaOctave.callbacks[tid]?.ended && !document.querySelector('#ooc-status')?.dataset.playing, native.tid);
  if (expected) { const found = await timeline(p); A.deepEqual(scopedRows(found), scopedRows(expected), runId + ': authored playback ledger'); }
  else {
    const found = await timeline(p);
    A.ok(found.length > 0, runId + ': reference pitch ledger visible');
    A.ok(found.every(([, route]) => !route), runId + ': neutral reference identifies the hidden routes');
    A.equal(await q(p, 'timeline').locator('[data-address]').count(), 0, runId + ': reference must not expose physical addresses');
  }
  const gaps = await q(p, 'timeline').locator('.ooc-missing').evaluateAll(rows => rows.map(e =>
    [e.dataset.keyId, e.dataset.route, Number(e.dataset.midi), e.dataset.reason]));
  A.deepEqual(gaps, missing, runId + ': missing path is not a sounding event');
  A.equal(await status(p).getAttribute('data-playing'), null);
  return native;
}
async function result(p, passed, flags) {
  A.ok(await q(p, 'check').isEnabled(), 'missing complete playback or answer');
  await enter(p, 'check');
  A.equal(await q(p, 'result').getAttribute('data-passed'), String(passed));
  const marks = await q(p, 'result').evaluate(e => Object.fromEntries(Array.from(e.querySelectorAll('[data-check]'))
    .map(el => [el.dataset.check, el.dataset.met])));
  A.deepEqual(marks, Object.fromEntries(Object.entries(flags).map(([field, got]) => [field, String(got)])));
}
async function openAdvanced(p, mode) {
  A.equal(await p.locator('#ooc').getAttribute('open'), null, 'advanced tray must be optional');
  const before = await p.evaluate(() => __qaOctave.starts.length);
  await q(p, 'summary').press('Enter');
  await p.waitForFunction(mode => document.querySelector('#ooc-stage')?.dataset.renderer === mode, mode);
  A.equal(await p.evaluate(() => __qaOctave.starts.length), before);
  A.ok(await q(p, 'check').isDisabled());
  A.equal(await p.evaluate(() => document.documentElement.scrollWidth), 320);
  await proof(p, [false, false, false]);
}
async function plaque(p, name) {
  const canvas = q(p, 'canvas');
  await canvas.scrollIntoViewIfNeeded();
  const rect = await canvas.boundingBox();
  A.ok(rect && rect.width >= 220 && rect.height >= 180, 'expected an operable 3D stage');
  const x = rect.x + rect.width * (name === 'coupler' ? .27 : .73);
  const y = rect.y + rect.height * .85;
  await p.touchscreen.tap(x, y);
  A.equal(await q(p, 'source').inputValue(), name, '3D action plaque must preselect the same native choice');
  A.equal(await p.evaluate(() => __qaOctave.gesture['ooc-canvas']), 'touch', 'input must be trusted touch');
}
async function exerciseGuide(run, observation) {
  const { p, context } = await newPage(run.browser, run.origin, observation);
  try {
    await openAdvanced(p, 'canvas');
    const duration = fixtures.guide.duration;
    A.ok(await q(p, 'play-mix').isDisabled());
    await plaque(p, 'rank');
    A.ok(await q(p, 'play-mix').isDisabled(), '3D preselection must not submit/make playable');
    A.equal(await p.evaluate(() => __qaOctave.starts.length), 0, '3D preselection must not play');
    await edit(p, null, 'disconnect', 'sounds');
    const first = await armed(p, 'reference', 'guide/interrupt', duration);
    await enter(p, 'stop');
    await p.waitForFunction(tid => __qaOctave.stops.includes(tid) && !document.querySelector('#ooc-status')?.dataset.playing, first.tid);
    await proof(p, [false, false, false]);
    A.ok(await q(p, 'check').isDisabled());
    A.equal((await timeline(p)).length, 0, 'interrupted attempt retained evidence');
    const native = [['inside', 'native', 60], ['edge', 'native', 80]];
    const rank = [...native, ['inside', 'rank', 72], ['edge', 'rank', 92]];
    const shifted = [...native, ['inside', 'coupler', 72]];
    await listening(p, 'reference', 'guide/reference', duration);
    await listening(p, 'mix', 'guide/local-rank', duration, rank, [], ['native rank']);
    await listening(p, 'probe', 'guide/local-rank-disconnect', duration, rank);
    await proof(p, [true, true, true]);
    await result(p, false, { source: false, probe: true, edge: false });

    await q(p, 'camera').selectOption('ceiling');
    await plaque(p, 'coupler');
    A.equal(await q(p, 'result').getAttribute('data-passed'), 'false', '3D preselection must not replace a submitted draft');
    await edit(p, null, 'disconnect', 'silent');
    A.ok(await q(p, 'check').isDisabled(), 'route change must invalidate stale grade evidence');
    // A neutral reference may be reused within the same case; if reset by a write then replay explicitly.
    if (await q(p, 'proof').getAttribute('data-reference') !== 'true') await listening(p, 'reference', 'guide/reference-after-edit', duration);
    await listening(p, 'mix', 'guide/linked-guide', duration, shifted,
      [['edge', 'coupler', 92, 'out-of-range']], ['native coupler', 'native']);
    await listening(p, 'probe', 'guide/linked-guide-disconnect', duration, native,
      [['inside', 'coupler', 72, 'disconnected'], ['edge', 'coupler', 92, 'disconnected']], ['native']);
    await proof(p, [true, true, true]);
    await result(p, true, { source: true, probe: true, edge: true });
    return { width: 320, renderer: 'canvas', bothCamerasTrustedTouchOnlyPreselect: true, interruptedReceiptRejected: true,
      foilFailed: true, couplerPassed: true, cabinetActiveRoutesObserved: true, nativeArms: await p.evaluate(() => __qaOctave.starts.length) };
  } finally { await context.close(); }
}

async function exerciseSharedAudio(run, observation) {
  const { p, context } = await newPage(run.browser, run.origin, observation, { noCanvas: true });
  const old = suffix => p.locator('#osc-' + suffix);
  try {
    await openAdvanced(p, 'native');
    await old('read').press('Enter');
    await old('station').selectOption('console');
    await old('go').press('Enter');
    await old('stop-choice').selectOption('g8');
    await old('stop-enable').press('Enter');
    await old('station').selectOption('review');
    await old('go').press('Enter');
    await old('play-target').press('Enter');
    await p.waitForFunction(() => __qaOctave.starts.length === 1 && !document.querySelector('#osc-stop')?.disabled);
    const first = await p.evaluate(() => __qaOctave.starts[0]);
    const second = await armed(p, 'reference', 'shared-audio/new-claims-old', fixtures.guide.duration);
    await p.waitForFunction(tid => __qaOctave.stops.includes(tid) && document.querySelector('#osc-stop')?.disabled, first.tid);
    A.ok(!(await old('proof').innerText()).includes('目标轨：已呈现'), 'old interrupted target cannot produce proof');
    await old('play-target').press('Enter');
    await p.waitForFunction(tid => __qaOctave.starts.length === 3 && __qaOctave.stops.includes(tid) &&
      !document.querySelector('#ooc-status')?.dataset.playing, second.tid);
    await proof(p, [false, false, false]);
    await old('stop').press('Enter');
    A.equal(await old('stop').isDisabled(), true);
    return { newInterruptsOld: true, oldInterruptsNew: true, neitherInterruptedRunProducesProof: true };
  } finally { await context.close(); }
}

async function exerciseTransfer(run, observation) {
  const { p, context } = await newPage(run.browser, run.origin, observation, { noCanvas: true });
  try {
    await openAdvanced(p, 'native');
    await p.locator('[data-ooc-case=transfer]').press('Enter');
    await proof(p, [false, false, false]);
    A.ok(await q(p, 'check').isDisabled());
    await edit(p, 'coupler', 'disconnect', 'silent');
    const duration = fixtures.transfer.duration, native = [['inside', 'native', 64], ['edge', 'native', 54]];
    await listening(p, 'reference', 'transfer/reference', duration);
    await listening(p, 'mix', 'transfer/linked', duration, [...native, ['inside', 'coupler', 52]],
      [['edge', 'coupler', 42, 'out-of-range']]);
    await listening(p, 'probe', 'transfer/disconnect', duration, native,
      [['inside', 'coupler', 52, 'disconnected'], ['edge', 'coupler', 42, 'disconnected']]);
    await proof(p, [true, true, true]);
    await result(p, true, { source: true, probe: true, edge: true });
    A.equal(await p.evaluate(() => document.documentElement.scrollWidth), 320);
    return { width: 320, renderer: 'native', noCanvasKeyboardPath: true, lowerOctavePassed: true, nativeArms: 3 };
  } finally { await context.close(); }
}

(async () => {
  const run = await host(), observations = { pageErrors: [], httpErrors: [], outside: [] };
  try {
    run.browser = await Type.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      ...(engine === 'chromium' ? { args: ['--disable-dev-shm-usage'] } : {}) });
    const { p, context } = await newPage(run.browser, run.origin, observations);
    const audio = await offline(p);
    await context.close();
    A.equal(audio.schedules, 14);
    A.equal(audio.positions, 14 * (2080 + 2440) / 2 * 48);
    let stage = 'guide';
    try {
      const guide = await exerciseGuide(run, observations);
      stage = 'transfer';
      const transfer = await exerciseTransfer(run, observations);
      stage = 'mutual-audio';
      const mutualAudio = await exerciseSharedAudio(run, observations);
      A.deepEqual(observations, { pageErrors: [], httpErrors: [], outside: [] });
      console.log(JSON.stringify({ engine, version: run.browser.version(), synthetic: true,
        rootMode: process.env.QA_STATIC_DIR ? 'built-static' : 'source', sampleRate: audio.sampleRate, audio, guide, transfer, mutualAudio,
        observations, limits: 'Linux browser local synthetic 8′/4′/16′ register exercises; no hardware or learner outcomes' }));
    } catch (error) {
      console.error(JSON.stringify({ stage, observations, exactOfflineCounts: [audio.schedules, audio.positions],
        exactOfflineMaximumResidual: audio.maxResidual }));
      throw error;
    }
  } finally {
    try { await run.browser?.close(); } finally { run.server.close(); }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
