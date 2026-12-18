import { cp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const output = new URL('./dist/', import.meta.url);
await rm(output, { recursive: true, force: true });
await mkdir(output);

await Promise.all(['index.html', 'concert-hall.html', 'styles.css', 'assets', 'src'].map((entry) => (
  cp(fileURLToPath(new URL(entry, import.meta.url)), fileURLToPath(new URL(entry, output)), {
    recursive: true,
    filter: (source) => !source.endsWith('/.DS_Store'),
  })
)));
