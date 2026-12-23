'use strict';

// Native Chromium/WPE witness for an opt-in staged rehearsal. All scoring
// vectors and rendered expectations below are independent of product imports.
const A = require('node:assert/strict');
const F = require('node:fs/promises');
const P = require('node:path');
const { createServer } = require('node:http');
const { createHash } = require('node:crypto');
const PW = require('playwright');

const ROOM = '/conducting-lab.html';
const ASSETS = ['/src/fermata-bridge.css', '/src/fermata-bridge-model.js', '/src/fermata-bridge-view.js'].sort();
const ROOT = '[data-fermata-bridge]';
const OPEN = '[data-open-fermata-bridge]';
const LEGACY = '#cd-start';
const names = ['cut', 'prep', 'entry'];
const engine = process.env.QA_BROWSER || process.env.QA_ENGINE || 'chromium';
const packageMode = process.env.QA_STATIC_DIR ? 'static' : 'source';
const sampleRate = 48000;
const guide = { frames: 7200, end: 9, cut: 3, prep: 4, entry: 5, midi: [60, 67] };
const transfer = { frames: 5760, end: 10, cut: 2, prep: 5, entry: 6, midi: [62, 69] };
const expected = { guide, transfer };
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.json': 'application/json', '.woff2': 'font/woff2',
};
const digest = data => createHash('sha256').update(data).digest('hex');

async function serve() {
  const root = await F.realpath(process.env.QA_STATIC_DIR || process.env.QA_APP_ROOT || P.resolve(__dirname, '..'));
  const identities = Object.fromEntries(await Promise.all([ROOM, ...ASSETS].map(async url =>
    [url, digest(await F.readFile(P.resolve(root, '.' + url)))])));
  const rawPort = process.env.QA_PORT || '0';
  A.match(rawPort, /^\d{1,5}$/);
  A.ok(Number(rawPort) <= 65535);
  const server = createServer(async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
      const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (path === '/favicon.ico') return res.writeHead(204).end();
      if (path !== ROOM && path !== '/styles.css' && !/^\/(?:src|assets)\//.test(path)) return res.writeHead(404).end();
      const file = await F.realpath(P.resolve(root, '.' + path));
      const type = mime[P.extname(file)];
      if (!file.startsWith(root + P.sep) || !type) return res.writeHead(404).end();
      const bytes = await F.readFile(file);
      return res.writeHead(200, { 'Content-Type': type, 'Content-Length': bytes.length, 'Cache-Control': 'no-store' })
        .end(req.method === 'HEAD' ? undefined : bytes);
    } catch {
      if (!res.headersSent) res.writeHead(404);
      res.end();
    }
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(Number(rawPort), '127.0.0.1', resolve));
  return { server, identities, origin: 'http://127.0.0.1:' + server.address().port };
}

function observe({ noCanvas, root, opener }) {
  const out = window.__fermata = { audio: [], effects: [], failedWrap: [], events: [], keys: [], annex: [], oscillators: [] };
  if (noCanvas) HTMLCanvasElement.prototype.getContext = () => null;
  const id = new WeakMap(), edges = new Map(), destinations = new Set();
  let sequence = 0;
  const getId = object => {
    if (!id.has(object)) id.set(object, ++sequence);
    return id.get(object);
  };
  const remember = (proto, key, transform) => {
    const fn = proto?.[key];
    if (typeof fn !== 'function') return;
    try {
      const wrapped = transform(fn);
      proto[key] = wrapped;
      if (proto[key] !== wrapped) out.failedWrap.push(key);
    } catch { out.failedWrap.push(key); }
  };
  out.audibleRoute = (node, seen = new Set()) => {
    if (destinations.has(node)) return true;
    if (seen.has(node)) return false;
    seen.add(node);
    return [...(edges.get(node) ?? [])].some(next => out.audibleRoute(next, seen));
  };
  for (const key of ['AudioContext', 'webkitAudioContext', 'OfflineAudioContext', 'webkitOfflineAudioContext', 'Audio']) {
    if (typeof window[key] !== 'function') continue;
    window[key] = new Proxy(window[key], {
      construct(ctor, args, New) {
        const obj = Reflect.construct(ctor, args, New);
        out.audio.push({ name: key, id: getId(obj) });
        return obj;
      },
    });
  }
  remember(window.AudioNode?.prototype, 'connect', native => function (destination, ...rest) {
    const value = native.call(this, destination, ...rest);
    if (destination && typeof destination === 'object') {
      const from = getId(this), to = getId(destination);
      if (destination === this.context.destination) destinations.add(to);
      if (!edges.has(from)) edges.set(from, new Set());
      edges.get(from).add(to);
      out.events.push({ what: 'connect', from, to, ctx: getId(this.context),
        direct: destination === this.context.destination });
    }
    return value;
  });
  remember(window.AudioNode?.prototype, 'disconnect', native => function (...args) {
    const value = native.apply(this, args), from = getId(this);
    const to = args[0] && typeof args[0] === 'object' ? getId(args[0]) : null;
    if (to === null) edges.delete(from);
    else edges.get(from)?.delete(to);
    out.events.push({ what: 'disconnect', from, to, ctx: getId(this.context) });
    return value;
  });
  const start = (prototype, kind, rows) => remember(prototype, 'start', native => function (...args) {
    const value = native.apply(this, args);
    const node = getId(this), ctx = getId(this.context);
    rows.push(kind === 'annex' ? {
      node, ctx, args, at: this.context.currentTime,
      rate: this.buffer?.sampleRate, frames: this.buffer?.length, channels: this.buffer?.numberOfChannels,
      pcm: this.buffer?.getChannelData(0).slice(),
    } : { node, ctx, args });
    out.events.push({ what: kind + '-start', node, ctx, ownReachable: out.audibleRoute(node),
      // Capture at the handoff boundary rather than after a delayed state poll.
      otherReachable: (kind === 'annex' ? out.oscillators : out.annex).some(item => out.audibleRoute(item.node)) });
    this.addEventListener('ended', () => out.events.push({ what: kind + '-ended', node, ctx }), { once: true });
    return value;
  });
  start(window.AudioBufferSourceNode?.prototype, 'annex', out.annex);
  start(window.OscillatorNode?.prototype, 'host', out.oscillators);
  remember(window.AudioBufferSourceNode?.prototype, 'stop', native => function (...args) {
    const value = native.apply(this, args);
    out.events.push({ what: 'annex-stop', node: getId(this), ctx: getId(this.context), clock: this.context.currentTime });
    return value;
  });

  for (const [proto, keys] of [
    [window.Storage?.prototype, ['setItem', 'removeItem', 'clear']],
    [window.History?.prototype, ['pushState', 'replaceState']],
    [window.HTMLMediaElement?.prototype, ['play']],
    [window.IDBFactory?.prototype, ['open', 'deleteDatabase']],
    [window.Navigator?.prototype, ['sendBeacon', 'getUserMedia', 'webkitGetUserMedia']],
    [navigator.mediaDevices && Object.getPrototypeOf(navigator.mediaDevices), ['getUserMedia', 'getDisplayMedia', 'enumerateDevices']],
    [navigator.permissions && Object.getPrototypeOf(navigator.permissions), ['query', 'request']],
    [window.ServiceWorkerContainer?.prototype, ['register']],
    [window.CacheStorage?.prototype, ['open', 'delete']],
  ]) for (const key of keys) remember(proto, key, native => function (...args) {
    out.effects.push(key);
    return native.apply(this, args);
  });

  for (const type of ['click', 'keydown', 'touchstart', 'pointerdown']) document.addEventListener(type, e => {
    const control = e.target?.closest?.('button,select,input,a[href]');
    if (!control?.closest([root, opener, '#cd-start'].join(','))) return;
    const key = ['case', 'station', 'slot', 'write', 'submit', 'preview', 'stop', 'reset', 'reading']
      .find(k => control.hasAttribute('data-fb-' + k));
    out.keys.push({ type, key: e.key, role: key || (control.matches(opener) ? 'opener' : 'legacy'),
      value: key && control.getAttribute('data-fb-' + key), trusted: e.isTrusted, pointer: e.pointerType });
  }, { capture: true, passive: true });
}

const control = (page, name, value) => page.locator(ROOT + ' [data-fb-' + name + (value === undefined ? '' : '="' + value + '"') + ']');
const choose = (target, touch) => touch ? target.tap() : target.press('Enter');
const synthetic = target => target.evaluate(el => el.click());
const waitState = (p, state) => p.waitForFunction(s =>
  document.querySelector('[data-fb-audio-state]')?.dataset.fbPlayback === s, state);
const frame = p => p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const testCounts = p => p.evaluate(() => ({
  annex: __fermata.annex.length, host: __fermata.oscillators.length, contexts: __fermata.audio.length,
  effects: __fermata.effects.slice(), failedWrap: __fermata.failedWrap.slice(),
}));
const getDraft = p => control(p, 'mark').evaluateAll(els =>
  Object.fromEntries(els.map(e => [e.dataset.fbMark, (e.dataset.fbValue || '')])));
const blankDraft = Object.fromEntries(names.map(k => [k, '']));

async function write(p, o, name, index) {
  const before = await getDraft(p);
  await choose(control(p, 'station', name), o.touch);
  await choose(control(p, 'slot', index), o.touch);
  A.deepEqual(await getDraft(p), before, 'Preselect mutated the written score for ' + name);
  await synthetic(control(p, 'write'));
  A.deepEqual(await getDraft(p), before, 'Untrusted click wrote the score');
  await choose(control(p, 'write'), o.touch);
  A.deepEqual(await getDraft(p), { ...before, [name]: String(index) }, 'Native write did not preserve independent marks');
}

async function marks(p, o, data) {
  for (const name of names) await write(p, o, name, data[name]);
}

async function grade(p, o, axis) {
  const target = control(p, 'result');
  A.equal(await target.getAttribute('data-fb-state'), 'idle', 'Stale receipt carried into edit');
  await synthetic(control(p, 'submit'));
  A.equal(await target.getAttribute('data-fb-state'), 'idle', 'Untrusted click issued an assessment receipt');
  await choose(control(p, 'submit'), o.touch);
  A.equal(await target.getAttribute('data-fb-state'), axis.every(Boolean) ? 'pass' : 'retry');
  A.deepEqual(await control(p, 'check').evaluateAll(els =>
    Object.fromEntries(els.map(e => [e.dataset.fbCheck, e.dataset.fbOk]))),
  Object.fromEntries(names.map((key, i) => [key, String(axis[i])])), 'Independent marks were graded incorrectly');
}

async function layout(p, o, name) {
  await frame(p);
  const layout = await p.locator(ROOT).evaluate(host => {
    const visible = e => !!e.getClientRects().length && getComputedStyle(e).visibility === 'visible';
    const controls = [...host.querySelectorAll('button,input,select,a[href]')].filter(visible).map(e => {
      const r = e.getBoundingClientRect();
      return { x: r.left, right: r.right, height: r.height, width: r.width, name: e.textContent.trim() };
    });
    const boxes = [...host.querySelectorAll('.fb-cuboid,.fb-gallery')].filter(visible).map(e => {
      const style = getComputedStyle(e);
      return [style.perspective, style.transform, style.transformStyle];
    });
    return { controls, boxes, doc: document.documentElement.scrollWidth, window: innerWidth,
      excess: host.scrollWidth - host.clientWidth, mode: host.dataset.fbMode, planMode: host.dataset.fbPlanMode,
      forced: matchMedia('(forced-colors: active)').matches };
  });
  A.equal(layout.doc, o.width, name + ' viewport overflow: ' + JSON.stringify(layout));
  A.equal(layout.window, o.width);
  A.equal(layout.forced, !!o.forced);
  A.equal(layout.mode, o.touch ? 'spatial' : 'flat');
  A.equal(layout.planMode, o.touch ? 'audio' : 'event-reading');
  A.ok(layout.excess <= 1);
  A.ok(layout.controls.length >= 12, 'Not all native controls are present');
  for (const r of layout.controls) A.ok(r.x >= -.1 && r.right <= o.width + .35 && r.width >= 43.99 &&
    r.height >= 43.99, 'Target smaller than 44px or out of viewport: ' + JSON.stringify(r));
  if (o.touch) A.ok(layout.boxes.some(([perspective, transform, retained]) =>
    perspective !== 'none' || transform.startsWith('matrix3d(') || retained === 'preserve-3d'),
  'No computed three-dimensional geometry: ' + JSON.stringify(layout.boxes));
  return { mode: layout.mode, planMode: layout.planMode, controls: layout.controls.length,
    minTarget: Math.min(...layout.controls.flatMap(r => [r.width, r.height])) };
}

// Take actual native AudioBufferSourceNode.buffer bytes just before start,
// then independently compare EVERY frame, including both sides of the gap.
async function pcm(p, n, example) {
  const result = await p.evaluate(({ n, example }) => {
    const r = __fermata.annex[n];
    const cut = example.frames * example.cut, entry = example.frames * example.entry, end = example.frames * example.end;
    const errors = [], words = new Uint32Array(r.pcm.buffer);
    let max = 0, compared = 0, inGap = 0, gapNonzero = 0, firstNonzero = 0, secondNonzero = 0;
    const w = example.midi.map(m => 2 * Math.PI * 440 * 2 ** ((m - 69) / 12) / 48000);
    for (let i = 0; i < end; i++) {
      const length = i < cut ? cut : i >= entry ? end - entry : 0;
      const x = i < cut ? i : i - entry;
      const wanted = length ? Math.fround(.16 * Math.sin(w[i < cut ? 0 : 1] * x) *
        Math.max(0, Math.min(1, x / 96, (length - 1 - x) / 96))) : 0;
      const v = r.pcm[i], diff = Math.abs(v - wanted);
      compared++;
      if (i >= cut && i < entry) { inGap++; if (v !== 0) gapNonzero++; }
      if (i < cut && Math.abs(v) > .02) firstNonzero++;
      if (i >= entry && Math.abs(v) > .02) secondNonzero++;
      if (!Number.isFinite(v) || diff > 1e-7) { if (errors.length < 8) errors.push([i, v, wanted]); }
      if (diff > max) max = diff;
    }
    // Compare exact transferred 32-bit words for equal-PCM foil outside browser
    // math libraries as a native byte identity witness.
    const packed = new Uint8Array(words.length * 4);
    const bytes = new DataView(packed.buffer);
    for (let i = 0; i < words.length; i++) bytes.setUint32(i * 4, words[i], true);
    const encode = () => {
      let binary = '';
      for (let i = 0; i < packed.length; i += 8192) binary += String.fromCharCode(...packed.subarray(i, i + 8192));
      return btoa(binary);
    };
    return { rate: r.rate, frames: r.frames, channels: r.channels, at: r.args[0], cut, entry, compared, max, inGap,
      gapNonzero, firstNonzero, secondNonzero, bad: errors, bytes: encode() };
  }, { n, example });
  A.equal(result.rate, sampleRate);
  A.equal(result.frames, example.frames * example.end);
  A.equal(result.channels, 1);
  A.equal(result.compared, result.frames);
  A.equal(result.inGap, example.frames * (example.entry - example.cut));
  A.equal(result.gapNonzero, 0, 'Sustain, prep, or re-entry crossed actual silent boundary');
  A.ok(result.firstNonzero > 1000 && result.secondNonzero > 1000, 'Silent buffer cannot prove deliberate sounding segments');
  A.deepEqual(result.bad, []);
  const { bytes, ...metrics } = result;
  return { ...metrics, sha256: digest(Buffer.from(bytes, 'base64')) };
}

async function preview(p, o, n) {
  await synthetic(control(p, 'preview'));
  await frame(p);
  A.equal((await testCounts(p)).annex, n, 'Synthetic preview caused a native source start');
  await choose(control(p, 'preview'), o.touch);
  await p.waitForFunction(n => __fermata.annex.length === n + 1, n);
}

async function proveDisconnected(p, n) {
  await p.waitForFunction(n => {
    const row = __fermata.annex[n];
    return row && !__fermata.audibleRoute(row.node) &&
      __fermata.events.some(e => e.node === row.node && e.what === 'annex-stop' &&
        e.clock < row.args[0] + row.frames / row.rate - .002);
  }, n);
}

async function runMode(browser, origin, identities, o) {
  const p = await browser.newPage({ viewport: { width: o.width, height: 800 }, hasTouch: !!o.touch,
    reducedMotion: 'reduce', forcedColors: o.forced ? 'active' : 'none' });
  const logs = { network: [], bad: [], foreign: [], downloads: [] }, seen = [];
  p.setDefaultTimeout(7500);
  p.on('pageerror', e => logs.bad.push(e.stack || String(e)));
  p.on('console', msg => { if (msg.type() === 'error') logs.bad.push(msg.text()); });
  p.on('requestfailed', r => logs.bad.push(r.failure()?.errorText + ' ' + new URL(r.url()).pathname));
  p.on('download', d => logs.downloads.push(d.suggestedFilename()));
  p.on('response', r => {
    const path = new URL(r.url()).pathname;
    if (r.status() >= 400) logs.bad.push(r.status() + ' ' + path);
    if (ASSETS.includes(path)) seen.push(r.body().then(bytes => [path, digest(bytes)], e => [path, String(e)]));
  });
  try {
    await p.route('**/*', r => {
      const u = new URL(r.request().url());
      if (u.origin !== origin) { logs.foreign.push(u.origin + u.pathname); return r.abort(); }
      logs.network.push([u.pathname, r.request().method()]);
      return r.continue();
    });
    await p.addInitScript(observe, { noCanvas: !!o.noCanvas, root: ROOT, opener: OPEN });
    const response = await p.goto(origin + ROOM);
    A.equal(response?.status(), 200);
    A.equal(digest(await response.body()), identities[ROOM], 'Unexpected room bytes');
    const ua = await p.evaluate(() => navigator.userAgent);
    A.ok(engine === 'chromium' ? /\b(?:Headless)?Chrome\//.test(ua) :
      /\bVersion\/[\d.]+.*\bSafari\//.test(ua) && !/\b(?:Headless)?Chrome\//.test(ua), ua);
    await frame(p);
    const cold = { annex: 0, host: 0, contexts: 0, effects: [], failedWrap: [] };
    A.deepEqual(await testCounts(p), cold);
    const opener = p.locator(OPEN);
    await synthetic(opener);
    A.equal(await opener.getAttribute('aria-expanded'), 'false');
    A.deepEqual(logs.network.filter(([path]) => ASSETS.includes(path)), [], 'Cold or synthetic entry fetched annex');
    await choose(opener, o.touch);
    await control(p, 'case', 'guide').waitFor({ state: 'visible' });
    A.deepEqual(Object.fromEntries(await Promise.all(seen)),
      Object.fromEntries(ASSETS.map(file => [file, identities[file]])), 'Presented asset bytes differ');
    A.equal(await opener.getAttribute('aria-expanded'), 'true');
    A.deepEqual(await getDraft(p), blankDraft);
    A.deepEqual(await testCounts(p), cold, 'Annex autoplay, context request, or side effect');
    if (!o.touch) {
      await opener.focus(); await p.keyboard.press('Tab');
      A.ok(await control(p, 'case', 'guide').evaluate(el => el === document.activeElement),
        'Opened annex not reachable in keyboard order');
    }

    const layouts = { guide: await layout(p, o, 'guide') };
    const audio = {};
    await marks(p, o, guide);
    await grade(p, o, [true, true, true]);
    if (o.touch) {
      A.deepEqual(await testCounts(p), cold, 'Writing and grading started audio');
      await preview(p, o, 0);
      audio.guide = await pcm(p, 0, guide);
      await waitState(p, 'ended');
      A.equal(await p.evaluate(() => __fermata.events.some(e => e.node === __fermata.annex[0].node &&
        e.what === 'annex-ended')), true);
    }
    await write(p, o, 'cut', 2);
    await grade(p, o, [false, true, true]);
    await write(p, o, 'cut', 3);
    await write(p, o, 'entry', 6);
    await grade(p, o, [true, true, false]);
    await choose(control(p, 'case', 'transfer'), o.touch);
    A.deepEqual(await getDraft(p), blankDraft);
    A.equal(await control(p, 'result').getAttribute('data-fb-state'), 'idle');
    layouts.transfer = await layout(p, o, 'transfer');

    await marks(p, o, { ...transfer, prep: 3 });
    await grade(p, o, [true, false, true]);
    if (o.touch) {
      await preview(p, o, 1);
      audio.earlyPrep = await pcm(p, 1, transfer);
      await waitState(p, 'ended');
    }
    await write(p, o, 'prep', 2);
    A.ok(await control(p, 'preview').isDisabled(), 'Coincident cutoff and prep could audition');
    await grade(p, o, [true, false, true]);
    await write(p, o, 'prep', transfer.prep);
    await grade(p, o, [true, true, true]);
    const lifecycle = { silent: !o.touch };
    if (o.touch) {
      await preview(p, o, 2);
      await choose(control(p, 'stop'), true);
      await proveDisconnected(p, 2);
      audio.expectedPrep = await pcm(p, 2, transfer);
      A.equal(audio.expectedPrep.sha256, audio.earlyPrep.sha256, 'Transfer prep unexpectedly altered identical audible cues');
      A.equal(await control(p, 'result').getAttribute('data-fb-state'), 'pass', 'Stopping sound changed score');

      await preview(p, o, 3);
      await write(p, o, 'prep', 4);
      await proveDisconnected(p, 3);
      audio.editedAfterStart = await pcm(p, 3, transfer);
      A.equal(audio.editedAfterStart.sha256, audio.expectedPrep.sha256);
      A.equal(await control(p, 'result').getAttribute('data-fb-state'), 'idle', 'Edit left a stale pass');
      await grade(p, o, [true, false, true]);
      lifecycle.explicitStopAndEdit = true;

      const legacy = p.locator(LEGACY);
      await legacy.tap();
      await p.waitForFunction(() => __fermata.oscillators.some(row => __fermata.audibleRoute(row.node)));
      const beforeSwitch = (await testCounts(p)).host;
      await preview(p, o, 4);
      await p.waitForFunction(() => !__fermata.oscillators.some(row => __fermata.audibleRoute(row.node)));
      A.equal(await legacy.getAttribute('aria-pressed'), 'false');
      await legacy.tap();
      await p.waitForFunction(before => __fermata.oscillators.length > before, beforeSwitch);
      await proveDisconnected(p, 4);
      audio.hostTakeover = await pcm(p, 4, transfer);
      A.equal(audio.hostTakeover.sha256, audio.expectedPrep.sha256);
      A.equal(await p.evaluate(() => __fermata.events.some(e =>
        /^(annex|host)-start$/.test(e.what) && e.otherReachable)), false, 'Annex and host simultaneously routed active sources');
      await legacy.tap(); // stop host only
      await p.waitForFunction(() => document.querySelector('#cd-start').getAttribute('aria-pressed') === 'false');
      lifecycle.hostMutualExclusion = true;

      await preview(p, o, 5);
      await choose(opener, o.touch);
      await proveDisconnected(p, 5);
      audio.closed = await pcm(p, 5, transfer);
      A.equal(audio.closed.sha256, audio.expectedPrep.sha256);
      A.ok(await p.evaluate(() => __fermata.events.filter(e => e.what === 'annex-start').every(e => e.ownReachable)));
      lifecycle.closeDisconnection = true;
    } else {
      // Audio actions may be absent/disabled in reading mode; grading must not
      // need audio. One reading-mode fake click should never request a context.
      const player = control(p, 'preview');
      if (await player.count() && await player.isVisible()) await synthetic(player);
      A.deepEqual(await testCounts(p), cold);
      await choose(opener, o.touch);
    }

    A.equal(await opener.getAttribute('aria-expanded'), 'false');
    await control(p, 'case', 'guide').waitFor({ state: 'hidden' });
    if (!o.touch) A.ok(await opener.evaluate(el => el === document.activeElement), 'Annex close lost keyboard focus');
    await choose(opener, o.touch);
    await control(p, 'case', 'guide').waitFor({ state: 'visible' });
    A.deepEqual(await getDraft(p), blankDraft);
    A.equal(await control(p, 'case', 'guide').getAttribute('aria-pressed'), 'true');
    A.equal(await control(p, 'result').getAttribute('data-fb-state'), 'idle');
    const done = await testCounts(p);
    if (o.touch) A.equal(done.annex, 6, 'Unexpected extra annex start');
    A.deepEqual(done.effects, []);
    A.deepEqual(done.failedWrap, []);
    A.deepEqual(logs.bad, []);
    A.deepEqual(logs.foreign, []);
    A.deepEqual(logs.downloads, []);
    A.ok(logs.network.every(([, method]) => ['GET', 'HEAD'].includes(method)));
    const keys = await p.evaluate(() => __fermata.keys);
    for (const role of ['station', 'slot', 'write', 'submit']) A.ok(keys.some(e =>
      e.role === role && e.trusted && (o.touch ? e.type === 'touchstart' || e.type === 'pointerdown' &&
        e.pointer === 'touch' : e.type === 'keydown' && e.key === 'Enter')), 'Not an actual input ' + role);
    return { engine, version: browser.version(), package: packageMode, viewport: o.width, touch: !!o.touch,
      noCanvas: !!o.noCanvas, forced: !!o.forced, layouts, audio, lifecycle, trustedInput: true,
      nativeStarts: done.annex, gradeVectors: o.touch ? 7 : 6,
      framesCompared: Object.values(audio).reduce((n, a) => n + a.compared, 0),
      roomSha256: identities[ROOM], assetSha256: Object.fromEntries(ASSETS.map(path => [path, identities[path]])),
      noSideEffects: true, lazyExactBytes: true, reopenedClean: true, errors: logs.bad };
  } catch (e) {
    console.error(JSON.stringify({ engine, package: packageMode, o, logs }));
    throw e;
  } finally { await p.close(); }
}

(async () => {
  A.ok(['chromium', 'webkit'].includes(engine), 'Unsupported native engine ' + engine);
  const { server, origin, identities } = await serve();
  let browser;
  try {
    browser = await PW[engine].launch({
      executablePath: process.env.BROWSER_EXECUTABLE || process.env.BROWSER_EXECUTABLE_PATH || undefined,
      ...(engine === 'chromium' ? { args: ['--no-sandbox', '--disable-dev-shm-usage'] } : {}),
    });
    A.equal(browser.browserType().name(), engine);
    for (const o of [{ width: 320, touch: true }, { width: 264, noCanvas: true }, { width: 264, forced: true }])
      console.log(JSON.stringify({ suite: 'M453 fermata bridge', ...await runMode(browser, origin, identities, o) }));
  } finally {
    try { await browser?.close(); }
    finally { await new Promise((resolve, reject) => server.close(e => e ? reject(e) : resolve())); }
  }
})().catch(e => { console.error(e.stack || e); process.exitCode = 1; });
