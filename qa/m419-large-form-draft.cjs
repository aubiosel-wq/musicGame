'use strict';

// Native 320px cross-document checkout, archive and restore. The oracle is
// independent of app model code; real Web Audio is only used in the proof lane.
const A = require('node:assert/strict');
const { readFile, realpath } = require('node:fs/promises');
const { createServer } = require('node:http');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
const Type = { chromium, webkit }[engine];
A.ok(Type, 'Set QA_BROWSER=chromium or webkit');
const port = Number(process.env.QA_PORT || 0);
A.ok(Number.isInteger(port) && port >= 0 && port <= 65535, 'Invalid QA_PORT');
const repository = path.resolve(__dirname, '..');
const room = '/large-form-rehearsal.html';
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.json': 'application/json'
};
const fields = ['carrier', 'density', 'support', 'octave'];
const versions = ['a', 'b'];
const blocks = [0, 1, 2, 3];
const keys = {
  guide: 'overtone:large-form-draft:v1:guide',
  transfer: 'overtone:large-form-draft:v1:transfer'
};
const row = (carrier='felt', density='space', support='round', octave=0) => ({ carrier, density, support, octave });
const blank = () => ({ a: blocks.map(() => row()), b: blocks.map(() => row()) });
const guided = () => {
  const draft = blank();
  draft.b[0].density = 'pulse';
  draft.b[2].carrier = 'reed';
  return draft;
};
const transferred = () => {
  const draft = blank();
  draft.a[1].density = 'pulse';
  draft.b[3].support = 'grain';
  return draft;
};
const matrix = {
  a: [row('reed','pulse','round',0), row('glass','space','grain',12),
    row('reed','space','round',12), row('glass','pulse','grain',0)],
  b: [row('glass','space','round',12), row('reed','pulse','grain',0),
    row('felt','pulse','round',12), row('reed','space','grain',0)],
};

async function host() {
  const root = await realpath(process.env.QA_STATIC_DIR || process.env.QA_APP_ROOT || repository);
  const server = createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (pathname === '/favicon.ico') return res.writeHead(204).end();
      if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
      const target = await realpath(path.resolve(root, '.' + pathname));
      if (!target.startsWith(root + path.sep)) return res.writeHead(404).end();
      const bytes = await readFile(target);
      res.writeHead(200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream',
        'Content-Length': bytes.length, 'Cache-Control': 'no-store' }).end(req.method === 'HEAD' ? undefined : bytes);
    } catch { if (!res.headersSent) res.writeHead(404); res.end(); }
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
  return { server, root, origin: 'http://127.0.0.1:' + server.address().port };
}

function probe(options) {
  const q = window.__m419qa = { id: Math.random(), touch: [], enter: [], tabs: 0,
    audio: [], starts: [], stops: [], plays: [], stores: [], deny: false };
  if (options.noCanvas) HTMLCanvasElement.prototype.getContext = () => null;
  const nameOf = e => e.target?.closest('[id]')?.id ?? null;
  document.addEventListener('touchstart', e => {
    if (e.isTrusted) q.touch.push(nameOf(e));
  }, { capture: true, passive: true });
  document.addEventListener('keydown', e => {
    if (e.isTrusted && e.key === 'Enter') q.enter.push(nameOf(e));
    if (e.isTrusted && e.key === 'Tab') q.tabs++;
  }, true);
  document.addEventListener('play', e => q.plays.push(nameOf(e)), true);
  for (const name of ['AudioContext', 'webkitAudioContext', 'OfflineAudioContext', 'webkitOfflineAudioContext']) {
    const C = window[name];
    if (typeof C === 'function') window[name] = new Proxy(C, {
      construct(target, args, newTarget) {
        q.audio.push(name);
        return Reflect.construct(target, args, newTarget);
      },
    });
  }
  const N = window.OscillatorNode;
  if (N) {
    const start = N.prototype.start, stop = N.prototype.stop;
    const ids = new WeakMap();
    N.prototype.start = function(at) {
      const i = q.starts.length; ids.set(this, i); q.starts.push([i, at]);
      return start.call(this, at);
    };
    N.prototype.stop = function(at) {
      q.stops.push([ids.get(this), at]);
      return stop.call(this, at);
    };
  }
  const rawGet = Storage.prototype.getItem, rawSet = Storage.prototype.setItem;
  q.peek = key => rawGet.call(window.localStorage, key);
  q.seed = (key, value) => rawSet.call(window.localStorage, key, value);
  for (const name of ['getItem', 'setItem', 'removeItem', 'clear']) {
    const original = Storage.prototype[name];
    Storage.prototype[name] = function (...args) {
      q.stores.push({ op: name, key: args[0] ?? null, local: this === window.localStorage });
      if (q.deny) throw new DOMException('Fixture denied Storage operation', 'SecurityError');
      return original.apply(this, args);
    };
  }
}

async function open(context, origin, observed, noCanvas) {
  const p = await context.newPage();
  p.setDefaultTimeout(7000);
  p.on('pageerror', e => observed.errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') observed.errors.push(m.text()); });
  p.on('response', r => { if (r.status() >= 400) observed.http.push(r.status() + ' ' + r.url()); });
  await p.addInitScript(probe, { noCanvas });
  A.equal((await p.goto(origin + room))?.status(), 200);
  await q(p, 'carrier').locator('option').first().waitFor({ state: 'attached' });
  A.equal(await q(p, 'draft-save').count(), 1, 'explicit draft save control missing');
  await visibleRoom(p, noCanvas);
  return p;
}
async function fresh(browser, origin, observed, noCanvas) {
  const context = await browser.newContext({ viewport: { width: 320, height: 568 },
    hasTouch: !noCanvas, forcedColors: noCanvas ? 'active' : 'none', reducedMotion: 'reduce', serviceWorkers: 'block' });
  try {
    await context.route('**/*', route => {
      const req = route.request(), url = new URL(req.url());
      if (req.resourceType() === 'media' || /.(flac|wav|mp3|ogg|mp4|webm)$/i.test(url.pathname)) observed.media.push(req.url());
      if (url.origin !== origin) observed.external.push([req.method(), req.url()]);
      if (!['GET', 'HEAD'].includes(req.method())) observed.methods.push([req.method(), req.url()]);
      return url.origin === origin && ['GET', 'HEAD'].includes(req.method()) ? route.continue() : route.abort();
    });
    const p = await open(context, origin, observed, noCanvas);
    return { p, context };
  } catch (e) { await context.close(); throw e; }
}

const q = (p, id) => p.locator('#lf-' + id);
const fire = (button, mode) => mode === 'touch' ? button.tap() : button.press('Enter');
const status = p => q(p, 'draft-status').getAttribute('data-state');
const caseButton = (p, name) => p.locator('button[data-case="' + name + '"]');
const selectCase = (p, name, mode) => fire(caseButton(p, name), mode);
const keysOf = (p, id) => p.evaluate(name => __m419qa.peek(name), keys[id]);
const observedStorage = p => p.evaluate(() => __m419qa.stores.slice());
const observedSound = p => p.evaluate(() => ({ contexts: __m419qa.audio.length,
  starts: __m419qa.starts.length, stops: __m419qa.stops.length, plays: __m419qa.plays.length }));
const noSound = async p => A.deepEqual(await observedSound(p), { contexts: 0, starts: 0, stops: 0, plays: 0 });
function storeOps(history, op) { return history.filter(x => x.op === op); }
const op = (name, id) => ({ op: name, key: keys[id], local: true });

async function visibleRoom(p, noCanvas) {
  const viewport = await p.evaluate(() => [innerWidth, innerHeight, document.documentElement.scrollWidth,
    matchMedia('(forced-colors: active)').matches]);
  A.deepEqual(viewport, [320, 568, 320, noCanvas], '320px room reflow and browser mode');
  if (noCanvas) {
    A.ok(await q(p, 'fallback').isVisible());
    A.equal(await q(p, 'scene').getAttribute('data-renderer'), null);
  } else A.equal(await q(p, 'scene').getAttribute('data-renderer'), 'perspective');
  return Math.min(...await p.locator('#lf-draft-save,#lf-draft-load').evaluateAll(es =>
    es.map(e => Math.min(e.getBoundingClientRect().width, e.getBoundingClientRect().height))));
}
async function position(p, v, block) {
  await q(p, 'version').selectOption(v);
  await q(p, 'block').selectOption(String(block));
}
async function current(p) {
  const out = {};
  for (const f of fields) out[f] = await q(p, f).inputValue();
  out.octave = Number(out.octave);
  return out;
}
async function inspectDraft(p) {
  const out = { a: [], b: [] };
  for (const v of versions) for (const i of blocks) {
    await position(p, v, i);
    out[v].push(await current(p));
  }
  return out;
}
async function write(p, draft) {
  for (const v of versions) for (const i of blocks) {
    await position(p, v, i);
    for (const f of fields) await q(p, f).selectOption(String(draft[v][i][f]));
  }
}
async function coldEvidence(p) {
  A.ok(await q(p, 'answer-0').isDisabled() && await q(p, 'answer-1').isDisabled());
  A.equal(await q(p, 'answer-0').inputValue(), '');
  A.equal(await q(p, 'answer-1').inputValue(), '');
  A.equal(await q(p, 'receipt').locator('li').count(), 0);
  A.equal(await q(p, 'result').getAttribute('data-state'), 'ready');
  A.equal(await q(p, 'audio').getAttribute('data-state'), 'idle');
}
async function waitStatus(p, value) {
  await p.waitForFunction(s => document.querySelector('#lf-draft-status')?.dataset.state === s, value);
  if (value !== 'idle') A.match(await q(p, 'draft-status').textContent(), /\p{Script=Han}/u);
}
async function save(p, mode, id, draft) {
  const before = (await observedStorage(p)).length;
  await fire(q(p, 'draft-save'), mode);
  await waitStatus(p, 'saved');
  const access = (await observedStorage(p)).slice(before);
  A.deepEqual(storeOps(access, 'setItem'), [op('setItem', id)]);
  A.ok(access.every(x => x.local && x.key === keys[id] && ['getItem','setItem'].includes(x.op)),
    'explicit save did not stay inside its own archive slot');
  A.deepEqual(JSON.parse(await keysOf(p, id)), { version: 1, caseId: id, draft }, 'archive packet must be draft only');
}
async function load(p, mode, id, expected) {
  const before = (await observedStorage(p)).length;
  await fire(q(p, 'draft-load'), mode);
  await waitStatus(p, expected);
  const access = (await observedStorage(p)).slice(before);
  A.ok(access.length > 0 && access.every(x => x.local && x.key === keys[id] && x.op === 'getItem'),
    'restoring must read only the active case, never write');
}
function awaitKeysAreReadOnly(history) {
  A.ok(history.every(x => x.local && ['getItem'].includes(x.op) && Object.values(keys).includes(x.key)));
}
async function blankOnLoad(p) {
  A.deepEqual(await inspectDraft(p), blank());
  A.ok(await caseButton(p, 'transfer').isDisabled(), 'cold load must not unlock transfer');
  await coldEvidence(p);
  await waitStatus(p, 'idle');
  await noSound(p);
  awaitKeysAreReadOnly(await observedStorage(p));
}
async function bitmap(p) {
  return q(p, 'scene').evaluate(el => {
    const ctx = el.getContext('2d'), m = ctx.getImageData(0, 0, el.width, el.height).data;
    let hash = 2166136261;
    for (const k of m) hash = Math.imul(hash ^ k, 16777619);
    return [el.width, el.height, hash >>> 0];
  });
}
async function nativeTile(p, v, block) {
  const canvas = q(p, 'scene');
  await canvas.scrollIntoViewIfNeeded();
  const { width:w, height:h } = await canvas.boundingBox();
  // Project the center of the authored tile (same geometry as the layout,
  // but no import from the browser app, model, or render implementation).
  const z = (v === 'a' ? -1.09 : 1.06) + .46, x = -3.7 + block * 1.82 + .81;
  const c = Math.cos(-.21), s = Math.sin(-.21), scale = Math.min(w*.83,h*1.36) / (8.9+z*c+x*s);
  const hit = { x:w*.49+(x*c-z*s)*scale, y:h*.58+(z*.58-.54)*scale };
  A.ok(hit.x > 0 && hit.x < w && hit.y > 0 && hit.y < h);
  await canvas.tap({ position: hit });
  A.equal(await q(p, 'version').inputValue(), v);
  A.equal(await q(p, 'block').inputValue(), String(block));
  A.ok(await p.evaluate(() => __m419qa.touch.includes('lf-scene')), 'Canvas choice was not native touch');
}

async function touchMatrix(browser, origin, observed) {
  const { p, context } = await fresh(browser, origin, observed, false);
  try {
    await blankOnLoad(p);
    A.ok(await visibleRoom(p, false) >= 44);
    await load(p, 'touch', 'guide', 'missing');
    await write(p, matrix);
    await nativeTile(p, 'b', 2);
    A.deepEqual(await current(p), matrix.b[2]);
    await nativeTile(p, 'a', 0);
    const savedPicture = await bitmap(p);
    await save(p, 'touch', 'guide', matrix);
    const savedRaw = await keysOf(p, 'guide');
    await q(p, 'carrier').selectOption('glass');
    A.equal(await keysOf(p, 'guide'), savedRaw, 'unsaved edit leaked into saved plan');
    A.equal(await keysOf(p, 'transfer'), null);
    await noSound(p);
    const touches = await p.evaluate(() => __m419qa.touch.slice());
    A.ok(touches.includes('lf-draft-save') && touches.includes('lf-draft-load'));
    const firstDocument = await p.evaluate(() => __m419qa.id);
    // A separate page in the same origin/storage context, not just the same view.
    const freshPage = await open(context, origin, observed, false);
    A.notEqual(await freshPage.evaluate(() => __m419qa.id), firstDocument);
    await blankOnLoad(freshPage);
    await nativeTile(freshPage, 'a', 0);
    const blankPicture = await bitmap(freshPage);
    A.notDeepEqual(blankPicture, savedPicture, 'recorded plan must differ visually from blank floor');
    await load(freshPage, 'touch', 'guide', 'restored');
    A.deepEqual(await bitmap(freshPage), savedPicture, 'recovered draft did not redraw the same spatial floor');
    A.deepEqual(await inspectDraft(freshPage), matrix);
    await coldEvidence(freshPage); await noSound(freshPage);
    A.ok(await caseButton(freshPage, 'transfer').isDisabled());
    A.equal(await keysOf(freshPage, 'guide'), savedRaw);
    const restoredDoc = await freshPage.evaluate(() => __m419qa.id);
    A.equal((await freshPage.reload())?.status(), 200);
    A.notEqual(await freshPage.evaluate(() => __m419qa.id), restoredDoc);
    await blankOnLoad(freshPage);
    A.equal(await keysOf(freshPage, 'guide'), savedRaw);
    return { renderer: 'perspective', nativeCanvasSelections: 3, archivedBlocks: 8, archivedSettings: 32,
      firstPageUnsavedDidNotAlterSlot: true, freshPageExplicitRestore: true, equivalentRestoredBitmap: true,
      coldReloadUnapplied: true, transferRemainedLocked: true, audioContexts: 0 };
  } finally { await context.close(); }
}

async function keyboardRejections(browser, origin, observed) {
  const { p, context } = await fresh(browser, origin, observed, true);
  try {
    await blankOnLoad(p);
    A.ok(await visibleRoom(p, true) >= 44);
    const was = blank(); was.a[0] = row('glass', 'pulse', 'grain', 12);
    await position(p, 'a', 0);
    for (const f of fields) await q(p, f).selectOption(String(was.a[0][f]));
    await save(p, 'keyboard', 'guide', was);
    const first = await keysOf(p, 'guide');
    await q(p, 'draft-save').focus();
    await p.keyboard.press('Tab');
    const focus = await q(p, 'draft-load').evaluate(e => ({
      focused: e === document.activeElement && e.matches(':focus-visible'),
      outline: getComputedStyle(e).outlineStyle, size: parseFloat(getComputedStyle(e).outlineWidth),
    }));
    A.ok(focus.focused && focus.outline !== 'none' && focus.size >= 2, 'no visible native Tab focus for restore');
    await q(p, 'carrier').selectOption('reed');
    const dirty = { ...was.a[0], carrier: 'reed' };
    await load(p, 'keyboard', 'guide', 'confirm');
    A.ok(await q(p, 'draft-confirmation').isVisible());
    await fire(q(p, 'draft-cancel'), 'keyboard');
    A.ok(await q(p, 'draft-confirmation').isHidden());
    A.deepEqual(await current(p), dirty);
    A.equal(await keysOf(p, 'guide'), first);

    await load(p, 'keyboard', 'guide', 'confirm');
    // Another tab can replace the slot between preflight and confirmation;
    // do not apply either version under a stale confirmation.
    const independent = await open(context, origin, observed, true);
    await blankOnLoad(independent);
    await save(independent, 'keyboard', 'guide', blank());
    const other = await keysOf(independent, 'guide');
    A.notEqual(other, first);
    await independent.close();
    await p.bringToFront();
    await fire(q(p, 'draft-confirm'), 'keyboard');
    await waitStatus(p, 'changed');
    A.deepEqual(await current(p), dirty);
    A.equal(await keysOf(p, 'guide'), other);

    for (const bad of [
      '[not JSON',
      JSON.stringify({ version: 1, caseId: 'transfer', draft: guided() }),
      JSON.stringify({ version: 1, caseId: 'guide', draft: guided(), answers: ['denser-b'] }),
    ]) {
      await p.evaluate(([key, raw]) => __m419qa.seed(key, raw), [keys.guide, bad]);
      await load(p, 'keyboard', 'guide', 'invalid');
      A.deepEqual(await current(p), dirty, 'malformed restore changed current draft');
      A.equal(await keysOf(p, 'guide'), bad, 'malformed restore rewrote stored bytes');
    }
    await p.evaluate(([key, raw]) => __m419qa.seed(key, raw), [keys.guide, first]);
    await p.evaluate(() => __m419qa.deny = true);
    await load(p, 'keyboard', 'guide', 'unavailable');
    await fire(q(p, 'draft-save'), 'keyboard');
    await waitStatus(p, 'unavailable');
    A.deepEqual(await current(p), dirty, 'storage denial changed current draft');
    A.equal(await keysOf(p, 'guide'), first, 'denied save changed saved data');
    await p.evaluate(() => __m419qa.deny = false);
    await load(p, 'keyboard', 'guide', 'confirm');
    await fire(q(p, 'draft-confirm'), 'keyboard');
    await waitStatus(p, 'restored');
    A.deepEqual(await current(p), was.a[0]);
    await coldEvidence(p); await noSound(p);
    A.ok(await caseButton(p,'transfer').isDisabled());
    const ordered = await p.evaluate(() => ({ enter: __m419qa.enter.filter(id => id?.startsWith('lf-draft-')), tabs: __m419qa.tabs }));
    A.ok(ordered.enter.length >= 10 && ordered.tabs >= 1);
    return { renderer:'native-fallback', forcedColors:true, enterActivations:ordered.enter.length,
      tabTraversal:ordered.tabs, discardedEditsRequiredConfirmation:true, canceledPreserved:true, staleChangedPreserved:true,
      malformedCases:3, deniedReadAndWritePreserved:true, acceptedRestore:true, audioContexts:0 };
  } finally { await context.close(); }
}

async function lessonProof(browser, origin, observed) {
  const { p, context } = await fresh(browser, origin, observed, false);
  try {
    await blankOnLoad(p);
    const guide = guided(), transfer = transferred();
    await position(p, 'b', 0); await q(p, 'density').selectOption('pulse');
    await position(p, 'b', 2); await q(p, 'carrier').selectOption('reed');
    await save(p, 'touch', 'guide', guide);
    const guideRaw = await keysOf(p, 'guide');

    async function play(index, finish) {
      const prior = await observedSound(p);
      await p.locator('button[data-pair="' + index + '"]').tap();
      await p.waitForFunction(n => __m419qa.starts.length > n &&
        document.querySelector('#lf-audio').dataset.state === 'playing', prior.starts);
      const scheduled = await observedSound(p);
      A.ok(scheduled.starts - prior.starts >= 6 && scheduled.contexts === 1, 'expected live scheduling from real audio');
      if (finish) {
        await p.waitForFunction(() => document.querySelector('#lf-audio')?.dataset.state === 'complete');
        A.ok(await q(p, 'answer-'+index).isEnabled());
      }
      return { start: prior.starts, end: scheduled.starts, stopped: scheduled.stops };
    }

    const live = await play(0, false);
    A.ok(await q(p, 'answer-0').isDisabled());
    await load(p, 'touch', 'guide', 'restored');
    await coldEvidence(p);
    const soundAfter = await observedSound(p);
    const actualStops = await p.evaluate(from => __m419qa.stops.slice(from).map(row => row[0]), live.stopped);
    A.deepEqual(actualStops, Array.from({ length: live.end - live.start }, (_, i) => live.start + i),
      'successful restore must stop exactly the live scheduled sources');
    A.equal(soundAfter.starts, live.end, 'restoring accidentally scheduled new audio');
    A.equal(soundAfter.contexts, 1, 'restoring must not recreate an audio context');
    A.ok(await caseButton(p, 'transfer').isDisabled());

    await play(0, true); await play(1, true);
    await q(p, 'answer-0').selectOption('denser-b');
    await q(p, 'answer-1').selectOption('carrier-only');
    await q(p, 'check').tap();
    A.equal(await q(p, 'result').getAttribute('data-state'), 'pass');
    A.equal(await q(p, 'receipt').locator('li').count(), 4);
    A.ok(await caseButton(p,'transfer').isEnabled());
    await save(p, 'touch', 'guide', guide);
    A.equal(await keysOf(p, 'guide'), guideRaw, 'grade/answers changed the archive bytes');
    A.equal(await q(p, 'result').getAttribute('data-state'), 'pass', 'saving editable draft did not preserve live evidence');
    // Restore does not revive or retain proof from a different editing epoch.
    await load(p, 'touch', 'guide', 'restored');
    await coldEvidence(p);
    A.ok(await caseButton(p, 'transfer').isEnabled(), 'valid in-session guide completion should remain unlocked');

    await selectCase(p, 'transfer', 'touch');
    A.match(await q(p, 'stage-title').textContent(), /岛脊/);
    await load(p, 'touch', 'transfer', 'missing');
    await position(p, 'a', 1); await q(p, 'density').selectOption('pulse');
    await position(p, 'b', 3); await q(p, 'support').selectOption('grain');
    await save(p, 'touch', 'transfer', transfer);
    const transferRaw = await keysOf(p, 'transfer');
    A.equal(await keysOf(p, 'guide'), guideRaw, 'transfer save rewrote guide');
    await selectCase(p, 'guide', 'touch');
    A.match(await q(p, 'stage-title').textContent(), /潮塔/);
    A.deepEqual(await inspectDraft(p), blank(), 'case switch cannot implicitly restore a draft');
    await load(p, 'touch', 'guide', 'restored');
    A.deepEqual(await inspectDraft(p), guide);

    await selectCase(p, 'transfer', 'touch');
    A.deepEqual(await inspectDraft(p), blank(), 'transfer switch cannot implicitly restore a draft');
    await load(p, 'touch', 'transfer', 'restored');
    A.deepEqual(await inspectDraft(p), transfer);
    await coldEvidence(p);
    A.equal(await keysOf(p, 'guide'), guideRaw);
    A.equal(await keysOf(p, 'transfer'), transferRaw);

    A.equal((await p.reload())?.status(), 200);
    await blankOnLoad(p);
    await load(p, 'touch', 'guide', 'restored');
    await coldEvidence(p); await noSound(p);
    A.equal(await keysOf(p, 'transfer'), transferRaw, 'cold lockout should not delete a saved draft');
    A.ok(await caseButton(p,'transfer').isDisabled(), 'archive must not restore unlock or hearing proof');
    A.deepEqual(await inspectDraft(p), guide);
    return { twoNaturalGuideComparisons:true, stoppedLiveAudioSources:actualStops.length,
      noAudioOnColdRestore:true, guideAndTransferIndependent:true, noProofInPacket:true,
      inSessionGuideGrantPreserved:true, coldTransferStillLocked:true };
  } finally { await context.close(); }
}

(async () => {
  let browser, local;
  try {
    local = await host();
    browser = await Type.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      args: engine === 'chromium' ? ['--disable-dev-shm-usage'] : [] });
    const observed = { errors: [], http: [], external: [], media: [], methods: [] };
    const touch = await touchMatrix(browser, local.origin, observed);
    const keyboard = await keyboardRejections(browser, local.origin, observed);
    const lesson = await lessonProof(browser, local.origin, observed);
    A.deepEqual(observed, { errors: [], http: [], external: [], media: [], methods: [] });
    console.log(JSON.stringify({ engine, version:browser.version(), serve:process.env.QA_STATIC_DIR ? 'static' : 'source',
      viewport:[320,568], touch, keyboard, lesson, observed }));
  } finally {
    await browser?.close();
    if (local?.server.listening) await new Promise((resolve, reject) =>
      local.server.close(error => error ? reject(error) : resolve()));
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
