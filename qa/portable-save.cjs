const assert = require('node:assert/strict');
const { once } = require('node:events');
const { readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { extname, resolve, sep } = require('node:path');
const playwright = require('playwright');

const root = resolve(process.env.QA_STATIC_DIR || resolve(__dirname, '..'));
const basePort = Number(process.env.QA_PORT || 4781);
const engine = process.env.QA_ENGINE || 'chromium';
const academy = 'overtone-academy-v1', atlas = 'overtone-atlas-v1', recovery = 'overtone-portable-save-recovery-v1';
const journey = 'overtone-showcase-journey-v1', excluded = 'fixture-unrelated-device-data';
const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
async function serve(port) {
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://127.0.0.1:' + port), part = url.pathname === '/' ? '/index.html' : url.pathname;
      const path = resolve(root, '.' + decodeURIComponent(part));
      if (!path.startsWith(root + sep) || request.method !== 'GET') return response.writeHead(404).end();
      const content = await readFile(path);
      response.writeHead(200, { 'Content-Type': type[extname(path)] || 'application/octet-stream' }).end(content);
    } catch { if (response.headersSent) response.end(); else response.writeHead(404).end(); }
  });
  server.listen(port, '127.0.0.1'); await once(server, 'listening'); return server;
}
const saveURL = (origin) => origin + '/portable-save.html';
const status = (page) => page.locator('#save-status');
const checkStatus = (page, marker) => page.waitForFunction((marker) => document.getElementById('save-status').textContent.includes(marker), marker, { timeout: 7000 });
const fill = async (page, selector, value) => { const input = page.locator(selector); await input.fill(value); await input.press('Tab'); };
const snapshot = (page) => page.evaluate(([a, m, r, j, e]) => [
  localStorage.getItem(a), localStorage.getItem(m), localStorage.getItem(r), sessionStorage.getItem(j), localStorage.getItem(e),
], [academy, atlas, recovery, journey, excluded]);
const pick = (page, data) => page.locator('#save-file').setInputFiles({
  name: 'portable-fixture.json', mimeType: 'application/json', buffer: Buffer.from(data),
});
const confirm = (page) => page.locator('#save-confirm').click();
async function download(page, selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator(selector).click()]);
  const path = await file.path();
  return { name: file.suggestedFilename(), bytes: await readFile(path) };
}

async function author(page, origin, options) {
  await page.goto(origin + '/#studio/finale');
  await fill(page, '[data-action=finale-title]', options.finale);
  if (options.source) await page.locator('[data-action=score-add]').click();
  await page.goto(origin + '/#studio');
  await fill(page, '[data-action=studio-name]', options.studio);
  await page.locator('[data-action=studio-timbre]').selectOption(options.source ? 'Bright' : 'Soft');
  if (options.source) {
    await page.goto(origin + '/#library');
    await page.locator('[data-action=library-answer][data-value="1"]').click();
  }
  await page.goto(origin + '/learning-atlas.html');
  await page.locator('#atlas-jump').selectOption(options.room);
  await page.locator('#atlas-bookmark').click();
  if (options.source) {
    await page.locator('#atlas-rehearsal').click();
    await Promise.all([page.waitForURL('**/' + options.room + '.html'), page.locator('#atlas-enter').click()]);
  }
  // These are fixture-only sentinels in a fresh Playwright context, never a real browser profile.
  await page.evaluate(({ j, e, label }) => {
    sessionStorage.setItem(j, 'test-tab-token-' + label);
    localStorage.setItem(e, 'test-device-' + label);
  }, { j: journey, e: excluded, label: options.source ? 'source' : 'destination' });
}

(async () => {
  const a = await serve(basePort), b = await serve(basePort + 1);
  const [from, to] = [basePort, basePort + 1].map((port) => 'http://127.0.0.1:' + port);
  let browser;
  try {
    browser = await playwright[engine].launch({
      executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      ...(engine === 'chromium' ? { args: ['--disable-dev-shm-usage'] } : {}),
    });
    const context = await browser.newContext({ viewport: { width: 390, height: 720 }, hasTouch: true, acceptDownloads: true, reducedMotion: 'reduce' });
    const source = await context.newPage(), dest = await context.newPage(), errors = [], traffic = [];
    await dest.setViewportSize({ width: 320, height: 560 });
    for (const p of [source, dest]) {
      p.on('pageerror', (error) => errors.push(error.message));
      p.on('request', (request) => traffic.push([request.method(), request.url(), request.resourceType()]));
    }
    const title = '《晚风》· John’s “B” & 练习', studio = '现场「混音」 / A&B';
    await author(source, from, { finale: title, studio, source: true, room: 'harmony-forge' });
    await author(dest, to, { finale: '原有校内作品', studio: '原有棚录', source: false, room: 'concert-hall' });
    await source.goto(saveURL(from)); await dest.goto(saveURL(to));
    const sourceBefore = await snapshot(source), destinationBefore = await snapshot(dest);
    assert.notEqual(sourceBefore[0], destinationBefore[0]);
    const stored = JSON.parse(sourceBefore[0]); // Current app writers, not a hand-built import.
    const atlasBefore = JSON.parse(sourceBefore[1]);
    assert.equal(stored.campaign.finale.title, title);
    assert.ok(stored.campaign.finale.sections.A.notes.some(({ voice }) => voice === 'upper'));
    assert.equal(stored.studio.name, studio);
    assert.equal(stored.studio.timbre, 'Bright');
    assert.ok(stored.earned.includes('notation-0'));
    assert.deepEqual(atlasBefore, { last: 'harmony-forge', visits: ['harmony-forge'], bookmarks: ['harmony-forge'], rehearsals: ['harmony-forge'] });
    const exported = await download(source, '#save-export');
    assert.equal(exported.name, 'overtone-save-v1.json');
    assert.deepEqual(JSON.parse(exported.bytes), { format: 'overtone-portable-save', version: 1, academy: stored, atlas: atlasBefore });
    assert.ok(!exported.bytes.toString().includes('test-device-') && !exported.bytes.toString().includes('test-tab-token-'));
    assert.deepEqual(await snapshot(source), sourceBefore);
    assert.ok(await dest.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

    await pick(dest, exported.bytes);
    await dest.locator('#save-preview').waitFor();
    assert.ok((await dest.locator('#save-incoming').textContent()).includes(title));
    assert.match(await dest.locator('#save-destination').textContent(), /原有校内作品/);
    assert.deepEqual(await snapshot(dest), destinationBefore);
    await dest.locator('#save-cancel').click();
    await checkStatus(dest, '已取消');
    assert.deepEqual(await snapshot(dest), destinationBefore);

    for (const [contents, marker] of [
      [Buffer.from('{not-json'), '无法读取'],
      [Buffer.from(JSON.stringify({ ...JSON.parse(exported.bytes), version: 2 })), '不支持'],
      [Buffer.alloc(128 * 1024 + 1, 0x20), '超过'],
    ]) {
      await pick(dest, contents);
      await checkStatus(dest, marker);
      assert.equal(await dest.locator('#save-preview').isVisible(), false);
      assert.deepEqual(await snapshot(dest), destinationBefore);
    }

    await pick(dest, exported.bytes);
    await dest.locator('#save-preview').waitFor();
    // Same-document mutation bypasses the storage event and exercises the commit-time compare.
    await dest.evaluate((key) => {
      const value = JSON.parse(localStorage.getItem(key)); value.campaign.finale.title = '并行草稿';
      localStorage.setItem(key, JSON.stringify(value));
    }, academy);
    const concurrent = await snapshot(dest);
    await confirm(dest); await checkStatus(dest, '预览后本地记录有变化');
    assert.deepEqual(await snapshot(dest), concurrent);

    await dest.evaluate((key) => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (...args) {
        if (this === localStorage && window.portableWriteFailure && args[0] === key) {
          window.portableWriteFailure = false;
          throw new DOMException('Simulated second-key write failure', 'QuotaExceededError');
        }
        return original.apply(this, args);
      };
    }, atlas);
    await pick(dest, exported.bytes);
    await dest.locator('#save-preview').waitFor();
    await dest.evaluate(() => { window.portableWriteFailure = true; });
    await confirm(dest); await checkStatus(dest, '原有学院和图谱记录未被覆盖');
    assert.deepEqual(await snapshot(dest), concurrent);

    await pick(dest, exported.bytes);
    await confirm(dest); await checkStatus(dest, '已替换本地记录');
    const received = await snapshot(dest);
    assert.deepEqual(JSON.parse(received[0]), stored);
    assert.deepEqual(JSON.parse(received[1]), atlasBefore);
    assert.deepEqual(received.slice(3), concurrent.slice(3));
    const prior = await download(dest, '#save-recovery');
    assert.equal(prior.name, 'overtone-recovery-v1.json');
    assert.deepEqual(JSON.parse(prior.bytes).academy, JSON.parse(concurrent[0]));
    assert.deepEqual(JSON.parse(prior.bytes).atlas, JSON.parse(concurrent[1]));

    await dest.goto(to + '/#studio/finale');
    assert.equal(await dest.locator('[data-action=finale-title]').inputValue(), title);
    assert.ok(await dest.locator('[data-action=score-select]').count() > 4);
    await dest.goto(to + '/#studio');
    assert.equal(await dest.locator('[data-action=studio-name]').inputValue(), studio);
    assert.equal(await dest.locator('[data-action=studio-timbre]').inputValue(), 'Bright');
    await dest.goto(to + '/learning-atlas.html');
    await dest.locator('#atlas-jump').selectOption('harmony-forge');
    assert.equal(await dest.locator('#atlas-bookmark').getAttribute('aria-pressed'), 'true');
    assert.equal(await dest.locator('#atlas-rehearsal').getAttribute('aria-pressed'), 'true');
    assert.equal(await dest.locator('#atlas-bookmarks [data-open=concert-hall]').count(), 0);
    await dest.goto(saveURL(to));
    const nullAtlas = { ...JSON.parse(exported.bytes), atlas: null };
    await pick(dest, JSON.stringify(nullAtlas));
    await dest.locator('#save-preview').waitFor();
    assert.match(await dest.locator('#save-incoming').textContent(), /图谱：文件没有；将清除/);
    await confirm(dest); await checkStatus(dest, '已替换本地记录');
    assert.equal((await snapshot(dest))[1], null);
    assert.deepEqual(await snapshot(source), sourceBefore);
    assert.deepEqual(errors, []);
    assert.ok(traffic.every(([method, uri, type]) => method === 'GET' && [from, to].includes(new URL(uri).origin)
      && !['fetch', 'xhr'].includes(type)));
    console.log(JSON.stringify({ engine, version: browser.version(), separateOrigins: true, actualWriters: true,
      finaleNotes: stored.campaign.finale.sections.A.notes.length, award: 'notation-0', atlas: atlasBefore,
      cancelCorruptFutureOversizedConflictSecondWrite: 'all preserve destination', recovery: 'download verified',
      excludedScopePreserved: true, zeroUploads: true, explicitClear: true, pageErrors: errors }));
  } finally { await browser?.close(); a.close(); b.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
