'use strict';

// Independent mono witness: Web Audio really renders every sample; fixed
// source parameters, envelopes and expected powers are local test literals.
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { resolve } = require('node:path');
const playwright = require('playwright');
const engine = process.env.QA_BROWSER || 'chromium';
assert.ok(['chromium', 'webkit'].includes(engine));
const root = resolve(process.env.QA_STATIC_DIR || resolve(__dirname, '..'));
const origin = 'http://crossfade-power-deck-pcm.test/';
const modules = new Set(['crossfade-power-deck-model.js', 'crossfade-power-deck-audio.js']);
const cases = [
  { id: 'guide', frequency: 240, relationship: 'in-phase', dryCorrelation: 1,
    reference: 'bump', fix: 'linear', linearPower: 1, equalPower: 2 },
  { id: 'transfer', frequency: 320, relationship: 'quadrature', dryCorrelation: 0,
    reference: 'level', fix: 'equal-power', linearPower: .5, equalPower: 1 },
];

(async () => {
  const browser = await playwright[engine].launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined,
    ...(engine === 'chromium' ? { args: ['--disable-dev-shm-usage'] } : {}) });
  try {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    const errors = [];
    await context.route('**/*', async route => {
      const req = route.request();
      if (!req.url().startsWith(origin) || req.method() !== 'GET') {
        errors.push('unexpected request ' + req.method() + ' ' + req.url()); return route.abort();
      }
      const filename = new URL(req.url()).pathname.slice(1);
      if (!filename)
        return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Crossfade PCM witness</title>' });
      if (!modules.has(filename)) { errors.push('unknown module ' + filename); return route.abort(); }
      return route.fulfill({ status: 200, contentType: 'text/javascript', body: await readFile(resolve(root, 'src', filename)) });
    });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    assert.equal((await page.goto(origin)).status(), 200);
    const result = await page.evaluate(async rows => {
      const m = await import('/crossfade-power-deck-model.js');
      const audio = await import('/crossfade-power-deck-audio.js');
      const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
      const rate = 48000, body = 57600, leftGuard = 937, rightGuard = 1251, tol = 1.5e-7;
      const windows = [[4800, 9600], [26400, 31200], [48000, 52800]];
      const fail = (x, label) => { if (!x) throw Error(label); };
      const equal = (x, y) => JSON.stringify(x) === JSON.stringify(y);
      const close = (x, y, label, eps = tol) => fail(Number.isFinite(x) && Math.abs(x - y) <= eps, label + ': ' + x + ' != ' + y);
      const compare = (actual, expected, label, limit = tol) => {
        let max = 0;
        for (let n = 0; n < actual.length; n++) {
          const d = Math.abs(actual[n] - (expected ? expected[n] : 0));
          if (!Number.isFinite(d) || d > limit) throw Error(label + ' frame ' + n + ': ' + d);
          max = Math.max(max, d);
        }
        return max;
      };
      // Three holds interposed with two 0.3-second ramps. Using seconds
      // here makes the rail breakpoints independent of production functions.
      const progress = seconds => seconds < .2 ? 0 : seconds < .5 ? (seconds - .2) / .6 :
        seconds < .7 ? .5 : seconds < 1 ? .5 + (seconds - .7) / .6 : 1;
      const ideal = (row, curve) => Float32Array.from({ length: body }, (_, n) => {
        const phase = (n / rate) * row.frequency * 2 * Math.PI;
        const a = Math.sin(phase) / 5;
        const b = (row.relationship === 'in-phase' ? Math.sin(phase) : Math.cos(phase)) / 5;
        const pos = progress(n / rate);
        const edge = Math.min(1, n / 1200, (body - 1 - n) / 1200);
        if (curve === 'dry-a') return edge * a;
        if (curve === 'dry-b') return edge * b;
        const out = curve === 'linear' ? (1 - pos) * a + pos * b :
          Math.cos(pos * Math.PI / 2) * a + Math.sin(pos * Math.PI / 2) * b;
        return edge * out;
      });
      const energy = (wave, range) => {
        let sum = 0;
        for (let i = range[0]; i < range[1]; i++) sum += wave[i] * wave[i];
        return sum / (range[1] - range[0]);
      };
      const ratio = (name, wave, dry, range, expected) => {
        const value = energy(wave, range) / energy(dry, range);
        close(value, expected, name, 2e-7);
        return Number(value.toFixed(8));
      };
      const correlation = (a, b, range) => {
        let product = 0, aa = 0, bb = 0;
        for (let i = range[0]; i < range[1]; i++) { product += a[i] * b[i]; aa += a[i] ** 2; bb += b[i] ** 2; }
        return product / Math.sqrt(aa * bb);
      };
      const results = [];
      for (const row of rows) {
        const label = row.id;
        const data = m.CASES[row.id];
        fail(data?.frequency === row.frequency && data.relation === row.relationship, label + ' literal model source metadata');
        const blank = m.makeDraft(row.id);
        fail(equal(blank, { curve: null, prediction: null }), label + ' empty work order');
        fail(m.makePreview(row.id, blank, { kind: 'draft' }) === null, label + ' blank draft cannot produce audio');
        const wrongCurve = row.fix === 'linear' ? 'equal-power' : 'linear';
        const wrongPrediction = row.reference === 'bump' ? 'level' : 'bump';
        const draft = (curve, pred) => m.setPrediction(m.setCurve(blank, curve), pred);
        for (const [curve, pred, expected] of [
          [row.fix, row.reference, [true, true, true]],
          [wrongCurve, row.reference, [false, true, false]],
          [row.fix, wrongPrediction, [true, false, false]],
          [wrongCurve, wrongPrediction, [false, false, false]],
        ]) {
          const { curve: c, prediction: p, passed } = m.gradeDraft(row.id, draft(curve, pred));
          fail(equal([c, p, passed], expected), label + ' independent prediction/reference vs correction ' + curve + ' ' + pred);
        }
        const rendered = {};
        let maxError = 0, peak = 0;
        for (const [key, kind, curve, d] of [
          ['dry-a', 'dry-a', 'dry-a', blank], ['dry-b', 'dry-b', 'dry-b', blank],
          ['linear', 'linear', 'linear', blank], ['equal-power', 'equal-power', 'equal-power', blank],
          ['matching-draft', 'draft', row.fix, draft(row.fix, row.reference)],
          ['wrong-draft', 'draft', wrongCurve, draft(wrongCurve, row.reference)],
        ]) {
          const desc = label + '/' + key;
          const plan = m.makePreview(row.id, d, { kind });
          fail(plan?.caseId === row.id && plan.kind === kind && plan.totalFrames === body && plan.sampleRate === rate, desc + ' expected timeline');
          if (!kind.startsWith('dry-')) fail(plan.curve === curve, desc + ' actual chosen fade law');
          const ctx = new Offline(1, leftGuard + body + rightGuard, rate);
          const sample = audio.createCrossfadeBuffer(ctx, plan);
          fail(sample.length === body && sample.sampleRate === rate && sample.numberOfChannels === 1, desc + ' native buffer shape');
          const { source, endTime } = audio.scheduleCrossfadePreview(ctx, ctx.destination, plan, leftGuard / rate);
          fail(source.buffer.length === body && source.buffer.sampleRate === rate, desc + ' scheduled exact native buffer');
          close(endTime, (leftGuard + body) / rate, desc + ' scheduled end', 1e-9);
          const pcm = await ctx.startRendering();
          fail(pcm.sampleRate === rate && pcm.numberOfChannels === 1 && pcm.length === leftGuard + body + rightGuard, desc + ' native render clock');
          const out = pcm.getChannelData(0);
          compare(out.subarray(0, leftGuard), null, desc + ' leading guard', 0);
          compare(out.subarray(leftGuard + body), null, desc + ' trailing guard', 0);
          const actual = out.subarray(leftGuard, leftGuard + body);
          maxError = Math.max(maxError, compare(actual, ideal(row, curve), desc));
          fail(actual[0] === 0 && actual.at(-1) === 0, desc + ' no click-producing nonzero edge');
          for (const x of actual) peak = Math.max(peak, Math.abs(x));
          rendered[key] = actual;
        }
        fail(peak < .29 && peak > .19, label + ' reduced headroom/empty PCM');
        compare(rendered['matching-draft'], rendered[row.fix], label + ' corrected draft identity', 0);
        compare(rendered['wrong-draft'], rendered[wrongCurve], label + ' wrong draft identity', 0);
        const [a, mid, b] = windows;
        const dryA = rendered['dry-a'], dryB = rendered['dry-b'];
        const co = correlation(dryA, dryB, mid);
        close(co, row.dryCorrelation, label + ' measured whole-cycle dry correlation', 1e-7);
        close(energy(dryA, mid), .02, label + ' dry A input power');
        close(energy(dryB, mid), .02, label + ' dry B input power');
        for (const key of ['linear', 'equal-power']) {
          compare(rendered[key].subarray(...a), dryA.subarray(...a), label + '/' + key + ' start is dry A');
          compare(rendered[key].subarray(...b), dryB.subarray(...b), label + '/' + key + ' finish is dry B');
        }
        compare(rendered.linear.subarray(...a), rendered['equal-power'].subarray(...a), label + ' fixture waveform same start', 0);
        compare(rendered.linear.subarray(...b), rendered['equal-power'].subarray(...b), label + ' fixture waveform same finish', 0);
        fail(rendered.linear.subarray(...mid).some((x, i) => Math.abs(x - rendered['equal-power'][mid[0] + i]) > .04),
          label + ' render laws sound different at midpoint, not just on labels');
        const observed = {
          linear: ratio(label + ' linear midpoint power', rendered.linear, dryA, mid, row.linearPower),
          equalPower: ratio(label + ' equal-power midpoint power', rendered['equal-power'], dryA, mid, row.equalPower),
        };
        results.push({ case: label, plans: Object.keys(rendered).length, bodySamples: 6 * body,
          guardSamples: 6 * (leftGuard + rightGuard), maxError, peak,
          dryCorrelation: Number(co.toFixed(10)), midpointRelativePower: observed, identicalEndpoints: true,
          independentGradeAxes: true });
      }
      return results;
    }, cases);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ engine, version: browser.version(), built: !!process.env.QA_STATIC_DIR, sampleRate: 48000, results: result }));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
