import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DELAY_CASES,
  DELAY_CLAIMS,
  DELAY_ROLES,
  emptyDelayDraft,
  gradeDelayDraft,
} from '../src/classroom-delay-audit.js';

// Independent, content-level receipt key: neutral card number per scenario,
// not read from passing fields or the model's conditions table.
const expectedReceipt = Object.freeze({
  guide: Object.freeze({ immediate: '档案 05', retention: '档案 03', transfer: '档案 07' }),
  transfer: Object.freeze({ immediate: '档案 04', retention: '档案 07', transfer: '档案 01' }),
});
const correctById = Object.freeze({ immediate: 'now-new', retention: 'later-new', transfer: 'later-transfer', claim: 'bounded' });
const roles = ['immediate', 'retention', 'transfer'];

test('authored cases keep neutral spatial rack labels and change which bay contains each evidence type', () => {
  assert.deepEqual(DELAY_ROLES.map(({ id }) => id), roles);
  assert.deepEqual(DELAY_CLAIMS.map(({ id }) => id), ['growth', 'bounded', 'universal']);
  const orders = Object.values(DELAY_CASES).map(({ tickets }) => tickets.map(({ id }) => id));
  assert.equal(orders[0].length, 8);
  assert.equal(orders[1].length, 8);
  assert.equal(new Set(orders[0]).size, 8);
  assert.equal(new Set(orders[1]).size, 8);
  assert.deepEqual([...orders[0]].sort(), [...orders[1]].sort());
  assert.notDeepEqual(orders[0], orders[1]);
  for (const [id, scenario] of Object.entries(DELAY_CASES)) {
    assert.deepEqual(scenario.passing, correctById);
    assert.equal(scenario.tickets.every((ticket) => /^档案 0[1-8]$/.test(ticket.title)), true);
    assert.equal(Object.isFrozen(scenario) && Object.isFrozen(scenario.tickets), true);
    for (const [role, key] of Object.entries(expectedReceipt[id])) {
      assert.equal(scenario.tickets.find((ticket) => ticket.id === correctById[role]).title, key);
    }
  }
});

test('one independently graded itinerary per case across 5,832 complete or partial drafts', () => {
  let drafts = 0;
  let complete = 0;
  for (const [id, scenario] of Object.entries(DELAY_CASES)) {
    const choices = [null, ...scenario.tickets.map(({ title }) => title)];
    const selectedTicket = (title) => scenario.tickets.find((v) => v.title === title)?.id ?? null;
    let passed = 0;
    for (const immediate of choices) for (const retention of choices) for (const transfer of choices) {
      for (const claim of [null, 'bounded', 'growth', 'universal']) {
        const result = gradeDelayDraft(id, Object.freeze({
          immediate: selectedTicket(immediate),
          retention: selectedTicket(retention),
          transfer: selectedTicket(transfer),
          claim,
        }));
        const key = expectedReceipt[id];
        assert.deepEqual(result.checks, {
          immediate: immediate === key.immediate,
          retention: retention === key.retention,
          transfer: transfer === key.transfer,
          claim: claim === 'bounded',
        });
        assert.equal(result.complete, Boolean(immediate && retention && transfer && claim));
        assert.equal(result.passed, Object.values(result.checks).every(Boolean));
        drafts += 1;
        complete += Number(result.complete);
        passed += Number(result.passed);
      }
    }
    assert.equal(passed, 1);
  }
  assert.equal(drafts, 5832);
  assert.equal(complete, 3072);
});

test('elapsed time, prompts, novelty, attribution, and target are separate evidence objections', () => {
  const foils = {
    'now-new': /不是延后/,
    'later-transfer': /新情境.*不能替代/,
    'later-cued': /答前却已经提示/,
    'later-repeat': /做过的原题/,
    'now-cued': /答前却已经提示/,
    'later-unlinked': /不能对回原课堂/,
    'later-moved-target': /时间对不等于目标相同/,
  };
  for (const id of Object.keys(DELAY_CASES)) {
    for (const [retention, reason] of Object.entries(foils)) {
      const result = gradeDelayDraft(id, { ...correctById, retention });
      assert.deepEqual(result.checks, { immediate: true, retention: false, transfer: true, claim: true });
      assert.match(result.feedback.retention, reason);
    }
    const stale = gradeDelayDraft(id, { ...correctById, immediate: 'later-new', transfer: 'later-new' });
    assert.match(stale.feedback.immediate, /不是当堂/);
    assert.match(stale.feedback.transfer, /同一类练习换题/);
    for (const claim of ['growth', 'universal']) {
      const result = gradeDelayDraft(id, { ...correctById, claim });
      assert.deepEqual(result.checks, { immediate: true, retention: true, transfer: true, claim: false });
      assert.match(result.feedback.claim, claim === 'growth' ? /分数尺度/ : /所有音乐场景/);
    }
  }
});

test('raw case records embody the matched contrast, and an imperfect original is still valid evidence', () => {
  for (const scenario of Object.values(DELAY_CASES)) {
    const get = (id) => scenario.tickets.find((ticket) => ticket.id === id);
    assert.match(get('now-new').when, /当堂/);
    assert.match(get('later-new').when, /天后/);
    assert.equal(get('now-new').cues, get('later-new').cues);
    assert.equal(get('later-new').cues, get('later-transfer').cues);
    assert.match(get('now-new').task, /未见/);
    assert.match(get('later-new').task, /未见/);
    assert.match(get('later-cued').task, /未见/);
    assert.notEqual(get('later-cued').cues, get('later-new').cues);
    assert.match(get('later-repeat').task, /原样|完全相同/);
    assert.equal(get('later-unlinked').cues, get('later-new').cues);
    assert.match(get('later-unlinked').record, /匿名/);
    assert.equal(get('later-moved-target').when, get('later-new').when);
    assert.notEqual(get('later-moved-target').task, get('later-new').task);
  }
  assert.match(DELAY_CASES.transfer.tickets[3].record, /第二条错/);
  assert.equal(gradeDelayDraft('transfer', correctById).checks.immediate, true);
  assert.match(DELAY_CASES.guide.tickets[6].record, /弱起不算第 1 格/);
  assert.match(DELAY_CASES.transfer.tickets[0].record, /F→B♭.*F→Gm/);
});

test('null, forged, cross-case arrays and prototype-like data cannot complete a route', () => {
  const draft = emptyDelayDraft();
  assert.deepEqual(draft, { immediate: null, retention: null, transfer: null, claim: null });
  draft.immediate = 'now-new';
  assert.equal(emptyDelayDraft().immediate, null);
  assert.equal(gradeDelayDraft('guide', draft).checks.immediate, true);
  for (const cases of [null, undefined, {}, [], '__proto__', 'constructor', ['guide']]) {
    const result = gradeDelayDraft(cases, correctById);
    assert.equal(result.complete, false);
    assert.equal(result.passed, false);
    assert.equal(Object.values(result.checks).every((value) => value === false), true);
  }
  for (const field of [...roles, 'claim']) {
    for (const value of [undefined, null, 'prototype', Infinity, {}, ['bounded'], () => 'now-new']) {
      const result = gradeDelayDraft('guide', { ...correctById, [field]: value });
      assert.equal(result.complete, false);
      assert.equal(result.passed, false);
      assert.equal(result.checks[field], false);
    }
  }
});

test('regrading an identical authored draft is observationally pure and returns independent receipts', () => {
  const first = gradeDelayDraft('guide', correctById);
  const second = gradeDelayDraft('guide', correctById);
  assert.deepEqual(first, second);
  assert.notEqual(first, second);
  first.checks.immediate = false;
  first.feedback.immediate = 'malformed';
  assert.equal(gradeDelayDraft('guide', correctById).checks.immediate, true);
  assert.notEqual(gradeDelayDraft('guide', correctById).feedback.immediate, 'malformed');
});
