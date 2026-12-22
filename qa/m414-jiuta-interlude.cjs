'use strict';

// Native fixture for the silent, original (non-transcribed) cue bridge. The
// oracle below is independent of app modules. No audio, institutional playback,
// historical extrapolation, or learner/physical-device claim.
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
  '.jpg': 'image/jpeg', '.woff2': 'font/woff2'
};
const cases = {
  guide: { fields: [3, 6, 6], shifted: [4, 7, 7], cut: 10, size: 12 },
  transfer: { fields: [4, 7, 8], shifted: [4, 7, 7], cut: 12, size: 14 }
};
const keys = ['lastOnset', 'vocalEnd', 'instrumentOnly'];

async function host() {
  const root = await realpath(process.env.QA_STATIC_DIR || repository);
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
  const q = window.__m414qa = { touch: [], enter: [], audio: [], play: [], writes: [], history: [] };
  if (noCanvas) HTMLCanvasElement.prototype.getContext = () => null;
  const id = e => e.target?.closest('[id]')?.id ?? null;
  document.addEventListener('touchstart', e => {
    if (e.isTrusted) q.touch.push(id(e));
  }, { capture: true, passive: true });
  document.addEventListener('keydown', e => {
    if (e.isTrusted && e.key === 'Enter') q.enter.push(id(e));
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
    audio: __m414qa.audio, play: __m414qa.play, storage: __m414qa.writes, history: __m414qa.history,
    entries: [localStorage.length, sessionStorage.length]
  }));
  A.deepEqual(effects, { audio: [], play: [], storage: [], history: [], entries: [0, 0] });
}
async function viewport(p) {
  const size = await p.evaluate(() => [innerWidth, innerHeight, document.documentElement.scrollWidth]);
  A.deepEqual(size, [320, 568, 320], 'narrow mobile layout must fit');
}

const annex = p => p.locator('#m414');
const summary = p => annex(p).locator(':scope > summary');
const q = (p, id) => p.locator('#jiuta-cue-' + id);
const caseButton = (p, id) => annex(p).locator('[data-jiuta-case="' + id + '"]');
const stationIds = ['onset', 'end', 'instrument'];
const stationButton = (p, id) => annex(p).locator('[data-jiuta-station="' + id + '"]');
const tickButton = (p, n) => q(p, 'ticks').locator('[data-tick="' + n + '"]');
const draft = p => q(p, 'draft').evaluate((el, keys) => [
  ...keys.map(k => el.dataset[k] === '' || el.dataset[k] === undefined ? null : Number(el.dataset[k])),
  el.dataset.tail || ''
], keys);
const blank = [null, null, null, ''];
const grade = p => q(p, 'feedback').getAttribute('data-passed');
const fire = (loc, via) => via === 'canvas' ? loc.tap() : loc.press('Enter');

async function setCase(p, name, via) {
  await fire(caseButton(p, name), via);
  for (const id of Object.keys(cases))
    A.equal(await caseButton(p, id).getAttribute('aria-pressed'), String(id === name), id + ' tab');
  const count = await q(p, 'ticks').locator('[data-tick]').count();
  A.equal(count, cases[name].size + 1, name + ' clock boundaries');
  A.match(await tickButton(p, cases[name].cut).getAttribute('aria-label'), /未见记载/);
  A.match(await q(p, 'observed').innerText(), new RegExp('\\[0，' + cases[name].cut + '\\).*未见'));
}
// Layout contract at narrow widths: 8px side inset, 5px between 44px
// touch slots and a 10px foot margin. Independently calculate target centers;
// import neither the projection helper nor the model and do not synthesize a click.
async function canvasTick(p, name, mark) {
  const cv = q(p, 'canvas');
  await cv.scrollIntoViewIfNeeded();
  await p.waitForFunction(id => document.querySelector('#jiuta-cue-canvas')?.dataset.state === id, name);
  const box = await cv.boundingBox();
  A.ok(box?.width >= 240 && box.height >= 180);
  const count = cases[name].size + 1;
  const columns = Math.min(count, Math.floor((box.width - 11) / 49));
  const rows = Math.ceil(count / columns);
  const slotWidth = Math.min(62, (box.width - 16 - 5 * (columns - 1)) / columns);
  const firstLeft = (box.width - columns * slotWidth - (columns - 1) * 5) / 2;
  const row = Math.floor(mark / columns), col = mark % columns;
  const left = firstLeft + col * (slotWidth + 5);
  const top = box.height - 10 - 44 - (rows - 1 - row) * 49;
  A.ok(slotWidth >= 43.99 && left >= 0 && top > 0);
  const read = () => cv.evaluate((el, { x, y, width, height }) => [...el.getContext('2d').getImageData(
    Math.round(x * el.width / width), Math.round(y * el.height / height), 1, 1
  ).data], { x: left + 7, y: top + 7, width: box.width, height: box.height });
  const before = await read();
  A.equal(before[3], 255, 'Canvas was not drawn before the tap');
  const touches = () => p.evaluate(() => __m414qa.touch.filter(id => id === 'jiuta-cue-canvas').length);
  const countBefore = await touches();
  await cv.tap({ position: { x: left + slotWidth / 2, y: top + 22 } });
  A.equal(await touches(), countBefore + 1, 'missing trusted Canvas touch');
  A.notDeepEqual(await read(), before, 'native tap did not redraw the staged spatial flag');
}
async function setMark(p, name, index, mark, via) {
  await fire(stationButton(p, stationIds[index]), via);
  if (via === 'canvas') await canvasTick(p, name, mark);
  else await tickButton(p, mark).press('Enter');
  A.equal((await draft(p))[index], mark, name + '/' + stationIds[index] + ' was not staged at ' + mark);
}
async function setMarks(p, name, values, via) {
  for (const [i, value] of values.entries()) await setMark(p, name, i, value, via);
  A.deepEqual((await draft(p)).slice(0, 3), values);
}
async function verdict(p, via, value, axes = [true, true, true, true]) {
  A.ok(await q(p, 'check').isEnabled());
  await fire(q(p, 'check'), via);
  A.equal(await grade(p), value, await q(p, 'feedback').textContent());
  const rows = await q(p, 'feedback').locator('li').allTextContents();
  A.ok(rows.every(s => /^(相合|复核)：/.test(s)));
  A.deepEqual(rows.map(s => s.startsWith('相合：')), axes, JSON.stringify(rows));
}
async function untouched(p) {
  A.deepEqual(await draft(p), blank);
  A.equal(await grade(p), null);
  A.ok(await q(p, 'check').isDisabled(), 'blank draft should not be checkable');
}
async function fit(p) {
  const tags = await annex(p).evaluate(root => [...root.querySelectorAll('summary,button,select')].filter(e => e.getClientRects().length)
    .map(e => ({ id: e.id || e.textContent.trim().slice(0, 20), width: e.getBoundingClientRect().width, height: e.getBoundingClientRect().height })));
  A.ok(tags.length > 12);
  for (const e of tags) A.ok(e.width >= 43.99 && e.height >= 43.99, 'undersized target ' + JSON.stringify(e));
  return Math.min(...tags.map(e => Math.min(e.height, e.width)));
}
async function visibleFocus(p, target, limit = 24) {
  for (let i = 0; i <= limit; i++) {
    if (await target.evaluate(e => document.activeElement === e)) {
      A.ok(i > 0, 'fixture must reach target using a forward Tab');
      const outline = await target.evaluate(e => {
        const s = getComputedStyle(e); return [s.outlineStyle, parseFloat(s.outlineWidth)];
      });
      A.ok(outline[0] !== 'none' && outline[1] >= 2, 'no visible keyboard focus cue: ' + outline);
      return i;
    }
    await p.keyboard.press('Tab');
  }
  A.fail('no forward Tab path to ' + await target.getAttribute('id'));
}
async function linksAndScope(p) {
  const scope = await annex(p).locator('a').evaluateAll(links => links.map(a => new URL(a.href).href));
  A.ok(scope.includes('https://www2.ntj.jac.go.jp/dglib/contents/learn/edc29/shiru/shikumi/senritsu/koe/index.html'));
  A.ok(scope.includes('https://www2.ntj.jac.go.jp/dglib/contents/learn/edc29/tanoshimu/ensou/iroiro/sankyoku/index.html'));
  A.equal(await annex(p).locator('video, audio, iframe, object, embed').count(), 0);
  return scope.length;
}
async function exercise(p, via) {
  const wanted = cases.guide.fields;
  await setCase(p, 'guide', via);
  await untouched(p);
  await setMarks(p, 'guide', cases.guide.shifted, via);
  A.ok(await q(p, 'check').isDisabled(), 'positions alone cannot establish the excerpt limit');
  await q(p, 'tail').selectOption('unknown');
  A.deepEqual(await draft(p), [...cases.guide.shifted, 'unknown']);
  await verdict(p, via, 'false', [false, false, false, true]);
  await setMarks(p, 'guide', wanted, via);
  A.equal(await grade(p), null, 'stale wrong feedback survived editing');
  await verdict(p, via, 'true');
  await q(p, 'tail').selectOption('continues');
  A.equal(await grade(p), null, 'stale passed feedback survived editing tail');
  A.deepEqual(await draft(p), [...wanted, 'continues']);
  await verdict(p, via, 'false', [true, true, true, false]);
  await q(p, 'tail').selectOption('unknown');
  await verdict(p, via, 'true');

  await setCase(p, 'transfer', via);
  await untouched(p);
  A.match(await tickButton(p, 7).getAttribute('aria-label'), /本例无声/);
  A.match(await tickButton(p, 8).getAttribute('aria-label'), /有器乐/);
  await setMarks(p, 'transfer', cases.transfer.shifted, via);
  await q(p, 'tail').selectOption('unknown');
  // At boundary 7 the voice stopped but the displayed synthetic cell [7,8)
  // has neither voice nor instrument. Entering during that gap must fail.
  await verdict(p, via, 'false', [true, true, false, true]);
  await setMark(p, 'transfer', 2, cases.transfer.fields[2], via);
  A.deepEqual(await draft(p), [...cases.transfer.fields, 'unknown']);
  await verdict(p, via, 'true');
  await q(p, 'tail').selectOption('vocal-return');
  await verdict(p, via, 'false', [true, true, true, false]);
  await q(p, 'tail').selectOption('unknown');
  await verdict(p, via, 'true');
  await setCase(p, 'guide', via);
  A.deepEqual(await draft(p), [...wanted, 'unknown']);
  A.equal(await grade(p), 'true');
  await setCase(p, 'transfer', via);
  A.deepEqual(await draft(p), [...cases.transfer.fields, 'unknown']);
  A.equal(await grade(p), 'true');
  await fire(q(p, 'reset'), via);
  await untouched(p);
}
async function flow(browser, origin, obs, noCanvas) {
  const { p, context } = await fresh(browser, origin, obs, noCanvas);
  const via = noCanvas ? 'keyboard' : 'canvas';
  try {
    A.equal(await annex(p).getAttribute('open'), null, 'optional annex must start closed');
    A.ok(await q(p, 'check').isHidden());
    await viewport(p);
    const old = await p.locator('#jg-draft-summary').innerText();
    const oldRows = await p.locator('#m360-ledger').innerText();
    await noEffects(p);
    const activation = await summary(p).getAttribute('id');
    if (noCanvas) {
      await summary(p).press('Enter');
    } else {
      await summary(p).tap();
    }
    await q(p, 'check').waitFor({ state: 'visible' });
    await untouched(p);
    if (noCanvas) {
      A.ok(await q(p, 'canvas').isHidden());
      A.ok(await q(p, 'fallback').isVisible());
    } else {
      A.ok(await q(p, 'canvas').isVisible());
      A.ok(await q(p, 'fallback').isHidden());
    }
    const tabSteps = noCanvas ? await visibleFocus(p, caseButton(p, 'guide')) : 0;
    const links = await linksAndScope(p);
    const minimumHitArea = await fit(p);
    await exercise(p, via);
    A.equal(await p.locator('#jg-draft-summary').innerText(), old, 'annex changed the original play exercise');
    A.equal(await p.locator('#m360-ledger').innerText(), oldRows, 'annex changed the old documentary ledger');
    await noEffects(p);
    await viewport(p);
    const captured = await p.evaluate(() => ({ touches: __m414qa.touch, keys: __m414qa.enter }));
    const touchProof = captured.touches.filter(id => id === 'jiuta-cue-canvas').length;
    const keyProof = captured.keys.filter(id => id?.startsWith('jiuta-cue-')).length;
    if (noCanvas) {
      A.equal(touchProof, 0);
      A.ok(keyProof >= 13, 'missing trusted native keyboard actions');
    } else {
      A.ok(touchProof >= 10, 'missing trusted Canvas touches');
    }
    if (activation) A.ok((noCanvas ? captured.keys : captured.touches).includes(activation));
    A.equal((await p.reload())?.status(), 200);
    A.equal(await annex(p).getAttribute('open'), null, 'reload should start closed');
    await fire(summary(p), via);
    await untouched(p);
    await noEffects(p);
    return { input: via, renderer: noCanvas ? 'native-fallback' : 'canvas', minimumHitArea, caseGuideAndTransfer: true, touchProof, keyProof, tabSteps, links,
      shiftedRejected: true, emptyGapRejected: true, unobservedTailClaimsRejected: true,
      keyboardSelectMethod: 'native-control value selection; Enter for actions', previousLessonUnchanged: true,
      reloadCold: true, audioContexts: 0, storageWrites: 0 };
  } finally { await context.close(); }
}
(async () => {
  let browser, local;
  try {
    const specialist = JSON.parse(await readFile(path.join(repository, 'docs/specialist-acceptance.json'), 'utf8'));
    const item = specialist.tracks.flatMap(t => t.criteria).find(c => c.id === 'S04.genre-comparison');
    A.equal(item?.state, 'next');
    A.equal(item.evidenceRoute, null);
    A.equal(specialist.degreeCoverage, null);
    local = await host();
    browser = await Type.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      args: engine === 'chromium' ? ['--disable-dev-shm-usage'] : [] });
    const observed = { errors: [], media: [], http: [], external: [], methods: [] };
    const touch = await flow(browser, local.origin, observed, false);
    const keyboard = await flow(browser, local.origin, observed, true);
    A.deepEqual(observed, { errors: [], media: [], http: [], external: [], methods: [] });
    console.log(JSON.stringify({ engine, version: browser.version(), serve: local.root === repository ? 'source' : 'static',
      viewport: [320, 568], touch, keyboard, observed, specialistGenreOutcome: 'next', acceptedMediaOrLearner: false }));
  } finally {
    await browser?.close();
    if (local?.server.listening) await new Promise((resolve, reject) =>
      local.server.close(error => error ? reject(error) : resolve()));
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
