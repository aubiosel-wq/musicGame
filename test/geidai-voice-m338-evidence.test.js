import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { FIELD_STUDIES } from '../src/field-studies.js';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root));
const readJson = path => JSON.parse(read(path).toString('utf8'));
const evidence = readJson('docs/geidai-voice-m338-evidence.json');
const historical = readJson('docs/geidai-voice-2026.json');
const M198 = 'bb6b6389200d3ab0785260cb849667a821fed78c';
const M338 = 'cbb76da4a656a14b2ba9cd4bee181be6b8a14357';
const TREE338 = '54eff1f7ef1974c180094a16b1d03e5c236340c0';
const V14 = 'V14-consonant-or-filter';
const V15 = 'V15-french-lexical-boundary';
const HISTORY_BLOBS = {
  'docs/geidai-voice-2026.json': '6313309c3056aefc4e9db0fa872025eacdf939fa',
  'docs/geidai-voice-2026.md': '1274fb80dc788e52e95e0c04896ea2671d3a805a',
  'docs/geidai-voice-2026.schema.json': 'cac47597e94de1e973341184163f046377396ded',
  'test/geidai-voice-crosswalk.test.js': '6dc12096115e7c28113c2018765a4beb88da47ed'
};
const ROUTES = new Map([
  [V14, ['italian-stop-diction-studio', 'vowel-resonance-bridge']],
  [V15, ['french-word-boundary-route']]
]);
const FILES = id => [
  id + '.html',
  'docs/' + id + '.md',
  'qa/' + id + '.cjs',
  'qa/' + id + '-pcm.cjs'
];
const registryPath = 'src/field-studies.js';
const inventoryPath = 'qa/run-all.cjs';
const evidencePaths = [
  ...Object.keys(HISTORY_BLOBS),
  registryPath,
  inventoryPath,
  ...[...ROUTES.values()].flatMap(ids => ids.flatMap(FILES))
];
const gitBlob = bytes => createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
const git = (...args) => spawnSync('git', args, {
  cwd: fileURLToPath(root),
  env: { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0' }
});

test('append-only overlay preserves exact M198 crosswalk identity, prose, schema and test bytes', () => {
  assert.equal(evidence.id, 'OVT-GEIDAI-VOICE-M338-EVIDENCE-v1');
  assert.deepEqual(evidence.historicalCrosswalk, {
    id: 'GEIDAI-UG-VOICE-2026R8',
    path: 'docs/geidai-voice-2026.json',
    test: 'test/geidai-voice-crosswalk.test.js',
    milestone: 'M198',
    commit: M198
  });
  assert.deepEqual(evidence.evidencePin, {
    milestone: 'M338',
    commit: M338,
    tree: TREE338,
    registry: registryPath,
    fixtureInventory: inventoryPath
  });
  assert.equal(historical.snapshot.commit, M198);
  assert.equal(historical.snapshot.lastMilestone, 'M198');
  for (const [path, expected] of Object.entries(HISTORY_BLOBS)) {
    assert.equal(gitBlob(read(path)), expected, path + ' has drifted from the frozen crosswalk');
    assert.equal(evidence.pinnedGitBlobs[path], expected);
  }
});

test('V14 and V15 keep the historical atom and proposal states instead of silently updating them', () => {
  assert.deepEqual(evidence.rows.map(row => row.id), [V14, V15]);
  const [v14, v15] = evidence.rows;
  assert.deepEqual(v14.historical, {
    state: 'pending-slice',
    routeIds: ['italian-diction-gate', 'vowel-resonance-bridge']
  });
  assert.deepEqual(v15.historical, {
    state: 'missing-software',
    routeIds: [],
    proposalMilestone: 'M202',
    proposalStatus: 'proposal-only',
    proposalEvidenceRoute: null
  });
  for (const row of evidence.rows) {
    const old = historical.atoms.find(atom => atom.id === row.id);
    assert.ok(old, row.id);
    assert.equal(old.state, row.historical.state);
    assert.deepEqual(old.routes, row.historical.routeIds);
    assert.equal(old.assignmentVerified, false);
    assert.equal(old.degreeCredit, false);
    assert.equal(row.pinState, 'registered-software-slices');
  }
  assert.equal(historical.proposedNext.milestone, 'M202');
  assert.equal(historical.proposedNext.status, 'proposal-only');
  assert.equal(historical.proposedNext.evidenceRoute, null);
  assert.deepEqual(v14.notARegisteredAlias, {
    proposed: 'italian-diction-gate',
    released: 'italian-stop-diction-studio'
  });
  assert.equal(FIELD_STUDIES.some(room => room.id === v14.notARegisteredAlias.proposed), false);
});

test('all exact software room, source and independent entrypoint paths are present', () => {
  assert.deepEqual(Object.keys(evidence.pinnedGitBlobs).sort(), evidencePaths.toSorted());
  for (const sha of Object.values(evidence.pinnedGitBlobs)) assert.match(sha, /^[a-f0-9]{40}$/);
  const registry = new Map(FIELD_STUDIES.map(room => [room.id, room.file]));
  for (const row of evidence.rows) {
    assert.deepEqual(row.routes.map(r => r.id), ROUTES.get(row.id));
    for (const route of row.routes) {
      assert.equal(registry.get(route.id), route.page, 'not a registered route: ' + route.id);
      const paths = [route.page, route.spec, route.uiFixture, route.pcmFixture];
      assert.deepEqual(paths, FILES(route.id));
      for (const path of paths) assert.ok(read(path).length > 0, path);
    }
  }
});

test('current canonical runner includes the UI and own PCM fixture exactly once for each room', () => {
  const check = spawnSync(process.execPath, [inventoryPath, '--list-fixtures'], {
    cwd: fileURLToPath(root),
    encoding: 'utf8',
    timeout: 15000
  });
  assert.equal(check.status, 0, check.error?.message ?? check.stderr);
  const plan = JSON.parse(check.stdout);
  const expected = new Map([
    ['italian-stop-diction-studio', ['italian-stop-diction-studio.cjs', 'italian-stop-diction-studio-pcm.cjs']],
    ['vowel-resonance-bridge', ['vowel-resonance-bridge.cjs', 'vowel-resonance-bridge-pcm.cjs']],
    ['french-word-boundary-route', [
      'french-word-boundary-route.cjs', 'french-word-boundary-route-pcm.cjs',
      'french-weak-e.cjs', 'french-weak-e-pcm.cjs'
    ]]
  ]);
  for (const [room, fixtures] of expected) {
    assert.ok(Array.isArray(plan.rooms[room]), room);
    for (const fixture of fixtures) {
      assert.equal(plan.rooms[room].filter(candidate => candidate === fixture).length, 1, room + ': ' + fixture);
      assert.equal(plan.plannedFixtures.filter(candidate => candidate === fixture).length, 1, fixture);
      assert.deepEqual(Object.keys(plan.rooms).filter(key => plan.rooms[key].includes(fixture)), [room]);
    }
  }
});

test('local evidence describes the bounded foil and is explicitly not a curriculum, learner or browser-run result', () => {
  assert.deepEqual(evidence.policy, {
    appendixChangesHistoricalCrosswalk: false,
    institutionalAssignmentVerified: false,
    institutionalSyllabusDetailsVerified: false,
    degreeCredit: false,
    actualPronunciationOrVoiceVerified: false,
    learnerMasteryVerified: false,
    browserExecutionEvidenceIncluded: false,
    coverageNumeratorChange: 0,
    coverageDenominatorChange: 0,
    degreeCoveragePercentage: null
  });
  const [v14, v15] = evidence.rows;
  const [italian, vowel] = v14.routes;
  const [french] = v15.routes;
  assert.match(italian.softwareObservable, /simulated.*stop closure and release.*written vowel/);
  assert.match(vowel.softwareObservable, /synthetic spectral bands.*fundamental, note onset and duration fixed/);
  assert.match(french.softwareObservable, /synthetic \/z\/.*pitch and onset fixed.*same-count wrong-word foil/);
  assert.deepEqual(french.guidePair, ['les hommes', 'les harpes']);
  assert.deepEqual(french.transferPair, ['les hiboux', 'les hivers']);
  assert.match(v14.humanBoundary, /Instructor verification.*These controls do not measure a human voice/);
  assert.match(v15.humanBoundary, /instructor must verify sung diction.*not a general French singing rule or a verified institutional assignment/);
});

test('when M338 is available locally, recorded blob IDs and route identities reconcile against its exact tree', context => {
  const probe = git('rev-parse', '--verify', M338 + '^{tree}');
  if (probe.status !== 0) {
    context.skip('Frozen M338 Git object unavailable (e.g. shallow clone or copied artifact); no historical Git-tree verification claimed');
    return;
  }
  assert.equal(probe.stdout.toString().trim(), TREE338);
  const tree = git('ls-tree', '-rz', M338, '--', ...evidencePaths);
  assert.equal(tree.status, 0, tree.stderr?.toString());
  const listed = Object.fromEntries(tree.stdout.toString().split('\0').filter(Boolean).map(entry => {
    const match = /^100644 blob ([a-f0-9]{40})\t(.+)$/.exec(entry);
    assert.ok(match, entry);
    return [match[2], match[1]];
  }));
  assert.deepEqual(listed, evidence.pinnedGitBlobs);
  const atPin = git('show', M338 + ':' + registryPath);
  assert.equal(atPin.status, 0, atPin.stderr?.toString());
  const registryAtPin = atPin.stdout.toString();
  for (const id of [...ROUTES.values()].flat()) {
    assert.ok(registryAtPin.includes("id: '" + id + "', file: '" + id + ".html'"), id);
  }
  assert.ok(!registryAtPin.includes("id: 'italian-diction-gate'"));
  const oldInventory = git('show', M338 + ':' + inventoryPath);
  assert.equal(oldInventory.status, 0, oldInventory.stderr?.toString());
  const inventoryAtPin = oldInventory.stdout.toString();
  for (const id of [...ROUTES.values()].flat()) {
    assert.ok(!inventoryAtPin.includes("'" + id + "-pcm.cjs'"), id + ' did not have its own PCM entry at the pin');
  }
  assert.match(inventoryAtPin, /id === 'french-word-boundary-route'.*'french-weak-e-pcm\.cjs'/);
});
