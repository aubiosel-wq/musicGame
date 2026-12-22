import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RELOCATION_STATIONS, RELOCATION_CASES, RELOCATION_SOURCES,
  createRelocationDraft, writeRelocationDraft, gradeRelocationDraft,
} from '../src/curation-relocation-model.js';

const stations = ['route', 'setup', 'bulletin'];
const form = (route, setup, bulletin) => ({ route, setup, bulletin });
const grade = (id, r, s, b) => gradeRelocationDraft(id, form(r, s, b));
const states = result => stations.map(id => result.criteria[id]);

test('guide can keep the same access promises via either independently configured hall', () => {
  for (const [r, s, b] of [['r1', 's2', 'b1'], ['r2', 's3', 'b2']]) {
    const receipt = grade('guide', r, s, b);
    assert.equal(receipt.verdict, 'relocate');
    assert.ok(receipt.complete && receipt.passed);
    assert.deepEqual(states(receipt), [true, true, true]);
    assert.match(receipt.feedback.setup, /签到前/);
  }
  assert.deepEqual(states(grade('guide', 'r2', 's2', 'b2')), [true, false, false]);
  assert.deepEqual(states(grade('guide', 'r1', 's3', 'b1')), [true, false, false]);
});

test('reusing one failed dependency and dropping a support are distinct from a room move', () => {
  const stepFree = grade('guide', 'r3', 's2', 'b3');
  assert.deepEqual(states(stepFree), [false, true, false]);
  assert.match(stepFree.feedback.route, /同|共用客梯/);
  const captions = grade('guide', 'r1', 's1', 'b1');
  assert.deepEqual(states(captions), [true, false, false]);
  assert.match(captions.feedback.setup, /仍依赖已故障/);
  const staticText = grade('guide', 'r1', 's4', 'b1');
  assert.deepEqual(states(staticText), [true, false, false]);
  assert.match(staticText.feedback.setup, /没有已确认的实时字幕/);
  assert.match(staticText.feedback.bulletin, /未落实/);
});

test('a stale or contradictory bulletin cannot be offset by an accessible, ready venue', () => {
  for (const b of ['b2', 'b3', 'b4']) {
    const receipt = grade('guide', 'r1', 's2', b);
    assert.deepEqual(states(receipt), [true, true, false]);
    assert.equal(receipt.verdict, 'revise');
  }
  const lateSlotOldBulletin = grade('guide', 'r2', 's3', 'b1');
  assert.deepEqual(states(lateSlotOldBulletin), [true, true, false]);
  assert.match(lateSlotOldBulletin.feedback.bulletin, /签到及开场时间/);
});

test('large print is due at check-in, not at 19:00, even when captions will be ready', () => {
  const west = grade('transfer', 'r1', 's2', 'b1');
  const south = grade('transfer', 'r2', 's3', 'b2');
  for (const [receipt, ready] of [[west, '18:46'], [south, '18:45']]) {
    assert.deepEqual(states(receipt), [false, false, false]);
    assert.match(receipt.feedback.route, /入口可走/);
    assert.match(receipt.feedback.setup, new RegExp(ready + '.*签到 18:40'));
    assert.doesNotMatch(receipt.feedback.setup, /实时字幕/);
  }
  const failedWestUplink = grade('transfer', 'r1', 's1', 'b1');
  assert.match(failedWestUplink.feedback.setup, /18:46.*签到 18:40.*故障/);
  assert.match(RELOCATION_CASES.transfer.brief, /各自只有下列一批/);
});

test('hold is a complete decision only when it includes the support checks and truthful next update', () => {
  const hold = grade('transfer', 'r4', 's4', 'b4');
  assert.ok(hold.complete && hold.passed);
  assert.equal(hold.verdict, 'hold');
  assert.deepEqual(states(hold), [true, true, true]);
  assert.match(hold.feedback.bulletin, /不把状态更新说成开演/);
  assert.match(RELOCATION_CASES.transfer.options.bulletin[3].detail, /^立即.*18:50.*再更新.*不承诺恢复时间/);
  assert.deepEqual(states(grade('transfer', 'r4', 's4', 'b1')), [true, true, false]);
  assert.deepEqual(states(grade('transfer', 'r4', 's2', 'b4')), [true, false, true]);
  assert.equal(grade('guide', 'r4', 's4', 'b4').passed, false);
});

test('exhausts 250 complete or partial typed drafts without accidental passes', () => {
  let checked = 0, complete = 0;
  const accepted = [];
  for (const [id, item] of Object.entries(RELOCATION_CASES)) {
    const values = stations.map(s => [null, ...item.options[s].map(o => o.id)]);
    for (const r of values[0]) for (const s of values[1]) for (const b of values[2]) {
      checked++;
      const row = grade(id, r, s, b);
      assert.equal(row.complete, [r, s, b].every(x => x !== null));
      if (row.complete) {
        complete++;
        assert.equal(row.passed, states(row).every(Boolean));
        for (const label of stations) assert.match(row.feedback[label], /[\p{Script=Han}]/u);
        if (row.passed) accepted.push([id, r, s, b, row.verdict]);
        else assert.equal(row.verdict, 'revise');
      } else {
        assert.equal(row.verdict, 'incomplete');
        assert.deepEqual(row.feedback, {route: '', setup: '', bulletin: ''});
      }
    }
  }
  assert.equal(checked, 250);
  assert.equal(complete, 128);
  assert.deepEqual(accepted, [
    ['guide', 'r1', 's2', 'b1', 'relocate'],
    ['guide', 'r2', 's3', 'b2', 'relocate'],
    ['transfer', 'r4', 's4', 'b4', 'hold'],
  ]);
});

test('writing is immutable; unknown stations, claims and accessor properties do not grade', () => {
  const seed = createRelocationDraft();
  const route = writeRelocationDraft('guide', seed, 'route', 'r1');
  const support = writeRelocationDraft('guide', route, 'setup', 's2');
  const full = writeRelocationDraft('guide', support, 'bulletin', 'b1');
  const resetRoute = writeRelocationDraft('guide', full, 'route', null);
  assert.deepEqual(seed, form(null, null, null));
  assert.deepEqual(route, form('r1', null, null));
  assert.deepEqual(full, form('r1', 's2', 'b1'));
  assert.deepEqual(resetRoute, form(null, 's2', 'b1'));
  assert.equal(writeRelocationDraft('guide', full, 'route', 'r1'), full);
  assert.equal(writeRelocationDraft('guide', full, 'setup', 'b1'), full);
  assert.equal(writeRelocationDraft('guide', full, '__proto__', 'b1'), full);
  assert.equal(writeRelocationDraft('constructor', full, 'route', null), full);
  let ran = false;
  const fake = { get route() { ran = true; return 'r1'; }, setup: 's2', bulletin: 'b1' };
  for (const malformed of [fake, { ...full, extra: true }, Object.create(full), ['r1','s2','b1']]) {
    assert.equal(gradeRelocationDraft('guide', malformed).verdict, 'incomplete');
    assert.equal(writeRelocationDraft('guide', malformed, 'route', null), malformed);
  }
  assert.equal(ran, false);
});

test('public data contains descriptive facts, not accepted answer keys', () => {
  assert.deepEqual(RELOCATION_STATIONS.map(x => x.id), stations);
  for (const item of Object.values(RELOCATION_CASES)) {
    for (const id of stations) for (const opt of item.options[id]) {
      assert.ok(opt.label && opt.short && opt.detail && Object.isFrozen(opt));
      assert.deepEqual(Object.keys(opt).sort(), (opt.id === 'r3' ?
        ['closed','detail','id','label','short'] : ['detail','id','label','short']));
      if (opt.closed) assert.equal(opt.closed, true);
    }
  }
  assert.deepEqual(RELOCATION_SOURCES.map(x => new URL(x.url).hostname), ['www.arts.gov', 'www.torbay.gov.uk']);
});
