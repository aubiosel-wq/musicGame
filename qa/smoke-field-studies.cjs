// Optional Chromium integration smoke. Install playwright outside the app and run:
// NODE_PATH=/path/to/node_modules BROWSER_EXECUTABLE=/path/to/chromium node qa/smoke-field-studies.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');

(async () => {
  const { FIELD_STUDIES } = await import(pathToFileURL(resolve(__dirname, '../src/field-studies.js')).href);
  const { GRADUATE_TRACKS } = await import(pathToFileURL(resolve(__dirname, '../src/graduate-courses.js')).href);
  const port = Number(process.env.QA_PORT || 4232);
  const origin = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, ['server.mjs', '--port', String(port)], { cwd: resolve(__dirname, '..') });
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
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const errors = [];
    p.on('pageerror', (e) => errors.push(String(e)));
    p.on('response', (r) => { if (r.url().startsWith(origin) && r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
    const scenes = [];
    for (const study of FIELD_STUDIES) {
      await p.setViewportSize({ width: 1440, height: 900 });
      await p.goto(origin + '/');
      // The sidebar census is independent of optional Campaign shortcuts.
      await p.locator(`#sidebar a[href="./${study.file}"]`).click();
      assert.equal(new URL(p.url()).pathname, '/' + study.file);
      await p.locator('main').waitFor();
      const details = [];
      for (const width of [1440, 720, 390, 320]) {
        await p.setViewportSize({ width, height: 900 });
        // Some rooms deliberately hide Canvas until their first module mounts it. Main HTML
        // being visible is not evidence that its drawing surface is already initialized.
        // Keep the same geometry assertions and bound this readiness wait per viewport.
        await p.waitForFunction(() =>
          Array.from(document.querySelectorAll('main button, main input, main select'))
            .some((el) => el.getClientRects().length > 0) &&
          Array.from(document.querySelectorAll('main canvas, main svg'))
            .some((el) => el.getBoundingClientRect().width > 80),
          undefined, { timeout: 2500 });
        const layout = await p.evaluate(() => ({
          overflow: document.documentElement.scrollWidth - innerWidth,
          controls: Array.from(document.querySelectorAll('main button, main input, main select'))
            .some((el) => el.getClientRects().length > 0),
          scene: Array.from(document.querySelectorAll('main canvas, main svg')).some((el) => el.getBoundingClientRect().width > 80),
        }));
        assert.ok(layout.controls && layout.scene, `${study.file}: missing scene or controls`);
        assert.ok(layout.overflow <= 1, `${study.file} overflows at ${width}px: ${layout.overflow}`);
        details.push(width);
      }
      scenes.push({ id: study.id, widths: details });
    }
    await p.setViewportSize({ width: 1440, height: 900 });
    let legacy = 0;
    for (const track of GRADUATE_TRACKS) for (const mission of track.missions) {
      await p.goto(`${origin}/#graduate/${track.id}/${mission.id}`);
      await p.getByRole('heading', { name: mission.title, exact: true }).first().waitFor({ timeout: 2500 });
      legacy++;
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ scenes, legacyGraduateRoutes: legacy, pageErrors: errors }, null, 2));
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
