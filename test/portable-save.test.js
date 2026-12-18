import assert from 'node:assert/strict';
import test from 'node:test';
import { initCampaign } from '../src/campaign-model.js';
import { restoreGraduate } from '../src/graduate-model.js';
import { rhythmFromPreset } from '../src/music.js';
import { initStudio } from '../src/studio.js';
import {
  ACADEMY_KEY, ATLAS_KEY, RECOVERY_KEY, FORMAT, VERSION, MAX_BYTES,
  decodeSave, encodeSave, exportLocalSave, exportRecoverySave, previewImport, replaceLocalSave,
} from '../src/portable-save-model.js';

const make = (title = '《晚风》· John’s “B” ‹创作›') => {
  const campaign = initCampaign();
  campaign.finale.title = title;
  const studio = { ...initStudio(), name: '01「现场」 & mix' };
  return {
    format: FORMAT, version: VERSION,
    academy: {
      muted: true, earned: ['notation-0', 'grad-contour'],
      rhythm: { ...rhythmFromPreset('foundation'), mutes: [false, false, true, false], metronome: false, lesson: 0, visual: 'grid' },
      pitch: { root: 11, scale: 'Dorian', reference: 442, melody: [83, 60, null, 84] },
      harmony: { root: 0, quality: 'Major', inversion: 0, progression: 'pop', custom: [] },
      physics: { mode: 'Waveform', wave: 'sine', hz: 220, amplitude: .78, detune: 4, harmonic: 1 },
      ear: { category: 'Intervals', experiment: 'Missing fundamental' },
      library: { dynamics: 'Steady', articulation: 'Legato', tempo: 96, example: 'clave', alternate: false },
      studio, campaign, graduate: restoreGraduate(),
    },
    atlas: { last: 'concert-hall', visits: ['concert-hall'], bookmarks: ['concert-hall'], rehearsals: ['harmony-forge'] },
  };
};
const exact = (value) => JSON.stringify(value, null, 1);
const fromTest = (source = make('源 α')) => new Store([
  [ACADEMY_KEY, exact(source.academy)], [ATLAS_KEY, exact(source.atlas)],
  ['overtone-showcase-journey-v1', 'isolated test session'], ['credentials', 'unrelated test sentinel'],
]);
class Store extends Map {
  reads = [];
  getItem(key) { this.reads.push(key); return this.get(key) ?? null; }
  setItem(key, value) { this.set(key, value); }
  removeItem(key) { this.delete(key); }
}

test('v1 carries bounded legitimate Academy prefs, Unicode drafts and two scopes only', () => {
  const fixture = make();
  fixture.academy.rhythm.meter = '6/8'; // The UI keeps old hits when changing meter.
  fixture.academy.graduate = {
    last: 'contour', records: { contour: 2 },
    session: { queue: ['contour', 'guide-tones', 'eq', 'fieldwork'], scores: { contour: 2 } },
  };
  fixture.academy.campaign.finale.sections.A = {
    rhythm: 'even', upper: [72, null, 76, 72], lower: [60, 62, 64, 60],
  };
  assert.deepEqual(decodeSave(encodeSave(fixture)), fixture);
  const storage = fromTest(fixture);
  const contents = exportLocalSave(storage);
  assert.ok(contents.includes('《晚风》'));
  assert.doesNotMatch(contents, /isolated test session|credentials|unrelated test sentinel/);
  assert.deepEqual(storage.reads, [ACADEMY_KEY, ATLAS_KEY]);
  assert.deepEqual(decodeSave(encodeSave({ ...fixture, academy: null, atlas: null })).academy, null);
});

test('v1 rejects unknown fields, unsafe enums, shape errors and oversized sources', () => {
  for (const corrupt of [
    (v) => { v.credentials = { token: 'test' }; },
    (v) => { v.academy.pitch.injected = 1; },
    (v) => { v.academy.harmony.quality = '__proto__'; },
    (v) => { v.academy.studio.mix[0].level = 99999; },
    (v) => { v.academy.studio.clips = [[true]]; },
    (v) => { v.academy.campaign.finale.layouts.ternary = ['A','<script>','A']; },
    (v) => { v.academy.campaign.finale.sections.A.notes[0].id = Number.MAX_SAFE_INTEGER; },
    (v) => { v.academy.campaign.finale.sections.A.notes[0].voice = 'foreign'; },
    (v) => { v.academy.campaign.finale.sections.A.notes.push({ ...v.academy.campaign.finale.sections.A.notes[0], id: 20 }); },
    (v) => { v.academy.earned.push('unknown-award'); },
    (v) => { v.atlas.bookmarks = ['lookalike-host.example']; },
    (v) => { v.atlas.rehearsals = ['learning-atlas']; },
    (v) => { v.academy.graduate.session = { queue: ['contour','eq','delivery','fieldwork'], scores: {} }; },
  ]) {
    const value = make(); corrupt(value);
    assert.throws(() => decodeSave(JSON.stringify(value)), { code: 'format' });
  }
  assert.throws(() => decodeSave('{' + '"__proto__":{"admin":true},' + encodeSave(make()).slice(1)), { code: 'format' });
  assert.throws(() => decodeSave(JSON.stringify({ ...make(), version: 2 })), { code: 'version' });
  assert.throws(() => decodeSave('中'.repeat(Math.floor(MAX_BYTES / 2))), { code: 'size' });
  assert.throws(() => decodeSave('{incomplete'), { code: 'format' });
});

test('preview is read-only; confirmation replaces both scopes and preserves prior raw state locally', () => {
  const old = make('旧曲'), fresh = { ...make('新曲'), atlas: null };
  const storage = fromTest(old), baseline = [...storage];
  const plan = previewImport(storage, encodeSave(fresh));
  assert.deepEqual([...storage], baseline);
  assert.equal(plan.summary.destination.academy.draft, '旧曲');
  assert.equal(plan.summary.incoming.atlas, null);
  assert.equal(replaceLocalSave(storage, plan), true);
  assert.equal(JSON.parse(storage.get(ACADEMY_KEY)).campaign.finale.title, '新曲');
  assert.equal(storage.has(ATLAS_KEY), false);
  assert.equal(storage.get('credentials'), 'unrelated test sentinel');
  assert.deepEqual(JSON.parse(storage.get(RECOVERY_KEY)).destination, baseline.slice(0, 2).map(([, raw]) => raw));
  assert.deepEqual(JSON.parse(exportRecoverySave(storage)), JSON.parse(encodeSave(old)));
  assert.equal(replaceLocalSave(storage, previewImport(storage, encodeSave(fresh))), false);
});

test('changed/unknown destination and write failure never erase valid original data', () => {
  const draft = make('旧曲'), imported = make('新曲');
  imported.atlas.bookmarks = ['harmony-forge'];
  imported.atlas.rehearsals = [];
  const storage = fromTest(draft);
  const text = encodeSave(imported);
  const stale = previewImport(storage, text);
  storage.set(ACADEMY_KEY, exact(make('并行草稿').academy));
  const concurrent = [...storage];
  assert.throws(() => replaceLocalSave(storage, stale), { code: 'conflict' });
  assert.deepEqual([...storage], concurrent);
  const approved = previewImport(storage, text);
  const prior = storage.setItem;
  storage.setItem = function (key, value) {
    if (key === ATLAS_KEY) throw new Error('synthetic second write error');
    prior.call(this, key, value);
  };
  assert.throws(() => replaceLocalSave(storage, approved), { code: 'storage' });
  assert.deepEqual([...storage], concurrent);
  storage.set(ACADEMY_KEY, exact({ ...draft.academy, newerPreference: true }));
  const unsupported = [...storage];
  assert.throws(() => previewImport(storage, text), { code: 'destination' });
  assert.deepEqual([...storage], unsupported);
});
test('cannot begin replacement without journal, and incomplete rollback retains recovery without overwriting a third value', () => {
  const storage = fromTest(make('旧曲')), fresh = make('新曲');
  fresh.atlas.bookmarks = ['harmony-forge'];
  const expected = [...storage], old = storage.setItem;
  const plan = previewImport(storage, encodeSave(fresh));
  storage.setItem = function (key, value) {
    if (key === RECOVERY_KEY) throw new Error('synthetic quota at journal');
    old.call(this, key, value);
  };
  assert.throws(() => replaceLocalSave(storage, plan), { code: 'storage' });
  assert.deepEqual([...storage], expected);
  const unaffected = exact(make('另一个标签页的草稿').academy);
  storage.setItem = function (key, value) {
    if (key === ATLAS_KEY) { this.set(ACADEMY_KEY, unaffected); throw new Error('synthetic concurrent conflict'); }
    old.call(this, key, value);
  };
  assert.throws(() => replaceLocalSave(storage, plan), { code: 'recovery' });
  assert.equal(storage.get(ACADEMY_KEY), unaffected);
  assert.equal(storage.get(ATLAS_KEY), expected[1][1]);
  assert.equal(JSON.parse(exportRecoverySave(storage)).academy.campaign.finale.title, '旧曲');
});

test('two successive replacements keep the immediately previous backup; unknown scopes are never truncated', () => {
  const original = make('第一份'), storage = fromTest(original);
  const first = make('第二份'), second = make('第三份');
  first.atlas.bookmarks = ['harmony-forge'];
  second.atlas = null;
  assert.equal(replaceLocalSave(storage, previewImport(storage, encodeSave(first))), true);
  assert.deepEqual(JSON.parse(exportRecoverySave(storage)), JSON.parse(encodeSave(original)));
  assert.equal(replaceLocalSave(storage, previewImport(storage, encodeSave(second))), true);
  assert.deepEqual(JSON.parse(exportLocalSave(storage)), JSON.parse(encodeSave(second)));
  assert.deepEqual(JSON.parse(exportRecoverySave(storage)), JSON.parse(encodeSave(first)));
  assert.equal(replaceLocalSave(storage, previewImport(storage, encodeSave(second))), false);
  assert.deepEqual(JSON.parse(exportRecoverySave(storage)), JSON.parse(encodeSave(first)));

  const incoming = make('新版来源');
  incoming.academy.studio.futureAutomation = ['retain without reading'];
  const unchanged = [...storage];
  assert.throws(() => previewImport(storage, JSON.stringify(incoming)), { code: 'format' });
  assert.deepEqual([...storage], unchanged);

  storage.set(ACADEMY_KEY, exact(incoming.academy));
  const unknownDestination = [...storage];
  assert.throws(() => previewImport(storage, encodeSave(original)), { code: 'destination' });
  assert.deepEqual([...storage], unknownDestination);
});
