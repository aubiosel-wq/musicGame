// Synthetic Web Audio clock and input timestamps; not a device latency measurement.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { resolve } = require('node:path');

(async () => {
  const port = Number(process.env.QA_PORT || 4274);
  const origin = 'http://127.0.0.1:' + port;
  const server = spawn(process.execPath, ['server.mjs', '--port', String(port)], { cwd: resolve(__dirname, '..') });
  let browser;
  try {
    await once(server.stdout, 'data');
    browser = await chromium.launch({
      executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      args: ['--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required'],
    });
    const page = await browser.newPage({ viewport: { width: 390, height: 874 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => {
      const originalStart = OscillatorNode.prototype.start;
      const contextNow = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'currentTime').get;
      AudioContext.prototype.getOutputTimestamp = function () {
        // Browser-output fixture with 26 ms separation, not the actual audio device.
        return { contextTime: Math.max(0, contextNow.call(this) - .03), performanceTime: performance.now() - 4 };
      };
      OscillatorNode.prototype.start = function (at) {
        window.fixtureCtx = this.context;
        (window.fixtureTones ??= []).push({ hz: this.frequency.value, at });
        return originalStart.call(this, at);
      };
    });
    await page.goto(origin + '/concert-hall.html');
    await page.locator('#hall-calibration summary').click();
    const apply = page.locator('[data-cal-apply]');
    assert.equal(await apply.isDisabled(), true);
    await page.locator('[data-cal-start]').click();
    await page.waitForFunction(() => window.fixtureTones?.filter(({ hz }) => hz === 555).length === 10);
    await page.evaluate(async () => {
      const points = window.fixtureTones.filter(({ hz }) => hz === 555).map(({ at }) => at);
      const jitters = [.081, .083, .087, .082, .079, .084, .150, .086, .083, .080];
      const context = window.fixtureCtx;
      for (const [i, at] of points.entries()) {
        const eventSeconds = at + jitters[i];
        while (context.currentTime < eventSeconds + .02)
          await new Promise((r) => setTimeout(r, 8));
        const pair = context.getOutputTimestamp();
        const event = new KeyboardEvent('keydown', { code: 'Space', bubbles: true, cancelable: true });
        Object.defineProperty(event, 'timeStamp', {
          value: pair.performanceTime + (eventSeconds - pair.contextTime) * 1000,
        });
        document.querySelector('[data-cal-tap]').dispatchEvent(event);
      }
    });
    await page.waitForFunction(() => !document.querySelector('[data-cal-apply]').disabled);
    const profile = await page.locator('[data-cal-status]').textContent();
    assert.match(profile, /偏移 \+8\d ms，9\/10/);
    assert.match(profile, /离群样本 1/);
    assert.equal(await apply.isChecked(), false);
    assert.match(await page.locator('.timing-cal-note').textContent(), /未校验实际硬件/);
    await page.locator('[data-mode="guided"]').click();
    const round = async () => {
      await page.evaluate(() => { window.fixtureTones = []; });
      await page.locator('#hall-start').click();
      await page.waitForFunction(() => window.fixtureTones?.length >= 21);
      await page.evaluate(async () => {
        const context = window.fixtureCtx;
        const first = Math.min(...window.fixtureTones.map(({ at }) => at));
        for (const bar of [1, 2]) for (const accent of [0, 2, 4]) {
          const input = first + (bar * 7 + accent) * .36 + .084;
          while (context.currentTime < input + .02)
            await new Promise((r) => setTimeout(r, 8));
          const pair = context.getOutputTimestamp();
          const event = new KeyboardEvent('keydown', { bubbles: true, code: 'Space', cancelable: true });
          Object.defineProperty(event, 'timeStamp', {
            value: pair.performanceTime + (input - pair.contextTime) * 1000,
          });
          document.querySelector('#hall-tap').dispatchEvent(event);
        }
      });
      await page.locator('#hall-feedback').waitFor();
      return page.locator('#hall-summary').textContent();
    };
    const plain = await round();
    assert.match(plain, /命中 6\/6/);
    assert.match(plain, /平均绝对误差 8\d 毫秒/);
    assert.doesNotMatch(plain, /本轮应用/);
    await apply.check();
    const corrected = await round();
    assert.match(corrected, /命中 6\/6/);
    assert.match(corrected, /平均绝对误差 [0-5] 毫秒/);
    assert.match(corrected, /本轮应用跟拍偏移/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    await page.goto(origin + '/score-pavilion.html');
    await page.locator('#sp-calibration summary').click();
    assert.equal(await page.locator('[data-cal-apply]').count(), 0);
    assert.match(await page.locator('#sp-calibration').textContent(), /首音作为参照/);
    await page.locator('[data-cal-start]').click();
    await page.locator('[data-cal-tap]').waitFor();
    await page.locator('#sp-start').click();
    assert.equal(await page.locator('[data-cal-tap]').isDisabled(), true);
    assert.match(await page.locator('#sp-status').textContent(), /等待你的第一个音/);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ profile, plain, corrected, pavilionDiagnosticOnly: true, hardwareVerified: false, errors }));
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
