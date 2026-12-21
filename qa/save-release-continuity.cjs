'use strict';

// Opt-in: both committed source checkouts must already have been built (npm run build).
// A fresh loopback origin and a disposable browser context are used. No user profile is read.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { readFile, realpath } = require('node:fs/promises');
const { createServer } = require('node:http');
const path = require('node:path');

const usage = 'usage: node qa/save-release-continuity.cjs <old-checkout> <old-commit-sha> <candidate-checkout> <candidate-commit-sha>';
const aid = 'overtone-academy-v1';
const atlasId = 'overtone-atlas-v1';
const room = 'vowel-resonance-bridge';
const receiptId = 'overtone-practice-receipt-v1:' + room + ':guide';
const atlasPath = '/learning-atlas.html';
const roomPath = '/' + room + '.html';
const title = '《回程练习》 · release continuity A&B';
const studio = '回程录音棚 · studio A&B';
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2',
};

const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], {
  encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
}).trim();

async function readBuild(checkout, expectedHead) {
  assert.match(expectedHead ?? '', /^[0-9a-f]{40}$/, 'supply a full lowercase Git commit SHA');
  const cwd = await realpath(checkout);
  assert.equal(await realpath(git(cwd, 'rev-parse', '--show-toplevel')), cwd, 'supply the checkout root');
  assert.equal(git(cwd, 'rev-parse', 'HEAD'), expectedHead, 'checkout HEAD does not match supplied SHA');
  const tree = git(cwd, 'rev-parse', expectedHead + '^{tree}');
  const hash = git(cwd, 'rev-parse', '--show-object-format');
  const root = await realpath(path.join(cwd, 'dist'));
  assert.equal(root, path.join(cwd, 'dist'), 'dist must not point outside its checkout');
  const files = new Map();
  for (const entry of git(cwd, 'ls-tree', '-rz', '--full-tree', tree).split('\0').filter(Boolean)) {
    const match = /^(100644|100755) blob ([0-9a-f]+)\t(.+)$/s.exec(entry);
    if (match) files.set(match[3], match[2]);
  }
  const readTracked = async (name) => {
    const sha = files.get(name);
    if (!sha) return null;
    const file = path.join(root, name);
    assert.equal(await realpath(file), file, 'built asset must not follow a symlink: ' + name);
    const data = await readFile(file);
    const actual = createHash(hash).update('blob ' + data.length + '\0').update(data).digest('hex');
    assert.equal(actual, sha, 'built asset differs from the pinned Git tree: ' + name);
    return data;
  };
  for (const name of ['index.html', 'src/main.js', 'styles.css']) {
    assert.ok(await readTracked(name), 'missing pinned required asset: ' + name);
  }
  return { head: expectedHead, tree, root, files, readTracked };
}

function makeServer(getPhase, faults) {
  return createServer(async (req, res) => {
    const { stage, build } = getPhase();
    const headers = { 'Cache-Control': 'no-store', 'X-Review-Stage': stage,
      'X-Review-Commit': build.head, 'X-Review-Tree': build.tree };
    try {
      const uri = new URL(req.url, 'http://127.0.0.1');
      const name = (uri.pathname === '/' ? 'index.html' : decodeURIComponent(uri.pathname.slice(1)));
      assert.ok(req.method === 'GET' && !uri.search && !name.includes('\\') &&
        !name.split('/').some((segment) => ['', '.', '..'].includes(segment)), 'non-static loopback request');
      const bytes = await build.readTracked(name);
      if (!bytes) return res.writeHead(404, { ...headers, 'Content-Type': 'text/plain; charset=utf-8' }).end('Not in this release');
      res.writeHead(200, { ...headers, 'Content-Type': mime[path.extname(name)] || 'application/octet-stream' }).end(bytes);
    } catch (e) {
      faults.push({ stage, path: req.url, error: e.message });
      if (!res.headersSent) res.writeHead(500, headers);
      res.end();
    }
  });
}

const action = (page, name) => page.locator('[data-action="' + name + '"]');
const id = (page, name) => page.locator('#' + name);
const raw = (page, key) => page.evaluate((key) => localStorage.getItem(key), key);
const parsed = async (page, key) => JSON.parse(await raw(page, key));
const fill = async (locator, value) => { await locator.fill(value); await locator.press('Tab'); };
const pulse = (page) => action(page, 'sound-toggle');

function academySubset(state) {
  const { campaign, studio: mixer, earned } = state;
  return { title: campaign.finale.title, notes: campaign.finale.sections.A.notes,
    mixer: { name: mixer.name, timbre: mixer.timbre }, earned };
}

async function oldAuthor(page, origin) {
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), [], 'fixture origin must start empty');
  await pulse(page).click();
  await fill(action(page, 'finale-title'), title);
  const before = (await parsed(page, aid)).campaign.finale.sections.A.notes;
  await action(page, 'score-add').click();
  const after = (await parsed(page, aid)).campaign.finale.sections.A.notes;
  assert.equal(after.length, before.length + 1, 'old score UI must add one persisted note');
  const [edited] = after.filter((x) => before.every(({ id }) => id !== x.id));
  assert.ok(edited && edited.voice === 'upper', 'require a distinct authored melody note');
  await page.goto(origin + '/#studio');
  await fill(action(page, 'studio-name'), studio);
  await action(page, 'studio-timbre').selectOption('Bright');
  await page.goto(origin + '/#library');
  await page.locator('[data-action="library-answer"][data-value="1"]').click();
  const state = await parsed(page, aid), expected = academySubset(state);
  assert.deepEqual(expected, { title, notes: after, mixer: { name: studio, timbre: 'Bright' }, earned: ['notation-0'] });
  assert.equal(state.muted, true);
  assert.equal(await raw(page, atlasId), null);
  assert.equal(await raw(page, receiptId), null);
  return { expected, edited };
}

async function checkAcademy(page, origin, seed, muted, toggle = false) {
  assert.equal(await action(page, 'finale-title').inputValue(), seed.expected.title);
  const written = page.locator('button[data-editor-note="' + seed.edited.id + '"]');
  assert.match(await written.getAttribute('aria-label'), /^Melody /, 'old written note must render in the released editor');
  assert.match(await page.locator('.xp-chip').textContent(), /\b15 XP\b/);
  assert.equal(await pulse(page).getAttribute('aria-label'), muted ? 'Unmute sound' : 'Mute sound');
  assert.deepEqual(academySubset(await parsed(page, aid)), seed.expected);
  if (toggle) await pulse(page).click();
  assert.equal((await parsed(page, aid)).muted, toggle ? !muted : muted);
  assert.deepEqual(academySubset(await parsed(page, aid)), seed.expected, 'unrelated settings must preserve old artifacts');
  await page.goto(origin + '/#studio');
  assert.equal(await action(page, 'studio-name').inputValue(), seed.expected.mixer.name);
  assert.equal(await action(page, 'studio-timbre').inputValue(), seed.expected.mixer.timbre);
}

async function firstCandidate(page, origin, navigate) {
  await navigate(atlasPath);
  await id(page, 'atlas-jump').selectOption(room);
  await id(page, 'atlas-bookmark').click();
  await id(page, 'atlas-rehearsal').click();
  const [response] = await Promise.all([page.waitForEvent('response', (r) => r.url() === origin + roomPath),
    id(page, 'atlas-enter').click()]);
  await page.waitForURL(origin + roomPath);
  assert.equal(response.status(), 200);
  const expected = { last: room, visits: [room], bookmarks: [room], rehearsals: [room] };
  const atlas = await raw(page, atlasId);
  assert.deepEqual(JSON.parse(atlas), expected);
  assert.equal(await raw(page, receiptId), null, 'Atlas open cannot write a room receipt');
  const el = (key) => id(page, 'vrb-' + key);
  await el('f2').locator('option').nth(12).waitFor({ state: 'attached' });
  assert.equal(await el('receipt-save').isDisabled(), true);
  await el('axis').selectOption('f2');
  await el('f2').selectOption('1680');
  await el('numeric-toggle').press('Enter');
  await el('check').press('Enter');
  assert.equal(await el('result').getAttribute('data-pass'), 'true');
  assert.equal(await raw(page, receiptId), null, 'assessment alone cannot write a room receipt');
  await el('receipt-save').press('Enter');
  const receipt = await raw(page, receiptId);
  const { result, route, phase, room: recorded } = JSON.parse(receipt);
  assert.deepEqual({ result, route, phase, room: recorded }, {
    result: 'matched', route: 'numeric-reference', phase: 'guide', room,
  });
  assert.equal(await raw(page, atlasId), atlas, 'room receipt must not write Atlas');
  return { atlas, receipt };
}

async function checkCandidate(page, navigate, saved) {
  await navigate(atlasPath + '#' + room);
  await id(page, 'atlas-practice-receipts').waitFor();
  assert.equal(await id(page, 'atlas-bookmark').getAttribute('aria-pressed'), 'true');
  assert.equal(await id(page, 'atlas-rehearsal').getAttribute('aria-pressed'), 'true');
  assert.equal(await id(page, 'atlas-resume').getAttribute('href'), roomPath);
  assert.match(await id(page, 'atlas-practice-list').innerText(), /引导练习.*查看数字证据.*符合/);
  assert.equal(await raw(page, atlasId), saved.atlas);
  assert.equal(await raw(page, receiptId), saved.receipt);
}

async function verify(oldBuild, candidateBuild, engine, port, executablePath) {
  const phases = [
    { stage: 'old-author', build: oldBuild, requiredPaths: ['/src/main.js'] },
    { stage: 'candidate-upgrade', build: candidateBuild, requiredPaths: ['/src/main.js',
      '/src/learning-atlas-game.js', '/src/vowel-resonance-bridge-game.js'] },
    { stage: 'old-rollback', build: oldBuild, requiredPaths: ['/src/main.js'] },
    { stage: 'candidate-reupgrade', build: candidateBuild,
      requiredPaths: ['/src/main.js', '/src/learning-atlas-game.js'] },
  ];
  let current = phases[0];
  const faults = [], server = makeServer(() => current, faults);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browser = await require('playwright')[engine].launch({ executablePath,
      ...(engine === 'chromium' ? { args: ['--no-sandbox', '--disable-dev-shm-usage'] } : {}),
    });
    const context = await browser.newContext({ viewport: { width: 390, height: 740 },
      reducedMotion: 'reduce', serviceWorkers: 'block' });
    const outside = [];
    // Playwright routing disables the HTTP cache independently of response no-store.
    await context.route('**/*', (route) => {
      const target = new URL(route.request().url());
      if (target.origin === origin && route.request().method() === 'GET') return route.continue();
      outside.push([route.request().method(), target.origin]);
      return route.abort();
    });
    let seed, saved;
    const rows = [];
    for (const step of phases) {
      current = step;
      const page = await context.newPage(), responses = [], errors = [];
      page.setDefaultTimeout(10000);
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('response', (resp) => responses.push(resp));
      const navigate = async (pagePath, status = 200) => {
        const resp = await page.goto(origin + pagePath);
        assert.equal(resp?.status(), status, step.stage + ' document ' + pagePath);
        assert.equal(new URL(page.url()).origin, origin);
      };
      await navigate('/#studio/finale');
      if (step.stage === 'old-author') seed = await oldAuthor(page, origin);
      if (step.stage === 'candidate-upgrade') {
        await checkAcademy(page, origin, seed, true, true);
        saved = await firstCandidate(page, origin, navigate);
      }
      if (step.stage === 'old-rollback') {
        await checkAcademy(page, origin, seed, false, true);
        await navigate(atlasPath, 404);
        await navigate(roomPath, 404);
        assert.equal(await raw(page, atlasId), saved.atlas, 'rollback must not erase unknown Atlas bytes');
        assert.equal(await raw(page, receiptId), saved.receipt, 'rollback must not erase independent room receipt bytes');
      }
      if (step.stage === 'candidate-reupgrade') {
        await checkAcademy(page, origin, seed, true);
        await checkCandidate(page, navigate, saved);
      }
      await page.close(); // Do not allow a stale app tab to write during a release transition.
      assert.deepEqual(errors, [], step.stage + ' JavaScript errors');
      assert.deepEqual(faults, [], step.stage + ' build or HTTP errors');
      assert.deepEqual(outside, [], step.stage + ' non-loopback requests');
      const seen = new Set(), missing = [];
      for (const response of responses) {
        const headers = response.headers(), name = new URL(response.url()).pathname;
        assert.equal(headers['cache-control'], 'no-store');
        assert.equal(headers['x-review-stage'], step.stage);
        assert.equal(headers['x-review-commit'], step.build.head);
        assert.equal(headers['x-review-tree'], step.build.tree);
        if (response.status() === 404) missing.push(name);
        else {
          assert.equal(response.status(), 200, step.stage + ' non-200 asset ' + name);
          seen.add(name);
        }
      }
      assert.deepEqual(missing.sort(), step.stage === 'old-rollback' ? [atlasPath, roomPath].sort() : []);
      for (const name of step.requiredPaths) assert.ok(seen.has(name), step.stage + ' missing real load of ' + name);
      rows.push({ stage: step.stage, head: step.build.head, tree: step.build.tree,
        verifiedServedPaths: seen.size, unavailableRoutes: missing, academyMuteWritten: step.stage !== 'candidate-reupgrade' });
    }
    return { fixture: 'overtone-save-release-continuity-v1', engine, version: browser.version(), synthetic: true,
      sameOrigin: true, sequentialSingleTab: true, scopedAcademy: ['finale-title', 'added-melody-note',
        'studio-name', 'studio-timbre', 'notation-0', 'mute'], candidateAtlas: ['bookmark', 'self-rehearsal', 'last-room'],
      separateRoomReceipt: { room, route: 'numeric-reference', phase: 'guide' }, rows,
      limitation: 'Sequential version compatibility for these synthetic fields only. Not portable-JSON export, simultaneous tabs, all save fields, personal data recovery, Safari/iOS or production verification.' };
  } finally {
    try { await browser?.close(); } finally { await new Promise((resolve) => server.close(resolve)); }
  }
}

async function main(args) {
  if (args.length === 1 && ['-h', '--help'].includes(args[0])) {
    console.log(usage);
    return;
  }
  assert.equal(args.length, 4, usage);
  const [oldBuild, candidateBuild] = await Promise.all([
    readBuild(args[0], args[1]), readBuild(args[2], args[3]),
  ]);
  assert.notEqual(oldBuild.head, candidateBuild.head);
  assert.notEqual(oldBuild.root, candidateBuild.root);
  for (const asset of ['learning-atlas.html', room + '.html']) {
    assert.equal(oldBuild.files.has(asset), false, 'older revision must not already contain ' + asset);
    assert.ok(await candidateBuild.readTracked(asset), 'candidate requires ' + asset);
  }
  const engine = process.env.QA_BROWSER ?? 'chromium';
  const port = Number(process.env.QA_PORT ?? 0);
  assert.ok(['chromium', 'webkit'].includes(engine), 'QA_BROWSER must be chromium or webkit');
  assert.ok(Number.isInteger(port) && port >= 0 && port <= 65535, 'invalid QA_PORT');
  console.log(JSON.stringify(await verify(oldBuild, candidateBuild, engine, port,
    process.env.BROWSER_EXECUTABLE || undefined)));
}

main(process.argv.slice(2)).catch((e) => { console.error(e); process.exitCode = 1; });
