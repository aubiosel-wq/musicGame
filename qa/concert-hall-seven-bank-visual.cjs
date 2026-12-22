'use strict';
// Chromium/WebKit; real browser input, native AudioNode scheduling and Canvas, controlled elapsed clock.
// No timing/physical-device inference. QA_APP_ROOT may select a read-only exact build on a separate path.
const A = require('node:assert/strict');
const pw = require('playwright');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { resolve } = require('node:path');
const root = resolve(process.env.QA_APP_ROOT || resolve(__dirname, '..'));
const port = Number(process.env.QA_PORT || 7036);
const origin = 'http://127.0.0.1:' + port;
const engine = process.env.QA_BROWSER || 'chromium';
const mask = [[0, 3, 5], [0, 2, 5], [0, 2, 4]];
const groupNames = ['3 + 2 + 2', '2 + 3 + 2', '2 + 2 + 3'];
const stepOf = bin => bin < 3 ? .28 : .32;
// Begins with the last bin, revisits it before filling the bank, then repeats a draw on an immediate retry.
const trials = [[.92, 5], [.07, 0], [.92, 5], [.51, 3], [.30, 1], [.42, 2], [.73, 4], [.92, 5], [.92, 5]];
const guide = { step: .36, accents: [0, 2, 4], blind: false };
function schedule({ step, accents, blind }) {
  return Array.from({ length: 21 }, (_, i) => {
    const strong = (!blind || i < 7) && accents.includes(i % 7);
    const pitches = strong ? (i >= 7 && i % 7 === 0 ? [155, 433] : [495, 801]) : [320];
    return pitches.map(hz => [Math.round(i * step * 1e6), hz]);
  }).flat();
}

const pointsOf = step => [
  { id: 'preroll', at: -.080, phase: 'before' },
  ...Array.from({ length: 7 }, (_, i) => [
    { id: 'prep-' + i + '-after-edge', at: i * step + .001, phase: 'demo' },
    { id: 'prep-' + i + '-accent-witness', at: (i + .17) * step, phase: 'demo' },
    { id: 'prep-' + i + '-before-next', at: (i + 1) * step - .001, phase: 'demo' },
  ]).flat(),
  ...[7 * step + .001, 7.17 * step, 8.17 * step, 10.17 * step,
    14 * step - .001, 14 * step + .001, 16.17 * step, 21 * step - .001]
    .map((at, i) => ({ id: 'live-' + i, at, phase: 'live' })),
];

async function ready() {
  for (let i = 0; i < 125; i++) {
    if (await fetch(origin + '/').then(r => r.ok).catch(() => false)) return;
    await new Promise(r => setTimeout(r, 50));
  }
  throw Error('Hall test server not ready');
}

async function run(browser, modeSettings) {
  const { name, reducedMotion = 'no-preference', forcedColors = 'none', noCanvas = false } = modeSettings;
  const p = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true, reducedMotion, forcedColors });
  const errors = [], external = [];
  try {
    const forcedRequested = forcedColors === 'active';
    if (forcedRequested && !await p.evaluate(() => matchMedia('(forced-colors: active)').matches)) {
      return { name, unsupported: 'This browser build does not emulate forced-colors:active' };
    }
    p.on('pageerror', error => errors.push(error.message));
    await p.route('**/*', async r => {
      const u = new URL(r.request().url());
      if (u.origin !== origin) { external.push(u.href); return r.abort(); }
      if (u.pathname !== '/src/concert-hall-scene.js') return r.continue();
      const res = await r.fetch(), src = await res.text(), marker = 'export function mountConcertHall';
      A.equal(src.split(marker).length, 2);
      return r.fulfill({ contentType: 'text/javascript; charset=utf-8', body:
        src.replace(marker, 'function nativeMountConcertHall') + `
export function mountConcertHall(canvas) {
  const actual = nativeMountConcertHall(canvas);
  return { ...actual, render(state) {
    const q = window.__sevenBankVisual;
    q.pose = { ...state }; q.frames++;
    return actual.render(state);
  }};
}` });
    });
    await p.addInitScript(({ samples, noCanvas }) => {
      if (noCanvas) {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          return type === '2d' && this.classList.contains('hall-canvas') ? null : get.call(this, type, ...args);
        };
      }
      const q = window.__sevenBankVisual = {
        samples: [...samples], draws: [], starts: [], inputs: [], nativeEvents: [], pose: null, frames: 0,
        rasters: new Map(), doms: new Map(), ctx: null,
      };
      Math.random = () => {
        const value = q.samples[q.draws.length];
        if (value === undefined) throw Error('Unexpected extra app draw');
        q.draws.push(value); return value;
      };
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (at = 0, ...args) {
        const out = start.call(this, at, ...args);
        q.ctx = this.context; q.starts.push({ at, hz: this.frequency.value });
        return out;
      };
      for (const key of ['pointerdown', 'keydown']) document.addEventListener(key, e => {
        if (!e.isTrusted || !q.clock || !e.target.closest?.('#hall-tap')) return;
        if (key === 'pointerdown' ? e.pointerType !== 'touch' : e.code !== 'Space') return;
        q.clock.stamp = e.timeStamp;
        q.inputs.push({ key, ms: Math.round((q.clock.at - q.starts[0].at) * 1000) });
      }, true);
      for (const key of ['pointerdown', 'click', 'keydown', 'keyup']) document.addEventListener(key, e => {
        if (!e.isTrusted || !q.clock || !e.target.closest?.('#hall-tap')) return;
        q.nativeEvents.push({ key, code: e.code ?? null, pointer: e.pointerType ?? null,
          detail: e.detail, ms: Math.round((q.clock.at - q.starts[0].at) * 1000), canceled: e.defaultPrevented });
      });
      q.freeze = () => {
        if (!q.ctx || q.clock) return;
        const ctx = q.ctx;
        q.clock = { at: ctx.currentTime, stamp: null };
        Object.defineProperties(ctx, {
          currentTime: { configurable: true, get: () => q.clock.at },
          getOutputTimestamp: { configurable: true, value: () => ({
            contextTime: q.clock.at, performanceTime: q.clock.stamp ?? 0,
          }) },
        });
      };
      q.restore = () => {
        if (!q.clock) return;
        delete q.ctx.currentTime; delete q.ctx.getOutputTimestamp; delete q.clock;
      };
    }, { samples: trials.map(([value]) => value), noCanvas });

    const f = name => p.locator('#hall-' + name);
    const selectMode = key => p.locator('[data-mode="' + key + '"]');
    const canvas = p.locator('.hall-canvas');
    await p.goto(origin + '/concert-hall.html');
    A.equal(await f('status').getAttribute('role'), 'status');
    A.equal(await canvas.getAttribute('aria-hidden'), 'true');
    A.equal(await canvas.isHidden(), noCanvas, name + ' canvas capability');
    A.equal(await canvas.getAttribute('data-hall-renderer'), noCanvas ? 'unavailable' : 'perspective');
    A.equal(await selectMode('transfer').isDisabled(), true);
    A.equal(await p.locator('[data-cal-apply]').isChecked(), false);
    A.equal(await p.evaluate(() => document.documentElement.scrollWidth === innerWidth), true);
    for (const control of [selectMode('guided'), selectMode('transfer')]) {
      const r = await control.boundingBox();
      A.ok(r.width >= 44 && r.height >= 44, JSON.stringify(r));
    }

    async function start(recipe, draws) {
      await p.evaluate(() => {
        const q = __sevenBankVisual; q.starts = []; q.inputs = []; q.nativeEvents = []; q.freeze();
      });
      await f('start').press('Enter');
      await p.waitForFunction(() => __sevenBankVisual.starts.length >= 21);
      const native = await p.evaluate(() => {
        const q = __sevenBankVisual; q.freeze();
        const t0 = q.starts[0].at;
        return { draws: [...q.draws], state: q.ctx.state, schedule: q.starts.map(e => [Math.round((e.at - t0) * 1e6), e.hz]) };
      });
      A.equal(native.state, 'running');
      A.deepEqual(native.draws, draws, name + ': inaccurate draws, or consumed during guide/menu');
      A.deepEqual(native.schedule, schedule(recipe), name + ': authored native onset/timbre path');
      A.equal(await f('tap').evaluate(el => el === document.activeElement), true);
    }

    const seek = at => p.evaluate(t => {
      const q = __sevenBankVisual; q.clock.at = q.starts[0].at + t; q.clock.stamp = null;
    }, at);
    async function perform(recipe, withTouch = false) {
      const targets = [7, 14].flatMap(base => recipe.accents.map(i => (base + i) * recipe.step));
      let tapRect = null;
      for (const at of targets) {
        await seek(at);
        if (withTouch) {
          const tap = f('tap'); await tap.scrollIntoViewIfNeeded();
          tapRect = await tap.evaluate(el => {
            const r = el.getBoundingClientRect(), x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
            return { x, y, w: r.width, h: r.height, direct: document.elementFromPoint(x, y)?.closest('button') === el };
          });
          A.ok(tapRect.direct && tapRect.w >= 44 && tapRect.h >= 44, JSON.stringify(tapRect));
          await p.touchscreen.tap(tapRect.x, tapRect.y);
        } else await p.keyboard.press('Space');
      }
      const taps = await p.evaluate(() => __sevenBankVisual.inputs);
      A.deepEqual(taps, targets.map(t => ({
        key: withTouch ? 'pointerdown' : 'keydown', ms: Math.round(t * 1000),
      })));
      await seek(21 * recipe.step + .025);
      await f('feedback').waitFor({ state: 'visible' });
      const summary = await f('summary').textContent(), title = await f('results-title').textContent();
      A.match(summary, /命中 6\/6；多击 0 次；平均绝对误差 0 毫秒/, JSON.stringify({ summary, events: await p.evaluate(() => __sevenBankVisual.nativeEvents) }));
      A.match(title, /已通过/);
      if (recipe.blind) A.ok(summary.includes('本轮分组 ' + groupNames[recipe.bin % 3]), summary);
      await p.evaluate(() => __sevenBankVisual.restore());
      return { summary, tapRect };
    }

    async function samples(points) {
      // Pixel observations are a visible test. Start/results can scroll elsewhere.
      if (!noCanvas) {
        const scene = await canvas.evaluate(async c => {
          c.scrollIntoView({block:'center', behavior:'instant'});
          return new Promise((resolve,reject) => {
            const timer=setTimeout(()=>{observer.disconnect();reject(Error('No visible canvas intersection witness'));},3000);
            const observer=new IntersectionObserver(entries=>{
              const e=entries.at(-1),r=c.getBoundingClientRect();
              if(!e?.isIntersecting||r.bottom<=0||r.top>=innerHeight||r.right<=0||r.left>=innerWidth)return;
              clearTimeout(timer);observer.disconnect();
              resolve({top:r.top,bottom:r.bottom,height:r.height,viewport:innerHeight,intersection:e.intersectionRatio});
            });
            observer.observe(c);
          });
        });
        A.ok(scene.height>0&&scene.top<scene.viewport&&scene.bottom>0&&scene.intersection>0,JSON.stringify(scene));
      }
      return p.evaluate(async ({ points, noCanvas }) => {
        const q = __sevenBankVisual, canvas = document.querySelector('.hall-canvas'), main = document.querySelector('.hall-main');
        const intern = (m, value) => { if (!m.has(value)) m.set(value, m.size + 1); return m.get(value); };
        const dom = () => {
          // Accessibility-facing text and attributes only: a prior completed result can
          // remain in the DOM while its entire feedback region is hidden during a retry.
          const visible = x => !x.closest('[hidden],[aria-hidden="true"]') && x.getClientRects().length > 0 &&
            getComputedStyle(x).visibility !== 'hidden';
          const attrs = [...main.querySelectorAll('*')].filter(visible).map(x => [
            x.tagName,
            [...x.attributes].map(a => [a.name, a.value]),
            x.matches('button,input') ? [x.disabled === true, x.checked === true] : null,
          ]);
          return JSON.stringify([main.innerText.replace(/\s+/g, ' ').trim(), attrs]);
        };
        const out = [];
        for (const sample of points) {
          const before = q.frames; q.clock.at = q.starts[0].at + sample.at; q.clock.stamp = null;
          await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          const data = noCanvas ? null : canvas.toDataURL();
          const read = id => document.getElementById('hall-' + id).textContent;
          out.push({
            id: sample.id, phase: sample.phase, at: sample.at,
            appFrame: q.frames > before, pose: q.pose,
            pixels: data ? intern(q.rasters, data) : null, size: data?.length ?? 0,
            dom: intern(q.doms, dom()), phaseText: read('phase'), status: read('status'),
            feedbackHidden: document.getElementById('hall-feedback').hidden,
          });
        }
        return out;
      }, { points, noCanvas });
    }

    await selectMode('guided').press('Enter');
    await start(guide, []);
    const guided = await samples([0, 1, 2, 3, 4, 5, 6].map(i => ({ id: 'guide-' + i, phase: 'demo', at: (i + .17) * .36 })));
    A.deepEqual(guided.map(r => r.pose.groupA > .07), [true, false, true, false, true, false, false]);
    A.deepEqual(guided.map(r => r.pose.groupB > .07), [false, true, false, true, false, true, true]);
    const guideResult = await perform(guide);
    A.equal(await selectMode('transfer').isDisabled(), false);
    const byStep = new Map(), observed = [];
    let touchRect = null;

    for (const [k, [, bin]] of trials.entries()) {
      // Explicit re-entry resets the pre-roll scene; the very last retry deliberately
      // uses its real completion CTA to witness no shuffle-exhaustion or attempt cycling.
      if (k < trials.length - 1) await selectMode('transfer').press('Enter');
      else {
        await f('conduct-recovery-action').press('Enter');
        A.equal(await p.evaluate(() => document.activeElement.id), 'hall-start');
        A.equal(await p.evaluate(() => __sevenBankVisual.draws.length), k);
      }
      A.equal(await f('feedback').isHidden(), true);
      A.doesNotMatch(await f('instructions').textContent(), /[23]\s*\+\s*[23]\s*\+\s*[23]/);
      const step = stepOf(bin), recipe = { step, accents: mask[bin % 3], blind: true, bin };
      await start(recipe, trials.slice(0, k + 1).map(([value]) => value));
      // The immediate repeat starts after the CTA, not a manual menu selection.
      // Its pre-roll role/phase is checked below; comparing it with e.g. the first
      // menu-start would compare different intentional readiness text if changed.
      const rows = await samples(pointsOf(step));
      for (const row of rows) {
        const detail = JSON.stringify({ name, bin, k, row });
        A.ok(row.feedbackHidden && (noCanvas ? row.pixels === null : row.size > 300), detail);
        A.doesNotMatch(row.status + row.phaseText, /[23]\s*\+\s*[23]\s*\+\s*[23]/);
        A.equal(row.pose.reducedMotion, reducedMotion === 'reduce', detail);
        A.equal(row.pose.groupA, 0, detail);
        A.equal(row.pose.groupB, 0, detail);
        A.equal(row.pose.finish, false, detail);
        if (row.phase === 'before') {
          A.equal(row.phaseText, '待命', detail);
          A.equal(row.pose.running, false, detail);
          A.equal(row.pose.pulse, 0, detail);
        } else {
          A.ok(row.appFrame, detail);
          if (row.phase === 'demo') {
            A.equal(row.phaseText, '预备小节', detail);
            A.match(row.status, /准备击拍/);
            A.doesNotMatch(row.status, /不计分|不记分/);
            A.ok(row.pose.running && Math.abs(row.pose.pulse - row.at / (7 * step)) < 1e-9, detail);
          } else {
            A.equal(row.phaseText, '独立击拍', detail);
            A.match(row.status, /独立击拍开始/);
            A.equal(row.pose.running, false, detail);
            A.equal(row.pose.pulse, 0, detail);
          }
        }
      }
      const prep = rows.filter(r => r.phase === 'demo');
      const live = rows.filter(r => r.phase === 'live');
      const prepFrames = new Set(prep.map(r => r.pixels)).size;
      const liveFrames = new Set(live.map(r => r.pixels)).size;
      if (!noCanvas) A.ok(reducedMotion === 'reduce' ? prepFrames === 1 : prepFrames >= 7);
      A.equal(liveFrames, 1);
      const signature = rs => rs.map(({ id, dom, pixels }) => [id, dom, pixels]);
      const sameTempo = byStep.get(step);
      if (!sameTempo) byStep.set(step, rows);
      else {
        const relevant = k === trials.length - 1 ? row => row.phase !== 'before' : () => true;
        A.deepEqual(signature(rows.filter(relevant)), signature(sameTempo.filter(relevant)),
          name + ': visible DOM/ARIA or true Canvas bytes vary with grouping at identical elapsed time; step=' + step + ' bin=' + bin);
      }
      const result = await perform(recipe, k === 0);
      if (result.tapRect) touchRect = result.tapRect;
      observed.push({ bin, step, prepFrames, liveFrames, preSamples: 1, demoSamples: prep.length, liveSamples: live.length });
    }
    A.deepEqual(errors, []);
    A.deepEqual(external, []);
    A.equal(await p.evaluate(() => document.documentElement.scrollWidth === innerWidth), true);
    return { name, forcedColors: forcedRequested, noCanvas, nativeTouch: touchRect, guided: guideResult.summary,
      banks: observed, nativeScheduled: true, controlledClock: true, hardwareVerified: false };
  } finally {
    await p.close();
  }
}

(async () => {
  const server = spawn(process.execPath, ['server.mjs'], { cwd: root, env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  let browser;
  try {
    await ready();
    browser = await pw[engine].launch({
      executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      ...(engine === 'chromium' ? { args: ['--no-sandbox'] } : {}),
    });
    const configs = [
      { name: 'normal' }, { name: 'reduced', reducedMotion: 'reduce' }, { name: 'forced', forcedColors: 'active' },
      { name: 'no-canvas', noCanvas: true },
    ];
    const filter = process.env.QA_VIS_MODE;
    if (filter) A.ok(configs.some(({ name }) => name === filter), 'Unknown QA_VIS_MODE');
    for (const options of configs.filter(({ name }) => !filter || name === filter)) {
      console.log(JSON.stringify({ engine, version: browser.version(), ...await run(browser, options) }));
    }
  } finally {
    if (browser) await browser.close();
    if (server.exitCode === null) { server.kill(); await once(server, 'exit'); }
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
