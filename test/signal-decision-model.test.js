import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SIGNAL_DECISION_CASES, SIGNAL_DECISION_THRESHOLDS, SIGNAL_DECISION_CLAIMS,
  evaluateSignalDecision, gradeSignalDecision,
} from '../src/signal-decision-model.js';

// Independent witness for [hits, misses, false alarms, correct rejections,
// correct, policy cost]. Authored fixtures, not observed listener data.
const witnesses = {
  guide: {
    prefix: 'G', present: [4, 4, 12], absent: [12, 4, 4],
    cost: [2, 1], winner: 2,
    expected: [
      [20, 0, 20, 0, 20, 20], [16, 4, 8, 12, 28, 16],
      [12, 8, 4, 16, 28, 20], [0, 20, 0, 20, 20, 40],
    ],
  },
  transfer: {
    prefix: 'T', present: [2, 5, 13], absent: [13, 5, 2],
    cost: [1, 3], winner: 3,
    expected: [
      [20, 0, 20, 0, 20, 60], [18, 2, 7, 13, 31, 23],
      [13, 7, 2, 18, 31, 13], [0, 20, 0, 20, 20, 20],
    ],
  },
};
const outcomeIndex = ['hit', 'miss', 'falseAlarm', 'correctRejection'];
const verdict = (policy, cost, claim) => ({ policy, cost, claim, passed: policy && cost && claim });
const zeroVerdict = verdict(false, false, false);

test('two authored ledgers contain 80 uniquely named tickets with distinct interspersed evidence in fixed order', () => {
  assert.ok(Object.isFrozen(SIGNAL_DECISION_CASES));
  assert.deepEqual(SIGNAL_DECISION_CASES.map(c => c.id), ['guide', 'transfer']);
  const uniqueIds = new Set();
  for (const { id, tickets, missCost, falseAlarmCost, ...rest } of SIGNAL_DECISION_CASES) {
    const expected = witnesses[id];
    const study = SIGNAL_DECISION_CASES.find(c => c.id === id);
    assert.ok(Object.isFrozen(study));
    assert.deepEqual(rest, {});
    assert.deepEqual([missCost, falseAlarmCost], expected.cost);
    assert.ok(Object.isFrozen(tickets));
    assert.equal(tickets.length, 40);
    const levels = { present: [0, 0, 0], absent: [0, 0, 0] };
    let truthSwitches = 0, levelSwitches = 0;
    for (let i = 0; i < 40; i++) {
      const ticket = tickets[i];
      assert.ok(Object.isFrozen(ticket));
      assert.deepEqual(Object.keys(ticket).sort(), ['id', 'level', 'present']);
      assert.equal(ticket.id, expected.prefix + String(i + 1).padStart(2, '0'));
      assert.ok(!uniqueIds.has(ticket.id));
      uniqueIds.add(ticket.id);
      assert.ok([1, 2, 3].includes(ticket.level));
      assert.equal(typeof ticket.present, 'boolean');
      levels[ticket.present ? 'present' : 'absent'][ticket.level - 1]++;
      if (i) {
        truthSwitches += Number(tickets[i - 1].present !== ticket.present);
        levelSwitches += Number(tickets[i - 1].level !== ticket.level);
      }
    }
    assert.deepEqual(levels, { present: expected.present, absent: expected.absent });
    assert.ok(truthSwitches > 12 && levelSwitches > 12, 'ledger does not pre-sort its evidence');
  }
  assert.equal(uniqueIds.size, 80);
  assert.notDeepEqual(...SIGNAL_DECISION_CASES.map(({ tickets }) => tickets.map(t => [t.level, t.present])));
});

test('all eight policy cells match independent four-counter, accuracy and weighted cost totals', () => {
  assert.deepEqual(SIGNAL_DECISION_THRESHOLDS, [1, 2, 3, 4]);
  for (const [id, { expected }] of Object.entries(witnesses)) {
    for (const t of [1, 2, 3, 4]) {
      const result = evaluateSignalDecision(id, t);
      assert.equal(result.caseId, id);
      assert.equal(result.threshold, t);
      assert.equal(result.total, 40);
      const counts = outcomeIndex.map(outcome => result.counts[outcome]);
      assert.deepEqual([...counts, result.correct, result.cost], expected[t - 1]);
      assert.equal(counts.reduce((sum, n) => sum + n), 40);
      assert.equal(result.counts.hit + result.counts.miss, 20);
      assert.equal(result.counts.falseAlarm + result.counts.correctRejection, 20);
    }
  }
});

test('thresholds only change who is counted yes, keep same ticket objects, and do not split ties', () => {
  for (const { id, tickets } of SIGNAL_DECISION_CASES) {
    const rows = [1, 2, 3, 4].map(t => evaluateSignalDecision(id, t));
    for (const [k, result] of rows.entries()) {
      assert.ok(Object.isFrozen(result) && Object.isFrozen(result.decisions) && Object.isFrozen(result.counts));
      assert.equal(result.tickets, tickets);
      assert.equal(result.decisions.length, tickets.length);
      assert.equal(evaluateSignalDecision(id, k + 1), result);
      for (const [i, decision] of result.decisions.entries()) {
        const ticket = tickets[i];
        const earlier = k > 0 ? rows[k - 1].decisions[i] : null;
        assert.ok(Object.isFrozen(decision));
        assert.equal(decision.ticket, ticket);
        assert.equal(decision.yes, ticket.level > k);
        const expectedOutcome = [ticket.present ? 'miss' : 'correctRejection', ticket.present ? 'hit' : 'falseAlarm'];
        assert.equal(decision.outcome, expectedOutcome[Number(decision.yes)]);
        if (earlier) assert.equal(earlier.yes !== decision.yes, ticket.level === k);
      }
    }
    assert.throws(() => rows[1].tickets.reverse(), TypeError);
    assert.throws(() => { rows[1].decisions[0].yes = false; }, TypeError);
  }
});

test('the middle thresholds tie on accuracy despite opposite costs, and reweighting unchanged counts reverses the choice', () => {
  for (const [id, expectation] of Object.entries(witnesses)) {
    const other = witnesses[id === 'guide' ? 'transfer' : 'guide'];
    const [middleLow, middleHigh] = [2, 3].map(t => evaluateSignalDecision(id, t));
    assert.equal(middleLow.correct, middleHigh.correct);
    assert.ok(middleLow.counts.hit > middleHigh.counts.hit && middleLow.counts.falseAlarm > middleHigh.counts.falseAlarm);
    const defaultCosts = [1, 2, 3, 4].map(t => evaluateSignalDecision(id, t).cost);
    assert.equal(defaultCosts.indexOf(Math.min(...defaultCosts)) + 1, expectation.winner);
    assert.equal(defaultCosts.filter(cost => cost === Math.min(...defaultCosts)).length, 1);
    const reweighted = [1, 2, 3, 4].map(t => {
      const { miss, falseAlarm } = evaluateSignalDecision(id, t).counts;
      return miss * other.cost[0] + falseAlarm * other.cost[1];
    });
    assert.deepEqual(reweighted, id === 'guide' ? [60, 28, 20, 20] : [20, 11, 16, 40]);
    // The actual 1:3 reweighting ties an extreme on guide; don't call it
    // uniquely best over all four just because it wins between the middle two.
    assert.equal(reweighted[1] < reweighted[2] ? 2 : 3, other.winner);
    const reverseWithUniqueWinner = id === 'guide'
      ? [1, 2, 3, 4].map(t => {
        const { miss, falseAlarm } = evaluateSignalDecision(id, t).counts;
        return miss + 2 * falseAlarm;
      })
      : reweighted;
    assert.deepEqual(reverseWithUniqueWinner, id === 'guide' ? [40, 20, 16, 20] : [20, 11, 16, 40]);
    const leastCost = Math.min(...reverseWithUniqueWinner);
    assert.equal(reverseWithUniqueWinner.indexOf(leastCost) + 1, other.winner);
    assert.equal(reverseWithUniqueWinner.filter(cost => cost === leastCost).length, 1);
    assert.equal(middleLow.tickets, middleHigh.tickets);
  }
});

test('2,480 drafts independently grade policy, exact own-threshold arithmetic, and scope', () => {
  assert.deepEqual(SIGNAL_DECISION_CLAIMS, ['criterion', 'sensitivity', 'accuracy']);
  let drafts = 0;
  for (const [id, { expected, winner }] of Object.entries(witnesses)) {
    const passed = [];
    for (const threshold of [null, 1, 2, 3, 4]) {
      for (const cost of [null, ...Array.from({length: 61}, (_, i) => i)]) {
        for (const claim of [null, 'criterion', 'sensitivity', 'accuracy']) {
          drafts++;
          const draft = { threshold, cost, claim };
          const result = gradeSignalDecision(id, draft);
          const costCorrect = threshold !== null && cost === expected[threshold - 1][5];
          assert.deepEqual(result, verdict(threshold === winner, costCorrect, claim === 'criterion'));
          if (result.passed) passed.push(draft);
        }
      }
    }
    assert.deepEqual(passed, [{ threshold: winner, cost: expected[winner - 1][5], claim: 'criterion' }]);
  }
  assert.equal(drafts, 2480);
});

test('noncanonical policies never coerce and supplying replacement evidence cannot win', () => {
  const good = { threshold: 2, cost: 16, claim: 'criterion' };
  for (const v of [undefined, null, '2', true, NaN, Infinity, {}, [], 0, 1.5, 5]) {
    assert.equal(evaluateSignalDecision('guide', v), null);
    assert.deepEqual(gradeSignalDecision('guide', { ...good, threshold: v }), verdict(false, false, true));
  }
  for (const id of [null, undefined, 'Guide', 'constructor', '__proto__', ['guide']]) {
    assert.equal(evaluateSignalDecision(id, 2), null);
    assert.deepEqual(gradeSignalDecision(id, good), zeroVerdict);
  }
  for (const cost of ['16', true, NaN, Infinity, 16.00001, 20]) {
    assert.deepEqual(gradeSignalDecision('guide', { ...good, cost }), verdict(true, false, true));
  }
  assert.deepEqual(gradeSignalDecision('guide', { ...good, threshold: 3, cost: 20,
    tickets: [], counts: { miss: 0, falseAlarm: 0 }, missCost: 99, falseAlarmCost: 99, policy: true,
  }), verdict(false, true, true));
  for (const draft of [null, undefined, false, [], Object.create(good), 0]) {
    assert.deepEqual(gradeSignalDecision('guide', draft), zeroVerdict);
  }
  assert.deepEqual(gradeSignalDecision('guide', {
    get threshold() { throw Error('do not call'); }, cost: 16, claim: 'criterion',
  }), verdict(false, false, true));
});
