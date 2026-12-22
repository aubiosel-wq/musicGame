import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_STUDIES } from '../src/field-studies.js';
import { createAcademyStudyMatcher } from '../src/academy-study-filter-model.js';
import { DISTRICTS, atlasRooms, createAtlasSearchIndex, exactAnnexSearchRoom, placeRooms, searchAtlas } from '../src/learning-atlas-model.js';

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
const vocabulary = [
  ['信号检测', 'masking-control', 'sound'],
  ['信号检测论', 'masking-control', 'sound'],
  ['信號偵測理論', 'masking-control', 'sound'],
  ['signal detection', 'masking-control', 'sound'],
  ['signal detection theory', 'masking-control', 'sound'],
  ['signal detection criterion', 'masking-control', 'sound'],
  ['同时掩蔽', 'masking-control', 'sound'],
  ['simultaneous masking', 'masking-control', 'sound'],
  ['预现音', 'functional-keyboard', 'score'],
  ['先现音', 'functional-keyboard', 'score'],
  ['anticipation', 'functional-keyboard', 'score'],
  ['时值扩张', 'rhythmic-scaling', 'score'],
  ['时值缩减', 'rhythmic-scaling', 'score'],
  ['节奏增值', 'rhythmic-scaling', 'score'],
  ['节奏减值', 'rhythmic-scaling', 'score'],
  ['節奏增值', 'rhythmic-scaling', 'score'],
  ['節奏減值', 'rhythmic-scaling', 'score'],
  ['rhythmic augmentation', 'rhythmic-scaling', 'score'],
  ['rhythmic diminution', 'rhythmic-scaling', 'score'],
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

test('M408 syllabus vocabulary reaches one existing room in both indexes', () => {
  const indexed = createAtlasSearchIndex(rooms);
  const academy = createAcademyStudyMatcher(FIELD_STUDIES);
  for (const [query, id, district] of [
    ...vocabulary,
    ['  ＳＩＧＮＡＬ　ＤＥＴＥＣＴＩＯＮ—ＴＨＥＯＲＹ  ', 'masking-control', 'sound'],
    ['ＡＮＴＩＣＩＰＡＴＩＯＮ', 'functional-keyboard', 'score'],
    ['Rhythmic-DIMINUTION', 'rhythmic-scaling', 'score'],
  ]) {
    const target = rooms.find(room => room.id === id);
    assert.equal(target.area, district, query);
    assert.equal(target.file, id + '.html', query);
    assert.equal(FIELD_STUDIES.filter(room => room.id === id).length, 1, query);
    assert.deepEqual(searchAtlas(rooms, query), [target], query);
    assert.deepEqual(indexed(query), [target], query);
    assert.equal(indexed(query)[0], target, query);
    assert.deepEqual([...academy(query).ids], [id], query);
    for (const { id: area } of DISTRICTS) {
      assert.deepEqual([...academy(query, area).ids], area === district ? [id] : [], query + ': ' + area);
    }
  }
});

test('M408 keeps full-roster title, route and legacy query order on both surfaces', () => {
  const newIds = new Set(vocabulary.map(([, id]) => id));
  const existingFields = room => {
    const copy = { ...room };
    if (newIds.has(room.id)) delete copy.searchAliases;
    return copy;
  };
  const originalAtlas = createAtlasSearchIndex(rooms.map(existingFields), { lazy: true });
  const currentAtlas = createAtlasSearchIndex(rooms, { lazy: true });
  const atlas = FIELD_STUDIES.find(room => room.id === 'learning-atlas');
  const originalRooms = new Map(atlasRooms(FIELD_STUDIES).map(room => [room.id, existingFields(room)]));
  originalRooms.set(atlas.id, { id: atlas.id, file: atlas.file, title: atlas.title });
  const originalAcademy = createAtlasSearchIndex(FIELD_STUDIES.map(({ id }) => ({
    ...originalRooms.get(id), rank: '  ',
  })), { ranked: false, lazy: true });
  const currentAcademy = createAcademyStudyMatcher(FIELD_STUDIES);
  const originals = new Set([
    ...FIELD_STUDIES.flatMap(({ id, title }) => [id, title]),
    ...cases.map(([query]) => query),
    '信号','判决','掩蔽','和声','切分','采样','持续音','终止','时值','节奏',
    'masking','signal','detection','detection theory','signal detection score','signal augmentation',
    'anticipation score','augmentation','diminution','rhythmic augmentation score','rhythmic diminution 谱作廊',
  ]);
  assert.ok(originals.size > 440);
  for (const query of originals) {
    assert.deepEqual(ids(currentAtlas(query)), ids(originalAtlas(query)), 'Atlas: ' + query);
    assert.deepEqual([...currentAcademy(query).ids], ids(originalAcademy(query)), 'Academy: ' + query);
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

const attachedVocabulary = [
  ['lyric-prosody-stage', [
    '双元音尾滑音轨', '双元音', '英语双元音', '英文双元音', '雙元音', '英語雙元音', '英文雙元音',
    'diphthong', 'diphthongs', 'english diphthong', 'english diphthongs',
    '  ＥＮＧＬＩＳＨ　ＤＩＰＨＴＨＯＮＧＳ  ',
  ]],
  ['reed-clef-rehearsal', [
    '双簧换管桥', '英国管', '英國管', '英国管换管', '双簧管换英国管',
    'english horn', 'english horn doubling', 'cor anglais', 'ＥＮＧＬＩＳＨ—ＨＯＲＮ',
  ]],
];

test('M430 exact optional-practice names and terms find their existing New Studios doors', () => {
  const searches = [
    createAtlasSearchIndex(rooms),
    createAtlasSearchIndex(rooms, { lazy: true }),
    createAtlasSearchIndex(rooms, { ranked: false, lazy: true }),
  ];
  const academy = createAcademyStudyMatcher(FIELD_STUDIES);

  for (const [id, queries] of attachedVocabulary) {
    const target = rooms.find(room => room.id === id);
    assert.equal(target.area, 'field');
    assert.equal(target.file, id + '.html');
    assert.equal(FIELD_STUDIES.filter(room => room.id === id).length, 1);
    for (const query of queries) {
      assert.equal(exactAnnexSearchRoom(query), id, query);
      assert.deepEqual(searchAtlas(rooms, query), [target], query);
      for (const search of searches) {
        const result = search(query);
        assert.equal(result[0], target, query);
        assert.deepEqual(result, [target], query);
        for (const { id: area } of DISTRICTS) {
          assert.deepEqual(search(query, room => room.area === area),
            area === 'field' ? [target] : [], query + ': ' + area);
        }
      }
      assert.deepEqual([...academy(query).ids], [id], query);
      for (const { id: area } of DISTRICTS) {
        assert.deepEqual([...academy(query, area).ids], area === 'field' ? [id] : [], query + ': ' + area);
      }
    }
  }
});

test('M430 attached-practice phrases do not broaden or reorder existing room, instrument and diction searches', () => {
  const touched = new Set(attachedVocabulary.map(([id]) => id));
  const withoutNewAliases = room => {
    if (!touched.has(room.id)) return room;
    const { searchAliases, ...prior } = room;
    return prior;
  };
  const originalAtlas = createAtlasSearchIndex(rooms.map(withoutNewAliases), { lazy: true });
  const currentAtlas = createAtlasSearchIndex(rooms, { lazy: true });
  const priorRooms = new Map(atlasRooms(FIELD_STUDIES).map(room => [room.id, withoutNewAliases(room)]));
  const originalAcademy = createAtlasSearchIndex(FIELD_STUDIES.map(({ id, file, title }) => ({
    ...(priorRooms.get(id) ?? { id, file, title }), rank: '  ',
  })), { ranked: false, lazy: true });
  const currentAcademy = createAcademyStudyMatcher(FIELD_STUDIES);
  const historical = new Set([
    ...FIELD_STUDIES.flatMap(({ id, title }) => [id, title]),
    ...cases.map(([query]) => query),
    ...vocabulary.map(([query]) => query),
    '元音', '雙元', '双元', '双簧管', '換管', '换管', 'melisma', 'english', 'horn', 'diph',
    'anglaise', 'anglais', 'cor', 'double reed', 'anglais doubling', 'english horn studio',
    'english diphthong lyric', '双元音 新工作室', '双元音英国管', 'diphthong cor anglais',
  ]);

  assert.ok(historical.size > 448);
  assert.equal(exactAnnexSearchRoom(null), null);
  for (const query of historical) {
    assert.equal(exactAnnexSearchRoom(query), null, 'Exact attachment: ' + query);
    assert.deepEqual(ids(currentAtlas(query)), ids(originalAtlas(query)), 'Atlas: ' + query);
    assert.deepEqual([...currentAcademy(query).ids], ids(originalAcademy(query)), 'Academy: ' + query);
  }
  for (const [, queries] of attachedVocabulary) {
    for (const query of queries) {
      assert.deepEqual(originalAtlas(query), [], 'Atlas prior: ' + query);
      assert.deepEqual(originalAcademy(query), [], 'Academy prior: ' + query);
    }
  }
});
