import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMY_STUDY_DISTRICTS, createAcademyStudyMatcher } from '../src/academy-study-filter-model.js';
import { FIELD_STUDIES } from '../src/field-studies.js';
import { DISTRICTS, atlasRooms, makeAtlasDistricts, searchAtlas } from '../src/learning-atlas-model.js';

const ids = result => [...result.ids];
const catalogue = FIELD_STUDIES.map(({ id }) => id);
const match = createAcademyStudyMatcher(FIELD_STUDIES);
const entry = (id, title = id, file = id + '.html') => ({ id, title, file });

test('blank queries restore every registered sidebar route and keep the Atlas', () => {
  for (const blank of ['', ' \t\n\u3000', undefined, null]) {
    const result = match(blank);
    assert.equal(result.active, false);
    assert.deepEqual(ids(result), catalogue);
    assert.ok(result.ids.has('learning-atlas'));
  }
  match('').ids.clear();
  assert.deepEqual(ids(match('')), catalogue, 'caller cannot corrupt the stored catalogue');
});

test('every registered title and ID locates its real room without yielding a new route', () => {
  for (const { id, title } of FIELD_STUDIES) {
    for (const query of [id, title]) {
      const result = match(query);
      assert.equal(result.active, true, query);
      assert.ok(result.ids.has(id), query);
      assert.deepEqual(ids(result), catalogue.filter(candidate => result.ids.has(candidate)), query);
    }
  }
});

test('room titles, bilingual identifiers and learning terms use the existing normalizer', () => {
  assert.deepEqual(ids(match('ＡＣＯＵＳＴＩＣＳ　ＬＡＢ')), ['acoustics-lab']);
  assert.deepEqual(ids(match('Ácoustics—Lab')), ['acoustics-lab']);
  assert.deepEqual(ids(match('学院图谱')), ['learning-atlas']);
  assert.deepEqual(ids(match('旧时值 节拍调制')), ['metric-pivot-deck']);
  assert.ok(match('脉冲响应').ids.has('impulse-overlap-bench'));
  assert.ok(match('零相关').ids.has('crossfade-power-deck'));
  assert.ok(match('七踏板').ids.has('harp-string-sweep'));
  assert.ok(match('两层竖琴').ids.has('harp-pedal-banks'));
});

test('filtering does not reorder matching links by Atlas relevance or create links for attached activities', () => {
  const rooms = atlasRooms(FIELD_STUDIES);
  for (const query of ['时值', '声学馆', '换气', '竖琴', '钢琴', 'pitch']) {
    const atlasMatches = new Set(searchAtlas(rooms, query).map(({ id }) => id));
    assert.deepEqual(ids(match(query)), catalogue.filter(id => atlasMatches.has(id)), query);
  }
  assert.deepEqual(ids(match('小号弱音器准备台')), []);
  assert.ok(match('小号唇连工坊').ids.has('trumpet-lip-slur-atelier'));
});

test('unknown text, decorative punctuation, absent room numbers and excess UTF-16 units never restore the directory', () => {
  for (const query of ['zz-m371-no-such-room', '——·/_', '。？！！', '00', '００']) {
    const result = match(query);
    assert.equal(result.active, true);
    assert.equal(result.ids.size, 0);
  }
  assert.deepEqual(ids(match('acoustics-lab'.padEnd(120) + ' no-such-match')), ['acoustics-lab']);
  assert.deepEqual(ids(match('no-such-match'.padEnd(120) + ' acoustics-lab')), []);
});

test('catalogue retains only valid unique manifest routes and their original order', () => {
  const fixture = createAcademyStudyMatcher([
    null, { id: Symbol('invalid'), title: 'invalid', file: 'invalid.html' },
    entry('learning-atlas', '假图谱', 'elsewhere.html'),
    entry('bad', 'unsafe', '../outside.html'),
    entry('alias', '伪入口', 'learning-atlas.html'),
    entry('final-room', ' ', 'final-room.html'),
    entry('second-room', '第二教室'),
    entry('learning-atlas', '学院图谱'),
    entry('duplicate', '重复地址', 'second-room.html'),
    entry('final-room', '最后教室'),
    entry('final-room', '重复标题', 'duplicate.html'),
  ]);
  assert.deepEqual(ids(fixture('')), ['second-room', 'learning-atlas', 'final-room']);
  assert.deepEqual(ids(fixture('教室')), ['second-room', 'final-room']);
  assert.deepEqual(ids(fixture('图谱')), ['learning-atlas']);
  assert.deepEqual(ids(fixture('伪入口')), []);
  assert.deepEqual(ids(createAcademyStudyMatcher(null)('')), []);
});

test('frozen selector choices use the Atlas district order and an explicit All option', () => {
  assert.ok(Object.isFrozen(ACADEMY_STUDY_DISTRICTS));
  assert.ok(ACADEMY_STUDY_DISTRICTS.every(Object.isFrozen));
  assert.deepEqual(ACADEMY_STUDY_DISTRICTS.map(({ id }) => id), ['all', ...DISTRICTS.map(({ id }) => id)]);
  assert.deepEqual(ACADEMY_STUDY_DISTRICTS.map(({ label }) => label), [
    'All districts', 'Rhythm Court', 'Score Gallery', 'Acoustics Hall',
    'Ensemble Stage', 'Tradition Hall', 'New Studios',
  ]);
});

test('named filters partition actual rooms by displayed Atlas district without including its index', () => {
  const seen = new Set();
  const layout = makeAtlasDistricts(atlasRooms(FIELD_STUDIES));
  assert.deepEqual(layout.map(({ id }) => id), DISTRICTS.map(({ id }) => id));
  for (const { id, pages } of layout) {
    const expected = pages.flat().map(room => room.id);
    const result = match('', id);
    assert.equal(result.active, true, id);
    assert.deepEqual(ids(result), expected, id);
    for (const roomId of result.ids) {
      assert.ok(!seen.has(roomId), 'unexpected duplicate district membership: ' + roomId);
      seen.add(roomId);
    }
    result.ids.clear();
    assert.deepEqual(ids(match('', id)), expected, 'caller cannot corrupt membership');
  }
  assert.deepEqual(catalogue.filter(id => !seen.has(id)), ['learning-atlas']);
  assert.ok(match('', 'field').ids.has('occlusion-routing-corridor'), 'legacy studio falls back to New Studios');
  assert.ok(match('', 'field').ids.has('sightsinging-pitch-studio'), 'legacy ear falls back to New Studios');
  assert.deepEqual(ids(match('')), catalogue, 'filtering did not mutate catalogue');
});

test('district and phrase are independent constraints; mismatch never restores other rooms', () => {
  assert.deepEqual(ids(match('rhythm', 'pulse')), ['rhythm-crossroads']);
  assert.deepEqual(ids(match('rhythm', 'score')), ['rhythmic-scaling']);
  assert.deepEqual(ids(match('旧时值 节拍调制', 'score')), ['metric-pivot-deck']);
  assert.deepEqual(ids(match('旧时值 节拍调制', 'sound')), []);
  assert.deepEqual(ids(match('学院图谱', 'all')), ['learning-atlas']);
  for (const { id: district } of ACADEMY_STUDY_DISTRICTS.slice(1)) {
    for (const query of ['harp', '旧时值 节拍调制', '视唱', '学院图谱', '——·/_', 'no-such-topic']) {
      const expected = ids(match(query)).filter(id => match('', district).ids.has(id));
      assert.deepEqual(match(query, district), { active: true, ids: new Set(expected) }, query + ': ' + district);
      assert.deepEqual(ids(match(query, district)), expected, 'registration order changed');
    }
  }
  assert.deepEqual(match('', undefined), match('', 'all'));
});

test('authoritative Atlas metadata overrides manifest district; invalid explicit selectors fail closed', () => {
  const fixture = createAcademyStudyMatcher([
    { ...entry('metric-pivot-deck', '节拍测试'), area: 'sound' },
    { ...entry('sightsinging-pitch-studio', '视唱测试'), area: 'stage' },
    { ...entry('learning-atlas', '学院图谱'), area: 'field' },
    { ...entry('unlisted-room', '新工作室'), area: '__proto__' },
    { ...entry('another-room'), area: 'stage' },
  ]);
  assert.deepEqual(ids(fixture('', 'score')), ['metric-pivot-deck']);
  assert.deepEqual(ids(fixture('', 'sound')), []);
  assert.deepEqual(ids(fixture('', 'field')), ['sightsinging-pitch-studio', 'unlisted-room']);
  assert.deepEqual(ids(fixture('', 'stage')), ['another-room']);
  assert.deepEqual(ids(fixture('学院图谱', 'field')), []);
  const hostile = { toString() { throw Error('district must not be coerced'); } };
  for (const invalid of ['', 'ear', 'studio', '__proto__', 'all ', '../score', null, 1, {}, hostile, Symbol('score')]) {
    assert.deepEqual(fixture('', invalid), { active: true, ids: new Set() });
    assert.deepEqual(fixture('节拍测试', invalid), { active: true, ids: new Set() });
  }
});

test('indexed catalogue matches ranked Atlas matching in exact native order for compound multilingual routes', () => {
  const cases = [
    '小鼓 ＳＮＡＲＥ', '双倚击 ＳＮＡＲＥ', '学院　图谱', '采样 时钟',
    'ＭÈＴＲＩＣ—ｐｉｖｏｔ　旧时值', 'ｊａｐａｎｅｓｅ　楽譜', 'こと__箏',
    'ÉÁR_ＯＢＳＥＲＶＡＴＯＲＹ', '图谱'.padEnd(120) + ' 附加不匹配项',
    ' '.repeat(119) + '😀学院图谱', '♯ ♭', '00', '。！',
  ];
  const atlas = FIELD_STUDIES.find(room => room.id === 'learning-atlas');
  const byId = new Map([...atlasRooms(FIELD_STUDIES), { id: atlas.id, title: atlas.title }].map(room => [room.id, room]));
  const expectedRooms = catalogue.map(id => ({ ...byId.get(id), rank: '  ' }));

  for (const query of cases) {
    const phrase = query.slice(0, 120).trim();
    const eligibleText = /[\p{L}\p{N}]/u.test(phrase.normalize('NFKD'));
    for (const { id: district } of ACADEMY_STUDY_DISTRICTS) {
      const candidates = expectedRooms.filter(room =>
        district === 'all' ||
        (room.id !== 'learning-atlas' && (DISTRICTS.some(({ id }) => id === room.area) ? room.area : 'field') === district));
      const expectedHits = new Set(eligibleText ? searchAtlas(candidates, phrase).map(({ id }) => id) : []);
      const expected = candidates.filter(room => expectedHits.has(room.id)).map(({ id }) => id);
      const actual = match(query, district);
      assert.equal(actual.active, true, query + ': ' + district);
      assert.deepEqual(ids(actual), expected, query + ': ' + district);
      actual.ids.clear();
      assert.deepEqual(ids(match(query, district)), expected, 'caller cannot mutate indexed hits');
    }
  }

  // Pin real positive mixed-script results independently of the shared Atlas helper.
  assert.deepEqual(ids(match('双倚击 ＳＮＡＲＥ', 'stage')), ['snare-grace']);
  assert.deepEqual(ids(match('ＭÈＴＲＩＣ—ｐｉｖｏｔ　旧时值', 'score')), ['metric-pivot-deck']);
});

test('text normalization is lazy by eligible district and then reused for All', ({ mock }) => {
  const counts = { first: 0, second: 0 };
  const normalize = String.prototype.normalize;
  const counter = mock.method(String.prototype, 'normalize', function (...args) {
    const value = String(this);
    if (/AAfirstrosterqy/i.test(value)) counts.first++;
    if (/AAsecondrosterqy/i.test(value)) counts.second++;
    return normalize.apply(this, args);
  });
  try {
    const fresh = createAcademyStudyMatcher([
      { ...entry('xb-one', 'AAfirstrosterqy 学习室'), area: 'sound' },
      { ...entry('xb-two', 'AAsecondrosterqy 学习室'), area: 'score' },
    ]);
    assert.deepEqual(ids(fresh('', 'sound')), ['xb-one']);
    assert.deepEqual(ids(fresh('。！', 'sound')), []);
    assert.deepEqual(ids(fresh('学习室', 'bogus')), []);
    assert.deepEqual(counts, { first: 0, second: 0 }, 'browsing and rejected queries must not compile text');

    assert.deepEqual(ids(fresh('学习室', 'sound')), ['xb-one']);
    assert.ok(counts.first > 0, 'the eligible room must compile once');
    assert.equal(counts.second, 0, 'the other district must remain cold');
    const firstPass = counts.first;

    assert.deepEqual(ids(fresh('xb-one', 'sound')), ['xb-one']);
    assert.equal(counts.first, firstPass, 'different queries must reuse normalized room text');
    assert.deepEqual(ids(fresh('学习室')), ['xb-one', 'xb-two']);
    assert.equal(counts.first, firstPass, 'All must reuse the already-normalized district room');
    assert.ok(counts.second > 0, 'All must compile the previously excluded room');

    const afterAll = { ...counts };
    assert.deepEqual(ids(fresh('xb-two', 'score')), ['xb-two']);
    assert.deepEqual(counts, afterAll, 'switching to another district after All must reuse its normalized room text');
  } finally {
    counter.mock.restore();
  }
});
