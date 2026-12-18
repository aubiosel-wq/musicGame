import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { FIELD_STUDIES, FIELD_STUDY_FILES } from '../src/field-studies.js';

test('every registered 3D study has a unique local HTML entry', async () => {
  assert.equal(new Set(FIELD_STUDIES.map(({ id }) => id)).size, FIELD_STUDIES.length);
  assert.equal(new Set(FIELD_STUDY_FILES).size, FIELD_STUDIES.length);
  await Promise.all(FIELD_STUDIES.map(async ({ id, title, file }) => {
    assert.match(id, /^[a-z][a-z0-9-]*$/);
    assert.equal(file, `${id}.html`);
    assert.ok(title.length > 0);
    const html = await readFile(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.match(html, /<main(?:\s|>)/i);
    assert.match(html, /<script\s+type="module"/i);
  }));
});
