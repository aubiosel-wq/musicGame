import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIELD_STUDY_FILES } from './src/field-studies.js';
import { CAMPUS_REFERENCE_FILES } from './src/campus-reference-files.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const portFlag = process.argv.indexOf('--port');
const port = Number(portFlag > 0 ? process.argv[portFlag + 1] : process.env.PORT ?? 4173);
const hostFlag = process.argv.indexOf('--host');
const host = hostFlag > 0 ? process.argv[hostFlag + 1] : '127.0.0.1';
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.mp3': 'audio/mpeg',
  '.json': 'application/json; charset=utf-8',
};

const goldbergMedia = new Set([
  'src/goldberg-return-media.json',
  'assets/goldberg-return/open-guide.flac',
  'assets/goldberg-return/return-guide.flac',
  'assets/goldberg-return/open-cadence.flac',
  'assets/goldberg-return/return-cadence.flac',
]);

createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    const path = decodeURIComponent(url.pathname);
    const file = path === '/' ? 'index.html' : path.slice(1);
    const isAppFile = ['index.html', 'portable-save.html', 'styles.css', ...FIELD_STUDY_FILES, ...CAMPUS_REFERENCE_FILES,
      'assets/restoration-bench-aria.wav', 'assets/restoration-bench-variation1.wav',
      'assets/tempo-witness-papalin-presto.mp3', 'assets/aria-prosody-oneill-reference.mp3',
      'assets/third-party-audio.html', 'assets/third-party-audio.json'].includes(file) || goldbergMedia.has(file) ||
      /^(src|assets)\/[\w-]+\.(js|css|svg|png|jpg|webp|woff2)$/.test(file);
    if (!isAppFile || !['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(404).end();
      return;
    }
    const absolute = join(root, file);
    const details = await stat(absolute);
    if (!details.isFile()) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      'Content-Type': types[extname(absolute)],
      'Content-Length': details.size,
      'Cache-Control': 'no-cache',
    });
    if (request.method === 'HEAD') response.end();
    else createReadStream(absolute).pipe(response);
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, host, () => console.log(`Overtone is ready at http://${host}:${port}`));
