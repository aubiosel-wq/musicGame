const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

const TRACK_IDS = ['S01','S02','S03','S04','S05','S06','S07','S08'];
const STATES = ['pilot','next','external'];
const hasText = value => typeof value === 'string' && value.trim().length > 0;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Audits source and software evidence references only, never learners. */
function validateSpecialist(scope, roomById, hasFile) {
  assert.equal(scope.scopeId, 'OVT-SPECIALIST-2026.12-v1');
  assert.equal(scope.degreeCoverage, null, 'No degree-wide denominator has been ratified');
  assert.match(scope.sourceCheckedOn, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(hasText(scope.claim));
  assert.deepEqual(scope.tracks.map(track => track.id), TRACK_IDS);
  const sourceKeys = Object.keys(scope.sources);
  assert.ok(sourceKeys.length);
  for (const [key, source] of Object.entries(scope.sources)) {
    assert.match(key, SLUG);
    const url = new URL(source.url);
    assert.equal(url.protocol, 'https:');
    assert.ok(/(^|\.)(geidai\.ac\.jp|berklee\.edu|juilliard\.edu)$/.test(url.hostname));
    assert.ok(hasText(source.label) && hasText(source.scope), 'Sources must bound the inference');
  }
  const criterionIds = new Set(), rooms = new Set(), refs = new Set();
  const stats = { scopeId: scope.scopeId, degreeCoverage: null, trackCount: TRACK_IDS.length,
    softwarePilots: 0, gameDesignBacklog: 0, externalPractice: 0, learnerCredit: 0, byTrack: {} };
  for (const track of scope.tracks) {
    assert.ok(hasText(track.title));
    assert.ok(track.sourceRefs.length && track.criteria.length);
    assert.equal(track.sourceRefs.length, new Set(track.sourceRefs).size);
    for (const ref of track.sourceRefs) { assert.ok(sourceKeys.includes(ref), 'Unknown source '+ref); refs.add(ref); }
    const trackStats = stats.byTrack[track.id] = { pilot: 0, next: 0, external: 0 };
    for (const item of track.criteria) {
      assert.ok(item.id.startsWith(track.id+'.') && SLUG.test(item.id.slice(4)), 'Invalid criterion '+item.id);
      assert.ok(!criterionIds.has(item.id), 'Duplicate criterion '+item.id); criterionIds.add(item.id);
      assert.ok(hasText(item.outcome) && hasText(item.acceptance) && hasText(item.notEvidence), 'Incomplete '+item.id);
      assert.ok(STATES.includes(item.state), 'Invalid evidence state '+item.state);
      trackStats[item.state]++;
      if (item.state === 'pilot') {
        assert.match(item.evidenceRoute, SLUG);
        assert.ok(!rooms.has(item.evidenceRoute), 'One published room cannot inflate multiple pilot counts');
        rooms.add(item.evidenceRoute);
        assert.ok(roomById.has(item.evidenceRoute), 'Unregistered route '+item.evidenceRoute);
        assert.ok(hasFile(item.evidenceRoute+'.html'), 'Missing route HTML');
        assert.ok(hasFile('qa/'+item.evidenceRoute+'.cjs'), 'Missing independent browser fixture');
        stats.softwarePilots++;
      } else {
        assert.equal(item.evidenceRoute, null, 'Open gaps/external work cannot acquire pilot credit');
        if (item.state === 'next') stats.gameDesignBacklog++;
        else stats.externalPractice++;
      }
    }
    assert.ok(trackStats.external > 0, 'Each track must state an external assessment boundary');
  }
  assert.equal(refs.size, sourceKeys.length, 'Remove unused source references');
  return stats;
}
async function fromRepo(root = resolve(__dirname,'..')) {
  const path = file => resolve(root,file);
  const { FIELD_STUDIES } = await import(pathToFileURL(path('src/field-studies.js')).href);
  const data = JSON.parse(readFileSync(path('docs/specialist-acceptance.json'),'utf8'));
  return validateSpecialist(data, new Set(FIELD_STUDIES.map(s => s.id)), name => existsSync(path(name)));
}
if (require.main === module) fromRepo().then(stats => console.log(JSON.stringify(stats,null,2))).catch(e => {
  console.error(e.message); process.exitCode = 1;
});
module.exports = { validateSpecialist, fromRepo };
