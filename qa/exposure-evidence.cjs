'use strict';

// Independent browser witness. The rails below are authored here, not
// obtained from the product's model, DOM answer state, or rubric.
const A = require('node:assert/strict');
const F = require('node:fs/promises');
const P = require('node:path');
const { createServer } = require('node:http');
const { createHash } = require('node:crypto');
const PW = require('playwright');

const engine = process.env.QA_BROWSER || process.env.QA_ENGINE || 'chromium';
const PATH = '/soundcheck-observatory.html';
const mount = '[data-exposure-evidence]';
const opener = '[data-open-exposure-evidence]';
const optional = ['/src/exposure-evidence-model.js', '/src/exposure-evidence-view.js', '/src/exposure-evidence.css'].sort();
const fields = ['a', 'b', 'relation', 'unknown'];
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.json': 'application/json',
  '.woff2': 'font/woff2', '.wav': 'audio/wav', '.mp3': 'audio/mpeg',
};
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const clean = Object.fromEntries(fields.map(k => [k, '']));
const fixtures = {
  guide: { a: [4, 4, 0, 0], b: [4, 4, 4, 0] },
  transfer: { a: [4, 4, 0, 0, 0], b: [2, 2, 2, 2, null] },
};

async function serve() {
  const root = await F.realpath(process.env.QA_STATIC_DIR || process.env.QA_APP_ROOT || P.resolve(__dirname, '..'));
  const sha = Object.fromEntries(await Promise.all([PATH, ...optional].map(async path =>
    [path, digest(await F.readFile(P.join(root, path)))])));
  const raw = process.env.QA_PORT || '0';
  A.match(raw, /^\d{1,5}$/);
  const port = Number(raw);
  A.ok(port <= 65535);
  const server = createServer(async (req, res) => {
    try {
      if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
      const path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (path === '/favicon.ico') return res.writeHead(204).end();
      if (path !== PATH && path !== '/styles.css' && !/^\/(?:src|assets)\//.test(path)) return res.writeHead(404).end();
      const file = await F.realpath(P.resolve(root, '.' + path));
      const type = mime[P.extname(file)];
      if (!file.startsWith(root + P.sep) || !type) return res.writeHead(404).end();
      const data = await F.readFile(file);
      return res.writeHead(200, { 'Content-Type': type, 'Content-Length': data.length, 'Cache-Control': 'no-store' })
        .end(req.method === 'HEAD' ? undefined : data);
    } catch {
      if (!res.headersSent) res.writeHead(404);
      res.end();
    }
  });
  await new Promise((yes, no) => server.once('error', no).listen(port, '127.0.0.1', yes));
  return { server, origin: 'http://127.0.0.1:' + server.address().port, sha };
}

function instrument({ noCanvas, mount, opener }) {
  const out = window.__eeTest = { effects: [], input: [], audio: [], unsupported: [] };
  if (noCanvas) HTMLCanvasElement.prototype.getContext = () => null;
  const wrap = (proto, names) => {
    for (const name of names) {
      const native = proto?.[name];
      if (typeof native !== 'function') continue;
      const wrapped = function (...args) {
        out.effects.push(name);
        return native.apply(this, args);
      };
      try {
        proto[name] = wrapped;
        if (proto[name] !== wrapped) out.unsupported.push(name);
      } catch { out.unsupported.push(name); }
    }
  };
  for (const name of ['AudioContext', 'webkitAudioContext', 'OfflineAudioContext', 'webkitOfflineAudioContext', 'Audio']) {
    if (typeof window[name] === 'function') window[name] = new Proxy(window[name], {
      construct(target, args, newTarget) {
        out.audio.push(name);
        return Reflect.construct(target, args, newTarget);
      },
    });
  }
  wrap(window.Storage?.prototype, ['setItem', 'removeItem', 'clear']);
  wrap(window.History?.prototype, ['pushState', 'replaceState']);
  wrap(window.IDBFactory?.prototype, ['open', 'deleteDatabase']);
  wrap(window.HTMLMediaElement?.prototype, ['play']);
  wrap(navigator.mediaDevices && Object.getPrototypeOf(navigator.mediaDevices), ['getUserMedia', 'getDisplayMedia', 'enumerateDevices']);
  wrap(navigator.permissions && Object.getPrototypeOf(navigator.permissions), ['query', 'request']);
  wrap(window.Navigator?.prototype, ['sendBeacon', 'getUserMedia', 'webkitGetUserMedia']);
  wrap(window.ServiceWorkerContainer?.prototype, ['register']);
  wrap(window.CacheStorage?.prototype, ['open', 'delete']);
  wrap(window.URL, ['createObjectURL']);
  for (const type of ['click', 'keydown', 'touchstart', 'pointerdown', 'input']) {
    document.addEventListener(type, e => {
      const control = e.target?.closest?.('button,input,select,summary');
      if (!control?.closest([mount, opener].join(','))) return;
      out.input.push({ type, key: e.key, name: control.name, slot: control.dataset.eeSlot,
        trusted: e.isTrusted, submit: control.hasAttribute('data-ee-submit'),
        open: control.matches(opener), pointer: e.pointerType });
    }, { capture: true, passive: true });
  }
}

const slot = (p, lane, i) => p.locator(mount + ' button[data-ee-slot="' + lane + ':' + i + '"]');
const caseButton = (p, name) => p.locator(mount + ' button[data-ee-case="' + name + '"]');
const field = (p, name) => p.locator(mount + ' [data-ee-form] [name="' + name + '"]');
const submit = p => p.locator(mount + ' button[data-ee-submit]');
const feedback = p => p.locator(mount + ' [data-ee-result]');
const activate = (target, touch) => touch ? target.tap() : target.press('Enter');
const settle = p => p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const snapshot = p => p.evaluate(() => {
  const storage = s => Object.fromEntries(Array.from({ length: s.length }, (_, n) => {
    const key = s.key(n); return [key, s.getItem(key)];
  }));
  return { audio: [...window.__eeTest.audio], effects: [...window.__eeTest.effects],
    unsupported: [...window.__eeTest.unsupported],
    local: storage(localStorage), session: storage(sessionStorage), cookie: document.cookie,
    location: location.href,
    legacy: ['sc-guide', 'sc-transfer', 'sc-bay-a', 'sc-bay-b', 'sc-trim', 'sc-records',
      'sc-brief', 'sc-status', 'sc-result', 'sc-audio'].map(id => {
      const e = document.getElementById(id);
      return [id, e?.getAttribute('aria-pressed'), e?.value ?? null, e?.textContent];
    }) };
});

async function layout(p, o) {
  await settle(p);
  const result = await p.locator(mount).evaluate(root => {
    const visible = e => !!e.getClientRects().length && getComputedStyle(e).visibility === 'visible';
    const targets = [...root.querySelectorAll('button,input,select,a[href]')].filter(visible).map(e => {
      const { x, width, height } = e.getBoundingClientRect();
      const key = e.dataset.eeSlot ?? e.dataset.eeCase ?? (e.name || e.textContent.trim());
      return { key, x, width, height };
    });
    const bounds = [...root.querySelectorAll('[data-ee-slot]')].filter(visible).map(e => {
      const r = e.getBoundingClientRect();
      return [r.left, r.right, r.top, r.bottom];
    });
    const style = [root, ...root.querySelectorAll('*')].filter(visible).map(e => {
      const s = getComputedStyle(e);
      return [s.perspective, s.transform, s.transformStyle];
    });
    return { targets, bounds, style, mode: root.dataset.eeMode, viewport: innerWidth,
      doc: document.documentElement.scrollWidth, mountOverflow: root.scrollWidth - root.clientWidth,
      examples: ['.ee-platform', '.ee-block'].map(selector => {
        const e = root.querySelector(selector), s = getComputedStyle(e), r = e.getBoundingClientRect();
        return [selector, s.display, s.visibility, s.perspective, s.transform, s.transformStyle, r.width, r.height];
      }),
      forcedColors: matchMedia('(forced-colors: active)').matches };
  });
  A.equal(result.viewport, o.width);
  A.equal(result.doc, o.width, 'Page overflows viewport ' + JSON.stringify(result.targets));
  A.ok(result.mountOverflow <= 1, 'Annex has an inner horizontal overflow of ' + result.mountOverflow);
  A.equal(result.forcedColors, !!o.forced);
  A.equal(result.mode, o.noCanvas || o.forced ? 'flat' : 'spatial');
  A.ok(result.targets.length >= 16, 'Missing visible controls: ' + JSON.stringify(result.targets));
  for (const box of result.targets)
    A.ok(box.x >= -.1 && box.x + box.width <= o.width + .35 && box.width >= 43.99 && box.height >= 43.99,
      '44px or viewport failure ' + JSON.stringify(box));
  for (let i = 0; i < result.bounds.length; i++) for (let j = i + 1; j < result.bounds.length; j++) {
    const [l, r, t, b] = result.bounds[i], [l2, r2, t2, b2] = result.bounds[j];
    A.ok(Math.min(r, r2) - Math.max(l, l2) <= .12 || Math.min(b, b2) - Math.max(t, t2) <= .12,
      'Projected target overlap ' + JSON.stringify({ i, j, bounds: result.bounds }));
  }
  if (result.mode === 'spatial') A.ok(result.style.some(([perspective, transform, transformStyle]) =>
    perspective !== 'none' || transform.startsWith('matrix3d(') || transformStyle === 'preserve-3d'),
  'Spatial scene lacks actual CSS 3D projection ' + JSON.stringify(result.examples));
  return { mode: result.mode, minTarget: Math.min(...result.targets.flatMap(x => [x.width, x.height])),
    controls: result.targets.length };
}

async function draft(p) {
  return Object.fromEntries(await Promise.all(fields.map(async name => [name, await field(p, name).inputValue()])));
}

async function browse(p, name, o) {
  const rails = fixtures[name];
  const inspection = p.locator(mount + ' [data-ee-inspection]');
  let checked = 0;
  const before = await draft(p);
  if (!o.touch) await caseButton(p, 'transfer').focus();
  for (const [lane, slots] of Object.entries(rails)) for (let i = 0; i < slots.length; i++) {
    const kind = slots[i] === null ? 'missing' : slots[i] === 0 ? 'zero' : 'known';
    const target = slot(p, lane, i);
    const label = await target.getAttribute('aria-label');
    A.ok(label, 'No accessible label for ' + lane + ':' + i);
    if (kind === 'missing') A.match(label, /未观测|缺测|缺失/);
    if (kind === 'zero') A.match(label, /为零|已证.*0|测得.*0/);
    if (kind === 'known') A.match(label, new RegExp('率\\s*' + slots[i] + '(?:\\D|$)'));
    if (o.touch) await target.tap();
    else {
      await p.keyboard.press('Tab');
      A.equal(await target.evaluate(e => e === document.activeElement), true,
        'Native focus does not follow chronological rail order: ' + lane + ':' + i);
      await p.keyboard.press('Enter');
    }
    A.equal(await target.getAttribute('aria-pressed'), 'true');
    A.equal(await inspection.getAttribute('data-ee-kind'), kind);
    const reading = await inspection.innerText();
    if (kind === 'missing') A.match(reading, /未观测|缺测|缺失/);
    if (kind === 'zero') A.match(reading, /已证|已观测|测得/);
    if (kind === 'known') A.match(reading, new RegExp('率\\s*' + slots[i] + '(?:\\D|$)'));
    A.equal(await feedback(p).getAttribute('data-ee-state'), 'idle', 'Inspection issued assessment');
    checked++;
  }
  A.deepEqual(await draft(p), before, 'Inspection wrote the learner draft');
  return checked;
}

// Home/arrow are trusted keyboard operations on the platform select; CDP
// fill/selectOption would synthesize a change without exercising that path.
async function enterField(p, name, value) {
  const control = field(p, name);
  await control.focus();
  if (name === 'a' || name === 'b') {
    await p.keyboard.press('ControlOrMeta+a');
    if (String(value)) await p.keyboard.insertText(String(value));
    else await p.keyboard.press('Backspace');
    await p.keyboard.press('Tab');
  } else {
    const options = await control.locator('option').evaluateAll(nodes => nodes.filter(o => !o.disabled)
      .map(o => o.value));
    const expected = String(value);
    A.ok(options.includes(expected), 'Invalid test target ' + expected);
    await p.keyboard.press('Home');
    for (let i = 0; i < options.length && await control.inputValue() !== expected; i++) {
      await p.keyboard.press('ArrowDown');
    }
    await p.keyboard.press('Tab');
  }
  A.equal(await control.inputValue(), String(value), 'Native entry failed for ' + name);
}

async function verdict(p, o, expected) {
  A.equal(await feedback(p).getAttribute('data-ee-state'), 'idle', 'Stale assessment before submit');
  await activate(submit(p), o.touch);
  A.equal(await feedback(p).getAttribute('data-ee-state'), expected.every(Boolean) ? 'pass' : 'retry');
  const axes = await feedback(p).locator('[data-ee-criterion]').evaluateAll(list => Object.fromEntries(
    list.map(e => [e.dataset.eeCriterion, e.dataset.eePass])));
  A.deepEqual(axes, Object.fromEntries(fields.map((name, i) => [name, String(expected[i])])), 'Independent feedback axes disagree');
}

async function runPage(browser, origin, sha, o) {
  const p = await browser.newPage({ viewport: { width: o.width, height: 800 }, hasTouch: !!o.touch,
    reducedMotion: o.touch ? 'no-preference' : 'reduce', forcedColors: o.forced ? 'active' : 'none' });
  const network = [], external = [], bad = [], downloads = [], optionalResponses = [];
  p.setDefaultTimeout(9000);
  p.on('pageerror', e => bad.push(e.stack ?? String(e)));
  p.on('console', event => { if (event.type() === 'error') bad.push(event.text()); });
  p.on('requestfailed', r => bad.push(r.failure()?.errorText + ' ' + new URL(r.url()).pathname));
  p.on('download', d => downloads.push(d.suggestedFilename()));
  p.on('response', r => {
    const path = new URL(r.url()).pathname;
    if (r.status() >= 400) bad.push(r.status() + ' ' + path);
    if (optional.includes(path)) optionalResponses.push(r.body().then(
      bytes => [path, digest(bytes)], error => [path, String(error)]));
  });
  try {
    await p.route('**/*', r => {
      const u = new URL(r.request().url()), method = r.request().method();
      if (u.origin !== origin) { external.push(u.origin + u.pathname); return r.abort(); }
      network.push([u.pathname, method]);
      return r.continue();
    });
    await p.addInitScript(instrument, { noCanvas: !!o.noCanvas, mount, opener });
    const response = await p.goto(origin + PATH);
    A.equal(response?.status(), 200);
    A.equal(digest(await response.body()), sha[PATH]);
    const ua = await p.evaluate(() => navigator.userAgent);
    A.ok(engine === 'chromium' ? /\b(?:Headless)?Chrome\//.test(ua) :
      /\bVersion\/[\d.]+.*\bSafari\//.test(ua) && !/\b(?:Headless)?Chrome\//.test(ua), ua);
    await p.waitForFunction(() => document.querySelector('#sc-choices select')?.options.length > 1);
    const starting = await snapshot(p);
    const firstAnnexRequest = network.length;
    A.deepEqual(starting.unsupported, [], 'Side effect probe incomplete');
    A.deepEqual(starting.audio, [], 'Cold page instantiated audio');
    A.deepEqual(starting.effects, [], 'Cold page performed an unintended action');
    A.equal(await p.locator(mount + ' [data-ee-form]').count(), 0);
    A.deepEqual(network.filter(([path]) => optional.includes(path)), [], 'Annex fetched during cold legacy load');

    await p.locator(opener).evaluate(el => el.click());
    await settle(p);
    A.equal(await p.locator(opener).getAttribute('aria-expanded'), 'false');
    A.deepEqual(network.filter(([path]) => optional.includes(path)), [], 'Synthetic open caused lazy fetch');
    await activate(p.locator(opener), o.touch);
    await caseButton(p, 'guide').waitFor({ state: 'visible' });
    A.equal(await p.locator(opener).getAttribute('aria-expanded'), 'true');
    A.deepEqual(await draft(p), clean, 'Initial form prefilled answers');
    A.ok(await submit(p).isDisabled(), 'Uninspected rails could be submitted');
    A.equal(await feedback(p).getAttribute('data-ee-state'), 'idle');
    A.equal(await caseButton(p, 'guide').getAttribute('aria-pressed'), 'true');
    A.deepEqual(Object.fromEntries(await Promise.all(optionalResponses)),
      Object.fromEntries(optional.map(path => [path, sha[path]])), 'Lazy asset bytes mismatch');
    const guideLayout = await layout(p, o);
    const guideCells = await browse(p, 'guide', o);
    // No script-generated submit receipt; no all-zero auto-answer either.
    await submit(p).evaluate(el => el.click());
    A.equal(await feedback(p).getAttribute('data-ee-state'), 'idle');
    await verdict(p, o, [false, false, false, false]);
    // Equal maximum rate is not equal area. All other entries are right.
    await enterField(p, 'a', 8);
    await enterField(p, 'b', 12);
    await enterField(p, 'relation', 'eq');
    await enterField(p, 'unknown', 'none');
    await verdict(p, o, [true, true, false, true]);
    await enterField(p, 'relation', 'lt');
    await verdict(p, o, [true, true, true, true]);
    await enterField(p, 'a', 4);
    await verdict(p, o, [false, true, true, true]);
    await activate(p.locator(mount + ' button[data-ee-clear]'), o.touch);
    A.deepEqual(await draft(p), clean, 'Explicit reset did not clear guide draft');
    A.equal(await feedback(p).getAttribute('data-ee-state'), 'idle');

    await enterField(p, 'b', 12);
    await activate(caseButton(p, 'transfer'), o.touch);
    A.equal(await caseButton(p, 'transfer').getAttribute('aria-pressed'), 'true');
    A.deepEqual(await draft(p), clean, 'Transfer inherited guide work');
    const transferLayout = await layout(p, o);
    const transferCells = await browse(p, 'transfer', o);
    // Equal known subtotals are not proof of equal full totals. Challenge
    // each independent axis, including the case where one guessed correctly.
    await enterField(p, 'a', 8);
    await enterField(p, 'b', 8);
    await enterField(p, 'relation', 'eq');
    await enterField(p, 'unknown', 'none');
    await verdict(p, o, [true, true, false, false]);
    await enterField(p, 'unknown', 'b');
    await verdict(p, o, [true, true, false, true]);
    await enterField(p, 'relation', 'unknown');
    await enterField(p, 'unknown', 'a');
    await verdict(p, o, [true, true, true, false]);
    await enterField(p, 'unknown', 'b');
    await verdict(p, o, [true, true, true, true]);

    await activate(p.locator(opener), false);
    A.equal(await p.locator(opener).getAttribute('aria-expanded'), 'false');
    A.equal(await caseButton(p, 'guide').count(), 0);
    A.equal(await p.locator(opener).evaluate(e => e === document.activeElement), true,
      'Keyboard close lost the disclosure focus');
    await activate(p.locator(opener), false);
    await caseButton(p, 'guide').waitFor({ state: 'visible' });
    A.equal(await p.locator(opener).evaluate(e => e === document.activeElement), true,
      'Lazy mount stole keyboard disclosure focus');
    await p.keyboard.press('Tab');
    A.equal(await caseButton(p, 'guide').evaluate(e => e === document.activeElement), true,
      'Tab did not lead from disclosure to the game');
    A.equal(await caseButton(p, 'guide').getAttribute('aria-pressed'), 'true');
    A.deepEqual(await draft(p), clean, 'Reopen inherited previous receipt draft');
    A.equal(await feedback(p).getAttribute('data-ee-state'), 'idle');
    const input = await p.evaluate(() => window.__eeTest.input);
    A.ok(input.some(x => x.trusted && x.type === 'keydown'), 'Expected genuine keyboard edit');
    if (o.touch) {
      const nativeSlots = input.filter(x => x.trusted && x.slot &&
        (x.type === 'touchstart' || (x.type === 'pointerdown' && x.pointer === 'touch')));
      A.ok(nativeSlots.length >= guideCells + transferCells, 'Not all rails were inspected with genuine touch');
      A.ok(input.some(x => x.trusted && x.submit && x.type === 'click'), 'No trusted native submit');
    } else {
      A.ok(input.filter(x => x.trusted && x.slot && x.type === 'keydown' && x.key === 'Enter').length >= guideCells + transferCells,
        'Not all rails were inspected with native keyboard');
      A.ok(input.some(x => x.trusted && x.submit && x.key === 'Enter'), 'No trusted keyboard submit');
    }
    A.deepEqual(await snapshot(p), starting, 'Silent annex changed legacy UI, media, permissions or stored data');
    A.deepEqual(bad, []);
    A.deepEqual(external, []);
    A.deepEqual(downloads, []);
    A.ok(network.every(([, method]) => method === 'GET' || method === 'HEAD'));
    const customFetches = network.slice(firstAnnexRequest).map(([path]) => path).sort();
    A.deepEqual(customFetches, optional, 'Annex pulled unexpected or duplicate assets');
    A.ok(network.every(([path]) => !/\.(?:wav|mp3|ogg|flac)(?:$|\?)/i.test(path)), 'Annex requested audio assets');
    return { engine, engineVersion: browser.version(), package: process.env.QA_STATIC_DIR ? 'static' : 'source',
      viewport: o.width, touch: !!o.touch, forced: !!o.forced, noCanvas: !!o.noCanvas,
      roomSha256: sha[PATH], assetSha256: Object.fromEntries(optional.map(path => [path, sha[path]])),
      guideLayout, transferLayout, guideCells, transferCells, gradeVectors: 8,
      legacyUnchanged: true, silentNoPermissionOrWrites: true, lazyExactAssets: true, errors: bad };
  } catch (error) {
    console.error(JSON.stringify({ engine, package: process.env.QA_STATIC_DIR ? 'static' : 'source', o, bad, external, network }));
    throw error;
  } finally { await p.close(); }
}

(async () => {
  A.ok(['chromium', 'webkit'].includes(engine), 'Unsupported QA engine ' + engine);
  const { server, origin, sha } = await serve();
  let browser;
  try {
    browser = await PW[engine].launch({ executablePath: process.env.BROWSER_EXECUTABLE ||
      process.env.BROWSER_EXECUTABLE_PATH || undefined,
      ...(engine === 'chromium' ? { args: ['--no-sandbox', '--disable-dev-shm-usage'] } : {}) });
    A.equal(browser.browserType().name(), engine);
    for (const o of [{ width: 320, touch: true }, { width: 264, noCanvas: true }, { width: 264, forced: true }])
      console.log(JSON.stringify({ suite: 'M451 silent exposure evidence', ...await runPage(browser, origin, sha, o) }));
  } finally {
    try { await browser?.close(); }
    finally { await new Promise((yes, no) => server.close(e => e ? no(e) : yes())); }
  }
})().catch(e => { console.error(e.stack || e); process.exitCode = 1; });
