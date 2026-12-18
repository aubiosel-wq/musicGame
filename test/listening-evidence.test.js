import test from 'node:test';
import assert from 'node:assert/strict';
import {CASES,VIEWS,compare,summarize,evaluate,percentage,stimulusPlan} from '../src/listening-evidence-model.js';
const {guide,transfer}=CASES;
test('simulation is explicitly synthetic and counts are internally coherent',()=>{
  for(const room of [guide,transfer]){
    assert.match(room.provenance,/手填/);assert.match(room.provenance,/没有真实|不含任何真实/);
    assert.ok(room.views.every(v=>VIEWS[v]));
    const {layers,total}=summarize(room);
    for(const row of [...layers,total])for(const arm of ['A','B']){
      const v=row[arm];assert.ok(v.assigned>=v.observed&&v.observed>=v.hits);
      assert.equal(v.missing,v.assigned-v.observed);
    }
  }
});
test('guide keeps crude and conditional comparisons distinct and offers three explicit common cohort weights',()=>{
  assert.equal(percentage(compare(guide,'aggregate').diff),-15);
  const [a1,b1,a2,b2]=compare(guide,'strata').values.map(x=>percentage(x.value));
  assert.deepEqual([a1,b1,a2,b2],[40,30,90,80]);
  assert.deepEqual([.25,.5,.75].map(w=>compare(guide,'weighted',w).values.map(x=>percentage(x.value))),[[77.5,67.5],[65,55],[52.5,42.5]]);
  assert.equal(compare(guide,'weighted',.73),null);
});
test('the same measured answers still fail with invalid evidence or a causal/false aggregate claim',()=>{
  const correct={captures:{aggregate:true,strata:true,weighted:.25},aggregate:'-15.0',other:'10.0',claim:'mix'};
  assert.equal(evaluate(guide,correct).pass,true);
  for(const w of [.25,.5,.75])assert.equal(evaluate(guide,{...correct,captures:{...correct.captures,weighted:w}}).pass,true);
  for(const claim of ['raw','effect','discard'])assert.equal(evaluate(guide,{...correct,claim}).criteria.limit.pass,false);
  assert.equal(evaluate(guide,{...correct,captures:{aggregate:true,weighted:.25}}).criteria.location.pass,false);
  assert.equal(evaluate(guide,{...correct,aggregate:'15'}).criteria.aggregate.pass,false);
});
test('held-out complete-case ranking can reverse within attainable all-assigned bounds',()=>{
  const {A,B}=summarize(transfer).total;
  assert.deepEqual([A.observed,B.observed,A.hits,B.hits,A.missing,B.missing],[35,48,26,33,25,12]);
  assert.equal(percentage(compare(transfer,'aggregate').diff),5.5);
  const bounds=compare(transfer,'bounds');
  assert.deepEqual([percentage(bounds.low),percentage(bounds.high)],[-31.7,30]);
  for(const [a,b] of [[0,0],[0,12],[25,0],[25,12]]) {
    const diff=(26+a)/60-(33+b)/60;
    assert.ok(diff>=bounds.low-1e-8&&diff<=bounds.high+1e-8);
  }
  assert.equal(compare(transfer,'weighted',.5),null);
});
test('held-out fails wrong denominators, range extrapolation, unpinned evidence and causal shortcut',()=>{
  const correct={captures:{aggregate:true,missing:true,bounds:true},aggregate:'5.5',aAssigned:'60',bAssigned:'60',aMissing:'25',bMissing:'12',lower:'-31.7',upper:'30',claim:'uncertain'};
  assert.equal(evaluate(transfer,correct).pass,true);
  assert.equal(evaluate(transfer,{...correct,aAssigned:'35'}).criteria.location.pass,false);
  assert.equal(evaluate(transfer,{...correct,captures:{aggregate:true,missing:true}}).criteria.location.pass,false);
  assert.equal(evaluate(transfer,{...correct,lower:'-11.7',upper:'-11.7'}).criteria.quantity.pass,false);
  for(const claim of ['recorded','zero','effect'])assert.equal(evaluate(transfer,{...correct,claim}).criteria.limit.pass,false);
  assert.equal(evaluate(transfer,{...correct,lower:'NaN'}).criteria.quantity.pass,false);
});
test('each study pairs unchanged target notes with only its declared A/B stimuli and never generates study records',()=>{
  for(const room of [guide,transfer]){
    const a=stimulusPlan(room,'A'),b=stimulusPlan(room,'B');
    assert.equal(a.duration,b.duration);assert.deepEqual(a.events.filter(e=>e.part==='target'),b.events.filter(e=>e.part==='target'));
  }
  assert.deepEqual([guide,transfer].map(r=>['A','B'].map(arm=>stimulusPlan(r,arm).events.length)),[[16,12],[10,8]]);
});
