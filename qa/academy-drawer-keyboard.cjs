'use strict';
// Sequential native keyboard evidence at narrow desktop-engine viewports.
// This is not a mobile OS, screen-reader or motor-accessibility evaluation.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { createServer: netServer } = require('node:net');
const { createServer: httpServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const { pathToFileURL } = require('node:url');
const playwright = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
const root = resolve(process.env.QA_APP_ROOT || resolve(__dirname, '..'));
// Baseline reports historical focus reachability; early WPE reduced-motion
// transform problems are preserved separately, not certified by this mode.
const baseline = process.env.QA_DRAWER_BASELINE === '1';
const staticDir = process.env.QA_STATIC_DIR && resolve(process.env.QA_STATIC_DIR);
const opener = '[data-action="nav-toggle"]';
const close = '#sidebar .drawer-close';
const jump = '#sidebar button[data-action="nav-jump-studies"]';
const atlas = '#sidebar a[href="./learning-atlas.html"]';
const hall = '#sidebar a[href="./concert-hall.html"]';
const common = new Map([['./portable-save.html', 'localSave'], ['./assets/third-party-audio.html', 'audioCredits'], ['#rhythm', 'rhythm']]);

function sparePort() {
  return new Promise((ok, fail) => {
    const server = netServer().once('error', fail).listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(error => error ? fail(error) : ok(port));
    });
  });
}

async function serveBuild(port) {
  const type = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png' };
  const server = httpServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
      const file = resolve(staticDir, path === '/' ? 'index.html' : '.' + path);
      if (req.method !== 'GET' || !file.startsWith(staticDir + sep)) return res.writeHead(404).end();
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': type[extname(file)] || 'application/octet-stream' }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok, fail) => server.once('error', fail).listen(port, '127.0.0.1', ok));
  return () => new Promise((ok, fail) => server.close(error => error ? fail(error) : ok()));
}

async function serveApp(port, host) {
  const server = spawn(process.execPath, ['server.mjs', '--port', String(port)], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  let serverError, banner = '', stderr = '';
  server.on('error', error => { serverError = error; });
  server.stdout.on('data', chunk => { banner = (banner + chunk).slice(-1024); });
  server.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-2048); });
  const stop = async () => {
    if (server.exitCode === null && server.signalCode === null && server.pid) {
      const stopped = once(server, 'exit');
      server.kill();
      await stopped;
    }
  };
  try {
    for (let i = 0; !banner.split('\n').includes('Overtone is ready at ' + host); i++) {
      if (serverError) throw serverError;
      assert.ok(i < 100 && server.exitCode === null, 'app did not announce its own port: ' + stderr);
      await new Promise(ok => setTimeout(ok, 40));
    }
  } catch (error) { await stop(); throw error; }
  return stop;
}

function observe() {
  const probe = window.drawerKeyboardProbe = { contexts: 0, starts: 0, hashChanges: 0, keys: [] };
  for (const ctor of ['AudioContext', 'webkitAudioContext']) {
    const Native = window[ctor];
    if (Native) window[ctor] = class extends Native {
      constructor(...args) { super(...args); probe.contexts++; }
    };
  }
  for (const name of ['AudioScheduledSourceNode', 'AudioBufferSourceNode', 'OscillatorNode', 'ConstantSourceNode']) {
    const proto = window[name]?.prototype;
    if (!proto || !Object.hasOwn(proto, 'start')) continue;
    const start = proto.start;
    proto.start = function (...args) { probe.starts++; return start.apply(this, args); };
  }
  addEventListener('hashchange', () => { probe.hashChanges++; });
  addEventListener('keydown', e => { probe.keys.push([e.key, e.isTrusted]); }, true);
}

async function checkFocus(page, expected) {
  if (baseline) {
    assert.ok(await page.evaluate(selector => document.activeElement.matches(selector), expected),
      'historical keyboard reachability failed: ' + expected);
    return;
  }
  const inspect = selector => {
    const n = document.activeElement;
    const box = n.getBoundingClientRect();
    const css = getComputedStyle(n);
    const centre = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    const clip = n.closest('.navigation')?.getBoundingClientRect();
    const inClip = !clip || (box.left >= clip.left - 1 && box.right <= clip.right + 1 &&
      box.top >= clip.top - 1 && box.bottom <= clip.bottom + 1);
    return {
      match: n.matches(selector), selector: n.getAttribute('href') || n.dataset.action || n.tagName,
      keyboard: n.matches(':focus-visible'), width: parseFloat(css.outlineWidth),
      style: css.outlineStyle, color: css.outlineColor, visible: !!centre && n.contains(centre) && css.visibility === 'visible' && inClip,
      bounds: [box.x, box.y, box.width, box.height], hit: centre?.className ?? null,
    };
  };
  const until = Date.now() + 550;
  let actual;
  do {
    actual = await page.evaluate(inspect, expected);
    if (actual.visible || !actual.match) break;
    await new Promise(ok => setTimeout(ok, 25));
  } while (Date.now() < until);
  assert.ok(actual.match && actual.keyboard && actual.visible && actual.width >= 2 && actual.style === 'solid' &&
    !['transparent', 'rgba(0, 0, 0, 0)'].includes(actual.color),
    `Active control should be visible, with a keyboard outline: ${expected}: ${JSON.stringify(actual)}`);
}

async function checkDrawer(page, state) {
  assert.deepEqual(await page.evaluate(openerSelector => {
    const sidebar = document.querySelector('#sidebar');
    return {
      open: sidebar.getAttribute('role') === 'dialog' && sidebar.getAttribute('aria-modal') === 'true',
      expanded: document.querySelector(openerSelector).getAttribute('aria-expanded'),
      sidebarInert: sidebar.inert,
      behind: ['.skip-link', '#topbar', '#academy-save-status', '#main-view'].map(x => document.querySelector(x).inert),
    };
  }, opener), { open: state, expanded: String(state), sidebarInert: !state, behind: [state, state, state, state] });
}

async function exercise(browser, url, studyHrefs, width) {
  const page = await browser.newPage({ viewport: { width, height: 568 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const errors = [], navigations = [], requests = [], sent = [];
  page.setDefaultTimeout(5500);
  page.on('pageerror', error => errors.push(error.message));
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) navigations.push(frame.url()); });
  page.on('response', response => { if (response.status() >= 400) errors.push(response.status() + ' ' + response.url()); });
  page.on('request', req => { if (!req.url().startsWith(url) || req.method() !== 'GET') requests.push(req.url()); });
  await page.addInitScript(observe);
  const press = async key => {
    sent.push(key === 'Shift+Tab' ? 'Tab' : key === 'Space' ? ' ' : key);
    await page.keyboard.press(key);
  };
  const open = async () => {
    await checkFocus(page, opener);
    await press('Enter');
    await checkDrawer(page, true);
    await checkFocus(page, close);
    if (!baseline) assert.equal(await page.locator('#sidebar .navigation').evaluate(n => n.scrollTop), 0,
      'every reopen must restore the early navigation groups');
  };
  try {
    assert.equal((await page.goto(url)).status(), 200);
    await page.locator(opener).waitFor();
    const initialHistory = await page.evaluate(() => history.length);
    await checkDrawer(page, false);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth), true);
    await press('Tab');
    await checkFocus(page, '.skip-link');
    await press('Tab');
    await open();
    assert.deepEqual(await page.locator('#sidebar .study-group a').evaluateAll(nodes => nodes.map(n => n.getAttribute('href'))), studyHrefs);
    assert.deepEqual(await page.locator('#sidebar a[href]').evaluateAll((nodes, hrefs) => {
      const studies = new Set(hrefs);
      return nodes.map(n => n.getAttribute('href')).filter(href => studies.has(href));
    }, studyHrefs), studyHrefs, 'each room must appear once in the drawer, in manifest order');
    assert.ok(await page.evaluate(() => ![...document.querySelectorAll('#sidebar a, #sidebar button')].some(n => n.tabIndex > 0)),
      'keyboard order must not depend on positive tabindex');

    const counts = {}, visited = [];
    for (let tab = 1; tab <= (baseline ? studyHrefs.length + 15 : 12); tab++) {
      await press('Tab');
      const next = await page.evaluate(() => {
        const n = document.activeElement;
        return { inside: !!n.closest('#sidebar'), href: n.getAttribute('href'), action: n.dataset.action };
      });
      assert.ok(next.inside, `${width}px keyboard focus leaked after ${tab} Tabs`);
      assert.equal(page.url(), url, 'Tab must not navigate');
      visited.push(next.href ?? next.action);
      const target = common.get(next.href);
      if (!target) continue;
      assert.ok(!Object.hasOwn(counts, target), `duplicate focus on ${target}`);
      counts[target] = tab;
      await checkFocus(page, `#sidebar a[href="${next.href}"]`);
      if (Object.keys(counts).length === common.size) break;
    }
    assert.equal(Object.keys(counts).length, common.size, `${width}px missing controls: ${JSON.stringify(counts)}`);
    if (!baseline) {
      assert.deepEqual(counts, { localSave: 7, audioCredits: 8, rhythm: 9 });
      assert.deepEqual(visited.slice(1, 8), ['nav-find-studies', '#campaign', '#graduate', 'nav-jump-studies', '#studio', './portable-save.html', './assets/third-party-audio.html']);
      assert.equal(await page.getByRole('button', { name: 'Jump to 3D Field Studies', exact: true }).count(), 1);
    }

    await press('Escape');
    await checkDrawer(page, false);
    await checkFocus(page, opener);
    if (!baseline) {
      for (const key of ['Enter', 'Space']) {
        await open();
        // Verify both edges of the modal loop using actual keyboard events.
        await press('Shift+Tab');
        await checkFocus(page, '#sidebar [data-action="open-help"]');
        await press('Tab');
        await checkFocus(page, close);
        for (let i = 0; i < 5; i++) await press('Tab');
        await checkFocus(page, jump);
        await press(key);
        await checkDrawer(page, true);
        await checkFocus(page, atlas);
        assert.ok(await page.locator('#sidebar .navigation').evaluate(n => n.scrollTop > 0), 'jump must expose the scrolled-to catalogue');
        assert.equal(page.url(), url, 'jump must focus, not navigate');
        await press('Tab');
        await checkFocus(page, hall);
        assert.equal(page.url(), url, 'moving to the Hall anchor must not navigate');
        await press('Escape');
        await checkDrawer(page, false);
        await checkFocus(page, opener);
      }
      await open();
      await press('Escape');
      await checkFocus(page, opener);
    }
    const probe = await page.evaluate(() => window.drawerKeyboardProbe);
    assert.deepEqual(probe.keys.filter(([key]) => key !== 'Shift'), sent.map(key => [key, true]), 'all exercised keys must be trusted native events');
    assert.deepEqual([probe.contexts, probe.starts, probe.hashChanges], [0, 0, 0], 'navigation focus must remain silent and not change hash');
    assert.deepEqual(navigations, [url], 'focus traversal and shortcuts must not change the current page');
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
    assert.equal(page.context().pages().length, 1, 'focus shortcuts must not create another window');
    assert.equal(await page.evaluate(() => history.length), initialHistory, 'focus shortcuts must not append history');

    const entered = [];
    if (!baseline) for (const [destination, path] of [[atlas, 'learning-atlas.html'], [hall, 'concert-hall.html']]) {
      // Separate from the no-navigation proof above: Enter on the actual anchor
      // must still take the player into that room, not only highlight its name.
      assert.equal((await page.goto(url)).status(), 200);
      await page.locator(opener).waitFor();
      await press('Tab');
      await press('Tab');
      await open();
      for (let i = 0; i < 5; i++) await press('Tab');
      await checkFocus(page, jump);
      await press('Enter');
      if (destination === hall) await press('Tab');
      await checkFocus(page, destination);
      await Promise.all([page.waitForURL(url + path), press('Enter')]);
      await page.locator('main:visible').first().waitFor();
      assert.equal(new URL(page.url()).pathname, '/' + path);
      entered.push(path);
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
    return { width, height: 568, from: 'focused Close', counts, roomAnchors: studyHrefs.length,
      fieldJump: baseline ? [] : ['Enter', 'Space'], entered };
  } finally { await page.close(); }
}

(async () => {
  assert.ok(['chromium', 'webkit'].includes(engine), 'unsupported app browser');
  const { FIELD_STUDIES } = await import(pathToFileURL(resolve(root, 'src/field-studies.js')).href);
  const studyHrefs = FIELD_STUDIES.map(study => './' + study.file);
  assert.deepEqual(studyHrefs.slice(0, 2), ['./learning-atlas.html', './concert-hall.html']);
  const port = Number(process.env.QA_PORT || await sparePort());
  assert.ok(Number.isInteger(port) && port >= 1025 && port <= 65535);
  const host = 'http://127.0.0.1:' + port;
  const stop = staticDir ? await serveBuild(port) : await serveApp(port, host);
  let browser;
  try {
    browser = await playwright[engine].launch({
      executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      ...(engine === 'chromium' ? { args: ['--no-sandbox'] } : {}),
    });
    const results = [];
    for (const width of [320, 390]) results.push(await exercise(browser, host + '/', studyHrefs, width));
    console.log(JSON.stringify({ engine, version: browser.version(), baseline, built: !!staticDir, results }));
  } finally {
    try { await browser?.close(); } finally { await stop(); }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
