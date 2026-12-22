// Optional integration smoke (Chromium by default; QA_BROWSER=webkit also supported). Install playwright outside the app and run:
// NODE_PATH=/path/to/node_modules BROWSER_EXECUTABLE=/path/to/selected-browser node qa/smoke-field-studies.cjs
const pw = require('playwright');
const engine = process.env.QA_BROWSER || 'chromium';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');

(async () => {
  assert.ok(engine==='chromium'||engine==='webkit','unsupported smoke browser');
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
    browser = await pw[engine].launch({
      executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      ...(engine==='chromium'?{args:['--disable-dev-shm-usage']}:{}),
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
      // Some rooms keep alternate workstations as hidden main nodes. Only
      // the actually exposed main may satisfy the room census.
      const activeMain=p.locator('main:visible');
      await activeMain.waitFor();
      assert.equal(await activeMain.count(),1,`${study.file}: expected exactly one visible main`);
      const details = [];
      for (const width of [1440, 720, 390, 320]) {
        await p.setViewportSize({ width, height: 900 });
        // Some rooms deliberately hide Canvas until their first module mounts it. Main HTML
        // being visible is not evidence that its drawing surface is already initialized.
        // Keep the same geometry assertions and bound this readiness wait per viewport.
        await p.waitForFunction(() => {
          const roots=[...document.querySelectorAll('main')].filter(el=>el.getClientRects().length);
          return roots.length===1 &&
            [...roots[0].querySelectorAll('button, input, select')].some(el=>el.getClientRects().length>0) &&
            [...roots[0].querySelectorAll('canvas, svg')].some(el=>el.getBoundingClientRect().width>80);
        },undefined,{timeout:2500});
        const layout = await activeMain.evaluate(root=>({
          overflow: document.documentElement.scrollWidth-innerWidth,
          controls: [...root.querySelectorAll('button,input,select')].some(el=>el.getClientRects().length>0),
          scene: [...root.querySelectorAll('canvas,svg')].some(el=>el.getBoundingClientRect().width>80),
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
    console.log(JSON.stringify({ engine, engineVersion:browser.version(), scenes, legacyGraduateRoutes: legacy, pageErrors: errors }, null, 2));
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
