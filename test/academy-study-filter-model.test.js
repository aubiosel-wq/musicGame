import test from 'node:test';
import assert from 'node:assert/strict';
import { createAcademyStudyMatcher } from '../src/academy-study-filter-model.js';
import { FIELD_STUDIES } from '../src/field-studies.js';
import { atlasRooms, searchAtlas } from '../src/learning-atlas-model.js';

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
