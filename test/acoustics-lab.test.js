import test from 'node:test';
import assert from 'node:assert/strict';
import {
  modeDisplacement,modeNodes,modeAntinodes,modeReadout,frequencyForString,
  limitedPickup,practiceEvidence,TRIALS,trialOrder,trialSpec,gradeTrial,
} from '../src/acoustics-lab-model.js';
const epsilon = 1e-10;

test('fixed-string modes have n+1 nodes, n antinodes, and neighboring lobes in opposite phase', () => {
  for (let n=1;n<=6;n++) {
    assert.equal(modeNodes(n).length,n+1);
    assert.equal(modeAntinodes(n).length,n);
    for (const x of modeNodes(n)) assert.equal(modeDisplacement(n,x),0);
    for (const [j,x] of modeAntinodes(n).entries()) assert.ok(Math.abs(modeDisplacement(n,x)-(-1)**j)<epsilon);
  }
});

test('frequency and wavelength follow the fundamental and fixed-end string equations', () => {
  const f1=frequencyForString(1,44,.004);
  assert.ok(Math.abs(f1-Math.sqrt(11000)/2)<epsilon);
  assert.ok(Math.abs(frequencyForString(.5,44,.004)-2*f1)<epsilon);
  assert.equal(modeReadout(4,.25,96).hz,384);
  assert.equal(modeReadout(4,.25,96).wavelengthByLength,.5);
  assert.throws(()=>modeReadout(0,.25),RangeError);
  assert.throws(()=>modeReadout(4,2),RangeError);
  assert.throws(()=>frequencyForString(0,44,.004),RangeError);
});

test('signed spatial phase is distinct from the pickup amplitude and mode pitch is invariant under pickup motion', () => {
  const left=modeReadout(2,.25),middle=modeReadout(2,.5),right=modeReadout(2,.75);
  assert.deepEqual([left.hz,middle.hz,right.hz],[220,220,220]);
  assert.deepEqual([left.signed,middle.signed,right.signed],[1,0,-1]);
  assert.deepEqual([left.amplitude,middle.amplitude,right.amplitude],[1,0,1]);
  assert.equal(modeReadout(1,.5).amplitude,1);
  assert.equal(limitedPickup(.6328),.635);
  assert.equal(limitedPickup(1.1),1);
});

test('practice validates a null, return to a lobe, and fundamental in sequence with excitation', () => {
  assert.deepEqual(practiceEvidence(0,2,.5,false),{pass:false,reason:'idle'});
  assert.deepEqual(practiceEvidence(0,1,.5,true),{pass:false,reason:'mode'});
  assert.deepEqual(practiceEvidence(0,2,.25,true),{pass:false,reason:'position'});
  assert.equal(practiceEvidence(0,2,.5,true).pass,true);
  assert.equal(practiceEvidence(1,2,.25,true).pass,true);
  assert.equal(practiceEvidence(1,2,.5,true).pass,false);
  assert.equal(practiceEvidence(2,1,.5,true).pass,true);
});

test('held-out bank varies fundamental, harmonics and internal positions without repeating order entries', () => {
  const order=trialOrder(()=>.8);
  assert.equal(new Set(order.map(trial=>trial.id)).size,TRIALS.length);
  assert.ok(new Set(order.map(trial=>trial.fundamental)).size>=4);
  for (const trial of order) {
    assert.ok(trial.harmonic>=3);
    assert.ok(trial.internalNode>0&&trial.internalNode<trial.harmonic);
    const spec=trialSpec(trial);
    assert.equal(spec.measuredHz/spec.fundamental,trial.harmonic);
    assert.ok(!Object.hasOwn(spec,'harmonic')&&!Object.hasOwn(spec,'expectedPosition'));
  }
});

test('assessment checks both the harmonic and the specified interior node, not just any silent point', () => {
  const trial=TRIALS[0], correct=trial.internalNode/trial.harmonic;
  assert.equal(gradeTrial(trial,3,limitedPickup(correct)).pass,true);
  assert.equal(gradeTrial(trial,4,correct).nodePass,true);
  assert.equal(gradeTrial(trial,4,correct).pass,false);
  assert.equal(gradeTrial(trial,3,1/3).nodePass,false);
  assert.equal(gradeTrial(trial,3,0).nodePass,false);
  assert.equal(gradeTrial(trial,3,1).nodePass,false);
  assert.equal(gradeTrial(trial,3,correct+.015).nodePass,true);
  assert.equal(gradeTrial(trial,3,correct+.016).nodePass,false);
});
