'use strict';
// M420: native touch geometry, noCanvas keyboard equivalence, and actual
// oscillator scheduling. The oracle does not import the view or model.
// This is software verification, not proof of human listening or training.
const A = require('node:assert/strict');
const { readFile, realpath } = require('node:fs/promises');
const { createServer } = require('node:http');
const path = require('node:path');
const { chromium, webkit } = require('playwright');

const engine = process.env.QA_BROWSER || 'chromium';
const Type = { chromium, webkit }[engine];
A.ok(Type, 'Set QA_BROWSER=chromium or webkit');
const port = Number(process.env.QA_PORT || 0);
A.ok(Number.isInteger(port) && port >= 0 && port <= 65535, 'Invalid QA_PORT');
const repository = path.resolve(__dirname, '..');
const room = '/harmony-planing-studio.html';
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json'
};
async function host() {
  const root = await realpath(process.env.QA_STATIC_DIR || process.env.QA_APP_ROOT || repository);
  const server = createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (pathname === '/favicon.ico') return res.writeHead(204).end();
      if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
      const target = await realpath(path.resolve(root, '.' + pathname));
      if (!target.startsWith(root + path.sep)) return res.writeHead(404).end();
      const bytes = await readFile(target);
      res.writeHead(200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream',
        'Content-Length': bytes.length, 'Cache-Control': 'no-store' }).end(req.method === 'HEAD' ? undefined : bytes);
    } catch { if (!res.headersSent) res.writeHead(404); res.end(); }
  });
  await new Promise((yes, no) => server.once('error', no).listen(port, '127.0.0.1', yes));
  return { server, root, origin: 'http://127.0.0.1:' + server.address().port };
}
function probe(noCanvas) {
  const q = window.__m420qa = { touch: [], enter: [], tabs: 0, audio: [], rows: [], media: [], writes: [], history: [] };
  if (noCanvas) HTMLCanvasElement.prototype.getContext = () => null;
  const id = e => e.target?.closest('[id]')?.id ?? null;
  document.addEventListener('touchstart', e => {
    if (e.isTrusted) q.touch.push(id(e));
  }, { capture: true, passive: true });
  document.addEventListener('keydown', e => {
    if (e.isTrusted && e.key === 'Enter') q.enter.push(id(e));
    if (e.isTrusted && e.key === 'Tab') q.tabs++;
  }, true);
  document.addEventListener('play', e => q.media.push(id(e)), true);
  const seen = new Set();
  for (const key of ['AudioContext', 'webkitAudioContext', 'OfflineAudioContext', 'webkitOfflineAudioContext']) {
    const ctor = window[key];
    if (typeof ctor !== 'function') continue;
    if (!seen.has(ctor.prototype) && typeof ctor.prototype.createOscillator === 'function') {
      seen.add(ctor.prototype);
      const factory = ctor.prototype.createOscillator;
      Object.defineProperty(ctor.prototype, 'createOscillator', { configurable: true, writable: true,
        value: function (...args) {
          const context = this, osc = factory.apply(context, args), freq = osc.frequency;
          const start = osc.start.bind(osc), stop = osc.stop.bind(osc), disconnect = osc.disconnect.bind(osc), schedule = freq.setValueAtTime.bind(freq);
          q.audioClock = () => context.currentTime;
          const set = [];
          freq.setValueAtTime = (v, t) => { set.push([v, t]); return schedule(v, t); };
          let row;
          osc.addEventListener('ended', () => { if (row) { row.ended = true; row.endTime = context.currentTime; } });
          osc.start = (when = 0) => {
            const result = start(when);
            const scheduledFrequency = set.filter(pair => pair[1] <= when + 1e-9).at(-1)?.[0] ?? freq.value;
            row = { hz: scheduledFrequency, start: when, stops: [], currentTime: context.currentTime,
              contextState: context.state, ended: false, endTime: null, disconnects: [] };
            q.rows.push(row);
            return result;
          };
          osc.stop = (when = 0) => {
            const result = stop(when);
            if (row) row.stops.push({ when, at: context.currentTime });
            return result;
          };
          osc.disconnect = (...args) => {
            const result = disconnect(...args);
            if (row) row.disconnects.push(context.currentTime);
            return result;
          };
          return osc;
        } });
    }
    window[key] = new Proxy(ctor, { construct(target, args, newTarget) {
      const value = Reflect.construct(target, args, newTarget);
      q.audio.push(key);
      return value;
    } });
  }
  for (const name of ['setItem', 'removeItem', 'clear']) {
    const f = Storage.prototype[name];
    Storage.prototype[name] = function (...args) { q.writes.push(name); return f.apply(this, args); };
  }
  for (const name of ['pushState', 'replaceState']) {
    const f = History.prototype[name];
    History.prototype[name] = function (...args) { q.history.push(name); return f.apply(this, args); };
  }
}
async function fresh(browser, origin, obs, noCanvas) {
  const context = await browser.newContext({ viewport: { width: 320, height: 568 },
    reducedMotion: 'reduce', hasTouch: !noCanvas, forcedColors: noCanvas ? 'active' : 'none', serviceWorkers: 'block' });
  try {
    const p = await context.newPage();
    p.setDefaultTimeout(7500);
    p.on('pageerror', e => obs.errors.push(e.message));
    p.on('console', m => { if (m.type() === 'error') obs.errors.push(m.text()); });
    p.on('response', r => { if (r.status() >= 400) obs.http.push([r.status(), r.url()]); });
    await context.route('**/*', r => {
      const req = r.request(), url = new URL(req.url());
      if (req.resourceType() === 'media' || /\.(flac|wav|mp3|ogg|mp4|webm)$/i.test(url.pathname)) obs.media.push(req.url());
      if (url.origin !== origin) obs.external.push([req.method(), req.url()]);
      if (!['GET', 'HEAD'].includes(req.method())) obs.methods.push([req.method(), req.url()]);
      return url.origin === origin && ['GET', 'HEAD'].includes(req.method()) ? r.continue() : r.abort();
    });
    await p.addInitScript(probe, noCanvas);
    A.equal((await p.goto(origin + room))?.status(), 200);
    await p.waitForFunction(() => document.querySelector('#hps-take')?.options.length >= 2);
    return { p, context };
  } catch (e) { await context.close(); throw e; }
}

// Independent authored score oracle: same pitch-class is not same sounding
// MIDI, and a sounding same MIDI at a new onset is still a reattack.
const cases = {
  guide: {
    step: 480, start: [48, 55, 61],
    chords: [
      { 'g-middle-a': [50, 55, 64], 'g-middle-b': [47, 55, 62],
        'g-middle-octave': [60, 67, 73], 'g-middle-double': [48, 55, 64] },
      { 'g-end-a': [53, 60, 64], 'g-end-b': [50, 59, 62],
        'g-end-hold': [53, 55, 66], 'g-end-octave': [53, 67, 72], 'g-end-double': [50, 55, 71] },
    ],
    routes: [
      ['g-middle-a', 'g-end-a', [55, 64]],
      ['g-middle-b', 'g-end-b', [55, 62]],
      ['g-middle-a', 'g-end-hold', [55, 55]],
    ],
    octave: ['g-middle-octave', 'g-end-octave', 0],
    double: ['g-middle-double', 'g-end-a', 0],
  },
  transfer: {
    step: 620, start: [45, 56, 63],
    chords: [
      { 't-middle-a': [51, 56, 65], 't-middle-b': [45, 58, 66],
        't-middle-octave': [57, 68, 75], 't-middle-double': [45, 56, 69] },
      { 't-end-a': [49, 56, 70], 't-end-b': [53, 58, 71],
        't-end-hold': [45, 59, 62], 't-end-octave': [52, 57, 68], 't-end-double': [51, 56, 69] },
    ],
    routes: [
      ['t-middle-a', 't-end-a', [56, 56]],
      ['t-middle-b', 't-end-b', [45, 58]],
      ['t-middle-b', 't-end-hold', [45, 45]],
    ],
    octave: ['t-middle-b', 't-end-octave', 1],
    double: ['t-middle-a', 't-end-double', 1],
  },
};
const keys = ['voicing-0', 'voicing-1', 'mode-0', 'mode-1'];
const annex = p => p.locator('#ctb-annex');
const summary = p => annex(p).locator(':scope > summary');
const q = (p, id) => p.locator('#ctb-' + id);
const fire = (loc, mode) => mode === 'touch' ? loc.tap() : loc.press('Enter');
const blank = [null, null, null, null];
const statuses = { ready:'ready', pass:'pass', retry:'retry' };
const state = p => q(p, 'result').getAttribute('data-state');
const player = p => q(p, 'audio-state').getAttribute('data-state');
const draft = p => q(p, 'draft').evaluate((root, keys) => keys.map(k =>
  root.querySelector('[data-ctb-slot="' + k + '"]')?.getAttribute('data-value') || null), keys);
const canvasTouches = p => p.evaluate(() => __m420qa.touch.filter(id => id === 'ctb-canvas').length);
const audioTrace = p => p.evaluate(() => ({ contexts: __m420qa.audio.slice(), rows: JSON.parse(JSON.stringify(__m420qa.rows)) }));
const hz = midi => 440 * 2 ** ((midi - 69) / 12);
const actualCommon = (a, b) => a.filter(x => b.includes(x));
const commonClasses = (a, b) => [...new Set(a.map(x => x % 12).filter(x => b.some(y => y % 12 === x)))];
const triples = (c, ids) => [c.start, c.chords[0][ids[0]], c.chords[1][ids[1]]];

async function viewport(p) {
  A.deepEqual(await p.evaluate(() => [innerWidth, innerHeight, document.documentElement.scrollWidth]), [320, 568, 320],
    'old room and new annex must not produce narrow horizontal overflow');
}
async function fit(p) {
  const targets = await annex(p).evaluate(root => [...root.querySelectorAll('summary,button,select')]
    .filter(e => e.getClientRects().length).map(e => {
      const r = e.getBoundingClientRect();
      return [e.id || e.textContent.trim().slice(0, 20), r.width, r.height];
    }));
  A.ok(targets.length >= 8, 'missing native controls');
  for (const [name,w,h] of targets) A.ok(w >= 43.99 && h >= 43.99, 'undersized target ' + [name,w,h]);
  return Math.min(...targets.flatMap(x => x.slice(1)));
}
async function previous(p) {
  return p.evaluate(() => Object.fromEntries(
    ['hps-draft','hps-check','hps-result','hps-status','hps-play-proof','hps-playhead','hps-take','hps-voice','hps-index','hps-visual-only']
      .map(id => {
        const el = document.getElementById(id);
        return [id, el ? [el.textContent, el.value, el.checked, el.disabled, el.hidden] : null];
      })));
}
async function noSideEffects(p) {
  const effects = await p.evaluate(() => ({
    media: __m420qa.media, storage: __m420qa.writes, history: __m420qa.history,
    entries: [localStorage.length, sessionStorage.length]
  }));
  A.deepEqual(effects, { media: [], storage: [], history: [], entries: [0, 0] });
}
async function empty(p) {
  A.deepEqual(await draft(p), blank);
  A.equal(await state(p), statuses.ready);
  A.ok(await q(p, 'check').isDisabled(), 'blank draft must not be judged');
  A.ok(await q(p, 'preview').isDisabled(), 'blank draft must not schedule audio');
}

// Test uses published stage centers independently of the Canvas draw/hit logic.
const centers = {
  'voicing-0': (w,h) => [w*.50,h*.79], 'voicing-1': (w,h) => [w*.815,h*.79],
  'mode-0': (w,h) => [w*.3425,h*.95-7], 'mode-1': (w,h) => [w*.6575,h*.95-7],
};
async function raster(c) {
  return c.evaluate(el => {
    const ctx = el.getContext('2d'), data = ctx.getImageData(0, 0, el.width, el.height).data;
    let digest = 2166136261;
    for (const byte of data) digest = Math.imul(digest ^ byte, 16777619);
    return { digest: digest >>> 0, opaque: data[(4 * (Math.floor(el.height/2) * el.width + Math.floor(el.width/2))) + 3] };
  });
}
async function pick(p, slot, mode) {
  if (mode !== 'touch') {
    await q(p, 'slot').selectOption(slot);
    return;
  }
  const cv = q(p, 'canvas');
  await cv.scrollIntoViewIfNeeded();
  await p.waitForFunction(() => document.querySelector('#ctb-canvas')?.dataset.renderer === 'perspective');
  const box = await cv.boundingBox();
  A.ok(box && box.width >= 210 && box.height >= 150 && box.width <= 320, 'invalid projected viewport');
  const [x,y] = centers[slot](box.width, box.height);
  A.ok(x >= 22 && x <= box.width - 22 && y >= 22 && y < box.height, 'unusable projected center');
  const [before, active, count] = await Promise.all([raster(cv), q(p,'slot').inputValue(), canvasTouches(p)]);
  A.equal(before.opaque, 255, 'stage not drawn');
  await cv.tap({ position: { x, y } });
  A.equal(await canvasTouches(p), count + 1, 'Canvas tap must be native trusted touch');
  A.equal(await q(p, 'slot').inputValue(), slot, 'Canvas targeted incorrect item');
  if (active !== slot) A.notEqual((await raster(cv)).digest, before.digest, 'changing target did not change stage pixels');
}
async function place(p, slot, value, mode) {
  const before = await draft(p), expected = [...before];
  const index = keys.indexOf(slot);
  A.ok(index >= 0);
  await pick(p, slot, mode);
  await q(p, 'option').selectOption(value);
  A.deepEqual(await draft(p), before, 'selection must not silently write the chord or seam');
  const cv = mode === 'touch' ? q(p, 'canvas') : null;
  const pixels = cv ? await raster(cv) : null;
  await fire(q(p, 'commit'), mode);
  expected[index] = value;
  A.deepEqual(await draft(p), expected, 'explicit write changed another placed item');
  A.equal(await state(p), statuses.ready, 'edit retained an old verdict');
  if (cv && before[index] !== value) A.notEqual((await raster(cv)).digest, pixels.digest, 'write did not update the projected stage');
}
async function route(p, voicings, modes, input) {
  const current = await draft(p);
  const desired = [...voicings.slice(0,2), ...modes];
  for (const [i, val] of desired.entries()) if (current[i] !== val) await place(p, keys[i], val, input);
}
function expectedEvents(c, pair, modes) {
  const result = [];
  for (const [i,chord] of triples(c,pair).entries()) {
    const on = i * c.step, off = (i + 1) * c.step;
    for (const note of chord) {
      const previous = i && modes[i-1] === 'tie' && result.find(x => x.note === note && x.off === on);
      if (previous) previous.off = off;
      else result.push({ note,on,off });
    }
  }
  return result;
}
async function result(p, input, identities, articulations = []) {
  A.ok(await q(p, 'check').isEnabled());
  await fire(q(p, 'check'), input);
  const wantPass = identities.every(Boolean) && articulations.every(x => x !== false);
  A.equal(await state(p), wantPass ? statuses.pass : statuses.retry);
  const rows = await q(p, 'result').locator('[data-ctb-seam]').evaluateAll(list => list.map(el =>
    [el.dataset.ctbSeam, el.dataset.identityOk, el.dataset.articulationOk, el.textContent.trim()]));
  A.equal(rows.length, 2, 'feedback must show both seams');
  for (const [i,row] of rows.entries()) {
    A.equal(row[0], String(i));
    A.equal(row[1], String(identities[i]), 'pitch identity witness');
    if (articulations[i] !== undefined) A.equal(row[2], String(articulations[i]), 'independent sounding articulation witness');
    A.ok(/[\p{Script=Han}]{2}/u.test(row[3]), 'missing actionable seam feedback');
  }
}

async function audioWitness(p, c, pair, modes, input, cancel) {
  const expected = expectedEvents(c,pair,modes);
  const before = (await audioTrace(p)).rows.length;
  A.ok(await q(p, 'preview').isEnabled());
  await fire(q(p, 'preview'), input);
  await p.waitForFunction(({before,count}) => __m420qa.rows.length >= before + count,
    { before,count: expected.length });
  const initial = (await audioTrace(p)).rows.slice(before);
  A.equal(initial.length, expected.length, 'oscillator count differs from entered draft');
  const base = Math.min(...initial.map(x => x.start));
  A.ok(base > 0, 'expected real audio-clock placement');
  const actual = initial.map(r => {
    A.equal(r.contextState, 'running', 'a suspended audio context is not a playback witness');
    A.ok(r.stops.length >= 1 && r.stops[0].when >= r.start);
    const note = Math.round(69 + 12 * Math.log2(r.hz / 440));
    A.ok(Math.abs(hz(note) - r.hz) < .01, 'off-key raw oscillator frequency');
    return { note,on:(r.start-base)*1e3,off:(r.stops[0].when-base)*1e3 };
  }).sort((a,b) => a.on-b.on || a.note-b.note);
  for (const [i,e] of expected.entries()) {
    const a = actual[i];
    A.equal(a.note,e.note);
    A.ok(Math.abs(a.on-e.on) < .001 && Math.abs(a.off-e.off) < .001,
      'actual note timing differs from selected tie/attack ' + JSON.stringify({a,e}));
  }
  let canceledSources = 0, disconnectedSources = 0, idleBeyondPreviousAudio = false;
  if (!cancel) {
    await p.waitForFunction(({before,count}) => document.querySelector('#ctb-audio-state').dataset.state === 'complete' &&
      __m420qa.rows.slice(before,before+count).every(x => x.ended), { before,count: expected.length });
    const finished = (await audioTrace(p)).rows.slice(before);
    A.ok(finished.every((r,i) => r.stops.length === initial[i].stops.length && r.endTime >= r.stops[0].when - .05),
      'normal oscillator endings not natural');
  } else {
    A.ok(initial.some(r => !r.ended), 'cannot use completed preview as an interruption witness');
    await cancel();
    A.equal(await player(p), 'idle', 'edit did not cancel in-progress draft audio');
    const stopped = (await audioTrace(p)).rows.slice(before);
    const early = r => r.stops.length > 1 && r.stops.at(-1).when < r.stops[0].when - .005 &&
      r.stops.at(-1).at < r.stops[0].when - .005;
    canceledSources = stopped.filter(early).length;
    disconnectedSources = stopped.filter(r => r.disconnects.length >= 1).length;
    A.ok(canceledSources > 0, 'editing did not stop any genuinely scheduled future audio');
    A.equal(stopped.length, expected.length, 'editing implicitly launched another preview');
    A.equal(disconnectedSources,expected.length,'editing left an oscillator attached to the old graph');
    A.ok(stopped.every(r => early(r) || (r.ended && r.endTime >= r.stops[0].when - .05)),
      'an unended old source did not receive a real early stop: ' + JSON.stringify(stopped));
    // WebKit can omit an ended callback for a stopped-before-start source.
    // Observe the real context beyond the old natural end, not a fake clock.
    const horizon = Math.max(...initial.map(r => r.stops[0].when));
    await p.waitForFunction(t => __m420qa.audioClock() >= t + .08, horizon);
    A.equal(await player(p), 'idle', 'interrupted preview subsequently credited natural completion');
    idleBeyondPreviousAudio = true;
  }
  return { rows: expected.length, realClock:true, naturallyEnded: !cancel, canceledSources, disconnectedSources, idleBeyondPreviousAudio,
    totalMs:c.step * 3, events:actual.map(({note,on,off}) => [note,Math.round(on),Math.round(off)]) };
}

async function exercise(p, id, c, mode) {
  const initial = (await audioTrace(p)).rows.length;
  const proof = { validRoutes:[], octaveFoil:null, doubleFoil:null, reattackIsolated:false, heldPreview:null, reattackPreview:null };
  for (const [middle,end,notes] of c.routes) {
    const pair = [middle,end];
    const slots = triples(c,pair);
    A.deepEqual(slots.slice(1).map((right,i) => actualCommon(slots[i],right)), notes.map(n => [n]));
    await route(p, pair, ['tie','tie'], mode);
    await result(p, mode, [true,true], [true,true]);
    proof.validRoutes.push({ middle,end,commonMidi:notes });
  }
  A.equal((await audioTrace(p)).rows.length, initial, 'correctness check scheduled sound');
  const held = c.routes[2];
  A.equal(held[2][0], held[2][1], 'fixture lacks a sustained note through both seams');
  const midi = held[2][0];
  const heldProof = await audioWitness(p, c, held, ['tie','tie'], mode);
  A.deepEqual(heldProof.events.filter(x => x[0] === midi), [[midi,0,c.step*3]],
    'one common note must span both seams with no internal attack or stop');
  A.equal(await state(p), statuses.pass, 'audition changed the separately judged result');
  proof.heldPreview = { midi, span:[0,c.step*3], rows:heldProof.rows, natural:heldProof.naturallyEnded };
  await place(p, 'mode-0', 'reattack', mode);
  await result(p, mode, [true,true], [false,true]);
  proof.reattackIsolated = true;
  const broken = await audioWitness(p, c, held, ['reattack','tie'], mode, () => place(p,'mode-0','tie',mode));
  A.deepEqual(broken.events.filter(x => x[0] === midi), [[midi,0,c.step],[midi,c.step,c.step*3]]);
  proof.reattackPreview = { midi, spans:[[0,c.step],[c.step,c.step*3]], rows:broken.rows, canceledSources:broken.canceledSources, disconnectedSources:broken.disconnectedSources,
    idleBeyondPreviousAudio:broken.idleBeyondPreviousAudio };
  A.equal(await state(p), statuses.ready);
  await result(p,mode,[true,true],[true,true]);

  for (const [kind, entry, count] of [['octaveFoil',c.octave,0],['doubleFoil',c.double,2]]) {
    const [middle,end,bad] = entry;
    const pch = triples(c,[middle,end]);
    const exact = actualCommon(pch[bad],pch[bad+1]), pc = commonClasses(pch[bad],pch[bad+1]);
    A.equal(exact.length,count);
    A.ok(pc.length > 0, 'fixture no misleading pitch-class group');
    A.equal(actualCommon(pch[1-bad],pch[2-bad]).length,1,'foil did not isolate the intended seam');
    await route(p,[middle,end],['tie','tie'],mode);
    await result(p,mode,[0,1].map(i => i !== bad),[0,1].map(i => i !== bad || count === 2));
    proof[kind] = { seam:bad, exact, pitchClasses:pc };
  }
  await route(p,c.routes[0],['tie','tie'],mode);
  await result(p,mode,[true,true],[true,true]);
  return proof;
}
async function one(browser, origin, observed, noCanvas) {
  const {p,context} = await fresh(browser, origin, observed, noCanvas), mode = noCanvas ? 'keyboard' : 'touch';
  try {
    A.equal(await annex(p).count(),1,'missing M420 common-tone annex');
    A.equal(await annex(p).getAttribute('open'),null,'optional annex should start closed');
    const old = await previous(p);
    await viewport(p);
    const untouched = await audioTrace(p);
    A.deepEqual(untouched,{contexts:[],rows:[]});
    await fire(summary(p),mode);
    if (noCanvas) {
      A.ok(await q(p, 'fallback').isVisible());
      A.ok(await q(p, 'canvas').isHidden());
      A.equal(await p.evaluate(() => matchMedia('(forced-colors: active)').matches), true);
      await q(p,'case').focus();
      await p.keyboard.press('Tab');
      const ring = await q(p,'slot').evaluate(el => {
        const s = getComputedStyle(el);
        return [el === document.activeElement,el.matches(':focus-visible'),s.outlineStyle,parseFloat(s.outlineWidth)];
      });
      A.ok(ring[0] && ring[1] && ring[2] !== 'none' && ring[3] >= 2,'native Tab requires a visible focus ring');
    } else {
      A.ok(await q(p, 'fallback').isHidden());
    }
    await empty(p);
    const min0 = await fit(p);
    A.equal(await q(p,'case').inputValue(),'guide');
    const guide = await exercise(p,'guide',cases.guide,mode);
    const remembered = await draft(p);
    await q(p,'case').selectOption('transfer');
    await empty(p);
    const min1 = await fit(p);
    const transfer = await exercise(p,'transfer',cases.transfer,mode);
    await viewport(p);
    await fire(q(p,'reset'),mode);
    await empty(p);
    await q(p,'case').selectOption('guide');
    A.deepEqual(await draft(p),remembered,'one case reset erased a distinct guide draft');
    A.equal(await state(p), statuses.pass);
    await q(p,'case').selectOption('transfer');
    await empty(p);
    await noSideEffects(p);
    A.deepEqual(await previous(p),old,'changes leaked into the original lesson');
    const trace = await audioTrace(p);
    A.ok(trace.contexts.length >= 1 && trace.contexts.every(x => x === 'AudioContext' || x === 'webkitAudioContext'));
    const touchProof = await canvasTouches(p);
    const {keys,tabs} = await p.evaluate(() => ({
      keys:__m420qa.enter.filter(k => k?.startsWith('ctb-')).length, tabs:__m420qa.tabs
    }));
    if (noCanvas) A.ok(keys >= 24 && tabs >= 1 && touchProof === 0,'native keyboard path incomplete');
    else A.ok(touchProof >= 14,'missing native stage interaction');

    A.equal((await p.reload())?.status(),200);
    A.equal(await annex(p).getAttribute('open'),null);
    await fire(summary(p),mode);
    A.equal(await q(p,'case').inputValue(),'guide');
    await empty(p);
    await q(p,'case').selectOption('transfer');
    await empty(p);
    A.deepEqual(await audioTrace(p),untouched);
    A.deepEqual(await previous(p),old);
    await noSideEffects(p);
    return { renderer:noCanvas ? 'native-fallback' : 'perspective', minimumHitArea:Math.min(min0,min1),
      touchProof,keyProof:keys,tabSteps:tabs,guide,transfer,independentReset:true,reloadCold:true,
      previousLessonUnchanged:true,storageWrites:0 };
  } finally { await context.close(); }
}

(async () => {
  let browser, local;
  try {
    local = await host();
    browser = await Type.launch({ executablePath:process.env.BROWSER_EXECUTABLE || undefined,
      args:engine === 'chromium' ? ['--disable-dev-shm-usage'] : [] });
    const observed = { errors:[],http:[],external:[],media:[],methods:[] };
    const touch = await one(browser,local.origin,observed,false);
    const keyboard = await one(browser,local.origin,observed,true);
    A.deepEqual(observed,{ errors:[],http:[],external:[],media:[],methods:[] });
    console.log(JSON.stringify({ engine,version:browser.version(),serve:process.env.QA_STATIC_DIR ? 'static' : 'source',
      viewport:[320,568],touch,keyboard,observed,actualOscillatorSchedule:true,listenerOrDeviceVerified:false }));
  } finally {
    await browser?.close();
    if (local?.server.listening) await new Promise((yes,no) => local.server.close(error => error ? no(error) : yes()));
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
