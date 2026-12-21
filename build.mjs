import { cp, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { verifyBundledAudio } from './build-audio-inventory.mjs';
import { FIELD_STUDY_FILES } from './src/field-studies.js';
import { CAMPUS_REFERENCE_FILES } from './src/campus-reference-files.js';

// Refuse incomplete attribution before removing any previous successful build.
await verifyBundledAudio(fileURLToPath(new URL('./', import.meta.url)));
const output = new URL('./dist/', import.meta.url);
await rm(output, { recursive: true, force: true });
await mkdir(output);

await Promise.all(['index.html', 'portable-save.html', ...FIELD_STUDY_FILES, ...CAMPUS_REFERENCE_FILES.filter(file => !file.startsWith('src/')), 'styles.css', 'assets', 'src'].map((entry) => (
  cp(fileURLToPath(new URL(entry, import.meta.url)), fileURLToPath(new URL(entry, output)), {
    recursive: true,
    filter: (source) => !source.endsWith('/.DS_Store'),
  })
)));
// Validate the files and notices actually copied into the artifact as well.
await verifyBundledAudio(fileURLToPath(output));
