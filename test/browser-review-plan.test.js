import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FIELD_STUDIES } from '../src/field-studies.js';

test('canonical review plan lists every room and fixture without starting a browser', () => {
  const runner = fileURLToPath(new URL('../qa/run-all.cjs', import.meta.url));
  const { plannedFixtures, rooms } = JSON.parse(execFileSync(process.execPath, [runner, '--list-fixtures'], {
    encoding: 'utf8', env: { BROWSER_EXECUTABLE: '/unused-browser' }
  }));
  assert.deepEqual(Object.keys(rooms), FIELD_STUDIES.map(({ id }) => id));
  const roomScripts = FIELD_STUDIES.flatMap(({ id }) => {
    assert.ok(Array.isArray(rooms[id]) && rooms[id].length > 0, id);
    return rooms[id];
  });
  assert.deepEqual(plannedFixtures.slice(0, roomScripts.length + 1), ['smoke-field-studies.cjs', ...roomScripts]);
  assert.ok(plannedFixtures.includes('rehearsal-rubric-pcm.cjs'), 'include non-room fixtures at the end');
  const firstPlayer = 'first-player-rhythm-route.cjs';
  assert.equal(plannedFixtures.filter(name => name === firstPlayer).length,1);
  assert.ok(plannedFixtures.indexOf(firstPlayer) > roomScripts.length);
  assert.ok(!roomScripts.includes(firstPlayer),'first session crosses rooms but is not an extra room');
  const staleSave = 'academy-stale-tab.cjs';
  assert.equal(plannedFixtures.filter(name => name === staleSave).length, 1);
  assert.ok(!roomScripts.includes(staleSave), 'Academy persistence is not an extra room');
  assert.ok(!plannedFixtures.includes('save-release-continuity.cjs'), 'cross-release fixture needs an explicit second checkout');
  assert.equal(plannedFixtures.filter(name => name === 'third-party-audio.cjs').length, 1);
  assert.ok(!roomScripts.includes('third-party-audio.cjs'), 'recording notices do not add a room');
  assert.equal(new Set(plannedFixtures).size, plannedFixtures.length);
  for (const fixture of plannedFixtures) {
    assert.match(fixture, /^[a-z0-9][a-z0-9-]*\.cjs$/);
    assert.ok(statSync(new URL('../qa/' + fixture, import.meta.url)).isFile());
  }
});
