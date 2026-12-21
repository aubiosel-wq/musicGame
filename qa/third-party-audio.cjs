'use strict';
// Source checkout by default; QA_STATIC_DIR points to a standalone build.
// Room visits verify existing notices without playing audio or visiting sources.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { once } = require('node:events');
const { readFile, readdir, realpath } = require('node:fs/promises');
const { createServer } = require('node:http');
const { basename, extname, resolve, sep } = require('node:path');
const playwright = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
assert.ok(['chromium', 'webkit'].includes(engine), 'Set QA_BROWSER to chromium or webkit');
const port = Number(process.env.QA_PORT || 0);
assert.ok(Number.isInteger(port) && port >= 0 && port <= 65535, 'Invalid QA_PORT');
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
};
const audio = /\.(?:aac|aif|aiff|flac|m4a|mp3|oga|ogg|opus|wav|webm)$/i;
const pagePath = '/assets/third-party-audio.html';
const jsonPath = '/assets/third-party-audio.json';
const bysa = 'https://creativecommons.org/licenses/by-sa/3.0/';
const by = 'https://creativecommons.org/licenses/by/4.0/';
const cc0 = 'https://creativecommons.org/publicdomain/zero/1.0/';
const sourceAria = 'https://commons.wikimedia.org/wiki/File:Caro_Mio_Ben_-_Dennis_O%27neill.ogg';
const sourcePresto = 'https://commons.wikimedia.org/wiki/File:PMLP01607-Symphony_No.9,_Op.125_(Beethoven,_Ludwig_van),_IV_Presto.ogg';
const expected = {
  'assets/aria-prosody-oneill-reference.mp3': ['aria-prosody-studio.html', '21.450–30.000', [bysa]],
  'assets/goldberg-return/open-cadence.flac': ['goldberg-return.html', '290.920–296.220', [by, cc0]],
  'assets/goldberg-return/open-guide.flac': ['goldberg-return.html', '1.380–6.820', [by, cc0]],
  'assets/goldberg-return/return-cadence.flac': ['goldberg-return.html', '156.150–161.500', [by, cc0]],
  'assets/goldberg-return/return-guide.flac': ['goldberg-return.html', '0.030–5.840', [by, cc0]],
  'assets/restoration-bench-aria.wav': ['restoration-bench.html', '2.000–9.500', [cc0, by]],
  'assets/restoration-bench-variation1.wav': ['restoration-bench.html', '1.250–8.750', [cc0, by]],
  'assets/tempo-witness-papalin-presto.mp3': ['tempo-witness-archive.html', '0.700–9.260', [bysa]],
};
const creditAssertions = {
  'aria-prosody-studio.html': [/Dennis O’Neill/, /Ingrid Surgenor/, /Sain \(Recordiau\) Cyf\./, /CC BY-SA 3\.0/],
  'goldberg-return.html': [/Kimiko Ishizaka/, /Anne-Marie Sylvestre/, /CC BY 4\.0/, /CC0 1\.0/],
  'restoration-bench.html': [/Kimiko Ishizaka/, /CC0 1\.0/, /通用页脚另链 CC BY 4\.0/, /25 毫秒/],
  'tempo-witness-archive.html': [/Papalin/, /2011 为上传年份，不作为录音日期/, /CC BY-SA 3\.0/],
};

async function inventory(root, rel = 'assets') {
  const paths = [];
  for (const dirent of await readdir(resolve(root, rel), { withFileTypes: true })) {
    const child = rel + '/' + dirent.name;
    assert.ok(!dirent.isSymbolicLink(), 'No symlinks in this static test asset tree');
    if (dirent.isDirectory()) paths.push(...await inventory(root, child));
    else if (audio.test(child)) paths.push(child);
  }
  return paths.sort();
}
async function startServer(root) {
  const server = createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://127.0.0.1');
      const pathname = decodeURIComponent(u.pathname);
      const local = await realpath(resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname)));
      if (req.method !== 'GET' || !local.startsWith(root + sep)) return res.writeHead(403).end();
      const data = await readFile(local);
      return res.writeHead(200, {
        'Content-Type': mime[extname(local)] || 'application/octet-stream', 'Cache-Control': 'no-store',
      }).end(data);
    } catch {
      if (!res.headersSent) res.writeHead(404);
      res.end();
    }
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return server;
}
async function main() {
  const staticRoot = await realpath(process.env.QA_STATIC_DIR || resolve(__dirname, '..'));
  assert.deepEqual(await inventory(staticRoot), Object.keys(expected));
  const server = await startServer(staticRoot);
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  const faults = [], requestedAudio = [], outside = [];
  async function context(settings) {
    const c = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce',
      viewport: { width: 320, height: 700 }, ...settings });
    await c.route('**/*', route => {
      const u = new URL(route.request().url());
      if (u.origin !== origin) {
        outside.push(u.href);
        return route.abort();
      }
      if (audio.test(u.pathname)) requestedAudio.push(u.pathname);
      return route.continue();
    });
    return c;
  }
  const watch = p => {
    p.on('pageerror', e => faults.push(e.message));
    p.on('response', r => { if (r.status() >= 400) faults.push(r.status() + ' ' + r.url()); });
    p.setDefaultTimeout(7000);
    return p;
  };
  async function goto(page, file) {
    const response = await page.goto(origin + file);
    assert.equal(response?.status(), 200, file);
    return response;
  }
  async function renderedLink(root, url) {
    const links = root.locator('a');
    const n = await links.count();
    for (let i = 0; i < n; i++) {
      const link = links.nth(i);
      if (await link.getAttribute('href') === url && await link.isVisible()) return link;
    }
    assert.fail('Source or license has no visible link in its group: ' + url);
  }

  try {
    browser = await playwright[engine].launch({
      executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      ...(engine === 'chromium' ? { args: ['--disable-dev-shm-usage'] } : {}),
    });
    const filePage = await context({ javaScriptEnabled: false });
    const notice = watch(await filePage.newPage());
    await goto(notice, pagePath);
    assert.equal(await notice.getByRole('heading', { name: '录音来源与署名', level: 1 }).count(), 1);
    assert.equal(await notice.locator('[data-audio-path]').count(), 8);
    assert.equal(await notice.getByRole('main').locator('section[data-audio-room]').count(), 4);
    assert.equal(await notice.locator('script, iframe, audio, video, link[rel=stylesheet]').count(), 0);
    for (const width of [320, 390, 1366]) {
      await notice.setViewportSize({ width, height: 700 });
      assert.ok(await notice.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Notice must reflow at width ' + width);
      const actions = notice.getByRole('navigation').getByRole('link');
      assert.equal(await actions.count(), 2);
      for (const b of await actions.all()) assert.ok((await b.boundingBox()).height >= 44);
    }
    for (const [room, patterns] of Object.entries(creditAssertions)) {
      const group = notice.locator('[data-audio-room="' + room + '"]');
      assert.ok(await group.isVisible());
      const text = await group.innerText();
      for (const p of patterns) assert.match(text, p, room);
      assert.ok(await group.locator('a[href="../' + room + '"]').isVisible(), room);
    }
    const manifestLink = notice.locator('#audio-json');
    assert.equal(await manifestLink.getAttribute('href'), 'third-party-audio.json');
    await manifestLink.focus();
    // Normal, no-JavaScript keyboard navigation, not a fetch-only check.
    const [jsonResponse] = await Promise.all([
      notice.waitForResponse(r => r.url() === origin + jsonPath),
      manifestLink.press('Enter'),
    ]);
    assert.equal(jsonResponse.status(), 200);
    assert.match(jsonResponse.headers()['content-type'], /^application\/json\b/i);
    const { version, entries } = await jsonResponse.json();
    assert.equal(version, 1);
    assert.deepEqual(entries.map(x => x.path), Object.keys(expected));
    await goto(notice, pagePath);

    let bytes = 0;
    for (const record of entries) {
      const [room, seconds, licenses] = expected[record.path];
      assert.equal(room, record.room);
      assert.deepEqual(record.licenses.map(x => x.url), licenses);
      assert.ok(record.sources.length > 0);
      const row = notice.locator('[data-audio-path="' + record.path + '"]');
      const group = notice.locator('[data-audio-room="' + room + '"]');
      assert.ok(await group.locator('[data-audio-path="' + record.path + '"]').isVisible(), record.path);
      assert.match(await row.locator('code').innerText(), new RegExp(basename(record.path).replaceAll('.', '\\.')));
      assert.ok((await row.innerText()).includes(seconds), record.path + ' notice is missing the exact excerpt');
      assert.ok(record.changes.includes(seconds), record.path + ' manifest is missing the exact excerpt');
      // Shared project/rights links can be grouped. The actual archive pointer (and
      // artist track link, if present) must also occur on the particular FLAC/WAV row.
      const perFile = room === 'goldberg-return.html' ? 2 : room === 'restoration-bench.html' ? 1 : 0;
      for (const [i, ref] of record.sources.entries()) await renderedLink(i < perFile ? row : group, ref.url);
      for (const ref of record.licenses) await renderedLink(group, ref.url);
      // Read the served binary separately: no HTML or room requests any recording to show a notice.
      const served = await filePage.request.get(origin + '/' + record.path);
      assert.equal(served.status(), 200, record.path);
      const data = await served.body();
      assert.equal(data.length, record.bytes, record.path);
      assert.equal(createHash('sha256').update(data).digest('hex'), record.sha256, record.path);
      bytes += data.length;
      await served.dispose();
    }
    assert.equal(bytes, 1_991_682);

    // Existing goldberg and restoration credits are visible when their native details are opened.
    // JS is disabled for these two checks; restoration's normal setup loads an audio-derived waveform.
    await goto(notice, '/goldberg-return.html');
    const goldberg = notice.locator('.gr-sources');
    await goldberg.locator('summary').press('Enter');
    for (const url of [by, 'https://imslp.org/wiki/User:OpenGoldberg']) await renderedLink(goldberg, url);
    await goto(notice, '/restoration-bench.html');
    const restoration = notice.locator('.rb-notes');
    await restoration.locator('summary').press('Enter');
    await renderedLink(restoration, cc0);
    await filePage.close();

    const normal = await context();
    const page = watch(await normal.newPage());
    await goto(page, '/index.html');
    const openNavigation = page.getByRole('button', { name: 'Open navigation', exact: true });
    await openNavigation.press('Enter');
    assert.equal(await openNavigation.getAttribute('aria-expanded'), 'true');
    const homeLink = page.getByRole('link', { name: 'Audio credits', exact: true });
    assert.equal(await homeLink.getAttribute('href'), './assets/third-party-audio.html');
    await Promise.all([page.waitForURL(origin + pagePath), homeLink.press('Enter')]);
    assert.ok(await page.getByRole('heading', { name: '录音来源与署名', level: 1 }).isVisible());

    for (const [room, creditId, source, playId, patterns] of [
      ['aria-prosody-studio.html', '#aps-recording-credit', sourceAria, '#aps-play-recording', creditAssertions['aria-prosody-studio.html']],
      ['tempo-witness-archive.html', '#twa-recording-credit', sourcePresto, '#twa-play-recording', [/Papalin/, /CC BY-SA 3\.0/]],
    ]) {
      await goto(page, '/' + room);
      const credit = page.locator(creditId);
      await credit.getByRole('link', { name: /CC BY-SA 3\.0/ }).waitFor({ state: 'visible' });
      assert.ok(await page.locator(playId).isVisible());
      for (const p of patterns) assert.match(await credit.innerText(), p, room);
      for (const url of [source, bysa]) await renderedLink(credit, url);
    }
    await normal.close();
    assert.deepEqual(outside, [], 'No outside requests');
    assert.deepEqual(requestedAudio, [], 'Opening a notice or heading must not preload a recording');
    assert.deepEqual(faults, [], 'No HTTP or page errors');
    console.log(JSON.stringify({
      engine, version: browser.version(), package: process.env.QA_STATIC_DIR ? 'static' : 'source',
      widths: [320, 390, 1366], entries: entries.length, rooms: 4, verifiedAudioBytes: bytes,
      nativeKeyboardSidebarAndManifest: true, noScriptNotice: true, visibleRoomCredits: true,
      exactSourceLinks: true, requestsWhileReading: { external: outside.length, audio: requestedAudio.length },
      limit: 'Checks source labels, byte inventory, and local readability, not legal clearance or audible playback.',
    }));
  } finally {
    await browser?.close();
    server.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
