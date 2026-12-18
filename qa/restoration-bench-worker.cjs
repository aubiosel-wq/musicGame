const playwright = require('playwright');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { resolve } = require('node:path');

(async () => {
  const port = Number(process.env.QA_PORT || 4493), origin = 'http://127.0.0.1:' + port;
  const server = spawn(process.execPath, ['server.mjs', '--port', String(port)], { cwd: resolve(__dirname, '..') });
  const engine = process.env.QA_ENGINE || 'chromium';
  let browser;
  try {
    await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw new Error('Server did not start'); })]);
    browser = await playwright[engine].launch({
      executablePath: process.env.BROWSER_EXECUTABLE || undefined,
      ...(engine === 'chromium' ? { args: ['--disable-dev-shm-usage'] } : {}),
    });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
    const url = origin + '/restoration-bench.html?worker-fixture=1';
    const errors = [], network = [], workers = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => network.push([request.method(), request.url()]));
    page.on('worker', (worker) => workers.push(worker.url()));
    await page.route(url, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body>Restoration Worker fixture</body></html>' }));
    await page.goto(url);
    const cpuThrottle = Number(process.env.QA_CPU_THROTTLE || 1);
    if (engine === 'chromium' && cpuThrottle > 1) {
      const session = await page.context().newCDPSession(page);
      await session.send('Emulation.setCPUThrottlingRate', { rate: cpuThrottle });
    }
    const result = await page.evaluate(async () => {
      const { restorationWorkerClient } = await import('/src/restoration-bench-worker-client.js');
      const { prepareRestoration, processRestoration } = await import('/src/restoration-bench-worker.js');
      const { ROOMS, WINDOW_SECONDS, exportWave } = await import('/src/restoration-bench-model.js');
      const client = restorationWorkerClient();
      const hash = async (bytes) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
        (n) => n.toString(16).padStart(2, '0')).join('');
      const json = (value) => JSON.stringify(value);
      const sameSamples = (a, b) => a.length === b.length && a.every((channel, side) => {
        const other = b[side];
        return channel.length === other.length && channel.every((value, i) => Object.is(value, other[i]));
      });
      const fixture = [];
      let request = 0, previousRoom;
      for (const [i, room] of Object.values(ROOMS).entries()) {
        const response = await fetch(room.asset);
        if (!response.ok) throw new Error('Unable to fetch local PCM clip');
        const bytes = await response.arrayBuffer();
        const sourceHash = await hash(bytes);
        if (sourceHash !== room.sha256) throw new Error('Bad fixture source hash');
        const tags = { generation: i + 1, roomId: room.id };
        const precise = {
          frequency: room.hum, intensity: 'balanced', patch: 'precise', lowpass: false,
          windows: room.clicks.map(({ time }) => Math.floor(time / WINDOW_SECONDS)),
        };
        const prior = previousRoom && client.process({ ...previousRoom.tags, request: ++request, options: previousRoom.precise })
          .then(() => 'incorrectly applied', (error) => error.name);
        const playback = await client.load({ ...tags, request: ++request, bytes });
        const cancelledRoom = prior ? await prior : null;
        previousRoom = { tags, precise };
        const before = prepareRestoration(room, bytes);
        const assetIntact = await hash(bytes) === sourceHash;
        const asReceived = json([playback.rawWave, playback.rawSpectrum, playback.peaks]);
        const matchesInitial = asReceived === json([before.rawWave, before.rawSpectrum, before.peaks]);
        const cancelled = client.process({ ...tags, request: ++request, options: { ...precise, lowpass: true } })
          .then(() => 'incorrectly applied', (error) => error.name);
        client.cancelProcess();
        const cancelledRequest = await cancelled;
        const runs = [];
        for (const options of [precise, { ...precise, frequency: 0, patch: 'wide', lowpass: true }, precise]) {
          let mainThreadTasks = 0, frames = 0, done = false, frame;
          const pulse = () => { if (!done) { frames++; frame = requestAnimationFrame(pulse); } };
          const timer = setInterval(() => { mainThreadTasks++; }, 0);
          frame = requestAnimationFrame(pulse);
          const start = performance.now();
          let actual;
          try { actual = await client.process({ ...tags, request: ++request, options }); }
          finally { done = true; clearInterval(timer); cancelAnimationFrame(frame); }
          const wallMs = +(performance.now() - start).toFixed(1);
          const expected = processRestoration(room, before.clean, before.raw, options);
          const pcmIdentical = sameSamples(actual.wet, expected.wet)
            && await hash(exportWave(actual.wet)) === await hash(exportWave(expected.wet));
          const gradingIdentical = json(actual.stats) === json(expected.stats) && json(actual.patched) === json(expected.patched);
          const plotIdentical = json(actual.wetWave) === json(expected.wetWave) && json(actual.wetSpectrum) === json(expected.wetSpectrum);
          runs.push({ pcmIdentical, gradingIdentical, plotIdentical, passed: actual.stats.passed, mainThreadTasks, frames, wallMs });
        }
        fixture.push({
          room: room.id, cancelledRoom, cancelledRequest, assetIntact, matchesInitial,
          playbackIntact: sameSamples(playback.clean, before.clean) && sameSamples(playback.raw, before.raw),
          runs,
        });
      }
      client.reset();
      return fixture;
    });
    for (const [i, room] of result.entries()) {
      assert.equal(room.cancelledRoom, i ? 'AbortError' : null);
      assert.equal(room.cancelledRequest, 'AbortError');
      assert.ok(room.assetIntact && room.matchesInitial && room.playbackIntact);
      assert.deepEqual(room.runs.map((run) => run.passed), [true, false, true]);
      assert.ok(room.runs.every((run) => run.pcmIdentical && run.gradingIdentical && run.plotIdentical));
      assert.ok(room.runs.some(({ mainThreadTasks }) => mainThreadTasks > 0), 'main thread must process tasks while its worker result is pending');
    }
    assert.ok(workers.filter((url) => url.endsWith('/src/restoration-bench-worker.js')).length >= 2);
    assert.ok(network.every(([method, url]) => method === 'GET' && new URL(url).origin === origin));
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ engine, cpuThrottle, workers: workers.length, errors, result }));
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
