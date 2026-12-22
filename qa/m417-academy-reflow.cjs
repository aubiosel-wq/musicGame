'use strict';
// Narrow Campaign, genuine keyboard and touchscreen paths in Linux browsers.
// 44 CSS px is the project's touch target, not a whole-site compliance claim.
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFile, realpath } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const playwright = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
assert.ok(['chromium', 'webkit'].includes(engine));
const root = resolve(process.env.QA_STATIC_DIR || process.env.QA_APP_ROOT || resolve(__dirname, '..'));
const opener = '.topbar .mobile-nav-button';
const sound = '.topbar .top-sound';
const progress = '.topbar .xp-chip';
const close = '#sidebar .drawer-close';
const cta = '.campaign-start';
const hall = '#campaign-rehearsal-ticket';
const capstone = '.finale-card .button';
const mime = {
  '.html': 'text/html;charset=utf-8', '.css': 'text/css;charset=utf-8', '.js': 'text/javascript;charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.woff2': 'font/woff2',
};

async function serve() {
  const canonical = await realpath(root);
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      if (req.method !== 'GET') return res.writeHead(405).end();
      if (path === '/favicon.ico') return res.writeHead(204).end();
      const file = await realpath(resolve(canonical, path === '/' ? 'index.html' : '.' + path));
      if (!file.startsWith(canonical + sep)) return res.writeHead(404).end();
      const contentType = mime[extname(file)];
      if (!contentType) return res.writeHead(404).end();
      const data = await readFile(file);
      res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-store' }).end(data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
  return { server, origin: 'http://127.0.0.1:' + server.address().port };
}

async function measure(page, selector, requireHit = true) {
  const box = await page.locator(selector).evaluate(el => {
    const r = el.getBoundingClientRect(), style = getComputedStyle(el);
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return { left: r.left, right: r.right, viewport: innerWidth, width: r.width, height: r.height,
      top: r.top, bottom: r.bottom, screen: innerHeight, hit: !!hit && el.contains(hit),
      focused: el === document.activeElement && el.matches(':focus-visible'),
      outline: [style.outlineStyle, parseFloat(style.outlineWidth)] };
  });
  assert.ok(box.left >= 0 && box.right <= box.viewport && box.width >= 44 && box.height >= 44,
    selector + ' must fit a 44×44 CSS px target: ' + JSON.stringify(box));
  if (requireHit) assert.ok(box.hit && box.top >= 0 && box.bottom <= box.screen,
    selector + ' is not entirely visible/hittable: ' + JSON.stringify(box));
  return box;
}

async function exercise(browser, origin, width, forcedColors) {
  const page = await browser.newPage({ viewport: { width, height: 568 }, hasTouch: true,
    forcedColors, reducedMotion: 'reduce', serviceWorkers: 'block' });
  try {
    const problems = [];
    page.setDefaultTimeout(6000);
    page.on('pageerror', err => problems.push(err.message));
    page.on('response', res => { if (res.status() >= 400) problems.push(res.status() + ' ' + res.url()); });
    page.on('request', req => {
      if (new URL(req.url()).origin !== origin || req.method() !== 'GET' || req.resourceType() === 'media')
        problems.push(req.method() + ' ' + req.url());
    });
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
      window.__campaignProbes = { tabs: 0, touches: [] };
      addEventListener('keydown', e => {
        if (e.isTrusted && e.key === 'Tab') window.__campaignProbes.tabs++;
      }, true);
      addEventListener('pointerdown', e => {
        if (e.isTrusted && e.pointerType === 'touch')
          window.__campaignProbes.touches.push(e.target.closest('button')?.dataset.action ?? null);
      }, true);
    });
    assert.equal((await page.goto(origin)).status(), 200);
    await page.locator('.campaign-hero').waitFor();
    const viewport = await page.evaluate(() => [innerWidth, document.documentElement.scrollWidth,
      document.body.scrollWidth, matchMedia('(forced-colors: active)').matches]);
    assert.deepEqual(viewport, [width, width, width, forcedColors === 'active'], 'Campaign needs no horizontal scroll');
    const sizes = {};
    // Check cold layout before any action or Playwright locator scroll.
    for (const target of [opener, sound, progress, cta, hall, capstone]) {
      const box = await measure(page, target, [opener, sound, progress, cta, hall].includes(target));
      sizes[target] = [Math.round(box.width * 100) / 100, box.height];
    }
    // Native tab order and visible outlines, including the previously clipped progress target.
    for (const target of ['.skip-link', opener, sound, progress, cta]) {
      await page.keyboard.press('Tab');
      if (target === '.skip-link') {
        assert.equal(await page.evaluate(() => document.activeElement.matches('.skip-link')), true);
      } else {
        const box = await measure(page, target);
        assert.ok(box.focused && box.outline[0] === 'solid' && box.outline[1] >= 2,
          'missing visible keyboard focus on ' + target + ': ' + JSON.stringify(box));
      }
    }
    await page.locator(opener).tap();
    assert.equal(await page.locator(opener).getAttribute('aria-expanded'), 'true');
    await measure(page, close);
    await page.locator(close).tap();
    assert.equal(await page.locator(opener).getAttribute('aria-expanded'), 'false');

    // Toggle once in each direction. The last mute state must agree with the cold start.
    assert.equal(await page.locator(sound).getAttribute('aria-label'), 'Mute sound');
    await page.locator(sound).tap();
    assert.equal(await page.locator(sound).getAttribute('aria-label'), 'Unmute sound');
    await page.locator(sound).tap();
    assert.equal(await page.locator(sound).getAttribute('aria-label'), 'Mute sound');
    await page.locator(progress).tap();
    const dialog = page.getByRole('dialog', { name: 'Your Progress' });
    await dialog.waitFor();
    const rect = await dialog.boundingBox();
    assert.ok(rect.x >= 0 && rect.x + rect.width <= width);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(page.url(), origin + '/');
    assert.equal(await page.evaluate(() => document.documentElement.scrollLeft), 0);
    const probes = await page.evaluate(() => window.__campaignProbes);
    assert.deepEqual(probes, { tabs: 5, touches: ['nav-toggle', 'nav-hide', 'sound-toggle', 'sound-toggle', 'open-progress'] });
    assert.deepEqual(problems, []);
    return { width, forcedColors, sizes, ...probes };
  } finally { await page.close(); }
}

(async () => {
  const { server, origin } = await serve();
  let browser;
  try {
    browser = await playwright[engine].launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      args: engine === 'chromium' ? ['--disable-dev-shm-usage'] : [] });
    const cases = [];
    for (const width of [264, 320]) for (const forcedColors of ['none', 'active']) {
      const result = await exercise(browser, origin, width, forcedColors);
      cases.push(result);
    }
    console.log(JSON.stringify({ engine, version: browser.version(), source: process.env.QA_STATIC_DIR ? 'build' : 'source', cases }));
  } finally {
    try { await browser?.close(); } finally { await new Promise(done => server.close(done)); }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
