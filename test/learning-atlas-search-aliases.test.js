import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_STUDIES } from '../src/field-studies.js';
import { createAcademyStudyMatcher } from '../src/academy-study-filter-model.js';
import { DISTRICTS, atlasRooms, createAtlasSearchIndex, placeRooms, searchAtlas } from '../src/learning-atlas-model.js';

const cases = [
  ['终止四六', 'six-four-fork', 'score'],
  ['经过四六', 'six-four-fork', 'score'],
  ['cadential six-four', 'six-four-fork', 'score'],
  ['passing six-four', 'six-four-fork', 'score'],
  ['metric modulation', 'metric-pivot-deck', 'score'],
  ['ring modulation', 'ring-sideband', 'sound'],
  ['aliasing', 'sample-fold', 'sound'],
  ['奈奎斯特', 'sample-fold', 'sound'],
  ['  ＣＡＤÉＮＴＩＡＬ—ＳＩＸ‑ＦＯＵＲ  ', 'six-four-fork', 'score'],
  ['passing / six_four', 'six-four-fork', 'score'],
  ['METRIC　modulation', 'metric-pivot-deck', 'score'],
  ['ALÍASING', 'sample-fold', 'sound'],
];
const ids = rooms => rooms.map(({ id }) => id);
const catalog = ids(FIELD_STUDIES);
const rooms = placeRooms(atlasRooms(FIELD_STUDIES));

test('curated course phrases reach the same registered door in Atlas and Academy', () => {
  const eager = createAtlasSearchIndex(rooms);
  const lazy = createAtlasSearchIndex(rooms, { lazy: true });
  const unranked = createAtlasSearchIndex(rooms, { ranked: false, lazy: true });
  const academy = createAcademyStudyMatcher(FIELD_STUDIES);

  for (const [query, id, district] of cases) {
    const expected = rooms.find(room => room.id === id);
    assert.equal(expected.file, id + '.html');
    assert.equal(expected.area, district);
    assert.deepEqual(searchAtlas(rooms, query), [expected], query);
    for (const search of [eager, lazy, unranked]) {
      const result = search(query);
      assert.deepEqual(result, [expected], query);
      assert.equal(result[0], expected, 'matching preserves room identity');
      assert.deepEqual(search(query, room => room.area !== district), [], query);
    }
    assert.deepEqual([...academy(query).ids], [id], query + ': all');
    for (const { id: area } of DISTRICTS) {
      const result = academy(query, area);
      assert.equal(result.active, true);
      assert.deepEqual([...result.ids], district === area ? [id] : [], query + ': ' + area);
    }
  }
});

test('only a complete normalized alias adds a result; do not pool alias and generic tokens', () => {
  const academy = createAcademyStudyMatcher(FIELD_STUDIES);
  const search = createAtlasSearchIndex(rooms, { lazy: true });
  for (const query of [
    'cadential', 'cadential passing six-four', 'cadential six-four 谱作廊',
    'metric old 时值 modulation', 'ring sideband modulation', 'aliasing 奈奎斯特',
    '踏板四六', 'Flam Drag', '——·/_',
  ]) {
    assert.deepEqual(searchAtlas(rooms, query), [], query);
    assert.deepEqual(search(query), [], query);
    const result = academy(query);
    assert.equal(result.active, true, query);
    assert.deepEqual([...result.ids], [], query);
  }
});

test('legacy search and blank browsing preserve the original lesson and link order', () => {
  const academy = createAcademyStudyMatcher(FIELD_STUDIES);
  assert.deepEqual([...academy('  ').ids], catalog);
  for (const [query, expected] of [
    ['hemiola', ['hemiola-bridge']],
    ['sight singing', ['sightsinging-pitch-studio', 'sightsinging-phrase-studio']],
    ['旧时值 节拍调制', ['metric-pivot-deck']],
    ['环形调制', ['ring-sideband']],
    ['混叠', ['sample-fold']],
    ['采样', ['stem-null-studio', 'loudness-delivery-booth', 'intersample-peak-lab', 'sightsinging-phrase-studio', 'sample-fold']],
  ]) {
    assert.deepEqual([...academy(query).ids], expected, query);
    const found = new Set(ids(searchAtlas(rooms, query)));
    assert.deepEqual(catalog.filter(id => found.has(id)), expected, query);
  }
});

test('alias-only hits get the existing ranking and never reorder an unranked list', () => {
  const alias = { id: 'a', title: 'Exercise', searchAliases: ['teaching term'], rank: 3 };
  const both = { id: 'b', title: 'Series', focus: 'teaching term', searchAliases: ['teaching term'], rank: 2 };
  const title = { id: 'c', title: 'Teaching term', rank: 7 };
  const roster = [alias, both, title];
  assert.deepEqual(ids(searchAtlas(roster, 'Teaching-Term')), ['c', 'b', 'a']);
  assert.deepEqual(ids(createAtlasSearchIndex(roster)('Teaching-Term')), ['c', 'b', 'a']);
  assert.deepEqual(ids(createAtlasSearchIndex(roster, { ranked: false })('Teaching-Term')), ['a', 'b', 'c']);
});

test('alias hits retain district-first lazy normalization and warm cache reuse', ({ mock }) => {
  const entry = (id, title) => ({ id, title, file: id + '.html' });
  const academy = createAcademyStudyMatcher([
    entry('metric-pivot-deck', 'aliascountscore'),
    entry('ring-sideband', 'aliascountsound'),
  ]);
  const normalize = String.prototype.normalize;
  let calls = 0;
  const spy = mock.method(String.prototype, 'normalize', function (...args) {
    if (args[0] === 'NFKD') calls++;
    return normalize.apply(this, args);
  });
  const check = (query, district, expected, budget) => {
    const before = calls;
    assert.deepEqual([...academy(query, district).ids], expected, query + ': ' + district);
    assert.equal(calls - before, budget, query + ': ' + district);
  };
  try {
    check('', 'score', ['metric-pivot-deck'], 0);
    check('metric modulation', 'score', ['metric-pivot-deck'], 5);
    check('ring modulation', 'score', [], 2);
    check('ring modulation', 'sound', ['ring-sideband'], 5);
    check('metric modulation', 'all', ['metric-pivot-deck'], 2);
    check('ring modulation', 'all', ['ring-sideband'], 2);
  } finally {
    spy.mock.restore();
  }
});
