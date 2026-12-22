'use strict';

// Native evidence for the two additional documentary cases in the M360 desk.
// The expected receipts are independently transcribed from the named records;
// this fixture never imports the room model and never visits an external site.
const A = require('node:assert/strict');
const { readFile, realpath } = require('node:fs/promises');
const { createServer } = require('node:http');
const { once } = require('node:events');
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
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp'
};

const oracle = {
  marks: [
    ['hichiriki-lesson', 'score', 'documented'],
    ['hichiriki-lesson', 'score', 'contradicted'],
    ['score-za04207', 'pair', 'unestablished']
  ],
  // Desk order c, a, b is deliberate: the new dossier is not a button replay.
  lineups: [
    ['event-2017', 'event', 'contradicted'],
    ['archive-1966', 'event', 'unestablished'],
    ['edition-m4241', 'pair', 'unestablished']
  ],
  guideFirst: ['score-1922', 'score', 'documented'],
  transferFirst: ['event-15545', 'event', 'contradicted']
};
const requiredLinks = {
  marks: [
    'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/naritachi/butai/column.html',
    'https://koizumi.geidai.ac.jp/db/zatsu/za04207/'
  ],
  lineups: [
    'https://ndlsearch.ndl.go.jp/books/R100000001-I01213004000003395',
    'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc29/kiku/genre/sankyoku/index.html',
    'https://koizumi.geidai.ac.jp/db/opentape/or027905/',
    'https://onlineshop.mother-earth-publishing.com/items/103011814'
  ]
};
const blank = ['', '', ''];
const empty = [blank, blank, blank];

async function host() {
  const root = await realpath(process.env.QA_STATIC_DIR || repository);
  const server = createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (pathname === '/favicon.ico') return res.writeHead(204).end();
      if (req.method !== 'GET') return res.writeHead(405).end();
      const target = await realpath(path.resolve(root, '.' + pathname));
      if (!target.startsWith(root + path.sep)) return res.writeHead(404).end();
      res.writeHead(200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream',
        'Cache-Control': 'no-store' }).end(await readFile(target));
    } catch { res.writeHead(404).end(); }
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return { server, root, origin: 'http://127.0.0.1:' + server.address().port };
}
async function specialist() {
  const doc = JSON.parse(await readFile(path.join(repository, 'docs/specialist-acceptance.json'), 'utf8'));
  const item = doc.tracks.flatMap(t => t.criteria).find(c => c.id === 'S04.genre-comparison');
  A.ok(item);
  A.equal(item.state, 'next');
  A.equal(item.evidenceRoute, null);
  A.equal(doc.degreeCoverage, null);
}

const q = (p, id) => p.locator('#m360-' + id);
const prior = (p, id) => p.locator('#jg-' + id);
const entered = (p, id) => q(p, id).press('Enter');
const state = p => q(p, 'result').getAttribute('data-state');
const filedRows = p => q(p, 'ledger').locator('[data-row]').evaluateAll(nodes =>
  nodes.map(el => [el.dataset.card || '', el.dataset.station || '', el.dataset.verdict || '']));
const stations = (p, id) => p.locator('#m360 [id^="m360-station-"][data-station="' + id + '"]');
const caseIds = ['guide', 'transfer', 'marks', 'lineups'];
async function activate(p, name, via = 'enter') {
  if (via === 'touch') await q(p, name).tap();
  else await entered(p, name);
  for (const id of caseIds)
    A.equal(await q(p, id).getAttribute('aria-pressed'), String(id === name), 'case selection: ' + id);
  A.equal(await p.locator('#m360').getAttribute('data-case'), name);
}
async function stage(p, index, [card, station, verdict], via = 'native') {
  await entered(p, 'row-' + index);
  await q(p, 'card').selectOption(card);
  await q(p, 'verdict').selectOption(verdict);
  if (via === 'canvas') await canvasStation(p, station);
  else await stations(p, station).press('Enter');
  A.equal(await q(p, 'station').inputValue(), station);
}
async function record(p, index, record, via) {
  await stage(p, index, record, via);
  await entered(p, 'file');
  A.deepEqual((await filedRows(p))[index], record);
}
async function assertState(p, expect) {
  await entered(p, 'check');
  A.equal(await state(p), expect, (await q(p, 'result').innerText()) + ' ' + JSON.stringify(await filedRows(p)));
}
async function fit(p) {
  const info = await p.locator('#m360').evaluate(desk => {
    const actionable = [...desk.querySelectorAll('button, select, summary')].filter(el => el.getClientRects().length);
    return { width: innerWidth, documentWidth: document.documentElement.scrollWidth,
      targets: actionable.map(el => [el.id, el.getBoundingClientRect().height]) };
  });
  A.equal(info.width, 320);
  A.equal(info.documentWidth, info.width, 'source desk horizontally overflows on mobile');
  A.ok(info.targets.length > 12);
  for (const [id, height] of info.targets) A.ok(height >= 44, id + ' too short at 320px: ' + height);
  return Math.min(...info.targets.map(row => row[1]));
}
async function canvasStation(p, station) {
  const stationButton = stations(p, station);
  const center = await stationButton.evaluate(el => [Number(el.dataset.x), Number(el.dataset.y)]);
  const world = q(p, 'world');
  await world.scrollIntoViewIfNeeded();
  const box = await world.boundingBox();
  A.ok(box?.width >= 220 && box.height >= 130, 'Canvas is not usable on 320px touch');
  A.ok(center.every(v => Number.isFinite(v) && v > .05 && v < .95));
  const count = () => p.evaluate(() => __m404qa.touch.filter(id => id === 'm360-world').length);
  const oldCount = await count();
  await world.tap({ position: { x: center[0] * box.width, y: center[1] * box.height } });
  A.equal(await count(), oldCount + 1, 'missing trusted canvas touch');
  A.equal(await world.getAttribute('data-station'), station, 'canvas did not select the expected route');
}
async function catalogue(p, required) {
  const list = q(p, 'records');
  A.equal(await list.getAttribute('open'), null, 'source catalogue must be optional by default');
  await list.locator('summary').press('Enter');
  A.notEqual(await list.getAttribute('open'), null);
  const links = await list.locator('li a').evaluateAll(anchors => anchors.map(a =>
    ({ href: a.href, target: a.target, rel: a.rel, label: a.textContent.trim() })));
  for (const href of required) {
    const row = links.find(link => link.href === href);
    A.ok(row?.label && row.target === '_blank', 'missing or unsafe source link: ' + href);
    for (const token of ['noopener', 'noreferrer']) A.ok(row.rel.split(/\s+/).includes(token), href);
  }
  A.ok(links.every(row => row.href.startsWith('https://')));
  await list.locator('summary').press('Enter');
  return links.length;
}
async function noEmbeddedMedia(p) {
  A.equal(await p.locator('#m360 iframe, #m360 audio, #m360 video, #m360 embed, #m360 object').count(), 0);
}
async function assertQuickLink(p, expected) {
  A.ok(await q(p, 'source-jump').isVisible());
  A.equal(await q(p, 'source-link').getAttribute('href'), expected);
  A.equal(await q(p, 'source-link').getAttribute('target'), '_blank');
  A.equal(await q(p, 'source-link').getAttribute('rel'), 'noopener noreferrer');
}
async function fresh(browser, origin, obs, noCanvas) {
  const context = await browser.newContext({ viewport: { width: 320, height: 720 }, reducedMotion: 'reduce',
    hasTouch: !noCanvas, forcedColors: noCanvas ? 'active' : 'none', serviceWorkers: 'block' });
  try {
    const p = await context.newPage();
    p.setDefaultTimeout(8500);
    p.on('pageerror', e => obs.errors.push(e.message));
    p.on('request', req => {
      const url = new URL(req.url());
      if (url.origin !== origin) obs.external.push([req.method(), req.url()]);
      if (req.resourceType() === 'media' || /\.(flac|wav|mp3|ogg|mp4|webm)$/i.test(url.pathname)) obs.media.push(req.url());
    });
    p.on('response', res => { if (res.status() >= 400) obs.http.push([res.status(), res.url()]); });
    await context.route('**/*', r => {
      const req = r.request();
      return new URL(req.url()).origin === origin && req.method() === 'GET' ? r.continue() : r.abort();
    });
    await p.addInitScript(disable => {
      if (disable) HTMLCanvasElement.prototype.getContext = () => null;
      const probe = window.__m404qa = { touch: [], enter: [], play: [], audio: [] };
      const id = e => e.target?.closest('[id]')?.id ?? null;
      document.addEventListener('pointerdown', e => {
        if (e.isTrusted && e.pointerType === 'touch') probe.touch.push(id(e));
      }, true);
      document.addEventListener('keydown', e => {
        if (e.isTrusted && e.key === 'Enter') probe.enter.push(id(e));
      }, true);
      document.addEventListener('play', e => probe.play.push(id(e)), true);
      for (const key of ['AudioContext', 'webkitAudioContext', 'OfflineAudioContext', 'webkitOfflineAudioContext']) {
        const Audio = window[key];
        if (typeof Audio !== 'function') continue;
        window[key] = new Proxy(Audio, { construct(target, args, newTarget) {
          probe.audio.push(key);
          return Reflect.construct(target, args, newTarget);
        } });
      }
    }, noCanvas);
    A.equal((await p.goto(origin + room))?.status(), 200);
    await p.waitForFunction(() => document.querySelectorAll('#m360-ledger [data-row]').length === 3);
    await noEmbeddedMedia(p);
    A.equal(await q(p, 'guide').getAttribute('aria-pressed'), 'true');
    A.deepEqual(await filedRows(p), empty);
    return { p, context };
  } catch (e) { await context.close(); throw e; }
}

async function touchFlow(browser, origin, obs) {
  const { p, context } = await fresh(browser, origin, obs, false);
  try {
    A.ok(await q(p, 'world').isVisible());
    A.ok(await q(p, 'fallback').isHidden());
    const initial = await prior(p, 'draft-summary').innerText();
    await prior(p, 'begin').selectOption('1');
    const legacy = await prior(p, 'draft-summary').innerText();
    A.notEqual(legacy, initial, 'legacy active score was not editable');
    await record(p, 0, oracle.guideFirst);

    await activate(p, 'marks', 'touch');
    A.deepEqual(await filedRows(p), empty);
    A.ok(await q(p, 'source-jump').isHidden());
    A.equal(await q(p, 'source-link').getAttribute('href'), null);
    const links = await catalogue(p, requiredLinks.marks);
    await noEmbeddedMedia(p);
    const [written, addedBreath, pairing] = oracle.marks;
    await stage(p, 0, [written[0], 'event', written[2]], 'canvas');
    A.deepEqual(await filedRows(p), empty, 'canvas route selection committed without seal');
    await assertQuickLink(p, requiredLinks.marks[0]);
    A.ok(await q(p, 'preview').locator('[lang="ja"]').count() > 0, 'mixed-language note not marked');
    A.match(await q(p, 'board').innerText(), /谱本台 0 件.*演出与唱片台 0 件.*谱件配对桥 0 件/);
    await entered(p, 'file');
    A.match(await q(p, 'board').innerText(), /谱本台 0 件.*演出与唱片台 1 件.*谱件配对桥 0 件/);
    await record(p, 1, [addedBreath[0], addedBreath[1], 'documented']);
    await record(p, 2, pairing, 'canvas');
    await assertState(p, 'revise');
    await record(p, 0, written, 'canvas');
    await assertState(p, 'revise'); // Same named score, same breath notation, wrong authorship.
    await stage(p, 1, addedBreath);
    A.equal((await filedRows(p))[1][2], 'documented', 'draft edit overwrote filed claim');
    await assertState(p, 'incomplete');
    await entered(p, 'file');
    await assertState(p, 'pass');
    A.deepEqual(await filedRows(p), oracle.marks);
    A.match(await q(p, 'board').innerText(), /谱本台 2 件.*演出与唱片台 0 件.*谱件配对桥 1 件/);
    await record(p, 2, [pairing[0], pairing[1], 'documented']);
    await assertState(p, 'revise'); // Manuscript catalogue metadata cannot certify individual marks.
    await record(p, 2, pairing);
    await assertState(p, 'pass');

    // An unsealed edit cannot leak into the other new case or survive a case switch.
    await stage(p, 0, [written[0], written[1], 'contradicted']);
    await activate(p, 'lineups', 'touch');
    A.deepEqual(await filedRows(p), empty);
    await assertState(p, 'incomplete');
    await activate(p, 'marks', 'touch');
    A.deepEqual(await filedRows(p), oracle.marks);
    A.equal(await q(p, 'verdict').inputValue(), written[2]);
    await assertState(p, 'pass');
    await activate(p, 'guide');
    A.deepEqual(await filedRows(p), [oracle.guideFirst, blank, blank]);
    A.ok(await q(p, 'board').isHidden() && await q(p, 'source-jump').isHidden());
    A.equal(await prior(p, 'draft-summary').innerText(), legacy);
    const minHeight = await fit(p);
    const capture = await p.evaluate(() => __m404qa);
    A.equal(capture.touch.filter(id => id === 'm360-world').length, 3);
    for (const id of ['m360-marks', 'm360-lineups'])
      A.ok(capture.touch.includes(id), 'case switch not touched natively: ' + id);
    A.deepEqual(capture.audio, []);
    A.deepEqual(capture.play, []);
    return { width: 320, minimumActionHeight: minHeight, trustedCanvasStationTaps: 3,
      markOriginFoilRejected: true, staffScoreCatalogueCannotVerifyMarks: true,
      unsealedEditAndOldDraftIsolated: true, links, autoAudioContexts: capture.audio.length };
  } finally { await context.close(); }
}

async function keyboardFlow(browser, origin, obs) {
  const { p, context } = await fresh(browser, origin, obs, true);
  try {
    A.ok(await q(p, 'world').isHidden());
    A.ok(await q(p, 'fallback').isVisible());
    // Reach the new cases in tab order, not via programmatic click.
    await q(p, 'guide').focus();
    for (const id of ['transfer', 'marks', 'lineups']) {
      await p.keyboard.press('Tab');
      A.equal(await p.evaluate(() => document.activeElement.id), 'm360-' + id);
    }
    await p.keyboard.press('Enter');
    A.equal(await q(p, 'lineups').getAttribute('aria-pressed'), 'true');
    A.equal(await p.locator('#m360').getAttribute('data-case'), 'lineups');
    await assertState(p, 'incomplete');
    const links = await catalogue(p, requiredLinks.lineups);
    await noEmbeddedMedia(p);

    const [credit, extent, pairing] = oracle.lineups;
    await record(p, 0, ['event-1990', credit[1], credit[2]]);
    await record(p, 1, extent);
    await record(p, 2, pairing);
    await assertState(p, 'revise'); // True lineup on one recording is not evidence of another recording.
    await record(p, 0, [credit[0], credit[1], 'documented']);
    await assertState(p, 'revise');
    await record(p, 0, credit);
    await assertQuickLink(p, requiredLinks.lineups[1]);
    await assertState(p, 'pass');

    await record(p, 1, [extent[0], extent[1], 'documented']);
    await assertState(p, 'revise'); // Memo does not establish that the later sung passage is audible.
    await record(p, 1, extent);
    await assertState(p, 'pass');
    await record(p, 2, [pairing[0], pairing[1], 'contradicted']);
    await assertState(p, 'revise'); // Missing exact-edition evidence does not exclude prior lineages.
    await record(p, 2, pairing);
    await assertState(p, 'pass');
    A.deepEqual(await filedRows(p), oracle.lineups);

    await activate(p, 'transfer');
    A.deepEqual(await filedRows(p), empty);
    await record(p, 0, oracle.transferFirst);
    await activate(p, 'marks');
    A.deepEqual(await filedRows(p), empty);
    await activate(p, 'lineups');
    A.deepEqual(await filedRows(p), oracle.lineups);
    A.equal(await state(p), 'pass', 'completed receipt did not survive case switch');
    await assertState(p, 'pass');
    await activate(p, 'transfer');
    A.deepEqual(await filedRows(p), [oracle.transferFirst, blank, blank]);
    await activate(p, 'lineups');
    const minHeight = await fit(p);

    const capture = await p.evaluate(() => __m404qa);
    for (const id of ['m360-lineups', 'm360-transfer', 'm360-marks', 'm360-row-0', 'm360-row-1',
      'm360-row-2', 'm360-station-1', 'm360-station-2', 'm360-file', 'm360-check'])
      A.ok(capture.enter.includes(id), 'missing native keyboard action ' + id);
    A.deepEqual(capture.audio, []);
    A.deepEqual(capture.play, []);
    A.equal((await p.reload())?.status(), 200);
    await p.waitForFunction(() => document.querySelectorAll('#m360-ledger [data-row]').length === 3);
    A.equal(await q(p, 'guide').getAttribute('aria-pressed'), 'true');
    await activate(p, 'lineups');
    A.deepEqual(await filedRows(p), empty, 'reload unexpectedly persisted local case');
    await assertState(p, 'incomplete');
    const afterReload = await p.evaluate(() => ({ audio: __m404qa.audio, play: __m404qa.play }));
    A.deepEqual(afterReload, { audio: [], play: [] });
    return { width: 320, minimumActionHeight: minHeight, noCanvasFallback: true,
      trustedEnter: capture.enter.filter(id => id?.startsWith('m360-')).length,
      distinct1990And2017Roles: true, extentNotDirectAudition: true, exactEditionRemainUnestablished: true,
      oldTransferIsolated: true, reloadClearsOwnDraft: true, links, autoAudioContexts: capture.audio.length };
  } finally { await context.close(); }
}

(async () => {
  let browser, local;
  try {
    await specialist();
    local = await host();
    browser = await Type.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      args: engine === 'chromium' ? ['--disable-dev-shm-usage'] : [] });
    const observed = { errors: [], media: [], http: [], external: [] };
    const touch = await touchFlow(browser, local.origin, observed);
    const keyboard = await keyboardFlow(browser, local.origin, observed);
    A.deepEqual(observed, { errors: [], media: [], http: [], external: [] },
      'unexpected page error, HTTP failure, external request or media');
    console.log(JSON.stringify({ engine, version: browser.version(),
      serve: local.root === repository ? 'source' : 'static', touch, keyboard, observed,
      specialistGenreOutcome: 'next', acceptedMediaOrLearner: false }));
  } finally {
    await browser?.close();
    if (local?.server.listening) await new Promise((resolve, reject) =>
      local.server.close(error => error ? reject(error) : resolve()));
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
