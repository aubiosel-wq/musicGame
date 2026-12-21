import assert from 'node:assert/strict';
import test from 'node:test';
import { ACADEMY_SAVE_KEY as key, openAcademySave } from '../src/academy-save.js';
import { ACADEMY_KEY } from '../src/portable-save-model.js';

function store(initial) {
  const values = new Map([['unrelated', 'keep']]);
  if (initial !== null) values.set(key, initial);
  const writes = [];
  const storage = {
    readError: false,
    writeError: false,
    getItem(name) {
      if (this.readError) throw new Error('read denied');
      return values.get(name) ?? null;
    },
    setItem(name, value) {
      if (this.writeError) throw new Error('quota');
      writes.push([name, value]);
      values.set(name, value);
    },
  };
  return { values, writes, storage, open: () => openAcademySave(() => storage) };
}

test('keeps portable v1 key, exact input bytes, writer baseline and identical-write no-op', () => {
  assert.equal(key, ACADEMY_KEY);
  const old = '{ "muted": false }';
  const { values, writes, open } = store(old);
  const session = open();
  assert.equal(session.initialRaw, old);
  assert.equal(session.save({ muted: true }), 'saved');
  assert.equal(session.save({ muted: true }), 'unchanged');
  assert.equal(session.save({ muted: false, earned: ['new'] }), 'saved');
  assert.deepEqual(writes, [[key, '{"muted":true}'], [key, '{"muted":false,"earned":["new"]}']]);
  assert.equal(values.get('unrelated'), 'keep');
});

test('two tabs starting without a save: only the first write wins and reopening loads the winning bytes', () => {
  const { writes, open } = store(null);
  const writer = open(), stale = open();
  assert.equal(stale.initialRaw, null);
  const winning = { muted: false, earned: ['new'] };
  assert.equal(writer.save(winning), 'saved');
  assert.equal(stale.save({ muted: true, earned: [] }), 'conflict');
  assert.deepEqual(writes, [[key, JSON.stringify(winning)]]);
  assert.equal(open().initialRaw, JSON.stringify(winning));
});

test('external replacement and deletion never get undone by an open tab', () => {
  for (const change of [
    (values) => values.set(key, '{"muted":true,"earned":["restored"]}'),
    (values) => values.delete(key),
  ]) {
    const { values, writes, open } = store('{"muted":false}');
    const stale = open();
    change(values);
    const after = [...values];
    assert.equal(stale.save({ muted: true }), 'conflict');
    assert.deepEqual([...values], after);
    assert.equal(writes.length, 0);
  }
});

test('divergent bytes conflict even if the proposed save already equals current storage', () => {
  const { values, writes, open } = store('{ "muted": false }');
  const stale = open();
  values.set(key, '{"muted":false}');
  assert.equal(stale.save({ muted: false }), 'conflict');
  assert.equal(writes.length, 0);
});

test('once observed, a conflict remains latched even if the original bytes return', () => {
  const old = '{"muted":false}';
  const { values, writes, open } = store(old);
  const stale = open();
  values.set(key, '{"muted":false,"earned":["elsewhere"]}');
  assert.equal(stale.save({ muted: true }), 'conflict');
  values.set(key, old);
  assert.equal(stale.save({ muted: true }), 'conflict');
  assert.equal(writes.length, 0);
  assert.equal(open().save({ muted: true }), 'saved');
});

test('storage exceptions before initialization leave the session in memory without ever clobbering later data', () => {
  const { values, writes, storage, open } = store('{"muted":false}');
  storage.readError = true;
  const failed = open(), denied = openAcademySave(() => { throw new Error('storage denied'); });
  storage.readError = false;
  for (const session of [failed, denied]) {
    assert.equal(session.initialRaw, null);
    assert.equal(session.save({ muted: true }), 'unavailable');
  }
  assert.equal(values.get(key), '{"muted":false}');
  assert.equal(writes.length, 0);
});

test('transient read or write failure after initialization does not advance the expected bytes', () => {
  const { values, writes, storage, open } = store('{"muted":false}');
  const session = open();
  storage.readError = true;
  assert.equal(session.save({ muted: true }), 'unavailable');
  storage.readError = false;
  storage.writeError = true;
  assert.equal(session.save({ muted: true }), 'unavailable');
  assert.equal(values.get(key), '{"muted":false}');
  assert.equal(writes.length, 0);
  storage.writeError = false;
  assert.equal(session.save({ muted: true }), 'saved');
  assert.equal(session.save({ muted: true }), 'unchanged');
});

test('an unreadable attempt is safe even if the recovered store changed in the meantime', () => {
  const { values, writes, storage, open } = store('{"muted":false}');
  const session = open();
  storage.readError = true;
  assert.equal(session.save({ muted: true }), 'unavailable');
  values.set(key, '{"muted":false,"earned":["elsewhere"]}');
  storage.readError = false;
  assert.equal(session.save({ muted: true }), 'conflict');
  assert.equal(writes.length, 0);
});
