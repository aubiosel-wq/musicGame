'use strict';
// Native Canvas writes at controlled software times; not FPS or physical-device evidence.
const A = require('node:assert/strict');
const pw = require('playwright');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { resolve } = require('node:path');
const root = resolve(process.env.QA_APP_ROOT || resolve(__dirname, '..'));
const port = Number(process.env.QA_PORT || 6989);
const origin = 'http://127.0.0.1:' + port;
const engine = process.env.QA_BROWSER || 'chromium';
const old = process.env.QA_EXPECT_OLD === '1';
const wood = [155, 433], bell = [495, 801];
const events = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();
const stamp = (i, step, hz) => hz.map(h => [Math.round(i * step * 1e6), h]);
const seven = (step, slots, blind) => events(21, i => stamp(i, step,
  (!blind || i < 7) && slots.includes(i % 7) ? (i >= 7 && i % 7 === 0 ? wood : bell) : [320]));
const poly = (step, blind) => events(24, i => [
  ...stamp(i, step, [320]),
  ...((!blind || i < 12) && (blind ? [1, 3, 5] : [0, 2, 4]).includes(i % 6) ? stamp(i, step, wood) : []),
  ...((!blind || i < 12) && (blind ? [1, 4] : [0, 3]).includes(i % 6) ? stamp(i, step, bell) : []),
]);
(async () => {
  const srv = spawn(process.execPath, ['server.mjs'], { cwd: root, env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 125; i++) {
      if (await fetch(origin + '/').then(r => r.ok).catch(() => false)) break;
      if (i === 124) throw Error('server not ready');
      await new Promise(r => setTimeout(r, 50));
    }
    browser = await pw[engine].launch({
      executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      ...(engine === 'chromium' ? { args: ['--no-sandbox'] } : {}),
    });
    const p = await browser.newPage({ viewport: { width: 320, height: 568 }, reducedMotion: 'no-preference' });
    const errors = [], external = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.route('**/*', async r => {
      const u = new URL(r.request().url());
      if (u.origin !== origin) { external.push(u.href); return r.abort(); }
      if (u.pathname !== '/src/concert-hall-scene.js') return r.continue();
      const res = await r.fetch(), src = await res.text(), mark = 'export function mountConcertHall';
      A.equal(src.split(mark).length, 2);
      return r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: src.replace(mark, 'function actualMountConcertHall') +
        '\nexport function mountConcertHall(c){const s=actualMountConcertHall(c);return {...s,render(v){window.probe.states++;window.probe.pose=v;return s.render(v);}}}' });
    });
    await p.addInitScript(() => {
      const q = window.probe = { states: 0, pose: null, draws: [], starts: [], keys: [] };
      const draw = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (...a) {
        const result = draw.apply(this, a);
        if (this.canvas.classList.contains('hall-canvas')) q.draws.push([this.canvas.width, this.canvas.height]);
        return result;
      };
      const native = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (at = 0, ...a) {
        const result = native.call(this, at, ...a);
        q.ctx = this.context; q.starts.push({ at, hz: this.frequency.value });
        return result;
      };
      document.addEventListener('keydown', e => {
        if (!e.isTrusted || !q.clock || !['Space', 'KeyF', 'KeyJ'].includes(e.code) || !e.target.closest?.('#hall-tap,[data-pad]')) return;
        q.clock.stamp = e.timeStamp;
        q.keys.push([e.code, Math.round((q.clock.time - q.starts[0].at) * 1000)]);
      }, true);
    });
    const f = name => p.locator('#hall-' + name);
    const mode = key => p.locator('[data-mode="' + key + '"]');
    const canvas = p.locator('.hall-canvas');
    await p.goto(origin + '/concert-hall.html');
    await canvas.waitFor({ state: 'visible' });
    A.equal(await mode('transfer').isDisabled(), true);
    A.equal(await mode('poly-transfer').isDisabled(), true);
    const counts = () => p.evaluate(() => [probe.states, probe.draws.length]);
    const set = t => p.evaluate(t => { probe.clock.time = probe.starts[0].at + t; probe.clock.stamp = null; }, t);
    const restore = () => p.evaluate(() => { delete probe.ctx.currentTime; delete probe.ctx.getOutputTimestamp; delete probe.clock; });
    const picture = () => p.evaluate(async () => {
      const data = document.querySelector('.hall-canvas').toDataURL();
      if (data.length < 1000) throw Error('Canvas not painted');
      const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
      return Array.from(new Uint8Array(h), x => x.toString(16).padStart(2, '0')).join('');
    });
    const at = t => p.evaluate(async t => {
      const q = probe, c = document.querySelector('.hall-canvas'), before = q.draws.length;
      q.clock.time = q.starts[0].at + t; q.clock.stamp = null;
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      return { pose: q.pose, size: [c.width, c.height], writes: q.draws.length - before };
    }, t);
    const neutral = ({ pose: s }) => A.ok(s && !s.running && !s.finish && !s.reducedMotion &&
      s.pulse === 0 && s.groupA === 0 && s.groupB === 0, JSON.stringify(s));
    async function begin(button, expected, witness = 0) {
      await p.evaluate(() => { probe.starts = []; probe.keys = []; });
      await f(button).press('Enter');
      await p.waitForFunction(n => probe.starts.length === n, expected.length);
      if (witness) await p.waitForFunction(d => probe.ctx.state === 'running' &&
        probe.ctx.currentTime > probe.starts[0].at + d, witness);
      const observed = await p.evaluate(() => {
        const q = probe, c = q.ctx;
        q.clock = { time: c.currentTime, stamp: null };
        Object.defineProperties(c, {
          currentTime: { configurable: true, get: () => q.clock.time },
          getOutputTimestamp: { configurable: true, value: () => ({ contextTime: q.clock.time, performanceTime: q.clock.stamp ?? 0 }) },
        });
        return q.starts.map(({ at, hz }, _, a) => [Math.round((at - a[0].at) * 1e6), hz]);
      });
      A.deepEqual(observed, expected);
    }
    async function tap(t, key = 'Space') { await set(t); await p.keyboard.press(key); }
    async function complete(t) {
      await set(t); await f('feedback').waitFor({ state: 'visible' }); await restore();
      return f('summary').textContent();
    }
    async function quiet(t, phase, digest) {
      const before = await counts();
      for (let i = 1; i <= 12; i++) neutral(await at(t + i * .045));
      const end = await counts(), calls = end[0] - before[0], writes = end[1] - before[1];
      A.ok(calls >= 12, JSON.stringify({ phase, calls, writes }));
      A.equal(writes, old ? calls : 0, JSON.stringify({ phase, calls, writes }));
      A.equal(await picture(), digest, phase + ' changed pixels');
      return { phase, calls, writes };
    }
    await mode('guided').press('Enter');
    await begin('start', seven(.36, [0, 2, 4], false));
    for (const t of [2.52, 3.24, 3.96, 5.04, 5.76, 6.48]) await tap(t);
    A.match(await complete(7.65), /命中 6\/6；多击 0/);
    await mode('transfer').press('Enter');
    if (!old) await p.evaluate(()=>{const random=Math.random.bind(Math);let first=true;Math.random=()=>{if(first){first=false;return .5/6;}return random();};});
    await begin('start', seven(old ? .29 : .28, [0, 3, 5], true), .025);
    await canvas.scrollIntoViewIfNeeded();
    const prep = [];
    for (const t of [.2, .69, 1.16]) {
      const s = await at(t); A.ok(s.pose.running && s.pose.groupA === 0 && s.pose.groupB === 0);
      prep.push(await picture());
    }
    A.equal(new Set(prep).size, 3);
    const scored = await at(2.10); neutral(scored);
    if (!old) A.equal(scored.writes, 1);
    const neutral7 = await picture();
    A.notEqual(neutral7, prep.at(-1));
    const q = [await quiet(2.10, 'seven-scored', neutral7)];
    const beforeResize = (await counts())[1];
    await p.setViewportSize({ width: 390, height: 568 });
    await p.waitForFunction(w => document.querySelector('.hall-canvas').width !== w, scored.size[0]);
    const size = await canvas.evaluate(c => [c.width, c.height]);
    const draws = await p.evaluate(from => probe.draws.slice(from), beforeResize);
    A.notDeepEqual(size, scored.size);
    if (!old) A.deepEqual(draws, [size]); else A.ok(draws.some(s => s.join() === size.join()));
    const resized7 = await picture(); A.notEqual(resized7, neutral7);
    q.push(await quiet(2.70, 'seven-after-resize', resized7));
    for (const t of old ? [3.48, 4.06, 4.93, 5.51] : [3.36, 3.92, 4.76, 5.32]) await tap(t);
    const score = await complete(6.31); A.match(score, /命中 4\/6；多击 0.*3 \+ 2 \+ 2/);
    const finish = await picture(); A.notEqual(finish, resized7);
    await mode('poly-guided').press('Enter');
    await begin('poly-start', poly(.31, false));
    for (const [i, key] of [[12, 'Space'], [14, 'f'], [15, 'j'], [16, 'f'], [18, 'Space'], [20, 'f'], [21, 'j'], [22, 'f']]) await tap(i * .31, key);
    A.match(await complete(7.55), /A 命中 6\/6.*B 命中 4\/4.*合拍 2\/2/);
    await mode('poly-transfer').press('Enter');
    await begin('poly-start', poly(.27, true), .285);
    await canvas.scrollIntoViewIfNeeded();
    neutral(await at(3.35));
    const neutralPoly = await picture();
    q.push(await quiet(3.35, 'poly-before-player', neutralPoly));
    await tap(3.98, 'f');
    const bright = await at(4.01);
    A.ok(!bright.pose.running && bright.pose.groupA > .75 && bright.pose.groupB === 0);
    const hit = await picture(); A.notEqual(hit, neutralPoly);
    const fade = await at(4.092); A.ok(!fade.pose.running && fade.pose.groupA > .2 && fade.pose.groupA < .6);
    const faded = await picture(); A.notEqual(faded, hit); A.notEqual(faded, neutralPoly);
    const faint = await at(4.156); A.ok(!faint.pose.running && faint.pose.groupA > 0 && faint.pose.groupA < .07 && faint.writes > 0);
    const release = await at(4.21); neutral(release);
    if (!old) A.equal(release.writes, 1);
    A.equal(await picture(), neutralPoly);
    q.push(await quiet(4.21, 'poly-after-player', neutralPoly));
    const own = await p.evaluate(() => ({
      sounds: probe.starts.slice(44).map(x => [Math.round((x.at - probe.starts[0].at) * 1e6), x.hz]), keys: probe.keys,
    }));
    A.deepEqual(own.sounds, wood.map(hz => [3987000, hz])); A.deepEqual(own.keys, [['KeyF', 3980]]);
    await f('poly-start').press('Enter'); await restore(); A.ok(await f('feedback').isHidden());
    A.deepEqual(errors, []); A.deepEqual(external, []);
    console.log(JSON.stringify({ engine, version: browser.version(), old, quiet: q, size0: scored.size, size1: size,
      rasters: { prep, neutral7, resized7, finish, neutralPoly, hit, faded }, score, own,
      nativeStarts: { sevenGuided: 30, sevenBlind: 24, polyGuided: 64, polyBlind: 44 }, hardwareVerified: false }));
  } finally {
    await browser?.close();
    if (srv.exitCode === null) { srv.kill(); await once(srv, 'exit'); }
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
