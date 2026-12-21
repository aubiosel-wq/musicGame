'use strict';

// Native trusted inputs and actual AudioContext lifecycle. Musical expectations
// are literal fixture data, not derived from the answer key in the model.
const A = require('node:assert/strict');
const { realpath, readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { once } = require('node:events');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
const type = { chromium, webkit }[engine];
A.ok(type, 'Choose Chromium or WebKit with QA_BROWSER');
const port = Number(process.env.QA_PORT || 0);
A.ok(Number.isInteger(port) && port >= 0 && port <= 65535);
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const repository = path.resolve(__dirname, '..');

async function host() {
  const tree = await realpath(process.env.QA_STATIC_DIR || repository);
  const server = createServer(async (request, response) => {
    if (request.method !== 'GET') return response.writeHead(405).end();
    try {
      const name = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
      if (name === '/favicon.ico') return response.writeHead(204).end();
      const resolved = await realpath(path.resolve(tree, '.' + name));
      if (!resolved.startsWith(tree + path.sep)) return response.writeHead(404).end();
      const body = await readFile(resolved);
      response.writeHead(200, { 'Content-Type': mime[path.extname(resolved)] || 'application/octet-stream',
        'Cache-Control': 'no-store' }).end(body);
    } catch { response.writeHead(404).end(); }
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return { server, origin: 'http://127.0.0.1:' + server.address().port, tree };
}

async function room(browser, origin, { noCanvas = false, observations }) {
  const context = await browser.newContext({ viewport: { width: 320, height: 735 },
    reducedMotion: 'reduce', hasTouch: !noCanvas, serviceWorkers: 'block' });
  const p = await context.newPage();
  p.setDefaultTimeout(9000);
  p.on('pageerror', e => observations.errors.push(e.message));
  p.on('response', r => { if (r.status() >= 400) observations.http.push(r.url()); });
  p.on('request', r => { if (!r.url().startsWith(origin + '/')) observations.external.push(r.url()); });
  await context.route('**/*', r => {
    if (!r.request().url().startsWith(origin + '/')) return r.abort();
    return r.continue();
  });
  await p.addInitScript(disable => {
    if (disable) HTMLCanvasElement.prototype.getContext = () => null;
    const probe = window.__sentenceQA = { touches: [], keys: [], starts: [], stops: [], ends: [] };
    const target = e => e.target?.closest('[id]')?.id;
    document.addEventListener('pointerdown', e => {
      if (e.isTrusted && e.pointerType === 'touch') probe.touches.push(target(e));
    }, true);
    document.addEventListener('keydown', e => {
      if (e.isTrusted) probe.keys.push([e.key, target(e)]);
    }, true);
    const p = window.AudioBufferSourceNode?.prototype;
    if (!p) return;
    const start = p.start, stop = p.stop;
    let id = 0;
    const keys = new WeakMap();
    p.start = function(...args) {
      const key = ++id;
      keys.set(this, key);
      probe.clock = () => this.context.currentTime;
      this.addEventListener('ended', () => probe.ends.push([key, this.context.currentTime]), { once: true });
      const answer = start.apply(this, args);
      probe.starts.push([key, this.context.currentTime, args[0] ?? 0, this.buffer?.duration ?? 0]);
      return answer;
    };
    p.stop = function(...args) {
      const result = stop.apply(this, args);
      probe.stops.push([keys.get(this) ?? null, this.context.currentTime, args[0] ?? 0]);
      return result;
    };
  }, noCanvas);
  const response = await p.goto(origin + '/sentence-fragmentation.html');
  A.equal(response?.status(), 200);
  return { p, context };
}

const q = (p, id) => p.locator('#sf-' + id);
const press = (p, id) => q(p, id).press('Enter');
const layout = async p => {
  const sizes = await p.evaluate(() => [innerWidth, document.documentElement.scrollWidth]);
  A.equal(sizes[0], sizes[1], '320px page must not overflow');
};

const pieces = p => q(p, 'timeline').locator('[data-bar="5"],[data-bar="6"]').evaluateAll(nodes =>
  nodes.map(el => [Number(el.dataset.bar), el.dataset.piece ?? '']));
const state = p => q(p, 'result').getAttribute('data-state');
const audioState = p => q(p, 'audio').getAttribute('data-state');

async function waitAudio(p, value, timeout = 26000) {
  await p.waitForFunction(state => document.getElementById('sf-audio')?.dataset.state === state,
    value, { timeout });
}

async function touchTarget(p, number) {
  const canvas = q(p, 'canvas'), slot = q(p, 'slot-' + number);
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  const hit = await slot.evaluate(node => [Number(node.dataset.x), Number(node.dataset.y)]);
  A.ok(box?.width >= 220 && box.height >= 130, JSON.stringify(box));
  A.ok(hit.every(x => Number.isFinite(x) && x > .02 && x < .98), JSON.stringify(hit));
  const touchCount = await p.evaluate(() => __sentenceQA.touches.filter(x => x === 'sf-canvas').length);
  const before = await pieces(p);
  const priorGrade = await state(p);
  await canvas.tap({position: {x: box.width * hit[0], y: box.height * hit[1]}});
  A.equal(await p.evaluate(() => __sentenceQA.touches.filter(x => x === 'sf-canvas').length), touchCount + 1,
    'expected a real trusted canvas touch');
  A.equal(await slot.getAttribute('aria-pressed'), 'true');
  A.deepEqual(await pieces(p), before, 'canvas preselection must not place a fragment');
  A.equal(await state(p), priorGrade, 'canvas preselection must not grade');
}

async function place(p, number, choice, viaTouch = false) {
  if (viaTouch) await touchTarget(p, number);
  else await press(p, 'slot-' + number);
  const before = await pieces(p);
  await q(p, 'span').selectOption('split');
  await q(p, 'piece').selectOption(choice);
  A.deepEqual(await pieces(p), before, 'piece nomination must not place it');
  await press(p, 'assign');
  A.equal((await pieces(p))[number - 1]?.[1], choice,
    'explicit placement must write the nominated piece into the selected bar');
}

async function check(p, expected) {
  await press(p, 'check');
  A.equal(await state(p), expected, (await q(p, 'result').innerText()) + ' ' + JSON.stringify(await pieces(p)));
}

async function trustedAudio(p, priorGrade) {
  const before = await p.evaluate(() => __sentenceQA.starts.length);
  await press(p, 'draft');
  await waitAudio(p, 'playing');
  await p.waitForFunction(n => __sentenceQA.starts.length > n, before);
  const started = await p.evaluate(() => __sentenceQA.starts.at(-1));
  A.ok(started[3] > 5, JSON.stringify(started)); // no disguised click-test buffer
  // Wait for the real audio clock to cross the scheduled start; WPE need
  // not dispatch a native ended for a canceled pre-start source.
  await p.waitForFunction(start => __sentenceQA.clock() >= start + .035, started[2]);
  await press(p, 'stop');
  await waitAudio(p, 'stopped');
  await p.waitForFunction(key => __sentenceQA.stops.some(x => x[0] === key), started[0]);
  const stopTime=await p.evaluate(key=>__sentenceQA.stops.find(x=>x[0]===key)[1],started[0]);
  await p.waitForFunction(t=>__sentenceQA.clock() >= t+.12,stopTime);
  const interruptedNativeEnded=await p.evaluate(key=>__sentenceQA.ends.some(x=>x[0]===key),started[0]);
  A.equal(await audioState(p), 'stopped');
  A.equal(await state(p), priorGrade, 'listen completion is separate from grading');

  await press(p, 'reference');
  await waitAudio(p, 'playing');
  await p.waitForFunction(n => __sentenceQA.starts.length > n + 1, before);
  A.notEqual(await audioState(p), 'complete');
  await waitAudio(p, 'complete');
  const observed = await p.evaluate(() => {
    const s = __sentenceQA.starts.at(-1);
    return { start: s, end: __sentenceQA.ends.find(x => x[0] === s[0]),
      explicitStop: __sentenceQA.stops.some(x => x[0] === s[0] && x[2] <= x[1]) };
  });
  A.ok(observed.end, JSON.stringify(observed));
  A.equal(observed.explicitStop, false, JSON.stringify(observed));
  A.ok(observed.end[1] + 0.05 >= Math.max(observed.start[1], observed.start[2]) + observed.start[3],
    'natural completion claimed before the authored buffer elapsed: ' + JSON.stringify(observed));
  A.equal(await state(p), priorGrade, 'audition must not write lesson grade');
  return { interruptedNotCompleted: true, interruptedNativeEnded, nativeNaturalCompletion: true,
    bufferSeconds: observed.start[3] };
}

async function whole(p) {
  const before = await pieces(p);
  await q(p, 'span').selectOption('whole');
  A.ok(await q(p, 'piece').isDisabled(), 'whole mode cannot nominally offer a one-bar piece');
  A.deepEqual(await pieces(p), before, 'nominating a whole must not write it');
  await press(p, 'assign');
  A.equal(await q(p, 'main').getAttribute('data-span'), 'whole');
  A.deepEqual(await pieces(p), [[5,'whole'],[6,'whole']]);
  A.deepEqual(await q(p, 'timeline').locator('[data-bar="5"],[data-bar="6"]').evaluateAll(nodes=>nodes.map(x=>x.dataset.length)), ['2','0']);
}

async function guide(browser, origin, observations) {
  const { p, context } = await room(browser, origin, { observations });
  try {
    await q(p, 'canvas').waitFor({state:'visible'});
    await q(p, 'slot-1').waitFor({state:'visible'});
    await layout(p);
    A.ok(await q(p, 'fallback').isHidden());
    A.equal(await q(p, 'main').getAttribute('data-case'), 'guide');
    A.deepEqual(await pieces(p), [[5,''],[6,'']]);
    await check(p, 'incomplete');

    // Filling both bars independently is still wrong when neither is derived.
    await place(p, 2, 'foil', true);
    await place(p, 1, 'foil', true);
    await check(p, 'revise');
    const transport = await trustedAudio(p, 'revise');
    await whole(p);
    await check(p, 'revise'); // one 2-bar replay is not two fragments

    await place(p, 1, 'head', true);
    await place(p, 2, 'head', true);
    await check(p, 'pass');
    A.deepEqual(await pieces(p), [[5,'head'],[6,'head']]);
    A.equal(await q(p, 'main').getAttribute('data-span'), 'split');

    await press(p, 'transfer');
    A.equal(await q(p, 'main').getAttribute('data-case'), 'transfer');
    A.notEqual(await state(p), 'pass', 'guide passage cannot award transfer');
    A.deepEqual(await pieces(p), [[5,''],[6,'']]);
    await press(p, 'guide');
    A.deepEqual(await pieces(p), [[5,'head'],[6,'head']]);
    await check(p, 'pass');
    const taps = await p.evaluate(() => __sentenceQA.touches.filter(x => x === 'sf-canvas').length);
    A.equal(taps, 4);
    await layout(p);
    return { trustedCanvasTaps: taps, sameCountRejected: true, wholeRejected: true,
      draftIsolation: true, ...transport };
  } finally { await context.close(); }
}

async function fallback(browser, origin, observations) {
  const { p, context } = await room(browser, origin, { noCanvas: true, observations });
  try {
    await q(p, 'fallback').waitFor({state:'visible'});
    A.ok(await q(p, 'canvas').isHidden());
    await layout(p);
    await q(p, 'guide').focus();
    await p.keyboard.press('Tab');
    A.equal(await p.evaluate(() => document.activeElement?.id), 'sf-transfer');
    await p.keyboard.press('Enter');
    A.equal(await q(p, 'main').getAttribute('data-case'), 'transfer');
    await check(p, 'incomplete');
    const score = q(p, 'score');
    await score.locator('summary').press('Enter');
    A.equal(await score.getAttribute('open'), '');
    A.match(await q(p, 'note-list').locator('li').first().innerText(), /F4.*A4.*C4/);

    // Transfer requires the later source fragment, not the guide's head; the
    // same count and both correct 1-bar spans are insufficient to pass.
    await place(p, 1, 'head');
    await place(p, 2, 'head');
    await check(p, 'revise');
    await place(p, 1, 'tail');
    await place(p, 2, 'tail');
    await check(p, 'pass');
    A.deepEqual(await pieces(p), [[5,'tail'],[6,'tail']]);
    const keys = await p.evaluate(() => __sentenceQA.keys.filter(x=>x[0]==='Enter').map(x=>x[1]));
    for (const id of ['sf-transfer','sf-slot-1','sf-slot-2','sf-assign','sf-check'])
      A.ok(keys.includes(id), 'Missing native Enter gesture on '+id);
    A.equal(await p.evaluate(() => __sentenceQA.starts.length), 0, 'native text/scale controls should not auto-audition');
    return { trustedKeyboardSelectionPlacementGrading:true, guideAnswerRejected:true,
      transferPass: true, noCanvas: true };
  } finally { await context.close(); }
}

(async () => {
  const local = await host();
  let browser;
  const observations = { errors: [], http: [], external: [] };
  try {
    browser = await type.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      ...(engine === 'chromium' ? {args:['--disable-dev-shm-usage']} : {}) });
    const touch = await guide(browser, local.origin, observations);
    const keyboard = await fallback(browser, local.origin, observations);
    A.deepEqual(observations, {errors: [], http: [], external: []});
    console.log(JSON.stringify({engine, version: browser.version(), viewport: 320,
      source:process.env.QA_STATIC_DIR?'build':'source', touch, keyboard, observations}));
  } finally {
    await browser?.close();
    await new Promise(resolve=>local.server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
