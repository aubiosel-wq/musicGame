import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { verifyBundledAudio } from '../build-audio-inventory.mjs';

const manifestFile = 'assets/third-party-audio.json';
const noticeFile = 'assets/third-party-audio.html';
const room = 'audio-room.html';
const file = 'assets/sub/excerpt.flac';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'overtone-audio-build-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, 'assets/sub'), { recursive: true });
  const data = Buffer.from('synthetic audio bytes for the inventory check');
  const entry = {
    path: file,
    bytes: data.length,
    sha256: createHash('sha256').update(data).digest('hex'),
    title: 'Synthetic excerpt',
    credit: 'Synthetic performer',
    sources: [{ label: 'archive object', url: 'https://example.org/recording' }],
    licenses: [{ label: 'fixture notice', url: 'https://example.org/notice', context: 'Source metadata for the fixture' }],
    changes: 'Recorded here only as a test fixture',
    room,
  };
  async function manifest(entries, version = 1) {
    await writeFile(join(root, manifestFile), JSON.stringify({ version, entries }));
  }
  await Promise.all([
    writeFile(join(root, file), data), writeFile(join(root, noticeFile), '<h1>Audio notices</h1>'),
    writeFile(join(root, room), '<h1>Audio room</h1>'), manifest([entry]),
  ]);
  return { root, entry, manifest };
}

test('audio inventory matches recursive audio bytes and ignores artwork/MIDI', async (t) => {
  const { root, entry } = await fixture(t);
  await Promise.all([
    writeFile(join(root, 'assets/sub/cover.jpg'), 'image'),
    writeFile(join(root, 'assets/sub/score.mid'), 'score'),
  ]);
  assert.deepEqual(await verifyBundledAudio(root), { files: 1, bytes: entry.bytes });
});

test('audio inventory rejects an unlisted file, including an uppercase extension', async (t) => {
  const { root } = await fixture(t);
  await writeFile(join(root, 'assets/sub/new.MP3'), 'new');
  await assert.rejects(verifyBundledAudio(root), /no notice for assets\/sub\/new\.MP3/);
});

test('audio inventory rejects a missing listed file', async (t) => {
  const { root } = await fixture(t);
  await rm(join(root, file));
  await assert.rejects(verifyBundledAudio(root), /listed file not found: assets\/sub\/excerpt\.flac/);
});

test('audio inventory distinguishes altered size from altered same-size bytes', async (t) => {
  const { root, entry } = await fixture(t);
  await writeFile(join(root, file), 'too short');
  await assert.rejects(verifyBundledAudio(root), /byte length mismatch/);
  await writeFile(join(root, file), Buffer.alloc(entry.bytes, 123));
  await assert.rejects(verifyBundledAudio(root), /SHA-256 mismatch/);
});

test('audio inventory rejects malformed, relative, non-HTTPS or credential-bearing URLs', async (t) => {
  const { root, entry, manifest } = await fixture(t);
  for (const url of ['javascript:alert(1)', 'http://example.org/clip', '//example.org/clip',
    'https://', 'https:///example.org/clip', 'https://@example.org/clip',
    'https://person:pass@example.org/clip', 'https:\\example.org/clip']) {
    await manifest([{ ...entry, sources: [{ label: 'bad source', url }] }]);
    await assert.rejects(verifyBundledAudio(root), /invalid source/);
  }
  await manifest([{ ...entry, licenses: [{ ...entry.licenses[0], context: '' }] }]);
  await assert.rejects(verifyBundledAudio(root), /invalid license notice/);
});

test('audio inventory refuses duplicate, unsorted and noncanonical paths', async (t) => {
  const { root, entry, manifest } = await fixture(t);
  await manifest([entry, entry]);
  await assert.rejects(verifyBundledAudio(root), /duplicate entry/);
  await manifest([entry, { ...entry, path: 'assets/first.wav' }]);
  await assert.rejects(verifyBundledAudio(root), /sorted by path/);
  for (const path of ['assets/sub/../../excerpt.flac', '/assets/sub/excerpt.flac',
    'assets/sub/%2e%2e/excerpt.flac', 'assets/sub\\excerpt.flac']) {
    await manifest([{ ...entry, path }]);
    await assert.rejects(verifyBundledAudio(root), /canonical assets\/ audio path/);
  }
});

test('audio inventory refuses symlinked audio paths and detached notices', async (t) => {
  const { root } = await fixture(t);
  const original = await readFile(join(root, file));
  await writeFile(join(root, 'outside.flac'), original);
  await rm(join(root, file));
  await symlink(join(root, 'outside.flac'), join(root, file));
  await assert.rejects(verifyBundledAudio(root), /unsupported entry.*excerpt\.flac/);
  await rm(join(root, 'assets/sub'), { recursive: true });
  await mkdir(join(root, 'exterior'));
  await writeFile(join(root, 'exterior/excerpt.flac'), original);
  await symlink(join(root, 'exterior'), join(root, 'assets/sub'), 'dir');
  await assert.rejects(verifyBundledAudio(root), /unsupported entry.*assets\/sub/);
  await rm(join(root, 'assets/sub'));
  await rm(join(root, noticeFile));
  await assert.rejects(verifyBundledAudio(root), /missing assets\/third-party-audio\.html/);
});

test('audio inventory validates the declared room and manifest version', async (t) => {
  const { root, entry, manifest } = await fixture(t);
  await manifest([entry], 2);
  await assert.rejects(verifyBundledAudio(root), /expected version 1/);
  await writeFile(join(root, manifestFile), '{"version":');
  await assert.rejects(verifyBundledAudio(root), /invalid JSON/);
  await manifest([{ ...entry, room: 'missing-room.html' }]);
  await assert.rejects(verifyBundledAudio(root), /missing missing-room\.html/);
  await manifest([{ ...entry, room: '../outside.html' }]);
  await assert.rejects(verifyBundledAudio(root), /root HTML room/);
});

test('build refuses a bad notice before deleting an existing dist and copies the valid notices', async (t) => {
  const { root, entry, manifest } = await fixture(t);
  await Promise.all([
    copyFile(new URL('../build.mjs', import.meta.url), join(root, 'build.mjs')),
    copyFile(new URL('../build-audio-inventory.mjs', import.meta.url), join(root, 'build-audio-inventory.mjs')),
    mkdir(join(root, 'src')), mkdir(join(root, 'dist')),
  ]);
  await Promise.all([
    writeFile(join(root, 'package.json'), '{"type":"module"}'),
    writeFile(join(root, 'src/field-studies.js'), "export const FIELD_STUDY_FILES=['audio-room.html'];"),
    writeFile(join(root, 'src/campus-reference-files.js'), 'export const CAMPUS_REFERENCE_FILES=[];'),
    writeFile(join(root, 'index.html'), '<h1>Home</h1>'),
    writeFile(join(root, 'portable-save.html'), '<h1>Save</h1>'),
    writeFile(join(root, 'styles.css'), 'body {}'),
    writeFile(join(root, 'dist/old-build'), 'keep on invalid source'),
  ]);
  const run = () => spawnSync(process.execPath, ['build.mjs'], { cwd: root, encoding: 'utf8' });
  await manifest([]);
  const invalid = run();
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /no notice for assets\/sub\/excerpt\.flac/);
  assert.equal(await readFile(join(root, 'dist/old-build'), 'utf8'), 'keep on invalid source');

  await manifest([entry]);
  const built = run();
  assert.equal(built.status, 0, built.stderr);
  await assert.rejects(readFile(join(root, 'dist/old-build')), { code: 'ENOENT' });
  assert.deepEqual(await verifyBundledAudio(join(root, 'dist')), { files: 1, bytes: entry.bytes });
  assert.deepEqual(await readFile(join(root, 'dist', manifestFile)), await readFile(join(root, manifestFile)));
  assert.deepEqual(await readFile(join(root, 'dist', noticeFile)), await readFile(join(root, noticeFile)));
});
