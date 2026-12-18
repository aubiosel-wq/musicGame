import test from 'node:test';
import assert from 'node:assert/strict';
import {GUIDE,TRANSFERS,cleanConfig,groups,recognized,attempts,measure,verify,makePlayback} from '../src/teaching-studio-model.js';

test('observation is deterministic and exposes misses or extras on each original invented case',()=>{
  for(const work of [GUIDE,...TRANSFERS]){
    const state=attempts(work,{},'baseline');
    assert.deepEqual(state,attempts(work,{cuts:[3],tempo:67,demo:'echo'},'baseline'));
    const evidence=measure(work,state);
    assert.ok(evidence.hits<evidence.total||evidence.extras.length);
    assert.equal(state.step,work.step);
  }
  assert.deepEqual([GUIDE,...TRANSFERS].map((work)=>groups(work,work.goal)),[[2,2,3],[3,3],[3,2]]);
});

test('distinct guided interventions lead to reproducible evidence at unchanged tempo',()=>{
  const a={cuts:[2,4],tempo:100,demo:'echo'},b={cuts:[],tempo:78,demo:'model'};
  for(const config of [a,b]){
    assert.equal(recognized(GUIDE,config),true);
    const after=attempts(GUIDE,config,'retest');
    assert.deepEqual(after,attempts(GUIDE,config,'retest'));
    const evidence=verify(GUIDE,attempts(GUIDE,{},'baseline'),after);
    assert.equal(evidence.same,true);
    assert.equal(evidence.improved,true);
    assert.equal(evidence.repeat.hits,evidence.repeat.total);
    assert.equal(evidence.repeat.extras.length,0);
  }
});

test('easier-condition practice cannot certify improvement at the original settings',()=>{
  const work=TRANSFERS[0],config={cuts:[],tempo:85,demo:'none'};
  const baseline=attempts(work,{},'baseline'),practice=attempts(work,config,'practice'),post=attempts(work,config,'retest');
  assert.equal(measure(work,baseline).extras.length,2);
  assert.equal(measure(work,practice).extras.length,0);
  assert.equal(verify(work,baseline,practice).same,false);
  assert.equal(verify(work,baseline,practice).improved,false);
  assert.equal(verify(work,baseline,post).same,true);
  assert.equal(verify(work,baseline,post).improved,false);
  const adjusted={cuts:[3],tempo:100,demo:'model'};
  assert.equal(verify(work,baseline,attempts(work,adjusted,'retest')).improved,true);
});

test('clock and timing remain equivalent between first and second attempt regardless of practice cues',()=>{
  const work=TRANSFERS[1],config={cuts:[3],tempo:75,demo:'echo'};
  const a=makePlayback(work,config,'baseline'),b=makePlayback(work,config,'retest'),s=makePlayback(work,config,'practice');
  const clocks=(run)=>run.events.filter(({seat})=>seat==='clock');
  assert.deepEqual(clocks(a),clocks(b));
  assert.equal(b.events.filter(({seat})=>seat==='teacher').length,0);
  assert.ok(s.events.some(({seat})=>seat==='teacher'));
  assert.ok(s.duration>b.duration);
  assert.equal(b.step,work.step);
  assert.equal(b.duration,a.duration);
});

test('configuration is constrained to existing valid grid positions and training range',()=>{
  assert.deepEqual(cleanConfig(GUIDE,{cuts:[0,4,4,2,7,9,2.5],tempo:52,demo:'unspecified'}),
    {cuts:[2,4],tempo:65,demo:'none'});
});
