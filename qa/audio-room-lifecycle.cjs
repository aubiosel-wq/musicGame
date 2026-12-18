// Optional Playwright fixture. QA_ENGINE=webkit; BROWSER_EXECUTABLE=<Chromium binary>.
// With QA_STATIC_DIR=<fresh dist>, test the production output rather than server.mjs.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { resolve, extname, sep } = require('node:path');
const playwright = require('playwright');

const repo = resolve(__dirname, '..');
const engine = process.env.QA_ENGINE || 'chromium';
const port = Number(process.env.QA_PORT || 4496);
const origin = 'http://127.0.0.1:' + port;
const rooms = [
  ['tempo-trajectory', '#tempo-start'],
  ['functional-keyboard', '[data-play=reference]'],
];
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

async function serve() {
  if (!process.env.QA_STATIC_DIR) {
    const child = spawn(process.execPath, ['server.mjs', '--port', String(port)], { cwd: repo });
    await Promise.race([once(child.stdout, 'data'), once(child, 'exit').then(() => { throw Error('Server failed to start'); })]);
    return () => child.kill();
  }
  const root = resolve(process.env.QA_STATIC_DIR);
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' };
  const server = createServer(async (request, response) => {
    try {
      const path = resolve(root, '.' + decodeURIComponent(new URL(request.url, origin).pathname));
      if (!path.startsWith(root + sep)) return response.writeHead(404).end();
      const data = await readFile(path);
      response.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream' }).end(data);
    } catch { response.writeHead(404).end(); }
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return () => server.close();
}

function instrument({ room, pending }) {
  const start = OscillatorNode.prototype.start, stop = OscillatorNode.prototype.stop;
  let starts = 0, roomFrames = 0;
  const outstanding = new Map(), rafs = new Set();
  OscillatorNode.prototype.start = function (...args) {
    const result = start.apply(this, args);
    outstanding.set(this, Infinity);
    this.addEventListener('ended', () => outstanding.delete(this), { once: true });
    starts++;
    return result;
  };
  OscillatorNode.prototype.stop = function (...args) {
    const result = stop.apply(this, args);
    if (outstanding.has(this)) outstanding.set(this, args[0] || this.context.currentTime);
    return result;
  };
  const schedule = window.requestAnimationFrame.bind(window), cancel = window.cancelAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) => {
    if (!new Error().stack?.includes('/src/' + room + '-game.js')) return schedule(callback);
    const id = schedule((time) => {
      rafs.delete(id);
      roomFrames++;
      callback(time);
    });
    rafs.add(id);
    return id;
  };
  window.cancelAnimationFrame = (id) => { rafs.delete(id); cancel(id); };
  window.lifecycleProbe = () => ({
    documentId: performance.timeOrigin,
    starts, roomFrames, raf: rafs.size,
    scheduled: [...outstanding].filter(([node, end]) => end > node.context.currentTime + .01).length,
  });
  if (!pending) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  const wrapper = new Proxy(Audio, {
    construct(target, args, targetType) {
      const context = Reflect.construct(target, args, targetType);
      const resume = context.resume.bind(context);
      Object.defineProperties(context, {
        state: { value: 'suspended', configurable: true },
        resume: { configurable: true, value() {
          const running = resume();
          return new Promise((done, fail) => {
            window.releaseStartingAudio = () => {
              delete context.state;
              delete context.resume;
              running.then(done, fail);
            };
          });
        } },
      });
      return context;
    },
  });
  if (window.AudioContext) window.AudioContext = wrapper;
  else window.webkitAudioContext = wrapper;
}

async function pageFor(browser, room, width, pending = false) {
  const page = await browser.newPage({ viewport: { width, height: width === 320 ? 560 : 654 }, hasTouch: true });
  const errors = [], external = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => { if (new URL(request.url()).origin !== origin) external.push(request.url()); });
  await page.addInitScript(instrument, { room, pending });
  return { page, errors, external };
}

async function play(page, selector) {
  await page.locator(selector).tap();
  await page.waitForFunction(() => lifecycleProbe().scheduled > 0 && lifecycleProbe().raf > 0, null, { polling: 25, timeout: 6000 });
}

async function normalLifecycle(browser, room, selector, width) {
  const { page, errors, external } = await pageFor(browser, room, width);
  const url = origin + '/' + room + '.html';
  const next = origin + '/' + rooms.find(([other]) => other !== room)[0] + '.html';
  try {
    await page.goto(url);
    await play(page, selector);
    const foreground = await page.evaluate(() => lifecycleProbe());
    const hidden = await page.evaluate(() => {
      // Headless tabs don't consistently become hidden when another tab is selected.
      Object.defineProperties(document, {
        hidden: { configurable: true, value: true },
        visibilityState: { configurable: true, value: 'hidden' },
      });
      document.dispatchEvent(new Event('visibilitychange'));
      return lifecycleProbe();
    });
    await pause(120);
    const stillHidden = await page.evaluate(() => {
      const result = lifecycleProbe();
      delete document.hidden;
      delete document.visibilityState;
      document.dispatchEvent(new Event('visibilitychange'));
      return result;
    });
    assert.equal(hidden.scheduled, 0, room + ': synthetic hide must stop scheduled audio');
    assert.equal(hidden.raf, 0);
    assert.equal(stillHidden.roomFrames, hidden.roomFrames);
    assert.equal(stillHidden.starts, foreground.starts);
    const visible = await page.evaluate(() => lifecycleProbe());
    assert.equal(visible.scheduled, 0, room + ': showing the page must not auto-start playback');
    await play(page, selector);
    await page.evaluate((next) => {
      const key = 'qa-audio-lifecycle-pagehide';
      sessionStorage.removeItem(key);
      // Register after the room, so we record the real browser event after cleanup.
      window.addEventListener('pagehide', (event) => {
        if (!event.isTrusted) return;
        sessionStorage.setItem(key, JSON.stringify({ ...lifecycleProbe(), persisted: event.persisted }));
      }, { once: true });
      const link = document.createElement('a');
      link.id = 'qa-next-audio-room';
      link.href = next;
      link.textContent = 'Next audio room';
      link.style.cssText = 'position:fixed;top:10px;left:10px;z-index:20000;padding:12px;background:white;color:black';
      document.body.append(link);
    }, next);
    await Promise.all([page.waitForURL(next, { timeout: 8000 }), page.locator('#qa-next-audio-room').click({ timeout: 7500 })]);
    await Promise.all([page.waitForURL(url, { timeout: 8000 }), page.evaluate(() => history.back())]);
    await page.locator(selector).waitFor();
    const { exit, back } = await page.evaluate(() => ({
      exit: JSON.parse(sessionStorage.getItem('qa-audio-lifecycle-pagehide')),
      back: lifecycleProbe(),
    }));
    assert.ok(exit, room + ': expected a real pagehide event');
    assert.equal(exit.scheduled, 0);
    assert.equal(exit.raf, 0);
    assert.equal(back.scheduled, 0, room + ': back navigation must remain silent');
    await play(page, selector);
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    return { room, width, hide: 'synthetic', pagehide: 'trusted', restoredSameDocument: back.documentId === exit.documentId, persistedOnExit: exit.persisted };
  } finally { await page.close(); }
}

async function pendingLifecycle(browser, room, selector) {
  const { page, errors, external } = await pageFor(browser, room, 390, true);
  try {
    await page.goto(origin + '/' + room + '.html');
    await page.locator(selector).tap();
    await page.waitForFunction(() => typeof window.releaseStartingAudio === 'function', null, { polling: 25, timeout: 6000 });
    const starts = await page.evaluate(async () => {
      const count = lifecycleProbe().starts;
      // Exercise persisted-event handlers separately from actual Back navigation.
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
      window.releaseStartingAudio();
      await new Promise((done) => setTimeout(done, 100));
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
      return [count, lifecycleProbe().starts];
    });
    assert.deepEqual(starts, [0, 0], room + ': suspended audio must not start after pagehide');
    await play(page, selector);
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    return { room, pendingStartCancelled: true, persistedEvents: 'synthetic' };
  } finally { await page.close(); }
}

(async () => {
  const stopServer = await serve();
  let browser;
  try {
    assert.ok(['chromium', 'webkit'].includes(engine), 'QA_ENGINE must be chromium or webkit');
    browser = await playwright[engine].launch({
      executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      ...(engine === 'chromium' ? { args: ['--disable-dev-shm-usage'], ignoreDefaultArgs: ['--disable-back-forward-cache'] } : {}),
    });
    const results = [];
    for (const width of [320, 390]) for (const [room, selector] of rooms) {
      results.push(await normalLifecycle(browser, room, selector, width));
    }
    for (const [room, selector] of rooms) results.push(await pendingLifecycle(browser, room, selector));
    console.log(JSON.stringify({ engine, version: browser.version(), static: Boolean(process.env.QA_STATIC_DIR), results }));
  } finally {
    await browser?.close();
    stopServer();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
