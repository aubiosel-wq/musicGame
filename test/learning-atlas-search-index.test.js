import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELD_STUDIES } from '../src/field-studies.js';
import { DISTRICTS, atlasRooms, createAtlasSearchIndex, placeRooms, searchAtlas } from '../src/learning-atlas-model.js';

// Independent frozen oracle for the behavior before the index. In particular,
// rank is searchable at a two-digit minimum and ties are stable.
function normalizeOld(value) {
  return String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/♯/g, '#').replace(/♭/g, 'b').replace(/[-‐‑–—_/·]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function oldMatches(rooms, query, ranked = true) {
  const terms = normalizeOld(String(query ?? '').slice(0, 120)).split(' ').filter(Boolean);
  if (!terms.length) return [];
  const result = [];
  for (const room of rooms) {
    if (!room) continue;
    const title = normalizeOld(room.title), id = normalizeOld(room.id);
    const text = normalizeOld([title, id, room.focus, DISTRICTS.find(x => x.id === room.area)?.name,
      room.specialist?.id, room.specialist?.title, room.specialist?.terms, String(room.rank ?? '').padStart(2, '0')].join(' '));
    if (!terms.every(t => text.includes(t))) continue;
    const score = terms.reduce((sum, t) => sum + (title.startsWith(t) ? 5 : title.includes(t) ? 4 : id.includes(t) ? 3 : 1), 0);
    result.push({ room, score });
  }
  if (ranked) result.sort((a, b) => b.score - a.score || (a.room.rank ?? 0) - (b.room.rank ?? 0));
  return result.map(x => x.room);
}
function sameRooms(got, want, context = '') {
  assert.equal(got.length, want.length, context);
  for (let i = 0; i < want.length; i++) assert.equal(got[i], want[i], `${context}: index ${i}`);
}

test('Atlas ranked and catalog unranked indexes match the old oracle across the registered corpus', () => {
  const rooms = placeRooms(atlasRooms(FIELD_STUDIES));
  const ranked = createAtlasSearchIndex(rooms);
  const unranked = createAtlasSearchIndex(rooms, { ranked: false });
  const queries = new Set(['', null, undefined, 12, '  ', '/// _ ', '谱', '節拍', '調', '合奏', '舞台', '旋律',
    '小鼓 倚击', 'café', '𝄞', 'A♭', 'D♯', 'ＳＡＭＰＬＥ', 'score\nphase', 'ring—sideband', '00', '01', '99', 101]);
  for (const room of rooms) {
    queries.add(room.id);
    queries.add(room.title);
    queries.add(room.focus.slice(0, 8));
    queries.add(`${room.id.split('-')[0]} ${room.focus.slice(0, 4)}`);
  }
  for (const query of queries) {
    const context = `query ${String(query)}`;
    sameRooms(ranked(query), oldMatches(rooms, query), context);
    sameRooms(searchAtlas(rooms, query), oldMatches(rooms, query), context);
    sameRooms(unranked(query), oldMatches(rooms, query, false), context);
  }
});

test('tokens can match across normalized name, route, focus, district, specialist fields and rank', () => {
  const room = { title: 'Étude·Ｃ♯ Rhythm', id: 'join‑tone', focus: 'A♭ 听觉', area: 'score',
    specialist: { id: 'S02', title: '声乐', terms: '歌剧 voix' }, rank: 7 };
  const another = { title: 'Exercise', focus: 'A♭ 听觉', area: 'sound', rank: 70 };
  const index = createAtlasSearchIndex([room, another]);
  const district = DISTRICTS.find(({ id }) => id === 'score').name;
  sameRooms(index(`E\u0301TUDE c#_rhythm Join/tone Ab\t听觉 S02 声乐 VOIX 07 ${district}`), [room]);
  sameRooms(index('a♭ A\u266d 听觉'), [room, another]);
  sameRooms(index(`${district} 070`), []);
  sameRooms(index('——·/_'), []);
  sameRooms(index('e\u0301tude' + ' '.repeat(114) + 'Ω-not-inspected'), [room]);
  sameRooms(index('e\u0301tude' + ' '.repeat(113) + 'Ω-inspected'), []);
});

test('ranked index weighs title prefix, title substring, route and other fields in order', () => {
  const focus = { id: 'focus', title: 'Other', focus: 'pick', rank: 1 };
  const tail = { id: 'tail', title: 'We pick', rank: 2 };
  const route = { id: 'pick-route', title: 'Rhythm', rank: 3 };
  const late = { id: 'a-late', title: 'pick room', rank: 9 };
  const firstTie = { id: 'first-tie', title: 'pick room', rank: 5 };
  const secondTie = { id: 'second-tie', title: 'pick room', rank: 5 };
  const rooms = [focus, tail, late, secondTie, route, firstTie];
  sameRooms(createAtlasSearchIndex(rooms)('pick'), [secondTie, firstTie, late, tail, route, focus]);
  sameRooms(createAtlasSearchIndex(rooms, { ranked: false })('pick'), rooms);
  sameRooms(createAtlasSearchIndex(rooms)('pick', room => room !== route && room.rank >= 5), [secondTie, firstTie, late]);
});

test('lazy index compiles only eligible candidates and does not reread a warmed row', () => {
  const reads = { a: 0, b: 0, c: 0 };
  const rooms = ['a', 'b', 'c'].map(id => ({ id, get title() { reads[id]++; return `${id} instrument`; } }));
  const [a, b, c] = rooms;
  const index = createAtlasSearchIndex(rooms, { ranked: false, lazy: true });
  assert.deepEqual(reads, { a: 0, b: 0, c: 0 });
  sameRooms(index('  — ', () => assert.fail('predicate accessed for an empty query')), []);
  sameRooms(index('nothing', room => room === b), []);
  sameRooms(index('instrument', room => room === b), [b]);
  assert.deepEqual(reads, { a: 0, b: 1, c: 0 });
  sameRooms(index('instrument', room => room !== c), [a, b]);
  assert.deepEqual(reads, { a: 1, b: 1, c: 0 });
  sameRooms(index('instrument'), [a, b, c]);
  assert.deepEqual(reads, { a: 1, b: 1, c: 1 });
  sameRooms(index('instrument', room => room !== a), [b, c]);
  assert.deepEqual(reads, { a: 1, b: 1, c: 1 });
});

test('eager snapshots and lazy first-eligible snapshots retain references; legacy search stays live', () => {
  const a = { id: 'a', title: 'Common early', rank: 1 };
  const b = { id: 'b', title: 'Common late', rank: 9 };
  const rooms = [b, a];
  const eager = createAtlasSearchIndex(rooms), lazy = createAtlasSearchIndex(rooms, { lazy: true });
  sameRooms(lazy('early', room => room === a), [a]);
  a.title = 'Common arch'; a.rank = 10;
  b.title = 'Common bay'; b.rank = 4;
  const c = { id: 'c', title: 'Common cab', rank: 2 };
  rooms.push(c);
  sameRooms(searchAtlas(rooms, 'common'), [c, b, a]);
  sameRooms(searchAtlas(rooms, 'arch'), [a]);
  sameRooms(searchAtlas(rooms, 'early'), []);
  sameRooms(eager('common'), [a, b]);
  sameRooms(eager('early'), [a]);
  sameRooms(eager('bay'), []);
  sameRooms(lazy('common'), [a, b]);
  sameRooms(lazy('early'), [a]);
  sameRooms(lazy('bay'), [b]);
  sameRooms(lazy('cab'), []);
  sameRooms(lazy('arch'), []);
});

test('sparse corpus handling and per-query result arrays stay isolated', () => {
  const a = { id: 'a', title: 'same' }, b = { id: 'b', title: 'same' };
  const rooms = [a, , b, a];
  const eager = createAtlasSearchIndex(rooms), lazy = createAtlasSearchIndex(rooms, { ranked: false, lazy: true });
  const found = eager('same');
  sameRooms(found, [a, b, a]);
  found.splice(0);
  sameRooms(eager('same'), [a, b, a]);
  sameRooms(lazy('same'), [a, b, a]);
});
