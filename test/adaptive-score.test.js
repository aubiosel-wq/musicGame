import test from 'node:test';
import assert from 'node:assert/strict';
import { BRIEFS,barTime,barPlan,beat,demoPolicy,evaluateTravel,profile,quantizedBar } from '../src/adaptive-score-model.js';
const logFor=(brief,anchor)=>brief.seq.map((state,index)=>({state,bar:index+1,at:barTime(anchor,index+1,beat(brief)*4)}));
const failures=(...args)=>evaluateTravel(...args).checks.filter((c)=>!c.pass).map((c)=>c.id);
test('a queued switch skips already-scheduled audio and remains on the same global phase',()=>{
  assert.equal(quantizedBar(10,10.08,2,1),1);
  assert.equal(quantizedBar(10,11.97,2,2),2);
  assert.equal(quantizedBar(10,12.0,2,2),2);
  assert.equal(barTime(10,2,2),14);
});
test('vertical comparison preserves section; horizontal comparison preserves layer arrangement',()=>{
  const policy=demoPolicy();
  const vertical=profile(policy,'tension','vertical','calm');
  const horizontal=profile(policy,'tension','horizontal','calm');
  assert.equal(vertical.section,'A');
  assert.equal(vertical.layers.edge,true);
  assert.equal(horizontal.section,'B');
  assert.deepEqual(horizontal.layers,policy.calm.layers);
});
test('different horizontal motifs share the same pulse grid while harmonic content changes',()=>{
  const brief=BRIEFS.guided,a=barPlan(brief,'A',0),b=barPlan(brief,'B',0);
  assert.deepEqual(a.pulse,b.pulse);
  assert.notEqual(a.bass[0].note,b.bass[0].note);
  assert.notEqual(a.bass[0].note,barPlan(brief,'A',1).bass[0].note);
  assert.ok(a.edge.every(({at,dur})=>at+dur<=4));
});
test('guided allows optional choices without punishing creativity; incorrect fade and time remain distinct',()=>{
  const brief=BRIEFS.guided,log=logFor(brief,10),policy=demoPolicy();
  assert.equal(evaluateTravel(brief,policy,log,10).passed,true);
  policy.tension.layers.bells=true;policy.calm.layers.bass=false;policy.fade=.5;
  assert.equal(evaluateTravel(brief,policy,log,10).passed,true);
  policy.fade=2;log[2].at+=.06;
  assert.deepEqual(failures(brief,policy,log,10),['fade','clock']);
});
test('fresh transfer changes sequence, sections, tempo and accepts an independent layer choice',()=>{
  const brief=BRIEFS.transfer,policy=demoPolicy();
  const log=logFor(brief,13);
  assert.deepEqual(failures(brief,policy,log,13),['horizontal']);
  policy.calm.section='B';policy.tension.section='A';policy.fade=2;policy.tension.layers.bass=false;
  assert.equal(evaluateTravel(brief,policy,log,13).passed,true);
  assert.deepEqual(failures(brief,policy,log,13,'vertical'),['mode']);
});
