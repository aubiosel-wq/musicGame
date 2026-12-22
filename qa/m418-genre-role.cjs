'use strict';

// Actual native interaction in the silent source-comparison annex. The oracle
// below does not import the app or the model. This is not a media, learner,
// tradition, Safari or physical-device qualification.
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
const room = '/japanese-genre-cue-archive.html';
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json'
};
const keys = ['context', 'role', 'boundary'];
const cases = {
  guide: {
    exact: ['local-identity', 'beat-vs-interlude', 'scope-hold'],
    foils: ['same-body', 'same-profile', 'exact-chair'],
    unsupported: 'same-edition',
  },
  transfer: {
    exact: ['same-gakuso', 'rhythm-in-vocal', 'seating-hold'],
    foils: ['new-body', 'rhythm-vanishes', 'same-seating'],
    unsupported: 'absent-without-map',
  },
};
const blank = [null, null, null];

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
  await new Promise((yes, no) => server.once('error', no).listen(port, '127.0.0.1', yes));
  return { server, root, origin: 'http://127.0.0.1:' + server.address().port };
}
function probe(noCanvas) {
  const q = window.__m418qa = { touch: [], enter: [], tab: 0, audio: [], play: [], writes: [], history: [] };
  if (noCanvas) HTMLCanvasElement.prototype.getContext = () => null;
  const id = e => e.target?.closest('[id]')?.id ?? null;
  document.addEventListener('touchstart', e => {
    if (e.isTrusted) q.touch.push(id(e));
  }, { capture: true, passive: true });
  document.addEventListener('keydown', e => {
    if (e.isTrusted && e.key === 'Enter') q.enter.push(id(e));
    if (e.isTrusted && e.key === 'Tab') q.tab++;
  }, true);
  document.addEventListener('play', e => q.play.push(id(e)), true);
  for (const key of ['AudioContext', 'webkitAudioContext', 'OfflineAudioContext', 'webkitOfflineAudioContext']) {
    const Audio = window[key];
    if (typeof Audio === 'function') window[key] = new Proxy(Audio, {
      construct(target, args, newTarget) {
        q.audio.push(key);
        return Reflect.construct(target, args, newTarget);
      }
    });
  }
  for (const name of ['setItem', 'removeItem', 'clear']) {
    const f = Storage.prototype[name];
    Storage.prototype[name] = function (...args) { q.writes.push(name); return f.apply(this, args); };
  }
  for (const name of ['pushState', 'replaceState']) {
    const f = History.prototype[name];
    History.prototype[name] = function (...args) { q.history.push(name); return f.apply(this, args); };
  }
}
async function fresh(browser, origin, obs, noCanvas) {
  const context = await browser.newContext({ viewport: { width: 320, height: 568 },
    reducedMotion: 'reduce', hasTouch: !noCanvas, forcedColors: noCanvas ? 'active' : 'none', serviceWorkers: 'block' });
  try {
    const p = await context.newPage();
    p.setDefaultTimeout(7500);
    p.on('pageerror', e => obs.errors.push(e.message));
    p.on('console', m => { if (m.type() === 'error') obs.errors.push(m.text()); });
    p.on('response', r => { if (r.status() >= 400) obs.http.push([r.status(), r.url()]); });
    await context.route('**/*', r => {
      const req = r.request(), url = new URL(req.url());
      if (req.resourceType() === 'media' || /\.(flac|wav|mp3|ogg|mp4|webm)$/i.test(url.pathname)) obs.media.push(req.url());
      if (url.origin !== origin) obs.external.push([req.method(), req.url()]);
      if (!['GET', 'HEAD'].includes(req.method())) obs.methods.push([req.method(), req.url()]);
      return url.origin === origin && ['GET', 'HEAD'].includes(req.method()) ? r.continue() : r.abort();
    });
    await p.addInitScript(probe, noCanvas);
    A.equal((await p.goto(origin + room))?.status(), 200);
    await p.locator('#m360-ledger [data-row]').nth(2).waitFor({ state: 'attached' });
    return { p, context };
  } catch (e) { await context.close(); throw e; }
}
async function noEffects(p) {
  const effects = await p.evaluate(() => ({
    audio: __m418qa.audio, play: __m418qa.play, storage: __m418qa.writes, history: __m418qa.history,
    entries: [localStorage.length, sessionStorage.length]
  }));
  A.deepEqual(effects, { audio: [], play: [], storage: [], history: [], entries: [0, 0] });
}
async function viewport(p) {
  const size = await p.evaluate(() => [innerWidth, innerHeight, document.documentElement.scrollWidth]);
  A.deepEqual(size, [320, 568, 320], 'narrow mobile layout must fit');
}

const annex = p => p.locator('#m418');
const summary = p => annex(p).locator(':scope > summary');
const q = (p, id) => p.locator('#genre-role-' + id);
const pick = (p, kind, id) => annex(p).locator('button[data-role-' + kind + '="' + id + '"]');
const fire = (loc, via) => via === 'canvas' ? loc.tap() : loc.press('Enter');
const draft = p => q(p, 'draft').evaluate((el, keys) => keys.map(key => el.getAttribute('data-' + key) || null), keys);
const grade = p => q(p, 'feedback').getAttribute('data-passed');
const touchCount = p => p.evaluate(() => __m418qa.touch.filter(id => id === 'genre-role-canvas').length);

async function draftCleared(p) {
  A.deepEqual(await draft(p), blank);
  A.equal(await grade(p), null);
  A.ok(await q(p, 'check').isDisabled(), 'blank draft must not be submitted');
}
async function selectCase(p, name, via) {
  await fire(pick(p, 'case', name), via);
  for (const id of Object.keys(cases)) {
    A.equal(await pick(p, 'case', id).getAttribute('aria-pressed'), String(name === id), 'case switch');
  }
}
async function selectPanel(p, panel, via) {
  const control = pick(p, 'panel', panel);
  await fire(control, via);
  A.equal(await control.getAttribute('aria-pressed'), 'true');
  A.equal(await pick(p, 'panel', panel === 'a' ? 'b' : 'a').getAttribute('aria-pressed'), 'false');
}
async function selectStation(p, station, via) {
  const control = pick(p, 'station', station);
  await fire(control, via);
  A.equal(await control.getAttribute('aria-pressed'), 'true');
}
async function verdict(p, via, expected = [true, true, true]) {
  A.ok(await q(p, 'check').isEnabled(), 'complete draft should be checkable');
  await fire(q(p, 'check'), via);
  A.equal(await grade(p), String(expected.every(Boolean)));
  const rows = await q(p, 'feedback').locator('[data-role-verdict]').evaluateAll(list => list.map(li =>
    [li.dataset.roleVerdict, li.dataset.ok, li.textContent.trim()]));
  A.deepEqual(rows.map(([key, ok]) => [key, ok]), keys.map((key, i) => [key, String(expected[i])]));
  A.ok(rows.every(([, , text]) => /[\p{Script=Han}]{2}/u.test(text)), 'missing localized evidence feedback');
}
async function opt(p, option, via) {
  const button = pick(p, 'option', option);
  A.ok(await button.isVisible(), 'missing visible chip ' + option);
  await fire(button, via);
  A.equal(await button.getAttribute('aria-pressed'), 'true');
}
// Authored projection contract: measure the displayed Canvas, then apply
// the documented rear (.72 depth) and front (.18) test points independently.
// The runner never imports browser UI or model functions to click a target.
function stageGeometry(group, id, { width, height }) {
  const rear = group === 'panels', ids = rear ? ['a', 'b'] : keys;
  const index = ids.indexOf(id);
  A.ok(index >= 0, 'unknown projection target');
  const depth = rear ? .72 : .18;
  const lane = rear ? (index === 0 ? -.31 : .31) : (index - 1) * .34;
  const x = width / 2 + lane * (width - 27) / (1 + .63 * depth);
  const floor = height - 14;
  const y = floor * (1 - depth) + 50 * depth - (rear ? 4 : 6);
  const span = Math.min(rear ? 120 : 126, width * (rear ? .37 : .27));
  const w = Math.max(44, span), h = rear ? 64 : 62;
  return { left: x - w / 2, top: y - h / 2, width: w, height: h };
}
async function stageView(p, targetType, id) {
  const cv = q(p, 'canvas');
  await cv.scrollIntoViewIfNeeded();
  await p.waitForFunction(() => document.querySelector('#genre-role-canvas')?.dataset.renderer === 'perspective');
  const box = await cv.boundingBox();
  A.ok(box && box.width >= 240 && box.height >= 175 && box.width <= 320, 'invalid perspective canvas bounds');
  const target = stageGeometry(targetType, id, box);
  A.ok(target.width >= 43.99 && target.height >= 43.99, 'perspective spatial target is undersized');
  A.ok(target.left >= 0 && target.top >= 0 && target.left + target.width <= box.width + .1 &&
    target.top + target.height <= box.height + .1, 'perspective spatial target escaped canvas bounds');
  const image = () => cv.evaluate(el => {
    const ctx = el.getContext('2d');
    const opaque = ctx.getImageData(Math.floor(el.width / 2), Math.floor(el.height / 2), 1, 1).data[3];
    const data = ctx.getImageData(0, 0, el.width, el.height).data;
    let digest = 2166136261;
    for (const byte of data) digest = Math.imul(digest ^ byte, 16777619);
    return { opaque, digest: digest >>> 0 };
  });
  const before = await image();
  A.equal(before.opaque, 255, 'perspective canvas not painted');
  const count = await touchCount(p);
  await cv.tap({ position: { x: target.left + target.width / 2, y: target.top + target.height / 2 } });
  A.equal(await touchCount(p), count + 1, 'missing trusted touchscreen hit on Canvas');
  const after = await image();
  A.notEqual(after.digest, before.digest, 'spatial action failed to redraw perspective scene: ' + targetType + '/' + id);
}
async function setSlot(p, key, option, via) {
  const before = await draft(p);
  await selectStation(p, key, via);
  await opt(p, option, via);
  A.deepEqual(await draft(p), before, 'selecting a chip may not silently file it');
  A.ok(await q(p, 'place').isEnabled(), 'selected chip must be fileable via equivalent native action');
  if (via === 'canvas') await stageView(p, 'stations', key);
  else await fire(q(p, 'place'), via);
  const expected = before.slice();
  expected[keys.indexOf(key)] = option;
  A.deepEqual(await draft(p), expected, 'filing a chip overwrote an unrelated evidence axis');
  A.equal(await grade(p), null, 'edited draft retained stale comparison result');
}
async function fit(p) {
  const targets = await annex(p).evaluate(root => [...root.querySelectorAll('summary, button, select, a')].filter(e => e.getClientRects().length)
    .map(e => ({ name: e.id || e.textContent.trim().slice(0, 28), width: e.getBoundingClientRect().width, height: e.getBoundingClientRect().height })));
  A.ok(targets.length >= 12, 'missing native controls');
  for (const e of targets) A.ok(e.width >= 43.99 && e.height >= 43.99, 'undersized target ' + JSON.stringify(e));
  return Math.min(...targets.map(e => Math.min(e.height, e.width)));
}
async function tabTo(p, target, limit = 12) {
  for (let i = 1; i <= limit; i++) {
    await p.keyboard.press('Tab');
    if (await target.evaluate(el => document.activeElement === el)) {
      const focus = await target.evaluate(el => {
        const s = getComputedStyle(el), box = el.getBoundingClientRect();
        return { ring: el.matches(':focus-visible') && s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2,
          horizontallyVisible: box.left >= 0 && box.right <= innerWidth };
      });
      A.deepEqual(focus, { ring: true, horizontallyVisible: true }, 'no visible native keyboard focus');
      return i;
    }
  }
  A.fail('missing forward Tab path to ' + await target.getAttribute('id'));
}
async function externalSources(p, name) {
  const scopes = await annex(p).locator('a').evaluateAll(nodes => nodes.map(a => new URL(a.href).href));
  const common = [
    'edc22/naritachi/gakki/ge3.html',
    'edc22/naritachi/kangen/ka1.html',
    'edc22/naritachi/kangen/ka2.html',
  ];
  const extras = name === 'guide' ? [
    'edc29/shiru/shikumi/senritsu/koe/index.html',
    'edc29/tanoshimu/ensou/iroiro/sankyoku/index.html',
  ] : ['edc22/naritachi/gakki/na3.html'];
  A.deepEqual(scopes.sort(), [...common, ...extras].map(x => 'https://www2.ntj.jac.go.jp/dglib/contents/learn/' + x).sort(),
    'exercise must show the appropriate primary-institution evidence, not open/embed it');
  A.equal(await annex(p).locator('audio,video,iframe,object,embed,img').count(), 0, 'annex contains embedded source media');
  return scopes;
}
function previous(p) {
  return p.evaluate(() => {
    const old = sel => {
      const e = document.querySelector(sel);
      return { text: e.textContent, hidden: e.hidden };
    };
    const widgets = [...document.querySelectorAll('[id^="jg-"],[id^="m360-"]')]
      .filter(e => ['SELECT','BUTTON'].includes(e.tagName))
      .map(e => [e.id, e.getAttribute('aria-pressed'), e.disabled, e.tagName === 'SELECT' ? e.value : null]);
    return { widgets, originalDraft: old('#jg-draft-summary'), originalFeedback: old('#jg-result'),
      originalAudio: old('#jg-audio'), oldLedger: old('#m360-ledger'), oldFeedback: old('#m360-result'),
      oldOptionalOpen: document.querySelector('#m414').open };
  });
}
async function exercise(p, name, via) {
  const rule = cases[name];
  const proof = { initialBlank: true, isolatedFoils: {}, rubricChecks: 0, exactAccepted: false };
  await draftCleared(p);
  if (via === 'canvas') {
    await stageView(p, 'panels', 'b');
    A.equal(await pick(p, 'panel', 'b').getAttribute('aria-pressed'), 'true');
    await stageView(p, 'panels', 'a');
    A.equal(await pick(p, 'panel', 'a').getAttribute('aria-pressed'), 'true');
  } else {
    await selectPanel(p, 'b', via);
    await selectPanel(p, 'a', via);
  }
  await draftCleared(p);
  if (via === 'canvas' && name === 'guide') {
    // A loaded chip may not land in a different evidence bay by accident.
    await selectStation(p, 'context', via);
    await opt(p, rule.exact[0], via);
    await stageView(p, 'stations', 'role');
    A.equal(await pick(p, 'station', 'role').getAttribute('aria-pressed'), 'true');
    await draftCleared(p);
    proof.inactiveDeskDidNotFile = true;
  }
  for (const [i, key] of keys.entries()) {
    await setSlot(p, key, rule.exact[i], via);
    if (i < keys.length - 1) A.ok(await q(p, 'check').isDisabled(), 'partial plan accepted for comparison');
  }
  await verdict(p, via);
  proof.exactAccepted = true;
  proof.rubricChecks++;
  for (const [i, key] of keys.entries()) {
    await setSlot(p, key, rule.foils[i], via);
    await verdict(p, via, keys.map(k => k !== key));
    proof.isolatedFoils[key] = rule.foils[i];
    proof.rubricChecks++;
    await setSlot(p, key, rule.exact[i], via);
  }
  await setSlot(p, 'boundary', rule.unsupported, via);
  await verdict(p, via, [true, true, false]);
  proof.unsupportedClaim = rule.unsupported;
  proof.rubricChecks++;
  await setSlot(p, 'boundary', rule.exact[2], via);
  await verdict(p, via);
  proof.rubricChecks++;
  return proof;
}
async function flow(browser, origin, observed, noCanvas) {
  const { p, context } = await fresh(browser, origin, observed, noCanvas);
  const via = noCanvas ? 'keyboard' : 'canvas';
  try {
    A.equal(await annex(p).count(), 1, 'optional M418 annex missing');
    A.equal(await annex(p).getAttribute('open'), null, 'new optional annex must start closed');
    A.ok(await q(p, 'check').isHidden());
    const old = await previous(p);
    await viewport(p);
    await noEffects(p);
    await fire(summary(p), via);
    await q(p, 'check').waitFor({ state: 'visible' });
    const tabSteps = noCanvas ? await tabTo(p, pick(p, 'case', 'guide')) : 0;
    A.equal(await p.evaluate(() => matchMedia('(forced-colors: active)').matches), noCanvas);
    if (noCanvas) {
      A.ok(await q(p, 'canvas').isHidden());
      A.ok(await q(p, 'fallback').isVisible());
    } else {
      A.ok(await q(p, 'canvas').isVisible());
      A.ok(await q(p, 'fallback').isHidden());
    }
    await selectCase(p, 'guide', via);
    const firstFit = await fit(p);
    const guideSources = await externalSources(p, 'guide');
    const guide = await exercise(p, 'guide', via);
    await selectCase(p, 'transfer', via);
    const transferSources = await externalSources(p, 'transfer');
    const secondFit = await fit(p);
    const transfer = await exercise(p, 'transfer', via);

    await selectCase(p, 'guide', via);
    A.deepEqual(await draft(p), cases.guide.exact, 'guide places did not survive practice switch');
    A.equal(await grade(p), 'true');
    await selectCase(p, 'transfer', via);
    A.deepEqual(await draft(p), cases.transfer.exact, 'transfer places did not survive practice switch');
    A.equal(await grade(p), 'true');
    await fire(q(p, 'reset'), via);
    await draftCleared(p);
    await selectCase(p, 'guide', via);
    A.deepEqual(await draft(p), cases.guide.exact, 'transfer reset erased the guide');
    A.equal(await grade(p), 'true');
    await selectCase(p, 'transfer', via);
    await draftCleared(p);
    await viewport(p);
    A.deepEqual(await previous(p), old, 'added annex modified prior exercises or evidence');
    await noEffects(p);

    const touchProof = await touchCount(p);
    const keyProof = await p.evaluate(() => __m418qa.enter.filter(id => id?.startsWith('genre-role-')).length);
    if (noCanvas) {
      A.equal(touchProof, 0);
      A.ok(keyProof >= 24 && tabSteps > 0, 'missing native keyboard evidence');
    } else {
      A.ok(touchProof >= 23, 'missing trusted spatial actions');
    }
    A.equal((await p.reload())?.status(), 200);
    A.equal(await annex(p).getAttribute('open'), null, 'reload should start closed');
    await fire(summary(p), via);
    await draftCleared(p);
    await selectCase(p, 'transfer', via);
    await draftCleared(p);
    A.deepEqual(await previous(p), old);
    await noEffects(p);
    return {
      renderer: noCanvas ? 'native-fallback' : 'perspective', input: via, bitmapProof: touchProof,
      minimumHitArea: Math.min(firstFit, secondFit), touchProof, keyProof, tabSteps,
      guide, transfer, guideSourceCount: guideSources.length, transferSourceCount: transferSources.length,
      previousLessonUnchanged: true, independentReset: true, reloadCold: true, audioContexts: 0, storageWrites: 0
    };
  } finally { await context.close(); }
}

(async () => {
  let browser, local;
  try {
    const acceptance = JSON.parse(await readFile(path.join(repository, 'docs/specialist-acceptance.json'), 'utf8'));
    const criterion = acceptance.tracks.flatMap(t => t.criteria).find(c => c.id === 'S04.genre-comparison');
    A.equal(criterion?.state, 'next');
    A.equal(criterion.evidenceRoute, null);
    A.equal(acceptance.degreeCoverage, null);
    local = await host();
    browser = await Type.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      args: engine === 'chromium' ? ['--disable-dev-shm-usage'] : [] });
    const observed = { errors: [], media: [], http: [], external: [], methods: [] };
    const touch = await flow(browser, local.origin, observed, false);
    const keyboard = await flow(browser, local.origin, observed, true);
    A.deepEqual(observed, { errors: [], media: [], http: [], external: [], methods: [] });
    console.log(JSON.stringify({ engine, version: browser.version(),
      serve: process.env.QA_STATIC_DIR ? 'static' : 'source',
      viewport: [320, 568], touch, keyboard, observed, specialistGenreOutcome: 'next', acceptedMediaOrLearner: false }));
  } finally {
    await browser?.close();
    if (local?.server.listening) await new Promise((resolve, reject) =>
      local.server.close(error => error ? reject(error) : resolve()));
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
