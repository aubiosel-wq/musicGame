'use strict';

// M405 native 320px playthrough plus an independent 48 kHz witness of the
// exact buffers scheduled by trusted Play. Never imports the lesson model.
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
const room = '/masking-control.html';
const rate = 48000;
const stations = ['target', 'reference', 'candidate'];
const axes = ['band', 'maskerLevel', 'targetLevel', 'claim'];
const fields = ['band', 'masker-level', 'target-level'];
const steps = {
  guide: {
    'target': [960, .018, null, 0],
    'reference': [960, .018, 960, .014],
    'far-lower': [960, .018, 1560, .0035],
    'far': [960, .018, 1560, .014]
  },
  transfer: {
    'target': [1320, .018, null, 0],
    'reference': [1320, .018, 1320, .014],
    'far': [1320, .018, 680, .014]
  }
};
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.woff2': 'font/woff2'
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
      res.writeHead(200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream',
        'Cache-Control': 'no-store' }).end(await readFile(target));
    } catch { res.writeHead(404).end(); }
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return { server, root, origin: 'http://127.0.0.1:' + server.address().port };
}

const q = (p, id) => p.locator('#mc-' + id);
const key = async el => { await el.press('Enter'); };
const stationButton = (p, id) => p.locator('button[data-mc-station="' + id + '"]');
const caseButton = (p, id) => p.locator('button[data-mc-case="' + id + '"]');
const receipt = (p, id) => p.locator('[data-mc-receipt="' + id + '"]');
const active = p => p.evaluate(() => document.activeElement?.id);
const starts = p => p.evaluate(() => __mcQA.starts.length);
const state = (p, id) => q(p, 'stage').getAttribute('data-' + id);

async function fresh(browser, origin, obs, noCanvas) {
  const context = await browser.newContext({ viewport: { width: 320, height: 760 },
    reducedMotion: 'reduce', hasTouch: !noCanvas,
    forcedColors: noCanvas ? 'active' : 'none', serviceWorkers: 'block' });
  try {
    const p = await context.newPage();
    p.setDefaultTimeout(7500);
    p.on('pageerror', e => obs.errors.push(e.message));
    p.on('console', m => { if (m.type() === 'error') obs.console.push(m.text()); });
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
      const probe = window.__mcQA = { starts: [], keys: [], touches: [], focusTrace: [], writes: 0 };
      if (disable) HTMLCanvasElement.prototype.getContext = () => null;
      for (const name of ['setItem', 'removeItem', 'clear']) {
        const original = Storage.prototype[name];
        Storage.prototype[name] = function (...args) {
          probe.writes++;
          return original.apply(this, args);
        };
      }
      function label(e) {
        const el = e.target;
        return el?.dataset?.mcCase || el?.dataset?.mcStation || el?.id || null;
      }
      document.addEventListener('keydown', e => {
        if (e.isTrusted) probe.keys.push([e.key, label(e)]);
      }, true);
      document.addEventListener('pointerdown', e => {
        if (e.isTrusted && e.pointerType === 'touch') probe.touches.push(label(e));
      }, true);

      for (const event of ['focusin', 'focusout', 'pointerup', 'click']) document.addEventListener(event, e => {
        if (!e.isTrusted) return;
        const el = document.activeElement;
        probe.focusTrace.push([event, label(e), el?.dataset?.mcStation || el?.id || el?.tagName]);
        if (probe.focusTrace.length > 18) probe.focusTrace.shift();
      }, true);
      const Audio = window.AudioContext ?? window.webkitAudioContext;
      if (!Audio) return;
      const original = Audio.prototype.createBufferSource;
      Audio.prototype.createBufferSource = function (...args) {
        const node = original.apply(this, args);
        const start = node.start.bind(node), stop = node.stop.bind(node), connect = node.connect.bind(node),
          disconnect = node.disconnect.bind(node);
        let row, route = 'none';
        node.connect = (output, ...rest) => {
          route = output === this.destination ? 'destination' : output?.constructor?.name || 'other';
          return connect(output, ...rest);
        };
        node.start = (...params) => {
          const result = start(...params);
          const buffer = node.buffer;
          row = { params, route, buffer, frames: buffer?.length, rate: buffer?.sampleRate,
            channels: buffer?.numberOfChannels, clock: this.currentTime, ctxState: this.state,
            ended: null, stopped: null, disconnected: null };
          probe.starts.push(row);
          return result;
        };
        node.stop = (...params) => {
          if (row && row.ended === null) row.stopped = this.currentTime;
          return stop(...params);
        };
        node.disconnect = (...params) => {
          const result = disconnect(...params);
          if (row) row.disconnected = this.currentTime;
          return result;
        };
        node.addEventListener('ended', () => { if (row) row.ended = this.currentTime; });
        return node;
      };
    }, noCanvas);
    A.equal((await p.goto(origin + room))?.status(), 200, 'room route unavailable');
    await p.waitForFunction(() => document.querySelector('#mc-stage')?.dataset.ready === 'true');
    A.equal(await state(p, 'renderer'), noCanvas ? 'native' : 'canvas');
    A.equal(await q(p, 'canvas').isVisible(), !noCanvas);
    A.equal(await starts(p), 0, 'page opening unexpectedly played audio');
    await empty(p);
    return { p, context };
  } catch (e) { await context.close(); throw e; }
}

async function checkPassed(p, expected, text) {
  A.equal(await q(p, 'result').getAttribute('data-passed'), expected === null ? null : String(expected),
    text ?? await q(p, 'result').innerText());
}
async function empty(p) {
  for (const id of stations) A.equal(await receipt(p, id).getAttribute('data-completed'), 'false', id + ' is not clean at entry');
  for (const id of [...fields, 'claim']) {
    A.equal(await q(p, id).inputValue(), '', id + ' unexpectedly prefilled');
    A.ok(await q(p, id).isDisabled(), id + ' unlocked before baseline evidence');
  }
  A.ok(await q(p, 'check').isDisabled(), 'grading unlocked without observations');
  await checkPassed(p, null, 'grade disclosed before submission');
}
async function fit(p) {
  const measured = await p.evaluate(() => ({
    width: innerWidth, doc: document.documentElement.scrollWidth,
    buttons: [...document.querySelectorAll('main button, main select')].filter(el => el.getClientRects().length)
      .map(el => {
        const { width, height } = el.getBoundingClientRect();
        return [el.id || el.dataset.mcStation || el.dataset.mcCase, width, height];
      })
  }));
  A.equal(measured.width, 320);
  A.equal(measured.doc, 320, 'masking cabinet overflows at 320 CSS px');
  A.ok(measured.buttons.length >= 10);
  for (const [id, width, height] of measured.buttons)
    A.ok(Math.min(width, height) >= 44, id + ' target under 44 CSS px: ' + width + ' x ' + height);
  return Math.min(...measured.buttons.flatMap(row => row.slice(1)));
}
async function stationRect(p, id) {
  // Canvas has no interactive DOM descendants. Use each of the three
  // visibly drawn thirds independently, not an exported grading target.
  const i = stations.indexOf(id);
  return q(p, 'canvas').evaluate((canvas, index) => {
    const { width: w, height: h } = canvas.getBoundingClientRect();
    const colors = new Set(), pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    for (let k = 0; k < pixels.length; k += 4 * 191) colors.add(pixels.slice(k, k + 4).join(','));
    // These 52px interior squares sit centered in the drawn three booths
    // at 320px. Each needs to be distinct from the decorative perspective.
    return { x: w * (2 * index + 1) / 6 - 26, y: h * .59 - 26, width: 52, height: 52, colors: colors.size };
  }, i);
}
async function choose(p, id, spatial = false, edge = 0) {
  const before = await starts(p);
  if (spatial) {
    const c = q(p, 'canvas');
    await c.scrollIntoViewIfNeeded();
    const rect = await stationRect(p, id);
    A.ok(rect.width >= 44 && rect.height >= 44 && rect.colors >= 12, 'spatial target under 44 CSS px: ' + JSON.stringify(rect));
    await c.tap({ position: { x: rect.x + rect.width / 2 + edge, y: rect.y + rect.height / 2 + edge } });
  } else await key(stationButton(p, id));
  await p.waitForFunction(id => document.querySelector('#mc-stage')?.dataset.station === id, id);
  await p.waitForFunction(id => document.activeElement?.dataset?.mcStation === id, id, { timeout: 2000 })
    .catch(async error => { throw new Error(id + ' did not hand off native focus: ' +
      JSON.stringify(await p.evaluate(() => __mcQA.focusTrace)), { cause: error }); });
  A.equal(await starts(p), before, 'visiting clicked booth silently started a preview');
}
async function selectByKey(p, id, value) {
  const el = q(p, id);
  A.ok(await el.isEnabled(), id + ' should have unlocked');
  const before = await el.inputValue();
  if (before === value) return;
  const [from, to] = await el.evaluate((node, expected) =>
    [node.selectedIndex, Array.from(node.options).findIndex(x => x.value === expected)], value);
  A.ok(from >= 0 && to >= 0, id + ' options missing ' + value);
  await el.focus();
  for (let i = 0; i < Math.abs(from - to); i++) await p.keyboard.press(from < to ? 'ArrowDown' : 'ArrowUp');
  if (await el.inputValue() !== value) await p.keyboard.press('Enter');
  A.equal(await el.inputValue(), value, id + ' failed native keyboard selection');
}
async function draft(p, [band, masker, target]) {
  for (const [id, value] of fields.map((id, i) => [id, [band, masker, target][i]]))
    await selectByKey(p, id, value);
}
async function grade(p, claim, expected) {
  await selectByKey(p, 'claim', claim);
  await checkPassed(p, null, 'grade disclosed on draft change');
  A.ok(await q(p, 'check').isEnabled(), 'observed draft cannot be checked');
  await key(q(p, 'check'));
  await checkPassed(p, expected.every(Boolean));
  const checks = await p.locator('[data-mc-axis]').evaluateAll(rows => Object.fromEntries(rows.map(el =>
    [el.dataset.mcAxis, el.dataset.passed])));
  A.deepEqual(checks, Object.fromEntries(axes.map((id, i) => [id, String(expected[i])])), 'grading axes not independent');
}
async function record(p, id, mode, spatial = false, edge = 0) {
  await choose(p, id, spatial, edge);
  const before = await starts(p);
  A.ok(await q(p, 'play').isEnabled(), id + ' deliberate Play not available');
  if (spatial) await q(p, 'play').tap();
  else await key(q(p, 'play'));
  await p.waitForFunction(id => document.querySelector('[data-mc-receipt="' + id + '"]')?.dataset.completed === 'true', id);
  A.equal(await receipt(p, id).getAttribute('data-mode'), mode, id + ' mislabeled modality');
  A.ok(await q(p, 'stop').isDisabled(), id + ' remained playing after receipt');
  A.equal(await starts(p), before + Number(mode === 'audio'), id + ' unexpected native audio starts');
  if (mode === 'audio') await p.waitForFunction(i => __mcQA.starts[i]?.ended !== null, before);
  return before;
}
async function cancel(p, id) {
  await choose(p, id, true);
  const before = await starts(p);
  await q(p, 'play').tap();
  await p.waitForFunction(i => __mcQA.starts.length === i + 1, before, { polling: 25 });
  A.ok(await q(p, 'stop').isEnabled(), 'active preview cannot be stopped');
  await q(p, 'stop').tap();
  // Canceling removes the source from the graph. Linux WPE need not deliver
  // the post-disconnection 'ended' event used only for natural receipts.
  await p.waitForFunction(i => __mcQA.starts[i]?.stopped !== null &&
    __mcQA.starts[i]?.disconnected !== null, before);
  // Wait beyond the authored end, so a stray timer cannot make it count later.
  await p.waitForTimeout(1050);
  const row = await p.evaluate(i => {
    const { buffer, ...r } = __mcQA.starts[i];
    return r;
  }, before);
  A.equal(row.rate, rate);
  A.equal(row.frames, rate);
  A.equal(row.ctxState, 'running');
  A.ok(row.stopped !== null && row.stopped < row.params[0] + .98 &&
    row.disconnected >= row.stopped && row.disconnected < row.params[0] + .98,
    'Stop missed scheduled audio: ' + JSON.stringify(row));
  A.equal(await receipt(p, id).getAttribute('data-completed'), 'false', 'interrupted preview earned credit');
  A.equal(await starts(p), before + 1);
  return row;
}

async function evidence(p, id, spec) {
  const row = p.locator('#mc-evidence-rows [data-mc-evidence="' + id + '"]');
  A.ok(await row.isVisible(), id + ' deliberately presented sample has no accessible facts');
  A.ok((await row.innerText()).includes(String(spec[0])), id + ' written probe frequency missing');
  const data = await row.evaluate(el => ({ ...el.dataset }));
  A.equal(Number(data.targetHz), spec[0]);
  A.ok(Math.abs(Number(data.targetPeak) - spec[1]) < 1e-12, id + ' written target peak changed');
  if (spec[2] !== null) A.equal(Number(data.maskerCenterHz), spec[2]);
  else A.equal(data.maskerCenterHz, '', 'isolated probe shows a masker band');
  A.ok(Math.abs(Number(data.maskerMeanSquare) - 2.25 * spec[3] ** 2) < 1e-9, id + ' digital energy statement changed');
}

async function pcm(p, entries, id) {
  return p.evaluate(async ({ entries, id, expected, rate }) => {
    const Off = window.OfflineAudioContext ?? window.webkitOfflineAudioContext;
    const ok = (b, message) => { if (!b) throw new Error(id + ': ' + message); };
    ok(typeof Off === 'function', 'no native OfflineAudioContext');
    const offset = 256, tail = 192, twicePi = Math.PI * 2;
    const recorded = {}, isolated = new Float64Array(rate);
    // Subtract an independently calculated isolated signal for the measured
    // masker power; do not subtract the displayed/model mean-square numbers.
    const [probeHz, probePeak] = expected.target;
    for (let n = 0; n < rate; n++) {
      const t = n / rate;
      isolated[n] = Math.sin(t * probeHz * twicePi) * probePeak *
        (.5 - .5 * Math.cos(twicePi * t));
    }
    for (const [name, index] of Object.entries(entries)) {
      const row = __mcQA.starts[index];
      ok(row && row.frames === rate && row.rate === rate && row.channels === 1, name + ' not mono 48000 x 1s');
      ok(row.route === 'destination', name + ' live source did not connect to native destination');
      ok(row.ctxState === 'running' && row.params.length === 1 && row.params[0] + .02 >= row.clock,
        name + ' unexpected live graph timing');
      ok(row.stopped === null && Number.isFinite(row.ended) && row.ended >= row.params[0] + .98,
        name + ' credited without natural audio end');
      const off = new Off(1, rate + offset + tail, rate);
      const src = off.createBufferSource();
      src.buffer = row.buffer;
      src.connect(off.destination);
      src.start(offset / rate);
      const output = await off.startRendering();
      ok(output.sampleRate === rate && output.numberOfChannels === 1, name + ' native offline format drift');
      const samples = output.getChannelData(0), raw = row.buffer.getChannelData(0);
      ok(samples.length === rate + offset + tail, name + ' native output length changed');
      ok(samples.slice(0, offset).every(x => x === 0) && samples.slice(offset + rate).every(x => x === 0),
        name + ' nonzero outside the exact one-second schedule');
      const [targetHz, targetPeak, center, gain] = expected[name];
      // Published authored stimuli have 12 equally spaced lines, from -44
      // to +44 Hz every 8; accumulate sine/cosine matrix independently.
      const curves = Array.from({ length: gain > 0 ? 12 : 0 }, (_, i) => {
        const hz = center - 44 + 8 * i;
        const angle = ((5 * i * i + 3 * i + 1) % 29) * twicePi / 29;
        return [hz, gain * Math.cos(angle), gain * Math.sin(angle)];
      });
      let waveError = 0, graphError = 0, power = 0, peak = 0, targetSine = 0, targetCos = 0;
      for (let n = 0; n < rate; n++) {
        const theta = twicePi * n / rate, weight = .5 * (1 - Math.cos(theta));
        const sin = Math.sin(targetHz * theta), cos = Math.cos(targetHz * theta);
        let oracle = targetPeak * sin;
        for (const [hz, a, b] of curves) oracle += a * Math.sin(hz * theta) + b * Math.cos(hz * theta);
        const x = samples[offset + n];
        ok(Number.isFinite(x), name + ' nonfinite emitted frame at ' + n);
        peak = Math.max(peak, Math.abs(x));
        waveError = Math.max(waveError, Math.abs(x - oracle * weight));
        graphError = Math.max(graphError, Math.abs(x - raw[n]));
        power += (x - isolated[n]) ** 2;
        targetSine += x * sin;
        targetCos += x * cos;
      }
      const measuredTarget = [4 * targetSine / rate, 4 * targetCos / rate];
      ok(Math.abs(measuredTarget[0] - targetPeak) < 3e-8 && Math.abs(measuredTarget[1]) < 3e-8,
        name + ' wrong fixed-target phasor: ' + JSON.stringify(measuredTarget));
      ok(waveError < 2e-7 && graphError < 2e-7, name + ' 48 kHz native mismatch ' + [waveError, graphError]);
      ok(peak > .014 && peak <= targetPeak + 12 * gain + 1e-7, name + ' violates digital headroom/amplitude bound ' + peak);
      recorded[name] = { waveError, graphError, peak, measuredTarget, maskerPower: power / rate };
    }
    const { target, reference, far, 'far-lower': lower } = recorded;
    ok(target.maskerPower < 1e-14 && reference.maskerPower > .0004, 'target isolation or mixed A lacks expected energy');
    ok(Math.abs(reference.maskerPower - far.maskerPower) < 1e-10,
      'moving the band altered measured digital masker energy: ' + JSON.stringify(recorded));
    if (lower) ok(Math.abs(reference.maskerPower / lower.maskerPower - 16) < .00001,
      'lower-masker foil missing its independent power change');
    return { recorded, rate, framesCompared: Object.keys(entries).length * rate,
      fixedProbe: true, equalDigitalEnergyNotLoudness: true };
  }, { entries, id, expected: steps[id], rate });
}

async function touchFlow(browser, origin, obs) {
  const { p, context } = await fresh(browser, origin, obs, false);
  try {
    const minSize = await fit(p);
    A.ok(await q(p, 'evidence').isHidden(), 'sample facts shown before presentation');
    await choose(p, 'candidate', true, -22);
    A.ok(await q(p, 'play').isDisabled(), 'unguarded candidate can play before baselines');
    await empty(p);
    const canceled = await cancel(p, 'reference');
    A.equal(await active(p), 'mc-play', 'Stop stranded focus instead of restoring Play');
    await empty(p);
    const target = await record(p, 'target', 'audio', true);
    await evidence(p, 'target', steps.guide.target);
    A.ok(await q(p, 'band').isDisabled(), 'isolated target alone unlocked editing');
    const reference = await record(p, 'reference', 'audio', true);
    await evidence(p, 'reference', steps.guide.reference);
    await choose(p, 'candidate', true);
    await draft(p, ['far', 'lower', 'reference']);
    A.ok(await q(p, 'claim').isDisabled());
    const lower = await record(p, 'candidate', 'audio', true);
    await evidence(p, 'candidate', steps.guide['far-lower']);
    await grade(p, 'design', [true, false, true, true]);
    await draft(p, ['far', 'reference', 'reference']);
    A.equal(await receipt(p, 'candidate').getAttribute('data-completed'), 'false', 'changed levels reused B receipt');
    A.ok(await q(p, 'check').isDisabled(), 'unobserved candidate revision can be checked');
    await checkPassed(p, null);
    const far = await record(p, 'candidate', 'audio', true, 22);
    await evidence(p, 'candidate', steps.guide.far);
    await grade(p, 'design', [true, true, true, true]);

    const proof = await pcm(p, { target, reference, 'far-lower': lower, far }, 'guide');
    const capture = await p.evaluate(() => ({ touches: __mcQA.touches, writes: __mcQA.writes }));
    A.equal(capture.writes, 0);
    const taps = capture.touches.filter(id => id === 'mc-canvas').length;
    A.equal(taps, 7, 'missing trusted spatial touch path');
    A.ok(capture.touches.includes('mc-stop') && capture.touches.includes('mc-play'));
    await caseButton(p, 'transfer').tap();
    A.equal(await caseButton(p, 'transfer').getAttribute('aria-pressed'), 'true');
    await empty(p);
    A.equal(await starts(p), 5);
    return { minTargetCssPx: minSize, trustedCanvasTaps: taps, candidateHitBoxOppositeCornersCssPx: 44, canceled, lowerLevelFoilRejected: true, proof };
  } finally { await context.close(); }
}

async function keyboardFlow(browser, origin, obs) {
  const { p, context } = await fresh(browser, origin, obs, true);
  try {
    const minSize = await fit(p);
    A.ok(await q(p, 'fallback').isVisible(), 'native fallback not signposted');
    await caseButton(p, 'guide').focus();
    await p.keyboard.press('Tab');
    A.ok(await caseButton(p, 'transfer').evaluate(el => document.activeElement === el),
      'native case not reachable through genuine tab order');
    await p.keyboard.press('Enter');
    A.equal(await caseButton(p, 'transfer').getAttribute('aria-pressed'), 'true');
    await empty(p);
    await q(p, 'visual').press('Space');
    A.ok(await q(p, 'visual').isChecked(), 'keyboard did not select visual equivalent');
    await record(p, 'target', 'visual');
    await record(p, 'reference', 'visual');
    await choose(p, 'candidate');
    await draft(p, ['off', 'reference', 'raise']);
    await record(p, 'candidate', 'visual');
    await evidence(p, 'candidate', [1320, .054, null, 0]);
    await grade(p, 'design', [false, true, false, true]);
    await draft(p, ['far', 'reference', 'reference']);
    A.equal(await receipt(p, 'candidate').getAttribute('data-completed'), 'false', 'visual revision reused B receipt');
    await record(p, 'candidate', 'visual');
    await grade(p, 'erased', [true, true, true, false]);
    await grade(p, 'threshold', [true, true, true, false]);
    await grade(p, 'design', [true, true, true, true]);
    A.equal(await starts(p), 0, 'visual-only pass used native audio');

    await q(p, 'visual').press('Space');
    A.ok(!await q(p, 'visual').isChecked(), 'keyboard did not restore audio path');
    await empty(p);
    const target = await record(p, 'target', 'audio');
    const reference = await record(p, 'reference', 'audio');
    await choose(p, 'candidate');
    await draft(p, ['far', 'reference', 'reference']);
    const far = await record(p, 'candidate', 'audio');
    await evidence(p, 'candidate', steps.transfer.far);
    await grade(p, 'design', [true, true, true, true]);
    const proof = await pcm(p, { target, reference, far }, 'transfer');
    const capture = await p.evaluate(() => ({ keys: __mcQA.keys, writes: __mcQA.writes }));
    A.equal(capture.writes, 0);
    const entries = capture.keys.filter(([key]) => key === 'Enter').map(([, id]) => id);
    for (const id of ['transfer', ...stations, 'mc-play', 'mc-check'])
      A.ok(entries.includes(id), 'missing trusted Enter ' + id);
    for (const id of [...fields, 'claim'])
      A.ok(capture.keys.some(([key, element]) => /^Arrow/.test(key) && element === 'mc-' + id),
        'missing trusted select arrow ' + id);
    await key(q(p, 'reset'));
    A.equal(await active(p), 'mc-reset', 'reset displaced keyboard focus');
    await empty(p);
    A.equal(await starts(p), 3);
    return { minTargetCssPx: minSize, trustedEnter: entries.length, noCanvas: true,
      visualPassWithoutAudio: true, removalOrRaisedTargetRejected: true,
      deletionAndHearingThresholdClaimsRejected: true, proof };
  } finally { await context.close(); }
}

(async () => {
  let browser, local;
  try {
    local = await host();
    browser = await Type.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      args: engine === 'chromium' ? ['--disable-dev-shm-usage'] : [] });
    const observed = { errors: [], console: [], media: [], http: [], external: [] };
    const touch = await touchFlow(browser, local.origin, observed);
    const keyboard = await keyboardFlow(browser, local.origin, observed);
    A.deepEqual(observed, { errors: [], console: [], media: [], http: [], external: [] });
    console.log(JSON.stringify({ engine, version: browser.version(),
      serve: local.root === repository ? 'source' : 'static', viewport: 320,
      touch, keyboard, observed, framesCompared: touch.proof.framesCompared + keyboard.proof.framesCompared,
      scope: 'controlled synthetic comparison and Linux browser PCM; no audibility, SPL, listener, or physical device evidence' }));
  } finally {
    await browser?.close();
    if (local?.server.listening) await new Promise((resolve, reject) =>
      local.server.close(error => error ? reject(error) : resolve()));
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
