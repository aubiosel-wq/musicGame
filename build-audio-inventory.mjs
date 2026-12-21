import { createHash } from 'node:crypto';
import { lstat, readdir, readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';

const manifestPath = 'assets/third-party-audio.json';
const noticesPath = 'assets/third-party-audio.html';
// Recorded sound extensions used by or suitable for this site's static build.
// The inventory is not a content sniffer; it excludes MIDI and generated Web Audio.
const audioExtensions = new Set([
  '.aac', '.aif', '.aiff', '.alac', '.au', '.caf', '.flac', '.m4a',
  '.mka', '.mp2', '.mp3', '.oga', '.ogg', '.opus', '.wav', '.wave', '.webm', '.wma',
]);
const entryKeys = ['path', 'bytes', 'sha256', 'title', 'credit', 'sources', 'licenses', 'changes', 'room'];
const mediaPath = /^assets\/(?:[A-Za-z0-9][A-Za-z0-9._-]*\/)*[A-Za-z0-9][A-Za-z0-9._-]*$/;
const htmlPath = /^[a-z0-9][a-z0-9-]*\.html$/;
const isAudio = (path) => audioExtensions.has(extname(path).toLowerCase());
const fail = (reason) => { throw Error('Bundled audio: ' + reason); };
const exactKeys = (x, keys) => x !== null && typeof x === 'object' && !Array.isArray(x) &&
  Object.keys(x).length === keys.length && keys.every((key) => Object.hasOwn(x, key));
const isText = (x) => typeof x === 'string' && x.trim().length > 0;

function isSourceURL(value) {
  if (typeof value !== 'string' || !/^https:\/\/[^/?#@]+(?:[/?#]|$)/.test(value) || /[\s\\]/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

async function assertRegularFile(root, path) {
  const stat = await lstat(resolve(root, path)).catch((error) => {
    if (error.code === 'ENOENT') fail('missing ' + path);
    throw error;
  });
  if (!stat.isFile()) fail('expected a regular file: ' + path);
  return stat;
}

async function listRecordedAssets(root, path = 'assets') {
  if (!(await lstat(resolve(root, path))).isDirectory()) fail('expected a directory: ' + path);
  const found = [];
  for (const name of await readdir(resolve(root, path))) {
    const relative = path + '/' + name;
    const stat = await lstat(resolve(root, relative));
    if (stat.isDirectory()) found.push(...await listRecordedAssets(root, relative));
    else if (!stat.isFile()) fail('unsupported entry (not a regular file or directory): ' + relative);
    else if (isAudio(relative)) found.push(relative);
  }
  return found.sort();
}

export async function verifyBundledAudio(root) {
  const inventory = await listRecordedAssets(root);
  await assertRegularFile(root, noticesPath);
  await assertRegularFile(root, manifestPath);
  let manifest;
  try {
    manifest = JSON.parse(await readFile(resolve(root, manifestPath), 'utf8'));
  } catch (error) {
    if (error instanceof SyntaxError) fail('invalid JSON in ' + manifestPath);
    throw error;
  }
  if (!exactKeys(manifest, ['version', 'entries']) || manifest.version !== 1 || !Array.isArray(manifest.entries)) {
    fail('expected version 1 with an entries array');
  }
  const byPath = new Map();
  let previous = '';
  for (const row of manifest.entries) {
    if (!exactKeys(row, entryKeys) || typeof row.path !== 'string' || !mediaPath.test(row.path) || !isAudio(row.path)) {
      fail('expected canonical assets/ audio path and complete notice fields');
    }
    const { path, bytes, sha256, title, credit, sources, licenses, changes, room } = row;
    if (byPath.has(path)) fail('duplicate entry: ' + path);
    if (previous > path) fail('entries must be sorted by path: ' + path);
    if (!Number.isSafeInteger(bytes) || bytes <= 0 || typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256)) {
      fail('invalid byte length or SHA-256: ' + path);
    }
    if (![title, credit, changes].every(isText) || typeof room !== 'string' || !htmlPath.test(room)) {
      fail('expected title, credit, changes and a root HTML room: ' + path);
    }
    if (!Array.isArray(sources) || sources.length === 0 || sources.some((x) =>
      !exactKeys(x, ['label', 'url']) || !isText(x.label) || !isSourceURL(x.url))) {
      fail('invalid source (use a named HTTPS URL): ' + path);
    }
    if (!Array.isArray(licenses) || licenses.length === 0 || licenses.some((x) =>
      !exactKeys(x, ['label', 'url', 'context']) || !isText(x.label) || !isText(x.context) || !isSourceURL(x.url))) {
      fail('invalid license notice (use a named HTTPS URL and context): ' + path);
    }
    byPath.set(path, row);
    previous = path;
  }

  const available = new Set(inventory);
  for (const path of byPath.keys()) if (!available.has(path)) fail('listed file not found: ' + path);
  for (const path of inventory) if (!byPath.has(path)) fail('no notice for ' + path);

  const rooms = new Set();
  let totalBytes = 0;
  for (const [path, row] of byPath) {
    const stat = await assertRegularFile(root, path);
    const data = await readFile(resolve(root, path));
    if (stat.size !== row.bytes || data.length !== row.bytes) fail('byte length mismatch: ' + path);
    if (createHash('sha256').update(data).digest('hex') !== row.sha256) fail('SHA-256 mismatch: ' + path);
    totalBytes += data.length;
    rooms.add(row.room);
  }
  for (const room of rooms) await assertRegularFile(root, room);
  return { files: inventory.length, bytes: totalBytes };
}
