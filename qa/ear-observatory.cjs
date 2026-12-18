// Optional Chromium acceptance; see smoke-field-studies.cjs for dependencies.
// The fixture types known answers to verify the UI and audio clock, not for human scoring.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { resolve } = require('node:path');

(async () => {
  const root = resolve(__dirname, '..');
  const { COACHED, TRANSFER, pitchName, audioPlan } = await import(root + '/src/ear-observatory-model.js');
  const port = Number(process.env.QA_PORT || 4248);
  const origin = 'http://127.0.0.1:' + port;
  const server = spawn(process.execPath, ['server.mjs', '--port', String(port)], { cwd: root });
  let browser;
  try {
    const ready = await Promise.race([
      once(server.stdout, 'data').then(([line]) => String(line).includes(origin)),
      once(server, 'exit').then(() => false),
    ]);
    assert.ok(ready, 'local server failed to start');
    browser = await chromium.launch({
      executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      args: ['--disable-dev-shm-usage'],
    });
    const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
    const errors = [];
    p.on('pageerror', (e) => errors.push(String(e)));
    p.on('response', (r) => { if (r.url().startsWith(origin) && r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
    await p.addInitScript(() => {
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (time = 0) {
        (window.obsAudio ||= []).push({ time, hz: this.frequency.value });
        return start.call(this, time);
      };
    });
    await p.goto(origin + '/');
    await p.getByRole("button", { name: "Open navigation" }).tap();
    await p.locator('a[href="./ear-observatory.html"]').click({ timeout: 7000 });
    assert.equal(new URL(p.url()).pathname, '/ear-observatory.html');
    const canvas = p.locator('#obs-canvas');
    await canvas.waitFor();
    const initial = await canvas.evaluate((c) => c.toDataURL());
    await canvas.tap({ position: { x: 190, y: 103 } });
    const selected = p.locator('#obs-timeline button[aria-pressed=true]');
    const canvasPicked = (await selected.getAttribute('data-at')) !== '0';
    assert.ok(canvasPicked, 'touch should select a reconstructed pitch/time position');
    await canvas.focus();
    await p.keyboard.press('ArrowRight');
    await p.keyboard.press('ArrowUp');
    await p.keyboard.press('Enter');
    assert.equal(await p.locator('#obs-timeline button[data-note=start]').count(), 1);
    await p.keyboard.press('Backspace');
    assert.equal(await p.locator('#obs-timeline button[data-note=start]').count(), 0);
    assert.notEqual(initial, await canvas.evaluate((c) => c.toDataURL()));
    assert.ok(await p.locator('#obs-transfer').isDisabled());

    async function writeWork(notes,page=p) {
      for (const { at, pitch, length } of notes) {
        await page.locator('#obs-timeline [data-at="' + at + '"]').tap();
        await page.locator('#obs-pitch').fill(pitchName(pitch));
        await page.locator('#obs-duration').selectOption(String(length));
        await page.locator('#obs-place').tap();
      }
    }
    await p.locator('#obs-coach-show').tap();
    await writeWork(COACHED.notes);
    await p.locator('#obs-submit').tap();
    assert.equal(await p.locator('#obs-result-title').textContent(), '全部对齐');
    assert.ok(await p.locator('#obs-transfer').isEnabled());
    await p.locator('#obs-transfer').tap();
    assert.ok(await p.locator('#obs-submit').isDisabled());
    assert.equal(await p.locator('#obs-feedback').isVisible(), false);
    assert.doesNotMatch(await p.locator('main').innerText(), /G 大调|簧片/);
    const neutral = await canvas.evaluate((c) => c.toDataURL());
    const plan = audioPlan(TRANSFER[0]);
    await p.locator('#obs-target').tap();
    await p.waitForFunction(() => (window.obsAudio?.length ?? 0) > 4);
    const scheduled = await p.evaluate(() => window.obsAudio);
    const t0 = Math.min(...scheduled.map(({ time }) => time));
    assert.equal(scheduled.length, plan.pickup.length + 3 * plan.events.length);
    for (const event of plan.events) {
      const frequency = 440 * 2 ** ((event.pitch - 69) / 12);
      assert.ok(scheduled.some(({ hz, time }) =>
        Math.abs(hz - frequency) < .001 && Math.abs(time - (t0 + event.offset)) < 1e-6));
    }
    // Sample pixels while the first actual notes are sounding and after release.
    await p.waitForTimeout((plan.phraseStart + .35) * 1000);
    assert.equal(await canvas.evaluate((c) => c.toDataURL()), neutral, 'transfer leaked a visual answer');
    await p.getByText('原句已播放完。可以开始写入或重听。', { exact: true }).waitFor({ timeout: 12000 });
    assert.equal(await canvas.evaluate((c) => c.toDataURL()), neutral, 'transfer left a visual answer after release');
    await writeWork(TRANSFER[0].notes);
    await p.locator('#obs-mine').tap();
    await p.getByText('正在试听你的答案。', { exact: true }).waitFor();
    await p.locator('#obs-submit').tap();
    assert.equal(await p.locator('#obs-result-title').textContent(), '全部对齐');
    assert.match(await p.locator('#obs-result-summary').textContent(), /起音 7\/7，音高顺序 7\/7，时值顺序 7\/7；非目标起点 0/);
    assert.ok(await p.locator('#obs-place').isDisabled());
    assert.ok(await p.locator('#obs-next').isVisible());
    await p.locator('#obs-next').tap();
    assert.match(await p.locator('#obs-mode-text').textContent(), /第 2 段/);
    assert.ok(await p.locator('#obs-submit').isDisabled());
    assert.equal(await p.locator('#obs-timeline button[data-note=start]').count(), 0);
    await p.setViewportSize({ width: 320, height: 750 });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 1));
    assert.deepEqual(errors, []);

    const negative=await browser.newPage({viewport:{width:390,height:840},hasTouch:true,reducedMotion:'reduce'});
    negative.on('pageerror',e=>errors.push(e.message));
    await negative.goto(origin+'/ear-observatory.html');
    await negative.locator('#obs-coach-show').tap();
    await writeWork(COACHED.notes,negative);
    await negative.locator('#obs-submit').tap();
    await negative.locator('#obs-transfer').tap();
    await negative.locator('#obs-target').tap();
    await negative.getByText('原句已播放完。可以开始写入或重听。',{exact:true}).waitFor({timeout:12000});
    await writeWork(TRANSFER[0].notes.map(note=>note.at===13?{...note,at:12}:note),negative);
    await negative.locator('#obs-submit').tap();
    assert.equal(await negative.locator('#obs-result-title').textContent(),'逐项对照');
    assert.match(await negative.locator('#obs-result-summary').textContent(),/起音 6\/7，音高顺序 7\/7，时值顺序 7\/7；非目标起点 1/);
    await negative.close();
    const fallback = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await fallback.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
    await fallback.goto(origin + '/ear-observatory.html');
    assert.equal(await fallback.locator('#obs-canvas').isVisible(), false);
    assert.ok(await fallback.locator('#obs-fallback').isVisible());
    assert.ok(await fallback.locator('#obs-place').isEnabled());
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({
      canvasTouchAndKeyboard: true, audioScheduledVerified: true, transferVisualSignatureUnchanged: true,
      transferExactSubmissionAndNext: true, shiftedOnsetKeepsPitchAndDurationCredit: true, mobile320WithoutOverflow: true, noCanvasFallback: true, pageErrors: errors,
    }));
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((err) => { console.error(err); process.exitCode = 1; });
