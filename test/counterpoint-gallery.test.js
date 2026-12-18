import test from 'node:test';
import assert from 'node:assert/strict';
import { STUDY,TRANSFERS,noteChoices,countSlots,cantusAt,isConsonant,
  intervalName,assessCounterpoint,playbackPlan,transferQueue,
} from '../src/counterpoint-gallery-model.js';

const solutions=[
  [[55,52,53,53,55,57,59,59,60],[55,52,53,57,55,57,59,59,60]],
  [[57,54,57,57,59,57,55,61,62],[57,54,57,57,64,66,67,61,62]],
  [[50,47,50,50,54,55,57,57,55],[50,47,50,52,54,48,50,57,55]],
  [[60,57,58,58,60,62,64,64,65],[60,57,58,62,60,62,64,64,65]],
  [[58,55,58,58,60,58,56,62,63],[58,55,58,58,65,67,68,62,63]],
];
const good=solutions[0][0];
const codes=(line)=>assessCounterpoint(STUDY,line).problems.map(p=>p.code);

test('two per bar with a whole final note; independent solo and combined note schedules',()=>{
  const {events,step,duration}=playbackPlan(STUDY,good);
  assert.equal(countSlots(STUDY),9);
  assert.equal(cantusAt(STUDY,5),52);
  assert.equal(events.filter(e=>e.part==='cantus').length,5);
  assert.equal(events.filter(e=>e.part==='upper').length,9);
  assert.deepEqual(playbackPlan(STUDY,good,'cantus').events.map(e=>[e.beat,e.beats]),[[0,2],[2,2],[4,2],[6,2],[8,2]]);
  assert.equal(playbackPlan(STUDY,good,'upper').events.at(-1).beats,2);
  assert.equal(duration/step,10);
  assert.equal(playbackPlan(STUDY,Array(9).fill(null),'upper').events.length,0);
});

test('same dissonance is not acceptable on a downbeat; weak passing must be stepwise and continuous',()=>{
  assert.equal(isConsonant(5),false);
  assert.equal(intervalName(5),'纯四度');
  const baseline=assessCounterpoint(STUDY,good);
  assert.deepEqual(baseline.passing,[5]);
  const strong=[...good];strong[4]=57;
  assert.ok(codes(strong).includes('strong'));
  const weak=[...good];weak[5]=56; // reject non-diatonic notes
  assert.ok(codes(weak).includes('out-of-range'));
  weak[5]=53; // approaches by step, then leaves by a reversing leap
  assert.ok(codes(weak).includes('weak'));
  const allConsonant=[...good];allConsonant[5]=55;
  assert.ok(codes(allConsonant).includes('missing-passing'));
});

test('structural parallel fifths, octaves, and crossings have independent diagnostics',()=>{
  const fifths=[...good];fifths[2]=57;
  assert.ok(codes(fifths).includes('parallel'));
  assert.ok(!codes(fifths).includes('crossing'));
  const octaves=[...good];octaves[0]=60;octaves[2]=62;
  assert.ok(codes(octaves).includes('parallel'));
  const crossing=[...good];crossing[4]=50;
  assert.ok(codes(crossing).includes('crossing'));
  assert.ok(!codes(crossing).includes('parallel'));
});

test('fixed-style entrance, passage and closing requirements are separate from completeness',()=>{
  const unfinished=[...good];unfinished[5]=null;
  assert.equal(assessCounterpoint(STUDY,unfinished).filled,false);
  assert.ok(codes(unfinished).includes('blank'));
  const open=[...good];open[0]=52;
  assert.ok(codes(open).includes('opening'));
  const final=[...good];final[8]=55;
  assert.ok(codes(final).includes('final-octave'));
  assert.ok(codes(final).includes('cadence'));
});

test('every cantus accepts at least two independently voiced solutions under one rubric',()=>{
  for(const [i,item] of [STUDY,...TRANSFERS].entries()){
    const [a,b]=solutions[i];
    assert.notDeepEqual(a,b);
    for(const line of [a,b]){
      assert.ok(line.every(n=>noteChoices(item).includes(n)));
      assert.equal(assessCounterpoint(item,line).pass,true,item.id);
    }
  }
  assert.equal(new Set(transferQueue(()=>.5).map(c=>c.id)).size,TRANSFERS.length);
  assert.ok(TRANSFERS.every(c=>c.id!==STUDY.id));
  assert.ok(new Set(TRANSFERS.map(c=>c.cantus.map(n=>n-c.tonic).join())).size>=3);
});
