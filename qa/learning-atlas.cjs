const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const root = resolve(__dirname, '..');
  const { FIELD_STUDIES } = await import(pathToFileURL(resolve(root, 'src/field-studies.js')));
  const { atlasRooms, placeRooms } = await import(pathToFileURL(resolve(root, 'src/learning-atlas-model.js')));
  const rooms = placeRooms(atlasRooms(FIELD_STUDIES));
  const port = Number(process.env.QA_PORT || 4279);
  const origin = 'http://127.0.0.1:' + port, url = origin + '/learning-atlas.html';
  const server = process.env.ATLAS_STATIC ?
    spawn('python', ['-u', '-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root }) :
    spawn(process.execPath, ['server.mjs', '--port', String(port)], { cwd: root });
  let browser;
  try {
    await once(server.stdout, 'data');
    browser = await chromium.launch({
      executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      args: ['--disable-dev-shm-usage'],
    });
    const p = await browser.newPage({ viewport: { width: 1440, height: 950 }, reducedMotion: 'reduce' });
    const errors = [];
    p.on('pageerror', (error) => errors.push(error.message));
    await p.goto(url);
    const canvas = p.locator('canvas[data-atlas-renderer=perspective]');
    await canvas.waitFor();
    const visible = await p.locator('#atlas-districts a[data-open]').evaluateAll((list) => list.map((a) => a.dataset.open));
    assert.deepEqual(new Set(visible), new Set(rooms.map(({ id }) => id)));
    assert.equal(visible.length, rooms.length);
    assert.ok(!visible.includes('learning-atlas'));
    const before = await p.locator('#atlas-room').textContent();
    await p.locator('#atlas-next').focus();
    await p.keyboard.press('ArrowRight');
    assert.notEqual(await p.locator('#atlas-room').textContent(), before);
    const clickGate = async (room) => {
      const bounds = await canvas.boundingBox();
      const span = Math.max(7.44, ...rooms.map((r) => Math.abs(r.x)));
      const last = Math.max(9, ...rooms.map((r) => r.z));
      const focal = Math.min(bounds.width * 1.24 / Math.max(1, span / 7.44), bounds.height * 2.82);
      const c = Math.cos(.56), s = Math.sin(.56), dy = 1.17 - (15.9 + Math.max(0,last-22)*.20), dz = room.z - 1.14 + 19.4;
      const depth = dz*c-dy*s;
      await canvas.click({ position: { x: bounds.width/2 + room.x*focal/depth, y: bounds.height*.57 - (dy*c+dz*s)*focal/depth } });
      assert.equal(await p.locator('#atlas-room').textContent(), room.title);
    };
    await clickGate(rooms[0]);
    await p.setViewportSize({ width: 390, height: 900 });
    for (const room of rooms) await clickGate(room);
    await p.setViewportSize({ width: 1440, height: 950 });
    await p.locator('#atlas-districts [data-preview=harmony-forge]').click();
    await p.locator('#atlas-bookmark').click();
    await p.locator('#atlas-rehearsal').click();
    assert.match(await p.locator('#atlas-record').textContent(), /未从图谱打开 · 自记已排练/);
    const previewState = await p.evaluate(() => JSON.parse(localStorage.getItem('overtone-atlas-v1')));
    assert.deepEqual(previewState, { last: null, visits: [], bookmarks: ['harmony-forge'], rehearsals: ['harmony-forge'] });
    assert.equal(await p.locator('#atlas-prereq [data-preview=score-pavilion]').count(), 1);
    if (process.env.ATLAS_SCREENSHOTS) await p.screenshot({ path: '/tmp/learning-atlas-desktop.png', fullPage: true });
    await Promise.all([p.waitForURL('**/harmony-forge.html'), p.locator('#atlas-enter').click()]);
    await p.goBack();
    await p.locator('#atlas-resume').waitFor();
    assert.equal(await p.locator('#atlas-resume').getAttribute('href'), '/harmony-forge.html');
    await p.reload();
    assert.equal(await p.locator('#atlas-bookmark').getAttribute('aria-pressed'), 'true');
    assert.equal(await p.locator('#atlas-rehearsal').getAttribute('aria-pressed'), 'true');
    assert.match(await p.locator('#atlas-record').textContent(), /从图谱打开过/);
    await p.setViewportSize({ width: 390, height: 900 });
    if (process.env.ATLAS_SCREENSHOTS) await p.screenshot({ path: '/tmp/learning-atlas-mobile.png', fullPage: true });
    for (const width of [1440, 390, 320]) {
      await p.setViewportSize({ width, height: 900 });
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    }
    await p.locator('.atlas-privacy summary').click();
    await p.locator('#atlas-clear').click();
    assert.equal(await p.evaluate(() => localStorage.getItem('overtone-atlas-v1')), null);
    assert.equal(await p.locator('#atlas-resume').isVisible(), false);
    const fallback = await browser.newPage();
    await fallback.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
    await fallback.goto(url);
    await fallback.locator('.atlas-fallback').waitFor();
    assert.equal(await fallback.locator('#atlas-districts a[data-open]').count(), rooms.length);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ rooms: rooms.length, manifestOnly: true, canvasPick: true, keyboard: true,
      localResume: true, bookmark: true, selfReportSeparate: true, cleared: true, canvasFallback: true, errors }));
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
