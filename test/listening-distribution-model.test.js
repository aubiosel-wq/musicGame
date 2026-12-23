import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DISTRIBUTION_CASES,
  distributionEvidence,
  gradeDistribution,
} from '../src/listening-distribution-model.js';

const guidePick = {mean:'same', tail:'b', claim:'sample'};
const transferPick = {mean:'same', tail:'a', claim:'sample'};
const allFailed = {mean:false, tail:false, claim:false, passed:false};

test('distribution fixtures expose both entire authored ledgers without filtering or weighting', () => {
  assert.deepEqual(DISTRIBUTION_CASES, [
    {id:'guide', threshold:3, a:[0,2,2,2,2,4], b:[0,0,2,2,4,4]},
    {id:'transfer', threshold:5, a:[1,4,5,5,5,10], b:[1,2,4,5,8,10]},
  ]);
  for (const {a,b} of DISTRIBUTION_CASES) {
    assert.equal(a.length, 6);
    assert.equal(b.length, 6);
    assert.ok([...a,...b].every(value => Number.isInteger(value) && value >= 0));
    assert.notDeepEqual(a,b);
  }
});

test('distribution evidence derives equal arithmetic means and different inclusive-threshold counts', () => {
  assert.deepEqual(distributionEvidence('guide'), {
    a:{total:12,mean:2,count:1}, b:{total:12,mean:2,count:2}, threshold:3,
  });
  assert.deepEqual(distributionEvidence('transfer'), {
    a:{total:30,mean:5,count:4}, b:{total:30,mean:5,count:3}, threshold:5,
  });
});

test('transfer puts multiple observations exactly on the threshold and strict exclusion reverses the result', () => {
  const {a, b, threshold} = DISTRIBUTION_CASES.find(({id}) => id === 'transfer');
  assert.deepEqual([a,b].map(values => values.filter(value => value === threshold).length), [3,1]);
  assert.deepEqual([a,b].map(values => values.filter(value => value > threshold).length), [1,2]);
  assert.deepEqual(gradeDistribution('transfer', transferPick), {
    mean:true,tail:true,claim:true,passed:true,
  });
  assert.deepEqual(gradeDistribution('transfer', guidePick), {
    mean:true,tail:false,claim:true,passed:false,
  });
});

test('all 54 typed drafts grade three independent criteria, with one complete answer per case', () => {
  for (const [caseId, target] of [['guide',guidePick],['transfer',transferPick]]) {
    let scored = 0, passed = 0;
    for (const mean of ['same','a','b']) for (const tail of ['same','a','b']) {
      for (const claim of ['sample','population','causal']) {
        const result = gradeDistribution(caseId, {mean,tail,claim});
        assert.deepEqual(result, {
          mean:mean === target.mean, tail:tail === target.tail, claim:claim === target.claim,
          passed:mean === target.mean && tail === target.tail && claim === target.claim,
        });
        scored++;
        passed += Number(result.passed);
      }
    }
    assert.deepEqual([scored,passed], [27,1]);
  }
});

test('unknown case identifiers receive no evidence and never grade', () => {
  for (const bad of [undefined, null, {}, ['guide'], 0, '', 'Guide', 'missing', '__proto__', 'constructor']) {
    assert.equal(distributionEvidence(bad), null);
    assert.deepEqual(gradeDistribution(bad, guidePick), allFailed);
  }
});

test('empty, partial, inherited, extra, and wrong-typed drafts fail closed', () => {
  const accessor = {...guidePick};
  Object.defineProperty(accessor, 'claim', {get() { throw Error('should never be read'); }});
  for (const bad of [undefined, null, false, '', {}, [], {mean:'same',tail:'b'}, {...guidePick,mean:null},
    {...guidePick,tail:['b']}, {...guidePick,claim:'estimate'}, {...guidePick,extra:false},
    {...guidePick,[Symbol('extra')]:false}, Object.create(guidePick), accessor]) {
    assert.deepEqual(gradeDistribution('guide', bad), allFailed);
  }
});

test('sample data and evidence are immutable and draft grading never mutates the submission', () => {
  const {a,b} = DISTRIBUTION_CASES[0];
  const observed = distributionEvidence('guide');
  for (const value of [DISTRIBUTION_CASES, DISTRIBUTION_CASES[0], a, b, observed, observed.a, observed.b]) {
    assert.ok(Object.isFrozen(value));
  }
  const originalDraft = Object.freeze({...guidePick});
  assert.ok(Object.isFrozen(gradeDistribution('guide', originalDraft)));
  assert.deepEqual(originalDraft, guidePick);
  assert.throws(() => { a[0] = 50; }, TypeError);
  assert.throws(() => { observed.a.count = 6; }, TypeError);
  assert.equal(gradeDistribution('guide', originalDraft).passed, true);
});
