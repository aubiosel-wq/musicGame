import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { snapshot } = require('../qa/browser-review-provenance.cjs');
const { withStemNullDownloads } = require('../qa/stem-null-downloads.cjs');

async function workspace(t) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'overtone-stem-null-test-')));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const checkout = join(dir, 'checkout');
  const servedRoot = join(dir, 'build');
  const tempParent = join(dir, 'checkout-scratch');
  const sentinel = join(tempParent, 'stem-null-downloads-existing');
  await Promise.all([mkdir(checkout), mkdir(servedRoot), mkdir(sentinel, { recursive: true })]);
  await writeFile(join(sentinel, 'keep.wav'), 'previous independent evidence');
  return { dir, checkout, servedRoot, tempParent, sentinel };
}

test('artifact lifetime stays outside an actual clean checkout without deleting older evidence', async t => {
  const { checkout, servedRoot, tempParent, sentinel } = await workspace(t);
  const tracked = join(checkout, 'tracked.txt');
  await writeFile(tracked, 'unchanged');
  const git = args => execFileSync('git', args, { cwd: checkout, stdio: 'pipe' });
  git(['init', '--quiet']);
  git(['add', 'tracked.txt']);
  git(['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', 'fixture']);
  const before = snapshot(checkout);
  assert.equal(before.clean, true);

  let downloadDir;
  const result = await withStemNullDownloads(checkout, async dir => {
    downloadDir = dir;
    assert.equal(dirname(dir), tempParent, 'creates one isolated child of the outside parent');
    assert.notEqual(dir, sentinel);
    await mkdir(join(dir, 'browser'));
    await writeFile(join(dir, 'browser', 'master.wav'), 'fixture download');
    // Closing and removing the invocation's own artifacts must not follow a
    // link into an older receipt directory or touch the pristine source tree.
    await symlink(sentinel, join(dir, 'older-evidence'), 'dir');
    assert.deepEqual(snapshot(checkout), before);
    return 'browser result';
  }, { tempParent, servedRoot });

  assert.equal(result, 'browser result');
  await assert.rejects(readdir(downloadDir), { code: 'ENOENT' });
  assert.deepEqual(snapshot(checkout), before);
  assert.equal(await readFile(tracked, 'utf8'), 'unchanged');
  assert.equal(await readFile(join(sentinel, 'keep.wav'), 'utf8'), 'previous independent evidence');
  assert.deepEqual(await readdir(tempParent), [basename(sentinel)]);
});

test('a rejected native-browser callback cleans only its own downloads and preserves the original error', async t => {
  const { checkout, servedRoot, tempParent, sentinel } = await workspace(t);
  const firstFailure = new Error('simulated native browser close failure');
  let downloadDir;
  await assert.rejects(withStemNullDownloads(checkout, async dir => {
    downloadDir = dir;
    await writeFile(join(dir, 'partial.wav'), 'incomplete browser artifact');
    throw firstFailure;
  }, { tempParent, servedRoot }), error => error === firstFailure);
  assert.ok(downloadDir, 'the browser callback was reached before the simulated failure');
  await assert.rejects(readdir(downloadDir), { code: 'ENOENT' });
  assert.deepEqual(await readdir(tempParent), [basename(sentinel)]);
  assert.deepEqual(await readdir(checkout), []);
  assert.deepEqual(await readdir(servedRoot), []);
});

test('two overlapping invocations get independent artifact lifetimes', { timeout: 10000 }, async t => {
  const { checkout, servedRoot, tempParent, sentinel } = await workspace(t);
  const options = { tempParent, servedRoot };
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let firstDir, secondDir, second;
  try {
    await withStemNullDownloads(checkout, async dir => {
      firstDir = dir;
      await writeFile(join(firstDir, 'first.wav'), 'first active browser');
      let ready;
      const entered = new Promise(resolve => { ready = resolve; });
      second = withStemNullDownloads(checkout, async dir => {
        secondDir = dir;
        await writeFile(join(dir, 'second.wav'), 'second active browser');
        ready();
        await gate;
      }, options);
      await Promise.race([entered, second]);
      assert.notEqual(secondDir, firstDir);
      // first exits now while second remains active.
    }, options);
    await assert.rejects(readdir(firstDir), { code: 'ENOENT' });
    assert.equal(await readFile(join(secondDir, 'second.wav'), 'utf8'), 'second active browser');
  } finally {
    release();
    await second;
  }
  await assert.rejects(readdir(secondDir), { code: 'ENOENT' });
  assert.equal(await readFile(join(sentinel, 'keep.wav'), 'utf8'), 'previous independent evidence');
});

test('rejects a scratch parent equal to or contained by returned real checkout or served paths', async t => {
  const { dir, checkout, servedRoot } = await workspace(t);
  const workspaceTemp = join(checkout, 'temp');
  const servedTemp = join(servedRoot, 'temp');
  await Promise.all([mkdir(workspaceTemp), mkdir(servedTemp)]);
  const linked = join(dir, 'outside-looking-link');
  await symlink(workspaceTemp, linked, 'dir');
  let called = false;
  for (const tempParent of [checkout, workspaceTemp, linked, servedRoot, servedTemp]) {
    await assert.rejects(withStemNullDownloads(checkout, async () => {
      called = true;
    }, { tempParent, servedRoot }));
  }
  assert.equal(called, false, 'path checks happen before browser launch');
  assert.deepEqual(await readdir(checkout), ['temp']);
  assert.deepEqual(await readdir(servedRoot), ['temp']);
  assert.deepEqual(await readdir(workspaceTemp), []);
  assert.deepEqual(await readdir(servedTemp), []);
});
