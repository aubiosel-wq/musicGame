// Run from any directory: BROWSER_EXECUTABLE=/path/to/chromium node qa/run-all.cjs
// Playwright is a QA-only dependency supplied in NODE_PATH (or installed separately).
const { spawnSync } = require('node:child_process');
const { fixtureDeadline } = require('./browser-suite-deadline.cjs');
const { access } = require('node:fs/promises');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const root = resolve(__dirname, '..');
  const { FIELD_STUDIES } = await import(pathToFileURL(resolve(root, 'src/field-studies.js')).href);
  const filters = process.argv.slice(2);
  if (filters.some((id) => !FIELD_STUDIES.some((study) => study.id === id))) {
    throw Error('Unknown field study: ' + filters.join(', '));
  }
  const selected = FIELD_STUDIES.filter(({ id }) => !filters.length || filters.includes(id));
  const scripts = selected.flatMap(({ id }) => id === 'concert-hall' ? ['concert-hall-poly.cjs', 'concert-hall-seven.cjs'] : [id + '.cjs']);
  for (const name of ['smoke-field-studies.cjs', ...scripts, ...(filters.length ? [] : ['timing-calibration.cjs'])]) {
    const entry = resolve(__dirname, name);
    await access(entry);
    console.log('');
    console.log('=== ' + name + ' ===');
    const result = spawnSync(process.execPath, [entry], { cwd: root, stdio: 'inherit', timeout: fixtureDeadline(name, FIELD_STUDIES.length) });
    if (result.error) throw result.error;
    if (result.status !== 0) throw Error('Browser fixture failed: ' + name);
  }
  console.log('Passed scene-specific fixtures: ' + selected.length + '/' + selected.length);
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
