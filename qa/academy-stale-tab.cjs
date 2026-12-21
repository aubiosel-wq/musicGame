'use strict';
// Run against the current checkout, or point QA_STATIC_DIR at checked built assets.
// Only --expect-legacy-overwrite models the historical negative control; never use it for acceptance.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { once } = require('node:events');
const { readFile, realpath } = require('node:fs/promises');
const { createServer } = require('node:http');
const { extname, resolve, sep, join } = require('node:path');
const playwright = require('playwright');

const ACADEMY = 'overtone-academy-v1';
const RECOVERY = 'overtone-portable-save-recovery-v1';
const titleField = '[data-action=finale-title]';
const soundButton = '[data-action=sound-toggle]';
const saveConflict = '[data-save-conflict]';
const engine = process.env.QA_BROWSER || 'chromium';
const args = process.argv.slice(2);
assert.ok(['chromium', 'webkit'].includes(engine), 'Set QA_BROWSER to chromium or webkit');
assert.ok(args.length === 0 || (args.length === 1 && args[0] === '--expect-legacy-overwrite'), 'Unknown argument');
const legacy = args.length > 0;
const port = Number(process.env.QA_PORT || 0);
assert.ok(Number.isInteger(port) && port >= 0 && port <= 65535, 'Invalid QA_PORT');
const digest = (data) => createHash('sha256').update(data).digest('hex');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

async function open(page, url, { reload = false } = {}) {
  const result = await (reload ? page.reload() : page.goto(url));
  assert.ok(result && result.ok(), 'Expected a real successful navigation');
  assert.equal(page.url(), url);
}
const readRaw = (page, key = ACADEMY) => page.evaluate((k) => localStorage.getItem(k), key);
const titleInput = (page) => page.locator(titleField);
const sound = (page) => page.locator(soundButton);
const readTitle = (page) => titleInput(page).inputValue();
async function writeTitle(page, title) {
  await titleInput(page).fill(title);
  await titleInput(page).press('Tab');
  assert.equal(await readTitle(page), title);
}
async function lookForSnapshotEvent(page, wanted) {
  await page.waitForFunction((value) =>
    window.__qaAcademySaveEvents.some((change) => change === value), wanted);
}
async function verifyConflict(page) {
  const notice = page.locator(saveConflict);
  await notice.waitFor({ state: 'visible' });
  assert.equal(await notice.count(), 1);
  assert.equal(await notice.getAttribute('role'), 'status');
  assert.match(await notice.textContent(), /stopped saving/i, 'Unsaved work must be stated explicitly');
  assert.match(await notice.textContent(), /(?:keep|export).*reload/i, 'Instructions must protect work before reload');
}

async function sharedTabCase(context, route) {
  const winner = await context.newPage();
  const stale = await context.newPage();
  await open(winner, route);
  await open(stale, route);
  await titleInput(winner).waitFor();
  const coldTitle = await readTitle(stale);
  assert.equal(await readTitle(winner), coldTitle);
  assert.equal(await readRaw(stale), null);

  const newTitle = 'Synthetic two-tab title — never personal';
  await writeTitle(winner, newTitle);
  await winner.locator('[data-action=score-add]').click();
  const libraryRoute = route.replace('#studio/finale', '#library');
  assert.equal(await winner.goto(libraryRoute), null, 'Expected a same-document Academy route change');
  assert.equal(winner.url(), libraryRoute);
  await winner.locator('[data-action=library-answer][data-value="1"]').click();
  const rawBefore = await readRaw(winner);
  const savedBefore = JSON.parse(rawBefore);
  assert.equal(savedBefore.campaign.finale.title, newTitle);
  assert.ok(savedBefore.earned.includes('notation-0'));
  assert.ok(savedBefore.campaign.finale.sections.A.notes.length > 4);
  assert.equal(savedBefore.muted, false);

  // Native same-origin storage delivery completed, yet the older document is still open.
  await lookForSnapshotEvent(stale, rawBefore);
  assert.equal(await readTitle(stale), coldTitle);
  assert.equal(await readRaw(stale), rawBefore);
  await sound(stale).click();
  assert.equal(await sound(stale).getAttribute('aria-label'), 'Unmute sound');
  const rawAfter = await readRaw(winner);

  if (legacy) {
    const savedAfter = JSON.parse(rawAfter);
    assert.notEqual(rawAfter, rawBefore, 'Historical negative control must genuinely reproduce');
    assert.equal(savedAfter.campaign.finale.title, coldTitle);
    assert.ok(!savedAfter.earned.includes('notation-0'));
    assert.ok(savedAfter.campaign.finale.sections.A.notes.length < savedBefore.campaign.finale.sections.A.notes.length);
    assert.equal(savedAfter.muted, true);
    await open(stale, route, { reload: true });
    assert.equal(await readTitle(stale), coldTitle);
    return { status: 'historical-overwrite-reproduced', winningTitleLost: true, winningAwardLost: true,
      winningNoteCount: savedBefore.campaign.finale.sections.A.notes.length,
      oldNoteCountRestored: savedAfter.campaign.finale.sections.A.notes.length,
      beforeDigest: digest(rawBefore), afterDigest: digest(rawAfter),
      storageEventBeforeStaleClick: true };
  }

  assert.equal(rawAfter, rawBefore, 'Unrelated stale sound toggle must preserve exact winning bytes');
  await verifyConflict(stale);
  assert.equal(await sound(stale).evaluate((button) => document.activeElement === button), true);
  const staleDraft = 'Synthetic unsaved draft kept on screen';
  await writeTitle(stale, staleDraft);
  await verifyConflict(stale);
  assert.equal(await readTitle(stale), staleDraft);
  assert.equal(stale.url(), route, 'Do not unexpectedly navigate away from this unsaved draft');
  assert.equal(await readRaw(stale), rawBefore, 'A second stale write must also preserve exact winning bytes');

  await open(stale, route, { reload: true });
  assert.equal(await readTitle(stale), newTitle);
  assert.equal(await stale.locator(saveConflict).isVisible(), false);
  assert.equal(await sound(stale).getAttribute('aria-label'), 'Mute sound');
  await sound(stale).focus();
  await sound(stale).press('Enter');
  const savedAfter = JSON.parse(await readRaw(stale));
  assert.deepEqual(savedAfter, { ...savedBefore, muted: true });
  assert.equal(await stale.locator(saveConflict).isVisible(), false);
  return { status: 'protected', exactWinningSnapshotPreserved: true, winningAwardAndNoteRestored: true,
    unsavedDraftVisible: true, noticeRole: 'status', voluntaryReload: true,
    freshKeyboardMutePersisted: true, storageEventBeforeStaleClick: true };
}

async function portableCase(browser, newContext, origin) {
  const route = origin + '/#studio/finale';
  const saveURL = origin + '/portable-save.html';
  // Author a valid portable fixture in a distinct disposable context, no downloads or actual user data.
  const independent = await newContext(browser);
  const source = await independent.newPage();
  await open(source, route);
  const incomingTitle = 'Synthetic portable restoration — no account';
  await writeTitle(source, incomingTitle);
  const incoming = JSON.parse(await readRaw(source));
  await independent.close();
  const context = await newContext(browser);
  const stale = await context.newPage(), restore = await context.newPage();
  await open(stale, route);
  const priorTitle = 'Synthetic local notebook before restore';
  await writeTitle(stale, priorTitle);
  const prior = await readRaw(stale);
  await open(restore, saveURL);

  for (const academy of [incoming, null]) {
    const fixture = { format: 'overtone-portable-save', version: 1, academy, atlas: null };
    const before = await readRaw(restore);
    await restore.locator('#save-file').setInputFiles({
      name: 'synthetic-academy-fixture.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fixture)),
    });
    await restore.locator('#save-preview').waitFor({ state: 'visible' });
    assert.equal(await readRaw(restore), before, 'Preview must not touch the shared Academy save');
    await restore.locator('#save-confirm').click();
    await restore.waitForFunction(() => document.querySelector('#save-status').textContent.includes('已替换本地记录'));
    const after = await readRaw(restore), recovery = JSON.parse(await readRaw(restore, RECOVERY));
    assert.equal(after, academy === null ? null : JSON.stringify(academy));
    assert.deepEqual(recovery.destination, [before, null]);
    await lookForSnapshotEvent(stale, after);
    assert.equal(await readTitle(stale), academy ? priorTitle : incomingTitle);
    await sound(stale).click();
    await verifyConflict(stale);
    assert.equal(await readRaw(restore), after, 'A stale tab must not erase or resurrect a portable restore');
    assert.equal(await readRaw(restore, RECOVERY), JSON.stringify(recovery), 'Stale tab left the recovery journal untouched');
    await open(stale, route, { reload: true });
    const reloadedTitle = await readTitle(stale);
    if (academy) assert.equal(reloadedTitle, incomingTitle);
    else assert.notEqual(reloadedTitle, incomingTitle);
    assert.equal(await stale.locator(saveConflict).isVisible(), false);
  }
  assert.equal(JSON.parse(prior).campaign.finale.title, priorTitle);
  await writeTitle(stale, 'Synthetic new save after explicit clear');
  assert.equal(JSON.parse(await readRaw(stale)).campaign.finale.title, 'Synthetic new save after explicit clear');
  return { portableRestoreProtected: true, intentionalClearNotResurrected: true,
    recoveryJournalUntouched: true, freshSaveAfterClear: true, downloads: 0 };
}

(async () => {
  const root = await realpath(process.env.QA_STATIC_DIR || process.env.QA_APP_ROOT || resolve(__dirname, '..'));
  const mainScript = await readFile(join(root, 'src', 'main.js'));
  const digestOnDisk = digest(mainScript);
  const problems = [];
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      const relative = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
      const file = await realpath(resolve(root, '.' + relative));
      if (req.method !== 'GET' || !file.startsWith(root + sep)) return res.writeHead(404).end();
      const data = await readFile(file);
      return res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-store' }).end(data);
    } catch {
      return res.writeHead(404).end();
    }
  });
  let browser;
  try {
    server.listen(port, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    browser = await playwright[engine].launch({
      executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      ...(engine === 'chromium' ? { args: ['--disable-dev-shm-usage'] } : {}),
    });
    const scriptResponses = [];
    async function newContext(instance) {
      const context = await instance.newContext({
        viewport: { width: 320, height: 620 }, reducedMotion: 'reduce', serviceWorkers: 'block',
      });
      context.setDefaultTimeout(8000);
      await context.addInitScript((key) => {
        window.__qaAcademySaveEvents = [];
        addEventListener('storage', (event) => {
          if (event.key === key && event.storageArea === localStorage) window.__qaAcademySaveEvents.push(event.newValue);
        });
      }, ACADEMY);
      await context.route('**/*', (route) => {
        const req = route.request();
        if (new URL(req.url()).origin === origin && req.method() === 'GET') return route.continue();
        problems.push('Unexpected browser request: ' + req.method() + ' ' + req.url());
        return route.abort();
      });
      context.on('page', (page) => page.on('pageerror', (error) => problems.push(error.message)));
      context.on('response', (response) => {
        if (!response.ok()) problems.push('HTTP ' + response.status() + ' ' + response.url());
        if (response.url() === origin + '/src/main.js') scriptResponses.push(response);
      });
      return context;
    }
    const context = await newContext(browser);
    const route = origin + '/#studio/finale';
    const shared = await sharedTabCase(context, route);
    const portable = legacy ? null : await portableCase(browser, newContext, origin);
    assert.ok(scriptResponses.length >= 3);
    // Validate a live response while its document is still open; matching its bytes guards the served-root binding.
    const liveScript = scriptResponses.at(-1);
    assert.equal(liveScript.headers()['cache-control'], 'no-store');
    assert.equal(digest(await liveScript.body()), digestOnDisk);
    assert.deepEqual(problems, []);
    console.log(JSON.stringify({ engine, version: browser.version(), synthetic: true, sameOriginAcrossTabs: true,
      mainScriptDigest: digestOnDisk, viewport: '320x620', shared, portable, pageErrors: problems,
      scope: 'Sequential updated-tab conflicts only; no atomic compare-and-swap, no legacy-open-tab protection, no personal profile' }));
  } finally {
    await browser?.close();
    if (server.listening) await new Promise((done) => server.close(done));
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
