'use strict';

// Real browser; expected receipts are independent of the lesson model and case data.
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
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };

const cases = {
  guide: [
    ['score-1922', 'score', 'documented'],
    ['event-jac', 'pair', 'unestablished'],
    ['event-percussion', 'event', 'contradicted']
  ],
  transfer: [
    ['event-15545', 'event', 'contradicted'],
    ['event-a488', 'event', 'documented'],
    ['score-roku', 'pair', 'unestablished']
  ]
};

async function host() {
  const root = await realpath(process.env.QA_STATIC_DIR || repository);
  const server = createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (pathname === '/favicon.ico') return res.writeHead(204).end();
      if (req.method !== 'GET') return res.writeHead(405).end();
      const target = await realpath(path.resolve(root, '.' + pathname));
      if (!target.startsWith(root + path.sep)) return res.writeHead(404).end();
      const body = await readFile(target);
      res.writeHead(200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream',
        'Cache-Control': 'no-store' }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return { server, root, origin: 'http://127.0.0.1:' + server.address().port };
}

const q = (p, id) => p.locator('#m360-' + id);
const prior = (p, id) => p.locator('#jg-' + id);
const entered = (p, id) => q(p, id).press('Enter');
const grade = p => q(p, 'result').getAttribute('data-state');
const rows = p => q(p, 'ledger').locator('[data-row]').evaluateAll(nodes =>
  nodes.map(node => [node.dataset.card ?? '', node.dataset.station ?? '', node.dataset.verdict ?? '']));
const filled = rows => rows.filter(row => row.some(Boolean));
const choose = (p, index) => entered(p, 'row-' + index);

async function record(p, index, [card, station, verdict]) {
  await choose(p, index);
  if (card !== null) await q(p, 'card').selectOption(card);
  if (station !== null) await q(p, 'station').selectOption(station);
  if (verdict !== null) await q(p, 'verdict').selectOption(verdict);
  await entered(p, 'file');
}
async function check(p, state) {
  await entered(p, 'check');
  A.equal(await grade(p), state, (await q(p, 'result').innerText()) + ' ' + JSON.stringify(await rows(p)) + '\n' + await q(p, 'ledger').innerText());
}
async function fit(p) {
  const s = await p.evaluate(() => [innerWidth, document.documentElement.scrollWidth]);
  A.equal(s[0], s[1], 'horizontal scrollbar at ' + s[0] + ' px');
}
async function tapStation(p, station) {
  const button = p.locator('#m360 [id^="m360-station-"][data-station="' + station + '"]');
  const loc = await button.evaluate(el => [Number(el.dataset.x), Number(el.dataset.y)]);
  const canvas = q(p, 'world');
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  A.ok(box?.width >= 220 && box.height >= 130, 'Canvas must be enabled and sized at 320px');
  A.ok(loc.every(v => Number.isFinite(v) && v > .05 && v < .95), 'Station outside safe touch area');
  const priorCount = await p.evaluate(() => __m360qa.touch.filter(x => x === 'm360-world').length);
  await canvas.tap({ position: { x: box.width * loc[0], y: box.height * loc[1] } });
  A.equal(await q(p, 'station').inputValue(), station, 'trusted canvas station mirrors native destination');
  A.equal(await p.evaluate(() => __m360qa.touch.filter(x => x === 'm360-world').length), priorCount + 1,
    'Canvas touch did not deliver a trusted touch event');
}
async function freshPage(browser, origin, observations, { width, native = false }) {
  const context = await browser.newContext({ viewport: { width, height: 720 }, reducedMotion: 'reduce',
    hasTouch: !native, serviceWorkers: 'block' });
  const p = await context.newPage();
  p.setDefaultTimeout(8500);
  p.on('pageerror', e => observations.errors.push(e.message));
  p.on('request', req => {
    if (!req.url().startsWith(origin + '/')) observations.outside.push([req.method(), req.url()]);
    if (req.resourceType() === 'media') observations.media.push(req.url());
  });
  p.on('response', res => { if (res.status() >= 400) observations.http.push([res.status(), res.url()]); });
  await context.route('**/*', r => {
    const request = r.request();
    return new URL(request.url()).origin === origin && request.method() === 'GET' ? r.continue() : r.abort();
  });
  await p.addInitScript(disable => {
    if (disable) HTMLCanvasElement.prototype.getContext = () => null;
    window.__m360qa = { touch: [], enter: [], playback: [] };
    const id = e => e.target?.closest('[id]')?.id;
    document.addEventListener('pointerdown', e => {
      if (e.isTrusted && e.pointerType === 'touch') __m360qa.touch.push(id(e));
    }, true);
    document.addEventListener('keydown', e => {
      if (e.isTrusted && e.key === 'Enter') __m360qa.enter.push(id(e));
    }, true);
    document.addEventListener('play', e => __m360qa.playback.push(id(e)), true);
  }, native);
  A.equal((await p.goto(origin + room))?.status(), 200);
  await p.locator('#m360').waitFor({ state: 'visible' });
  A.equal(await p.locator('#m360 iframe, #m360 audio, #m360 video, #m360 embed, #m360 object').count(), 0,
    'optional exercise must not embed linked recordings');
  await fit(p);
  return { p, context };
}
async function inspectCatalogue(p, expected) {
  const details = q(p, 'records');
  A.equal(await details.getAttribute('open'), null, 'Catalogue links should be optional');
  await details.locator('summary').press('Enter');
  A.notEqual(await details.getAttribute('open'), null);
  const actual = await details.locator('li a').evaluateAll(links => links.map(a => [a.href, a.target, a.rel]));
  A.ok(actual.length >= expected.length);
  for (const href of expected) {
    const link = actual.find(row => row[0] === href);
    A.ok(link, 'Missing primary catalogue URL ' + href);
    A.equal(link[1], '_blank');
    A.ok(link[2].split(/\s+/).includes('noopener'));
  }
  await details.locator('summary').press('Enter');
}
async function specialist() {
  const published = JSON.parse(await readFile(path.join(repository, 'docs/specialist-acceptance.json'), 'utf8'));
  const outcome = published.tracks.flatMap(t => t.criteria).find(c => c.id === 'S04.genre-comparison');
  A.equal(published.degreeCoverage, null);
  A.ok(outcome);
  A.equal(outcome.state, 'next', 'No documentary exercise can promote actual authorized media/teacher acceptance');
  A.equal(outcome.evidenceRoute, null);
}
async function exerciseTouch(browser, origin, observations) {
  const { p, context } = await freshPage(browser, origin, observations, { width: 320 });
  try {
    const canvas = q(p, 'world');
    A.ok(await canvas.isVisible());
    A.ok(await q(p, 'fallback').isHidden());
    A.deepEqual(filled(await rows(p)), []);
    await check(p, 'incomplete');
    await inspectCatalogue(p, [
      'https://koizumi.geidai.ac.jp/asia/jp/japan/knw07/002210.html',
      'https://jmapps.ne.jp/geidailib/det.html?data_id=7811',
      'https://www2.ntj.jac.go.jp/dglib/contents/learn/edc22/en/appreciate/kangen/s1.html'
    ]);

    // Keep a deliberate change in the original time-layer lesson. Evidence trays
    // are additional learning, not new routes or old drafts.
    await prior(p, 'begin').selectOption('1');
    const legacyText = await prior(p, 'draft-summary').innerText();
    A.match(legacyText, /格 1[–—-]/);

    await choose(p, 0);
    await q(p, 'card').selectOption(cases.guide[0][0]);
    await q(p, 'verdict').selectOption(cases.guide[0][2]);
    // Correct external record + assertive verdict + wrong destination is not enough.
    await tapStation(p, 'event');
    A.deepEqual(filled(await rows(p)), [], '3D touch filed an answer');
    await entered(p, 'file');
    await record(p, 1, [cases.guide[1][0], cases.guide[1][1], 'documented']);
    await record(p, 2, cases.guide[2]);
    await check(p, 'revise');
    A.deepEqual(filled(await rows(p)), [
      [cases.guide[0][0], 'event', 'documented'],
      [cases.guide[1][0], 'pair', 'documented'],
      cases.guide[2]
    ]);
    await choose(p, 0);
    await tapStation(p, 'score');
    A.equal((await rows(p))[0][1], 'event', 'touch preselection replaced filed destination');
    await entered(p, 'file');
    await check(p, 'revise'); // Same title/example is still not exact concordance.
    await record(p, 1, ['note-jac', 'pair', 'unestablished']);
    await check(p, 'revise'); // General roles article cannot stand in for the named event.
    await record(p, 1, [cases.guide[1][0], 'pair', 'contradicted']);
    await check(p, 'revise'); // Missing connection does not prove the opposite.
    await record(p, 1, cases.guide[1]);
    await check(p, 'pass');
    A.deepEqual(await rows(p), cases.guide);

    const justFile = await p.evaluate(() => __m360qa.enter.filter(x => x === 'm360-file').length);
    A.ok(justFile >= 5, 'Expected trusted Enter for explicit filing');

    // An unfiled selection must never replace the archived answer. Changing
    // case or row clears the unfiled selection, not the already filed record.
    await choose(p, 0);
    await q(p, 'verdict').selectOption('contradicted');
    A.deepEqual(await rows(p), cases.guide);
    await entered(p, 'transfer');
    A.notEqual(await grade(p), 'pass', 'new case inherited guide grade');
    A.deepEqual(filled(await rows(p)), [], 'new case inherited guide evidence');
    await check(p, 'incomplete');
    A.equal(await prior(p, 'draft-summary').innerText(), legacyText);
    await entered(p, 'guide');
    A.deepEqual(await rows(p), cases.guide, 'return to guide lost saved in-memory evidence');
    await choose(p, 0);
    A.equal(await q(p, 'verdict').inputValue(), 'documented', 'case switch retained an unfiled change');
    A.equal(await prior(p, 'draft-summary').innerText(), legacyText);
    await check(p, 'pass');
    await fit(p);
    const native = await p.evaluate(() => ({ touch: __m360qa.touch.filter(x => x === 'm360-world').length,
      playback: __m360qa.playback }));
    A.equal(native.touch, 2);
    A.deepEqual(native.playback, []);
    return { width: 320, trustedCanvasStationTaps: native.touch, wrongStationRejected: true,
      sameTitleNotPair: true, committedGuideRestored: true, priorRoomDraftUnchanged: true };
  } finally { await context.close(); }
}
async function exerciseKeyboard(browser, origin, observations) {
  const { p, context } = await freshPage(browser, origin, observations, { width: 320, native: true });
  try {
    A.ok(await q(p, 'world').isHidden());
    A.ok(await q(p, 'fallback').isVisible());
    // Reach the switch using Tab from the guide. Keyboard activation is trusted,
    // and the data selects below use Playwright's native-select interaction.
    await q(p, 'guide').focus();
    await p.keyboard.press('Tab');
    A.equal(await p.evaluate(() => document.activeElement.id), 'm360-transfer');
    await p.keyboard.press('Enter');
    A.equal(await q(p, 'transfer').getAttribute('aria-pressed'), 'true');
    await check(p, 'incomplete');
    await inspectCatalogue(p, [
      'https://koizumi.geidai.ac.jp/asia/jp/japan/shakuhachi/000379.html',
      'https://ndlsearch.ndl.go.jp/books/R100000039-I2913325',
      'https://ndlsearch.ndl.go.jp/books/R100000039-I1313924'
    ]);
    const [correctConflict, documented, correctPair] = cases.transfer;

    await record(p, 1, documented);
    await record(p, 2, correctPair);
    // The 15545 record documents a performance; it contradicts this claim
    // only because the named source object is different from A488.
    await record(p, 0, [correctConflict[0], correctConflict[1], 'documented']);
    await check(p, 'revise');
    await record(p, 0, correctConflict);
    await check(p, 'pass');
    A.deepEqual(await rows(p), cases.transfer);

    const keys = await p.evaluate(() => ({ enter: __m360qa.enter, playback: __m360qa.playback }));
    for (const id of ['m360-transfer', 'm360-row-0', 'm360-row-1', 'm360-row-2', 'm360-file', 'm360-check'])
      A.ok(keys.enter.includes(id), 'missing trusted keyboard activation: ' + id);
    A.deepEqual(keys.playback, []);
    await fit(p);
    return { width: 320, canvasUnavailable: true, transferByTrustedEnter: true,
      documentedButDifferentNotSameEvent: true, transferPassedWithoutOpeningExternalLinks: true };
  } finally { await context.close(); }
}

(async () => {
  let browser, local;
  try {
    await specialist();
    local = await host();
    browser = await Type.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      args: engine === 'chromium' ? ['--disable-dev-shm-usage'] : [] });
    const observations = { errors: [], media: [], http: [], outside: [] };
    const touch = await exerciseTouch(browser, local.origin, observations);
    const keyboard = await exerciseKeyboard(browser, local.origin, observations);
    A.deepEqual(observations, { errors: [], media: [], http: [], outside: [] },
      'Unexpected page error, failed HTTP, media, or external navigation');
    console.log(JSON.stringify({ engine, version: browser.version(),
      serve: local.root === repository ? 'source' : 'static', touch, keyboard, observations,
      specialistGenreOutcome: 'next', acceptedMediaOrLearner: false }));
  } finally {
    await browser?.close();
    if (local?.server.listening) await new Promise((resolve, reject) =>
      local.server.close(error => error ? reject(error) : resolve()));
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
