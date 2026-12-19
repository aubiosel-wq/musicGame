import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ONEILL_ARIA_REFERENCE } from '../src/aria-prosody-media.js';

test('the Sain Italian aria reference has exact local bytes and an excerpt-specific attribution',()=>{
  const a=ONEILL_ARIA_REFERENCE,d=readFileSync(new URL('..'+a.path,import.meta.url));
  assert.match(a.path,/^\/assets\/aria-prosody-oneill-reference\.mp3$/);
  assert.equal(d.length,a.byteLength);
  assert.equal(createHash('sha256').update(d).digest('hex'),a.sha256);
  assert.equal(a.license,'https://creativecommons.org/licenses/by-sa/3.0/');
  assert.match(a.credit,/Dennis O’Neill/);
  assert.match(a.changes,/转码/);
  assert.match(a.sourcePage,/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
  assert.ok(Math.abs(a.trimEndSeconds-a.trimStartSeconds-a.seconds)<.001);
  assert.ok(a.playableSecondsRange[0]<a.seconds&&a.playableSecondsRange[1]>a.seconds);
});
