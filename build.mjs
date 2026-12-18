import { cp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { FIELD_STUDY_FILES } from './src/field-studies.js';

const output = new URL('./dist/', import.meta.url);
await rm(output, { recursive: true, force: true });
await mkdir(output);

await Promise.all(['index.html', 'portable-save.html', ...FIELD_STUDY_FILES, 'styles.css', 'assets', 'src'].map((entry) => (
  cp(fileURLToPath(new URL(entry, import.meta.url)), fileURLToPath(new URL(entry, output)), {
    recursive: true,
    filter: (source) => !source.endsWith('/.DS_Store'),
  })
)));
