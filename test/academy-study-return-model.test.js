import test from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMY_STUDY_RETURN_KEY as key, createAcademyStudyReturnPolicy } from '../src/academy-study-return-model.js';
import { createAcademyStudyMatcher } from '../src/academy-study-filter-model.js';
import { FIELD_STUDIES } from '../src/field-studies.js';

const policy = createAcademyStudyReturnPolicy(FIELD_STUDIES, createAcademyStudyMatcher(FIELD_STUDIES));
const origin = 'https://music.example';
const academyHref = origin + '/overtone/index.html?lang=zh#rhythm';
const destinationHref = origin + '/overtone/crossfade-power-deck.html';
const input = Object.freeze({ academyHref, destinationHref, studyId: 'crossfade-power-deck',
  query: '  零相关  ', district: 'sound' });
const expected = { studyId: input.studyId, query: input.query, district: input.district };

test('a directory snapshot survives structured cloning and leaves unrelated history state untouched', () => {
  const previous = Object.freeze({ router: { route: 'rhythm' }, scroll: 73, token: null });
  const state = policy.capture(previous, input);
  assert.notEqual(state, previous);
  assert.equal(state.router, previous.router);
  assert.equal(Object.hasOwn(previous, key), false);
  assert.deepEqual(policy.restore(structuredClone(state), academyHref), expected);
  assert.ok(Object.isFrozen(policy.restore(state, academyHref)));
  assert.deepEqual(policy.clear(state), previous);
  assert.ok(Object.hasOwn(state, key), 'clear must not mutate an earlier entry');
});

test('clearing respects null, empty records, prior unrelated data, and unsupported state', () => {
  const first = policy.capture(null, input);
  const second = policy.capture(first, input);
  assert.equal(policy.clear(first), null);
  assert.equal(policy.clear(second), null);
  assert.deepEqual(policy.clear({ ...second, router: false }), { router: false });
  assert.deepEqual(policy.clear(policy.capture({}, input)), {});
  for (const value of [null, undefined, [], 1, false, '', new Map(), {}, { metadata: 1 }]) {
    assert.equal(policy.clear(value), undefined);
    if (value !== null && (typeof value !== 'object' || Array.isArray(value) || value instanceof Map)) {
      assert.equal(policy.capture(value, input), undefined);
    }
  }
  assert.deepEqual(policy.clear({ [key]: { other: 'bad' }, retained: true }), { retained: true });
});

test('one real exact path for each registered room is accepted at the application root and in a subdirectory', () => {
  for (const { id, file } of FIELD_STUDIES) {
    for (const base of ['/','/game/index.html#graduate']) {
      const source = new URL(base, origin).href;
      const input = { academyHref: source, destinationHref: new URL(file, source).href,
        studyId: id, query: id, district: 'all' };
      const state = policy.capture(null, input);
      assert.ok(state, id);
      assert.deepEqual(policy.restore(state, source), { studyId: id, query: id, district: 'all' });
    }
  }
});

test('destination is the exact registered sibling document, not a query, fragment, alias, or outside path', () => {
  for (const next of [
    { destinationHref: destinationHref + '#other' },
    { destinationHref: destinationHref + '?other' },
    { destinationHref: destinationHref.replace('https:', 'http:') },
    { destinationHref: destinationHref.replace('music.example', 'else.example') },
    { destinationHref: destinationHref.replace('/overtone/', '/') },
    { destinationHref: './crossfade-power-deck.html' },
    { destinationHref: origin + '/overtone/metric-pivot-deck.html' },
    { academyHref: origin + '/overtone/crossfade-power-deck.html' },
    { academyHref: 'https://name@music.example/overtone/index.html' },
    { academyHref: 'file:///overtone/index.html' },
    { academyHref: null },
    { studyId: 'not-in-the-directory' },
  ]) assert.equal(policy.capture(null, { ...input, ...next }), undefined, JSON.stringify(next));
  const state = policy.capture(null, input);
  assert.equal(policy.restore(state, academyHref.split('#')[0]), null);
  assert.equal(policy.restore(state, origin + '/overtone/#rhythm'), null);
  assert.equal(policy.restore(state, academyHref.replace('zh', 'en')), null);
});

test('only a visible link under the captured bounds, literal query, and actual district may return', () => {
  for (const next of [
    { query: '不匹配' },
    { query: '零相关\r\n' },
    { query: '零相关'.padEnd(121) },
    { query: [] },
    { query: null },
    { district: 'pulse' },
    { district: 'unknown' },
    { district: null },
    { studyId: 'learning-atlas', destinationHref: origin + '/overtone/learning-atlas.html', query: '' },
  ]) assert.equal(policy.capture(null, { ...input, ...next }), undefined, JSON.stringify(next));
  for (const query of ['', '零相关'.padEnd(120)]) {
    const state = policy.capture(null, { ...input, query });
    assert.equal(policy.restore(state, academyHref)?.query, query);
  }
});

test('history records with stale versions, missing fields, invalid paths or mismatched visibility never restore', () => {
  const { [key]: memo } = policy.capture(null, input);
  const { destinationHref: removed, ...missingUrl } = memo;
  for (const malformed of [
    null, [], 3, Object.create(memo), missingUrl, { ...memo, version: 2 },
    { ...memo, emptyBefore: 'true' }, { ...memo, unused: true },
    { ...memo, destinationHref: removed + '/' }, { ...memo, district: 'pulse' },
    { ...memo, query: '零相关'.padEnd(121) }, { ...memo, studyId: 'another' },
  ]) assert.equal(policy.restore({ [key]: malformed }, academyHref), null);
  assert.equal(policy.restore(Object.create({ [key]: memo }), academyHref), null);
  assert.equal(policy.restore(null, academyHref), null);
});

test('ambiguous, aliased, path-traversing or newly removed manifest entries cannot focus a substitute', () => {
  const manifest = FIELD_STUDIES.filter(({ id }) => id !== input.studyId);
  const old = policy.capture(null, input);
  for (const entries of [manifest,
    [...manifest, { id: input.studyId, file: '../crossfade-power-deck.html' }],
    [...manifest, { id: input.studyId, file: 'different.html' }],
    [...FIELD_STUDIES, FIELD_STUDIES.find(({ id }) => id === input.studyId)],
  ]) {
    const engine = createAcademyStudyReturnPolicy(entries, createAcademyStudyMatcher(entries));
    assert.equal(engine.capture(null, input), undefined);
    assert.equal(engine.restore(old, academyHref), null);
  }
});
