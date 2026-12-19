import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PAPALIN_PRESTO } from '../src/tempo-witness-media.js';

test('the Papalin tempo witness has exact local bytes and an excerpt-specific attribution',()=>{
  const a=PAPALIN_PRESTO,d=readFileSync(new URL('..'+a.path,import.meta.url));
  assert.match(a.path,/^\/assets\/tempo-witness-papalin-presto\.mp3$/);
  assert.equal(d.length,a.byteLength);
  assert.equal(createHash('sha256').update(d).digest('hex'),a.sha256);
  assert.equal(a.license,'https://creativecommons.org/licenses/by-sa/3.0/');
  assert.match(a.creator,/Papalin|2011/);
  assert.match(a.changes,/转码/);
  assert.match(a.sourcePage,/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
  assert.ok(Math.abs(a.sourceEnd-a.sourceStart-a.seconds)<.001);
  assert.ok(a.playableSecondsRange[0]<a.seconds&&a.playableSecondsRange[1]>a.seconds);
});
